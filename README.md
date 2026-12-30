# BotMux Chat for Orca

Find BotMux conversations by bot or status and continue a live Codex session from Orca’s right sidebar. The panel uses Chinese labels.

<p align="center">
  <a href="docs/images/botmux-sidebar.png">
    <img src="docs/images/botmux-sidebar.png" width="420" alt="BotMux sessions grouped by bot in Orca’s sidebar">
  </a>
</p>

## Install

You’ll need Orca 1.4.291+ with plugins enabled, Node.js 22, and a running BotMux Dashboard.

Paste this prompt into your coding agent:

```text
Install https://github.com/HomyeeKing/orca-plugin-botmux in Orca.
Reuse any existing installation. Show me the requested permissions before approval.
Open BotMux Chat and verify that sessions load without sending a message.
```

Or run:

```sh
orca plugin install HomyeeKing/orca-plugin-botmux --json
```

Review Orca’s approval prompt. The plugin runs Node.js with your account’s permissions.

BotMux runs locally by default. For SSH, put your host alias in `~/.config/orca-plugin-botmux/ssh-host` and restart the plugin. The remote host needs Node.js 22 at `/usr/bin/node` and non-interactive SSH access.

## Chat

Open the robot icon in the right sidebar, select a session, and press **Enter** to send. Use **Shift + Enter** for a new line.

**Feishu prompt sync is off by default.** Replies can still appear in Feishu. If you enable sync, the bot posts your question in the original topic before submitting it to the agent. In group chats, everyone in the topic can see it.
