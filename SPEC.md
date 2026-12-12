# 《三角连战 · 掷骰抢地盘》微信小游戏开发规格说明书（PRD + Tech Spec）

> **文档用途**：面向 AI 编程工具（Claude Code / Codex / Antigravity / Workbarley）及研发工程师的完整可执行开发规格书。文档定义零歧义的游戏数学规则、状态机、AI 算法、微信小游戏竖屏架构、云开发联机协议与分阶段验收标准。

---

## 1. 产品定位与基础信息

| 字段 | 规格定义 |
| :--- | :--- |
| **产品主名** | 三角连战 |
| **副标题 / Slogan** | 掷骰抢地盘 |
| **完整展示名** | 三角连战 · 掷骰抢地盘 |
| **目标平台** | 微信小游戏（竖屏，原生 Canvas 2D；零内购、纯免费 + 可选 IAA 激励视频变现） |
| **核心玩法** | 在平面随机点阵上轮流掷 1~6 点骰子，按点数自由连接不交叉的线段；围成不含内部点的最小三角形即占领得分；残局剩余可画线 ≤ 6 条时触发精准卡点收官 |
| **对战模式** | 1. 好友联机约战（微信群转发开房） 2. 人机对战（休闲 / 聪明两档 AI） 3. 同屏双人对战 |
| **视觉风格** | 轻桌游纸笔工作室风：浅暖点阵纸盘（`#FCFBF9`）+ 珊瑚红（`#E11D48`）vs 钴蓝（`#2563EB`）高对比阵营色 |
| **推荐技术栈** | 微信小游戏原生 JS/TS + Canvas 2D + 微信云开发（CloudBase 数据库实时监听 `watch()` + 云函数） |

---

## 2. 核心游戏规则与数学不变量（Zero-Ambiguity Rules）

所有前端引擎、AI 与云函数校验必须严格遵守以下数学定义，严禁出现客户端与服务端判定不一致。

### 2.1 随机点阵生成规则
- **点数范围**：$N \in [6, 20]$，默认值 $N = 20$，支持开局前由玩家或房主自定义。
- **坐标系**：逻辑坐标统一归一化到 $[0.03, 0.97] \times [0.03, 0.97]$，确保不同手机屏幕比例下可无损映射且不贴边。
- **防拥挤与非共线约束（General Position）**：
  - 任意两点欧氏距离 $\ge d_{\min}$（建议初始 $N \ge 16$ 时 $d_{\min} = 0.135$，$12 \le N < 16$ 时 $0.165$，$N < 12$ 时 $0.21$）。
  - 任意三点不共线：任一点到另两点连线段的垂直距离 $\ge d_{\text{collinear}}$（建议初始 $0.011$）。
  - 若多轮采样未满 $N$ 个点，逐轮按系数衰减（$d_{\min} \times 0.86$，$d_{\text{collinear}} \times 0.72$），确保 **100% 稳定生成精确的 $N$ 个点**。

### 2.2 欧拉公式不变量（剩余可画线数精确计算）
对于平面上处于一般位置（无三点共线）的 $N$ 个点，设其凸包（Convex Hull）顶点数为 $H$（可用 Andrew Monotone Chain 算法求得），则**无论玩家按何种顺序连线**，任意极大平面三角剖分的总边数与总空心三角形数严格恒定：

$$E_{\max} = 3N - 3 - H, \qquad T_{\max} = 2N - 2 - H$$

- **剩余可画线数**：$\text{remainingEdges} = E_{\max} - |\text{edges}|$。
- **终局条件**：$\text{remainingEdges} === 0$（同时兜底检查 `getAllLegalEdges().length === 0`）。

