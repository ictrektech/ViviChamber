# <picture><source media="(prefers-color-scheme: dark)" srcset="docs/references/badges/openchamber-logo-dark.svg"><img src="docs/references/badges/openchamber-logo-light.svg" width="32" height="32" align="absmiddle" /></picture> OpenChamber

[ViviChamber desktop and OpenChamber for VOS](https://github.com/ictrektech/ViviChamber/releases/latest) ship together. New desktop installers target Apple silicon Macs and Windows x64. If you installed from the old repository, install once manually, then check for updates in Settings → About. [Upstream sync](UPSTREAM.md)

In the desktop chat composer, open the model picker to choose a built-in provider, a manually configured provider, or a V-Scheduler model. For identical model names, check the host, account and address in the provider heading. Disconnecting a VOS host preserves manual providers. This selection uses the existing APIs.

English | [简体中文](README.zh-CN.md)

[![GitHub stars](https://img.shields.io/github/stars/openchamber/openchamber?style=flat&labelColor=100F0F&color=66800B)](https://github.com/openchamber/openchamber/stargazers)
[![GitHub release](https://img.shields.io/github/v/release/ictrektech/ViviChamber?style=flat&labelColor=100F0F&color=205EA6)](https://github.com/ictrektech/ViviChamber/releases/latest)
[![Discord](https://img.shields.io/badge/Discord-join.svg?style=flat&labelColor=100F0F&color=8B7EC8&logo=discord&logoColor=FFFCF0)](https://discord.gg/ZYRSdnwwKA)
[![Support the project](https://img.shields.io/badge/Support-Project-black?style=flat&labelColor=100F0F&color=EC8B49&logo=patreon&logoColor=FFFCF0)](https://www.patreon.com/openchamber)

> [!IMPORTANT]
> 🎄 Our team is on holiday break from 25 Dec to 2 Jan. We'll review issues and PRs when we're back. Thanks for your patience, and happy holidays!

<a href="https://www.blacksmith.sh/"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/references/badges/blacksmith-dark.svg"><img src="docs/references/badges/blacksmith-light.svg" height="28" alt="CI powered by Blacksmith" /></picture></a>

## The home for coding agents

**Work with one agent or coordinate dozens. Choose your models, run on your own machines and pick up where you left off from any device.**

Open a project and ask an agent to trace a bug. Review its proposed fix line by line, compare it with another model's approach or pick up the same conversation on your phone.

OpenChamber is open source. The desktop and web apps include OpenCode. If you already use Claude Code, connect your local CLI through [Claude Agent](https://docs.openchamber.dev/integrations/#claude-code). There's also a [VS Code extension](packages/vscode/README.md).

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/references/desktop_dark.png"><img src="docs/references/desktop_light.png" alt="OpenChamber desktop app"></picture>

<details>
<summary>More screenshots</summary>

![VS Code Extension](packages/vscode/extension.jpg)

<p>
<picture><source media="(prefers-color-scheme: dark)" srcset="docs/references/mobile/new_session_dark.png"><img src="docs/references/mobile/new_session_light.png" width="30%" alt="OpenChamber mobile new session"></picture>
<picture><source media="(prefers-color-scheme: dark)" srcset="docs/references/mobile/chat_dark.png"><img src="docs/references/mobile/chat_light.png" width="30%" alt="OpenChamber mobile chat"></picture>
<picture><source media="(prefers-color-scheme: dark)" srcset="docs/references/mobile/context_usage_dark.png"><img src="docs/references/mobile/context_usage_light.png" width="30%" alt="OpenChamber mobile context and usage"></picture>
</p>

</details>

## What you can do with OpenChamber

### Let a lead manage part of your project

A [lead](https://docs.openchamber.dev/leads/) directs other agents, checks their work and decides what to tackle next. For example: "Make uploads resume after a restart. Have one agent reproduce the failure and another fix it. Show me the passing test. Ask before changing the API."

### Goals that continue on their own

Give a session a finish line with **Session Goals**. OpenChamber checks the result after every turn and keeps the agent working until it completes the goal, gets blocked, or reaches the limit you set. It can continue after you close the app.

### Compare and combine runs

Use **Multi-run** to give the same task to up to five models, each in its own session and optionally its own worktree. See what each one actually built, choose the best result, or use **Fusion** to combine the strongest parts into a new session.

### Guided changes walkthroughs

**Changes Walkthrough** turns a large diff into an AI-guided tour of the change. It groups related edits into steps, puts them in the order the change makes sense, and explains how the pieces fit together.

### Inspect a running app

Open your app beside the conversation with **Preview**. Point at an element to send the agent its screenshot, styles, position, and browser errors. No more trying to explain "this thing here." The desktop app can do the same with any web page in its built-in browser.

### GitHub context from issue to pull request

Start a session from a GitHub issue or pull request with its context attached. Send failed checks or review comments back to the agent, then update or merge the pull request from OpenChamber.

### Continue on another device

Open the same projects and sessions from Desktop, Web/PWA, VS Code, iOS, or Android. Check progress, answer questions, review changes, and reattach to a running terminal.

### Private remote access

Pair a device with a one-time QR code and connect through **Private Relay** without opening ports or exposing a public server. The connection is end-to-end encrypted and can be revoked at any time. Direct connections, LAN/VPN access, Cloudflare/Ngrok tunnels, and SSH are also supported.

### Track work across projects

See which sessions are working, waiting, finished, or failed, along with approvals, scheduled tasks, provider limits, token use, and costs. Organize sessions into folders and keep notes, todos, and reusable project actions nearby.

### Schedule recurring work

Run a prompt once, daily, weekly, or on a cron schedule. Scheduled tasks can use Session Goals, so they continue toward an outcome instead of stopping after one response.

## Use it where you work

| Surface | Role |
| --- | --- |
| **Desktop** | The complete workspace for macOS, Windows, and Linux, with multiple windows, Mini Chat, remote machines, SSH, and native notifications |
| **Web / PWA** | Open your workspace in a browser, install it as an app, and stay up to date through background notifications |
| **VS Code** | Keep sessions beside your code, send selections to the agent, open results in the editor, and compare parallel runs |
| **iOS / Android** | Review and steer work away from your desk, receive completion alerts, and use the terminal with touch controls |
| **CLI / Server** | Run OpenChamber on a workstation or server, schedule work, manage remote access, and keep it available after login |

## Quick start

### Desktop for macOS, Windows, and Linux

Download the latest release from [GitHub Releases](https://github.com/ictrektech/ViviChamber/releases/latest). Desktop bundles the matching OpenCode CLI, so no separate OpenCode installation is required.

Or install it from a package manager:

```bash
brew install --cask openchamber          # macOS
winget install OpenChamber.OpenChamber   # Windows
```

The nightly build of `main` is in the [Canary release](https://github.com/openchamber/openchamber/releases/tag/canary). Tomorrow's release, available tonight.

Linux releases come for x86_64 and ARM64 as a `.deb` (Debian, Ubuntu), an `.rpm` (Fedora, openSUSE) and an AppImage. The packages install OpenChamber into the app menu, and in-app updates ask for your password to install the new package:

```bash
sudo apt install ./OpenChamber-*-linux-amd64.deb    # Debian, Ubuntu
sudo dnf install ./OpenChamber-*-linux-x86_64.rpm   # Fedora
```

The AppImage needs no install. Make it executable and keep it in a writable location for in-app updates; on its first start it adds itself to the app menu:

```bash
chmod +x OpenChamber-*.AppImage
./OpenChamber-*.AppImage
```

Running the OpenChamber `.AppImage` directly requires FUSE (`libfuse.so.2`). Without FUSE, use the `.deb` or `.rpm`, or [extract the AppImage and run `AppRun`](packages/docs/content/docs/install.mdx#desktop).

### VS Code

Install [OpenChamber from the Visual Studio Marketplace](https://marketplace.visualstudio.com/items?itemName=fedaykindev.openchamber), or search for "OpenChamber" in Extensions.

### iOS and Android

Join the iOS beta on [TestFlight](https://testflight.apple.com/join/5ek6GU1E). For Android, download the `.apk` from the [Canary release](https://github.com/openchamber/openchamber/releases/tag/canary).

### CLI for Web and PWA

Requires Node.js 24.14+. CLI/Web bundles the matching OpenCode server (no separate OpenCode installation required). VS Code uses your installed [OpenCode CLI](https://opencode.ai).

```bash
curl -fsSL https://raw.githubusercontent.com/openchamber/openchamber/main/scripts/install.sh | bash
openchamber --ui-password be-creative-here
```

Common operations:

```bash
openchamber status
openchamber connect-url --qr
openchamber tunnel start --provider cloudflare --mode quick --qr
openchamber startup enable
openchamber logs
openchamber stop
openchamber update
```

OpenChamber binds to localhost by default. Use `--lan` only on a trusted network and protect browser access with `--ui-password`.

### Docker

Each release publishes `ghcr.io/openchamber/openchamber` for Linux x86_64 and ARM64, with OpenCode included. The container listens beyond itself, so it needs a UI password:

```bash
docker run -d --name openchamber -p 127.0.0.1:3000:3000 \
  -e OPENCHAMBER_UI_PASSWORD=be-creative-here \
  -v openchamber-config:/home/openchamber/.config \
  -v openchamber-data:/home/openchamber/.local \
  -v openchamber-ssh:/home/openchamber/.ssh \
  -v openchamber-workspaces:/home/openchamber/workspaces \
  ghcr.io/openchamber/openchamber:latest
```

Open `http://localhost:3000`. The volumes keep settings, sessions, the SSH key and your projects when you replace the container. To pin a release, use its version as the tag, for example `:2.8.0`.

## Guides

Go deeper with the OpenChamber guides:

- [Quick start](packages/docs/content/docs/quickstart.mdx)
- [Installation](packages/docs/content/docs/install.mdx)
- [Build instructions](CONTRIBUTING.md#getting-started)
- [Connect devices](packages/docs/content/docs/connect-devices.mdx)
- [Private Relay](packages/docs/content/docs/private-relay.mdx)
- [Multi-run](packages/docs/content/docs/multi-run.mdx)
- [Session Goals](packages/docs/content/docs/session-goals.mdx)
- [Changes Walkthrough](packages/docs/content/docs/walkthrough.mdx)
- [Preview and dev servers](packages/docs/content/docs/preview.mdx)
- [GitHub workflows](packages/docs/content/docs/github.mdx)
- [Mobile](packages/docs/content/docs/mobile.mdx)
- [Security](packages/docs/content/docs/security.mdx)
- [Troubleshooting](packages/docs/content/docs/troubleshooting.mdx)

For self-hosting details, see the [reverse proxy guide](docs/REVERSE_PROXY.md). For custom theme authoring, see the [custom themes guide](docs/CUSTOM_THEMES.md).

## Why OpenCode?

OpenChamber uses [OpenCode](https://opencode.ai) to run coding agents. We chose it because it is open source, has a solid API, and is easy to extend.

OpenChamber handles the rest of the workflow. You can decide what to try, keep the agent on track, review the result, connect from another device, and ship the change.

OpenChamber is an independent project built by a small team. It is not affiliated with the OpenCode team.

## Contributing

Bug fixes are welcome as PRs that link their bug report. For a feature or behavior change, the surest way is a [feature request](https://github.com/openchamber/openchamber/issues/new?template=feature_request.yml) first; once it is marked `accepted`, a PR is welcome. Read [CONTRIBUTING.md](./CONTRIBUTING.md) before opening a PR; it has the setup and the review contract. Documentation authoring guidance lives in [`packages/docs`](packages/docs/README.md).

Bugs go to [issues](https://github.com/openchamber/openchamber/issues/new/choose). Questions go to [Q&A discussions](https://github.com/openchamber/openchamber/discussions/categories/q-a).

## Acknowledgments

Special thanks to:

- [OpenCode](https://opencode.ai) for the API and open-source architecture OpenChamber builds on
- [Pierre](https://pierrejs-docs.vercel.app/) for the diff viewer and syntax highlighting
- The [T3 Code](https://github.com/pingdotgg/t3code) team for their browser adapter for [libghostty-vt](https://github.com/ghostty-org/ghostty), which our terminal is built on
- [Yulia Ivashko](https://github.com/yulia-ivashko), who built the firework celebration that plays on every successful push
- Everyone who contributed code, reported bugs, or shared ideas

## License

MIT

## VOS

Open **openchamber** from the VOS App Drawer. In workspace Settings, **OpenChamber → IM bot** manages messaging bots, and **VOS** contains the user guide, API operations, and diagnostics. The workspace signs in with the current VOS account. VOS administrators can enable conversation-scoped VOS operations from the shield menu in an existing conversation. VOS voice input uses the account’s V-Scheduler ASR catalog, with automatic or fixed model selection under Settings → Voice.

See [VOS installation and release](ictrek.app/README.md) and the [English](ictrek.app/src/README.en.md) or [Chinese](ictrek.app/src/README.zh-CN.md) user/API guide.

### VOS app shortcuts

Type `@` in the chat composer. Select **HybRAG knowledge base** to search with document citations, select a specific service such as **V-Office**, or select **VOS apps** to ask about other supported platform operations. Enter your request and send it. These shortcuts use your current VOS account and the existing [VOS user and API guide](ictrek.app/src/README.en.md#call-vos-apps-from-chat).

### Expense reimbursement on VOS

In the current expense chat, say “Withdraw invoice 2” or “Withdraw invoices 1 and 3”. Count invoices in their current order, skipping supporting documents. Check the revised list, total and page count before confirming export again. Withdrawal excludes the rows and receipts from the next package. Originals and prior exports remain. Recreate any existing email draft. Sent mail cannot be recalled. The local skill command is `reimbursement.py remove --app ID --row 1 --row 3`. One-based rows are deduplicated. An invalid index rejects the batch. Success returns ok, app, removed and form. Never replay the command. HTTP endpoints are unchanged.

Select **Reimbursement** from the workspace composer’s `@` menu, or send `/报销` in a linked WeChat bot’s private chat. Upload invoices and supporting documents, review the detected fields, then confirm export to generate the company workbook and original-material ZIP. See the [VOS user and API guide](ictrek.app/src/README.en.md#expense-reimbursement) for the complete procedure.

In the VOS workspace, open the menu on a waiting steering message to edit it, delete it, or move it to the queue for delivery after the current reply. The in-app guides describe the account-scoped queue.

### ViviChamber desktop for VOS

In **Settings → OpenChamber → IM bot**, connect messaging directly to the
local agent. Type `@` in the current chat to select a skill. **File → VOS Hosts**
optionally adds host-specific apps and models without switching workspaces.
在「设置 → OpenChamber → IM 机器人」绑定本机智能体。在当前对话输入 `@`
选择技能。需要主机应用和模型时，再从「文件 → VOS 主机」添加账号。
For connection setup,
certificate fingerprints, and installer builds, see the
[ViviChamber desktop guide](packages/electron/README.md#vivichamber).

Use [ViviChamber releases](https://github.com/ictrektech/ViviChamber/releases/latest)
for the first installation. **Settings → About → Check for updates** checks
that same release channel. The automatic update switch enables background
downloads and installation on quit. The VOS package remains managed by VOS.

## MiniSkydive / Freefall

桌面版在「设置 → MiniSkydive / Freefall」分别选择引擎、视觉模型和语音识别，点击保存。可选主应用已连接的兼容视觉模型、VOS 主机的 V-Scheduler 模型（含 auto），也可手动填写各自的接口、模型和密钥。截图会发往选定模型。账号失效或主机离线时请重新登录或连接，再重新加载列表。已关联模型不会改用手动备用地址。启动时主窗口保持可见。此设置不增加公共控制 API。

On desktop, open Settings → MiniSkydive / Freefall, select each engine, choose vision and speech models, then save. Use compatible connected app models, V-Scheduler models from a VOS host (including auto), or a separate manual endpoint, model and key per engine. Screenshots go to the selected model. Sign in or reconnect and reload if unavailable. Linked models never switch to a manual fallback. The main window stays visible. This setting adds no public control API.



Open **Settings → MiniSkydive / Freefall** on the desktop. Existing profiles keep MiniSkydive.
Choose an engine and a vision model from a configured OpenAI-compatible provider or a signed-in
VOS host with a V-Scheduler vision deployment. For manual setup, enter a base URL, model and
key. Both use POST `<base_url>/chat/completions` with image input. Freefall requires streaming.
Select local speech recognition or a V-Scheduler transcription model. Confirm the model that receives screen images before starting live control.
Stop before switching engines. macOS requires Screen Recording and
both Accessibility and Input Monitoring for live control with either engine. Enable microphone access for
voice and restart after changing permissions. On Windows allow desktop microphone access and
keep target apps at the same privilege level. Use Stop or close the console to end control.

Freefall uses its own planner, safety gate and OS input backend on the current desktop.
Actions that need confirmation proceed only when supported and approved. External WebSocket sessions, Android,
fallback vision endpoints and persistent memory are MiniSkydive options. Main controls follow
the app language. Technical descriptions use Chinese or English. Existing model APIs are unchanged.
No public desktop-control endpoint is exposed. If a model is missing, check its image input
and Chat Completions support, refresh the provider connection and reload the list.

Leave **Runtime connection** blank to use the bundled service. To connect to a trusted external MiniSkydive server, enter `wss://example.org/v1/session` and select **Reconnect**. Plain WebSocket is limited to loopback. External sessions use the server’s models and controlled device. They receive your instructions and voice input. Stop the session and clear the address to switch back.

The paired GitHub release for `vos-openchamber-v2.10.2-vos.10` defers VOS App Store publication during maintenance. Use the exact published `_pull.tar` and verify its GitHub asset digest before later store submission. Packaging resolves V-Scheduler from its latest published GitHub Release.

## 桌面邮箱

从侧栏打开邮箱后，邮件显示在主窗口右侧。点击「返回聊天」或选择会话即可切回，未发送的内容会保留在当前邮箱页面。阿里企业邮按进入文件夹的顺序从新到旧分批加载，每批 16 封。桌面端在设置中打开 VOS 主机和 MiniSkydive / Freefall。以上调整不改变 API。

邮箱使用 CitrusMail。首次使用请重新登录，旧客户端的本地账户和草稿不会自动迁移。在邮箱账户设置中填写服务商提供的 CalDAV 和 CardDAV 地址，即可在聊天中管理日程和联系人。没有对应服务时，不能同步服务商的日历或通讯录。

在「邮箱 → 统一收件箱 · 日历与联系人 → 账户与来源」中选择「连接 Outlook 邮箱」收发邮件，再选择「连接微软日历与联系人」并使用同一账号授权。每次只在微软页面输入当前窗口生成的代码。企业策略可能限制设备登录或 SMTP。Google 登录仅限桌面版，需预先配置 OAuth 客户端，测试期间仅限受邀账号。使用 iCloud 或其他 DAV 服务时，分别填写服务商的 HTTPS 地址和应用专用密码。断开独立来源会移除本地连接，远端记录会保留。

统一收件箱按时间合并已连接账号。搜索只查已缓存的摘要和打开过的正文，离线结果可能过期。切换到「联系人」可导出当前来源的 vCard，导入仅写入本地通讯录。查看日历时，重叠提示只比较当前来源和时间段。AI 提取会在确认后把所选邮件交给邮箱中配置的模型，保存前请检查建议。可在对话中要求助手「列出今天的日程和未完成待办，找出与会议邮件冲突的时段」。操作前核对来源，版本过期时刷新后重新检查。

打开已启用的计划任务，选择「导入邮箱日历」，核对邮箱、日历和时间后确认。仅写入任务名称和下次执行时间，时长 30 分钟。同一任务再次导入同一日历会更新该日程。改动及停用任务后不会自动同步或删除日程。

报销时可以提供自己的 XLSX 表格，未指定时使用 ictrek 模板。不同版式先核对工作表和填入位置。打包后没有收件人时会询问一次，之后沿用本账户保存的报销邮箱。说「这次发给…」仅覆盖本次，说「以后报销改发给…」更新默认地址。发送前仍须确认发件账户和邮件内容。

Supply an XLSX expense form or use the bundled ictrek template. Review cell locations for custom layouts. After packaging, the first recipient is remembered for this account. A one-off address leaves the saved recipient unchanged. Ask to change the default explicitly. Confirm the sender and message before sending.

打开邮箱时，侧栏只选中「邮箱」。返回后恢复原页面，也可以直接选择其他页面。此导航操作不改变公开 API。

点击左侧「邮箱」打开 Vivi Mail，添加账户后即可收信、搜索、撰写和管理文件夹。界面跟随主应用语言（中文或英文）。切换语言时，自建文件夹保留原名。使用 ictrek.com 完整邮箱地址时自动选择阿里企业邮，IMAP 用 imap.qiye.aliyun.com 的 993 端口，SMTP 用 smtp.qiye.aliyun.com 的 465 端口，均启用 TLS。登录失败时检查客户端访问权限与授权码。只在邮箱窗口输入密码或授权码。

准备发信时若提示配置，请点击「添加邮箱账户」或「检查账户」，在邮箱中补齐地址、登录名和授权码，再回到聊天继续。每次发送都需要手动选择发件邮箱，即使只配置了一个账户。

在聊天里说「找今天的报价邮件并起草回复，先别发送」。邮箱显示逐段更新的草稿，发送前请核对发件人、收件人、抄送和正文。桌面 openmail 技能使用本机带令牌的 POST /openmail 接口。提交 JSON，例如 `{"action":"help"}` 列出操作，`{"action":"accounts:list"}` 列出账户。args 是按顺序传递的参数数组。draft:update 返回临时 draftId，draft:send 和 draft:discard 需要最新编号。预览不会自动保存到服务器。发送结果不明时请先检查已发送邮件。

## Desktop mail

Mail opens to the right of the sidebar. Select Back to chat or a conversation to return without unloading the mail page. Alibaba Mail loads 16 messages at a time in descending folder arrival order. On desktop, open VOS hosts and MiniSkydive / Freefall within Settings. The API is unchanged.

Mail uses CitrusMail. Custom folder names stay unchanged when you switch languages. Sign in again after switching clients. Local accounts and drafts from the old client are not migrated. Configure the provider’s CalDAV and CardDAV addresses in account settings to manage events and contacts from chat. These features require provider support.

Open Mail → Unified inbox · Calendar & contacts → Accounts & sources. Connect Outlook mailbox for mail, then connect Microsoft calendars and contacts with the same account. Enter only codes generated by this window on Microsoft's sign-in page. Organization policies may block device sign-in or SMTP. Google sign-in is desktop only, requires an OAuth client and is limited to invited testers during testing. For iCloud and other DAV services, enter the provider's HTTPS endpoints and app password. Disconnecting an independent source keeps remote records.

The unified inbox sorts connected mailboxes by date. Search covers cached summaries and previously opened bodies. Offline results can be stale. Contacts exports the current source as vCard and imports into local contacts only. Calendar highlights overlaps within the selected source and date range. Confirm before sending the selected message to the AI provider in Mail settings and review suggestions before saving. Ask the agent to compare today's meetings and unfinished tasks with invitations. Verify the source before approving. Reload stale records before editing.

On an enabled scheduled task, choose Add to mail calendar and confirm the mailbox, calendar and time. Only the title and next run are imported as a 30-minute event. Repeating the import into the same calendar updates that event. Editing or disabling a task does not automatically update or delete calendar entries.

While Mail is open, only Mail is selected in primary navigation. Go back to restore the previous page or select another destination. Public APIs are unchanged.

Open Mail in the left sidebar to add accounts, read, search, compose and organize messages in Vivi Mail. The interface follows the host language (Chinese or English). Full ictrek.com addresses select Alibaba enterprise mail over TLS using imap.qiye.aliyun.com on 993 and smtp.qiye.aliyun.com on 465. If sign-in fails, check client access and your app password. Enter credentials only in Mail.

If prompted, choose Add account or Check account, complete the email, login and app password in Mail and resume in chat. Explicitly select a sender at every send confirmation, even with one account.

Ask in chat, “Find today’s quotes and draft a reply without sending.” Watch the preview update paragraph by paragraph. Check the sender, recipients, Cc and body before approving delivery. The desktop openmail skill uses bearer-authenticated loopback POST /openmail with JSON. Use `{"action":"help"}` for operations or `{"action":"accounts:list"}` for accounts. Supply ordered arguments in args. Use the latest temporary draftId from draft:update for draft:send or draft:discard. Previews do not sync to server drafts. Check Sent before retrying an uncertain delivery.

### Desktop controls and reimbursement mail

In Settings → VOS hosts, search for a host, expand its apps or models, or use the actions menu to edit the connection. Add a host with the HTTPS address and VOS login. SSH and custom certificates are optional. In MiniSkydive / Freefall, select the engine and model, check permissions and start. Advanced settings include manual endpoints. These desktop layout changes leave the control APIs unchanged.

Ask the agent to prepare a reimbursement email. After reviewing the report, confirm export with originals. The agent uses the latest verified ZIP (up to 16 MiB), drafts the subject and body and lists the enclosed files. In Mail, expand the workbook or receipt to check it. Download the original for unsupported formats. Changes require a new export. Configure the account in Mail, check the recipient and select and confirm the sender separately. Use contacts:search for recipients and settings:get for preferences.

For the openmail skill, pipe reimbursement.py mail --app ID --to finance@example.com --lang en --payload into its authenticated command. Omit --payload to inspect the summary. The draft:update argument accepts archive {name, base64} and returns a draftId. Pass that ID with revised text to retain the archive. A stale draft or unreadable ZIP returns invalid_draft or invalid_archive. Only draft:send after explicit approval can deliver the prepared draft.

## VOS hosts in the desktop sidebar

Expand **VOS hosts → Manage hosts**. On a network that allows LocalSend multicast (UDP 53317), choose **Add** beside the device you want. Verify the address and certificate, enter your VOS credentials and save. Configure SSH separately with your account and a password or private key if needed. Hosts you skip stay unconfigured. If multicast is blocked, enter the address manually.

Select a saved host to sign in automatically. To switch accounts, choose **Manage hosts → Edit**, enter the new username and password and save. After verification, open sidebar pages for that host reload under the new account. Failed verification keeps the previous account. If you see the login page, check your saved credentials and reopen the host. Use **Back to chat** to return. After a LAN address change, the client checks the saved HTTPS certificate before reconnecting. On a private IPv4 network, the client accepts renewed certificates signed by the verified VOS device root for the target address. If the root changes, edit the saved host, re-enter the password, save and verify the new SHA-256 fingerprint with your administrator before connecting. Cancel if it differs. These desktop controls do not change the public API.

## 从桌面端侧边栏访问 VOS

展开「VOS 主机」，进入「管理主机」。在允许 LocalSend 组播（UDP 53317）的局域网中，点击目标设备旁的「添加」，核对地址和证书，填写 VOS 登录信息后保存。需要 SSH 时可以另行指定账号和密码或私钥。未选中的设备不会添加。网络不支持组播时，可手动输入地址。

点击已保存的主机即可自动登录。要切换账号，请进入「管理主机」，点击「编辑」，填写新用户名和密码并保存。验证成功后，该主机已打开的侧栏网页会切换到新账号。验证失败时保留原账号。若出现登录页，请检查保存的凭据并重新打开主机。点击「返回聊天」回到会话。局域网地址变化后，客户端会核对已保存的 HTTPS 证书再重连。在 IPv4 局域网内，客户端自动接受由已验证的 VOS 设备根证书签发且地址匹配的新证书。若根证书变更，请编辑已保存的主机，重新输入密码并保存，向管理员核对新 SHA-256 指纹后再信任并连接。指纹不符请取消。此功能仅适用于桌面端，公开 API 保持不变。

### VAI build notifications

GitHub Actions reports new VAI product builds to the VAI Feishu group using repository secrets `FEISHU_APP_ID`, `FEISHU_APP_SECRET` and `VAI_FEISHU_CHAT_ID`. Failures include job and step details when available, plus a link to the run. VOS store publication is reported separately by vos-publisher.

For image builds, sync `.github/vai_notify.py` with the source and install Python 3. The build host uses `~/.feishu.json` and resolves the unique VAI group unless `VAI_FEISHU_CHAT_ID` is set. Notification failures preserve the build exit code. Covered scripts: `build_image.sh`.

### Vivi 桌面控制条 · Vivi desktop toolbar

在「设置 → MiniSkydive / Freefall」为各引擎选择模型并启动。首次使用按系统提示授权。账号、接口、模型和密钥在主应用修改，停止后再启动生效。点麦克风切换语音，输入文字按回车发送。控制条和设置里的停止键都结束控制，等待显示「未启动」后再启动。Esc 用于中断当前任务。

- Mac 上，MiniSkydive 的画笔打开标注工具，更多菜单提供任务历史和设置。从历史中可重新执行任务。Freefall 的工具按钮打开命令与共享面板，可按住指定快捷键说话，在设置中选择共享应用和控制模式。授予实控权限前请核对目标。
- Windows 上，点画笔展开标注，点预览查看画面和记录。MiniSkydive 的设备设置可调整虚拟光标与画质。Freefall 支持实控、演练、引导和后台操作。后台操作须指定运行中的应用名（如 notepad），确认共享范围后执行。仅限桌面端，公开 API 不变。

Choose models per engine under Settings → MiniSkydive / Freefall and start. Grant permissions when prompted. Change accounts, endpoints, models and keys in the host settings, then stop and restart control. Toggle the microphone for speech or type and press Enter. Stop in either view ends control. Wait for Stopped before restarting. Esc interrupts the current task.

- On Mac, MiniSkydive opens drawing tools from the pen and provides task history, replay and settings through More. Freefall opens its command and sharing panel from Controls. Hold the configured talk shortcut for speech. Review the target app and control mode before granting live access.
- On Windows, open the pen for annotations or Preview for the screen and activity. MiniSkydive device settings include virtual cursor and image quality. Freefall supports Live control, Dry run, Guide and Background. For Background, enter the name of a running app such as notepad and confirm the sharing scope. Desktop only. The public API is unchanged.

VOS Mail embeds the login icon and caches fingerprinted scripts and styles in the browser. This cache excludes accounts, messages and attachments. API and sign-in behavior are unchanged.

If OpenChamber or VAI Space cannot start a session after a VOS app restart, wait five minutes from lock creation and retry once. OpenChamber checks for an abandoned lock when its own process ID was reused. It leaves open locks in place. If the problem persists, use Settings → VOS → Diagnostics and Repair. Do not delete workspace files. API requests and permissions are unchanged.

## ViviBot

Select **ViviBot** in the sidebar to chat in the main pane. Choose the host to use its configured agent, OpenBot for its service, or Token Mesh for direct chat. In Token Mesh settings sign in with Console to create a key or import an existing key, load chat models, select one and save. Calls may incur charges. For shared NAS access, pair the device with ViviBot on VOS and choose its configured connection. Quoting the current conversation inserts rendered text into the draft. Review it before sending. This integration adds no public host API.

### ViviBot · OpenBot

In ViviBot, open Connectors. Search for an app, connect it and verify consent after sign-in. Use Bots to pin or unpin a bot, Needs you to inspect a pending request, and Artifacts to preview content as text. Check the tool, account, target and scope before confirming. Always allow saves a rule. These actions require an authorized OpenBot connection. Local VOS chats do not.

在 ViviBot 中打开「连接器」，搜索应用并连接，登录后返回验证。进入「机器人」置顶或取消置顶，在「待审批」查看请求，在「成果」预览文本。确认前核对工具、账号、目标和授权范围。「始终允许」会保存规则。这些操作需要已授权的 OpenBot 连接，本地 VOS 对话无需绑定。

Without a NAS, choose OpenBot in ViviBot settings. Enter the service URL, organization ID and a key created under OpenBot Settings → API keys. Select **Load OpenBot conversations**, pick a conversation and save. Saving replaces local chat history. Console opens the separate list of linked devices. Messages are never automatically rerouted.

没有 NAS 时，在 ViviBot 中选择 OpenBot，填写服务地址、组织 ID 和 OpenBot 设置里创建的 API Key。点击「加载 OpenBot 对话」，选择对话后保存。保存会替换本地对话记录。Console 入口单独查看绑定设备，消息不会自动转发。

ViviBot 设置 → Console 可自愿登记本机、刷新同账号设备及退出解绑，依赖 Console 设备接口。OpenBot 可单独刷新本人在当前组织连接的服务，标记已撤销项，不导出邮箱凭据。

In ViviBot settings, use Console to register this computer, refresh devices or sign out and unregister. This requires the Console directory API. OpenBot independently lists personal service connections and revocations for the selected organization without exporting mailbox credentials.

Open ViviBot in the sidebar. Choose **Run on**, then **Model**. A saved NAS account lists its V-Scheduler chat models and configured ViviBot services. Use **Manage hosts** for VOS username and password sign-in. **Connectors** manages personal grants for the desktop OpenBot organization. Return after consent to verify access. For local tasks, select App default or a model offered by the host.

### ViviBot · OpenBot

In the ViviBot sidebar, select OpenBot and open connection settings. Load conversations, search loaded names, or load more pages. Pinned conversations appear first. Leave the key blank to reuse the saved credential for the same server and organization only. The sidebar helpers come from CopilotKit/OpenBot via [ViviBot](https://github.com/ictrektech/ViviBot/tree/main/upstream/openbot).

在侧栏进入 ViviBot，选择 OpenBot 并打开连接设置。加载对话后可按名称搜索，置顶优先，还可以继续加载。仅同一服务器和组织可留空复用已保存的密钥。

### Desktop control safeguards

Open MiniSkydive / Freefall settings, select an engine, check the model and speech destinations, and confirm launch. On Mac, open the floating bar’s More menu. Read Selection adds focused accessibility text to the draft. Recognize Window Text uses local OCR on macOS 14 or later and requires one visible normal window of the front app. Review the first 4,000 characters before sending. These commands need Accessibility, OCR also needs Screen Recording. They are disabled while listening. Use only on non-sensitive windows. The engine's ordinary screen sharing is independent.

Stop on App Switch and Stop on Manual Input are optional for this control session. The former stops the helper on an application change. The latter requires Input Monitoring and reacts to detected physical key presses, mouse clicks and scrolling outside the helper. They cannot undo an action already dispatched and do not restrict capture to one app. Session Activity shows recent safeguard and import notices without captured content. The square Stop button ends control. The Freefall live voice command uses the engine’s existing provider consent and availability checks. No new desktop control endpoint is exposed.

### ViviBot workspace · 工作区

在 ViviBot 左侧切换对话、服务、应用、云电脑和设备。可独立建立会话的连接支持新建、搜索和恢复对话。未发送的草稿按会话分开。固定绑定的 NAS 对话沿用远端历史。回答支持 Markdown 排版。

Use the ViviBot sidebar to switch between chats, services, apps, cloud computers and devices. Search and resume chats where separate sessions are supported. Each chat has its own draft. Fixed NAS conversations follow remote history. Answers render Markdown.

## ViviBot connectors

On desktop, use + Gmail or + Outlook to sign in. Successful sign-in adds the mailbox to sidebar Mail. Gmail requires the Google desktop OAuth client in ~/.config/viviagent/google-desktop.json or an app password through Mail. VOS has no Mail sidebar.

Open ViviBot → Apps → Connectors. For a direct connection select a service, enter an account label and a service access token with read permission, then verify and add. Preview shows recent repository or file names, mail labels or folders, calendar names, channels, teams, page links, assigned issues or companies. Choose Insert into draft to review what will be sent. For remote tools, search MCP Registry or enter a trusted HTTPS Streamable HTTP URL. Only enter a Bearer token for the intended server. Preview lists tools. Review the schema, enter a JSON object and confirm the exact server, tool and arguments. A call can change data or incur fees. Check the service before retrying a timeout.

Sync connection to Console shares the label, provider and MCP address where applicable. Never include secrets in labels or URLs. Other devices need a working Console connections service and a short-lived grant or fresh authorization. Disconnect separately on the device and in Console. Revoke provider access at the provider. Direct connections work independently of OpenBot. In OpenBot, open All connectors to search the organization’s available directory and add an app with permission. An API key option there still uses the organization's integration provider.

In desktop ViviBot → Apps → Connectors → Public tools, choose Microsoft Learn, DeepWiki, Context7, Cloudflare Docs or grep.app. Check the HTTPS address, verify, then preview tools and confirm your query. No OpenBot account or token is required. Only these exact public URLs can use synthetic proxy DNS without a token. Custom servers still require a public address. Removing a local connection stops further calls through it. The public API is unchanged.

### ViviBot · Streaming replies / 流式回复

ViviBot displays incoming answer text while a supported chat model is generating. Tool calls and reasoning can delay the first words. When a service provides only finished messages, ViviBot shows the final answer when available. Check the original conversation before resending interrupted work.

支持流式输出的模型会在 ViviBot 对话中逐段显示正文。思考或调用工具期间可能暂时没有正文。仅提供完整消息的服务会在生成结束后显示结果。连接中断时请先检查原会话，避免重复发送。

### ViviBot · Direct chat / 仅模型对话

On desktop, choose **Run on → Direct chat only**, select Token Mesh or OpenCode Zen under **Provider**, then open settings to load models with your API key. These providers also appear in the local model picker. Selecting one switches to a separate chat without local agent tools. Return to the local agent to resume its draft. The public API is unchanged.

在桌面版选择「运行位置 → 仅模型对话」，在「模型服务」中选择 Token Mesh 或 OpenCode Zen，然后打开设置，用自己的 API 密钥加载模型。也可从本机模型列表选择这两项。直连会打开独立对话，无法调用本机工具。切回本机助手可恢复原草稿。公开 API 没有变化。


### ViviBot · VOS

On desktop, select a saved VOS host under Run on. In ViviBot on VOS or in VAI Space, choose OpenChamber or V-Scheduler. Open Host apps to check installed apps, compute nodes, scheduled tasks, V-Office files, Image Studio jobs and outputs, or HybRAG knowledge bases as the current user. In a connected chat, try “List compute nodes” or “What is installed on this VOS?”. Direct lists bypass model processing. Ordinary model conversations still include host context. Choose New document, review the host, filename and body, then Confirm creation. Only new .md or .txt files are allowed. Check the host account if access is denied. If the outcome is unknown, check Office files before retrying. Uses existing app APIs with the VOS user bearer, without paired device access. Up to 100 rows are shown. Tasks use the service default page. The UTF-8 binary body is limited to 64,000 characters. Name and byte count are checked against the response.

GET /v1000/app/list?page=0&page_size=100 · GET /api/com.ictrek.v-scheduler/scheduler/api/v1/{nodes,tasks} · GET /api/com.ictrek.v-office/api/v1/files · GET /api/com.ictrek.image-studio/api/v1/{jobs,outputs} · GET /app/com.ictrek.hybrag/api/v1/knowledge-bases · PUT /api/com.ictrek.v-office/api/v1/files/{name}?if-match-token=new


### Desktop and VOS navigation / 桌面端与 VOS 导航

On desktop, select ViviBot, choose a signed-in VOS host and open Host apps → Discover actions. Choose an app to inspect its published operations. In VOS, use Mail directly in the agent sidebar. Open ViviBot separately in the app drawer or from the seal in VAI Space. The mail worker can now open its private database on a restricted data volume. Mail API routes are unchanged.

桌面端从 ViviBot 选择已登录的 VOS 主机，打开「主机应用 → 发现应用操作」，选择应用查看公开的操作。VOS 版侧栏直接打开邮箱，ViviBot 从应用抽屉或 VAI 空间海豹打开。修复了受限数据卷上邮箱无法打开独立数据库的问题，邮箱 API 路径不变。
