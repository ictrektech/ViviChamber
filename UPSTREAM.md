# ViviChamber 上游同步

- 开发与发布仓库为 [ictrektech/ViviChamber](https://github.com/ictrektech/ViviChamber)，默认分支为 `main`。VAI 子模块为 `apps/ViviChamber`。
- 上游为 [openchamber/openchamber](https://github.com/openchamber/openchamber)，Git 地址为 `https://github.com/openchamber/openchamber.git`。保留上游 MIT 许可证和提交历史。
- 原适配仓库 [ictrektech/openchamber](https://github.com/ictrektech/openchamber) 仅供查阅历史。最后一个正式版为 `v2.10.2-vos.03`。
- 已合并上游 [v2.10.2](https://github.com/openchamber/openchamber/releases/tag/v2.10.2)，提交 `b9024742d5243a3a9b1229c0fe90b6f94b0511d8`。

每周检查上游最新稳定版。确认工作区干净、当前分支为 main 后，在本地子模块中执行以下命令。仅取目标标签，避免引入同名发布标签。

```sh
tag=$(gh release view -R openchamber/openchamber --json tagName --jq .tagName)
git fetch --no-tags https://github.com/openchamber/openchamber.git "refs/tags/$tag"
git merge-base --is-ancestor FETCH_HEAD HEAD || git merge --no-ff FETCH_HEAD -m "Merge OpenChamber $tag and retain VOS integration"
```

已包含该提交时无需发版。合并时检查桌面更新源、签名、SSH、电脑控制、IM、按主机选择应用与模型、VOS 登录和打包。审查上游工作流，避免引入无关任务。更新本文件中的版本和提交，在构建机验证后按 VAI 发布流程同步主仓库引用，并联合发布两个版本。遇到并发修改时保留现场，避免覆盖他人工作。
