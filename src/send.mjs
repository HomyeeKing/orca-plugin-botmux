import {botmux} from './cli.mjs'
// Runs only on the BotMux host. Never transport Dashboard URLs or credentials
// to Orca. No tmux input, headless fallback, agent restart, or HTTP retry.
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { lstat } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import {mirror,topicMatches} from './mirror.mjs'
import {isIndependent,sendIndependent} from './independent.mjs'
import { request } from 'node:http'

const rootDir = join(homedir(), '.botmux')
const run = promisify(execFile)
const idPattern = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i

/** @param {string[]} args */
async function cli(args) {
  const { stdout } = await run(botmux(), args, {
    timeout: 6000, maxBuffer: 32 * 1024 * 1024, encoding: 'utf8',
  })
  return stdout
}

/** Check the existing credential before calling current, which can otherwise mint one. */
export async function dashboard() {
  const info = JSON.parse(await cli(['status', '--json']))
  const { port, running, alive } = info.dashboard ?? {}
  if (!running || !alive || !Number.isInteger(port) || port < 1 || port > 65535) throw Error()
  const file = await lstat(join(rootDir, '.dashboard-token'))
  if (!file.isFile() || !file.size || (file.mode & 0o077) || file.uid !== process.getuid?.()) throw Error()
  const line = (await cli(['dashboard', 'current'])).trim().split(/\r?\n/, 1)[0]
  const token = new URL(line).searchParams.get('t')
  if (!token || !/^[a-zA-Z0-9_-]{24,256}$/.test(token)) throw Error()
  return { port, token }
}

/** Loopback only. No environment proxy, redirects, or user-supplied endpoint.
 * @param {{port:number, token:string}} connection
 * @param {object} payload
 * @param {string} [renameId]
 * @returns {Promise<{code:number,data?:import('./independent.mjs').Receipt & {title?:string,agentSync?:string,idempotent?:boolean}}>}
 */
export function trigger({ port, token }, payload, renameId) {
  if(renameId!==undefined && !idPattern.test(renameId))throw Error('会话编号无效。')
  return new Promise((resolve, reject) => {
    const body = JSON.stringify(payload)
    const req = request({
      hostname: '127.0.0.1', port, path: renameId ? '/api/sessions/'+renameId+'/rename' : '/api/trigger', method: 'POST', agent: false,
      signal: AbortSignal.timeout(12000),
      headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body),
        Cookie: 'botmux_dashboard_token=' + token },
    }, res => {
      let raw = ''
      res.setEncoding('utf8')
      res.on('error', reject)
      res.on('data', chunk => {
        raw += chunk
        if (raw.length > 256 * 1024) res.destroy(Error())
      })
      res.on('end', () => {
        let data
        try { data = JSON.parse(raw) } catch { /* A proxy error may be HTML. */ }
        resolve({ code: res.statusCode ?? 0, data })
      })
    })
    req.on('error', reject)
    req.end(body)
  })
}

const offline = '无法使用本机 BotMux Dashboard，请确认服务已在线且已有可用登录凭据。'
/** @param {string} message */
const refused = message => ({ status: 'rejected', message })
const uncertain = () => ({ status: 'unknown', message: '提交结果不确定，请先核对原会话。如需重试请沿用原请求编号。' })

