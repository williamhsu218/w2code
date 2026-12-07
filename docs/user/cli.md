# CLI reference (`w2code`)

The `w2code` command runs and manages W2 Code servers, background services, remote access, threads, workflows, and diagnostics. Run `w2code --help` or `w2code <command> --help` for available flags.

See [Install W2 Code](./install.md#command-line) for installation.

## Running and connecting

| Command                          | Description                                                                                                  |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `w2code [path]` / `w2code start` | Start a foreground server and open the web app (optionally in a project directory).                          |
| `w2code serve`                   | Start the server without opening a browser (`--lan`, `--tailscale-serve`, `--host`, `--port`, `--base-dir`). |
| `w2code app [path]`              | Open a directory as a project/thread in the running desktop app.                                             |
| `w2code up`                      | Set up the background service and optional LAN access (`--lan`, `--no-lan`, `--yes`).                        |
| `w2code status`                  | Show how other devices can reach this host (`--json`).                                                       |
| `w2code pair`                    | Generate a one-time pairing URL / QR code (`--tailscale`, `--scope <scope>`).                                |

## Background service and updates

| Command                               | Description                                                                                                                                         |
| ------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `w2code service`                      | Manage the background service (`install`, `status`, `restart`, `uninstall`, `protect [--undo]`). See [Background service](./background-service.md). |
| `w2code update [version]`             | Update the CLI and the service (`--channel nightly`, `--allow-downgrade`, `--yes`).                                                                 |
| `w2code install` / `w2code uninstall` | Install or remove the CLI launcher and background service (keeps `~/.w2code/userdata`).                                                             |

## Threads, projects, and workflows

| Command           | Description                                                                                                                                                                                                       |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `w2code thread`   | Script threads on the host (`start`, `send`, `show`, `list`; supports `--wait`, `--json`, `--worktree`, `--provider`, `--model`, `--option`). See [Host scripts](./outside-agents.md#host-scripts-w2code-thread). |
| `w2code project`  | Manage projects on the host (e.g. `w2code project add <path> --track <folder>`).                                                                                                                                  |
| `w2code workflow` | Start and steer durable workflows (`start`, `list`, `show`, `resume`, `cancel`, `questions`, `signal`, `withdraw`, `hooks`, `store`). See [Workflows](./workflows.md).                                            |

## Environments, auth, themes, and policy

| Command              | Description                                                                                                                                                                               |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `w2code environment` | Name this environment on every device (`w2code environment name "Big Box"`, `--reset`), or link peer environments (`link <addr> --pairing-code <code> --access <mode>`, `--from <file>`). |
| `w2code auth`        | Manage pairing codes and environment sessions (`pairing create`, `session list/revoke/issue`).                                                                                            |
| `w2code theme`       | Manage server-published themes (`set <id>`, `clear`, `show`). See [Appearance](./appearance.md#environment-themes).                                                                       |
| `w2code policy`      | Validate, inspect, and generate MDM/GPO templates for [managed policies](./managed-policy.md) (`check`, `show`, `settings`, `templates`).                                                 |

## Diagnostics and maintenance

| Command                | Description                                                                                                |
| ---------------------- | ---------------------------------------------------------------------------------------------------------- |
| `w2code doctor`        | Inspect database size and reclaim disk space (`--dry-run`, `--fix`).                                       |
| `w2code browser setup` | One-time Linux host setup (AppArmor sandbox profile, libraries, fonts) for the headless preview browser.   |
| `w2code trace summary` | Summarize local server trace latency and errors (`--since 30m`, `--limit 50`).                             |
| `w2code feedback`      | Send or inspect agent feedback reports (`list [--json]`, `--kind`, `--subject`, `--expected`, `--actual`). |
