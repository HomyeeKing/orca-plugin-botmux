// Only public transcript records are retained. Neither event_msg (duplicate
// item_completed events) nor developer, tool or reasoning records reach Orca.
import { constants } from 'node:fs'
import { open, readdir } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'

const root = join(homedir(), '.codex', 'sessions')
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i
/**
 * @typedef {{id:string,role:'user'|'assistant',text:string,time:number,phase?:'commentary'|'final_answer',requestId?:string,deliveryId?:string}} Message
 * @typedef {{path:string,key:string,offset:number,size:number,mtime:number,model:string,receipt:string,messages:Message[]}} Snapshot
 * @typedef {{type:string,text?:string}} Part
 * @typedef {{type:string,timestamp:string,payload?:{type?:string,id?:string,role?:string,content?:Part[],output?:string|Part[],phase?:string,channel?:string}}} RecordRow
 */
/** @type {Map<string,Snapshot>} */
const cache = new Map()
/** @type {Map<string,Promise<Snapshot>>} */
const pending = new Map()

/** @param {string} id @returns {Promise<string | undefined>} */
async function locate(id, dir = root, depth = 0) {
  const entries = await readdir(dir, { withFileTypes: true })
  for (const entry of entries.reverse()) {
    const name = entry.name
    if (entry.isFile() && name.startsWith('rollout-') && name.endsWith('-' + id + '.jsonl')) {
      return join(dir, name)
    }
    // Follow date directories only, never user-supplied paths or symlinks.
    if (depth < 3 && entry.isDirectory() && /^(?:\d{4}|\d{2})$/.test(name)) {
      const path = await locate(id, join(dir, name), depth + 1)
      if (path) return path
    }
  }
}

