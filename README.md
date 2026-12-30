# BotMux Chat for Orca

Browse existing BotMux conversations in Orca’s right sidebar and continue a live Codex session with its original context. Connect to BotMux on your machine or over SSH. The panel currently uses Chinese labels.

<p align="center">
  <a href="docs/images/botmux-sidebar.png">
    <img src="docs/images/botmux-sidebar.png" width="420" alt="BotMux Chat in Orca’s right sidebar, showing seven running sessions grouped by bot and one inactive session in a separate tab">
  </a>
</p>

## Install with an agent

Copy this prompt into an agent that can run commands on the machine hosting Orca.

```text
Install BotMux Chat for Orca from https://github.com/HomyeeKing/orca-plugin-botmux.

1. Check that Orca is running, plugins are enabled, and the Orca CLI is available.
   Run `orca plugin list --json`. If BotMux Chat is already installed, reuse it
   and tell me its source and version. Do not install a second copy.
2. For a new installation, run
   `orca plugin install HomyeeKing/orca-plugin-botmux --json`.
   If Orca requests approval, show me the source and requested access.
   Wait for my approval, then use the exact command and fingerprint Orca returned.
3. Preserve my existing SSH configuration. If BotMux is not local and no target
   is configured, ask me for the SSH host alias. Never guess the host.
4. Open the botmux-chat panel using the plugin key returned by Orca.
   Verify that the session list loads and report any errors without exposing
   chat contents or credentials. Do not send test messages, start sessions,
   restart BotMux, or change its configuration.
```

## Requirements

- **Orca desktop** 1.4.291 or later on macOS or Linux, with plugins enabled.
- **BotMux** at `~/.botmux/bin/botmux` on the target machine. The plugin was tested with BotMux 3.95.0 and Node.js 22.
- **For conversation history**, readable Codex rollout files under `~/.codex/sessions` on the target machine. Orca’s Agent Session History can stay off.
- **For sending**, a running BotMux Dashboard, an existing private Dashboard credential, and a live Codex session connected to Feishu. Sessions without a supported transcript show status only.

## Install manually

Run this on the Orca host. No local build is required.

```sh
orca plugin install HomyeeKing/orca-plugin-botmux --json
```

**Review the requested access before approving.** BotMux Chat runs a trusted Node.js worker with your operating system account’s permissions. It contributes one sidebar panel and requests no additional Orca capabilities.

If Orca returns `approval_required`, review the repository and permissions, then run the exact command it provides with `--approve`. The fingerprint is specific to the source, version, files, and access.

Open **BotMux Chat** using the robot icon in the right sidebar. You can also find the installed key with `orca plugin list --json` and use it in the command below.

```sh
orca plugin open <plugin-key> --panel botmux-chat --json
```

### Choose the BotMux host

**Local** is the default. Make sure Orca can find `node` on its PATH.

**SSH** is optional. First verify that the host alias works with non-interactive SSH, that its host key is trusted, and that Node.js 22 is available at `/usr/bin/node` on the remote machine. Replace `my-host` with your alias. The second command replaces any previous BotMux Chat host selection.

```sh
mkdir -p ~/.config/orca-plugin-botmux
printf '%s\n' my-host > ~/.config/orca-plugin-botmux/ssh-host
```

Restart the plugin worker after changing the host. To return to local mode, clear the contents of the `ssh-host` file and restart the worker. If SSH fails, the plugin does not switch to a different machine.

```sh
orca plugin restart <plugin-key> --json
```

## Use the panel

- **Find a session.** The Running tab includes live processes that are currently idle. The other tab groups stopped sessions and sessions whose status cannot be confirmed. Search by bot, title, or session ID. Matching groups expand while you search.
- **Read history.** Select a conversation and scroll up for older messages. The panel renders Markdown and code blocks, loads 45 messages at a time, and refreshes every three seconds while visible.
- **Continue a conversation.** Press Enter to send or Shift + Enter for a new line. Drafts stay separate when switching sessions. Reloading the panel clears them.
- **Check delivery.** The panel marks a reply as delivered only after reading the matching Feishu message. This confirms delivery, not that anyone read it. Several inputs can share a Codex turn and produce multiple replies.

### Optional prompt sync to Feishu

**Prompt sync is off by default.** Bot replies can still appear in Feishu when sync is off.

When enabled, the original bot posts your prompt as plain text in the original Feishu topic, without a prefix, then submits it to the agent. It uses the bot’s identity and does not require permission to send as you. Group members can see the prompt. In a group, the switch resets after each successful submission. In a private chat, the panel remembers the setting for that session until reload.

- Synced prompts are limited to 8,192 UTF-8 bytes. If the topic or delivery cannot be verified, the plugin stops before submitting to the agent.
- If Feishu receives the prompt but agent submission fails, the posted message remains visible. Check the thread before retrying.
- The plugin never retries automatically. Retrying the unchanged draft in the same panel reuses its request ID. BotMux documents a 50-minute retry window for `post`. Editing the text or reopening the panel can create a new request.

## How it works

The worker combines `botmux list --json` metadata with live `botmux observe` state. Before sending, it checks the selected session, CLI process, bot, chat, and pending input. It submits a turn through the local Dashboard’s `POST /api/trigger` endpoint with the existing bot and session IDs and a per-request idempotency key. It never types into tmux or starts a replacement session.

The timeline combines Codex conversation records with verified Feishu replies. It orders and deduplicates records by file position, skips incomplete trailing records, and filters out tool output and reasoning. The worker uses delivery receipts to retrieve matching Feishu cards and checks the sender and topic. The panel does not reproduce the entire Feishu chat or download attachments.

Dashboard credentials stay on the BotMux host. The worker sends Dashboard requests only to loopback. It reads avatar metadata from `~/.botmux/data/bots-info.json`, fetches images from supported Feishu CDN hosts, and caches them in memory. Initials appear if an image is unavailable. The plugin does not persist conversation text.

## Development

Use Node.js 22, npm, the Orca CLI, and a local Chromium browser. Set `CHROME_BIN` if Chrome is outside the default macOS location.

```sh
npm ci
orca plugin types . --json
npm run verify
orca plugin validate . --json
orca plugin check . --json
```

`npm run verify` rebuilds `src/program.ts`, type-checks TypeScript and JavaScript, and runs offline tests. Commit the regenerated file when changing the bridge. The HTML panel also has Chromium interaction tests.

For a read-only integration test, run `orca plugin test . --json` against a reachable BotMux host with at least one live Codex session containing history. The test does not send messages.

The bundled Markdown renderer is [markdown-it](src/vendor/markdown-it.LICENSE.txt).
