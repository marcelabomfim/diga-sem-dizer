'use strict';
const crypto = require('node:crypto');
const original = require('../deck-original.json');
const mediumWords = new Set('Dentista Hospital Casamento Carnaval Elevador Carteira Banco Supermercado Restaurante Teatro Bateria Fotografia Internet Senha Robô Dinossauro Vulcão Planeta Astronauta Foguete Golfinho Tartaruga Camaleão Cacto Girassol Panqueca Churrasco Metrô Semáforo Ponte Castelo Pirata Detetive Mágico Super-herói Fantasma Dragão Unicórnio Tesouro Labirinto Quebra-cabeça Xadrez Dominó Videogame Microfone Impressora Ar-condicionado Academia Yoga Meditação Surpresa Segredo Mentira Verdade Amizade Saudade Coragem Paciência Sorte Azar Reunião Entrevista Notícia Bússola Calendário Feriado Aeroporto'.split(' '));
const extra = [
['Paradoxo','contradição,lógica,oposto,sentido,ideia'],['Nostalgia','saudade,passado,memória,infância,lembrança'],['Metáfora','figura,linguagem,comparação,sentido,expressão'],['Diplomacia','país,negociação,embaixador,acordo,relação'],['Eclipse','lua,sol,sombra,terra,astronomia'],['Hipótese','teoria,teste,suposição,ciência,experimento'],['Algoritmo','código,programação,passos,computador,sequência'],['Antídoto','veneno,remédio,contrário,toxina,cura'],['Impermeável','água,chuva,tecido,molhar,proteção'],['Perspectiva','ponto de vista,visão,ângulo,opinião,imagem'],['Conspiração','segredo,plano,teoria,grupo,trama'],['Efervescência','bolha,gás,líquido,reação,fervura'],['Arqueologia','escavação,antigo,fóssil,história,ruínas'],['Empatia','sentimento,outro,compreender,emoção,solidariedade'],['Resiliência','superar,resistir,dificuldade,força,adversidade'],['Labirintite','tontura,equilíbrio,ouvido,vertigem,doença'],['Aurora boreal','céu,luz,polo,norte,cores'],['Inércia','movimento,repouso,força,física,Newton'],['Coletivo','grupo,pessoas,conjunto,individual,sociedade'],['Equívoco','erro,engano,confusão,interpretação,mal-entendido'],['Sinfonia','orquestra,música,composição,maestro,instrumentos'],['Hierarquia','ordem,nível,superior,poder,chefia'],['Arbitragem','árbitro,juiz,decisão,conflito,regra'],['Anacronismo','tempo,época,cronologia,passado,erro'],['Espontaneidade','natural,improviso,planejamento,reação,livre'],['Dilema','escolha,decisão,opções,dúvida,problema'],['Hemisfério','metade,terra,norte,sul,esfera'],['Ceticismo','dúvida,crença,questionar,prova,desconfiança'],['Diversidade','diferença,variedade,inclusão,pluralidade,cultura'],['Premonição','futuro,pressentimento,sonho,previsão,acontecer'],['Ilusionismo','mágica,truque,ilusão,palco,enganar'],['Monopólio','mercado,empresa,único,concorrência,controle'],['Coincidência','acaso,encontro,igual,inesperado,sorte'],['Simetria','igual,lado,espelho,forma,eixo'],['Altruísmo','ajudar,generosidade,outro,solidariedade,egoísmo'],['Euforia','alegria,empolgação,felicidade,ânimo,excitação'],['Camuflagem','esconder,disfarce,ambiente,cor,animal'],['Biodiversidade','espécies,natureza,animais,plantas,variedade'],['Quarentena','isolamento,doença,contágio,período,saúde'],['Procrastinação','adiar,tarefa,depois,prazo,preguiça'],['Sintonia','frequência,rádio,conexão,afinidade,harmonia'],['Reputação','imagem,fama,opinião,credibilidade,nome'],['Sustentabilidade','ambiente,futuro,recursos,reciclagem,ecologia'],['Ambiguidade','duplo,sentido,interpretação,confusão,significado'],['Intuição','instinto,sentir,pressentimento,razão,percepção']
].filter(x=>x[1]);
const deck = [...original.map(c=>({...c,difficulty:mediumWords.has(c.word)||['Guarda-chuva','Arco-íris','Controle remoto','Fone de ouvido','Batata frita'].includes(c.word)?'medium':'easy'})),
  ...extra.map(([word,words],i)=>({id:original.length+i,word,banned:words.split(','),difficulty:'hard'}))];
