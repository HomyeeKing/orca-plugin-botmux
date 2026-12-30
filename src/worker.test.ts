import { assert, mockHost, mountWorker, test } from 'orca/testing'
import * as main from './worker'

// Uses real host read-only calls. Never sends to a conversation.
test('BotMux lists distinct sessions, reads the same timeline and rejects stale bindings',async()=>{
  const worker=await mountWorker(main,{host:mockHost({})})
  try{
    const {sessions}=await worker.request('sessions',{})
    assert.equal(sessions.length,new Set(sessions.map(s=>s.id)).size)
    const active=sessions.find(s=>s.alive&&s.model)
    if(!active)throw Error('需要至少一条有历史的在线会话')
    const {id,binding}=active
    const first=await worker.request('history',{id,binding})
    assert.ok(first.messages.length>0)
    const second=await worker.request('history',{id,binding})
    assert.equal(new Set(second.messages.map(m=>m.id)).size,second.messages.length)
    let rejected=false
    try{await worker.request('history',{id,binding:'stale'})}catch{rejected=true}
    assert.ok(rejected)
  }finally{await worker.deactivate()}
})
