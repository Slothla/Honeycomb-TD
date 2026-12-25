// 打包。平时用不着：网页直接读 src/。只有两种情况要跑：
//   改了规则，要更新卡里“跳过”用的 dist/auto.js
//   想要一个双击就能开的单文件 dist/honeycomb-td.html
// 需要联网（npx 会临时下载 esbuild）：node tools/build.mjs
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
const root = new URL('..', import.meta.url).pathname, read = f => readFileSync(root + f, 'utf8');
mkdirSync(root + 'dist', { recursive: true });
const run = (...a) => execFileSync(process.env.ESBUILD ?? 'npx', process.env.ESBUILD ? a : ['--yes', 'esbuild@0.25', ...a], { cwd: root, maxBuffer: 1 << 26 }).toString();
const { version } = JSON.parse(read('package.json'));
const engine = run('src/engine.js', '--bundle', '--format=iife', '--global-name=HoneycombAuto', '--minify', '--charset=utf8', '--legal-comments=none');
writeFileSync(root + 'dist/auto.js', `/* Honeycomb TD ${version}，只有规则没有画面。用法：HoneycombAuto.auto(开局数据) 直接返回战报 */\n${engine}`);
const app = run('src/app.js', '--bundle', '--format=iife', '--minify', '--charset=utf8', '--legal-comments=inline').replaceAll('</script', '<\\/script');
let html = read('index.html');
const swap = (a, b) => { if (!html.includes(a)) throw Error('index.html 里找不到 ' + a); html = html.replace(a, () => b); };
swap('<link rel="stylesheet" href="style.css">', `<style>\n${read('style.css')}</style>`);
swap('<script type="module" src="src/app.js"></script>', `<script>\n${app}</script>`);
writeFileSync(root + 'dist/honeycomb-td.html', html);
console.log(`dist/auto.js ${(engine.length / 1024).toFixed(0)} KB，dist/honeycomb-td.html ${(html.length / 1024).toFixed(0)} KB`);
