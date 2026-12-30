import Markdown from './vendor/markdown.js'
import { layout } from './layout'

import type { Session, Message, Requests } from './protocol'
type Page = Requests['history']['output']
type Draft = {
  text:string; note?:string; fail?:boolean; sending?:boolean; mirror?:boolean; synced?:boolean
  pending?:{since:number;text:string;requestId:string;last?:string;user?:string}
  attempt?:{text:string;requestId:string}
}
type View = {
  session:Session; draft:Draft; records:Map<string,Message>; before?:string|null
  openingUntil?:number; olderPages?:Set<string>; loading?:boolean; error?:string; stale?:boolean
}

const md = new Markdown({html:false,breaks:true,maxNesting:30}).disable(['image'])
// Preserve link text without links, network access or navigation in the panel.
md.renderer.rules.link_open = () => '<span class="ref">'
md.renderer.rules.link_close = () => '</span>'
document.body.innerHTML = layout
const el = (id:string) => document.getElementById(id)!
const mirror = el('mirror') as HTMLInputElement
const input = el('draft') as HTMLTextAreaElement
const search = el('search') as HTMLInputElement
const log = el('history')
const button = (id:string) => el(id) as HTMLButtonElement
const node = <K extends keyof HTMLElementTagNameMap>(tag:K, cls='', text='') => {
  const n = document.createElement(tag)
  n.className = cls
  n.textContent = text
  return n
}
const reason = (e:unknown) => e instanceof Error ? e.message :
  String((e as {message?:string})?.message || e || '未知错误')
const time = (ms:number) => ms ? new Date(ms).toLocaleString('zh-CN',{
  hour:'2-digit',minute:'2-digit',hour12:false,month:'2-digit',day:'2-digit'
}) : ''
let sessions:Session[] = [], host='', issue='', fetching=false
let view:View | undefined
const drafts = new Map<string,Draft>()

function state(n:HTMLElement,s:Session) {
  n.className = 'state ' + (s.alive ? s.busy ? 'busy':'online' : '')
  n.textContent = s.status || (!s.alive ? '离线' : s.busy ? '运行中' : '空闲')
  n.title = s.status
}

function scope(s:Session) {
  return s.chatType==='independent' ? '独立会话' : s.chatType==='p2p' ? '私聊' : s.chatType==='group' ? '群聊' : ''
}
let tabIndex=0
const tabs=[button('running'),button('stopped'),button('completed')]
const statusTab=(s:Session)=>s.completed?2:s.alive?0:1
function icon(path:string){
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
  svg.setAttribute('viewBox','0 0 24 24')
  svg.setAttribute('aria-hidden','true')
  const line=document.createElementNS(svg.namespaceURI,'path')
  line.setAttribute('d',path)
  svg.append(line)
  return svg
}
const picker=button('host-picker')
const menu=el('host-menu') as HTMLDialogElement
const hostNote=el('host-note')
let epoch=0, switching=false, menuRequest=0
const machinePath='M3 4h18v12H3zM12 16v4m-5 0h10'
const serverPath='M3 3h18v7H3zM3 14h18v7H3zM7 6.5h.1M7 17.5h.1'

function resetHost(next:string){
  epoch++
  fetching=button('refresh').disabled=false
  host=next
  issue=''
  view=undefined
  sessions=[]
  photos.clear()
  botColors.clear()
  collapsed.clear()
  searchCollapsed.clear()
  changing.clear()
  search.value=input.value=''
  el('messages').replaceChildren()
  el('row-error').hidden=true
  el('synced').textContent=''
  dialog.close()
  menu.close()
  switchTab(0)
}

function emptyState(){
  const box=node('div','host-empty')
  const title=issue?'无法连接 BotMux':'当前环境暂无会话'
  const hint=issue || '已连接 '+host+'。在飞书中发起对话后，会话会自动出现在这里。'
  const choose=node('button','','切换环境'), retry=node('button','',issue?'重试':'刷新')
  const tools=node('div','tools')
  choose.id='empty-hosts'
  retry.id='empty-retry'
  choose.onclick=()=>void showHosts()
  retry.onclick=()=>void refresh()
  tools.append(choose,retry)
  box.append(icon(issue?'M12 4 2 21h20zM12 10v4m0 3h.1':'M4 4h16v13H9l-5 4z'),node('strong','',title),node('small','',hint),tools)
  return box
}

