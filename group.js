'use strict';
(() => {
  const app=document.querySelector('#app'),toast=document.querySelector('#toast');
  let session=null,room=null,screen='home',pollId=null,busy=false,localHidden=false,displayKey=null,lastCard=null,toastId,online=true,clockOffset=0,modal=null,wakeLock=null;
  const params=new URLSearchParams(location.search);
  const esc=(x='')=>String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const titleCase=(s='')=>s.slice(0,1).toUpperCase()+s.slice(1);
  const levels={easy:'Fácil',medium:'Médio',hard:'Difícil',mixed:'Misto'};
  const modes={individual:'Celulares individuais',mirror:'Espelhar celular na TV',tv:'TV separada + controle'};
  const store={get:k=>{try{return JSON.parse(localStorage.getItem(k)||'null')}catch{return null}},set:(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch{}},remove:k=>{try{localStorage.removeItem(k)}catch{}}};
  function notify(text){toast.textContent=text;toast.hidden=false;clearTimeout(toastId);toastId=setTimeout(()=>toast.hidden=true,4500);}
  function setError(message){const e=document.querySelector('#formError');if(e){e.hidden=false;e.textContent=message;}else notify(message);}
  const link=(code,view='')=>location.origin+'/?room='+encodeURIComponent(code)+(view?'&view='+view:'');
  async function copy(value){try{await navigator.clipboard.writeText(value);notify('Copiado!')}catch{const input=document.createElement('textarea');input.value=value;document.body.append(input);input.select();try{document.execCommand('copy');notify('Copiado!')}catch{notify('Não foi possível copiar.')}input.remove();}}
  function saveSession(s){session=s;store.set('dsd:last:'+s.kind,s);store.set('dsd:'+s.kind+':'+s.code,s);}
  function clearSession(){if(session){store.remove('dsd:last:'+session.kind);store.remove('dsd:'+session.kind+':'+session.code);}session=null;room=null;clearTimeout(pollId);}
  async function api(action,payload={},s=session){
    const result=await fetch('/api/room',{method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',body:JSON.stringify({action,...(s?{code:s.code,secret:s.secret}:{}),...payload})});
    let data;try{data=await result.json()}catch{throw Object.assign(new Error('Salas online temporariamente indisponíveis.'),{status:result.status})}
    if(!result.ok)throw Object.assign(new Error(data.error||'Não foi possível conectar.'),{status:result.status});
    return data;
  }
  function apply(data,force=false){
    if(!data?.room||!session||data.room.code!==session.code)return;
    const r=data.room;if(room&&r.revision<room.revision)return;
    const changed=!room||room.revision!==r.revision||room.role!==r.role||room.captain!==r.captain||room.card?.word!==r.card?.word;
    if(lastCard!==r.card?.word||room?.round!==r.round||!r.card)localHidden=false;
    lastCard=r.card?.word;room=r;clockOffset=r.serverNow-Date.now();online=true;
    if(data.displayKey){displayKey=data.displayKey;store.set('dsd:displayKey:'+r.code,displayKey);}
    if(changed||force){screen='room';renderRoom();}
    else updateConnection();updateClock();
    if(room.status==='playing')requestWake();
  }
  async function requestWake(){if(wakeLock||!navigator.wakeLock||document.visibilityState!=='visible')return;try{wakeLock=await navigator.wakeLock.request('screen');wakeLock.addEventListener('release',()=>wakeLock=null);}catch{}}
  function releaseWake(){if(wakeLock){wakeLock.release().catch(()=>{});wakeLock=null}}
  async function poll(){
    clearTimeout(pollId);if(!session)return;const s=session;
    try{const data=await api('state',{},s);if(session!==s)return;apply(data)}
    catch(e){if(session!==s)return;online=false;updateConnection();if(e.status===401||e.status===404){clearSession();releaseWake();showHome();notify(e.message);return;}}
    if(session===s)pollId=setTimeout(poll,room?.status==='playing'?1800:3000);
  }
  function beginPoll(){clearTimeout(pollId);pollId=setTimeout(poll,700);}
  function updateConnection(){const e=document.querySelector('#connection');if(e){e.innerHTML='<span class="status-dot '+(online?'':'off')+'"></span>'+ (online?'Sincronizado':'Reconectando…');}}
  function updateClock(){const e=document.querySelector('#clockGroup');if(!e||!room)return;const ms=room.deadline===null?room.remaining:room.deadline-Date.now()-clockOffset;
    const s=Math.max(0,Math.ceil((ms||0)/1000));e.textContent=Math.floor(s/60)+':'+String(s%60).padStart(2,'0');e.classList.toggle('over',s<=10);}
  setInterval(updateClock,200);
  const brand=()=>'<header class="brand"><h1>🗯️ Diga Sem Dizer!</h1><p>O jogo das palavras proibidas</p></header>';
  const header=(label,back=true)=>'<header class="screen-header"><strong>🗯️ Diga Sem Dizer!</strong>'+(back?'<button class="text-button back" data-do="home">Menu</button>':'<span class="pill">'+esc(label)+'</span>')+'</header>';
  const button=(name,act,cl='',attr='')=>'<button class="'+cl+'" data-do="'+act+'" '+attr+'>'+name+'</button>';
  function showHome(){screen='home';document.body.classList.remove('tv');room=null;releaseWake();closeModal();
    const last=store.get('dsd:last:player');
    app.innerHTML=brand()+'<section class="panel"><h2>Como vamos jogar?</h2><button class="mode-button" data-do="createForm"><span class="mode-icon" aria-hidden="true">♟</span><span><strong>Modo Grupo</strong><small>Todo mundo junto. Sem competição por padrão.</small></span><span aria-hidden="true">›</span></button><a class="mode-button" href="/classic.html"><span class="mode-icon" aria-hidden="true">★</span><span><strong>Modo Clássico</strong><small>Duas equipes, cronômetro e pontuação.</small></span><span aria-hidden="true">›</span></a><div class="split">'+button('Entrar na sala','joinForm','secondary')+button('Conectar TV','tvForm','secondary')+'</div>'+(last?button('Retomar sala '+esc(last.code),'resume','outline full'):'')+'</section>';
  }
  function showForm(kind,code='',key=''){
    screen=kind;document.body.classList.remove('tv');
    const create=kind==='create',tv=kind==='tv';
    const text=create?'Criar uma sala':tv?'Conectar tela de TV':'Entrar em uma sala';
    app.innerHTML=header(text)+'<section class="panel"><h2>'+text+'</h2><p>'+(create?'Você será o capitão da partida.':tv?'Peça ao capitão o código da sala e o código de exibição.':'Entre com seu nome. Nenhuma conta é necessária.')+'</p><form id="entryForm" class="stack"><p id="formError" class="error" hidden></p>'+(create?'':'<label>Código da sala<input name="code" value="'+esc(code)+'" placeholder="ABC123" required maxlength="6" autocomplete="off" autocapitalize="characters" style="text-transform:uppercase"></label>')+(tv?'<label>Código de exibição<input name="key" value="'+esc(key)+'" required maxlength="10" autocomplete="off" autocapitalize="characters" style="text-transform:uppercase"></label>':'<label>Seu nome<input name="name" maxlength="32" placeholder="Como podemos chamar você?" required autocomplete="nickname"></label>')+(create?'<label>Como vocês vão jogar?<select name="mode"><option value="individual">Celulares individuais</option><option value="mirror">Espelhar meu celular na TV</option><option value="tv">TV separada + celular como controle</option></select></label>':'')+'<button type="submit" class="full">'+(create?'Criar sala':tv?'Conectar TV':'Entrar')+'</button></form></section>';
    document.querySelector('#entryForm').addEventListener('submit',async e=>{
      e.preventDefault();if(busy)return;const data=new FormData(e.target);const c=String(data.get('code')||'').trim().toUpperCase();const submit=e.target.querySelector('button[type=submit]');submit.disabled=true;busy=true;
      try{
        let result,s;
        if(create){result=await api('create',{name:data.get('name'),settings:{mode:data.get('mode')}},null);s={kind:'player',code:result.room.code,secret:result.secret};}
        else if(tv){s={kind:'display',code:c,secret:String(data.get('key')).trim().toUpperCase()};result=await api('connectDisplay',{},s);}
        else {
          const saved=store.get('dsd:player:'+c);
          if(saved){try{result=await api('state',{},saved);s=saved;}catch(error){if(![401,404].includes(error.status))throw error;}}
          if(!result){result=await api('join',{code:c,name:data.get('name')},null);s={kind:'player',code:c,secret:result.secret};}
        }
        room=null;displayKey=null;saveSession(s);history.replaceState(null,'',link(s.code,s.kind==='display'?'tv':''));apply(result,true);beginPoll();
      }catch(error){setError(error.message)}finally{busy=false;submit.disabled=false;}
    });
  }
  function queueHTML(manage=false){
    return '<div class="between"><h3>Fila de jogadores</h3><span class="pill">'+room.players.length+' participantes</span></div><div class="queue">'+room.players.map((p,i)=>'<div class="participant '+(p.id===room.guesser?.id&&room.status==='playing'?'current':'')+'"><span class="avatar" aria-hidden="true">'+esc(p.name[0].toUpperCase())+'</span><div class="name"><strong>'+esc(p.name)+'</strong><small>'+ (p.captain?'Capitão · ':'')+(p.device?'Com celular':'Sem celular')+(p.id===room.guesser?.id&&room.status==='playing'?' · Adivinhando':'')+'</small></div>'+(room.settings.score?'<span class="score-value">'+(p.points||0)+' pts</span>':'')+(manage?'<div class="controls">'+button('↑','move','small-btn','aria-label="Subir '+esc(p.name)+'" data-id="'+p.id+'" data-direction="-1" '+(i===0?'disabled':''))+button('↓','move','small-btn','aria-label="Descer '+esc(p.name)+'" data-id="'+p.id+'" data-direction="1" '+(i===room.players.length-1?'disabled':''))+(!p.captain?button('✕','remove','small-btn','aria-label="Remover '+esc(p.name)+'" data-id="'+p.id+'"'):'')+'</div>':'')+'</div>').join('')+'</div>';
  }
  function inviteHTML(){
    return '<div class="invitation center"><small>CÓDIGO DA SALA</small><div class="code">'+esc(room.code)+'</div><div class="split">'+button('Copiar convite','copyInvite','secondary')+button('WhatsApp','whatsapp','green')+'</div></div>';
  }
  function statusHTML(){return '<p class="status-line" id="connection"><span class="status-dot '+(online?'':'off')+'"></span>'+(online?'Sincronizado':'Reconectando…')+'</p>';}
  function pendingHTML(){return room.pending.length?'<div class="stack"><h3>Vincular celular</h3>'+room.pending.map(p=>'<div class="participant"><div class="name"><strong>'+esc(p.name)+'</strong><small>Solicitou acesso ao nome já existente.</small></div>'+button('Aceitar','approve','small-btn green','data-id="'+p.id+'"')+button('Recusar','reject','small-btn secondary','data-id="'+p.id+'"')+'</div>').join('')+'</div>':'';}
  function settingsSummary(){return '<div class="row" style="flex-wrap:wrap"><span class="pill">'+levels[room.settings.difficulty]+'</span><span class="pill">'+(room.settings.timer?room.settings.seconds+' s':'Sem tempo')+'</span><span class="pill">'+(room.settings.score?'Com pontos':'Sem pontos')+'</span><span class="pill">'+(room.settings.limit?room.settings.rounds+' rodadas':'Sem limite')+'</span></div>';}
  function captainTools(){return '<div class="split">'+button('⚙ Configurações','settings','secondary')+button('Jogadores'+(room.pending.length?' ('+room.pending.length+' solic.)':''),'players','secondary')+'</div>'+(room.settings.mode==='tv'?button('📺 Conectar tela de TV','display','outline full'):'');}
  function cardHTML(){
    const hidden=localHidden||!room.card;
    if(hidden){
      const guessing=room.role==='player'&&room.me?.id===room.guesser?.id;
      let heading,copyText;
      if(!room.revealed){heading='Prepare-se, '+(room.guesser?.name||'')+'!';copyText=room.settings.mode==='individual'?'Aguardando a próxima carta.':'Fique de costas para a TV. Aguardando o capitão revelar a carta.';}
      else if(room.card&&localHidden){heading='Carta oculta';copyText='Apenas neste dispositivo.';}
      else if(guessing){heading='Sua vez de adivinhar!';copyText='Escute as dicas e descubra a palavra secreta.';}
      else {heading='Carta indisponível';copyText='Aguardando a próxima palavra.';}
      return '<div class="hidden-card"><span class="symbol" aria-hidden="true">🙈</span><h2>'+esc(heading)+'</h2><p>'+esc(copyText)+'</p>'+(room.card&&localHidden?button('Mostrar carta','toggleLocal','outline'):'')+'</div>';
    }
    return '<div class="card"><div class="eyebrow">PALAVRA SECRETA</div><div class="secret">'+esc(room.card.word.toUpperCase())+'</div><div class="forbidden-list"><h3>Não pode falar</h3>'+room.card.banned.map(w=>'<div>'+esc(titleCase(w))+'</div>').join('')+'</div>'+(room.role==='display'||room.settings.mode==='mirror'&&room.captain?'':button('Ocultar carta','toggleLocal','small-btn outline','style="color:#493663;border-color:#b8a7cb;background:transparent"'))+'</div>';
  }
  function playingHTML(){
    const isTV=room.role==='display',current=room.guesser?.name||'Jogador';
    const meGuess=room.me?.id===room.guesser?.id;
    const controls=room.captain?'<div class="stack">'+(!room.revealed?button('Revelar palavra'+(room.settings.mode!=='individual'?' na tela':''),'reveal','full'):button('✓ Acertou!','correct','green full'))+'<div class="split">'+button('Trocar palavra','swap','secondary')+button('Passar a vez','skip','secondary')+'</div>'+(room.settings.mode!=='individual'&&room.revealed?button('Ocultar carta na tela','hide','outline full'):'')+'</div>':'';
    return '<section class="panel"><div class="between"><span class="pill">Rodada '+room.round+(room.settings.limit?' / '+room.settings.rounds:'')+'</span><span class="pill">'+room.players.length+' jogadores</span></div><div class="current-label"><small>'+(meGuess?'SUA VEZ DE ADIVINHAR':'QUEM ESTÁ ADIVINHANDO')+'</small><strong>'+esc(meGuess?'Você · '+current:current)+'</strong>'+(meGuess&&room.captain&&room.settings.mode==='mirror'?'<small>Não olhe para a tela quando a carta for revelada.</small>':'')+'</div>'+(room.remaining!==null?'<div class="center timer" id="clockGroup"></div>':'')+cardHTML()+controls+'<div class="between"><small>Próxima pessoa</small><strong class="gold">'+esc(room.next?.name||(room.settings.shuffle?'Sorteio':'—'))+'</strong></div>'+(!isTV&&!room.captain?'<div class="status-line">Aguardando ação do capitão</div>':'')+statusHTML()+'</section>'+(isTV?'':room.captain?'<section class="panel">'+captainTools()+button('Encerrar partida','end','text-button danger-text')+'</section>':'')+(!isTV?'<section class="panel">'+queueHTML(false)+'</section>':'');
  }
  function summaryHTML(){
    const rank=[...room.players].sort((a,b)=>(b.points||0)-(a.points||0));
    return '<section class="panel center"><h2>'+(room.settings.score?'🏆 Fim de jogo!':'Valeu, pessoal! 🎉')+'</h2><div class="split"><div class="summary-stat"><strong>'+room.hits+'</strong><small>Acertos</small></div><div class="summary-stat"><strong>'+room.completed+'</strong><small>Rodadas</small></div></div>'+(room.settings.score?'<h3>Placar</h3><div class="stack">'+rank.map((p,i)=>'<div class="participant"><span class="gold">'+(i+1)+'º</span><div class="name" style="text-align:left">'+esc(p.name)+'</div><strong class="score-value">'+(p.points||0)+' pts</strong></div>').join('')+'</div>':'')+(room.captain?button('Continuar jogando','continue','full')+button('Nova partida','start','secondary full')+captainTools():statusHTML())+'</section>';
  }
  function renderRoom(){
    if(!room)return;const isTV=room.role==='display';document.body.classList.toggle('tv',isTV||room.settings.mode==='mirror'&&room.captain);
    if(room.role==='pending'){app.innerHTML=header('Sala '+room.code)+'<section class="panel center"><h2>Solicitação enviada</h2><p>O capitão precisa autorizar seu celular para vincular ao jogador já existente.</p>'+statusHTML()+'</section>';return;}
    const bar='<header class="screen-header"><strong>🗯️ Diga Sem Dizer!</strong><span class="pill">'+(isTV?'📺 TV':room.captain?'♛ Capitão':esc(room.me?.name||'Jogador'))+'</span>'+button('Sair','leave','text-button')+'</header>';
    if(room.status==='lobby'){
      app.innerHTML=bar+'<section class="panel"><h2>'+(room.captain?'Sua sala':'Sala '+esc(room.code))+'</h2>'+(room.captain?inviteHTML():isTV?'<p>TV conectada. Aguardando o início da partida.</p>':'<p>Você entrou! Aguarde o capitão iniciar a partida.</p>')+settingsSummary()+statusHTML()+'</section>'+(isTV?'':'<section class="panel">'+queueHTML(room.captain)+(room.captain?button('＋ Adicionar jogador sem celular','add','outline full')+button('Embaralhar fila','shuffle','secondary full')+pendingHTML():'')+'</section>')+(room.captain?'<section class="panel">'+captainTools()+button('Iniciar partida','start','full',room.players.length<2?'disabled':'')+(room.players.length<2?'<small>Adicione pelo menos mais uma pessoa para começar.</small>':'')+'</section>':'');
    }else if(room.status==='playing')app.innerHTML=bar+playingHTML();
    else {app.innerHTML=bar+summaryHTML();releaseWake();}
    updateClock();updateBusy();
  }
  function updateBusy(){
    document.querySelectorAll('[data-do]').forEach(b=>{if(['correct','skip','swap','reveal','hide','start','end','continue','move','remove','shuffle','approve','reject','transfer'].includes(b.dataset.do)){if(busy){if(!b.disabled)b.dataset.busyDisabled='1';b.disabled=true;}else if(b.dataset.busyDisabled){b.disabled=false;delete b.dataset.busyDisabled;}}});
  }
  async function mutate(action,payload={}){
    if(busy||!session||!room)return false;busy=true;updateBusy();
    try{const data=await api(action,{revision:room.revision,...payload});apply(data,true);return true;}
    catch(e){notify(e.message);if(e.status===409){try{apply(await api('state'),true)}catch{}}return false;}
    finally{busy=false;updateBusy();}
  }
  function openModal(html){
    closeModal();modal=document.createElement('div');modal.className='dialog';modal.innerHTML='<section class="panel" role="dialog" aria-modal="true">'+html+'</section>';document.body.append(modal);modal.addEventListener('click',e=>{if(e.target===modal)closeModal()});modal.querySelector('input,select,button')?.focus();
  }
  function closeModal(){if(modal){modal.remove();modal=null;}}
  function settingsModal(){
    const s=room.settings;
    const option=(k,title,subtitle)=>'<label class="option"><span><strong>'+title+'</strong><small>'+subtitle+'</small></span><input type="checkbox" name="'+k+'" '+(s[k]?'checked':'')+'></label>';
    const select=(name,opts,val)=>'<select name="'+name+'">'+Object.entries(opts).map(([k,v])=>'<option value="'+esc(k)+'" '+(String(val)===k?'selected':'')+'>'+esc(v)+'</option>').join('')+'</select>';
    openModal('<div class="between"><h2>Configurações</h2>'+button('Fechar','closeModal','text-button')+'</div><form id="settingsForm" class="stack">'+option('timer','Cronômetro','Tempo para adivinhar cada palavra')+'<label data-option="timer">Duração'+select('seconds',{'30':'30 segundos','60':'60 segundos','90':'90 segundos','120':'120 segundos'},s.seconds)+'</label>'+option('score','Pontuação individual','Contabilizar os acertos por pessoa')+option('limit','Limite de rodadas','Encerrar após a quantidade escolhida')+'<label data-option="limit">Quantidade de rodadas<input type="number" min="1" max="500" name="rounds" value="'+s.rounds+'" required></label><label>Dificuldade'+select('difficulty',levels,s.difficulty)+'</label><label>Tela de exibição'+select('mode',modes,s.mode)+'</label>'+option('shuffle','Embaralhar a cada ciclo','Nova ordem quando todos jogarem')+option('late','Entrada durante a partida','Permitir novos participantes')+'<p class="form-note">O cronômetro e a dificuldade passam a valer na próxima palavra.</p><button type="submit">Salvar configurações</button></form>');
    const form=modal.querySelector('form');function sync(){for(const k of ['timer','limit']){const field=form.querySelector('[data-option="'+k+'"]');field.hidden=!form.elements[k].checked;field.style.display=field.hidden?'none':'grid';}}
    form.addEventListener('change',sync);sync();
    form.addEventListener('submit',async e=>{e.preventDefault();const f=new FormData(form);const settings={timer:f.has('timer'),score:f.has('score'),limit:f.has('limit'),shuffle:f.has('shuffle'),late:f.has('late'),seconds:Number(f.get('seconds')),rounds:Number(f.get('rounds')),difficulty:f.get('difficulty'),mode:f.get('mode')};if(await mutate('settings',{settings}))closeModal();});
  }
  function manageModal(){openModal('<div class="between"><h2>Jogadores</h2>'+button('Fechar','closeModal','text-button')+'</div>'+inviteHTML()+queueHTML(true)+button('＋ Adicionar jogador sem celular','add','outline full')+button('Embaralhar fila','shuffle','secondary full')+pendingHTML()+'<div class="line"></div><h3>Transferir liderança</h3><p class="form-note">Escolha quem vai controlar a partida.</p>'+room.players.filter(p=>p.device&&!p.captain).map(p=>button(esc(p.name),'transfer','outline full','data-id="'+p.id+'"')).join('')); }
  function addModal(){openModal('<div class="between"><h2>Adicionar jogador</h2>'+button('Cancelar','closeModal','text-button')+'</div><p>Ele entra na fila mesmo sem um celular conectado.</p><form class="stack" id="addForm"><label>Nome<input name="name" maxlength="32" required autofocus placeholder="Nome do jogador"></label><button type="submit">Adicionar à fila</button></form>');modal.querySelector('form').addEventListener('submit',async e=>{e.preventDefault();const n=new FormData(e.target).get('name');if(await mutate('add',{name:n})){closeModal();if(room.status==='playing')manageModal();}});}
  function displayModal(){
    displayKey=displayKey||store.get('dsd:displayKey:'+room.code);
    const key=displayKey;
    openModal('<div class="between"><h2>Conectar TV</h2>'+button('Fechar','closeModal','text-button')+'</div><p>Na Smart TV ou notebook, abra o jogo e escolha “Conectar TV”. Digite os códigos abaixo. A TV não entra na fila de jogadores.</p><div class="invitation center"><small>CÓDIGO DA SALA</small><div class="code">'+esc(room.code)+'</div><small>CÓDIGO DE EXIBIÇÃO</small><div class="code" style="font-size:1.5rem">'+(key?esc(key):'—')+'</div>'+(key?button('Copiar link da TV','copyDisplay','secondary full'):'')+'</div>'+button(key?'Gerar outro código':'Gerar código de exibição','newDisplay','full')+(room.displayReady?button('Desconectar tela da TV','revokeDisplay','outline full'):'')+'<small>Compartilhe o código de exibição só com a tela da TV. Em cada nova rodada, o capitão revela a palavra depois que a pessoa se virar.</small>');
  }
  async function resume(s){
    if(!s)return;busy=true;try{const result=await api('state',{},s);room=null;saveSession(s);apply(result,true);beginPoll();}
    catch(error){if([401,404].includes(error.status)){store.remove('dsd:last:'+s.kind);store.remove('dsd:'+s.kind+':'+s.code);}showForm(s.kind==='display'?'tv':'join',s.code);setError(error.message)}finally{busy=false;updateBusy();}
  }
  function exitRoom(){clearTimeout(pollId);session=null;room=null;history.replaceState(null,'',location.pathname);showHome();}
  document.addEventListener('click',async e=>{
    const b=e.target.closest('[data-do]');if(!b||b.disabled)return;const act=b.dataset.do,id=b.dataset.id;const wasManager=!!modal;
    switch(act){
      case 'home':case 'leave':exitRoom();break;
      case 'createForm':showForm('create');break;
      case 'joinForm':showForm('join');break;
      case 'tvForm':showForm('tv');break;
      case 'resume':await resume(store.get('dsd:last:player'));break;
      case 'settings':settingsModal();break;
      case 'players':manageModal();break;
      case 'add':addModal();break;
      case 'closeModal':closeModal();break;
      case 'copyInvite':await copy(link(room.code));break;
      case 'whatsapp':window.open('https://wa.me/?text='+encodeURIComponent('Vamos jogar Diga Sem Dizer! Entre na sala '+room.code+': '+link(room.code)),'_blank','noopener,noreferrer');break;
      case 'toggleLocal':localHidden=!localHidden;renderRoom();break;
      case 'display':displayModal();break;
      case 'newDisplay':if(await mutate('display'))displayModal();break;
      case 'copyDisplay':if(displayKey)await copy(link(room.code,'tv')+'#'+encodeURIComponent(displayKey));break;
      case 'revokeDisplay':if(await mutate('revokeDisplay')){displayKey=null;store.remove('dsd:displayKey:'+room.code);displayModal();}break;
      case 'move':if(await mutate('move',{id,direction:Number(b.dataset.direction)})&&wasManager)manageModal();break;
      case 'remove':if(confirm('Remover este jogador da fila?'))if(await mutate('remove',{id})&&wasManager)manageModal();break;
      case 'transfer':if(confirm('Transferir a liderança? Você deixará de controlar a partida.'))if(await mutate('transfer',{id}))closeModal();break;
      case 'approve':case 'reject':if(await mutate(act,{id})&&wasManager)manageModal();break;
      case 'shuffle':if(await mutate(act)&&wasManager)manageModal();break;
      case 'end':if(confirm('Encerrar a partida?'))await mutate(act);break;
      case 'correct':case 'skip':case 'swap':case 'reveal':case 'hide':case 'start':case 'continue':await mutate(act);break;
    }
  });
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&modal)closeModal()});
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&session){poll();if(room?.status==='playing')requestWake()}});
  window.addEventListener('online',()=>{if(session)poll()});
  if('serviceWorker' in navigator)navigator.serviceWorker.register('/sw.js').catch(()=>{});
  const initialCode=(params.get('room')||'').toUpperCase(),tv=params.get('view')==='tv';
  if(initialCode){
    if(tv&&location.hash){const key=decodeURIComponent(location.hash.slice(1));history.replaceState(null,'',link(initialCode,'tv'));showForm('tv',initialCode,key);}
    else {const saved=store.get('dsd:'+(tv?'display':'player')+':'+initialCode);if(saved)resume(saved);else showForm(tv?'tv':'join',initialCode);}
  }else showHome();
})();
