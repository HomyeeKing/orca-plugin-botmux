const $=s=>document.querySelector(s)
let zh=(localStorage.getItem('lang')||navigator.language).startsWith('zh'),cli=false,timer
const installPrompt=`Install BotMux Chat for Orca from https://github.com/HomyeeKing/orca-plugin-botmux

1. Run orca plugin list --json. Reuse an existing BotMux Chat installation.
   Otherwise run orca plugin install HomyeeKing/orca-plugin-botmux --json
   and show me the requested permissions before approval.
2. Check ~/.config/orca-plugin-botmux/ssh-host on the Orca computer.
   Use the saved SSH alias. If the file is missing or empty, start locally.
3. On that host, look for ~/.botmux/bin/botmux first, then command -v botmux.
   Check Node.js 22+ (including Orca’s remote runtime under ~/.orca-remote/runtimes/).
   Run the detected CLI with status --json, list --json and observe.
   Report only the connection status and session count. Never print secrets or chats.
4. If unavailable, list SSH targets with orca host list --json and ask me
   which host to use. Switch via the host menu under BotMux. Do not scan hosts.
5. Open BotMux Chat and verify the list loads. Do not send messages, restart
   BotMux or change its settings.`
function snippet(){
 clearTimeout(timer)
 $('#agent').setAttribute('aria-pressed',String(!cli))
 $('#cli').setAttribute('aria-pressed',String(cli))
 $('#snippet').textContent=cli?'orca plugin install HomyeeKing/orca-plugin-botmux --json':installPrompt
 $('#copyBtn span').textContent=cli?(zh?'复制命令':'Copy command'):(zh?'复制提示词':'Copy prompt')
}
$('#agent').onclick=()=>{cli=false;snippet()}
$('#cli').onclick=()=>{cli=true;snippet()}
$('#copyBtn').onclick=async()=>{
 try{
  await navigator.clipboard.writeText($('#snippet').textContent)
  $('#copyBtn span').textContent=zh?'已复制':'Copied'
 }catch{
  const selection=getSelection()
  selection.selectAllChildren($('#snippet'))
  $('#copyBtn span').textContent=zh?'请手动复制选中文本':'Copy the selected text manually'
 }
 clearTimeout(timer);timer=setTimeout(snippet,2200)
}
const screenshots=[
 ['list','Sessions','会话列表'],
 ['create','New session','新建会话'],
 ['reply','Conversation','继续对话'],
 ['hover','Quick actions','快捷操作'],
 ['complete','Completed','已完成']
]
let slide=0
function showSlide(step=0){
 slide=(slide+step+screenshots.length)%screenshots.length
 const [file,en,cn]=screenshots[slide]
 const img=$('#screen')
 if(img.dataset.file!==file){
  img.dataset.file=file
  img.src='assets/'+file+'.png'
 }
 img.alt=$('#caption').textContent=zh?cn:en
 $('#counter').textContent=String(slide+1).padStart(2,'0')+' / '+String(screenshots.length).padStart(2,'0')
}
$('#prev').onclick=()=>showSlide(-1)
$('#next').onclick=()=>showSlide(1)
$('.product').onkeydown=e=>{
 if($('#gallery').hidden || !['ArrowLeft','ArrowRight'].includes(e.key))return
 e.preventDefault()
 showSlide(e.key==='ArrowLeft'?-1:1)
}
let touch
$('#screen').ontouchstart=e=>{touch=e.touches.length===1?e.touches[0]:null}
$('#screen').ontouchend=e=>{
 if(!touch)return
 const end=e.changedTouches[0],x=end.clientX-touch.clientX
 if(Math.abs(x)>40 && Math.abs(x)>Math.abs(end.clientY-touch.clientY))showSlide(x<0?1:-1)
 touch=null
}
function lang(){
 document.documentElement.lang=zh?'zh-CN':'en'
 for(const el of document.querySelectorAll('[data-zh]')){
  el.dataset.en??=el.textContent
  el.textContent=zh?el.dataset.zh:el.dataset.en
 }
 $('#lang span').textContent=zh?'EN':'中文'
 $('#prev').ariaLabel=zh?'上一张截图':'Previous screenshot'
 $('#next').ariaLabel=zh?'下一张截图':'Next screenshot'
 if(!$('#gallery').hidden)showSlide()
 $('#close').ariaLabel=zh?'关闭':'Close'
 snippet()
}
$('#lang').onclick=()=>{zh=!zh;localStorage.setItem('lang',zh?'zh':'en');lang()}
lang()
const video=$('#demo video'),dialog=$('#demo'),preview=$('#preview')
let resume=false,wasPlaying=false
function selectMedia(images){
 if(images===!$('#gallery').hidden)return
 $('#video-mode').setAttribute('aria-pressed',String(!images))
 $('#image-mode').setAttribute('aria-pressed',String(images))
 $('#video-view').hidden=images
 $('#gallery').hidden=!images
 if(images){
  wasPlaying=!preview.paused
  preview.pause()
  showSlide()
 }else if(wasPlaying)preview.play().catch(()=>{})
}
$('#video-mode').onclick=()=>selectMedia(false)
$('#image-mode').onclick=()=>selectMedia(true)
if(!matchMedia('(prefers-reduced-motion: reduce)').matches)preview.play().catch(()=>{})
$('#watch').onclick=()=>{resume=!preview.paused;preview.pause();dialog.showModal();video.currentTime=0;video.play().catch(()=>{})}
$('#close').onclick=()=>dialog.close()
dialog.onclick=e=>{if(e.target===dialog)dialog.close()}
dialog.onclose=()=>{video.pause();if(resume)preview.play().catch(()=>{})}
function waves(){
 const canvas=$('#waves'),w=canvas.clientWidth,h=canvas.clientHeight,d=Math.min(devicePixelRatio,2)
 canvas.width=w*d;canvas.height=h*d
 const ctx=canvas.getContext('2d')
 ctx.scale(w*d/1440,h*d/800)
 const g=ctx.createLinearGradient(0,0,1440,0)
 for(const [k,v] of [[0,'#60e5c818'],[.34,'#4be6bc07'],[.57,'#83fdd052'],[.73,'#97b6ff55'],[1,'#c2a3ff66']])g.addColorStop(k,v)
 ctx.strokeStyle=g;ctx.lineWidth=1.1
 for(let i=0;i<49;i++){
  ctx.beginPath()
  ctx.moveTo(-5,680+4*i)
  ctx.bezierCurveTo(275,570+i*3,494,975-i*2,742,367+6*i)
  ctx.bezierCurveTo(980,-180+9*i,1160,795-6*i,1450,126+8*i)
  ctx.stroke()
 }
}
waves()
addEventListener('resize',waves)