/** @typedef {{sessionId:string,cliSessionId:string,mirror?:boolean,expected?:{chatType?:string,scope?:string,chatId:string,larkAppId:string,rootMessageId?:string},text:string,requestId:string}} Input */
/** Transport injection is for offline tests. Only send and availability are panel operations. */
export function createSender({ read = cli, access = dashboard, post = trigger, sync = mirror } = {}) {
  async function availability() {
    try { await access(); return null } catch { return offline }
  }

  /** @param {Input} input */
  async function send(input) {
    const { sessionId, cliSessionId, text, requestId } = input ?? {}
    if (![sessionId, cliSessionId, requestId].every(v => typeof v === 'string' && idPattern.test(v)))
      return refused('会话或请求编号无效，请刷新。')
    if (typeof text !== 'string' || !text.trim() || text.includes('\0') || Buffer.byteLength(text) > 65536)
      return refused('请输入非空消息，最长 64 KiB。')
    let connection
    try { connection = await access() } catch { return refused(offline) }
    let s, live
    try {
      const [list, obs] = await Promise.all([read(['list', '--json']), read(['observe', '--session', sessionId])])
      const rows = JSON.parse(list).sessions.filter(/** @param {{sessionId:string}} row */ row => row.sessionId === sessionId)
      if (rows.length !== 1) return refused('会话已关闭或无法唯一定位。')
      s = rows[0]
      live = JSON.parse(obs)
    } catch { return refused('无法核验 BotMux 会话，未提交。') }
    if(isIndependent(s)){
      if(input.mirror || !input.expected || s.chatId!==input.expected.chatId || s.larkAppId!==input.expected.larkAppId ||
        s.cliSessionId!==cliSessionId || s.cliId!=='codex' || s.status!=='active' ||
        live.identity?.sessionId!==sessionId || live.identity?.chatId!==s.chatId ||
        live.identity?.larkAppId!==s.larkAppId || live.probe?.status!=='ok' || live.closed!==false ||
        !['alive','not_running'].includes(live.liveness) || live.inputPending || live.queued===true ||
        (live.liveness==='alive' && (live.backend?.workerPid!==s.pid || live.tuiPromptActive===true)))
        return refused('独立会话绑定或状态已变化，未发送。')
      return sendIndependent({sessionId,botKey:s.larkAppId,chatId:s.chatId,text,requestId},payload=>post(connection,payload))
    }
    if ((input.expected && (input.expected.chatId !== s.chatId || input.expected.larkAppId !== s.larkAppId ||
        input.expected.rootMessageId !== s.rootMessageId)) ||
        s.cliSessionId !== cliSessionId || s.cliId !== 'codex' || s.status !== 'active' ||
        (s.creationSource !== 'ordinary-feishu' && !(s.creationSource==='http' && s.scope==='thread' && topicMatches(s,live.identity))) || !s.larkAppId || !s.chatId ||
        live.identity?.sessionId !== sessionId || live.identity?.larkAppId !== s.larkAppId ||
        live.identity?.chatId !== s.chatId || live.cli?.id !== 'codex' ||
        live.probe?.status !== 'ok' || live.liveness !== 'alive' || live.closed !== false ||
        live.parkedOrSuspended !== false || !Number.isInteger(s.pid) || live.backend?.workerPid !== s.pid)
      return refused('原会话离线或绑定已变更，未提交。请刷新。')
    if (!['idle', 'working', 'analyzing'].includes(live.turn) || live.pendingRepo || live.tuiPromptActive===true || live.queued===true || live.inputPending===true)
      return { status: 'busy', message: '会话暂不能接收输入，请查看飞书或稍后重试。' }

    if(input.mirror===true){
      if(!input.expected || s.chatType!==input.expected.chatType || s.scope!==input.expected.scope ||
         !topicMatches(s,live.identity))return refused('原飞书话题已变化，未发送。')
      try{await sync(s,text,requestId)}
      catch(e){return refused(e instanceof Error?e.message:'无法确认同步，未提交给 Agent。')}
    }
    const dispatch = async ()=>{
      // Fire-and-forget preserves normal Feishu final delivery. Do not use
      // asyncReturnSessionId/waitForFinalOutput (they intercept final output).
      const key = 'orca-' + requestId
      const payload = {
        source: { type: 'webhook', connectorId: 'orca', requestId },
        target: { kind: 'turn', botId: s.larkAppId, sessionId },
        instruction: text,
        envelope: { format: 'json', sourceName: 'Orca', trusted: false },
        options: { turnIdempotencyKey: key },
      }
      try {
        const { code, data } = await post(connection, payload)
        if ([401,403].includes(code)) return refused('BotMux 拒绝授权，请核对 Dashboard 登录权限。')
        if (data?.errorCode === 'session_not_runnable') return { status: 'busy', message: '会话暂时不能接收，未提交。' }
        if (data?.errorCode === 'idempotency_conflict') return refused('该请求编号已用于另一条消息，请核对历史。')
        if ([400,404,413,422,429].includes(code)) return refused('BotMux 拒绝请求（HTTP ' + code + '），请刷新并检查会话。')
        if (code !== 200 || data?.ok !== true || data.target?.sessionId !== sessionId ||
            !['queued', 'delivered'].includes(data.action ?? '') || data.turnIdempotencyKey !== key ||
            typeof data.triggerId !== 'string') return uncertain()
        const queued = data.action === 'queued'
        return { status: 'submitted', triggerId: data.triggerId, idempotent: data.idempotent === true,
          queued, message: queued ? 'BotMux 已排队' : 'BotMux 已接收，等待回复' }
      } catch { return uncertain() }
    }
    const result=await dispatch()
    if(input.mirror===true) result.message='提问已同步至飞书 · '+result.message
    return result

  }
  return { send, availability }
}

export const { send, availability } = createSender()
