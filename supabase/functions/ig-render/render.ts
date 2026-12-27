// SVG → JPEG. wasm과 폰트는 저장소(ig 버킷 assets/)에서 한 번만 받아 둔다.
import { initWasm, Resvg } from 'npm:@resvg/resvg-wasm@2.6.2';
import encode, { init as initJpeg } from 'npm:@jsquash/jpeg@1.6.0/encode.js';

import { bytesToBase64 } from '../_shared/http.ts';
import { type ArtBox, findBottle } from './card.ts';

export type Load = (name: string) => Promise<Uint8Array<ArrayBuffer>>;

let ready: Promise<Uint8Array> | null = null;

/** 준비하고 폰트를 돌려준다 */
export function prepare(load: Load): Promise<Uint8Array> {
  ready ??= (async () => {
    const [resvg, jpeg, font] = await Promise.all([load('resvg-2.6.2.wasm'), load('mozjpeg-1.6.0.wasm'), load('shinyareu-b.ttf')]);
    await initWasm(resvg);
    await initJpeg(await WebAssembly.compile(jpeg));
    return font;
  })().catch((e) => {
    ready = null;
    throw e;
  });
  return ready;
}

export function dataUrl(bytes: Uint8Array): string {
  const mime = bytes[0] === 0x89 ? 'image/png' : bytes[0] === 0x52 ? 'image/webp' : 'image/jpeg';
  return `data:${mime};base64,${bytesToBase64(bytes)}`;
}

/** PNG·JPEG 머리글에서 크기를 읽는다 */
export function imageSize(b: Uint8Array): { width: number; height: number } {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  if (b[0] === 0x89) return { width: v.getUint32(16), height: v.getUint32(20) };
  if (b[0] === 0xff && b[1] === 0xd8) {
    for (let i = 2; i + 9 < b.length; ) {
      if (b[i] !== 0xff) { i++; continue; }
      const m = b[i + 1];
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { height: v.getUint16(i + 5), width: v.getUint16(i + 7) };
      if (m === 0xff) { i++; continue; }
      i += m === 0x01 || (m >= 0xd0 && m <= 0xd9) ? 2 : 2 + v.getUint16(i + 2);
    }
  }
  throw new Error('unsupported image');
}

export function locate(art: Uint8Array, url: string): ArtBox {
  const { width, height } = imageSize(art);
  const w = 160;
  const h = Math.round((height / width) * w);
  const r = new Resvg(
    `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${w}" height="${h}"><rect width="${w}" height="${h}" fill="#fff"/><image width="${w}" height="${h}" preserveAspectRatio="none" xlink:href="${url}"/></svg>`,
  );
  const img = r.render();
  const box = findBottle(img.pixels, img.width, img.height, width, height);
  img.free();
  r.free();
  return box;
}

/** white: 이 밝기(0~255)부터 순백으로 끌어올린다 */
export async function toJpeg(svg: string, font: Uint8Array, white = 255): Promise<Uint8Array<ArrayBuffer>> {
  const r = new Resvg(svg, { font: { fontBuffers: [font], defaultFontFamily: '신야르체 B' } });
  const img = r.render();
  const { width, height } = img;
  const data = new Uint8ClampedArray(img.pixels);
  img.free();
  r.free();
  if (white < 255) {
    const lut = Uint8ClampedArray.from({ length: 256 }, (_, v) => (v * 255) / white);
    for (let i = 0; i < data.length; i++) if ((i & 3) !== 3) data[i] = lut[data[i]];
  }
  // 4:2:0 기본값, trellis 없이 빠르게
  // deno-lint-ignore no-explicit-any
  return new Uint8Array(await encode({ data, width, height } as any, { quality: 92, trellis_multipass: false, optimize_coding: true, progressive: false }));
}

/** 모델이 준 큰 그림을 카드에 쓸 크기의 JPEG로 줄인다 (병 자리만 잘라서). CPU 한도 때문에 카드 그리기와 나눠 돌린다. */
export async function shrinkArt(art: Uint8Array, font: Uint8Array): Promise<Uint8Array<ArrayBuffer>> {
  const url = dataUrl(art);
  const box = locate(art, url);
  const pad = Math.round(Math.max(box.w, box.h) * 0.02);
  const scale = Math.min(460 / box.w, 610 / box.h);
  const w = Math.round((box.w + pad * 2) * scale);
  const h = Math.round((box.h + pad * 2) * scale);
  return toJpeg(
    `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${w}" height="${h}">` +
      `<rect width="${w}" height="${h}" fill="#fff"/><image x="${((pad - box.x) * scale).toFixed(1)}" y="${((pad - box.y) * scale).toFixed(1)}" width="${(box.width * scale).toFixed(1)}" height="${(box.height * scale).toFixed(1)}" preserveAspectRatio="none" xlink:href="${url}"/></svg>`,
    font,
    // 모델의 흰 바탕은 살짝 회색일 때가 있다. 그대로 두면 종이 위에 네모 자국이 남는다.
    Math.max(204, Math.round(box.paper * 255) - 4),
  );
}
