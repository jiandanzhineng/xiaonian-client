# 离线发行资源

本目录用于正式发行包携带经过校验的离线资源。源码仓库默认不提交大型二进制；仅有本说明不代表发行包已经完整离线。

安装器识别以下内容：

- `SillyTavern-1.18.0.zip`：必须匹配 `scripts/sillytavern-release.json` 的 SHA-256。
- `node-v22.23.0-<平台>-<架构>.<格式>`：必须匹配 `scripts/node-runtime-release.json` 的 SHA-256。
- `npm-cache/` 或 `npm-cache/<平台>-<架构>/`：npm 离线缓存，必须包含 `_cacache/`。
- `electron-cache/` 或 `electron-cache/<平台>-<架构>/`：Electron `electron_config_cache` 的完整目录结构，必须实际包含锁定版本和当前平台架构的 `electron-v<版本>-<平台>-<架构>.zip`；空目录不会被认作离线可用。
- `python-wheels/` 或 `python-wheels/<平台>-<架构>/`：满足 `backend/inner-tools/requirements.txt` 的完整 wheel 集合。

正式发布前还必须生成 SBOM、第三方许可证清单和资源哈希清单，并在隔离断网环境从空目录完成安装。Windows 当前只验收 MQTT，不能把尚未交付的本机 BLE 写进完成项。缺少任一依赖时必须让安装失败，不得把部分安装标成完成。
