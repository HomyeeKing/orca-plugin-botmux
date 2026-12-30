import {readFile} from 'node:fs/promises'
import {homedir} from 'node:os'
import {join} from 'node:path'

/** Never accept URLs from the panel. Only fetch known Feishu image hosts.
 * @param {string} url @param {typeof fetch} [get] */
export async function imageData(url,get=fetch){
  const u=new URL(url)
  if(u.protocol!=='https:' || u.username || u.password || u.port ||
     !/^s[0-9]+-imfile\.feishucdn\.com$/.test(u.hostname))return ''
  const res=await get(u,{redirect:'error',signal:AbortSignal.timeout(6000)})
  const mime=res.headers.get('content-type')?.split(';')[0]
  if(!res.ok || !res.body || !mime || !['image/jpeg','image/png','image/webp'].includes(mime)){
    await res.body?.cancel()
    return ''
  }
  const reader=res.body.getReader(), chunks=[]
  let size=0
  for(;;){
    const {done,value}=await reader.read()
    if(done)break
    size+=value.byteLength
    if(size>160*1024){await reader.cancel();return ''}
    chunks.push(value)
  }
  return size?'data:'+mime+';base64,'+Buffer.concat(chunks).toString('base64'):''
}

/** @type {Map<string,{until:number,value:Promise<string>}>} */
const cache=new Map()
/** @param {string} app */
export function avatar(app){
  const old=cache.get(app)
  if(old&&old.until>Date.now())return old.value
  const value=readFile(join(homedir(),'.botmux','data','bots-info.json'),'utf8').then(async raw=>{
    const list=JSON.parse(raw)
    const entry=Array.isArray(list)&&list.find(x=>x?.larkAppId===app)
    return entry?.botAvatarUrl?imageData(entry.botAvatarUrl):''
  }).catch(()=>'')
  cache.set(app,{value,until:Date.now()+300000})
  return value
}
