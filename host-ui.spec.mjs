import {test} from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {chromium} from 'playwright-core'

test('switch environment on cold failure, recover failed probes and isolate requests by host',async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true})
  try{
    const page=await browser.newPage({viewport:{width:325,height:625}})
    const script=(await build({entryPoints:['src/panel.ts'],bundle:true,write:false})).outputFiles[0].text
    const hosts=[{name:'本机',local:true,missing:true},{name:'build',local:false,connected:true},{name:'bad',local:false,connected:false},{name:'empty',local:false}]
    let current='本机', reads=0
    let finishSwitch
    const waitForSwitch=new Promise(resolve=>{finishSwitch=resolve})
    const probes=[],messages=[],errors=[]
    const snapshot=()=>({host:current,sessions:current==='empty'?[]:[{bot:'Demo',botKey:'demo',chatType:'p2p',id:'same',binding:'same',title:current+' chat',alive:true,canSend:true}]})
    page.on('pageerror',e=>errors.push(e.message))
    await page.exposeFunction('request',async (op,data)=>{
      if(op==='sessions'){
        reads++
        if(current==='本机')throw Error('本机未找到 BotMux')
        return snapshot()
      }
      if(op==='hosts')return {current,hosts}
      if(op==='switchHost'){
        probes.push(data)
        await waitForSwitch
        if(data.host==='bad')throw Error('SSH connection failed')
        current=data.host
        return snapshot()
      }
      messages.push([op,data.host])
      return {messages:[{role:'assistant',text:data.host+' response',id:'1',time:1}],before:null}
    })
    await page.setContent('<body></body>')
    await page.evaluate(()=>window.orca={plugin:{request:window.request}})
    await page.addScriptTag({content:script})
    page.setDefaultTimeout(4000)
    await page.waitForSelector('text=本机未找到 BotMux')
    await page.click('#empty-retry')
    assert.ok(reads>=2)
    await page.click('#empty-hosts')
    await page.waitForSelector('[data-host="build"]')
    assert.match(await page.textContent('[data-host="本机"]'),/未找到 BotMux/)
    assert.match(await page.textContent('[data-host="build"]'),/已连接/)
    assert.equal(probes.length,0)
    await page.click('[data-host="build"]')
    const target=page.locator('[data-host="build"]')
    await page.waitForSelector('.host-option[aria-busy=true]')
    assert.equal(await target.evaluate(el=>getComputedStyle(el,'::after').animationName),'send-spin')
    assert.equal(await page.isDisabled('[data-host="empty"]'),true)
    assert.match(await page.textContent('#host-note'),/正在连接 build/)
    finishSwitch()
    await page.click('.row')
    await page.waitForSelector('text=build response')
    assert.equal(await page.isVisible('#host-picker'),false)
    await page.fill('#draft','never transfer')
    await page.click('#back')
    await page.fill('#search','build')
    await page.click('#host-picker')
    await page.click('[data-host="bad"]')
    await page.waitForSelector('text=SSH connection failed')
    assert.equal(await page.locator('.host-option[aria-busy=true]').count(),0)
    assert.equal(await page.textContent('#host-name'),'build')
    await page.click('[data-host="empty"]')
    await page.waitForSelector('text=当前环境暂无会话')
    assert.equal(await page.inputValue('#search'),'')
    assert.equal(await page.inputValue('#draft'),'')
    assert.equal(await page.textContent('#messages'),'')
    assert.deepEqual(probes,[{host:'build',from:'本机'},{host:'bad',from:'build'},{host:'empty',from:'build'}])
    current='build'
    await page.click('#refresh')
    await page.click('.row')
    await page.waitForSelector('text=build response')
    assert.equal(await page.inputValue('#draft'),'never transfer')
    current='another'
    await page.click('#refresh')
    await page.waitForSelector('text=another chat')
    await page.click('.row')
    assert.equal(await page.inputValue('#draft'),'')
    await page.waitForSelector('text=another response')
    assert.deepEqual(messages.at(-1),['history','another'])
    assert.deepEqual(errors,[])
  }finally{await browser.close()}
})