async function showHosts(){
  if(switching || menu.open || view)return
  const seq=++menuRequest, options=el('host-options')
  options.replaceChildren()
  hostNote.className=''
  hostNote.setAttribute('aria-busy','true')
  hostNote.textContent='正在读取环境…'
  picker.setAttribute('aria-expanded','true')
  menu.showModal()
  try{
    const {current,hosts}=await orca.plugin.request('hosts',{})
    if(!menu.open || seq!==menuRequest)return
    if(host && current!==host){
      resetHost(current)
      el('rows').replaceChildren(node('div','center','环境已在其他面板切换，正在刷新…'))
      header()
      void refresh()
      return
    }
    if(!host){host=current;header()}
    hostNote.textContent=hosts.some(h=>!h.local)?'':'SSH 主机来自 ~/.ssh/config。'
    for(const h of hosts){
      const row=node('button','host-option')
      const active=h.name===current
      row.dataset.host=h.name
      row.setAttribute('aria-current',String(active))
      row.title=active?'刷新 '+h.name:h.name
      const status=h.missing?'未找到 BotMux':h.connected===true?'已连接':h.connected===false?'未连接':h.local?'本地':'SSH'
      row.append(icon(h.local?machinePath:serverPath),node('span','grow clip',h.name),node('small',h.missing?'absent':'',status))
      if(active)row.append(icon('M4 12l5 5L20 6'))
      row.onclick=async()=>{
        if(switching)return
        if(active){menu.close();void refresh();return}
        switching=true
        epoch++
        changing.clear()
        fetching=false
        button('refresh').disabled=button('host-close').disabled=true
        options.querySelectorAll('button').forEach(b=>b.disabled=true)
        hostNote.className=''
        row.setAttribute('aria-busy','true')
        hostNote.textContent='正在连接 '+h.name+'…'
        try{
          const result=await orca.plugin.request('switchHost',{host:h.name,from:current},{timeoutMs:30000})
          if(result.host!==h.name)throw Error('环境已变化，请刷新。')
          resetHost(result.host)
          acceptSessions(result)
        }catch(e){
          hostNote.className='fail'
          hostNote.textContent=reason(e)
        }finally{
          row.removeAttribute('aria-busy')
          switching=false
          button('refresh').disabled=button('host-close').disabled=false
          options.querySelectorAll('button').forEach(b=>b.disabled=false)
          header()
        }
      }
      options.append(row)
    }
  }catch(e){
    if(seq===menuRequest){hostNote.className='fail';hostNote.textContent=reason(e)}
  }finally{
    if(seq===menuRequest)hostNote.removeAttribute('aria-busy')
  }
}
picker.onclick=()=>void showHosts()
button('host-close').onclick=()=>menu.close()
menu.onclose=()=>picker.setAttribute('aria-expanded','false')
menu.oncancel=e=>{if(switching)e.preventDefault()}
menu.onclick=e=>{
  if(switching || e.target!==menu)return
  const r=menu.getBoundingClientRect()
  if(e.clientX<r.left || e.clientX>r.right || e.clientY<r.top || e.clientY>r.bottom)menu.close()
}

