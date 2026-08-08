# 小念 Tavern 兼容层

本目录保留 SillyTavern 服务端插件与 HUD 的技术兼容源码，但产品口径
不是“另一个酒馆插件”，而是把旧酒馆交互融进小念客户端的外部入口。
服务端只把
`/api/plugins/st-iot-bridge/*` 转发到本机小念 backend 的
`/api/tavern/*`；设备发现、安全限制、冷却、输出定时、玩法和审计均
由小念 backend 负责。

## 运行条件

- 小念客户端在 `127.0.0.1:5280` 运行。
- SillyTavern 开启 server plugins。
- 独立主客户端由用户单独启动；插件不安装或启动主客户端。

可通过进程变量 `XIAONIAN_BACKEND_URL` 覆盖小念地址，但只接受本机
loopback HTTP 地址。主客户端离线时，HUD 仍会显示状态；任何非零输出
都会由小念 backend 失败关闭。

## 安装

从仓库根目录运行：

```powershell
node scripts/install-sillytavern-plugin.js --sillytavern-dir "E:\path\to\SillyTavern"
```

安装器只从本目录生成服务端插件和 UI 扩展，不存在第二份插件镜像。
安装器识别固定的 SillyTavern `1.18.0`，启用 server plugins，并把兼容端口
明确设置为 `8001`。重复运行只覆盖受管插件文件。需要同时确认正在运行的
外部兼容宿主身份时，可在命令末尾增加 `--verify-running`，安装器会检查
`/csrf-token`，不会把其它本机网站误认为 SillyTavern。

## 保留接口

- function tools：强度、电击、停止、设备快照、上报频率与玩法。
- 斜杠命令：`/strength-off`、`/shock-off`、`/stop-all`。
- HUD：设备选择、实时输出、通道设置、安全确认和急停。

配网入口在本版本中不可用。旧路径统一返回
`PROVISION_NOT_AVAILABLE`，待主客户端提供独立配网接口后再恢复。
