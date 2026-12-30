/** Static template only. All remote text is assigned with textContent or escaped by Markdown. */
export const layout = `
<style>
:root{--ink:var(--orca-foreground,#eaecee);--bg:var(--orca-background,#17191c);--line:color-mix(in srgb,var(--ink) 11%,transparent);--muted:color-mix(in srgb,var(--ink) 65%,var(--bg));--soft:color-mix(in srgb,var(--ink) 5%,var(--bg));--green:#55d2ad;--accent:#6edec1;--warning:#f4ae84}
:root.light{--green:#097857;--accent:#086852;--warning:#ad441b}
*{box-sizing:border-box;scrollbar-width:thin;scrollbar-color:var(--line) transparent}
[hidden]{display:none!important}
body{margin:0;font:13px/1.55 -apple-system,BlinkMacSystemFont,"PingFang SC",sans-serif;color:var(--ink);background:var(--bg);height:100dvh;display:flex;flex-direction:column;overflow:hidden}
button,input,textarea{font:inherit;color:inherit;border:none;background:none;min-width:0;padding:0}
button{cursor:pointer;transition:background .15s}button:disabled{cursor:default;opacity:.5}
button:not(:disabled):hover{background:var(--soft)}
:focus-visible{outline:2px solid var(--accent);outline-offset:-2px}
input:focus,textarea:focus{outline:none}
svg{width:17px;height:17px;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round;flex:none}
header,.row,footer,label,.meta,.tools{display:flex;align-items:center;gap:9px}
header{padding:12px 13px;min-height:56px;border-bottom:1px solid var(--line);flex:none}
.grow{min-width:0;flex:1}
small,.meta,.tools,.center,footer{color:var(--muted);font-size:11.5px}
strong{font-weight:600;font-size:14px}
.clip{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.icon,.avatar{display:grid;place-items:center;flex:none;width:30px;height:30px;border-radius:9px}
#logo{background:#76dfbe;color:#102920}
#logo svg{width:20px;height:20px}
#row-error{padding:6px 14px;color:var(--warning);font-size:12px}
#error,#feedback{overflow-wrap:anywhere;max-height:6em;overflow:auto;color:var(--warning);font-size:12px}
#error:not(:empty){padding:8px 14px;background:var(--soft)}
#list,#detail{flex:1;min-height:0;display:flex;flex-direction:column}
label{margin:13px 13px 0;background:var(--soft);border:1px solid var(--line);padding:7px 10px;border-radius:9px;color:var(--muted)}
label:focus-within,.editor:focus-within{border-color:var(--accent)}
input{color:var(--ink);width:100%}
.tools{justify-content:space-between;margin:13px 15px 5px;font-weight:500;font-variant-numeric:tabular-nums}
#rows,#history{flex:1;overflow:auto;overscroll-behavior:contain;padding:0 7px 10px;min-height:0}
.tabs{display:flex;margin:10px 13px 5px;border-bottom:1px solid var(--line);gap:4px}
.tabs button{display:flex;align-items:center;justify-content:center;gap:4px;white-space:nowrap;flex:1;color:var(--muted);padding:6px 0 9px;border-bottom:2px solid transparent;font-weight:500}
.tabs button[aria-selected=true]{color:var(--accent);border-color:currentColor}
.tabs span{font-size:11px;font-variant-numeric:tabular-nums;border-radius:10px;background:color-mix(in srgb,currentColor 10%,transparent);padding:0 6px}
.bot-group{margin-top:6px}
.group-bar{display:flex;align-items:center;gap:2px;padding-right:4px;border-radius:9px;background:color-mix(in srgb,var(--tone) 7%,transparent)}
.bot-heading{display:flex;align-items:center;gap:9px;min-width:0;flex:1;padding:7px 9px 7px 8px;text-align:left;border-radius:9px}
.new-session{color:color-mix(in srgb,var(--tone) 70%,var(--ink))}
.new-session:hover{background:color-mix(in srgb,var(--tone) 12%,transparent)}
.bot-heading strong,.bot-heading small{line-height:20px}
.bot-heading strong{font-size:13px}
.bot-heading small{font-variant-numeric:tabular-nums;white-space:nowrap}
.bot-heading .arrow{width:15px;height:15px;color:var(--muted)}
.bot-heading[aria-expanded=true] .arrow{transform:rotate(90deg)}
.new-session svg{width:19px;height:19px;stroke-width:2}
.avatar{color:color-mix(in srgb,var(--tone) 76%,var(--ink));background:color-mix(in srgb,var(--tone) 17%,transparent);font-weight:600;font-size:13px;width:25px;height:25px;border-radius:7px}
.avatar{overflow:hidden;border-radius:50%;flex:none;--tone:var(--accent)}
.bot-heading .avatar{--tone:inherit;width:29px;height:29px}
.avatar img{width:100%;height:100%;object-fit:cover}
.meta .avatar{width:20px;height:20px;font-size:10px}
.row{width:100%;text-align:left;padding:9px 10px 9px 20px;gap:10px;border-radius:9px}
.session-line{position:relative;border-radius:9px}
.session-line:is(:hover,:focus-within){background:var(--soft)}
.session-line .row:hover{background:none}
.session-line .row .state{min-width:55px;justify-content:flex-end}
.row-actions{position:absolute;right:5px;top:50%;transform:translateY(-50%);display:flex;align-items:center;opacity:0;pointer-events:none}
.row-actions button{color:var(--muted)}
.row-actions button:hover,.row-actions button:focus-visible{color:var(--accent)}
.row-actions .finish{color:var(--accent)}
.session-line:is(:hover,:focus-within) .row-actions{opacity:1;pointer-events:auto}
.session-line:is(:hover,:focus-within) .state{visibility:hidden}
@media(hover:none){.row-actions{opacity:1;pointer-events:auto}.session-line .state{visibility:hidden}}
@media(max-width:300px){.tabs{margin-inline:6px}.tabs button{font-size:11px}.tabs span{padding:0 4px}}
.session-line+.session-line:before{content:"";position:absolute;top:0;left:20px;right:10px;height:1px;background:var(--line)}
.row .clip{font-size:13px;font-weight:500}
.meta{gap:7px;margin-top:3px}
.meta .clip{font-weight:400;font-size:11.5px}
.state{display:flex;align-items:center;gap:5px;white-space:nowrap;font-size:11px;color:var(--muted)}
.state:before{content:"";border-radius:50%;height:6px;width:6px;background:currentColor}
.online{color:var(--green)}.busy{color:var(--warning)}
.center{text-align:center;padding:26px 12px}
footer{padding:9px 14px;border-top:1px solid var(--line);justify-content:space-between}
#history{padding:12px 15px;overflow-anchor:none;user-select:text}
#older,#jump{display:block;margin:0 auto 16px;border:1px solid var(--line);border-radius:16px;color:var(--muted);font-size:11px;padding:5px 12px}
#jump{margin:3px auto}
article{margin:0 0 21px;display:flex;flex-direction:column;gap:5px}
article.user{align-items:flex-end}
article .meta{font-size:11px}article b{font-weight:600;color:var(--accent)}.user b{color:var(--muted)}
.body{max-width:100%;overflow-wrap:anywhere;line-height:1.7}
.user .body{padding:9px 13px;background:var(--soft);border-radius:14px 3px 14px 14px;max-width:93%}
.body>:first-child{margin-top:0}.body>:last-child{margin-bottom:0}
.body p,.body ul,.body ol,.body pre,.body blockquote{margin:8px 0}
.body ul,.body ol{padding-left:21px}
.body h1,.body h2,.body h3,.body h4{font-size:14px;margin:14px 0 5px}
.body code{font:12px/1.6 ui-monospace,Menlo,monospace;background:var(--soft);border-radius:4px;padding:1px 4px}
.body pre,.body table{display:block;overflow:auto;max-width:100%;border:1px solid var(--line);border-radius:9px;background:var(--soft);border-collapse:collapse}
.body pre{padding:10px}.body pre code{padding:0;background:none}
.body td,.body th{padding:5px 8px;border:1px solid var(--line)}
.body blockquote{padding-left:10px;border-left:3px solid var(--line);color:var(--muted)}
.body .ref{color:var(--accent)}
form{padding:8px 12px 12px;border-top:1px solid var(--line)}
#feedback{color:var(--muted);margin:0 2px 7px}
.sync-line{display:flex;align-items:center;gap:7px;margin:0 1px 8px;padding:0;border:0;background:none;cursor:pointer;font-size:12px}
.sync-line input{appearance:none;width:26px;height:15px;flex:none;cursor:pointer;background:color-mix(in srgb,var(--ink) 24%,transparent);border-radius:10px;padding:2px;margin:0}
.sync-line input::before{content:"";display:block;width:11px;height:11px;border-radius:50%;background:var(--bg);transition:transform .15s}
.sync-line input:checked{background:var(--accent)}
.sync-line input:checked::before{transform:translateX(11px)}
.sync-line:has(:checked){color:var(--accent)}
.sync-line input:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.sync-line input:disabled{opacity:.55;cursor:default}
.sync-line small{margin-left:auto;color:var(--muted)}
#feedback.fail{color:var(--warning)}
.editor{border:1px solid var(--line);border-radius:13px;background:var(--soft);padding:10px}
textarea{resize:none;display:block;width:100%;min-height:42px;max-height:145px;overflow:auto}
.editor .tools{margin:5px 0 0;gap:6px;font-size:11px}
#send,#apply{background:var(--accent);color:var(--bg);display:flex;gap:4px;align-items:center;padding:6px 11px;border-radius:8px;font-size:12px;font-weight:600;white-space:nowrap;flex:none}
#send[aria-busy=true]{opacity:1;cursor:progress;background:color-mix(in srgb,var(--accent) 80%,var(--bg))}
#send circle,#send[aria-busy=true] path{display:none}
#send[aria-busy=true] circle{display:block;transform-origin:center;animation:send-spin .85s linear infinite}
@keyframes send-spin{to{transform:rotate(1turn)}}
@media(prefers-reduced-motion:reduce){#send[aria-busy=true] circle{animation:none}}
#send:hover:not(:disabled),#apply:hover:not(:disabled){filter:brightness(1.1)}
@media(max-width:275px){.avatar,#logo{display:none}.session-line+.session-line:before{left:8px}.row{gap:5px}#send{padding-inline:6px}.editor .tools span{font-size:10px}}
#manage{width:min(380px,calc(100% - 24px));max-height:calc(100% - 24px);padding:0;border:1px solid var(--line);border-radius:15px;color:var(--ink);background:var(--bg);box-shadow:0 12px 42px #0005}
#manage::backdrop{background:#0008}
#manage form{border:none;padding:16px}
#manage h2{font-size:15px;margin:0}
#manage fieldset{padding:0;margin:0;border:0;min-width:0}
#manage label{margin:0;padding:0;border:none;background:none;display:block}
#manage .modes{display:flex;gap:3px;border-radius:10px;background:var(--soft);padding:3px;margin-top:14px}
#manage .modes label{flex:1;text-align:center;position:relative;padding:6px 2px;cursor:pointer;border-radius:8px}
#manage .modes input{position:absolute;opacity:0;inset:0;margin:0;cursor:pointer;height:100%}
#manage .modes label:has(:checked){color:var(--accent);background:color-mix(in srgb,var(--accent) 12%,transparent);font-weight:600}
#manage .modes label:has(:focus-visible){outline:2px solid var(--accent)}
#manage .field{margin:14px 0 5px;font-size:12px}
#manage input[type=text],#manage textarea{padding:8px 10px;border:1px solid var(--line);border-radius:8px;background:var(--soft);display:block}
#manage input:focus,#manage textarea:focus{border-color:var(--accent)}
#manage small{display:block;overflow-wrap:anywhere;margin-top:5px}
#manage .actions{display:flex;align-items:center;justify-content:flex-end;gap:7px;margin-top:15px}
#manage .actions button{padding:7px 13px;border-radius:8px}
#manage-note{font-size:12px;color:var(--warning);overflow-wrap:anywhere}
#manage-note:not(:empty){margin-top:10px}
#host-picker{display:flex;align-items:center;max-width:100%;gap:4px;font-size:12px;color:var(--muted);border-radius:5px}
#host-picker:is(:hover,[aria-expanded=true]){color:var(--accent)}
#host-picker svg{width:13px;height:13px}
#host-menu{position:fixed;inset:56px auto auto min(46px,10vw);margin:0;width:min(308px,86vw);max-height:calc(100% - 68px);overflow:auto;padding:5px;color:var(--ink);background:var(--bg);border:1px solid var(--line);border-radius:12px;box-shadow:0 12px 36px #0005}
#host-menu::backdrop{background:#0002}
#host-menu .tools{margin:0 2px 3px 10px}
.host-option{display:flex;align-items:center;gap:9px;border-radius:8px;width:100%;padding:9px 10px;text-align:left}
.host-option[aria-current=true]{background:var(--soft);color:var(--accent)}
.host-option small{font-size:11px;white-space:nowrap}
.host-option .absent,#host-note.fail{color:var(--warning)}
#host-note{font-size:12px;color:var(--muted);overflow-wrap:anywhere}
#host-note:not(:empty){padding:9px;display:flex;align-items:center;gap:8px}
.host-option[aria-busy=true]{opacity:1;cursor:progress;color:var(--accent);background:var(--soft)}
.host-option[aria-busy=true] small{display:none}
.host-option[aria-busy=true]::after,#host-note[aria-busy=true]::before{content:"";width:10px;height:10px;border:1.5px solid var(--accent);border-right-color:transparent;border-radius:50%;flex:none;animation:send-spin .85s linear infinite}
@media(prefers-reduced-motion:reduce){.host-option[aria-busy=true]::after,#host-note[aria-busy=true]::before{animation:none}}
.host-empty{padding:clamp(18px,9vh,72px) 14px;text-align:center;display:flex;flex-direction:column;align-items:center;gap:9px}
.host-empty>svg{width:30px;height:30px;color:var(--accent)}
.host-empty small{font-size:12px;max-width:290px;overflow-wrap:anywhere}
.host-empty .tools{margin:6px 0 0;flex-wrap:wrap;justify-content:center}
.host-empty button{border-radius:8px;padding:6px 11px;color:var(--ink);font-size:12px;border:1px solid var(--line)}
.host-empty button:first-child{color:var(--accent);background:color-mix(in srgb,var(--accent) 9%,transparent)}
</style>
<header>
 <button id="back" class="icon" title="返回会话列表" aria-label="返回会话列表" hidden><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg></button>
 <span class="icon" id="logo"><svg viewBox="0 0 24 24"><rect x="3" y="6" width="18" height="14" rx="5"/><path d="M12 6V3M8.5 12v2m7-2v2"/></svg></span>
 <div class="grow"><strong id="title" class="clip">BotMux</strong><button id="host-picker" aria-haspopup="dialog" aria-expanded="false" aria-controls="host-menu" title="切换环境"><span id="host-name" class="clip">正在连接…</span><svg viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></svg></button><small class="clip" id="sub" hidden></small></div>
 <button id="rename" class="icon" title="重命名会话" aria-label="重命名会话" hidden><svg viewBox="0 0 24 24"><path d="m15 5 4 4M4 20l4-1L21 6a2.8 2.8 0 0 0-4-4L4 15z"/></svg></button>
 <span class="state" id="status" hidden></span>
 <button id="refresh" class="icon" aria-label="刷新" title="刷新"><svg viewBox="0 0 24 24"><path d="M20 10a8 8 0 1 0-.8 6M20 4v6h-6"/></svg></button>
</header>
<dialog id="host-menu" aria-labelledby="host-label">
 <div class="tools"><span id="host-label">选择 BotMux 环境</span><button class="icon" id="host-close" aria-label="关闭环境列表"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M6 18 18 6"/></svg></button></div>
 <div id="host-options"></div>
 <div id="host-note" role="status"></div>
</dialog>
<div id="error" role="alert"></div>
<section id="list">
 <label><svg viewBox="0 0 24 24"><circle cx="10" cy="10" r="7"/><path d="M15 15l6 6"/></svg><input id="search" type="search" placeholder="搜索会话或机器人" aria-label="搜索会话或机器人"></label>
 <div role="tablist" class="tabs" aria-label="会话状态">
  <button id="running" role="tab" aria-controls="rows" aria-selected="true">运行中 <span id="onCount">–</span></button>
  <button id="stopped" role="tab" aria-controls="rows" aria-selected="false" tabindex="-1">未运行 <span id="offCount">–</span></button>
  <button id="completed" role="tab" aria-controls="rows" aria-selected="false" tabindex="-1">已完成 <span id="doneCount">–</span></button>
 </div>
 <div id="row-error" role="alert" hidden></div>
 <div id="rows" role="tabpanel" aria-labelledby="running"><div class="center">正在加载会话…</div></div>
 <footer><span>BotMux 会话</span><span id="synced"></span></footer>
</section>
<section id="detail" hidden>
 <div id="history" role="log" aria-label="会话消息" tabindex="0">
  <button id="older" hidden>加载更早的消息</button><div id="messages"></div>
 </div>
 <button id="jump" hidden>查看新消息 ↓</button>
 <form>
  <div id="feedback" role="status"></div>
  <label class="sync-line"><input type="checkbox" role="switch" id="mirror" aria-label="同步提问到飞书">同步提问到飞书<small id="audience"></small></label>
  <div class="editor"><textarea rows="2" id="draft" aria-label="输入消息" placeholder="继续这段对话…" disabled></textarea>
   <div class="tools"><span id="delivery">Shift + Enter 换行</span><button id="send" disabled>发送<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M12 20V4m-7 7 7-7 7 7"/><circle cx="12" cy="12" r="7" stroke-width="2" stroke-dasharray="32 12"/></svg></button></div>
  </div>
 </form>
</section>
<dialog id="manage" aria-labelledby="manage-title" aria-describedby="manage-bot">
 <form id="manage-form">
  <h2 id="manage-title"></h2>
  <small id="manage-bot"></small>
  <fieldset id="fields">
   <div id="create-mode">
    <div class="modes" role="radiogroup" aria-label="会话类型">
     <label><input type="radio" name="mode" id="feishu" checked>飞书会话</label>
     <label><input type="radio" name="mode" id="independent">独立会话</label>
    </div>
    <small id="mode-hint"></small>
   </div>
   <label class="field" for="session-title">会话名称</label>
   <input type="text" id="session-title" autocomplete="off">
   <div id="first">
    <label class="field" for="first-message">首条消息</label>
    <textarea id="first-message" rows="4" placeholder="告诉机器人你想做什么…"></textarea>
   </div>
  </fieldset>
  <div id="manage-note" role="status"></div>
  <div class="actions">
   <button id="cancel" type="button">取消</button>
   <button id="apply" type="submit">创建并发送</button>
  </div>
 </form>
</dialog>`
