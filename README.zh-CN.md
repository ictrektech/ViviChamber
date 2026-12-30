# <picture><source media="(prefers-color-scheme: dark)" srcset="docs/references/badges/openchamber-logo-dark.svg"><img src="docs/references/badges/openchamber-logo-light.svg" width="32" height="32" align="absmiddle" /></picture> OpenChamber

[ViviChamber 桌面版与 OpenChamber VOS 版](https://github.com/ictrektech/ViviChamber/releases/latest) 在这里统一发布。旧仓库的桌面用户请手动下载安装一次，之后可在「设置 → 关于」检查更新。[上游同步说明](UPSTREAM.md)

在桌面聊天输入框打开模型选择器，可选原有提供商、手动添加的提供商或 V-Scheduler 模型。同名模型按提供商标题中的主机、账号和地址区分。断开 VOS 主机后仍保留手动配置。此操作沿用现有 API。

[English](README.md) | 简体中文

[![GitHub stars](https://img.shields.io/github/stars/openchamber/openchamber?style=flat&labelColor=100F0F&color=66800B)](https://github.com/openchamber/openchamber/stargazers)
[![GitHub release](https://img.shields.io/github/v/release/ictrektech/ViviChamber?style=flat&labelColor=100F0F&color=205EA6)](https://github.com/ictrektech/ViviChamber/releases/latest)
[![Discord](https://img.shields.io/badge/Discord-join.svg?style=flat&labelColor=100F0F&color=8B7EC8&logo=discord&logoColor=FFFCF0)](https://discord.gg/ZYRSdnwwKA)
[![Support the project](https://img.shields.io/badge/Support-Project-black?style=flat&labelColor=100F0F&color=EC8B49&logo=patreon&logoColor=FFFCF0)](https://www.patreon.com/openchamber)

> [!IMPORTANT]
> 🎄 我们的团队将于 12 月 25 日至 1 月 2 日放假，回来后会继续处理 issue 和 PR。感谢你的耐心等待，祝节日快乐！

<a href="https://www.blacksmith.sh/"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/references/badges/blacksmith-dark.svg"><img src="docs/references/badges/blacksmith-light.svg" height="28" alt="CI powered by Blacksmith" /></picture></a>

## 编程智能体之家

**与一个智能体协作，或同时协调数十个。自由选择模型，在自己的机器上运行智能体，随时换台设备继续工作。**

打开项目，让智能体排查一个 bug。你可以逐行审查修复方案，与另一个模型的方案做比较，也可以在手机上继续同一段对话。

OpenChamber 是开源软件。桌面版和网页版均内置 OpenCode。如果你已在使用 Claude Code，可以通过 [Claude Agent](https://docs.openchamber.dev/zh-cn/integrations/#claude-code) 连接本机的 CLI。你也可以使用 [VS Code 扩展](packages/vscode/README.md)。

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/references/desktop_dark.png"><img src="docs/references/desktop_light.png" alt="OpenChamber 桌面应用"></picture>

<details>
<summary>更多截图</summary>

![VS Code 扩展](packages/vscode/extension.jpg)

<p>
<picture><source media="(prefers-color-scheme: dark)" srcset="docs/references/mobile/new_session_dark.png"><img src="docs/references/mobile/new_session_light.png" width="30%" alt="OpenChamber 移动端新建会话"></picture>
<picture><source media="(prefers-color-scheme: dark)" srcset="docs/references/mobile/chat_dark.png"><img src="docs/references/mobile/chat_light.png" width="30%" alt="OpenChamber 移动端聊天"></picture>
<picture><source media="(prefers-color-scheme: dark)" srcset="docs/references/mobile/context_usage_dark.png"><img src="docs/references/mobile/context_usage_light.png" width="30%" alt="OpenChamber 移动端上下文与用量"></picture>
</p>

</details>

## 你可以用 OpenChamber 做什么

### 把项目中的一个方向交给负责人

[负责人](https://docs.openchamber.dev/zh-cn/leads/) 会协调其他智能体，检查工作成果，并决定下一步做什么。例如：“让上传在重启后能断点续传。让一个智能体复现问题，另一个负责修复。把测试通过的结果给我看。改 API 前先问我。”

### 自动持续推进的目标

为会话设定终点，用 **Session Goals**。OpenChamber 会在每一轮结束后检查结果，并让智能体持续工作，直到目标完成、受阻，或达到你设定的上限。关闭应用后，它仍会继续运行。

### 比较并组合多次运行

使用 **Multi-run**，把同一任务同时交给最多五个模型，每个模型在独立会话中运行，也可以各自使用独立的 worktree。查看每个模型实际完成的内容，选出最佳结果，或用 **Fusion** 把各家最强部分组合成一个新会话。

### 逐项查看改动的导览

**Changes Walkthrough** 会把大型 diff 变成一次由 AI 引导的逐项导览。它把相关改动分成步骤，按改动本身的逻辑顺序排列，并说明各部分如何组合在一起。

### 查看正在运行的应用

用 **Preview** 在对话旁打开你的应用。指向某个元素，即可把它的截图、样式、位置和浏览器错误发给智能体。你不用再费劲描述“就是这里这个东西”。桌面应用的内置浏览器对任何网页都能做同样的事。

### 从 issue 到 pull request 的 GitHub 上下文

从 GitHub issue 或 pull request 启动会话，并附带相关上下文。把失败的检查或审查意见发回给智能体，然后在 OpenChamber 中更新或合并 pull request。

### 在另一台设备上继续

在桌面、Web/PWA、VS Code、iOS 或 Android 上打开同一批项目和会话。查看进度、回答问题、审查改动，并重新接入正在运行的终端。

### 私有远程访问

用一次性二维码配对设备，通过 **Private Relay** 建立连接，无需开放端口，也不必暴露公共服务器。连接全程端到端加密，可随时撤销。还支持直连、局域网/VPN 访问、Cloudflare/Ngrok 隧道和 SSH。

### 跨项目跟踪工作

查看哪些会话正在工作、等待处理、已完成或已失败，并查看审批、定时任务、服务商限额、token 用量和费用。把会话整理到文件夹中，笔记、待办和可复用的项目操作也可以放在手边。

### 安排周期性工作

按一次性、每日、每周或 cron 计划运行一条提示词。定时任务可以使用 Session Goals，因此会持续朝着目标推进，而不会在一次回复后停下。

## 在你工作的地方使用它

| 平台 | 用途 |
| --- | --- |
| **桌面** | macOS、Windows 和 Linux 上的完整工作区，支持多窗口、Mini Chat、远程机器、SSH 和原生通知 |
| **Web / PWA** | 在浏览器中打开工作区，把它安装为应用，并通过后台通知保持最新状态 |
| **VS Code** | 让会话留在代码旁边，把选中的内容发给智能体，在编辑器中打开结果，并比较并行运行 |
| **iOS / Android** | 离开书桌也能审查和调整工作，接收完成提醒，并用触控操作终端 |
| **CLI / Server** | 在工作站或服务器上运行 OpenChamber，安排任务、管理远程访问，并让它在登录后持续可用 |

## 快速开始

### macOS、Windows 和 Linux 桌面版

从 [GitHub Releases](https://github.com/ictrektech/ViviChamber/releases/latest) 下载最新版本。桌面版内置了与之匹配的 OpenCode CLI，无需另行安装 OpenCode。

也可以从包管理器安装：

```bash
brew install --cask openchamber          # macOS
winget install OpenChamber.OpenChamber   # Windows
```

`main` 的夜间构建见 [Canary 版本](https://github.com/openchamber/openchamber/releases/tag/canary)。今晚就能用上明天的版本。

Linux 版本提供 x86_64 和 ARM64 两种架构，格式包括 `.deb`（Debian、Ubuntu）、`.rpm`（Fedora、openSUSE）和 AppImage。安装包会把 OpenChamber 放入应用菜单；应用内更新安装新包时需要输入密码：

```bash
sudo apt install ./OpenChamber-*-linux-amd64.deb    # Debian, Ubuntu
sudo dnf install ./OpenChamber-*-linux-x86_64.rpm   # Fedora
```

AppImage 无需安装。把它设为可执行，并放在可写的位置，这样应用内更新才能工作；第一次启动时，它会把自己加入应用菜单：

```bash
chmod +x OpenChamber-*.AppImage
./OpenChamber-*.AppImage
```

直接运行 OpenChamber 的 `.AppImage` 需要 FUSE（`libfuse.so.2`）。没有 FUSE 时，请安装 `.deb` 或 `.rpm`，或者[解包 AppImage 并运行 `AppRun`](packages/docs/content/docs/zh-cn/install.mdx#桌面)。

### VS Code

从 [Visual Studio Marketplace](https://marketplace.visualstudio.com/items?itemName=fedaykindev.openchamber) 安装 OpenChamber，或在扩展中搜索“OpenChamber”。

### iOS 和 Android

在 [TestFlight](https://testflight.apple.com/join/5ek6GU1E) 加入 iOS 测试版。Android 可从 [Canary 版本](https://github.com/openchamber/openchamber/releases/tag/canary) 下载 `.apk`。

### Web 和 PWA 用的 CLI

需要 Node.js 24.14 或更高版本。CLI/Web 内置了与之匹配的 OpenCode 服务，无需另行安装 OpenCode。VS Code 使用你已安装的 [OpenCode CLI](https://opencode.ai)。

```bash
curl -fsSL https://raw.githubusercontent.com/openchamber/openchamber/main/scripts/install.sh | bash
openchamber --ui-password be-creative-here
```

常用命令：

```bash
openchamber status
openchamber connect-url --qr
openchamber tunnel start --provider cloudflare --mode quick --qr
openchamber startup enable
openchamber logs
openchamber stop
openchamber update
```

OpenChamber 默认只绑定到 localhost。只在可信网络上使用 `--lan`，并用 `--ui-password` 保护浏览器访问。

### Docker

每个版本都会发布适用于 Linux x86_64 和 ARM64 的 `ghcr.io/openchamber/openchamber`，并内置 OpenCode。容器监听的范围超出了自身，因此需要设置 UI 密码：

```bash
docker run -d --name openchamber -p 127.0.0.1:3000:3000 \
  -e OPENCHAMBER_UI_PASSWORD=be-creative-here \
  -v openchamber-config:/home/openchamber/.config \
  -v openchamber-data:/home/openchamber/.local \
  -v openchamber-ssh:/home/openchamber/.ssh \
  -v openchamber-workspaces:/home/openchamber/workspaces \
  ghcr.io/openchamber/openchamber:latest
```

打开 `http://localhost:3000`。更换容器时，数据卷会保留设置、会话、SSH 密钥和项目。要固定某个版本，把版本号用作标签，例如 `:2.8.0`。

## 指南

深入了解 OpenChamber 指南：

- [快速开始](packages/docs/content/docs/quickstart.mdx)
- [安装](packages/docs/content/docs/install.mdx)
- [连接设备](packages/docs/content/docs/connect-devices.mdx)
- [Private Relay](packages/docs/content/docs/private-relay.mdx)
- [Multi-run](packages/docs/content/docs/multi-run.mdx)
- [Session Goals](packages/docs/content/docs/session-goals.mdx)
- [Changes Walkthrough](packages/docs/content/docs/walkthrough.mdx)
- [预览与开发服务器](packages/docs/content/docs/preview.mdx)
- [GitHub 工作流](packages/docs/content/docs/github.mdx)
- [移动端](packages/docs/content/docs/mobile.mdx)
- [安全](packages/docs/content/docs/security.mdx)
- [故障排查](packages/docs/content/docs/troubleshooting.mdx)

自托管细节见[反向代理指南](docs/REVERSE_PROXY.md)。自定义主题的编写方法见[自定义主题指南](docs/CUSTOM_THEMES.md)。

## 为什么选择 OpenCode？

OpenChamber 使用 [OpenCode](https://opencode.ai) 运行编程智能体。我们选择它，是因为它开源、API 稳定且易于扩展。

其余工作流由 OpenChamber 处理。你可以决定要尝试什么、让智能体保持方向、审查结果、从另一台设备连接，并发布改动。

OpenChamber 是由一个小团队开发的独立项目，与 OpenCode 团队没有隶属关系。

## 参与贡献

修复 bug 的 PR 欢迎提交，请附上对应的 bug 报告链接。功能和行为变更先从[功能请求](https://github.com/openchamber/openchamber/issues/new?template=feature_request.yml)开始，只有标记为 `accepted` 后才开始开发。打开 PR 前先读 [CONTRIBUTING.md](./CONTRIBUTING.md)，了解开发环境配置、审查约定，以及没有关联 issue 的 PR 会如何处理。文档编写指南见 [`packages/docs`](packages/docs/README.md)。

Bug 请提交到 [issues](https://github.com/openchamber/openchamber/issues/new/choose)。问题请发到 [Q&A 讨论区](https://github.com/openchamber/openchamber/discussions/categories/q-a)。

## 致谢

特别感谢：

- [OpenCode](https://opencode.ai) 提供了 OpenChamber 所依托的 API 和开源架构
- [Pierre](https://pierrejs-docs.vercel.app/) 提供了 diff 查看器和语法高亮
- [T3 Code](https://github.com/pingdotgg/t3code) 团队为 [libghostty-vt](https://github.com/ghostty-org/ghostty) 编写了浏览器适配器，我们的终端构建在其上
- [Yulia Ivashko](https://github.com/yulia-ivashko) 编写了每次成功推送时播放的烟花庆祝动画
- 所有贡献了代码、报告了 bug 或分享过想法的人

## 许可证

MIT

## MiniSkydive / Freefall

桌面版进入「设置 → MiniSkydive / Freefall」，原配置默认使用 MiniSkydive。选择引擎和直连或已登录 VOS 主机上的 V-Scheduler 视觉模型，也可以手动输入接口地址、模型与密钥。两者都要求支持图片输入的 `POST <base_url>/chat/completions`，Freefall 还需要流式输出。语音可选本地识别或 V-Scheduler 转录模型。启动前请确认接收屏幕画面的模型。提交任务将实际操作设备。切换引擎前先停止会话。

macOS 需要屏幕录制和辅助功能，Freefall 实控还需输入监控。语音需要麦克风，授权后重启。Windows 需允许桌面应用使用麦克风，目标程序应以同等权限运行。点击停止或关闭控制台可结束运行。模型缺失时请检查图片输入和 Chat Completions 支持情况，重新连接后刷新列表。

Freefall 使用独立的规划、安全检查和系统输入模块，只操作本机桌面，需额外确认的操作会被拒绝。远程 WebSocket、Android、备用视觉接口和长期记忆仅供 MiniSkydive 使用。主要控件跟随应用语言，高级说明采用中英文。模型接口保持不变，不开放公共桌面控制 API。

「运行服务连接」留空时使用内置服务。连接受信任的外部 MiniSkydive 服务时，填写 `wss://example.org/v1/session` 并点击「重新连接」。明文 WebSocket 仅限本机回环地址。外部服务接收指令和语音，使用自己的模型和受控设备。停止会话并清空地址即可切回内置服务。

## 桌面邮箱

邮箱使用 CitrusMail。首次使用请重新登录，旧客户端的本地账户和草稿不会自动迁移。在邮箱账户设置中填写服务商提供的 CalDAV 和 CardDAV 地址，即可在聊天中管理日程和联系人。没有对应服务时，不能同步服务商的日历或通讯录。

打开已启用的计划任务，选择「导入邮箱日历」，核对邮箱、日历和时间后确认。仅写入任务名称和下次执行时间，时长 30 分钟。同一任务再次导入同一日历会更新该日程。改动及停用任务后不会自动同步或删除日程。

点击左侧「邮箱」打开 Vivi Mail，添加账户后即可收信、搜索、撰写和管理文件夹。界面跟随主应用语言（中文或英文）。使用 ictrek.com 完整邮箱地址时自动选择阿里企业邮，IMAP 用 imap.qiye.aliyun.com 的 993 端口，SMTP 用 smtp.qiye.aliyun.com 的 465 端口，均启用 TLS。登录失败时检查客户端访问权限与授权码。只在邮箱窗口输入密码或授权码。

准备发信时若提示配置，请点击「添加邮箱账户」或「检查账户」，在邮箱中补齐地址、登录名和授权码，再回到聊天继续。每次发送都需要手动选择发件邮箱，即使只配置了一个账户。

在聊天里说「找今天的报价邮件并起草回复，先别发送」。邮箱显示逐段更新的草稿，发送前请核对发件人、收件人、抄送和正文。桌面 openmail 技能使用本机带令牌的 POST /openmail 接口。提交 JSON，例如 `{"action":"help"}` 列出操作，`{"action":"accounts:list"}` 列出账户。args 是按顺序传递的参数数组。draft:update 返回临时 draftId，draft:send 和 draft:discard 需要最新编号。预览不会自动保存到服务器。发送结果不明时请先检查已发送邮件。

### 桌面控制与报销邮件

在当前报销对话说「撤回第 2 张发票」或「撤回第 1、3 张」。按当前发票顺序计数，行程单等附件不计入。核对新序号、合计和页数后重新确认出单。撤回会移出对应明细和下次打包的票据，保留原件和历史导出。已生成的邮件草稿请重新创建，已发邮件无法撤回。 本地技能命令为 `reimbursement.py remove --app ID --row 1 --row 3`。行号从 1 开始，重复值合并，越界整批拒绝。成功返回 ok、app、removed 和 form。请勿重放命令。HTTP 接口不变。

在「设置 → VOS 主机」中搜索主机，展开查看应用或模型，通过更多菜单编辑连接。添加主机时填写 HTTPS 地址和 VOS 登录信息，SSH 和自定义证书可选。在 MiniSkydive / Freefall 中选择引擎和模型，检查权限后启动。手动配置可在高级设置中调整。桌面布局调整不改变控制接口。

在聊天中要求起草报销邮件。核对报销单并确认连同原件出单后，助手会根据最近一次核验的 ZIP（不超过 16 MiB）起草主题和正文并附上压缩包。在邮箱展开表格或单据核对信息，不支持预览的格式可下载原件。修改明细后须重新出单。先在邮箱配置账户，核对收件人，单独选择发件账户并确认发送。可用 contacts:search 搜索联系人，settings:get 读取偏好。当前无邮件服务商在线通讯录和日历接口。

将 reimbursement.py mail --app ID --to finance@example.com --lang zh --payload 的输出通过管道交给 openmail 技能的认证命令。省略 --payload 可查看摘要。draft:update 接收 archive {name, base64} 并返回 draftId，修改正文时携带该编号即可保留附件。草稿失效或压缩包不可读时分别返回 invalid_draft 或 invalid_archive。发送草稿需调用 draft:send 并由用户确认。

## ViviBot

从侧边栏选择 **ViviBot**，在右侧直接对话。选择当前桌面应用可使用本机 Agent，选择 OpenBot 可连接其服务。选择 Token Mesh 后进入设置，通过 Console 登录创建密钥或导入已有 API Key，加载并选择对话模型后保存。调用可能计费。也可配对 VOS 上的 ViviBot，复用 NAS 已配置的服务。引用当前对话会把已显示的消息插入草稿，请核对后再发送。此功能未增加宿主应用的公共 API。

从侧栏进入 ViviBot，先选「运行位置」，再选「模型」。选择侧栏已保存的 NAS 账号后可加载 V-Scheduler 对话模型与该账号配置的 ViviBot 服务。「管理主机」使用 VOS 用户名和密码。右上角「连接器」管理当前桌面 OpenBot 组织的个人授权，完成授权后返回验证。本机可选「跟随主应用」或指定主应用提供的模型。

在桌面版 ViviBot → 应用 → 连接器 → 免登录工具，选择 Microsoft Learn、DeepWiki、Context7、Cloudflare Docs 或 grep.app。核对 HTTPS 地址并验证，预览工具后确认要发送的查询。无需 OpenBot 账户或令牌。仅这五个固定地址在不带令牌时允许使用代理合成的地址。自定义服务器仍需公网地址。断开本机连接后无法再通过该连接调用。公共 API 不变。
