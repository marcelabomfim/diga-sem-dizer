'use strict';
const eng=require('./room-engine');
const crypto=require('node:crypto');
function createService(store){
  return async function service(b,ip='unknown'){
    if(!b||typeof b!=='object'||Array.isArray(b)||typeof b.action!=='string')eng.fail('Requisição inválida.');
    if(b.action==='create'){
      await store.rate(crypto.createHash('sha256').update(ip).digest('hex'),'create',6);
      for(let i=0;i<8;i++){
        const {room,secret}=eng.createRoom(b.name,b.settings);
        if(await store.create(room.code,JSON.stringify(room)))return {secret,room:eng.state(room,eng.actor(room,secret))};
      }eng.fail('Não foi possível criar a sala. Tente novamente.',503);
    }
    const code=String(b.code||'').trim().toUpperCase();
    if(!/^[A-HJ-NP-Z2-9]{6}$/.test(code))eng.fail('Código da sala inválido.');
    if(b.action==='join'||b.action==='connectDisplay')await store.rate(crypto.createHash('sha256').update(ip).digest('hex'),'join',40);
    for(let attempt=0;attempt<5;attempt++){
      const raw=await store.get(code);if(!raw)eng.fail('Sala não encontrada ou expirada.',404);
      const r=JSON.parse(raw);
      let a=eng.actor(r,b.secret),out={},changed=false;
      if(b.action==='join'){out=eng.join(r,b.name);a=eng.actor(r,out.secret);changed=true;}
      else if(b.action==='connectDisplay'){
        if(a?.kind!=='display')eng.fail('Código de exibição incorreto ou revogado.',401);
      }else{
        if(!a)eng.fail('Sua sessão não é válida ou foi removida.',401);
        const expired=eng.expire(r);
        if(expired){r.revision++;r.updated=Date.now();if(!await store.cas(code,raw,JSON.stringify(r)))continue;
          if(b.action==='state')return {room:eng.state(r,a)};
          eng.fail('A rodada terminou. Veja a nova vez e tente novamente.',409);}
        if(b.action!=='state'){
          if(b.revision!==r.revision)eng.fail('A sala mudou. Atualize e tente novamente.',409);
          out=eng.action(r,a,b);changed=true;a=eng.actor(r,b.secret);
        }
      }
      if(changed){r.revision++;r.updated=Date.now();if(!await store.cas(code,raw,JSON.stringify(r)))continue;}
      return {...out,room:eng.state(r,a)};
    }eng.fail('A sala mudou. Tente novamente.',409);
  };
}
module.exports={createService};
