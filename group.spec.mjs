import {test} from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {chromium} from 'playwright-core'

test('Agent groups combine non-adjacent rows, maintain collapse and focus, and expand for search',async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true})
  try {
    const page=await browser.newPage({viewport:{width:348,height:700}})
    const sessions=['Garden','Harbor','Garden','Garden'].map((bot,i)=>({
      id:'s'+i,title:'Topic '+i,bot,botKey:bot[0],alive:i!==3,binding:'k'+i,chatType:'p2p'
    }))
    await page.exposeFunction('request',async op=>{
      assert.equal(op,'sessions')
      return {host:'local',sessions}
    })
    const js=(await build({entryPoints:['src/panel.ts'],bundle:true,write:false})).outputFiles[0].text
    await page.setContent('<body></body>')
    await page.evaluate(()=>{window.orca={plugin:{request:window.request}}})
    await page.addScriptTag({content:js})
    page.setDefaultTimeout(4000)
    const headers=page.locator('.bot-heading')
    await headers.first().waitFor()
    assert.deepEqual(await headers.locator('strong').allTextContents(),['Garden','Harbor'])
    assert.deepEqual(await headers.locator('small').allTextContents(),['2 个会话','1 个会话'])
    const ids=()=>page.locator('[data-session]').evaluateAll(nodes=>nodes.map(n=>n.dataset.session))
    assert.deepEqual(await ids(),['s0','s2','s1'])
    await headers.first().click()
    assert.equal(await headers.first().getAttribute('aria-expanded'),'false')
    assert.equal(await headers.first().evaluate(e=>e===document.activeElement),true)
    assert.deepEqual(await ids(),['s1'])
    assert.equal(await page.textContent('#onCount'),'3')
    assert.equal(await page.textContent('#offCount'),'1')
    await page.click('#stopped')
    assert.deepEqual(await ids(),['s3'])
    await page.keyboard.press('ArrowLeft')
    assert.deepEqual(await ids(),['s1'])
    await page.fill('#search','topic 2')
    assert.deepEqual(await ids(),['s2'])
    await page.fill('#search','')
    assert.deepEqual(await ids(),['s1'])
    await headers.first().press('Enter')
    assert.deepEqual(await ids(),['s0','s2','s1'])
  }finally{await browser.close()}
})

test('new session dialog selects Feishu first, retries with one ID, and opens only the exact new session',async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true})
  try {
    const page=await browser.newPage({viewport:{width:320,height:540}})
    const base={bot:'Garden',botKey:'G',alive:true,chatType:'p2p',title:'Existing',canSend:true,canMirror:true}
    const sessions=[{...base,id:'first',binding:'first-key'},{...base,id:'offline',binding:'offline-key',alive:false}]
    const creates=[],renames=[]
    let polls=0
    await page.exposeFunction('request',async (op,data)=>{
      if(op==='sessions'){
        if(creates.length===2 && polls++===1)sessions.push({...base,id:'new',alive:false,binding:'pending',chatType:'independent',title:'New session'})
        return {host:'fixture',sessions}
      }
      if(op==='history'){
        if(data.binding==='pending'){
          sessions.find(s=>s.id==='new').binding='new-key'
          throw Error('Starting')
        }
        return {messages:[],before:null}
      }
      if(op==='rename'){
        renames.push(data)
        const row=sessions.find(s=>s.id===data.id)
        row.title=data.title
        return {title:row.title,message:'OK'}
      }
      assert.equal(op,'create')
      creates.push(data)
      if(creates.length===1)throw Error('fixture error')
      if(data.mode==='feishu'){
        sessions.push({...base,id:'thread',binding:'thread-key',title:'Private thread'})
        return {id:'thread',message:'已创建'}
      }
      return {id:'new',message:'已创建'}
    })
    const js=(await build({entryPoints:['src/panel.ts'],bundle:true,write:false})).outputFiles[0].text
    await page.setContent('<body></body>')
    await page.evaluate(()=>{window.orca={plugin:{request:window.request}}})
    await page.addScriptTag({content:js})
    page.setDefaultTimeout(5000)
    await page.click('.new-session')
    assert.equal(await page.isChecked('#feishu'),true)
    assert.equal(await page.isDisabled('#apply'),true)
    await page.fill('#first-message','问'.repeat(3000))
    assert.equal(await page.isDisabled('#apply'),true)
    assert.match(await page.textContent('#manage-note'),/8192/)
    await page.check('#independent')
    assert.equal(await page.isDisabled('#apply'),false)
    await page.fill('#session-title','a'.repeat(51))
    assert.equal(await page.isDisabled('#apply'),true)
    await page.fill('#session-title','New session')
    await page.fill('#first-message','First question')
    await page.evaluate(()=>{const b=document.querySelector('#apply'); b.click(); b.click()})
    await page.waitForSelector('text=fixture error')
    assert.equal(creates.length,1)
    await page.click('#apply')
    await page.waitForSelector('#detail:visible')
    assert.equal(creates.length,2)
    assert.deepEqual(creates[0],creates[1])
    assert.match(creates[0].requestId,/^[a-f0-9-]{36}$/)
    assert.equal(creates[0].botKey,'G')
    assert.equal(creates[0].mode,'independent')
    assert.equal(creates[0].text,'First question')
    assert.equal(creates[0].title,'New session')
    assert.equal(await page.textContent('#title'),'New session')
    assert.equal(await page.isVisible('#mirror'),false)
    await page.waitForSelector('text=Starting')
    await page.click('#refresh')
    await page.waitForFunction(()=>!document.querySelector('#error').textContent)
    await page.fill('#draft','Ready')
    assert.equal(await page.isDisabled('#send'),false)
    await page.click('#back')
    await page.click('#stopped')
    await page.click('.new-session')
    assert.equal(await page.isChecked('#feishu'),true)
    assert.equal(await page.inputValue('#first-message'),'')
    await page.keyboard.press('Escape')
    await page.click('[data-session=offline]')
    await page.click('#rename')
    assert.equal(await page.isVisible('#feishu'),false)
    await page.fill('#session-title','   ')
    assert.equal(await page.isDisabled('#apply'),true)
    await page.fill('#session-title','Renamed')
    await page.click('#apply')
    await page.waitForSelector('#manage:not([open])',{state:'attached'})
    assert.deepEqual(renames,[{host:'fixture',id:'offline',binding:'offline-key',title:'Renamed'}])
    assert.equal(await page.textContent('#title'),'Renamed')
    await page.click('#back')
    await page.fill('#search','Renamed')
    await page.click('.bot-heading')
    await page.click('.new-session')
    await page.fill('#first-message','Hello from the new topic')
    await page.click('#apply')
    await page.waitForSelector('#mirror')
    assert.equal(creates[2].mode,'feishu')
    assert.equal(creates[2].title,'')
    assert.equal(await page.textContent('#title'),'Private thread')
    assert.equal(await page.inputValue('#search'),'')
  }finally{await browser.close()}
})