const DEFAULTS={timer:false,seconds:60,score:false,limit:false,rounds:20,difficulty:'medium',shuffle:false,late:true,mode:'individual'};
const TTL=12*60*60;
const uid=()=>crypto.randomUUID();
const token=()=>crypto.randomBytes(24).toString('base64url');
const hash=t=>crypto.createHash('sha256').update(String(t||'')).digest('hex');
const code=()=>Array.from({length:6},()=> 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[crypto.randomInt(32)]).join('');
const displayKey=()=>Array.from({length:10},()=> 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[crypto.randomInt(32)]).join('');
const fail=(message,status=400)=>{throw Object.assign(new Error(message),{status});};
const cleanName=s=>{if(typeof s!=='string'||!s.trim()||s.trim().length>32)fail('Digite um nome de até 32 caracteres.');return s.trim();};
const sameName=(a,b)=>a.localeCompare(b,'pt-BR',{sensitivity:'base'})===0;
const shuffle=a=>{for(let i=a.length-1;i>0;i--){const j=crypto.randomInt(i+1);[a[i],a[j]]=[a[j],a[i]];}return a;};
function settings(input={},previous=DEFAULTS){
  if(!input||typeof input!=='object'||Array.isArray(input))fail('Configurações inválidas.');
  const s={...previous};
  for(const k of ['timer','score','limit','shuffle','late']) if(k in input){if(typeof input[k]!=='boolean')fail('Configuração inválida.');s[k]=input[k];}
  if('seconds'in input){if(![30,60,90,120].includes(input.seconds))fail('Tempo inválido.');s.seconds=input.seconds;}
  if('rounds'in input){if(!Number.isInteger(input.rounds)||input.rounds<1||input.rounds>500)fail('Escolha de 1 a 500 rodadas.');s.rounds=input.rounds;}
  if('difficulty'in input){if(!['easy','medium','hard','mixed'].includes(input.difficulty))fail('Dificuldade inválida.');s.difficulty=input.difficulty;}
  if('mode'in input){if(!['individual','mirror','tv'].includes(input.mode))fail('Modo de exibição inválido.');s.mode=input.mode;}
  return s;
}
function player(name,secret=null){return {id:uid(),name:cleanName(name),auth:secret?hash(secret):null,points:0};}
function createRoom(name,config={}){
  const secret=token(),p=player(name,secret);
  return {secret,room:{code:code(),revision:1,players:[p],captain:p.id,pending:[],displayAuth:null,settings:settings(config),status:'lobby',active:null,round:0,completed:0,hits:0,skips:0,card:null,used:[],revealed:false,deadline:null,remaining:null,cycle:[],updated:Date.now()}};
}
function actor(r,t){
  if(typeof t!=='string'||t.length<10||t.length>100)return null;
  const h=hash(t),p=r.players.find(p=>p.auth===h);
  if(p)return {kind:'player',id:p.id,captain:p.id===r.captain};
  if(r.displayAuth===h)return {kind:'display',captain:false,id:null};
  if(r.pending.some(p=>p.auth===h))return {kind:'pending',captain:false,id:null};
  return null;
}
function draw(r){
  const eligible=deck.filter(c=>r.settings.difficulty==='mixed'||c.difficulty===r.settings.difficulty);
  let available=eligible.filter(c=>!r.used.includes(c.id));
  if(!available.length){r.used=r.used.filter(id=>!eligible.some(c=>c.id===id));available=eligible.filter(c=>c.id!==r.card);}
  const c=available[crypto.randomInt(available.length)];r.used.push(c.id);r.card=c.id;
}
function setupRound(r,now=Date.now()){
  draw(r);r.revealed=r.settings.mode==='individual';
  r.remaining=r.settings.timer?r.settings.seconds*1000:null;
  r.deadline=r.revealed&&r.remaining!==null?now+r.remaining:null;
}
function end(r){r.status='ended';r.revealed=false;r.deadline=null;r.remaining=null;r.card=null;}
function next(r,correct,now=Date.now()){
  const p=r.players.find(p=>p.id===r.active);
  if(correct){r.hits++;if(r.settings.score&&p)p.points++;}else r.skips++;
  r.completed++;
  if(r.settings.limit&&r.completed>=r.settings.rounds){end(r);return;}
  chooseNext(r,now);
}
function chooseNext(r,now=Date.now()){
  const previous=r.active;
  const i=r.players.findIndex(p=>p.id===previous);
  r.cycle=r.cycle.filter(id=>id!==previous&&r.players.some(p=>p.id===id));
  if(!r.cycle.length){
    if(r.settings.shuffle&&r.players.length>1){shuffle(r.players);if(r.players[0].id===previous)r.players.push(r.players.shift());}
    r.cycle=r.players.map(p=>p.id);
    const start=r.settings.shuffle?0:(i+1)%r.players.length;
    r.active=r.players[start].id;
  }else{
    for(let j=1;j<=r.players.length;j++){const p=r.players[(i+j+r.players.length)%r.players.length];if(r.cycle.includes(p.id)){r.active=p.id;break;}}
  }
  r.round=r.completed+1;setupRound(r,now);
}
function start(r,reset=true,now=Date.now()){
  if(r.players.length<2)fail('Adicione pelo menos dois jogadores.');
  if(reset){r.players.forEach(p=>p.points=0);Object.assign(r,{completed:0,hits:0,skips:0,card:null,used:[],cycle:r.players.map(p=>p.id),active:r.players[0].id,round:1});}
  else {r.settings.limit=false;}
  r.status='playing';
  if(reset)setupRound(r,now);else chooseNext(r,now);
}
function state(r,a,now=Date.now()){
  if(!a)fail('Sua sessão não é válida ou foi removida.',401);
  const active=r.players.find(p=>p.id===r.active);
  const me=r.players.find(p=>p.id===a.id);
  const isGuess=a.kind==='player'&&a.id===r.active;
  const visible=r.status==='playing'&&r.revealed&&(
    (a.kind==='display'&&r.settings.mode==='tv') ||
    (a.kind==='player'&&(!isGuess||(a.captain&&r.settings.mode==='mirror')))
  );
  const card=visible?deck.find(c=>c.id===r.card):null;
  const ix=r.players.findIndex(p=>p.id===r.active);
  let following=null;
  if(r.players.length){
    const remaining=r.cycle.filter(id=>id!==r.active&&r.players.some(p=>p.id===id));
    if(remaining.length){for(let i=1;i<=r.players.length;i++){const p=r.players[(ix+i+r.players.length)%r.players.length];if(remaining.includes(p.id)){following=p;break;}}}
    else if(!r.settings.shuffle)following=r.players[(ix+1)%r.players.length];
  }
  return {code:r.code,revision:r.revision,status:r.status,role:a.kind,captain:a.captain,me:me?{id:me.id,name:me.name}:null,guesser:active?{id:active.id,name:active.name}:null,next:following?{id:following.id,name:following.name}:null,
    players:r.players.map(p=>({id:p.id,name:p.name,device:!!p.auth,captain:p.id===r.captain,...(r.settings.score?{points:p.points}:{})})),
    settings:{...r.settings},round:r.round,completed:r.completed,hits:r.hits,skips:r.skips,revealed:r.revealed,deadline:r.deadline,remaining:r.remaining,serverNow:now,displayReady:!!r.displayAuth,
    card:card?{word:card.word,banned:card.banned,difficulty:card.difficulty}:null,
    pending:a.captain?r.pending.map(p=>({id:p.id,name:p.name,target:p.target})):[]};
}
function join(r,name){
  if(r.status!=='lobby'&&!r.settings.late)fail('A entrada durante a partida está desativada.',403);
  name=cleanName(name);
  const p=r.players.find(p=>sameName(p.name,name));
  const secret=token();
  if(p){
    if(p.auth)fail('Este nome já está conectado. Escolha outro nome.',409);
    if(r.pending.some(q=>q.target===p.id))fail('Já há uma solicitação para este jogador.',409);
    if(r.pending.length>=20)fail('Muitas solicitações pendentes.');
    r.pending.push({id:uid(),name,auth:hash(secret),target:p.id});
  }else{
    if(r.players.length>=40)fail('A sala está cheia.');
    const np=player(name,secret);r.players.push(np);if(r.status==='playing')r.cycle.push(np.id);
  }
  return {secret};
}
function expire(r,now=Date.now()){if(r.status==='playing'&&r.deadline!==null&&now>=r.deadline){next(r,false,now);return true;}return false;}
function action(r,a,b,now=Date.now()){
  if(!a?.captain)fail('Somente o capitão pode controlar a partida.',403);
  const target=()=>{const p=r.players.find(p=>p.id===b.id);if(!p)fail('Jogador não encontrado.');return p;};
  const playing=()=>{if(r.status!=='playing')fail('A partida não está em andamento.');};
  const lobby=()=>{if(r.status==='playing')fail('Encerre a partida antes de reiniciar.');};
  switch(b.action){
    case 'settings': {
      const oldMode=r.settings.mode;r.settings=settings(b.settings,r.settings);
      if(oldMode!==r.settings.mode&&r.status==='playing'){
        if(r.settings.mode==='individual'){r.revealed=true;if(r.remaining!==null&&!r.deadline)r.deadline=now+r.remaining;}
        else {if(r.deadline!==null)r.remaining=Math.max(0,r.deadline-now);r.revealed=false;r.deadline=null;}
      }
      return {};
    }
    case 'add':{
      if(r.players.length>=40)fail('A sala está cheia.');
      const name=cleanName(b.name);if(r.players.some(p=>sameName(p.name,name)))fail('Já existe um jogador com esse nome.');
      const p=player(name);r.players.push(p);if(r.status==='playing')r.cycle.push(p.id);return {};
    }
    case 'move':{
      const p=target(),i=r.players.indexOf(p),j=i+(b.direction===-1?-1:b.direction===1?1:0);if(j<0||j>=r.players.length)fail('Posição inválida.');
      [r.players[i],r.players[j]]=[r.players[j],r.players[i]];return {};
    }
    case 'shuffle':shuffle(r.players);return {};
    case 'remove':{
      const p=target();if(p.id===r.captain)fail('Transfira a liderança antes de remover o capitão.');
      const i=r.players.indexOf(p);
      r.players.splice(i,1);r.cycle=r.cycle.filter(id=>id!==p.id);r.pending=r.pending.filter(q=>q.target!==p.id);
      if(r.status==='playing'&&r.players.length<2){end(r);}
      else if(r.status==='playing'&&r.active===p.id){
        r.active=r.players[i%r.players.length].id;
        if(!r.cycle.includes(r.active))r.cycle=r.players.map(p=>p.id);
        setupRound(r,now);
      }
      return {};
    }
    case 'transfer':{const p=target();if(!p.auth)fail('Escolha um jogador com celular conectado.');r.captain=p.id;return {};}
    case 'approve':case 'reject':{
      const ix=r.pending.findIndex(p=>p.id===b.id);if(ix<0)fail('Solicitação não encontrada.');
      const q=r.pending[ix],p=r.players.find(p=>p.id===q.target);if(b.action==='approve'){if(!p||p.auth)fail('Jogador já vinculado.');p.auth=q.auth;}
      r.pending.splice(ix,1);return {};
    }
    case 'display':{const key=displayKey();r.displayAuth=hash(key);return {displayKey:key};}
    case 'revokeDisplay':r.displayAuth=null;return {};
    case 'start':lobby();start(r,true,now);return {};
    case 'continue':if(r.status!=='ended')fail('Finalize a partida primeiro.');start(r,false,now);return {};
    case 'correct':playing();if(!r.revealed)fail('Revele a carta primeiro.');next(r,true,now);return {};
    case 'skip':playing();next(r,false,now);return {};
    case 'swap':playing();draw(r);r.remaining=r.settings.timer?r.settings.seconds*1000:null;r.deadline=r.revealed&&r.remaining!==null?now+r.remaining:null;return {};
    case 'reveal':playing();if(!r.revealed){r.revealed=true;if(r.remaining!==null)r.deadline=now+r.remaining;}return {};
    case 'hide':playing();if(r.settings.mode==='individual')fail('Use a ocultação local no modo individual.');if(r.deadline!==null)r.remaining=Math.max(0,r.deadline-now);r.revealed=false;r.deadline=null;return {};
    case 'end':playing();end(r);return {};
    default:fail('Ação desconhecida.');
  }
}
module.exports={createRoom,actor,state,join,action,expire,deck,DEFAULTS,TTL,fail};
