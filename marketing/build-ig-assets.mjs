// 인스타 카드 밑판 JPEG 만들기 (템플릿이 바뀔 때만).
// 준비: npm i --no-save @resvg/resvg-wasm@2.6.2 @jsquash/jpeg@1.6.0
// 실행: node marketing/build-ig-assets.mjs <배경.png> <송글손글.ttf> <마지막장.png>
// 배경 = 피그마 261:337, 마지막장 = 261:367 (1080x1350 PNG로 내보낸 것)
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const require = createRequire(join(process.cwd(), 'x.js'));
const { initWasm, Resvg } = require('@resvg/resvg-wasm');
const jpeg = await import(require.resolve('@jsquash/jpeg/encode.js'));
const out = join(import.meta.dirname, 'ig-assets');
const [bg, script, end] = process.argv.slice(2).map((f) => readFileSync(f));
await initWasm(readFileSync(join(out, 'resvg-2.6.2.wasm')));
await jpeg.init(await WebAssembly.compile(readFileSync(join(out, 'mozjpeg-1.6.0.wasm'))));

const img = (b) => `<image width="1080" height="1350" xlink:href="data:image/png;base64,${b.toString('base64')}"/>`;
const title = (s, x) =>
  `<text x="${x}" y="${process.env.TITLE_Y ?? 222.6}" font-family="GriunXHangeul Songle songeul heullim" font-size="64" letter-spacing="-1.28" fill="#413836" fill-opacity=".9" text-anchor="middle">${s}</text>`;
const card = (fill, deg) => `<rect x="120" y="310" width="840" height="840" rx="100" fill="${fill}"${deg ? ` transform="rotate(${deg} 540 730)"` : ''}/>`;
const pages = {
  'base-bottle.jpg': img(bg) + title('Today’s Bottle', 540),
  'base-her.jpg': img(bg) + title('Her Comment', 540.5) + card('#f8f9fa', 5) + card('#ffffff', 0),
  'base-his.jpg': img(bg) + title('His Comment', 540.5) + card('#ffffff', -5) + card('#f8f9fa', 0),
  'end.jpg': img(end),
};
for (const [name, body] of Object.entries(pages)) {
  const r = new Resvg(
    `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="1080" height="1350">${body}</svg>`,
    { font: { fontBuffers: [script] } },
  ).render();
  const data = await jpeg.default({ data: new Uint8ClampedArray(r.pixels), width: 1080, height: 1350 }, { quality: 95 });
  writeFileSync(join(out, name), Buffer.from(data));
  console.log(name, data.byteLength);
}
