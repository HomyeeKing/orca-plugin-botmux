import type {OrcaWorkerApi} from 'orca/worker'
import type {Requests} from './protocol'
import {spawn} from 'node:child_process'
import {createInterface} from 'node:readline'
import {mkdirSync,readdirSync,writeFileSync,unlinkSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {home,localName,selected,saveHost,choices,localInstalled} from './hosts'
import {join} from 'node:path'
import {program} from './program'

type Pending={done:(v:any)=>void;fail:(e:Error)=>void;timer:ReturnType<typeof setTimeout>}
function connect(host:string){
  const local=host===localName
  if(local && !localInstalled())throw Error('本机未找到 BotMux。请安装到 ~/.botmux/bin 或添加到 PATH，也可以切换到 SSH 主机。')
  // Some SSH hosts only have the Node runtime installed by Orca.
  const boot='for n in /usr/bin/node /usr/local/bin/node "$HOME"/.orca-remote/runtimes/node-*/bin/node "$(command -v node)"; do '+
    '[ -x "$n" ] || continue; "$n" -e "process.exit(parseInt(process.versions.node)>=22?0:1)" || continue; '+
    'exec env BMX_LABEL='+host+' "$n" --input-type=module -e '+"'"+program.replaceAll("'","'\\''")+"'; done; exit 78"
  const args=['--input-type=module','-e',program]
  const child=local?spawn('node',args,{env:{...process.env,HOME:home,BMX_LABEL:'本机'}}):
    spawn('/usr/bin/ssh',['-T','-oBatchMode=yes','-oStrictHostKeyChecking=yes','-oConnectTimeout=6','-oServerAliveInterval=10','-oServerAliveCountMax=2',host,
    boot])
  let seq=0,dead=false
  const pending=new Map<number,Pending>()
  function close(message='BotMux 桥接已断开，请检查 Node 和 SSH 配置。若刚发送，请先核对历史，勿重复提交。'){
    if(dead)return
    dead=true
    for(const p of pending.values()){
      clearTimeout(p.timer)
      p.fail(Error(message))
    }
    pending.clear()
    child.stdin.end()
    child.kill()
  }
  child.on('error',()=>close(local?'本机无法启动 Node.js，请检查 Node.js 22 和 PATH。':'无法启动 SSH。'))
  child.on('close',code=>close(code===78?'远程主机缺少 Node.js 22 或更高版本。':code===255?'SSH 连接失败，请检查网络、主机密钥和免密登录。':undefined))
  child.stdin.on('error',()=>close())
  child.stderr.resume()
  createInterface({input:child.stdout}).on('line',line=>{
    let reply
    try{reply=JSON.parse(line)}catch{return}
    const p=pending.get(reply?.seq)
    if(!p)return
    pending.delete(reply.seq)
    clearTimeout(p.timer)
    if(reply.error)p.fail(Error(reply.error))
    else p.done(reply.value)
  })
  function request<K extends keyof Requests>(op:K,data:Requests[K]['input']):Promise<Requests[K]['output']>{
    return new Promise((done,fail)=>{
      const id=++seq
      pending.set(id,{done,fail,timer:setTimeout(close,op==='create'?60000:op==='send'?40000:20000)})
      child.stdin.write(JSON.stringify({seq:id,op,data})+'\n')
    })
  }
  return {host,request,close,get dead(){return dead}}
}
let link:ReturnType<typeof connect>|undefined
export default function activate(orca:OrcaWorkerApi){
  let current=selected(),switching=false,writes=0
  function bridge(){
    if(!link||link.dead)link=connect(current)
    return link
  }
  async function scoped<T>(host:string,write:boolean,fn:()=>Promise<T>){
    if(host!==current || (write && switching))throw Error('主机已变化，请刷新后重新选择。')
    if(write)writes++
    try{return await fn()}finally{if(write)writes--}
  }
  orca.panels.handle('hosts',async()=>({current,hosts:await choices(current)}))
  orca.panels.handle('create',data=>scoped(data.host,true,()=>bridge().request('create',data)))
  orca.panels.handle('rename',data=>scoped(data.host,true,()=>bridge().request('rename',data)))
  orca.panels.handle('avatar',data=>scoped(data.host,false,()=>bridge().request('avatar',data)))
  // Local organization only. Store one empty marker per session, never its title or prompt.
  const dir=join(home,'.config','orca-plugin-botmux','completed')
  const key=(host:string,id:string)=>createHash('sha256').update(JSON.stringify([host,id])).digest('hex')
  async function readSessions(conn:ReturnType<typeof connect>){
    const result=await conn.request('sessions',{})
    if(result.host!==conn.host || !Array.isArray(result.sessions))throw Error('BotMux 主机响应不匹配。')
    let markers:Set<string>
    try{markers=new Set(readdirSync(dir))}
    catch(e){if((e as NodeJS.ErrnoException).code==='ENOENT')return result;throw Error('无法读取本机已完成列表。')}
    for(const s of result.sessions)s.completed=markers.has(key(result.host,s.id))
    return result
  }
  orca.panels.handle('sessions',()=>readSessions(bridge()))
  orca.panels.handle('switchHost',async ({host,from})=>{
    if(switching || writes)throw Error('有操作正在进行，请稍后切换。')
    if(from!==current)throw Error('主机已变化，请刷新列表。')
    switching=true
    let candidate:ReturnType<typeof connect>|undefined
    try{
      const target=(await choices(current)).find(h=>h.name===host)
      if(!target)throw Error('找不到这个 SSH 主机，请重新选择。')
      if(target.missing)throw Error('本机未找到 BotMux，请先安装或选择 SSH 主机。')
      candidate=connect(host)
      const result=await readSessions(candidate)
      try{saveHost(host)}catch{throw Error('无法保存主机配置，已保留原连接。')}
      const previous=link
      current=host
      link=candidate
      candidate=undefined
      previous?.close()
      return result
    }finally{candidate?.close();switching=false}
  })
  orca.panels.handle('complete',({id,binding,completed,host:expected})=>scoped(expected,true,async()=>{
    const {host,sessions}=await bridge().request('sessions',{})
    if(typeof completed!=='boolean'||!sessions.some(s=>s.id===id&&s.binding===binding))
      throw Error('会话已变化，请刷新后重试。')
    const path=join(dir,key(host,id))
    try{
      if(completed){
        mkdirSync(dir,{recursive:true,mode:0o700})
        writeFileSync(path,'',{flag:'wx',mode:0o600})
      }else unlinkSync(path)
    }catch(e){
      if((e as NodeJS.ErrnoException).code!==(completed?'EEXIST':'ENOENT'))throw Error('无法保存会话状态。')
    }
    return {completed}
  }))
  orca.panels.handle('history',data=>scoped(data.host,false,()=>bridge().request('history',data)))
  orca.panels.handle('send',data=>scoped(data.host,true,()=>bridge().request('send',data)))
}
export function deactivate(){link?.close()}