const changing=new Set<string>()
async function complete(s:Session){
  if(issue || switching || changing.has(s.id))return
  const at=epoch
  changing.add(s.id)
  el('row-error').hidden=true
  const {id,binding}=s
  try{
    const result=await orca.plugin.request('complete',{host,id,binding,completed:!s.completed})
    if(at!==epoch)return
    const current=sessions.find(row=>row.id===id && row.binding===binding)
    if(current)current.completed=result.completed
    list()
  }catch(e){
    if(at!==epoch)return
    el('row-error').textContent=reason(e)
    el('row-error').hidden=false
  }finally{if(at===epoch)changing.delete(id)}
}
function switchTab(index:number) {
  tabIndex=index
  tabs.forEach((tab,i)=>{
    tab.setAttribute('aria-selected',String(i===index))
    tab.tabIndex=i===index?0:-1
  })
  el('rows').setAttribute('aria-labelledby',tabs[index].id)
  el('rows').scrollTop=0
  list()
}
tabs.forEach((tab,index)=>{
  tab.onclick=()=>switchTab(index)
  tab.onkeydown=e=>{
    if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return
    e.preventDefault()
    const next=e.key==='Home'?0:e.key==='End'?tabs.length-1:(index+(e.key==='ArrowRight'?1:-1)+tabs.length)%tabs.length
    switchTab(next)
    tabs[next].focus()
  }
})
const photos = new Map<string,{src:Promise<string>;until:number}>()
function botAvatar(key:string,name:string){
  const box=node('span','avatar',Array.from(name)[0].toUpperCase())
  box.setAttribute('aria-hidden','true')
  if(!key.startsWith('cli_'))return box
  let cached=photos.get(key)
  if(!cached || cached.until<Date.now()){
    const src=orca.plugin.request('avatar',{host,botKey:key}).then(x=>x.src).catch(()=>'')
    cached={src,until:Date.now()+300000}
    photos.set(key,cached)
  }
  void cached.src.then(src=>{
    if(!/^data:image\/(jpeg|png|webp);base64,/.test(src))return
    const image=node('img')
    image.alt=''
    image.onload=()=>box.replaceChildren(image)
    image.src=src
  })
  return box
}
const collapsed = new Set<string>()
const searchCollapsed = new Set<string>()
let lastQuery = ''
const botTones = ['#59cbb6','#b09bea','#efaa78','#7bb4fa','#df90b6']
const botColors = new Map<string,string>()
function list() {
  const term = search.value.trim().toLowerCase()
  if (term!==lastQuery) searchCollapsed.clear()
  lastQuery=term
  const folded = term ? searchCollapsed : collapsed
  const matches = sessions.filter(s=>[s.title,s.bot,s.cli,s.id].join(' ').toLowerCase().includes(term))
  const counts=[0,0,0]
  for(const s of matches)counts[statusTab(s)]++
  el('onCount').textContent=String(counts[0])
  el('offCount').textContent=String(counts[1])
  el('doneCount').textContent=String(counts[2])
  const filtered=matches.filter(s=>statusTab(s)===tabIndex)
  const rows = el('rows')
  const fragment = document.createDocumentFragment()
  if (!sessions.length && (issue || host)) fragment.append(emptyState())
  else if (!filtered.length) fragment.append(node('div','center',term ? '未找到匹配的会话' : issue ? '暂时无法读取会话' : ['暂无运行中的会话','暂无未运行的会话','暂无已完成的会话'][tabIndex]))
  const groups = new Map<string,Session[]>()
  for (const s of filtered) {
    const key=s.botKey || s.bot
    if (!groups.has(key)) groups.set(key,[])
    groups.get(key)!.push(s)
  }
  const focus = (document.activeElement as HTMLElement)?.dataset.focusKey
  for (const [key,items] of groups) {
    const group=node('section','bot-group')
    const toggle=node('button','bot-heading')
    const name=items[0].bot || 'BotMux'
    const foldKey=String(tabIndex)+':'+key
    const expanded=!folded.has(foldKey)
    toggle.setAttribute('aria-expanded',String(expanded))
    toggle.dataset.focusKey='bot:'+key
    toggle.title=(expanded?'折叠 ':'展开 ')+name
    if (!botColors.has(key)) botColors.set(key,botTones[botColors.size%botTones.length])
    group.style.setProperty('--tone',botColors.get(key)!)
    const avatar=botAvatar(key,name)
    const count=node('small','',items.length+' 个会话')
    const arrow=icon('M9 6l6 6-6 6')
    arrow.classList.add('arrow')
    toggle.append(avatar,node('strong','grow clip',name),count,arrow)
    toggle.onclick=()=>{
      if (expanded) folded.add(foldKey)
      else folded.delete(foldKey)
      list()
    }
    const bar=node('div','group-bar')
    bar.append(toggle)
    if(items[0].botKey){
      const create=node('button','new-session icon')
      create.append(icon('M4 12h16M12 4v16'))
      create.dataset.focusKey='create:'+key
      create.title='为 '+name+' 新建会话'
      create.setAttribute('aria-label',create.title)
      create.onclick=()=>manage(items[0],true)
      bar.append(create)
    }
    group.append(bar)
    fragment.append(group)
    if (!expanded) continue
    for (const s of items) {
      const row = node('button','row')
      row.dataset.session = s.id
      row.dataset.focusKey='session:'+s.id
      row.title = [s.title,s.bot,s.id,s.reason].filter(Boolean).join(' · ')
      const content = node('span','grow')
      const meta = node('span','meta')
      meta.append(node('span','clip',[scope(s),s.cli,s.id.slice(0,6)].filter(Boolean).join(' · ')))
      content.append(node('span','clip',s.title || s.id),meta)
      const badge = node('span')
      state(badge,s)
      row.append(content,badge)
      row.onclick = () => openSession(s)
      const line=node('div','session-line')
      const actions=node('div','row-actions')
      const action=(cls:string,label:string,path:string,run:()=>void)=>{
        const b=node('button','icon '+cls)
        b.dataset.focusKey=cls+':'+s.id
        b.title=label
        b.setAttribute('aria-label',label+' · '+s.title)
        b.append(icon(path))
        b.onclick=run
        actions.append(b)
      }
      action('edit','编辑会话标题','M4 20l4-1L21 6a2.8 2.8 0 0 0-4-4L4 15zM15 5l4 4',()=>manage(s,false))
      action('finish',s.completed?'恢复会话':'标记为已完成',s.completed?'M4 5v6h6M4 11a8 8 0 1 1 2 7':'M4 12l5 5L20 6',()=>void complete(s))
      line.append(row,actions)
      group.append(line)
    }
  }
  rows.replaceChildren(fragment)
  if (focus) Array.from(rows.querySelectorAll('button')).find(n=>n.dataset.focusKey===focus)?.focus({preventScroll:true})
}
function header() {
  const s = view?.session
  el('title').textContent = s ? s.title || s.id : 'BotMux'
  picker.hidden=!!s
  el('host-name').textContent=host || (issue?'选择环境':'正在连接…')
  picker.title='切换环境 · '+(host||'BotMux')
  el('sub').hidden=!s
  el('sub').textContent = s ? [scope(s),s.bot,s.model || s.cli,s.id.slice(0,8)].filter(Boolean).join(' · ') : ''
  el('title').title = el('title').textContent || ''
  el('sub').title = el('sub').textContent || ''
  el('error').textContent = (s || sessions.length) ? issue || view?.error || '' : ''
  el('logo').hidden = el('list').hidden = !!s
  button('rename').disabled=!!(view?.stale || issue)
  el('rename').hidden = el('detail').hidden = el('back').hidden = el('status').hidden = !s
  if (s) state(el('status'),s)
  else return
  const v = view!, d = v.draft
  const independent=s.chatType==='independent'
  const offline=!s.alive && !(independent && s.canSend)
  const unavailable = v.stale ? '会话绑定已变化，请返回列表重新打开' :
    offline ? s.reason || '会话离线，仅可查看历史' :
    !s.canSend ? s.reason || '该会话暂不支持发送' : ''
  mirror.closest('label')!.hidden=independent
  mirror.checked=!independent && d.mirror===true
  mirror.disabled=!!(d.sending || v.stale || (!s.canMirror && !mirror.checked) || !s.alive)
  el('audience').textContent=!s.canMirror?'话题未确认':s.chatType==='group'?'群内可见':'仅此私聊'
  el('delivery').textContent=independent?'独立会话 · 不同步到飞书':mirror.checked?'由 '+s.bot+' 代发':s.canSend ? [scope(s),'飞书可能收到回复',s.busy ? '可能排队':'' ].filter(Boolean).join(' · ') : 'Shift + Enter 换行'
  input.disabled = !!(d.sending || v.stale || offline)
  const sending=d.sending?'发送中':d.pending&&!v.stale?'等待回复':''
  button('send').setAttribute('aria-busy',String(!!sending))
  button('send').setAttribute('aria-label',sending||'发送')
  button('send').disabled = !!(unavailable || issue || v.error || v.before===undefined ||
    d.sending || d.pending || !input.value.trim())
  const feedback = el('feedback')
  feedback.classList.toggle('fail',!!d.fail || !!v.stale)
  feedback.textContent = (d.synced && !d.fail ? '提问已同步 · ' : '') + (v.stale ? unavailable : d.sending ? '正在提交…' : d.note || unavailable ||
    (v.before===undefined ? '正在读取历史…' : independent ? 'Shift + Enter 换行' : '仅标注「飞书已投递」的回复已核对'))
  button('older').hidden = !v.before
  button('older').disabled = !!v.loading
}
function bottom() {
  log.scrollTop = log.scrollHeight
  el('jump').hidden = true
}
function openSession(session:Session, openingUntil?:number) {
  const key = JSON.stringify([host,session.id,session.binding])
  const draft = drafts.get(key) || {text:''}
  drafts.set(key,draft)
  view = {session,draft,records:new Map(),openingUntil}
  input.value = draft.text
  el('messages').replaceChildren(node('div','center','正在读取历史…'))
  el('jump').hidden = true
  header()
  resize()
  void readPage(view)
}

