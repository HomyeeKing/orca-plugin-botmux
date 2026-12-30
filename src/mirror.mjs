import {execFile} from 'node:child_process'
import {homedir} from 'node:os'
import {join} from 'node:path'

/** @typedef {{larkAppId:string,chatId:string,rootMessageId?:string,scope?:string,chatType:string,currentReplyTarget?:{rootMessageId?:string}}} Topic */
/** @param {Topic} s @param {{rootMessageId?:string,chatType?:string,scope?:string}} live */
export function topicMatches(s,live){
  return !!s.rootMessageId && /^om_[a-zA-Z0-9_]+$/.test(s.rootMessageId) &&
    /^oc_[a-zA-Z0-9_]+$/.test(s.chatId) && /^cli_[a-zA-Z0-9_]+$/.test(s.larkAppId) &&
    s.rootMessageId===live.rootMessageId && s.scope===live.scope && s.chatType===live.chatType &&
    (s.scope==='thread'||(s.scope==='chat' && s.chatType==='group' && s.currentReplyTarget?.rootMessageId===s.rootMessageId))
}
/** @param {string[]} args @param {string} body @returns {Promise<string>} */
export function runPost(args,body){
  return new Promise((resolve,reject)=>{
    const proc=execFile(join(homedir(),'.botmux/bin/botmux'),args,
      {timeout:12000,maxBuffer:65536,encoding:'utf8'},(error,out)=>error?reject(error):resolve(out))
    proc.stdin?.on('error',reject)
    proc.stdin?.end(body)
  })
}
/** @param {Topic} s @param {string} text @param {string} uuid @param {typeof runPost} [run] */
export async function mirror(s,text,uuid,run=runPost){
  const body=text
  if(Buffer.byteLength(body)>8192) throw Error('同步内容超过飞书 8192 字节上限，请缩短提问或关闭同步。未提交给 Agent。')
  const key='orca-q-'+uuid
  if(!s.rootMessageId)throw Error('无法确认原话题，未发送。')
  try{
    const out=await run(['post','--bot',s.larkAppId,'--chat-id',s.chatId,'--into',s.rootMessageId,
      '--request-id',key,'--text-file','-'],body)
    const r=JSON.parse(out)
    if(r.ok===true && r.requestId===key && r.chatId===s.chatId && r.rootMessageId===s.rootMessageId &&
        r.larkAppId===s.larkAppId && /^om_\w+$/.test(r.messageId))return
  }catch{ /* Never include CLI output or submitted text in diagnostics. */ }
  throw Error('无法确认提问已同步到飞书，未提交给 Agent。请先核对原话题。')
}
