import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {makeService} from './src/service.mjs'
import {deliveries} from './src/delivery.mjs'
const s={sessionId:randomUUID(),cliSessionId:randomUUID(),cliId:'codex',larkAppId:'bot',chatId:'chat',scope:'thread',rootMessageId:'root',creationSource:'ordinary-feishu'}
function fixture(){
 const calls=[]
 const state={identity:{...s},liveness:'alive',probe:{status:'ok'},turn:'idle',queue:{pendingCount:0}}
 const row={...s}
 const api=makeService({
   query:async cmd=>cmd==='observe'?{daemons:[{sessions:[state]}]}:{sessions:[row]},
   availability:async()=>null,modelInfo:async()=>'test',history:async()=>({messages:[],before:null}),
   send:async arg=>{calls.push(arg);await new Promise(r=>setTimeout(r,20));return {status:'submitted'}}
 })
 return {api,calls,state,row}
}
const input=async api=>({...((await api('sessions',{})).sessions[0]),text:'test',requestId:randomUUID()})
test('changed original session, even with identical title, cannot receive a stale draft',async()=>{
 const {api,row,calls}=fixture(),data=await input(api)
 row.cliSessionId=randomUUID()
 await assert.rejects(api('send',data),/已变化/)
 assert.equal(calls.length,0)
})
test('concurrent double submit is gated; working can queue once; unknown queue blocks',async()=>{
 const {api,state,calls}=fixture(),data=await input(api)
 state.turn='working'
 const results=await Promise.allSettled([api('send',data),api('send',data)])
 assert.equal(results.filter(r=>r.status==='fulfilled').length,1)
 assert.equal(calls.length,1)
 state.queue.pendingCount='unknown'
 await assert.rejects(api('send',data))
 assert.equal(calls.length,1)
})
test('correct bot and thread required for Feishu receipt; delivery replaces marker by ID',async()=>{
 const receipt='om_'+'a'.repeat(32),msg={messageId:receipt,senderType:'app',senderId:'bot',rootId:'root',content:'answer'}
 for(const patch of [{},{senderId:'wrong'},{rootId:'other'},{messageId:'wrong'}]){
  const resolve=deliveries(async()=>({...msg,...patch}))
  const page={messages:[{id:'one',deliveryId:receipt,text:'BOTMUX_NOTHING_TO_SEND'}]}
  const first=await resolve(s,page)
  assert.equal(first.messages[0].delivery,'loading')
  await new Promise(r=>setImmediate(r))
  const answer=await resolve(s,page)
  assert.equal(answer.messages[0].id,'one')
  assert.equal(answer.messages[0].text==='answer',!Object.keys(patch).length)
  assert.ok(!JSON.stringify(answer).includes(receipt))
 }
})