### 2.3 合法连线判定（`isLegalEdge(u, v)`）
无向边 $(u, v)$（标准化键为 `min(u,v)-max(u,v)`）合法当且仅当同时满足：
1. $u \neq v$ 且该边尚未存在于 `edgeSet`。
2. **不穿过第三点**：对任意 $p \notin \{u, v\}$，点 $p$ 到线段 $(u, v)$ 的最短距离 $\ge 0.0025$。
3. **不与已有线段交叉**：对任意已存在边 $(a, b)$，若 $\{u, v\} \cap \{a, b\} = \emptyset$，则线段 $(u, v)$ 与 $(a, b)$ 不发生规范相交（使用二维叉积跨立实验 + 包围盒快速排斥，$\epsilon = 10^{-6}$）。

### 2.4 空心最小三角形判定与“一箭双雕”
当玩家落笔连结 $(u, v)$ 时：
1. 遍历所有顶点 $w \notin \{u, v\}$，若边 $(u, w)$ 与 $(v, w)$ 均已存在，则 $\triangle uvw$ 为候选三角形。
2. **空心校验**：检查所有其他顶点 $p \notin \{u, v, w\}$，若不存在任何 $p$ 位于 $\triangle uvw$ 内部或边上（同向叉积检验），则 $\triangle uvw$ 为有效空心最小三角形。
3. **归属与计分**：
   - 所有通过本次 $(u, v)$ 新闭合的有效空心三角形全部归当前画线玩家所有。
   - 若一条对角线同时闭合左右两个相邻空心三角形（例如凸四边形已画四条外边，画下对角线），则**一次性得 2 分**，触发“一箭双雕”动效与和弦音效。
4. **标识绘制位置**：使用三角形的**内切圆心（Incenter）**而非重心放置阵营标识（红方 `★` / 蓝方 `◆`），确保狭长三角形内图标不压边：

$$I_x = \frac{l_a x_a + l_b x_b + l_c x_c}{l_a + l_b + l_c}, \quad I_y = \frac{l_a y_a + l_b y_b + l_c y_c}{l_a + l_b + l_c}$$

其中 $l_a = |BC|, l_b = |AC|, l_c = |AB|$。

### 2.5 回合流程与残局精准卡点收官
1. **掷骰子**：每回合由当前行动方掷出 1~6 均匀随机整数 $D$。
2. **常规阶段（$\text{remainingEdges} > 6$）**：当前玩家在棋盘任意合法位置自由连线 $D$ 条（不要求首尾相连），画完后切换对手。
3. **残局精准收官阶段（$1 \le \text{remainingEdges} \le 6$）**：
   - 若 $D === \text{remainingEdges}$：触发**精准收官**提示，当前玩家画完剩余全部线段后立即结算胜负。
   - 若 $D < \text{remainingEdges}$：正常画完 $D$ 条线，切换对手。
   - 若 $D > \text{remainingEdges}$：判定**点数过大轮空（Overshoot）**，本回合不能画线，展示提示并短暂延迟后切换对手。
4. **撤回规则（仅单机 / 同屏模式）**：人类玩家在当前回合尚未画完最后 1 条线前，允许撤回本回合已画的线段（同步回滚对应边与三角形得分）；一旦回合结束或联机模式下，默认不可撤回（或仅通过激励视频触发整局 1 次悔棋）。
5. **胜负判定**：所有线画完后比较双方占领的三角形总数，多者胜，相等为平局。

---

## 3. 游戏状态机定义

```text
IDLE (大厅)
  └─> [开始对局] ─> ROLL (等待当前方掷骰)
                       ├─> [触发掷骰] ─> ROLLING (骰子动画 / 云函数请求中)
                       │                   ├─> (rem <= 6 && dice > rem) ─> OVERSHOOT (轮空提示 900ms) ─> SWITCH_TURN ─> ROLL
                       │                   ├─> (人类回合) ─> DRAW (等待画 linesLeft 条线)
                       │                   └─> (AI 回合) ─> AI_THINKING (每步间隔 450ms 自动落线)
                       └─> DRAW / AI_THINKING
                             ├─> [合法落线] ─> linesLeft--
                             │                   ├─> (rem === 0) ─> GAMEOVER (结算 & 生成战报图)
                             │                   ├─> (linesLeft === 0) ─> SWITCH_TURN ─> ROLL
                             │                   └─> (linesLeft > 0) ─> 留在当前状态继续画线
                             └─> [本步撤回 (仅 DRAW)] ─> 回滚栈顶边，linesLeft++
```