function message(m:Message, s:Session) {
  const n = node('article',m.role)
  n.dataset.message = m.id
  n.dataset.delivery = m.delivery || ''
  if(m.delivery==='sent') n.classList.add('delivered')
  const meta = node('div','meta')
  const name = m.role==='user' ? (m.requestId?'你 · Orca':'用户') : s.bot || s.cli || '助手'
  if(m.role==='assistant'&&s.botKey)meta.append(botAvatar(s.botKey,name))
  meta.append(node('b','clip',name),node('span','',time(m.time)))
  if(m.delivery==='sent') meta.append(node('span','', '飞书已投递'))
  if (m.phase==='commentary') meta.append(node('span','','进度'))
  const body = node('div','body')
  // Raw HTML and images are disabled, code fences are escaped by markdown-it.
  if (m.text.length > 100000) {
    body.style.whiteSpace='pre-wrap'
    body.textContent=m.text
  } else body.innerHTML=md.render(m.text)
  n.append(meta,body)
  return n
}

function syncPending(d:Draft, records:Message[]) {
  const p = d.pending
  if (!p) return
  if(Date.now()-p.since>120000){
    d.pending=undefined
    d.note='等待超过 2 分钟，仍会刷新。请先核对历史，勿重复发送。'
    d.fail=true
    return
  }
  const exact = records.findIndex(m=>m.role==='user' && m.requestId===p.requestId)
  const start = exact>=0 ? exact : p.last ? records.findIndex(m=>m.id===p.last)+1 : 0
  if (exact<0 && p.last && !start) return
  for (let i=start;i<records.length;i++) {
    const m = records[i]
    if (m.role==='user') {
      if (p.user && p.user!==m.id) {
        d.pending=undefined
        d.note='已出现另一条输入，请核对历史中的回复归属'
        return
      }
      if (m.requestId===p.requestId) p.user=m.id
    } else if (p.user) {
      if(exact>0 && records.slice(0,exact).reverse().find(m=>m.role==='user'||m.phase==='final_answer')?.role==='user'){
        d.note='有多条连续输入，请按历史核对回复顺序'
        d.pending=undefined
        return
      }
      if (m.phase==='commentary') { d.note='正在回复…'; continue }
      if (m.delivery==='loading') { d.note='正在核对飞书回复…'; return }
      d.note=m.delivery==='unavailable'?'本轮已结束，请在飞书核对回复':m.delivery==='sent'?'已收到回复 · 飞书已投递':'已收到回复'
      d.pending=undefined
      return
    }
  }
}
function draw(v:View, older:boolean, first:boolean) {
  const records = [...v.records.values()]
  // Offset is authoritative when the remote clock moves or multiple events share a timestamp.
  records.sort((a,b)=>Number(a.id.split(':').at(-1))-Number(b.id.split(':').at(-1)) || a.time-b.time)
  syncPending(v.draft, records)
  const events = el('messages')
  const old = new Map(Array.from(events.children).map(n=>[(n as HTMLElement).dataset.message,n]))
  const anchored = log.scrollHeight-log.scrollTop-log.clientHeight < 55
  const height=log.scrollHeight, top=log.scrollTop
  // A progress line can be the exact text later delivered as a card.
  const visible=records.filter((m,i)=>!(m.phase==='commentary' && records[i+1]?.delivery==='sent' && records[i+1].text.trim()===m.text.trim()))
  if (visible.length) events.replaceChildren(...visible.map(m=>(old.get(m.id) as HTMLElement)?.dataset.delivery===(m.delivery||'')?old.get(m.id)!:message(m,v.session)))
  else events.replaceChildren(node('div','center','尚无对话记录'))
  if (older) log.scrollTop=top+log.scrollHeight-height
  else if (first || anchored) bottom()
  else {log.scrollTop=top;el('jump').hidden=false}
}
async function readPage(v:View, older=false) {
  if (v.loading || v.stale || (older && !v.before)) return
  v.loading=true
  const {id,binding} = v.session
  header()
  try {
    const origin=host
    const get = (before?:string): Promise<Page> => orca.plugin.request('history',{host:origin,id,binding,...(before?{before}:{})})
    const first = v.before===undefined
    const olderCursor=older ? v.before! : undefined
    let page = await get(olderCursor)
    if(olderCursor && page.messages.some(m=>m.delivery==='loading')) (v.olderPages??=new Set()).add(olderCursor)
    if (view!==v || v.stale) return
    const tail = [...page.messages]
    // Recover messages missed during sleep or network interruptions.
    while (!older && v.records.size && page.before && !page.messages.some(m=>v.records.has(m.id))) {
      const cursor = page.before
      page = await get(cursor)
      if(page.messages.some(m=>m.delivery==='loading')) (v.olderPages??=new Set()).add(cursor)
      if (view!==v || v.stale) return
      if (page.before===cursor) throw new Error('历史分页未前进，请刷新')
      tail.push(...page.messages)
    }
    if(!older && v.olderPages){
      for(const cursor of v.olderPages){
        const earlier=await get(cursor)
        if(view!==v || v.stale)return
        tail.push(...earlier.messages)
        if(!earlier.messages.some(m=>m.delivery==='loading'))v.olderPages.delete(cursor)
      }
    }
    if(tail.length)v.openingUntil=undefined
    const size=v.records.size
    const changed=tail.some(m=>v.records.get(m.id)?.delivery!==m.delivery)
    for (const m of tail) v.records.set(m.id,m)
    if (first || older) v.before=page.before
    v.error=''
    header()
    if (first || changed || size!==v.records.size) draw(v,older,first)
    else if (v.draft.pending) syncPending(v.draft,[...v.records.values()].sort((a,b)=>a.time-b.time))
  } catch(e) {
    v.error='读取历史失败 · '+reason(e)
    if (view===v && v.before===undefined) el('messages').replaceChildren()
  } finally {
    v.loading=false
    if (view===v) header()
  }
}

