import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync, mkdirSync, writeFileSync, rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {botmux} from './src/cli.mjs'
test('discover the standard BotMux executable before PATH and ignore relative entries',()=>{
  const dir=mkdtempSync(join(tmpdir(),'botmux-path-'))
  const {HOME,PATH}=process.env
  try{
    process.env.HOME=dir
    process.env.PATH='.:./bin:'+dir
    assert.throws(botmux,/未找到 BotMux/)
    const alt=join(dir,'botmux')
    writeFileSync(alt,'',{mode:0o700})
    assert.equal(botmux(),alt)
    const bin=join(dir,'.botmux','bin')
    mkdirSync(bin,{recursive:true})
    const standard=join(bin,'botmux')
    writeFileSync(standard,'',{mode:0o700})
    assert.equal(botmux(),standard)
  }finally{
    process.env.HOME=HOME
    process.env.PATH=PATH
    rmSync(dir,{recursive:true,force:true})
  }
})