test('an external Feishu session appears on the next poll without reopening the panel',async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true})
  try{
    const page=await browser.newPage({viewport:{width:350,height:640}})
    const sessions=[]
    await page.exposeFunction('request',async op=>{
      assert.equal(op,'sessions')
      return {host:'fixture',sessions}
    })
    const script=(await build({entryPoints:['src/panel.ts'],bundle:true,write:false})).outputFiles[0].text
    await page.setContent('<body></body>')
    await page.evaluate(()=>{window.orca={plugin:{request:window.request}}})
    await page.addScriptTag({content:script})
    await page.waitForSelector('text=当前环境暂无会话',{timeout:4000})
    sessions.push({id:'fresh',botKey:'B',bot:'Bot',chatType:'p2p',title:'New topic',alive:true})
    await page.waitForSelector('[data-session=fresh]',{timeout:5000})
    assert.equal(await page.textContent('#onCount'),'1')
  }finally{await browser.close()}
})

test('row hover actions, aligned heading, completion and restore to current status',async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true})
  try{
    const page=await browser.newPage({viewport:{width:320,height:620}})
    const row={bot:'Garden',botKey:'G',id:'first',binding:'first-key',title:'Demo',alive:true,chatType:'p2p'}
    const calls=[]
    await page.exposeFunction('request',async(op,data)=>{
      if(op==='sessions')return {host:'fixture',sessions:[row]}
      calls.push(op)
      assert.equal(data.binding,row.binding)
      if(op==='rename'){row.title=data.title;return {title:data.title}}
      assert.equal(op,'complete')
      row.completed=data.completed
      return {completed:row.completed}
    })
    const js=(await build({entryPoints:['src/panel.ts'],bundle:true,write:false})).outputFiles[0].text
    await page.setContent('<body></body>')
    await page.evaluate(()=>{window.orca={plugin:{request:window.request}}})
    await page.addScriptTag({content:js})
    page.setDefaultTimeout(5000)
    await page.waitForSelector('.row')
    const centers=await page.locator('.group-bar :is(.avatar,strong,small,.arrow,.new-session svg)').evaluateAll(els=>els.map(e=>{const b=e.getBoundingClientRect();return b.y+b.height/2}))
    assert.equal(centers.length,5)
    assert.ok(Math.max(...centers)-Math.min(...centers)<0.6)
    const opacity=()=>page.locator('.row-actions').evaluate(e=>getComputedStyle(e).opacity)
    assert.equal(await opacity(),'0')
    await page.hover('.row')
    assert.equal(await opacity(),'1')
    await page.click('.edit')
    await page.fill('#session-title','Edited')
    await page.click('#apply')
    await page.waitForSelector('text=Edited')
    await page.hover('.row')
    await page.click('.finish')
    await page.waitForFunction(()=>document.querySelector('#doneCount').textContent==='1')
    assert.equal(await page.textContent('#onCount'),'0')
    await page.click('#completed')
    assert.equal(await page.locator('.row').count(),1)
    row.alive=false
    await page.click('#refresh')
    await page.waitForSelector('.row .state:not(.online)')
    await page.hover('.row')
    await page.click('.finish')
    await page.waitForFunction(()=>document.querySelector('#offCount').textContent==='1')
    await page.click('#stopped')
    assert.equal(await page.locator('.row').count(),1)
    assert.equal(await page.textContent('#doneCount'),'0')
    assert.deepEqual(calls,['rename','complete','complete'])
  }finally{await browser.close()}
})