---

## 4. AI 对手策略规格

AI 模块纯函数化，输入当前棋盘状态与 `linesLeft`，输出合法边 `[u, v]`：

| 难度档位 | 策略规则 |
| :--- | :--- |
| **休闲简单（`easy`）** | 若存在能直接闭合三角形的边，以 55% 概率从中随机选一条；否则在所有合法边中完全随机选择 |
| **聪明防守（`smart`）** | 对每条合法边 $(u, v)$ 打分并取最高分集合中随机一条：<br>1. **立即得分**：每闭合 1 个空心三角形 `+120` 分（一箭双雕 `+240` 分）<br>2. **两翼威胁评估**（统计落此边后新增的“已有 2 边、差 1 边闭合”的空心三角形数 $k$）：<br>&nbsp;&nbsp;- 当 `linesLeft === 1`（本回合最后一条线）：每制造 1 个送分三角 `-45` 分，极力避免给对手留白送分<br>&nbsp;&nbsp;- 当 `linesLeft >= 2`（本回合还能继续画）：每制造 1 个待闭合三角 `+16` 分，鼓励自己先铺垫再在同回合收割<br>3. **短边偏好**：减去 `4 * length(u, v)`，保持局部三角剖分整洁 |

---

## 5. 微信小游戏项目架构与目录规范

建议采用纯 JS（或 TypeScript 编译至 JS）+ 原生 Canvas 2D，不引入重型游戏引擎，主包控制在 500KB 以内：

```text
sanjiao-lianzhan-wxgame/
├── game.json                     # 小游戏配置：deviceOrientation: "portrait"
├── project.config.json           # 微信开发者工具配置（含 cloudfunctionRoot）
├── game.js                       # 入口文件：初始化云开发、屏幕 DPR、主循环与路由
├── src/
│   ├── core/
│   │   ├── geometry.js           # 纯几何计算：叉积、相交、点到线段距离、凸包、内切圆心
│   │   ├── generator.js          # 随机点阵生成器（非共线 + 最小间距）
│   │   ├── engine.js             # 无 UI 依赖的核心规则引擎（状态机、落线、撤回、欧拉校验）
│   │   └── ai.js                 # 休闲 / 聪明防守 AI 策略
│   ├── ui/
│   │   ├── theme.js              # 配色 Token 与棋盘皮肤定义（纸笔 / 黑板 / 霓虹 / 水墨）
│   │   ├── layout.js             # 竖屏自适应布局计算（适配安全区 / 胶囊按钮 / 底部操作栏）
│   │   ├── boardRenderer.js      # Canvas 2D 棋盘、三角形填充动画、预览虚线、飘字特效
│   │   ├── diceWidget.js         # 骰子绘制与滚动帧动画
│   │   ├── hudRenderer.js        # 顶部比分卡、剩余线数进度、精准卡点徽章、按钮热区管理
│   │   └── posterGenerator.js    # 离屏 Canvas 生成终局几何艺术战报图
│   ├── platform/
│   │   ├── input.js              # 微信触控封装（touchstart/move/end，支持点击+拖拽双模式）
│   │   ├── audio.js              # wx.createInnerAudioContext 音效池 + 静音开关
│   │   ├── haptics.js            # wx.vibrateShort 触觉反馈（落线 light / 抢分 medium）
│   │   ├── share.js              # wx.shareAppMessage 转发约战与场景值 roomId 解析
│   │   └── ads.js                # 激励视频广告封装（皮肤解锁 / 悔棋权益）
│   ├── net/
│   │   └── cloudRoom.js          # 微信云开发房间管理、watch() 监听、断线重连
│   └── scenes/
│       ├── lobbyScene.js         # 大厅场景
│       ├── battleScene.js        # 对局场景（单机 + 联机复用）
│       └── resultModal.js        # 终局结算与晒图弹窗
├── cloudfunctions/
│   ├── createRoom/               # 创建房间并生成初始点阵
│   ├── joinRoom/                 # 加入房间并绑定蓝方玩家
│   ├── rollDice/                 # 服务端安全掷骰 + 残局轮空判定
│   └── submitEdge/               # 服务端复核合法性、更新三角形得分与终局判定
└── tests/
    └── engine.test.js            # Node/Jest 纯逻辑自动化单元测试
```

