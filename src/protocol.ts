export type Session = {
  id:string; completed?:boolean; botKey?:string; canMirror?:boolean; chatType:string; binding:string; bot:string; title:string; status:string; alive:boolean; busy:boolean
  cli:string; model:string; canSend:boolean; reason?:string
}
export type Target = {id:string;binding:string}
export type Message = {id:string;role:'user'|'assistant';text:string;time:number;phase?:string;delivery?:'sent'|'unavailable'|'loading';requestId?:string}
export type Requests = {
  complete:{input:Target & {completed:boolean};output:{completed:boolean}}
  create:{input:{botKey:string;mode:'feishu'|'independent';title:string;text:string;requestId:string};output:{id?:string;message:string}}
  rename:{input:Target & {title:string};output:{title:string;message:string}}
  avatar:{input:{botKey:string};output:{src:string}}
  sessions:{input:Record<string, never>;output:{sessions:Session[];host:string}}
  history:{input:Target & {before?:string|null};output:{messages:Message[];before:string|null}}
  send:{input:Target & {text:string;requestId:string;mirror?:boolean};output:{status:string;message:string}}
}
declare module 'orca' { interface PluginRequests extends Requests {} }
