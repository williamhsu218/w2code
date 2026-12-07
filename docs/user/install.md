# Install W2 Code

Use the [W2 Code GitHub releases](https://github.com/williamhsu218/w2code/releases) for builds, or run the project from source.

## Command line

After a CLI release is available for your platform, install it with the repository's installer.

**macOS or Linux**

```sh
curl -fsSL https://raw.githubusercontent.com/williamhsu218/w2code/main/scripts/install.sh | sh
```

**Windows PowerShell**

```powershell
irm https://raw.githubusercontent.com/williamhsu218/w2code/main/scripts/install.ps1 | iex
```

Run `w2code` to start a server and open the Web app. Run `w2code serve` to leave the browser closed, or `w2code up --lan` and `w2code pair` to connect another device. See the [CLI reference](./cli.md).

W2 Code uses `~/.w2code` by default. To use an existing environment, pass `--base-dir <directory>` to the CLI or set `T3CODE_HOME` for the desktop app.

## Desktop app

When an installer is available, choose the build for your OS and CPU in [GitHub Releases](https://github.com/williamhsu218/w2code/releases). You can also build from source.

The desktop app can install the `w2code` command from **Settings → About**. Run `w2code app ../my-project` to open a folder in the running desktop app.

On Windows, select a WSL distro from **Settings → Sharing & access** to run agents and projects inside that distro. Install your provider CLIs inside the distro.

## Build from source

Follow the [development guide](../operations/00_development.md) to install Vite+ and the Node.js version specified in [package.json](../../package.json).

```sh
git clone https://github.com/williamhsu218/w2code.git
cd w2code
vp i
vp run dev --no-seed
```

Use `vp run dev:desktop --no-seed` for the desktop development app. To package an installer, run `vp run dist:desktop:win:x64` on Windows or `vp run dist:desktop:dmg:arm64` on Apple silicon. Artifacts are written to `release/`.

## Mobile app

Build the [Expo client](https://github.com/williamhsu218/w2code/tree/main/apps/mobile) or [Nitro client](https://github.com/williamhsu218/w2code/tree/main/apps/mobile-nitro) from source. Connect it to your host with a [one-time pairing link](./remote-access.md). If you only need to check a thread from your phone, open your paired host in the phone's browser.

## Providers

Open **Settings → Providers** (web or desktop), select the environment, and enable the providers you use. Provider credentials and executables are configured on the **environment's machine**.

| Provider         | Install and authenticate                                                                                                                | Guide                                     |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------- |
| **OpenAI API**   | Add **OpenAI API** and use the host's `OPENAI_API_KEY` or a key configured for this provider.                                           | [OpenAI API](./providers-openai-api.md)   |
| **Codex**        | **Set up** on the Welcome page installs [Codex CLI](https://developers.openai.com/codex/cli) and signs in, or run `codex login`.        | [Codex](./providers-codex.md)             |
| **Claude**       | **Set up** on the Welcome page installs [Claude Code](https://claude.com/product/claude-code) and signs in, or run `claude auth login`. | [Claude](./providers-claude.md)           |
| **Grok Build**   | Enable Grok Build and sign in in Settings, or set `CURSOR_API_KEY`.                                                                     | [Grok Build](./providers-grok.md)         |
| **Antigravity**  | **Set up** on the Welcome page installs Google's CLI (or the managed runtime) and signs in with Google.                                 | [Antigravity](./providers-antigravity.md) |
| **OpenCode**     | Install [OpenCode](https://opencode.ai) and run `opencode auth login`.                                                                  | [OpenCode](./providers-opencode.md)       |
| **Kiro**         | Install [Kiro CLI](https://kiro.dev/docs/cli/) and run `kiro-cli login`.                                                                | [Kiro](./providers-kiro.md)               |
| **Pi**           | Install [Pi](./providers-pi.md) (Node.js 22.19+) and run `pi` → `/login`.                                                               | [Pi](./providers-pi.md)                   |
| **Muse Code**    | Install [Muse Code](https://dev.meta.ai/docs/muse-code) and run `muse login`.                                                           | [Muse Code](./providers-muse.md)          |
| **fx**           | Install [fx](https://fx.sh) and run `fx login`.                                                                                         | [fx](./providers-fx.md)                   |
| **ACP Registry** | Add GitHub Copilot and other agents in **Settings → Providers → Add provider → Show more**.                                             | [ACP](./providers-acp.md)                 |

- **Binary path**: If a CLI isn't on the server's `PATH` (common with version managers), set **Binary path** in the provider's settings.
- **Updates**: Click **Update now** on outdated provider cards (supports Homebrew, mise `latest`, npm/pnpm/Yarn/Bun/Volta/Vite+, or the CLI's own updater; update Nix, Chocolatey, or pinned mise installs manually).
- **Multiple instances**: Add extra provider instances for separate accounts, API keys, or custom endpoints (mark secret env vars as sensitive).

### Provider check timeouts

If a working CLI times out during W2 Code's readiness check, increase its probe deadline (in milliseconds) in the server's environment (or systemd override / `service.env`) and restart:

```bash
T3CODE_CODEX_PROBE_TIMEOUT_MS=60000 T3CODE_CLAUDE_PROBE_TIMEOUT_MS=60000 w2code serve
```

| Provider     | Environment variable                   |
| ------------ | -------------------------------------- |
| Codex        | `T3CODE_CODEX_PROBE_TIMEOUT_MS`        |
| Claude       | `T3CODE_CLAUDE_PROBE_TIMEOUT_MS`       |
| Grok Build   | `T3CODE_CURSOR_PROBE_TIMEOUT_MS`       |
| Antigravity  | `T3CODE_ANTIGRAVITY_PROBE_TIMEOUT_MS`  |
| Kiro         | `T3CODE_KIRO_PROBE_TIMEOUT_MS`         |
| fx           | `T3CODE_FX_PROBE_TIMEOUT_MS`           |
| Pi           | `T3CODE_PI_PROBE_TIMEOUT_MS`           |
| Muse Code    | `T3CODE_MUSE_PROBE_TIMEOUT_MS`         |
| OpenCode     | `T3CODE_OPENCODE_PROBE_TIMEOUT_MS`     |
| ACP Registry | `T3CODE_ACP_REGISTRY_PROBE_TIMEOUT_MS` |

## Next steps

- [User guide index](./README.md): overview of how W2 Code works.
- [Working with threads](./thread-sidebar.md): start tasks and organize parallel work.
- [Permission modes](./permission-modes.md): control when agents ask before acting.
- [Remote access](./remote-access.md): connect from another device.
- [Updating W2 Code](./updating.md): keep apps, servers, and providers up to date.
