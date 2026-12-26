'use strict';
const {createService}=require('../lib/room-service');
const store=require('../lib/redis-store');
const service=createService(store);
module.exports=async function handler(req,res){
  res.setHeader('Cache-Control','no-store, private, max-age=0');
  res.setHeader('Content-Type','application/json; charset=utf-8');
  if(req.method!=='POST'){res.statusCode=405;res.setHeader('Allow','POST');return res.end(JSON.stringify({error:'Método não permitido.'}));}
  try{
    const body=typeof req.body==='string'?JSON.parse(req.body):req.body;
    if(JSON.stringify(body||{}).length>6000){res.statusCode=413;return res.end(JSON.stringify({error:'Requisição muito grande.'}));}
    const ip=String(req.headers['x-real-ip']||req.headers['x-forwarded-for']||req.socket?.remoteAddress||'unknown').split(',')[0];
    const result=await service(body,ip);res.statusCode=200;res.end(JSON.stringify(result));
  }catch(error){res.statusCode=error.status||500;res.end(JSON.stringify({error:error.status?error.message:'Erro de conexão. Tente novamente.'}));}
};