function acceptSessions(next:Requests['sessions']['output']){
    if(host && host!==next.host)resetHost(next.host)
    const changed=JSON.stringify(sessions)!==JSON.stringify(next.sessions)
    const update=!!issue || !host || changed || !sessions.length && !el('rows').querySelector('.host-empty')
    if (view) {
      const s=next.sessions.find(s=>s.id===view!.session.id)
      const v=view
      if(!s || next.host!==host)v.stale=true
      else if(s.binding===v.session.binding)v.session=s
      else if(!v.stale && v.openingUntil && Date.now()<v.openingUntil &&
        s.botKey===v.session.botKey && s.chatType===v.session.chatType &&
        !v.draft.text && !v.draft.sending && !v.draft.pending){
        // A newly created session acquires its CLI identity after startup.
        openSession(s,v.openingUntil)
      }else v.stale=true
    }
    sessions=next.sessions
    host=next.host
    issue=''
    if (update) list()
    el('synced').textContent='更新于 '+new Date().toLocaleTimeString('zh-CN',{hour12:false})
}

async function refresh() {
  if (fetching || switching) return
  fetching=button('refresh').disabled=true
  const at=epoch
  try {
    const next=await orca.plugin.request('sessions',{})
    if(at===epoch)acceptSessions(next)
  } catch(e) {
    if(at!==epoch)return
    const previous=issue
    const error=reason(e)
    if(!host || error!==previous){
      const info=await orca.plugin.request('hosts',{}).catch(()=>null)
      if(at!==epoch)return
      if(info && host && host!==info.current)resetHost(info.current)
      else if(info)host=info.current
    }
    issue=error
    if (!sessions.length && (!previous || issue!==previous || at!==epoch)) list()
  } finally {
    if(!switching && at===epoch)fetching=button('refresh').disabled=false
    header()
  }
}

