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
 for(const [type,size] of [['image/svg+xml',40],['image/jpeg',640*1024+1]]){
  assert.equal(await imageData(url,async()=>new Response(new Uint8Array(size),{headers:{'content-type':type}})),'')
 }
})

test('accept large Feishu PNG avatars within the size limit',async()=>{
 const data=new Uint8Array(450*1024)
 const src=await imageData('https://s3-imfile.feishucdn.com/large',async()=>new Response(data,{headers:{'content-type':'image/png'}}))
 assert.equal(src.length,'data:image/png;base64,'.length+data.length/3*4)
})
