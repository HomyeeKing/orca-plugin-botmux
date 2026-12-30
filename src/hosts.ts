import {execFile} from 'node:child_process'
import {accessSync,constants,mkdirSync,readFileSync,renameSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {userInfo} from 'node:os'
import {promisify} from 'node:util'
import {randomUUID} from 'node:crypto'
import type {Host} from './protocol'

export const home=userInfo().homedir
export const localName='本机'
const config=join(home,'.config','orca-plugin-botmux')
const filename=join(config,'ssh-host')
const alias=/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,252}$/
const run=promisify(execFile)

export function selected(){
  try{
    const value=readFileSync(filename,'utf8').trim()
    if(value && !alias.test(value))throw Error('请检查 SSH 主机别名')
    return value||localName
  }catch(e){
    if((e as NodeJS.ErrnoException).code==='ENOENT')return localName
    throw e
  }
}
export function saveHost(name:string){
  mkdirSync(config,{recursive:true,mode:0o700})
  const tmp=filename+'.'+randomUUID()
  writeFileSync(tmp,name===localName?'':name+'\n',{mode:0o600,flag:'wx'})
  renameSync(tmp,filename)
}
export function localInstalled(){
  for(const dir of [join(home,'.botmux/bin'),...(process.env.PATH||'').split(':')]){
    if(!dir.startsWith('/'))continue
    try{accessSync(join(dir,'botmux'),constants.X_OK);return true}catch{}
  }
  return false
}
// Discover names only. A remote connection is made only for the selected alias.
export async function choices(current:string):Promise<Host[]>{
  const hosts=new Map<string,Host>()
  hosts.set(localName,{name:localName,local:true,missing:!localInstalled()})
  const add=(name:string,connected?:boolean)=>{
    if(typeof name==='string'&&alias.test(name)&&!hosts.has(name))hosts.set(name,{name,local:false,connected})
  }
  const cli=process.env.ORCA_CLI_COMMAND || (process.platform==='darwin'?'/Applications/Orca.app/Contents/Resources/bin/orca':'orca-ide')
  try{
    const {stdout}=await run(cli,['host','list','--json'],{timeout:3500,env:{...process.env,HOME:home}})
    const response=JSON.parse(stdout)
    for(const entry of response.result.hosts)if(entry.kind==='ssh')add(entry.name,entry.connected===true)
  }catch{}
  if(hosts.size===1){
    try{
      for(const line of readFileSync(join(home,'.ssh/config'),'utf8').split('\n')){
        const found=line.split('#')[0].trim().match(/^host(?:\s*=\s*|\s+)(.+)$/i)
        if(found)for(const name of found[1].split(/\s+/))add(name.replace(/^"|"$/g,''))
      }
    }catch{}
  }
  add(current)
  return [...hosts.values()]
}