// Sandbox frames can lack crypto.randomUUID, even with getRandomValues.
function newId() {
  const bytes=crypto.getRandomValues(new Uint8Array(16))
  bytes[6]=(bytes[6]&15)|64
  bytes[8]=(bytes[8]&63)|128
  return Array.from(bytes,(b,i)=>([4,6,8,10].includes(i)?'-':'')+b.toString(16).padStart(2,'0')).join('')
}

const dialog=el('manage') as HTMLDialogElement
const fields=el('fields') as HTMLFieldSetElement
const titleField=el('session-title') as HTMLInputElement
const firstField=el('first-message') as HTMLTextAreaElement
const feishu=el('feishu') as HTMLInputElement
function manage(session:Session, creating:boolean) {
  const {botKey,id,binding}=session, originalHost=host, at=epoch
  const form=el('manage-form') as HTMLFormElement
  const apply=button('apply'), cancel=button('cancel'), note=el('manage-note')
  let attempt:{key:string;requestId:string}|undefined
  form.reset()
  fields.disabled=cancel.disabled=false
  el('manage-title').textContent=creating?'新建会话':'重命名会话'
  el('manage-bot').textContent=session.bot+(creating?' · '+host:' · 仅修改 BotMux 会话名称，不更改飞书聊天名称。')
  el('create-mode').hidden=el('first').hidden=!creating
  titleField.placeholder=creating?'可选，留空自动命名':'输入会话名称'
  titleField.value=creating?'':session.title
  apply.textContent=creating?'创建并发送':'保存'
  cancel.textContent='取消'
  function validate(){
    note.textContent=''
    el('mode-hint').textContent=feishu.checked?'机器人会在飞书私聊中发送首条消息，作为新话题。':'新建独立上下文，不会发送到飞书。'
    const title=titleField.value.trim(), text=firstField.value.trim()
    const limit=creating?50:200
    if(title.length>limit)note.textContent='会话名称最多 '+limit+' 个字符。'
    if(creating && feishu.checked && new TextEncoder().encode(text).length>8192)note.textContent='飞书首条消息最多 8192 字节，请精简内容。'
    if(creating && !feishu.checked && text.length>12000)note.textContent='首条消息最多 12000 个字符。'
    apply.disabled=!!note.textContent || (creating ? !text : !title || title===session.title)
  }
  validate()
  form.oninput=validate
  dialog.oncancel=e=>{if(cancel.disabled)e.preventDefault()}
  cancel.onclick=()=>dialog.close()
  form.onsubmit=async e=>{
    e.preventDefault()
    if(fields.disabled || apply.disabled)return
    const title=titleField.value.trim()
    if(issue || originalHost!==host || !sessions.some(s=>creating ? s.botKey===botKey : s.id===id && s.binding===binding && s.title===session.title)){
      note.textContent='会话信息已变化，请刷新后重新打开。'
      return
    }
    apply.disabled=fields.disabled=cancel.disabled=true
    note.textContent=creating?'正在创建会话…':'正在保存…'
    try {
      if(!creating){
        const result=await orca.plugin.request('rename',{host:originalHost,id,binding,title})
        if(at!==epoch)return
        const row=sessions.find(s=>s.id===id && s.binding===binding)
        if(row && originalHost===host)row.title=result.title
        dialog.close()
        header()
        list()
        void refresh()
        return
      }
      if(!botKey)throw Error('机器人不可用。')
      const mode=feishu.checked?'feishu':'independent'
      const text=firstField.value.trim(), key=JSON.stringify([mode,title,text])
      if(key!==attempt?.key)attempt={key,requestId:newId()}
      const result=await orca.plugin.request('create',{host:originalHost,botKey,mode,title,text,requestId:attempt.requestId},{timeoutMs:65000})
      if(at!==epoch)return
      note.textContent=result.message
      for(let i=0;i<8;i++){
        if(i)await new Promise(resolve=>setTimeout(resolve,1200))
        if(at!==epoch)return
        await refresh()
        if(at!==epoch)return
        if(!result.id || host!==originalHost)break
        const created=sessions.find(s=>s.id===result.id && s.botKey===botKey)
        if(created){
          dialog.close()
          search.value=''
          collapsed.delete(String(statusTab(created))+':'+botKey)
          switchTab(statusTab(created))
          openSession(created,Date.now()+65000)
          return
        }
      }
      note.textContent=result.message+' 请刷新列表查看，勿重复提交。'
      cancel.textContent='返回列表'
      cancel.disabled=false
    }catch(e){
      if(at!==epoch)return
      note.textContent=reason(e)
      fields.disabled=apply.disabled=cancel.disabled=false
    }
  }
  dialog.showModal()
  if(!creating)titleField.select()
}
button('rename').onclick=()=>{if(view)manage(view.session,false)}

