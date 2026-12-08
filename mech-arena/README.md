# 铁幕对决 · IRON DUEL

复古像素风机甲对战 Demo，使用原生 HTML / CSS / JavaScript 与 Canvas 2D，无外部素材依赖。

## 运行

```bash
cd mech-arena
python3 -m http.server 8091
```

打开 `http://localhost:8091`。

## 玩法

- 单人 AI 对战或本地双人同屏对战。
- 初始装甲 100，单发伤害 12，回合计时 90 秒。
- 击破对手立即获胜；超时比较剩余装甲，相同则平局。
- 能量盾可抵挡正面 80% 伤害，持续消耗盾能，脱防后自动恢复。
- AI 会追击、跳跃、开火和格挡。

| 操作 | P1 | P2 |
| --- | --- | --- |
| 移动 | A / D | ← / → |
| 跳跃 | W | ↑ |
| 攻击 | F | K |
| 格挡 | G | L |
| 暂停 | P / Esc | P / Esc |

## 代码结构

- `index.html`：页面、模式选择、HUD 外框、结算与触屏控制。
- `style.css`：工业像素风界面、响应式布局、CRT 扫描线。
- `game.js`：状态机、输入、物理、战斗、AI、粒子、Canvas 渲染与 Web Audio 音效。
- `README.md`：玩法与实现说明。

核心流程为 `title → countdown → playing → over`，支持 `paused`。战斗由 `updateMech`、`fire`、`damage` 驱动；画面由 `drawBackground`、`drawMech`、`drawProjectiles`、`drawEffects`、`drawHUD` 分层绘制。

## 素材方案

当前素材全部由代码生成：矩形像素机甲、分层工厂背景、矩形弹道与粒子、Canvas HUD、振荡器合成音效。后续可替换为 16×24 / 32×32 精灵图、480×270 背景图、8-bit 音效文件，无需改变现有战斗接口。

## 验证

`node --check game.js` 通过；可控时钟逻辑测试覆盖移动、跳跃、命中、格挡、充能、暂停、击破与超时平局。
