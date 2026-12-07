# W2 Code

以下文档适用于已安装的 W2 Code。此仓库的默认分支正在同步源码。

<img src="./assets/prod/w2-web-icon-192x192.png" width="80" height="80" alt="W2 Code 图标" />

W2 Code 把编码助手、项目文件和终端放在一个工作台里。助手在你自己的电脑或服务器上运行，你可以从桌面、浏览器或移动端接入。

- **接入现有助手。** 使用已登录的 Codex、Claude Code、OpenCode、Antigravity 等 Harness，或添加自己的 ACP 命令、参数和环境变量。
- **直连 OpenAI API。** 使用项目的 API Key 获取模型并流式回复。支持推理档位的模型可以选择 Thinking effort。项目文件和终端操作使用 W2 Code 的审批设置。 [配置指南](./docs/user/providers-openai-api.md)
- **管理项目和 Git。** 在同一处查看会话、文件差异、工作树、PR 和 Issue，编码会话里可使用 `gh` 等命令行工具。
- **跨设备配对。** 在主机上创建配对链接，通过局域网、Tailscale 或桌面 SSH 连接。 [远程连接指南](./docs/user/remote-access.md)

## 从源码运行

源码同步完成后，安装 [Vite+](https://viteplus.dev/guide/)，它会使用 [项目指定版本的 Node.js](./package.json)。然后运行以下命令。

```bash
git clone https://github.com/williamhsu218/w2code.git
cd w2code
vp i
vp run dev --no-seed --home-dir "$HOME/.w2code-dev"
```

打开终端给出的配对链接，在 **Settings → Providers** 添加助手或选择 **OpenAI API**。桌面开发使用 `vp run dev:desktop --no-seed --home-dir "$HOME/.w2code-desktop-dev"`。 [构建与安装](./docs/user/install.md)

## 数据与连接

W2 Code 将环境数据保存在运行主机上，默认目录为 `~/.w2code`。不同环境可以用 `--base-dir` 启动。API Key 配置在运行该提供商的主机上，远程设备以配对授权访问环境。

[使用文档](./docs/README.md) · [贡献指南](./CONTRIBUTING.md) · [MIT 许可证](./LICENSE) · [源码来源与署名](./TRADEMARK.md)
