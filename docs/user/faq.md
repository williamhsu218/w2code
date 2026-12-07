# FAQ

## How does W2 Code run agents?

W2 Code can run installed assistants such as Claude Code, Codex, OpenCode, or an [ACP agent](./providers-acp.md). It also has an [OpenAI API provider](./providers-openai-api.md) that streams replies and exposes project files and the terminal as tools.

## Why use W2 Code instead of Claude Code or the Codex app?

- **Bring your own subscription**: Use Claude, Codex, and every other agent you already have installed in one place.
- **Remote access**: Run W2 Code on the host that owns your projects, then connect from a paired device.
- **Native mobile app**: Approve steps, review PRs, and steer threads from iOS and Android.
- **Open source (MIT)**: Fork the source code under your own branding if you ever want something different.

## Can I use W2 Code with my Claude Code subscription?

Yes.

## How much does W2 Code cost?

W2 Code is free. Your provider usage is billed according to each provider's terms.

## Can I fork or redistribute W2 Code?

The source is available under the [MIT License](../../LICENSE). See [branding and source attribution](../../TRADEMARK.md).

## Why is my Claude 5-hour limit draining so fast?

Since v0.1.7, Claude in W2 Code drains your 5-hour limit at the same rate as Claude Code directly (an earlier Anthropic Agent SDK discrepancy has been resolved). If you still see it, [update W2 Code](./updating.md) on the machine running your agents.

## How do I use W2 Code remotely?

Your agents run wherever the W2 Code server runs. Start it on the host, then connect using LAN, Tailscale, or desktop SSH. See [Remote access](./remote-access.md).

## How do I use W2 Code on my phone?

Build a [mobile client](./install.md#mobile-app) or open the paired host in your phone's browser.

## Will I get banned for using my subscription?

No. W2 Code stays within the TOS of Claude Code, Codex, Google Antigravity, Grok Build, and official ACP bindings.

## Can I add a bunch of accounts for one provider?

W2 Code intentionally does not include an automatic multi-account switcher to avoid risking provider TOS bans. Adding a separate work/personal account is supported ([Codex](./providers-codex.md#use-multiple-accounts), [Claude](./providers-claude.md#multiple-accounts-and-presets)). For larger pools managed externally (e.g. via [CLIProxyAPI](https://github.com/router-for-me/CLIProxyAPI)), W2 Code can display pooled limits under Usage ([Connect a hub](./usage.md#connect-a-cliproxyapi-hub)).

## Can I use an API key or OpenRouter instead of a subscription?

Yes. Add another provider instance in **Settings → Providers** with its own environment variables and endpoint (your subscription setup stays untouched). See [OpenRouter for Claude](./providers-claude.md#openrouter-and-local-routers) and [Providers](./install.md#providers).

## Does W2 Code support local models?

No. W2 Code focuses on frontier coding agents.

## Where do my threads and code run?

The W2 Code server runs on your host. Agent requests go to the provider you configured. See [Diagnostics](./telemetry.md) for optional local logging and OpenTelemetry export.

## Worktrees are eating my disk. How do I clean them up?

Enable automatic cleanup or run **Delete now** in **Settings → Worktrees → Cleanup**. See [Storage cleanup](./project-settings.md#storage-cleanup).

## Is there voice input?

Yes—on-device speech on iOS, Android, and macOS 26+ desktop, or via a paired environment on web/desktop/mobile. See [Voice input](./voice-input.md).

## Does it work on Windows, Mac, and Linux?

Yes, all three (desktop app and CLI). Note: there is no standalone `w2code` binary for Intel Macs (use the desktop app there), and Windows users can also run agents inside WSL. See [Install](./install.md).

## Why is my provider not showing up?

Usually the provider CLI is not installed, not signed in, or not on the `PATH` of the **server machine** (especially with version managers). Authenticate on the server machine first (e.g. `codex login` or `claude auth login`) and set **Binary path** in **Settings → Providers** if needed.
