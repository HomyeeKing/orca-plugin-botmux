import {test} from 'node:test'
import assert from 'node:assert/strict'
import {imageData} from './src/avatar.mjs'

test('avatars only fetch from HTTPS Feishu image hosts without forwarding redirects',async()=>{
 let calls=0
 const get=async(_,options)=>{
   calls++
   assert.equal(options.redirect,'error')
   return new Response('abc',{headers:{'content-type':'image/png'}})
 }
 for(const url of ['http://s3-imfile.feishucdn.com/x','https://s1-imfile.feishucdn.com.example.org/a','https://localhost/','https://s1-imfile.feishucdn.com:8443/']){
   assert.equal(await imageData(url,get),'')
 }
 assert.equal(calls,0)
 assert.equal(await imageData('https://s1-imfile.feishucdn.com/a',get),'data:image/png;base64,YWJj')
})
test('active content and oversized avatars are discarded',async()=>{
 const url='https://s1-imfile.feishucdn.com/a'
 for(const [type,size] of [['image/svg+xml',40],['image/jpeg',200000]]){
  assert.equal(await imageData(url,async()=>new Response(new Uint8Array(size),{headers:{'content-type':type}})),'')
 }
})
