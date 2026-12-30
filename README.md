# BotMux Chat for Orca

Find BotMux conversations by bot or status and continue a live Codex session from Orca’s right sidebar. The panel uses Chinese labels.

<p align="center">
  <a href="docs/images/botmux-sidebar.png">
    <img src="docs/images/botmux-sidebar.png" width="420" alt="BotMux sessions grouped by bot in Orca’s sidebar">
  </a>
</p>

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

### Running / Not running

**Running** opens by default and includes idle agents. Switch to **Not running** to find inactive sessions. Click a bot’s name to collapse or expand its group.

### Sync prompts to Feishu

- **Off (default)** — Only the agent receives your prompt. Replies can still appear in Feishu.
- **On** — The bot posts your prompt in the original Feishu topic before sending it to the agent. Group members can see it.

In group chats, sync turns off after each successful send.

## Mobile

Continue the same conversation in the original Feishu topic on your phone. The plugin panel runs in Orca desktop.

[Development guide](AGENTS.md)
