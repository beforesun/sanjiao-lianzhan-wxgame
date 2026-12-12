# 三角连战 · 掷骰抢地盘

原生 Canvas 2D 竖屏微信小游戏。对局支持休闲人机、聪明人机、同屏双人与好友约战。棋盘点数可在 6 至 20 之间调整。单机可撤回当前回合内的落线，18 款棋盘可切换，终局可生成战报。

## 本地运行

1. 用微信开发者工具导入本目录，项目类型选择「小游戏」。
2. 本地体验可使用测试号。编译后选择「休闲人机」「聪明人机」或「同屏双人」。
3. 在项目根目录运行 `npm test`，执行 Node.js 22 测试。测试和游戏主包均无需安装 npm 依赖。

## 好友联机

1. 使用真实的微信小游戏 AppID，在该账号下开通云开发环境。
2. 在 `src/net/config.js` 填入环境 ID。广告位配置留空时所有棋盘直接可用。需要测试激励视频解锁时填入自己的 `rewardedAdUnitId`。
3. 在云数据库创建 `rooms` 集合，并在权限管理中应用 [rooms.rules.json](cloudfunctions/rooms.rules.json)。规则允许房间成员读状态，客户端写入统一经过云函数。数据库安全规则语法参见 [CloudBase 文档](https://docs.cloudbase.net/database/security-rules/)。
4. 运行 `npm run build:cloud`，再将 `createRoom`、`joinRoom`、`rollDice`、`submitEdge` 四个目录分别上传并云端安装依赖。四个构建目录由命令生成，不纳入 Git。新的检出目录以及核心规则变更后都应先重新构建。
5. 两台真机使用不同微信账号测试。红方创建房间，通过微信分享卡片邀请蓝方。完成一整局，并至少测试一次切后台后恢复和网络重连。

好友房间通过分享卡片加入。六位房间号用于识别房间。当前版本的房间没有回合倒计时，玩家回到房间可接着完成当前回合。激励视频只用于解锁皮肤，联机的落线提交不可撤回。

## 代码位置

- `game.js` 管理游戏流程、触控、计时和界面刷新。
- `src/core/` 包含几何判定、随机棋盘、回合状态与两档 AI。
- `src/ui/` 包含大厅、对局、结算、战报绘制以及音效和震动。
- `src/net/` 包含房间调用、实时监听与重连。
- `cloudfunctions/` 包含四个部署包。服务端按微信身份和房间版本检查操作，使用事务提交房间状态。
- [SPEC.md](SPEC.md) 保留原始需求和验收标准。

性能测试、架构决策和待验收风险见 [ENGINEERING.md](ENGINEERING.md)。

14 套棋盘主题参考 [Yunn Design](https://github.com/Yunshiro/yunn-design)。[MIT 许可与版权声明](licenses/yunn-design.txt)随工程分发。
