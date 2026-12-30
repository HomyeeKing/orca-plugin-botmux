# BotMux Chat

在 Orca 右侧栏点机器人图标，搜索机器人、标题或会话 ID。选择会话后可上滚加载更早消息。Enter 发送，Shift + Enter 换行。发送前请核对私聊或群聊标记。机器人可能把回复投递到原飞书话题。面板不会冒用用户身份向飞书发送提问。

## 安装

在 Orca 桌面端启用插件并检查代码及所需权限。插件会以当前用户权限执行 Node.js，并可读取当前所选 BotMux 主机上的会话。

```sh
orca plugin install HomyeeKing/orca-plugin-botmux --json
```

确认 Orca 显示的来源和权限后，使用它返回的批准指纹完成安装。安装后打开右侧的机器人面板。

默认在 Orca 所在主机执行，要求 PATH 可找到 Node.js 22。可选 SSH 方式使用 ~/.config/orca-plugin-botmux/ssh-host 文件，内容为单个已配置的 SSH 主机别名。示例中的 my-host 需要替换为你的主机别名。

```sh
mkdir -p ~/.config/orca-plugin-botmux
printf '%s\n' my-host > ~/.config/orca-plugin-botmux/ssh-host
```

远端需要 /usr/bin/node 22、本机 OpenSSH 已验证主机密钥且支持免交互登录。修改后重启插件 worker 即可，SSH 失败不会改用本机。

## 分组与提问同步

默认显示「运行中」，包含空闲但进程存活的会话。「未运行」集中显示未启动、已停止或暂时无法确认在线状态的会话，具体状态见每行右侧。搜索会更新两个标签的匹配数。各标签内会话按飞书应用分组，以机器人名称显示。点击组头可折叠，搜索期间临时展开匹配项。清空搜索后恢复原折叠状态。

「同步提问到飞书」默认关闭。开启后原机器人先以自己的身份在原话题发出纯文本提问原文，不添加来源前缀，再提交原 Agent。无需飞书用户代发权限。私聊开关在当前面板内按会话保留，群聊仅对本次发送开启，成功后复位。群聊成员可看到同步内容。面板重载后开关重置。

投递前比对 list、observe 与选中会话的机器人、聊天和话题根。无法确认话题时不降级为群发。BotMux post 只读标准输入，最多 8192 字节。未确认飞书投递时不提交 Agent。若提问已投递而 Agent 提交失败，飞书提问仍会保留。请先核对原话题，同一面板内原文重试复用请求号，BotMux post 的幂等重试期为首次尝试后 50 分钟。修改文本或重新打开面板后视为新请求。

## 所需环境

- Orca >=1.4.291，macOS 或 Linux。以 BotMux 3.95.0 与 Node.js 22 为测试环境。
- 头像来自 BotMux 主机 ~/.botmux/data/bots-info.json，按应用 ID 查找，只访问匹配的飞书图片 CDN，短时内存缓存，图片不可用时显示首字母。未向面板传递原始图片链接。
- 目标使用 ~/.botmux/bin/botmux 3.95.0、已运行的 Dashboard、有效的本机私有登录凭据、在线普通飞书 Codex 会话和 ~/.codex/sessions。无需打开 Orca 的 Agent Session History。
- 插件使用 trusted-worker，以当前用户运行 Node。只贡献一个 HTML 侧栏，无额外 Orca 能力。静态桥接程序经 SSH 启动，命令只从预定义列表选择，消息以标准输入 JSON 传输。Dashboard 凭据留在 BotMux 主机的内存中，HTTP 仅发往 127.0.0.1。面板不加载外部脚本，插件不持久化聊天正文。关闭窗口会丢弃草稿。
- 不升级、重启、唤醒或新建 BotMux 会话，不向 tmux 写入，不修改配置。其他 CLI 和无 rollout 的会话只显示状态。

## 数据与投递

面板可见时每 3 秒刷新。list --json 和 observe 通过 sessionId 合并，提交时再次核对 CLI 会话、飞书目标、进程、存活状态和待处理输入。切换会话独立保留内存草稿，绑定变化后拒绝旧请求。

历史按 cliSessionId 读 Codex rollout 的 response_item，按记录字节位置排序去重，每页 45 条，忽略不完整尾行、工具原文、内部指令与推理。只提取 BotMux 成功回执中的消息 ID。对 BOTMUX_NOTHING_TO_SEND 这种内部标记，通过 quoted --no-download 回读对应飞书卡片，核对机器人和话题根。普通群支持 BotMux 记录的子话题，缺少话题绑定时回退到会话范围的 history。仅有明确匹配的内容标注「飞书已投递」。已投递代表在飞书中读到了记录，不代表收件人已读。多张卡片可对应同一轮结束标记，仍按回执逐条显示。读取较慢时分批回填，未能核实会提示。面板不复制完整群聊、系统卡片或附件。

使用 Dashboard POST /api/trigger，target.kind=turn 并指定现有 botId、sessionId，不启用同步等待、异步结果截取或 steer。每次提交生成 UUID 作为请求号和 turnIdempotencyKey。相同草稿在当前面板失败重试复用请求号，不自动重发。若连接中断，请先核对历史再操作。刷新或重开面板后手动再次发送属于新请求。忙碌时可追加，已有待处理输入或同面板等待期间限制重复提交。连续输入可能归入同一 Codex 轮，不能保证每个输入有独立回复。看到回复中不代表飞书已经收到。

## 开发与检查

```sh
npm ci
orca plugin types . --json
npm run verify
orca plugin validate . --json
orca plugin check . --json
```

npm run verify 会重新生成 src/program.ts、严格检查 TypeScript 与 JavaScript，并执行离线测试。UI 测试使用本地 Chromium，可通过 CHROME_BIN 指定浏览器可执行文件路径。修改桥接模块后需提交更新的 src/program.ts。额外的 orca plugin test . --json 会读取实际主机的会话，需要至少一个有历史的在线 Codex 会话，不会发消息。前端使用本地 markdown-it，许可证在 src/vendor。