async function submit() {
  if (!view || button('send').disabled) return
  const v=view, d=v.draft, {id,binding}=v.session
  const text=d.text.trim()
  if (!text || d.sending || d.pending) return
  if (d.attempt?.text!==text) d.attempt={text,requestId:newId()}
  const last=el('messages').lastElementChild?.getAttribute('data-message') || undefined
  d.sending=true
  d.synced=false
  d.fail=false
  header()
  try {
    const result=await orca.plugin.request('send',{host,id,binding,...d.attempt,mirror:d.mirror===true && v.session.chatType!=='independent'},{timeoutMs:45000})
    if (result.status!=='submitted') throw new Error(result.message || '提交未确认')
    d.pending={since:Date.now(),text,last,requestId:d.attempt.requestId}
    d.text=''
    d.attempt=undefined
    d.synced=d.mirror===true
    if(v.session.chatType==='group')d.mirror=false
    d.note=result.message?.replace(/^提问已同步至飞书 · /,'') || '已提交，等待回复…'
    if (view?.draft===d) {input.value='';resize();bottom()}
  } catch(e) {
    d.note='提交未确认 · '+reason(e)
    d.fail=true
  } finally {
    d.sending=false
    header()
    if (view?.draft===d) void readPage(view)
  }
}
function resize() {
  input.style.height='auto'
  input.style.height=Math.max(42,input.scrollHeight)+'px'
}
el('back').onclick=()=>{view=undefined;header()}
el('refresh').onclick=()=>{void refresh();if(view)void readPage(view)}
el('older').onclick=()=>{if(view)void readPage(view,true)}
el('jump').onclick=bottom
log.onscroll=()=>{if(log.scrollHeight-log.scrollTop-log.clientHeight<40)el('jump').hidden=true}
mirror.onchange=()=>{
  if(!view)return
  view.draft.mirror=mirror.checked
  header()
}
search.oninput=list
input.oninput=()=>{
  if (!view) return
  const d=view.draft
  d.text=input.value
  if (!d.pending) {d.note='';d.fail=false;d.synced=false}
  resize();header()
}
input.onkeydown=e=>{
  if (e.key==='Enter'&&!e.shiftKey&&!e.isComposing&&e.keyCode!==229) {
    e.preventDefault()
    if (!e.repeat) void submit()
  }
}
document.querySelector<HTMLFormElement>('#detail form')!.onsubmit=e=>{e.preventDefault();void submit()}
void refresh()
function poll(){
  if (switching || menu.open || (document.hidden && !view?.draft.pending && !Array.from(view?.records.values()||[]).some(m=>m.delivery==='loading'))) return
  void refresh()
  if(view) void readPage(view)
}
document.addEventListener('visibilitychange',poll)
setInterval(poll,3000)
