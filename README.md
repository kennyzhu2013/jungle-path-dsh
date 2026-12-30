# 逃离伊甸园 · 岛上微缩

当前线上页面已换成第一卷的岛上微缩沙盘：[GitHub Pages](https://kennyzhu2013.github.io/jungle-path-dsh/)。打开后从斜上方看整座岛，可拖动旋转、滚轮缩放，点击地标会飞近并显示说明。

下面保留的是原先「刚醒来的丛林小路」的说明。那一版的源码仍在本仓库，但线上页面已经不是它。

第一人称、色彩饱满的热带小路。人躺在林地上醒来，看见被蕉叶和棕榈框住的天空；一只猴子凑近，又吓得跃走；站起来之后，沿一条浅色沙土路走下去。路上会遇见长喙的鸟、过大的蝗虫、斑纹的鼠、陆龟、挂在枝上的条纹小兽，以及后来蹲在树上的那只猴子。路的尽头是一根倒下的树干。

这是一次独立重制：网格、贴图和声音都在代码里生成。不是体素收集躲避，也不是任何漫画的官方授权版本，不包含漫画页、扫描图或角色形象。

画面按 [DSH Game Studio](https://github.com/ZSeven-W/dsh-game-studio)（MIT）的项目格式组织。`game.json` 里的 `template: "voxel"` 只表示工坊的三维运行时（内联 three.js），场景本身是光滑的风格化丛林。

## 游玩

桌面：

| 操作 | 作用 |
| --- | --- |
| 点击「点击进入」或按 Enter / 空格 | 睁眼，看猴子凑近 |
| 空格、点击，或「站起来」 | 从仰卧站起 |
| WASD 或方向键 | 沿路走 |
| 鼠标（点击画面锁定指针） | 环顾 |
| Shift | 奔跑 |
| R 或「重看开场」 | 回到标题，重看开场 |
| M 或「声音」 | 开关声音 |
| Esc | 释放鼠标 |

手机：左侧摇杆移动，右侧滑动环顾。开场可以点「跳过」。

没有生命，也没有倒计时。走近动物，「遇见」会加一；沙土路尽头的倒木是这一段路的标记，界面上会轻轻标出还要走多远。

## 本地运行

需要 Node.js 18 或更新。依赖只在重新打包 three.js 时用到；`dist/index.html` 已经是单文件，打开它不需要再装包。

```bash
npm install
npm run build
npm start
```

然后打开 `http://127.0.0.1:8731`。端口可用环境变量 `PORT` 改掉。用静态服务器打开 `dist/index.html` 也可以；不要指望浏览器直接打开本地文件时指针锁定和音频都正常。

构建把 `game.js`、three.js r170 和 `assets/` 收进一个不联网的 HTML（内容安全策略禁止外部请求）。声音是程序合成的，第一次点击之后才出声。

开发时可以用这些地址摆到固定镜头，正式游玩不要带参数：

- `?shot=wake` 仰卧看天的标题
- `?shot=monkey` 猴子凑近
- `?shot=stand` 刚站在路头
- `?shot=walk` 走到长喙鸟附近
- `?shot=log` 倒木和遇见计数

## 项目格式

- `game.json`：标题、画风、横屏、美术槽、规则。规则会原样变成 `window.GAME.rules`。
- `game.js`：游戏本体。提供 `window.__gameState()`、`window.__autoplay(state)` 和 `window.__renderSlots(size)`。
- `assets/` 与 `assets/ASSETS.json`：六个原创槽位图。场景里的猴子和动物仍由代码建模；槽位图给工坊的侧栏用。
- `dist/index.html`：当前可玩的构建。

`__gameState()` 里比较有用的字段：

| 字段 | 含义 |
| --- | --- |
| `phase` | `title`、`sky`、`monkey`、`awaitStand`、`playing`、`won` |
| `stage` | 更细的阶段；走到倒木后是 `arrived` |
| `score` / `encounters` | 已经遇见的动物数 |
| `animals` | 每只动物的位置和是否已遇见 |
| `reachedLog` | 是否已经走到倒木 |
| `distance` | 从起点沿路走出的米数 |
| `next` | 自动行走的下一个目标 |
| `hero` | 玩家位置，`y` 与 `z` 都是路上的纵深 |
| `fps`、`muted`、`caption` | 帧率、是否静音、当前字幕 |

`__autoplay(state)` 只在试玩时被调用。它会自己点开始、等猴子、站起来，然后跑向还没遇见的动物，最后停在倒木前。玩家不会触发它。

## 说明

- 不导出微信小游戏。
- 不包含体素版本。
- 当前可玩页面是岛上微缩沙盘，发布在 [GitHub Pages](https://kennyzhu2013.github.io/jungle-path-dsh/) 和 [Vercel](https://jungle-path.vercel.app/)。原先「刚醒来的丛林小路」的源码仍留在本仓库。
