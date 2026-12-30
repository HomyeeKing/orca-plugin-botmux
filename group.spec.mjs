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
