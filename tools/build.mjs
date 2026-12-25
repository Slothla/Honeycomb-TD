// 打包。网页直接读 src/，不跑也能玩，但是推上去之前最好跑一次，它干三件事：
//   给 index.html 换版本号，免得刷新以后浏览器还拿着十分钟前的旧文件，新旧混着用
//   更新卡里“跳过”用的 dist/auto.js
//   更新双击就能开的单文件 dist/honeycomb-td.html
// 需要联网（npx 会临时下载 esbuild）：node tools/build.mjs
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
const root = new URL('..', import.meta.url).pathname, read = f => readFileSync(root + f, 'utf8');
mkdirSync(root + 'dist', { recursive: true });
const run = (...a) => execFileSync(process.env.ESBUILD ?? 'npx', process.env.ESBUILD ? a : ['--yes', 'esbuild@0.25', ...a], { cwd: root, maxBuffer: 1 << 26 }).toString();
const { version } = JSON.parse(read('package.json'));

const files = ['style.css', 'vendor/three.js', ...readdirSync(root + 'src').sort().map(f => 'src/' + f)], tag = createHash('sha1').update(files.map(read).join('\n')).digest('hex').slice(0, 8);
const put = (text, find, to) => { if (!find.test(text)) throw Error('index.html 里找不到 ' + find); return text.replace(find, () => to); };
let page = read('index.html');
page = put(page, /<script type="importmap">.*?<\/script>/s, `<script type="importmap">${JSON.stringify({ imports: Object.fromEntries(files.filter(f => f.endsWith('.js')).map(f => ['./' + f, `./${f}?v=${tag}`])) })}</script>`);
page = put(page, /href="style\.css[^"]*"/, `href="style.css?v=${tag}"`); page = put(page, /src="src\/app\.js[^"]*"/, `src="src/app.js?v=${tag}"`);
writeFileSync(root + 'index.html', page);

const engine = run('src/engine.js', '--bundle', '--format=iife', '--global-name=HoneycombAuto', '--minify', '--charset=utf8', '--legal-comments=none');
writeFileSync(root + 'dist/auto.js', `/* Honeycomb TD ${version}，只有规则没有画面。用法：HoneycombAuto.auto(开局数据) 直接返回战报 */\n${engine}`);
const app = run('src/app.js', '--bundle', '--format=iife', '--minify', '--charset=utf8', '--legal-comments=inline').replaceAll('</script', '<\\/script');
let html = put(page, /<script type="importmap">.*?<\/script>\n/s, '');
html = put(html, /<link rel="stylesheet"[^>]*>/, `<style>\n${read('style.css')}</style>`);
html = put(html, /<script type="module"[^>]*><\/script>/, `<script>\n${app}</script>`);
writeFileSync(root + 'dist/honeycomb-td.html', html);
console.log(`版本 ${tag}，dist/auto.js ${(engine.length / 1024).toFixed(0)} KB，dist/honeycomb-td.html ${(html.length / 1024).toFixed(0)} KB`);
