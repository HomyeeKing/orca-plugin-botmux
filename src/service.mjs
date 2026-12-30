import {avatar} from './avatar.mjs'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {homedir} from 'node:os'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import {history,modelInfo} from './history.mjs'
import {deliveries} from './delivery.mjs'
import {topicMatches} from './mirror.mjs'
import {send,availability} from './send.mjs'

const run = promisify(execFile)
/**
 * @typedef {import('./delivery.mjs').Destination & {status:string,chatType:string,cliId?:string,title?:string,nativeSessionTitle?:string,creationSource?:string,model?:string,reasoningEffort?:string}} SessionRow
 * @typedef {{identity:{sessionId:string,botName?:string,rootMessageId?:string,scope?:string,chatType?:string,larkAppId:string,chatId:string},cli?:{runtimeDisplayName?:string},liveness:string,probe?:{status:string},inputPending?:boolean,queued?:boolean,queue?:{pendingCount:number},turn:keyof typeof names,tuiPromptActive?:boolean,pendingRepo?:boolean,parkedOrSuspended?:boolean,closed?:boolean}} Observed
 * @typedef {Map<string, {s:SessionRow,view:ReturnType<typeof project>}>} SessionMap
 * @typedef {{botKey?:string,id:string,binding:string,text:string,requestId:string,mirror?:boolean,before?:string|null}} RequestData
 * @param {...string} args
 */
async function query(...args) {
  try {
    const {stdout} = await run(join(homedir(),'.botmux/bin/botmux'),args,{timeout:['quoted','history'].includes(args[0])?60000:6000,maxBuffer:32*1024*1024})
    return JSON.parse(stdout)
  } catch {
    throw Error('BotMux '+args[0]+' 查询失败，请检查 CLI 和 daemon 状态。')
  }
}
const names = {idle:'空闲',working:'回复中',starting:'启动中',analyzing:'分析中',limited:'受限',interrupted:'中断',stalled:'停滞',unknown:'未知'}
/**
 * @param {SessionRow} s
 * @param {Observed|undefined} r
 * @param {string|null} unavailable
 * @param {string} model
 */
export function project(s,r,unavailable,model) {
  const id=s.sessionId
  const alive=r?.liveness==='alive' && r.probe?.status==='ok'
  const busy=!!(r?.inputPending || r?.queued===true || /** @type {number} */ (r?.queue?.pendingCount)>0 || ['working','analyzing','starting'].includes(/** @type {string} */ (r?.turn)))
  const status=!r?'状态未知':r.liveness==='not_running'?'未运行':!alive?'状态未知':r.queued===true?'排队中':r.inputPending?'等待接收':names[r.turn]||'未知'
  const reason=!alive?'会话未运行或无法确认状态':s.cliId!=='codex'||!s.cliSessionId?'当前仅支持有记录的 Codex 会话':
    s.creationSource!=='ordinary-feishu'?'仅支持普通飞书会话':r.inputPending||r.queued===true?'已有输入排队，稍后再试':!['idle','working','analyzing'].includes(r.turn)||r.tuiPromptActive===true||r.pendingRepo===true||r.parkedOrSuspended===true||r.queue?.pendingCount!==0?'请先在 BotMux 中处理当前状态':unavailable
  return {id,botKey:s.larkAppId,canMirror:!!r && topicMatches(s,r.identity),chatType:s.chatType,bot:r?.identity.botName||s.larkAppId||'BotMux',title:String(s.title||s.nativeSessionTitle||'未命名会话').slice(0,180),alive,busy,status,
    binding:createHash('sha256').update(JSON.stringify([id,s.cliSessionId,s.chatId,s.rootMessageId,s.larkAppId,s.chatType,s.scope])).digest('hex'),
    cli:r?.cli?.runtimeDisplayName||s.cliId||'',model:model||[s.model,s.reasoningEffort].filter(Boolean).join(' · '),
    canSend:!reason,...(reason?{reason}:{})}
}
export function makeService(deps={query,history,send,availability,modelInfo}) {
  /** @type {Promise<SessionMap>|undefined} */
  let saved
  /** @type {ReturnType<typeof availability>|undefined} */
  let check
  let expires=0, checkUntil=0
  const enrich=deliveries(deps.query)
  function readiness(){
    if(!check||Date.now()>checkUntil){check=deps.availability();checkUntil=Date.now()+30000}
    return check
  }
  async function snapshot(force=false){
    if (!force && saved && Date.now()<expires) return saved
    expires=Date.now()+1800
    /** @type {Promise<SessionMap>} */
    saved=Promise.all([deps.query('list','--json'),deps.query('observe'),readiness()]).then(/** @param {[{sessions:SessionRow[]},{daemons:{sessions?:Observed[]}[]},string|null]} results */ async ([list,live,auth])=>{
      /** @type {Map<string,Observed>} */
      const states=new Map()
      for(const d of live.daemons) for(const r of d.sessions||[]) states.set(r.identity.sessionId,r)
      /** @type {SessionMap} */
      const entries=new Map()
      for(const s of list.sessions){
        const r=states.get(s.sessionId)
        if(s.status==='closed'||r?.closed===true) continue
        if(entries.has(s.sessionId)||r && (r.identity.larkAppId!==s.larkAppId||r.identity.chatId!==s.chatId)) throw Error('会话标识冲突，已停止操作。')
        const model=s.cliId==='codex'&&s.cliSessionId?await deps.modelInfo(s.cliSessionId).catch(()=>''):''
        entries.set(s.sessionId,{s,view:project(s,r,auth,model)})
      }
      return entries
    })
    return saved
  }
  /** @type {Set<string>} */
  const locks=new Set()
  return /** @param {string} op @param {RequestData} data */ async (op,data)=>{
    if(!['history','sessions','send','avatar'].includes(op)) throw Error('未知请求')
    const all=await snapshot(op==='send')
    if(op==='avatar'){
      const app=data?.botKey
      if(!app || !Array.from(all.values()).some(e=>e.s.larkAppId===app))return {src:''}
      return {src:await avatar(app)}
    }
    if(op==='sessions') return {sessions:Array.from(all.values(),e=>e.view),host:process.env.BMX_LABEL||'本机'}
    const entry=all.get(data?.id)
    if(!entry || entry.view.binding!==data.binding) throw Error('会话已变化，请重新选择。')
    const {s,view}=entry
    if(s.cliId!=='codex'||!s.cliSessionId) throw Error('此会话尚无可读取的 Codex 对话。')
    if(op==='history') return enrich(s,await deps.history(s.cliSessionId,{before:data.before,limit:45}))
    if(!view.canSend) throw Error(view.reason)
    if(data.mirror===true && !view.canMirror) throw Error('无法确认原飞书话题，未提交。')
    if(typeof data.text!=='string'||!data.text.trim()||data.text.length>12000||!(/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/).test(data.requestId||'')) throw Error('请输入 1–12000 字符的消息并提供有效请求标识。')
    if(locks.has(s.sessionId)) throw Error('已有输入正在提交。')
    locks.add(s.sessionId)
    try{
      const result=await deps.send({sessionId:s.sessionId,cliSessionId:s.cliSessionId,mirror:data.mirror===true,expected:{chatType:s.chatType,scope:s.scope,chatId:s.chatId,larkAppId:s.larkAppId,rootMessageId:s.rootMessageId},text:data.text,requestId:data.requestId})
      if(result.status!=='submitted') throw Error(result.message||'未能确认提交，请先检查历史。')
      return result
    }finally{locks.delete(s.sessionId);expires=0}
  }
}
