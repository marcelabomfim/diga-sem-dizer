'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const E=require('../lib/room-engine');
const {createService}=require('../lib/room-service');
const memory=()=>{
 const m=new Map();return {rate:async()=>{},get:async k=>m.get(k)||null,create:async(k,v)=>{if(m.has(k))return null;m.set(k,v);return 'OK'},cas:async(k,o,v)=>{if(m.get(k)!==o)return 0;m.set(k,v);return 1}};
};
async function setup(settings={}){
 const service=createService(memory());
 const created=await service({action:'create',name:'Capitã Teste',settings});
 const code=created.room.code,cap=created.secret;
 const request=(secret,action,more={})=>service({code,secret,action,...more});
 const join=async name=>service({action:'join',code,name});
 const ani=await join('Jogadora Teste');
 const a=ani.secret;
 const capAction=async(action,more={},secret=cap)=>{const {room}=await request(secret,'state');return request(secret,action,{revision:room.revision,...more})};
 return {code,cap,a,request,join,capAction,created};
}
test('default settings and original deck preserved, every card has five forbidden words',()=>{
 assert.equal(require('../deck-original.json').length,152);
 assert.deepEqual(E.DEFAULTS,{timer:false,seconds:60,score:false,limit:false,rounds:20,difficulty:'medium',shuffle:false,late:true,mode:'individual'});
 assert.ok(E.deck.length>190);
 for(const c of E.deck)assert.equal(c.banned.length,5,c.word);
});
test('captain only; current guesser never receives card, next player rotates',async()=>{
 const {cap,a,request,capAction}=await setup();
 let s=(await capAction('start')).room;
 assert.equal(s.guesser.name,'Capitã Teste');assert.equal(s.card,null);assert.equal(s.captain,true);
 const helper=(await request(a,'state')).room;assert.ok(helper.card);
 await assert.rejects(request(a,'correct',{revision:helper.revision}),{status:403});
 s=(await capAction('correct')).room;assert.equal(s.guesser.name,'Jogadora Teste');assert.ok(s.card);assert.equal(s.hits,1);
 assert.equal((await request(a,'state')).room.card,null);
 assert.equal(s.players[0].points,undefined);
 await assert.rejects(request('invalid','state'),{status:401});
});
test('manual players share queue, receive points, link later with explicit approval',async()=>{
 const {cap,a,request,join,capAction}=await setup({score:true});
 await capAction('add',{name:'Pessoa sem celular'});
 let s=(await capAction('start')).room;
 await capAction('correct');s=(await capAction('skip')).room;
 assert.equal(s.guesser.name,'Pessoa sem celular');assert.ok(s.card);assert.ok((await request(a,'state')).room.card);
 const linked=await join('Pessoa sem celular');assert.equal(linked.room.role,'pending');assert.equal(linked.room.card,null);
 s=(await request(cap,'state')).room;assert.equal(s.pending.length,1);
 await capAction('approve',{id:s.pending[0].id});
 assert.equal((await request(linked.secret,'state')).room.card,null);
 s=(await capAction('correct')).room;assert.equal(s.players.find(p=>p.name==='Pessoa sem celular').points,1);assert.equal(s.players[0].points,1);
});
test('mirrored captain sees card after explicit reveal; next turn hides screen',async()=>{
 const {cap,a,request,capAction}=await setup({mode:'mirror'});
 let s=(await capAction('start')).room;assert.equal(s.card,null);assert.equal(s.revealed,false);
 s=(await capAction('reveal')).room;assert.ok(s.card);assert.ok((await request(a,'state')).room.card);
 s=(await capAction('correct')).room;assert.equal(s.revealed,false);assert.equal(s.card,null);
 s=(await capAction('reveal')).room;assert.ok(s.card);assert.equal((await request(a,'state')).room.card,null);
});
test('TV is separate, does not join queue, cannot control; captain guesser kept secret',async()=>{
 const {cap,a,request,capAction}=await setup({mode:'tv'});
 await capAction('add',{name:'Pessoa sem celular'});
 const display=(await capAction('display')).displayKey;
 const tv=await request(display,'connectDisplay');assert.equal(tv.room.role,'display');assert.equal(tv.room.players.length,3);
 await capAction('start');assert.equal((await request(display,'state')).room.card,null);
 let s=(await capAction('reveal')).room;assert.equal(s.card,null);assert.ok((await request(display,'state')).room.card);
 await assert.rejects(request(display,'correct',{revision:s.revision}),{status:403});
 await capAction('correct');assert.equal((await request(display,'state')).room.card,null);
 await capAction('reveal');assert.equal((await request(a,'state')).room.card,null);
 await capAction('revokeDisplay');await assert.rejects(request(display,'state'),{status:401});
});
test('difficulty, repeat avoidance, swap retains guesser; round limit and continue',async()=>{
 const {capAction}=await setup({difficulty:'hard',limit:true,rounds:2,score:true});
 let s=(await capAction('start')).room;
 s=(await capAction('skip')).room;const words=new Set([s.card.word]);
 for(let i=0;i<20;i++){s=(await capAction('swap')).room;assert.equal(s.guesser.name,'Jogadora Teste');assert.equal(s.card.difficulty,'hard');assert.ok(!words.has(s.card.word));words.add(s.card.word);}
 s=(await capAction('correct')).room;assert.equal(s.status,'ended');assert.equal(s.completed,2);assert.equal(s.players.find(p=>p.name==='Jogadora Teste').points,1);
 s=(await capAction('continue')).room;assert.equal(s.status,'playing');assert.equal(s.settings.limit,false);assert.equal(s.round,3);
});
test('timer expires server-side, TV reveal starts timer, settings affect next word',()=>{
 const {room,secret}=E.createRoom('Cap',{timer:true,seconds:30,mode:'tv'});
 const a=E.actor(room,secret);E.action(room,a,{action:'add',name:'Família'});
 E.action(room,a,{action:'start'},1000);assert.equal(room.deadline,null);assert.equal(E.expire(room,999999),false);
 E.action(room,a,{action:'reveal'},2000);assert.equal(room.deadline,32000);
 E.action(room,a,{action:'hide'},12000);assert.equal(room.remaining,20000);assert.equal(room.deadline,null);
 E.action(room,a,{action:'reveal'},13000);assert.equal(room.deadline,33000);
 assert.equal(E.expire(room,32999),false);assert.equal(E.expire(room,33000),true);assert.equal(room.round,2);assert.equal(room.deadline,null);
});
test('transfer captain authority; stale double click cannot advance twice',async()=>{
 const {cap,a,request,capAction}=await setup();
 let s=(await capAction('start')).room;
 const rev=s.revision;
 const both=await Promise.allSettled([request(cap,'correct',{revision:rev}),request(cap,'correct',{revision:rev})]);
 assert.equal(both.filter(x=>x.status==='fulfilled').length,1);
 s=(await request(cap,'state')).room;assert.equal(s.completed,1);
 await capAction('transfer',{id:s.players.find(p=>p.name==='Jogadora Teste').id});
 s=(await request(a,'state')).room;assert.equal(s.captain,true);assert.equal(s.card,null);
 await assert.rejects(request(cap,'skip',{revision:s.revision}),{status:403});
 await capAction('skip',{},a);assert.equal((await request(a,'state')).room.guesser.name,'Capitã Teste');
});
test('manual removal, late join disabled, invalid settings',async()=>{
 const {capAction,join}=await setup({late:false});
 await capAction('add',{name:'Pessoa extra'});let s=(await capAction('start')).room;
 await assert.rejects(join('Jogador extra'),{status:403});
 await assert.rejects(capAction('settings',{settings:{rounds:0}}),{status:400});
 s=(await capAction('remove',{id:s.players.find(p=>p.name==='Pessoa extra').id})).room;assert.equal(s.players.length,2);
});
