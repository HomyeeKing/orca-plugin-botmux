import {test} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {createSession,privateChat,renameSession} from './src/manage.mjs'

const session={larkAppId:'cli_bot',chatId:'oc_private',chatType:'p2p',creationSource:'ordinary-feishu',sessionId:randomUUID()}
const input={mode:'feishu',botKey:session.larkAppId,title:'Demo',text:'first question',requestId:randomUUID()}
const first={...session,sessionId:randomUUID(),rootMessageId:'om_new',creationSource:'http'}
function fixture(replayed=false){
  const calls=[]
  const access=async()=>({})
  const send=async (_,payload)=>{
    calls.push(payload)
    const dry=payload.options?.dryRun
    return {code:200,data:{action:dry?'dry_run':'queued',ok:true,target:{chatId:session.chatId,sessionId:dry?undefined:first.sessionId}}}
  }
  const post=async (args,body)=>{
    calls.push({args,body})
    return JSON.stringify({ok:true,replayed,larkAppId:session.larkAppId,chatId:session.chatId,messageId:first.rootMessageId,requestId:'orca-topic-'+input.requestId})
  }
  return {calls,run:(rows,patch={})=>createSession({...input,...patch},rows,access,send,post)}
}
test('Feishu creation posts once to the unique private chat, then targets only that root',async()=>{
  const {run,calls}=fixture()
  const r=await run([session,{...session,chatType:'group',chatId:'oc_group'}])
  assert.equal(r.id,first.sessionId)
  assert.equal(calls[0].options.dryRun,true)
  assert.equal(calls[1].body,input.text)
  assert.deepEqual(calls[1].args,['post','--bot',session.larkAppId,'--chat-id',session.chatId,'--request-id','orca-topic-'+input.requestId,'--text-file','-'])
  assert.deepEqual(calls[2].target,{kind:'turn',botId:session.larkAppId,chatId:session.chatId,rootMessageId:'om_new'})
  assert.equal(calls[2].options,undefined)
})
test('replayed roots never trigger twice, even after worker restart',async()=>{
  const {run,calls}=fixture(true)
  assert.equal((await run([session,first])).id,first.sessionId)
  await assert.rejects(run([session]),/未重复/)
  assert.equal(calls.length,4)
})
test('reject ambiguous destinations, invalid mode, titles and oversize before any post',async()=>{
  const {run,calls}=fixture()
  assert.equal(privateChat([{...session,chatType:'group'}],session.larkAppId),undefined)
  await assert.rejects(run([session,{...session,chatId:'oc_other'}]))
  await assert.rejects(run([session],{mode:'anything'}))
  await assert.rejects(run([session],{title:'invalid\nextra'}))
  await assert.rejects(run([session],{text:'文'.repeat(2800)}))
  await assert.rejects(renameSession(session.sessionId,'x'.repeat(201)))
  await assert.rejects(renameSession('../other','valid'))
  assert.equal(calls.length,0)
})