/** @param {Part} part @param {boolean} user */
function visibleText(part, user) {
  if (typeof part?.text !== 'string') return ''
  if (!user) return part.type === 'output_text' ? part.text : ''
  if (part.type !== 'input_text') return ''
  const text = part.text
  if (/^\s*(?:# AGENTS\.md instructions\b|<environment_context>|<permissions instructions>|<turn_aborted>)/.test(text)) return ''
  if (/^\s*<botmux_lark_tool>/.test(text)) {
    const end = '</botmux_lark_tool>'
    const pos = text.indexOf(end)
    return pos < 0 ? '' : text.slice(pos + end.length).trimStart()
  }
  return text
}

// BotMux's /api/trigger wraps the submitted prompt. Only unwrap a complete
// Orca event so that quoted examples or an unrelated connector remain intact.
/** @param {string} text */
function orcaTask(text) {
  const prefix = '<botmux_task trusted="true">\n'
  const close = '\n</botmux_task>\n\n'
  const event = 'External event received.'
  const mode = '<botmux_http_response_mode trusted="true">\n'
  const fence = '\n<botmux_external_event trusted="false">\n```json\n'
  const end = '\n```\n</botmux_external_event>'
  if (!text.startsWith(prefix) || !text.trimEnd().endsWith(end)) return
  const contextEnd = text.lastIndexOf('\n\n'+event)
  if (contextEnd < 0) return
  const cut = text.lastIndexOf(close, contextEnd)
  const middle = text.slice(cut+close.length,contextEnd+2)
  if (middle && !(middle.startsWith(mode) && middle.endsWith('\n</botmux_http_response_mode>\n\n'))) return
  const start = text.lastIndexOf(fence)
  if (cut < prefix.length || start <= cut) return
  try {
    const {source, envelope} = JSON.parse(text.slice(start + fence.length, text.lastIndexOf(end)))
    if (source?.type !== 'webhook' || source.connectorId !== 'orca' || envelope?.sourceName !== 'Orca' ||
        typeof source.requestId !== 'string' || !uuid.test(source.requestId)) return
    return { text: text.slice(prefix.length, cut), requestId: source.requestId }
  } catch { return }
}

/** @param {RecordRow} row @param {string} id @param {number} offset @returns {Message | undefined} */
function parse(row, id, offset) {
  if (offset === 0) {
    if (row.type !== 'session_meta' || row.payload?.id !== id) {
      throw new Error('Codex 历史文件与所选会话不匹配。')
    }
    return
  }
  const p = row.payload
  if (row.type !== 'response_item' || p?.type !== 'message' || !Array.isArray(p.content)) return
  if (p.role !== 'assistant' && p.role !== 'user') return
  if (p.channel && !['commentary','final'].includes(p.channel)) return
  const text = p.content.map(part => visibleText(part, p.role === 'user')).filter(Boolean).join('\n')
  if (!text.trim()) return
  const phase = p.phase === 'commentary' || p.phase === 'final_answer' ? p.phase : undefined
  const prompt = p.role === 'user' ? orcaTask(text) : undefined
  return { id: id + ':' + offset, role: p.role, text, time: Date.parse(row.timestamp) || 0,
    ...(phase && {phase}), ...prompt }
}

// Accept only paired BotMux CLI receipt lines. Never expose command output.
/** @param {RecordRow} row @returns {string[]} */
function receiptId(row) {
  const p = row.payload
  if (row.type !== 'response_item' ||
      (p?.type !== 'custom_tool_call_output' && p?.type !== 'function_call_output')) return []
  const parts = Array.isArray(p.output) ? p.output : [{text: p.output}]
  const found = new Set()
  for (const part of parts) {
    let text = part?.text
    if (typeof text !== 'string' || !text.includes('已发送 om_')) continue
    if (text.startsWith('{') && !text.includes('\n')) {
      try {
        const result = JSON.parse(text)
        if (result?.exit_code !== 0 || typeof result.output !== 'string') continue
        text = result.output
      } catch { continue }
    }
    // The receipt and acknowledgement can arrive in either stdout/stderr order.
    // Codex may truncate output before the JSON line, preserving the explicit
    // BotMux "最终答复已成功发送" acknowledgement.
    const acknowledged = new Set()
    let sent = ''
    for (const line of String(text).split(/\r?\n/)) {
      const match = /^✓ 已发送 (om_[0-9a-z]{32})(?:\s|$)/i.exec(line)
      if (match) {
        sent = match[1]
        if (acknowledged.has(sent)) found.add(sent)
      }
      if (sent && line.startsWith('最终答复已成功发送')) found.add(sent)
      if (!line.startsWith('{')) continue
      try {
        const ack = JSON.parse(line)
        if (ack.success === true && typeof ack.messageId === 'string') {
          acknowledged.add(ack.messageId)
          if (ack.messageId === sent) found.add(sent)
        }
      } catch { /* An incomplete receipt cannot confirm delivery. */ }
    }
  }
  return [...found]
}

// Cursor and message identity use the starting byte offset, not the timestamp
// or text. A retry or concurrent reader cannot duplicate a completed record,
// and two intentionally equal prompts remain distinct.
/** @param {string} id @returns {Promise<Snapshot>} */
async function refresh(id) {
  let state = cache.get(id)
  const path = state?.path ?? await locate(id)
  if (!path) throw new Error('找不到该会话的 Codex 历史文件。')
  const file = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW)
  try {
    const stat = await file.stat()
    if (!stat.isFile()) throw new Error('会话历史路径无效。')
    const key = stat.dev + ':' + stat.ino
    if (!state || state.key !== key || stat.size < state.size ||
        (stat.size === state.size && stat.mtimeMs !== state.mtime)) {
      state = { path, key, offset: 0, size: 0, mtime: 0, model: '', receipt: '', messages: [] }
    }
    let offset = state.offset
    let model = state.model ?? ''
    let receipt = state.receipt
    const seen = new Set(state.messages.map(m=>m.deliveryId))
    const additions = []
    if (stat.size > offset) {
      const stream = file.createReadStream({ start: offset, end: stat.size - 1, autoClose: false })
      let pieces = []
      for await (const chunk of stream) {
        let start = 0, end
        while ((end = chunk.indexOf(10, start)) !== -1) {
          const tail = chunk.subarray(start, end)
          const line = pieces.length ? Buffer.concat([...pieces, tail]) : tail
          pieces = []
          let row
          try { row = JSON.parse(line.toString('utf8')) }
          catch { throw new Error('Codex 历史记录格式异常，字节位置 ' + offset) }
          if (row.type === 'turn_context') {
            model = [row.payload?.model, row.payload?.effort]
              .filter(v => typeof v === 'string' && v.length > 0).join(' · ')
          }
          const message = parse(row, id, offset)
          if (row.type === 'response_item' && row.payload?.role === 'user') receipt = ''
          // Several queued BotMux turns may end with a single Codex sentinel.
          // Project each confirmed receipt immediately, in source order.
          const received = receiptId(row)
          for (const [index,mid] of received.entries()) {
            receipt = mid
            if (seen.has(mid)) continue
            seen.add(mid)
            additions.push(/** @type {Message} */ ({
              id:id+':'+(offset+index), role:'assistant', time:Date.parse(row.timestamp)||0,
              text:'',phase:'final_answer',deliveryId:mid
            }))
          }
          if (message?.role === 'assistant' && message.text.trim() === 'BOTMUX_NOTHING_TO_SEND') {
            if (!receipt) additions.push({...message,text:'',deliveryId:''})
            receipt = ''
          } else if (message) additions.push(message)
          offset += line.length + 1
          start = end + 1
        }
        if (start < chunk.length) pieces.push(chunk.subarray(start))
      }
      // An incomplete final record is re-read on the next poll, even when
      // the append split a multibyte UTF-8 character.
    }
    state.model = model
    state.receipt = receipt
    state.offset = offset
    state.size = stat.size
    state.mtime = stat.mtimeMs
    for (const message of additions) state.messages.push(message)
    cache.delete(id)
    cache.set(id, state)
    const oldest = cache.keys().next().value
    if (cache.size > 32 && oldest) cache.delete(oldest)
    return state
  } finally {
    await file.close()
  }
}

/** @param {string} cliSessionId */
async function load(cliSessionId) {
  if (typeof cliSessionId !== 'string' || !uuid.test(cliSessionId)) throw new Error('无效的 Codex 会话 ID。')
  let request = pending.get(cliSessionId)
  if (!request) {
    request = refresh(cliSessionId)
      .catch(err => { cache.delete(cliSessionId); throw err })
      .finally(() => pending.delete(cliSessionId))
    pending.set(cliSessionId, request)
  }
  return request
}

/** @param {string} cliSessionId */
export async function modelInfo(cliSessionId) {
  return (await load(cliSessionId)).model
}

/**
 * @param {string} cliSessionId Verified BotMux metadata, never a file path.
 * @param {{before?: string|null, limit?: number}} [opts]
 * @returns {Promise<{messages:Message[],before:string|null}>}
 */
export async function history(cliSessionId, { before = null, limit = 60 } = {}) {
  if (!Number.isSafeInteger(limit) || limit <= 0) throw new Error('无效的历史分页大小。')
  const {messages: all} = await load(cliSessionId)
  const end = before === null ? all.length : all.findIndex(m => m.id === before)
  if (end < 0) throw new Error('历史分页已失效，请重新打开该会话。')
  const start = Math.max(0, end - Math.min(limit, 200))
  return { messages: all.slice(start, end), before: start ? all[start].id : null }
}
