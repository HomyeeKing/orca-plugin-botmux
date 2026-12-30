// Resolve only the exact outgoing receipts in this rollout. A thread must
// match both bot and root. Group threads are resolved against the session reply targets.
/**
 * @typedef {{rootMessageId?:string}} Reply
 * @typedef {{sessionId:string,cliSessionId?:string,larkAppId:string,chatId:string,scope?:string,rootMessageId?:string,replyThreadAliases?:Record<string,unknown>,currentReplyTarget?:Reply,replyTargets?:Record<string,Reply>}} Destination
 * @typedef {{messageId:string,senderType:string,senderId:string,rootId:string,content?:string}} Receipt
 * @typedef {{sessionId?:string,chatId?:string,messages?:Receipt[]} & Partial<Receipt>} ReceiptResult
 * @typedef {Awaited<ReturnType<typeof import('./history.mjs').history>>} Page
 * @param {(...args:string[])=>Promise<ReceiptResult>} read
 */
export function deliveries(read) {
  /** @type {Map<string, {text?:string,expires:number}>} */
  const cache=new Map()
  /** @type {Map<string,boolean>} */
  const pending=new Map()
  /** @param {Destination} s */
  function roots(s){
    return new Set((s.scope==='thread'?[s.rootMessageId]:[
      ...Object.keys(s.replyThreadAliases||{}),s.currentReplyTarget?.rootMessageId,
      ...Object.values(s.replyTargets||{}).map(t=>t?.rootMessageId)
    ]).filter(Boolean))
  }
  /** @param {Destination} s @param {string[]} ids */
  function fetchBatch(s,ids){
    const thread=roots(s).size>0
    const args=thread ? ['quoted',...ids,'--no-download'] :
      ['history','--scope','session','--view','full','--limit','80']
    return read(...args,'--session-id',s.sessionId).then(result=>{
      if(result.sessionId && result.sessionId!==s.sessionId)return []
      if(!thread && (result.chatId!==s.chatId || result.sessionId!==s.sessionId))return []
      return (result.messages||[result]).filter(m=>
        ids.includes(/** @type {string} */ (m.messageId)) && m.senderType==='app' && m.senderId===s.larkAppId &&
        (!thread || roots(s).has(m.rootId)) && typeof m.content==='string' && m.content.trim())
    })
  }
  return /** @param {Destination} s @param {Page} page */ async function enrich(s,page){
    const key=[s.sessionId,s.cliSessionId,s.larkAppId,s.chatId,s.rootMessageId].join('/')
    const now=Date.now()
    const ids=[...new Set(page.messages.map(m=>m.deliveryId).filter(/** @returns {id is string} */ id=>/^om_[a-z0-9]{32}$/i.test(/** @type {string} */ (id))))]
    const missing=ids.filter(id=>(cache.get(key+id)?.expires||0)<now)
    const thread=roots(s).size>0
    // Fetch the most recent card independently, so older cards cannot delay a reply.
    const batches=thread?[missing.slice(-1),missing.slice(-20,-1)]:[missing.slice(-20)]
    for(const batch of batches){
      if(!batch.length || batch.some(id=>pending.has(key+id)))continue
      if(!thread && pending.has(key))continue
      void fetchBatch(s,batch).catch(()=>[]).then(rows=>{
        for(const id of batch){
          const text=rows.find(m=>m.messageId===id)?.content
          cache.set(key+id,{text,expires:Date.now()+(text?3600000:60000)})
        }
        while(cache.size>500)cache.delete(/** @type {string} */ (cache.keys().next().value))
      }).finally(()=>{for(const id of batch)pending.delete(key+id);if(!thread)pending.delete(key)})
      for(const id of batch)pending.set(key+id,true)
      if(!thread)pending.set(key,true)
    }
    // Never block the first frame on the Feishu API. Subsequent polls
    // update these same message IDs in place.
    return {...page,messages:page.messages.map(m=>{
      if(m.deliveryId===undefined)return m
      const {deliveryId,...msg}=m
      const item=cache.get(key+deliveryId)
      const delivery=item?.text?'sent':(!deliveryId||item)?'unavailable':'loading'
      const text=item?.text||(delivery==='loading'?'正在读取飞书回复…':'未能核对这条回复，请在飞书原会话查看。')
      return {...msg,text,delivery}
    })}
  }
}
