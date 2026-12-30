import {accessSync,constants} from 'node:fs'
import {homedir} from 'node:os'
import {join} from 'node:path'

/** Prefer BotMux's standard location, then absolute PATH entries. */
export function botmux(){
  for(const dir of [join(homedir(),'.botmux/bin'),...(process.env.PATH||'').split(':')]){
    if(!dir.startsWith('/'))continue
    const file=join(dir,'botmux')
    try{accessSync(file,constants.X_OK);return file}catch{}
  }
  throw Error('未找到 BotMux，请检查安装路径或切换主机。')
}
