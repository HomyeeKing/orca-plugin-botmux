import {createInterface} from 'node:readline'
import {makeService} from './service.mjs'
const handle=makeService()
const lines=createInterface({input:process.stdin,crlfDelay:Infinity})
lines.on('line',async line=>{
  /** @type {number|undefined} */
  let seq
  try {
    /** @type {{seq:number,op:string,data:import('./service.mjs').RequestData}} */
    const request=JSON.parse(line)
    seq=request.seq
    const value=await handle(request.op,request.data)
    process.stdout.write(JSON.stringify({seq,value})+'\n')
  }catch(e){
    const error=e instanceof Error && /^[\u4e00-\u9fff]|^BotMux |^Codex /.test(e.message)?e.message.slice(0,240):'服务请求失败，请刷新后检查状态。'
    process.stdout.write(JSON.stringify({seq,error})+'\n')
  }
})
