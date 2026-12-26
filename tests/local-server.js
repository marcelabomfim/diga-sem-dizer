'use strict';
// Local development only: volatile, in-process storage; production uses Redis.
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {createService}=require('../lib/room-service');
const map=new Map();
const service=createService({rate:async()=>{},get:async k=>map.get(k)||null,create:async(k,v)=>{if(map.has(k))return null;map.set(k,v);return 'OK'},cas:async(k,old,v)=>{if(map.get(k)!==old)return 0;map.set(k,v);return 1}});
const root=path.resolve(__dirname,'..');
http.createServer(async(req,res)=>{
 const url=new URL(req.url,'http://localhost');
 if(url.pathname==='/api/room'&&req.method==='POST'){
   try{let raw='';for await(const ch of req)raw+=ch;const data=await service(JSON.parse(raw));res.setHeader('Content-Type','application/json');res.end(JSON.stringify(data));}
   catch(e){res.statusCode=e.status||500;res.setHeader('Content-Type','application/json');res.end(JSON.stringify({error:e.message}));}
   return;
 }
 const file=path.resolve(root,'.'+(url.pathname==='/'?'/index.html':url.pathname));if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||fs.statSync(file).isDirectory()){res.statusCode=404;res.end('Not found');return;}
 const ext=path.extname(file);res.setHeader('Content-Type',({'html':'text/html','js':'application/javascript','css':'text/css','svg':'image/svg+xml','webmanifest':'application/manifest+json'})[ext.slice(1)]||'application/octet-stream');fs.createReadStream(file).pipe(res);
}).listen(Number(process.env.PORT)||3000,'0.0.0.0',()=>console.log('Local game running'));
