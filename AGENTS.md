# 给来干活的 AI

- 作者不写代码。注释、文档、界面文字都用大白话中文。
- 规则和画面分开：`src/battle.js`、`src/night.js` 不准碰 DOM、真实时间和 `Math.random()`。随机一律用 `src/rng.js`。同一个种子必须打出同一场，看完和跳过的结果必须一样，测试会查。
- `index.html` 直接读 `src/`，不用编译，不要引入框架。推上去之前跑一次 `node tools/build.mjs`：它给 `index.html` 换版本号（不换，手机刷新后会新旧文件混着用），也更新 `dist/`。这两样不要手改。
- 改了 `src/classes.js`、`foes.js`、`effects.js`，跑 `node tools/docs.mjs` 更新兵种表，再跑 `node tools/balance.mjs` 看难度曲线。自动模式的胜率应该前十晚接近全胜，三十晚左右七成上下。一晚一倍速三到四分钟。
- 交活前跑 `node --test tests/*.test.mjs`。浏览器测试一律用无头模式，不要弹窗口。
- 没有角色会死，断线只是休养。全员成年。仓库公开，不放卡的文案和成人内容。
- 名字、造型、界面都用自己的，不要照搬别的游戏。
