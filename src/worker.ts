import type {OrcaWorkerApi} from 'orca/worker'
import type {Requests} from './protocol'
import {spawn} from 'node:child_process'
import {createInterface} from 'node:readline'
import {readFileSync} from 'node:fs'
import {userInfo} from 'node:os'
import {join} from 'node:path'
import {program} from './program'

type Pending={done:(v:any)=>void;fail:(e:Error)=>void;timer:ReturnType<typeof setTimeout>}
function connect(){
  // Only the static program goes into the shell command. User input travels over stdin.
  // Orca sets a temporary HOME. Resolve the explicit per-user config via the OS account.
  const home=userInfo().homedir
  let host=''
  try{
    host=readFileSync(join(home,'.config','orca-plugin-botmux','ssh-host'),'utf8').trim()
  }catch(e){if((e as NodeJS.ErrnoException).code!=='ENOENT')throw e}
  if(host && !/^[A-Za-z0-9][A-Za-z0-9_.-]{0,252}$/.test(host))throw Error('请检查 SSH 主机别名')
  const local=!host
  const args=['--input-type=module','-e',program]
  const child=local?spawn('node',args,{env:{...process.env,HOME:home,BMX_LABEL:'本机'}}):
    spawn('/usr/bin/ssh',['-T','-oBatchMode=yes','-oStrictHostKeyChecking=yes','-oConnectTimeout=6','-oServerAliveInterval=10','-oServerAliveCountMax=2',host,
    "exec env BMX_LABEL="+host+" /usr/bin/node --input-type=module -e '"+program.replaceAll("'","'\\''")+"'"])
  let seq=0,dead=false
  const pending=new Map<number,Pending>()
  function close(){
    if(dead)return
    dead=true
    for(const p of pending.values()){
      clearTimeout(p.timer)
      p.fail(Error('BotMux 桥接已断开，请检查 Node 和 SSH 配置。若刚发送，请先核对历史，勿重复提交。'))
    }
    pending.clear()
    child.stdin.end()
    child.kill()
  }
  child.on('error',close).on('close',close)
  child.stdin.on('error',close)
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
  return {request,close,get dead(){return dead}}
}
let link:ReturnType<typeof connect>|undefined
function bridge(){
  if(!link||link.dead)link=connect()
  return link
}
export default function activate(orca:OrcaWorkerApi){
  orca.panels.handle('create',data=>bridge().request('create',data))
  orca.panels.handle('rename',data=>bridge().request('rename',data))
  orca.panels.handle('avatar',data=>bridge().request('avatar',data))
  orca.panels.handle('sessions',data=>bridge().request('sessions',data))
  orca.panels.handle('history',data=>bridge().request('history',data))
  orca.panels.handle('send',data=>bridge().request('send',data))
}
export function deactivate(){link?.close()}
