import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { createSender } from './src/send.mjs'

const sessionId = randomUUID(), cliSessionId = randomUUID()
const input = { sessionId, cliSessionId, requestId: randomUUID(), text: 'echo $(cmd)\n多行 $HOME' }
const row = {sessionId, cliSessionId, status:'active', creationSource:'ordinary-feishu', cliId:'codex', pid:101, chatId:'chat', larkAppId:'bot'}
const live = {
  identity:{sessionId,chatId:'chat',larkAppId:'bot'}, probe:{status:'ok'}, cli:{id:'codex'}, backend:{workerPid:101},
  liveness:'alive', closed:false, parkedOrSuspended:false, turn:'idle'
}
function setup({sessions=[row], obs=live, post, access=async()=>({})}={}) {
  const calls=[]
  const client=createSender({
    access,
    read:async args=>JSON.stringify(args[0]==='list'?{sessions}:obs),
    post:async(_,b)=>{
      calls.push(b)
      if(post) return post(b)
      return {code:200,data:{ok:true,target:b.target,action:'queued',triggerId:'trg-1',turnIdempotencyKey:b.options.turnIdempotencyKey}}
    },
  })
  return {...client,calls}
}
test('exact continuation, no steering or HTTP capture, retried ID remains stable',async()=>{
 const {send,calls}=setup({obs:{...live,turn:'working'}})
 assert.equal((await send(input)).queued,true)
 await send(input)
 assert.deepEqual(calls[0],calls[1])
 assert.deepEqual(calls[0].target,{kind:'turn',sessionId,botId:'bot'})
 assert.deepEqual(calls[0].options,{turnIdempotencyKey:'orca-'+input.requestId})
 assert.equal(calls[0].instruction,input.text)
 assert.equal(calls[0].envelope.trusted,false)
})
test('stale, inactive or ambiguous targets never dispatch',async()=>{
 for(const changes of [{sessions:[]},{sessions:[row,row]},{sessions:[{...row,cliSessionId:randomUUID()}]},
 {obs:{...live,closed:true}},{obs:{...live,identity:{...live.identity,chatId:'wrong'}}},
 {obs:{...live,probe:{status:'unknown'}}},{obs:{...live,backend:{workerPid:9}}},{obs:{...live,turn:'interrupted'}}]){
  const {send,calls}=setup(changes)
  assert.notEqual((await send(input)).status,'submitted')
  assert.equal(calls.length,0)
 }
})
test('malformed IDs, null bytes, oversized and empty text rejected before dispatch', async()=>{
 const {send,calls}=setup()
 for(const change of [{sessionId:'--help'},{requestId:'bad'},{text:'\x00'},{text:' '},{text:'声'.repeat(24000)}])
   assert.equal((await send({...input,...change})).status,'rejected')
 assert.equal(calls.length,0)
})
test('credential and network errors do not leak or retry', async()=>{
 const blocked=setup({access:async()=>{throw Error('private')}})
 assert.doesNotMatch(await blocked.availability(),/private/)
 assert.equal((await blocked.send(input)).status,'rejected')
 for(const post of [()=>{throw Error('private')},()=>({code:500}),()=>({code:200,data:{ok:true,action:'delivered',target:{sessionId:'wrong'}}})]){
  const {send,calls}=setup({post})
  const r=await send(input)
  assert.equal(r.status,'unknown')
  assert.doesNotMatch(r.message,/private/)
  assert.equal(calls.length,1)
 }
})
test('auth, busy and payload conflicts distinguished from ambiguous timeouts',async()=>{
 for(const [code,errorCode,status] of [[401,'','rejected'],[409,'idempotency_conflict','rejected'],[500,'session_not_runnable','busy']]){
  const {send}=setup({post:()=>({code,data:{errorCode}})})
  assert.equal((await send(input)).status,status)
 }
})

import {mirror,topicMatches} from './src/mirror.mjs'
const topic={...row,rootMessageId:'om_root',chatId:'oc_chat',larkAppId:'cli_app',chatType:'p2p',scope:'thread'}
test('only active original topic can be mirrored, never fallback to chat',()=>{
 assert.equal(topicMatches(topic,topic),true)
 for(const change of [{rootMessageId:'om_other'},{rootMessageId:undefined},{chatType:'group'},{scope:'chat'}])
   assert.equal(topicMatches({...topic,...change},topic),false)
 const group={...topic,scope:'chat',chatType:'group'}
 assert.equal(topicMatches(group,group),false)
 assert.equal(topicMatches({...group,currentReplyTarget:{rootMessageId:group.rootMessageId}},group),true)
})
test('plain text is piped through stdin with stable request ID, mismatched receipts fail',async()=>{
 const received=[]
 const run=async(args,body)=>{
  received.push({args,body})
  return JSON.stringify({...topic,ok:true,messageId:'om_new',requestId:'orca-q-'+input.requestId})
 }
 await mirror(topic,input.text,input.requestId,run)
 await mirror(topic,input.text,input.requestId,run)
 assert.deepEqual(received[0],received[1])
 assert.equal(received[0].body,input.text)
 assert.equal(received[0].args.includes(input.text),false)
 assert.ok(received[0].args.includes(topic.rootMessageId))
 await assert.rejects(mirror(topic,'文'.repeat(3000),input.requestId,run),/8192/)
 await assert.rejects(mirror(topic,input.text,input.requestId,async()=>JSON.stringify({ok:true})),/无法确认/)
})
test('opt in only, failed mirror blocks dispatch, partial failure remains explicit',async()=>{
 let copies=0,triggers=0
 const client=createSender({access:async()=>({}),read:async a=>JSON.stringify(a[0]==='list'?{sessions:[topic]}:{...live,identity:topic}),
 sync:async()=>{copies++;if(copies===1)throw Error('同步失败')},
 post:async()=>{triggers++;return {code:403}}})
 const args={...input,expected:topic}
 await client.send(args)
 assert.equal(copies,0)
 assert.equal(triggers,1)
 assert.match((await client.send({...args,mirror:true})).message,/同步失败/)
 assert.equal(triggers,1)
 assert.match((await client.send({...args,mirror:true})).message,/提问已同步至飞书.*拒绝授权/)
 assert.equal(triggers,2)
})
