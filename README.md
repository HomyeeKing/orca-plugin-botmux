# BotMux Chat for Orca

[Website & demo](https://homyeeking.github.io/orca-plugin-botmux/) · [Install](https://homyeeking.github.io/orca-plugin-botmux/#install)

Find BotMux conversations by bot or status and continue a live Codex session from Orca’s right sidebar. The panel uses Chinese labels.

<p align="center">
  <a href="docs/images/botmux-sidebar.png">
    <img src="docs/images/botmux-sidebar.png" width="420" alt="BotMux sessions grouped by bot in Orca’s sidebar">
  </a>
</p>

## Features

✅ Start a **Feishu session** (default) in a new private topic with the selected bot.<br>
✅ Start an **independent session** with separate context and no Feishu delivery.<br>
✅ Rename a BotMux session without changing the Feishu chat or topic title.<br>
✅ Mark sessions as completed and restore them without stopping the agent.<br>
✅ Discover new Feishu sessions automatically on the connected BotMux host.<br>
✅ Search by bot or title, collapse bot groups, and filter by running status.<br>
✅ Show Feishu bot avatars and live session status.<br>
✅ Read Markdown and code blocks, load older messages, and continue the original Codex conversation.<br>
✅ Optionally sync follow-up prompts to Feishu and verify reply delivery.<br>
✅ Connect to local BotMux or a remote host over SSH.

## Install

You’ll need Orca 1.4.291+ with plugins enabled, Node.js 22, and a running BotMux Dashboard.

### Install with an agent

Paste this prompt into your coding agent.

```text
Install https://github.com/HomyeeKing/orca-plugin-botmux in Orca.
Reuse any existing installation. Show me the requested permissions before approval.
Open BotMux Chat and verify that sessions load without sending a message.
```

### Install with the CLI

```sh
orca plugin install HomyeeKing/orca-plugin-botmux --json
```

Review Orca’s approval prompt. The plugin runs Node.js with your account’s permissions.

### Connect over SSH (optional)

The plugin uses local BotMux by default. To switch, put your SSH alias in `~/.config/orca-plugin-botmux/ssh-host` and restart the plugin. The remote host needs non-interactive SSH access and Node.js 22 at `/usr/bin/node`.

## Chat

Click the robot icon in the right sidebar. Select a session and press **Enter** to send or **Shift + Enter** for a new line.

### Create or rename a session

Click **+** beside a bot, choose a session type, and send the first message. Feishu mode posts that message in a new topic and requires one identifiable private chat with the bot. Choose independent mode to keep the conversation out of Feishu.

Hover over a session and click the pencil to rename it, or click **✓** to move it to **Completed**. Use the restore arrow there to return it to its current status tab. Completion is saved locally and leaves the agent running.

The list refreshes every three seconds while the panel is visible. A reply in an existing Feishu topic stays in that session.

### Session tabs

**Running** opens by default and includes idle agents. Switch to **Not running** to find inactive sessions. Click a bot’s name to collapse or expand its group.

### Sync follow-up prompts to Feishu

- **Off (default)** — Only the agent receives your prompt. Replies can still appear in Feishu.
- **On** — The bot posts your prompt in the original Feishu topic before sending it to the agent. Group members can see it.

In group chats, sync turns off after each successful send.

## Mobile

Continue Feishu sessions in the original topic on your phone. The plugin panel runs in Orca desktop.

[Development guide](AGENTS.md)