---

## 6. 竖屏 UI/UX 与手机触控规范

### 6.1 竖屏分区比例（以 375×812 逻辑像素为基准）
- **顶部安全区 & 胶囊避让**：读取 `wx.getMenuButtonBoundingClientRect()`，顶部导航与返回/音效/规则按钮严格避开右上角微信胶囊。
- **比分与进度条（约占高 13%）**：左红方头像+得分、中剩余可画线（$\le 6$ 变为琥珀色脉冲标签「精准收官」）、右蓝方头像+得分。
- **核心棋盘画布（约占高 58%）**：四周留白 `28px`，点阵圆点半径 `6.5px`，**触控命中热区放大至 `30px`**，手指按住起点后自动高亮所有合法可连目标点。
- **底部操控区（约占高 22%）**：居中大号骰子按钮（支持点击掷骰）、左侧「撤回本步」、右侧「本回合剩余连线数」与好友对战快捷气泡。

### 6.2 交互与反馈细节
- **双操作兼容**：同时支持「点 A 再点 B」和「按住 A 拖到 B 松手」，避免单手操作局限。
- **非法连线提示**：拖拽至非法终点时预览线变为灰色虚线，松手触发短促提示音 + 顶部轻提示“不能交叉或穿过其他点”，不扣除步数。
- **震动节奏**：落线触发 `wx.vibrateShort({ type: 'light' })`，占领 1 个或 2 个三角形触发 `medium` 震动 + 中心缩放弹出动效 + `+1 / +2 一箭双雕！` 飘字。

---

## 7. 微信云开发联机数据模型与协议

### 7.1 数据库集合 `rooms` 文档结构

```json
{
  "_id": "room_8f3a2c",
  "roomCode": "849201",
  "status": "PLAYING",
  "config": {
    "dotCount": 20,
    "turnTimeoutSec": 30
  },
  "players": {
    "1": { "openId": "oXxx1", "nickName": "红方玩家", "avatarUrl": "" },
    "2": { "openId": "oXxx2", "nickName": "蓝方玩家", "avatarUrl": "" }
  },
  "points": [{ "id": 0, "x": 0.12, "y": 0.24 }],
  "maxEdges": 49,
  "maxTriangles": 30,
  "edges": [{ "u": 0, "v": 3, "owner": 1 }],
  "triangles": [{ "a": 0, "b": 3, "c": 5, "owner": 1 }],
  "scores": { "1": 1, "2": 0 },
  "currentPlayer": 1,
  "phase": "DRAW",
  "diceValue": 4,
  "linesLeft": 3,
  "turnNumber": 2,
  "version": 12,
  "updatedAt": 1765500000000
}
```

### 7.2 云函数接口契约

| 云函数名 | 入参 | 服务端核心职责 |
| :--- | :--- | :--- |
| `createRoom` | `{ dotCount, userInfo }` | 生成 6 位房间号与合法随机点阵，计算 `maxEdges`/`maxTriangles`，写入 `rooms`，状态设为 `WAITING` |
| `joinRoom` | `{ roomId, userInfo }` | 校验房间存在且 `status === 'WAITING'`，绑定 `players['2']`，更新为 `PLAYING` 且 `phase = 'ROLL'` |
| `rollDice` | `{ roomId }` | 校验调用者 `OPENID` 是否等于当前 `currentPlayer` 且 `phase === 'ROLL'`；服务端随机生成 1~6；若 `rem <= 6 && dice > rem` 则直接切换回合，否则设为 `DRAW` |
| `submitEdge` | `{ roomId, u, v, expectedVersion }` | 乐观锁校验 `version`；复用 `src/core/geometry.js` 校验合法性；计算新增空心三角形；扣减 `linesLeft`；判定切换回合或 `GAMEOVER` |

