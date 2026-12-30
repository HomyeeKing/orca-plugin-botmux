// An HTTP virtual chat has no Feishu destination. Keep both new and follow-up
// turns in async response mode, even if the caller supplies extra fields.
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i
const prefix = 'http_async_'

/** @param {string} id */
function virtual(id) {
  return typeof id === 'string' && id.startsWith(prefix) && uuid.test(id.slice(prefix.length))
}

/** @param {{creationSource?:string,chatId:string}} s */
export function isIndependent(s) {
  return s.creationSource === 'http' && virtual(s.chatId)
}

/**
 * @typedef {{botKey:string,text:string,requestId:string}} Prompt
 * @typedef {{sessionId:string,chatId:string}} Target
 * @typedef {{ok?:boolean,triggerId?:string,action?:string,errorCode?:string,idempotencyKey?:string,turnIdempotencyKey?:string,target?:{sessionId?:string,chatId?:string}}} Receipt
 * @typedef {(payload:object)=>Promise<{code:number,data?:Receipt}>} Post
 */

/** @param {Prompt} input @param {Post} post @param {Target|null} target @param {string} [title] */
async function submit({botKey,text,requestId},post,target,title) {
  if (typeof botKey !== 'string' || !/^cli_[a-zA-Z0-9_]+$/.test(botKey) ||
      typeof requestId !== 'string' || !uuid.test(requestId) ||
      typeof text !== 'string' || !text.trim() || text.includes('\0') || text.length>12000)
    throw Error('机器人、请求编号或消息无效。')
  const key = 'orca-'+requestId
  const field = target ? 'turnIdempotencyKey' : 'idempotencyKey'
  const payload = {
    source:{type:'webhook',connectorId:'orca',requestId},
    target:{kind:'turn',botId:botKey,...(target && {sessionId:target.sessionId})},
    instruction:text,
    envelope:{format:'json',sourceName:'Orca',trusted:false},
    options:{asyncReturnSessionId:true,[field]:key},
    ...(title && {presentation:{title}}),
  }
  const uncertain='独立会话提交结果未知，请刷新并检查会话，勿重复提交。'
  let response
  try { response=await post(payload) } catch { throw Error(uncertain) }
  const {code,data}=response
  if (code===401 || code===403) throw Error('BotMux 拒绝授权，请检查 Dashboard 权限。')
  if (data?.errorCode==='idempotency_conflict') throw Error('该请求编号已用于另一条消息，请核对会话。')
  if (data?.errorCode==='session_not_runnable') throw Error('独立会话暂不能接收消息，请稍后重试。')
  if (code===404 || data?.errorCode==='session_not_found') throw Error('找不到独立会话或机器人，请刷新。')
  if (code===400 || code===422 || code===413) throw Error('BotMux 拒绝请求，请检查消息和会话名称。')
  const id=data?.target?.sessionId
  const chat=data?.target?.chatId
  if (code!==200 || data?.ok!==true || !data.triggerId || data[field]!==key ||
      !['queued','delivered','completed'].includes(data.action??'') ||
      typeof id!=='string' || !uuid.test(id) || !chat || !virtual(chat) ||
      (target && (id!==target.sessionId || chat!==target.chatId))) throw Error(uncertain)
  return id
}

/** @param {Prompt & {title?:string}} input @param {Post} post */
export async function createIndependent(input,post) {
  const title=input.title??''
  if(typeof title!=='string' || title.length>200 || title.includes('\0')) throw Error('独立会话名称无效。')
  const fallback=typeof input.text==='string'?input.text.trim().slice(0,50):''
  const id=await submit(input,post,null,title.trim() || fallback)
  return {id,message:'独立会话已创建，正在等待回复。'}
}

/** @param {Prompt & Target} input @param {Post} post */
export async function sendIndependent(input,post) {
  const {sessionId,chatId}=input
  if (typeof sessionId!=='string' || !uuid.test(sessionId) || !virtual(chatId))
    throw Error('独立会话绑定无效，未提交。')
  await submit(input,post,{sessionId,chatId})
  return {status:'submitted',message:'独立会话已接收，等待回复。'}
}
