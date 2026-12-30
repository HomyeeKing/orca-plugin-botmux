import {test} from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {chromium} from 'playwright-core'
test('HTML panel routing, pagination, Markdown, unsafe HTML, retry, duplicate input and delayed delivery',async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true})
 try{
 const page=await browser.newPage({viewport:{width:348,height:800}})
 const errors=[],attempts=[]
 page.on('pageerror',e=>errors.push(e.message))
 const rows=['one','two'].map(id=>({id,title:id,bot:'Test',alive:true,canSend:true,canMirror:true,binding:'key'+id,chatType:'p2p'}))
 const m=(n,text,role='assistant')=>({id:'msg:'+n,text,time:100+n,role})
 let extra=[],release
 const gate=new Promise(resolve=>{release=resolve})
 await page.exposeFunction('request',async (op,data)=>{
  if(op==='sessions')return {host:'fixture',sessions:rows}
  assert.equal(data.binding,'key'+data.id)
  if(op==='send'){
   attempts.push(data)
   if(attempts.length===1)throw Error('fixture failure')
   await gate
   return {status:'submitted',message:'等待回复'}
  }
  if(data.before)return {messages:[m(1,'earlier')],before:null}
  if(data.id==='two')return {messages:[m(1,'second')],before:null}
  const a=m(2,'**bold**\n\n```js\nconst a=1\n```\n<img src=x onerror=alert(1)>')
  return {messages:[a,a,...extra],before:'msg:2'}
 })
 const js=(await build({entryPoints:['src/panel.ts'],bundle:true,write:false})).outputFiles[0].text
 await page.setContent('<body></body>')
 await page.evaluate(()=>{window.orca={plugin:{request:window.request}}})
 await page.addScriptTag({content:js})
 page.setDefaultTimeout(5500)
 await page.click('[data-session=one]')
 await page.waitForSelector('pre code')
 assert.equal(await page.locator('img').count(),0)
 assert.equal(await page.locator('article strong').count(),1)
 await page.click('#older')
 await page.waitForSelector('text=earlier')
 await page.waitForSelector('#mirror')
 assert.equal(await page.isChecked('#mirror'),false)
 await page.check('#mirror')
 await page.fill('#draft','local draft')
 await page.click('#back');await page.click('[data-session=two]')
 await page.waitForSelector('text=second')
 assert.equal(await page.isChecked('#mirror'),false)
 assert.equal(await page.inputValue('#draft'),'')
 await page.click('#back');await page.click('[data-session=one]')
 assert.equal(await page.inputValue('#draft'),'local draft')
 const sendSize=()=>page.locator('#send').evaluate(e=>[e.offsetWidth,e.offsetHeight])
 const normal=await sendSize()
 await page.click('#send')
 await page.waitForSelector('#feedback.fail')
 assert.equal(await page.getAttribute('#send','aria-busy'),'false')
 await page.evaluate(()=>{document.querySelector('#send').click();document.querySelector('#send').click()})
 assert.equal(await page.getAttribute('#send','aria-label'),'发送中')
 assert.equal(await page.isDisabled('#send'),true)
 assert.deepEqual(await sendSize(),normal)
 assert.ok(await page.isVisible('#send circle'))
 release()
 await page.waitForFunction(()=>document.querySelector('#draft').value==='')
 assert.equal(await page.getAttribute('#send','aria-label'),'等待回复')
 assert.equal(await page.getAttribute('#send','aria-busy'),'true')
 assert.deepEqual(await sendSize(),normal)
 await page.click('#back');await page.click('[data-session=two]')
 assert.equal(await page.getAttribute('#send','aria-label'),'发送')
 await page.click('#back');await page.click('[data-session=one]')
 assert.equal(await page.getAttribute('#send','aria-label'),'等待回复')
 assert.equal(attempts[0].mirror,true)
 assert.equal(attempts.length,2);assert.deepEqual(attempts[0],attempts[1])
 extra=[{...m(4,'loading'),delivery:'loading'},{...m(3,'local draft','user'),requestId:attempts[1].requestId}]
 await page.click('#refresh');await page.waitForSelector('text=loading')
 extra[0]={...m(4,'delivered!'),delivery:'sent'}
 await page.click('#refresh');await page.waitForSelector('text=delivered!')
 assert.deepEqual(await page.locator('article').evaluateAll(els=>els.map(e=>e.dataset.message)),['msg:2','msg:3','msg:4'])
 assert.equal(await page.getAttribute('#send','aria-busy'),'false')
 assert.equal(await page.getAttribute('#send','aria-label'),'发送')
 assert.deepEqual(errors,[])
 }finally{await browser.close()}
})
