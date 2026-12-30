import {dashboard,trigger} from './send.mjs'
import {createIndependent} from './independent.mjs'
import {runPost} from './mirror.mjs'

const uuid=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i

/** @param {unknown} title @param {number} max */
function name(title,max){
  if(typeof title!=='string'||title.length>max||/[\x00-\x1f\x7f-\x9f]/.test(title))
    throw Error('请使用单行会话名称，最多 '+max+' 个字符。')
  return title.trim().replace(/\s+/g,' ')
}

/** @param {string} id @param {string} title */
export async function renameSession(id,title){
  const value=name(title,200)
  if(!value || !uuid.test(id))throw Error('请输入有效的会话名称。')
  const connection=await dashboard().catch(()=>{throw Error('无法连接 BotMux Dashboard。')})
  const {code,data}=await trigger(connection,{title:value},id).catch(()=>{throw Error('保存结果未知，请刷新会话列表。')})
  if(code!==200||!data?.ok||!data.title)throw Error('BotMux 未确认改名，请刷新并检查会话。')
  return {title:data.title,message:'已更新 BotMux 会话名称。'}
}

/** @typedef {import('./service.mjs').SessionRow} Row
 * @typedef {{botKey:string,mode:string,text:string,title:string,requestId:string}} Create
 * @param {Row[]} rows @param {string} bot */
export function privateChat(rows,bot){
  const chats=new Set(rows.filter(s=>s.larkAppId===bot && s.creationSource==='ordinary-feishu' &&
    s.chatType==='p2p' && /^oc_\w+$/.test(s.chatId)).map(s=>s.chatId))
  return chats.size===1?[...chats][0]:undefined
}

/** @param {Create} input @param {Row[]} rows */
export async function createSession(input,rows,access=dashboard,send=trigger,post=runPost){
  const {botKey,mode,requestId}=input
  const title=name(input.title,50)
  const text=typeof input.text==='string'?input.text.trim():''
  if(!/^cli_\w+$/.test(botKey)||!rows.some(s=>s.larkAppId===botKey)||!uuid.test(requestId)||
      !['independent','feishu'].includes(mode)||!text||text.includes('\0')||text.length>12000)
    throw Error('机器人、模式或首条消息无效。')
  const connection=await access().catch(()=>{throw Error('无法连接 BotMux Dashboard。')})
  if(mode==='independent')return createIndependent({botKey,title,text,requestId},payload=>send(connection,payload))
  const chatId=privateChat(rows,botKey)
  if(!chatId)throw Error('无法唯一确定机器人的私聊，请先在飞书中与该机器人私聊。')
  if(Buffer.byteLength(text)>8192)throw Error('飞书首条消息最多 8192 字节。')
  const key='orca-topic-'+requestId
  const payload={
    target:{kind:'turn',botId:botKey,chatId},
    source:{type:'webhook',connectorId:'orca',requestId},
    instruction:text,envelope:{format:'json',sourceName:'Orca',trusted:false},
    presentation:{title:title||Array.from(text).slice(0,40).join('')}
  }
  const probe=await send(connection,{...payload,options:{dryRun:true},presentation:{...payload.presentation,topicMessage:'Orca'}})
  if(probe.code!==200 || !probe.data?.ok || probe.data.action!=='dry_run'||probe.data.target?.chatId!==chatId)
    throw Error('BotMux 未确认私聊可用，尚未发送。')
  // A fresh root prevents chat-scoped routing from continuing a previous turn.
  let receipt
  try{
    receipt=JSON.parse(await post(['post','--bot',botKey,'--chat-id',chatId,'--request-id',key,'--text-file','-'],text))
  }catch{throw Error('无法确认飞书首条消息，请先检查原私聊。')}
  const rootMessageId=receipt?.messageId
  if(!receipt?.ok||receipt.larkAppId!==botKey||receipt.chatId!==chatId||receipt.requestId!==key||
    !/^om_\w+$/.test(rootMessageId))throw Error('无法核对飞书话题，未提交给 Agent。')
  const existing=rows.find(s=>s.rootMessageId===rootMessageId&&s.chatId===chatId&&s.larkAppId===botKey)
  if(existing)return {id:existing.sessionId,message:'此话题已经创建。'}
  if(receipt.replayed!==false) throw Error('已投递过这条消息，请刷新列表核对，未重复提交。')
  const uncertain='飞书已发布首条消息，未确认会话创建结果。请检查私聊和会话列表，勿重复提交。'
  const {code,data}=await send(connection,{...payload,target:{...payload.target,rootMessageId}})
    .catch(()=>{throw Error(uncertain)})
  const id=data?.target?.sessionId
  if(code!==200 || !data?.ok || data.target?.chatId!==chatId || !id || !uuid.test(id) ||
     rows.some(s=>s.sessionId===id) || !['queued','delivered'].includes(data.action??''))throw Error(uncertain)
  return {id,message:'飞书话题已创建，正在等待回复。'}
}
