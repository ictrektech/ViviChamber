# OpenChamber for VOS

The VOS Docker target builds OpenChamber from this checkout and bundles the OpenCode v2 server pinned in the lockfile. The app uses a VOS session and an isolated workspace in VOS app storage for each account.

Use the official upstream version followed by `-vos.NN` for every VOS release. Start at `01` when the upstream version changes and increment the two-digit revision for subsequent packages. The app store, release tag, About screen and `GET /api/system/info` field `openchamberVersion` identify the installed package, even when it reuses an image. Standalone releases retain the upstream version.

Before building, run `ictrek.app/scripts/update_version.sh --image-version` on the committed tree with the previous release trigger tag available. Compare it with `--dry-run`. If the versions differ, reuse the returned published image version for both architectures and check its Feishu entries and registry manifests. Skip image builds for desktop shell or GitHub title changes alone. The version script records the image version in `ictrek.app/IMAGE_VERSION`, including across consecutive reuse releases. A change to the shared UI, gateway, dependencies or bundled guide requires new images.

When new images are needed, on native AMD64 and ARM64 test builders, sync this checkout and run `build_image.sh --target amd --sheet AMD_with_cuda --version <version>` and `build_image.sh --target arm --sheet ARM_without_cuda --version <version>` respectively. These scripts register the published image tags in the VOS release spreadsheet. Run `ictrek.app/scripts/update_version.sh --dry-run` to determine the next version. After both images are registered, run `ictrek.app/scripts/update_version.sh` locally to trigger the VOS package release workflow.

The VOS App Store and App Drawer use the high-contrast OpenChamber desktop icon.

The App Drawer has one openchamber entry. In Workspace Settings, IM bot appears under OpenChamber, and the user guide, API operations, and diagnostics appear under VOS. Existing VOS page URLs and API routes remain supported.

Workspace and IM bot settings use the current account’s model catalog and model-specific thinking levels. The IM bot page opens with platform cards. Select a platform to open its connection and model settings. The page links the WeChat sender by QR code and gives platform-specific instructions for sender IDs. IM transport keeps receiving messages even if VOS model authorization expires. Before running a Scheduler model, the bot checks the account authorization and asks the user to reopen OpenChamber in VOS if it has been revoked.

See the [English](src/README.en.md) or [Chinese](src/README.zh-CN.md) user and API guide.

The bundled vos-platform skill uses the current VOS identity for same-device [Gitea and GARM](src/README.en.md#use-gitea-and-garm). Repository issue changes and runner pool switches use the in-app VOS API approval flow. Gitea and GARM are discovered through their standard Docker aliases.

The gateway checks the accepted socket belongs to the current account before sending requests. A new connection can wait briefly for the kernel to expose its owner. If the account backend stays unavailable, use **Retry** in the workspace.

## VOS offline startup / 离线启动

离线启动需要本机已缓存所选平台的镜像，且原存储已挂载并可写。应用会自动重建临时运行目录。请保留数据中的隐藏文件 .vos-volume-id。若日志出现 VOS storage not ready，请恢复原存储和标记后重新启用应用。离线时依赖外网的功能仍需联网。API、端口和认证方式保持不变。 首次启动中断后，若数据目录里只有空的 .vos-volume-id，且独立校验文件尚未生成，应用会在下次启动时自动恢复。若已有其他数据或校验文件不匹配，请保留现场并核对原存储卷，切勿删除标记。 ARM 设备负载较高时，首次打开工作区可能需要几分钟。若页面超时，请等启动完成后再打开工作区。

Offline startup requires cached images for the selected platform and the original writable storage. The app recreates its temporary runtime directory. Keep the hidden .vos-volume-id file with the data. If the log shows VOS storage not ready, restore the original mount and marker before enabling the app again. Online features still require connectivity. APIs, ports and authentication are unchanged. If the first start left only an empty .vos-volume-id in the data directory and no separate verification file, the app recovers on the next start. If other data accompanies an empty marker or the files disagree, check the original volume and keep both files intact. On busy ARM devices, the first workspace launch may take several minutes. If the page times out, wait for startup to finish and reopen the workspace.

On ARM, Docker allows 20 seconds per gateway health check. After three consecutive failures, check host memory pressure and the container logs before restarting the app.

On ARM64 VOS hosts the bundled OpenCode server has up to three minutes to start under storage pressure. If the workspace opens before the provider list is ready, wait for startup and retry. Other platforms retain their existing timeout.

Use `ictrek.app/scripts/update_version.sh --desktop-only` after reviewing desktop-gated UI and local plugin loader changes. Verify both previously published image tags first. Any change to VOS behavior requires a normal image build.

## Store publication via Console

After the GitHub release, the separate `appstore` job uses V-Scheduler's pinned publisher. Restrict the `vos-appstore` environment to the trusted release branch and this app's trigger tags. Set the direct asset manager origin `VOS_APPSTORE_URL` (scheme, host and port only) and the Console login `VOS_CONSOLE_USERNAME` and `VOS_CONSOLE_PASSWORD` in that environment.

The job verifies the GitHub digest and manifest ID `com.ictrek.openchamber`, publishes to `apps-prod` on `stable` via OIDC, then checks the version and downloaded bytes. If publication fails, check the store before retrying only the failed job. Existing versions are never overwritten.

## OpenMail on VOS

Open Mail in the left sidebar. The web client and chat skill use the signed-in VOS account. The service stores mail separately from the agent home in /data/openmail. Back up the complete protected directory, including the account key. See the in-app guide for the internal routes. The image excludes the two desktop control engines.

Build with the reviewed VAI modules/OpenMail checkout matching scripts/openmail/revision. On standalone build hosts set OPENMAIL_SOURCE to that synchronized checkout before running build_image.sh. Build both service architectures after changing the mail UI or service. Run ictrek.app/scripts/check-openmail.mjs mounted beside vos/openmail.mjs in the image, from the distribution root with an empty, temporary /data mount.

## Immediate VOS publication

The release workflow submits the release digest to the central publisher and waits for the stable download to match the packaged bytes. Check the appstore job for the delivery link. If it fails, retry the failed job for the same release. Developers need no local dispatch credentials or central repository access.
