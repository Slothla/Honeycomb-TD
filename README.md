# Honeycomb TD

3D 六边形塔防。选人、站位、每波之间三选一，然后看她们自己打。一晚五波，三四分钟，能两倍四倍速，也能直接跳过。

单独打开就能玩，进度存在浏览器里。也能嵌进酒馆角色卡：卡递名单过来，打完交一张战报回去。

## 怎么玩到

- **网页版**：仓库 Settings → Pages → Source 选 Deploy from a branch → Branch 选 `main` 和 `/ (root)` → Save。过一两分钟打开 `https://slothla.github.io/Honeycomb-TD/`。
- **不联网**：下载 `dist/honeycomb-td.html`，双击就开。直接双击 `index.html` 是打不开的，浏览器不让本地网页这样读脚本。

路有两三格宽，影子散成几排走。影子撞上人就停下来打她，她挡满了，多出来的从旁边挤过去。疾影和隐影会绕路，绕不开才打。站位的时候看箭头：变淡的是这一排被拦住了，紫色的是会绕路的从哪儿绕。核心门口那几格颜色不一样，不能站人。

操作：点一个人，再点亮起来的格子，或者直接拖上去。拖空地转视角，滚轮或双指缩放，右键拖是平移。打的时候空格暂停，1、2、3 换倍速。

## 想改东西看哪里

| 想改 | 文件 |
|---|---|
| 兵种的强弱、技能时间、立绘要点 | `src/classes.js` |
| 影子 | `src/foes.js` |
| 三选一、特质、装备、指挥席 | `src/effects.js` |
| 地图 | `src/maps.js`，每排影子写一串折点，路和高台自己长。几排并着走就是宽路，挤进同一格就是窄口 |
| 每晚来多少 | `src/waves.js` |
| 一晚比一晚难多少 | `src/battle.js` 里的 `TOUGH` |
| 升级、掉落、休养 | `src/save.js` |
| 单机版的人物名单 | `src/people.js` 里的 `DEMO` |
| 颜色 | `style.css` 开头，和 `src/view.js` 里的 `LOOK` |

改完数字跑一下 `node tools/balance.mjs`，机器人会从第一晚一路打下去，告诉你每一晚的胜率。

## 立绘怎么接

名单里给每个人加一个 `脸`，填图片地址，立牌会自动换成那张图。用透明底的 PNG 或 WebP，站姿全身或半身都行。没填就是字母牌。

每个兵种的立绘该画什么，看 [兵种表](docs/兵种表.md) 最后一列。

## 接进卡里

看 [接口](docs/接口.md)。能直接参考的例子是 `demo/host.html`，它假装自己是一张卡。

## 文件

```
index.html style.css   网页
src/                   规则和界面，网页直接读这里，不用编译
  battle.js night.js   战斗和一晚的流程，不碰画面
  view.js app.js       3D 画面和界面
vendor/three.js        3D 库 three.js 0.188，MIT 许可，只留了用到的部分
dist/auto.js           只有规则，卡里“跳过”用
dist/honeycomb-td.html 单文件版
tests/ tools/          测试、数值体检、生成文档、打包
```
