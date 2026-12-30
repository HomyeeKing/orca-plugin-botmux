const $=s=>document.querySelector(s)
let zh=(localStorage.getItem('lang')||navigator.language).startsWith('zh'),cli=false,timer
const promptEn=`Install https://github.com/HomyeeKing/orca-plugin-botmux in Orca.
Reuse any existing installation. Show me the requested permissions before approval.
Open BotMux Chat and verify that sessions load without sending a message.`
const promptZh=`请在 Orca 中安装 https://github.com/HomyeeKing/orca-plugin-botmux
如果已经安装，请复用现有版本。批准前请向我展示所需权限。
打开 BotMux Chat，检查会话列表能否加载，不要发送测试消息。`
function snippet(){
 clearTimeout(timer)
 $('#agent').setAttribute('aria-pressed',String(!cli))
 $('#cli').setAttribute('aria-pressed',String(cli))
 $('#snippet').textContent=cli?'orca plugin install HomyeeKing/orca-plugin-botmux --json':zh?promptZh:promptEn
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
function lang(){
 document.documentElement.lang=zh?'zh-CN':'en'
 for(const el of document.querySelectorAll('[data-zh]')){
  el.dataset.en??=el.textContent
  el.textContent=zh?el.dataset.zh:el.dataset.en
 }
 $('#lang span').textContent=zh?'EN':'中文'
 $('#close').ariaLabel=zh?'关闭':'Close'
 snippet()
}
$('#lang').onclick=()=>{zh=!zh;localStorage.setItem('lang',zh?'zh':'en');lang()}
lang()
const video=$('#demo video'),dialog=$('#demo'),preview=$('#preview')
let resume=false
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
