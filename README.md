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
✅ Switch between local BotMux and SSH hosts from the sidebar.

## Install

You’ll need Orca 1.4.291+ with plugins enabled, Node.js 22, and a running BotMux Dashboard.

### Install with an agent

Paste this prompt into your coding agent.

```text
Install BotMux Chat for Orca from https://github.com/HomyeeKing/orca-plugin-botmux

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
   BotMux or change its settings.
```

### Install with the CLI

```sh
orca plugin install HomyeeKing/orca-plugin-botmux --json
```

Review Orca’s approval prompt. The plugin runs Node.js with your account’s permissions.

### Connect over SSH (optional)

Click the host name under **BotMux** to switch between this computer and an SSH host. The menu uses Orca’s SSH targets, falling back to explicit aliases in `~/.ssh/config`. Only the selected host is contacted.

The plugin starts locally unless you previously selected a host. It looks for `~/.botmux/bin/botmux`, then checks PATH. Remote hosts need non-interactive SSH and Node.js 22 or later. The bundled Orca remote runtime also works.

The last successful selection is saved in `~/.config/orca-plugin-botmux/ssh-host`. If a new connection fails, the previous host stays selected.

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
