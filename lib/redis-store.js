'use strict';
const {TTL,fail}=require('./room-engine');
const url=()=>process.env.UPSTASH_REDIS_REST_URL||process.env.KV_REST_API_URL;
const auth=()=>process.env.UPSTASH_REDIS_REST_TOKEN||process.env.KV_REST_API_TOKEN;
async function command(args){
  if(!url()||!auth())fail('As salas online ainda não foram configuradas pelo administrador. O modo clássico continua disponível.',503);
  const response=await fetch(url(),{method:'POST',headers:{Authorization:'Bearer '+auth(),'Content-Type':'application/json'},body:JSON.stringify(args),signal:AbortSignal.timeout(5000)});
  if(!response.ok)fail('Conexão com as salas indisponível. Tente novamente.',503);
  const json=await response.json();if(json.error)fail('Conexão com as salas indisponível. Tente novamente.',503);return json.result;
}
// Keep preview games separate from real games, even on a shared free Redis database.
const namespace=process.env.VERCEL_ENV==='production'?'dsd:prod:':'dsd:preview:';
const key=c=>namespace+'room:'+c;
const CAS="if redis.call('GET', KEYS[1]) == ARGV[1] then redis.call('SET', KEYS[1], ARGV[2], 'EX', ARGV[3]); return 1 else return 0 end";
module.exports={
  get:c=>command(['GET',key(c)]),
  create:(c,raw)=>command(['SET',key(c),raw,'NX','EX',TTL]),
  cas:(c,old,raw)=>command(['EVAL',CAS,1,key(c),old,raw,TTL]),
  async rate(ip,scope,max){
    const script="local count=redis.call('INCR',KEYS[1]); if count==1 then redis.call('EXPIRE',KEYS[1],60) end; return count";
    const count=await command(['EVAL',script,1,namespace+'rate:'+scope+':'+ip]);if(count>max)fail('Muitas tentativas. Aguarde um minuto.',429);
  }
};
