export type Session = {
  id:string; completed?:boolean; botKey?:string; canMirror?:boolean; chatType:string; binding:string; bot:string; title:string; status:string; alive:boolean; busy:boolean
  cli:string; model:string; canSend:boolean; reason?:string
}
export type Host = {name:string;local:boolean;connected?:boolean;missing?:boolean}
export type Target = {id:string;binding:string;host:string}
export type Message = {id:string;role:'user'|'assistant';text:string;time:number;phase?:string;delivery?:'sent'|'unavailable'|'loading';requestId?:string}
export type Requests = {
  hosts:{input:Record<string,never>;output:{current:string;hosts:Host[]}}
  switchHost:{input:{host:string;from:string};output:{host:string;sessions:Session[]}}
  complete:{input:Target & {completed:boolean};output:{completed:boolean}}
  create:{input:{host:string;botKey:string;mode:'feishu'|'independent';title:string;text:string;requestId:string};output:{id?:string;message:string}}
  rename:{input:Target & {title:string};output:{title:string;message:string}}
  avatar:{input:{host:string;botKey:string};output:{src:string}}
  sessions:{input:Record<string, never>;output:{sessions:Session[];host:string}}
  history:{input:Target & {before?:string|null};output:{messages:Message[];before:string|null}}
  send:{input:Target & {text:string;requestId:string;mirror?:boolean};output:{status:string;message:string}}
}
declare module 'orca' { interface PluginRequests extends Requests {} }
