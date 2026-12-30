# Developing BotMux Chat

Keep the README focused on installation and usage. Write contributor docs in English and panel labels in Chinese.

## Setup and checks

Use Node.js 22 and the Orca CLI. Set `CHROME_BIN` to your Chromium executable if Chrome is outside the default macOS location.

```sh
npm ci
orca plugin types . --json
npm run verify
orca plugin validate . --json
orca plugin check . --json
```

- `npm run verify` rebuilds the bridge, type-checks TypeScript and JavaScript, and runs the offline tests in `*.spec.mjs`.
- For UI changes, check the HTML panel in Orca too. `plugin check` alone does not render it. Use `orca plugin shot <plugin-key> --panel botmux-chat --json` and keep screenshots with real conversations private.
- `orca plugin test . --json` reads real sessions on the configured host. It requires a live Codex session with history and sends no messages.

## Where to edit

- `src/panel.ts` and `src/layout.ts` render the sidebar. Keep drafts and sync settings separate for each session binding.
- `src/protocol.ts` defines panel requests. `src/worker.ts` runs the bridge locally or over SSH. `src/rpc.mjs` and `src/service.mjs` route requests on the BotMux host.
- `src/history.mjs` reads Codex rollouts. `src/delivery.mjs` verifies Feishu replies. One Codex turn can produce several delivery receipts.
- `src/send.mjs` submits turns. `src/mirror.mjs` optionally posts the exact prompt to Feishu first.
- Commit regenerated `src/program.ts` with bridge changes. Edit its sources, never the bundle or generated `.orca/` types.

## Protect live conversations

- Recheck the session, process and Feishu topic before sending. Reject stale bindings and never fall back to another host or chat.
- Keep prompt sync off by default. Reuse request IDs for unchanged retries. Never retry automatically after an uncertain result.
- Use fixtures for send tests. Get explicit permission for the target and message before a live test. Leave running sessions and BotMux settings untouched.
- Keep credentials on the BotMux host. Pass prompts through stdin and keep real IDs, logs, chat content and local host aliases out of commits.