### 7.3 同步与断线重连
- 客户端对 `db.collection('rooms').doc(roomId).watch(...)` 建立实时监听；每次快照更新后直接比对 `version`，增量播放新落线与新三角动画。
- 玩家切后台或断网重连后，重新拉取该房间文档，本地引擎按 `points` 与 `edges` 全量重绘，0 状态丢失。
- 通过 `wx.shareAppMessage` 携带 `query: "roomId=xxx"`；好友点击进入时在 `wx.getLaunchOptionsSync()` 与 `wx.onShow()` 中解析 `roomId` 自动直达房间。

---

## 8. 分阶段研发里程碑与验收标准（AI Agent 执行清单）

| 阶段 | 任务范围 | 必须通过的验收标准（Acceptance Criteria） |
| :--- | :--- | :--- |
| **Phase 1：纯逻辑核心与单测** | 实现 `geometry.js`、`generator.js`、`engine.js`、`ai.js` 及 `tests/engine.test.js` | 1. 生成 6~20 点 100 次均精确等于目标点数且无共线<br>2. 随机模拟整局下完，总边数严格等于 $3N-3-H$，总三角数等于 $2N-2-H$<br>3. 单元测试覆盖：线段相交拒绝、穿第三点拒绝、凸四边形对角线一次得 2 分、残局剩 3 线掷 4 点轮空、剩 3 线掷 3 点直接终局 |
| **Phase 2：微信小游戏单机 MVP** | 搭建微信小游戏工程，实现大厅、竖屏棋盘渲染、触控吸附、音效震动、人机与同屏对战 | 1. 微信开发者工具无报错运行，主包 < 500KB<br>2. iPhone / Android 真机预览不遮挡胶囊按钮、无卡顿<br>3. 人机与同屏完整走通一局至结算弹窗 |
| **Phase 3：云开发联机与裂变** | 实现 4 个云函数、`cloudRoom.js`、微信群约战分享、终局几何战报图 | 1. 两台真机通过微信群卡片成功进房并完成整局对战<br>2. 模拟切后台 10 秒再返回，棋盘状态完整恢复<br>3. 服务端拦截非法越权掷骰与交叉边提交 |
| **Phase 4：皮肤、广告与提审** | 接入 3 套棋盘皮肤、激励视频广告位封装、软著文档整理 | 1. 无广告时优雅降级不阻塞主流程<br>2. 符合微信小游戏审核规范（无诱导分享、无敏感词、适配暗黑/常规显示） |

---

## 9. 移交给 AI 编程工具的启动 Prompt 模板

将本文档放入新项目根目录（命名为 `SPEC.md`）后，可直接复制以下指令交给 **Claude Code / Codex / Antigravity / Workbarley**：

```text
请仔细阅读项目根目录下的 SPEC.md（《三角连战 · 掷骰抢地盘》微信小游戏开发规格说明书）。
请严格按照第 8 节的分阶段计划推进，现在先执行 **Phase 1**：
1. 初始化项目目录结构与 package.json（配置 Node 测试脚本）。
2. 按第 2、3、4 节的数学定义与状态机，编写 src/core/geometry.js、generator.js、engine.js、ai.js（保持纯函数、无 DOM/微信 API 依赖，以便前端和云函数共用）。
3. 编写 tests/engine.test.js，完整覆盖欧拉不变量、防交叉、一箭双雕、残局精准卡点（小于/等于/大于剩余线数三种分支）与 AI 合法落线测试。
4. 运行测试并确保 100% 通过后向我汇报，确认后再进入 Phase 2（微信小游戏 Canvas 2D 竖屏客户端）。
```
