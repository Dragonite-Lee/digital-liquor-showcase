// 인스타 카드(1080x1350)의 글자 배치와 SVG. 수치는 피그마 "Templete" 섹션(261:421) 그대로다.
// 제목·종이·코멘트 상자는 바뀌지 않으므로 밑판 JPEG(marketing/ig-assets)에 미리 그려 두고, 여기서는 바뀌는 것만 얹는다.
import { WIDTHS as widths } from './widths.ts';

export const W = 1080;
export const H = 1350;
const INK = '#413836';
const CREAM = '#fef4e7';
const FONT = '신야르체 B';
// hhea 기준 줄 상자: 위 0.810, 아래 0.261
const ASC = 0.81;
const DESC = 0.261;

const isHangul = (ch: string) => ch >= '가' && ch <= '힣';

/** 폰트에 없는 글자(이모지 등)를 뺀다. 악센트 문자는 기본 글자로 바꾼다 (é → e). */
export function printable(text: string): string {
  let out = '';
  for (const ch of text.normalize('NFC').replace(/\r/g, '').replace(/\t/g, ' ')) {
    if (ch === '\n' || isHangul(ch) || ch in widths) out += ch;
    else {
      const base = ch.normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
      if (base !== ch && [...base].every((c) => c in widths)) out += base;
    }
  }
  return out.replace(/ {2,}/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

export function measure(text: string, size: number): number {
  let units = 0;
  for (const ch of text) units += isHangul(ch) ? 565 : (widths[ch] ?? 565);
  return (units / 1000) * size;
}

/** 사용자가 넣은 줄바꿈은 지키고, 넘치는 줄은 띄어쓰기에서 접는다. 한 단어가 줄보다 길면 글자에서 접는다. */
export function wrap(text: string, size: number, max: number): string[] {
  const lines: string[] = [];
  for (const para of text.split('\n')) {
    let line = '';
    for (let word of para.split(' ')) {
      const next = line ? `${line} ${word}` : word;
      if (measure(next, size) <= max) {
        line = next;
        continue;
      }
      if (line) lines.push(line);
      while (measure(word, size) > max) {
        const chars = [...word];
        let n = chars.length;
        while (n > 1 && measure(chars.slice(0, n).join(''), size) > max) n--;
        lines.push(chars.slice(0, n).join(''));
        word = chars.slice(n).join('');
      }
      line = word;
    }
    lines.push(line);
  }
  return lines;
}

const BOX = 680;
const LEADING = 1.65;
const SIZES = [64, 60, 56, 52, 48];

/** 코멘트 상자(680x680)에 들어가는 가장 큰 글자 크기. 48px로도 넘치면 null */
export function fitComment(raw: string): { size: number; lines: string[] } | null {
  const text = printable(raw);
  if (!text) return null;
  for (const size of SIZES) {
    const lines = wrap(text, size, BOX);
    if (lines.length * size * LEADING <= BOX) return { size, lines };
  }
  return null;
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** 줄 상자의 위쪽 y → 글자 기준선 */
const baseline = (top: number, size: number, leading: number) => top + (size * leading - (ASC + DESC) * size) / 2 + ASC * size;

const text = (s: string, x: number, y: number, size: number, fill: string, anchor: 'start' | 'middle') =>
  `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" font-family="${FONT}" font-size="${size}" fill="${fill}" text-anchor="${anchor}">${esc(s)}</text>`;

const page = (base: string, body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><image width="${W}" height="${H}" xlink:href="${base}"/>${body}</svg>`;

export function commentSvg(base: string, comment: string): string {
  const fit = fitComment(comment);
  if (!fit) throw new Error('comment does not fit');
  const body = fit.lines
    .map((l, i) => (l ? text(l, 200, baseline(390 + i * fit.size * LEADING, fit.size, LEADING), fit.size, INK, 'start') : ''))
    .join('');
  return page(base, body);
}

/** 그림에서 병이 차지하는 자리(원본 픽셀)와 바탕 밝기(0~1) */
export type ArtBox = { width: number; height: number; x: number; y: number; w: number; h: number; paper: number };

/** 축소한 RGBA에서 흰 바탕이 아닌 영역을 찾는다 */
export function findBottle(px: Uint8Array, w: number, h: number, width: number, height: number): ArtBox {
  const lum = (i: number) => Math.min(px[i * 4], px[i * 4 + 1], px[i * 4 + 2]);
  // 테두리 픽셀의 중앙값 = 바탕
  const edge: number[] = [];
  for (let x = 0; x < w; x++) edge.push(lum(x), lum((h - 1) * w + x));
  for (let y = 0; y < h; y++) edge.push(lum(y * w), lum(y * w + w - 1));
  edge.sort((a, b) => a - b);
  const paper = edge[edge.length >> 1];
  // 이어진 덩어리로 나눈다. 모델이 모서리에 남긴 얼룩까지 병으로 치면 병이 한쪽으로 밀린다.
  const seen = new Uint8Array(w * h);
  const parts: { n: number; x0: number; y0: number; x1: number; y1: number }[] = [];
  for (let start = 0; start < w * h; start++) {
    if (seen[start] || lum(start) >= paper - 22) continue;
    const part = { n: 0, x0: w, y0: h, x1: -1, y1: -1 };
    const stack = [start];
    seen[start] = 1;
    while (stack.length) {
      const i = stack.pop()!;
      const x = i % w, y = (i - x) / w;
      part.n++;
      part.x0 = Math.min(part.x0, x); part.x1 = Math.max(part.x1, x);
      part.y0 = Math.min(part.y0, y); part.y1 = Math.max(part.y1, y);
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx, ny = y + dy, j = ny * w + nx;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h || seen[j] || lum(j) >= paper - 22) continue;
        seen[j] = 1;
        stack.push(j);
      }
    }
    parts.push(part);
  }
  // 가장 큰 덩어리가 병. 밝은 띠 때문에 끊긴 뚜껑·바닥처럼 같은 세로줄에 있거나 충분히 큰 조각만 더한다.
  const main = parts.reduce((m, q) => (q.n > m.n ? q : m), { n: 0, x0: w, y0: h, x1: -1, y1: -1 });
  let { x0, y0, x1, y1 } = main;
  for (const q of parts) {
    const inside = q.x0 >= main.x0 && q.x1 <= main.x1 && q.n >= main.n * 0.004;
    if (!inside && q.n < main.n * 0.08) continue;
    x0 = Math.min(x0, q.x0); x1 = Math.max(x1, q.x1);
    y0 = Math.min(y0, q.y0); y1 = Math.max(y1, q.y1);
  }
  if (x1 < x0 || y1 < y0) { x0 = 0; y0 = 0; x1 = w - 1; y1 = h - 1; }
  const k = width / w;
  return { width, height, x: x0 * k, y: y0 * k, w: (x1 - x0 + 1) * k, h: (y1 - y0 + 1) * k, paper: paper / 255 };
}

/** art는 shrinkArt가 만든 그림 (병만, 흰 바탕) */
export function bottleSvg(base: string, art: string, box: ArtBox, name: string, country: string): string {
  // 피그마 그림 자리의 가운데 (540, 626). 병 둘레만 남기고 잘라서 바깥 얼룩을 없앤다.
  const scale = Math.min(460 / box.w, 610 / box.h);
  const [w, h] = [box.w * scale, box.h * scale];
  const [left, top] = [540 - w / 2, 626 - h / 2];
  const pad = Math.max(w, h) * 0.02;
  const f = (n: number) => n.toFixed(1);
  const label = printable(country).toUpperCase();
  const pill = measure(label, 40) + 80;
  const title = printable(name).replace(/\n/g, ' ');
  let size = 80;
  while (size > 44 && measure(title, size) > 960) size -= 4;
  return page(
    base,
    // 흰 바탕은 곱하기로 종이에 스며들게 한다
    `<defs><clipPath id="c"><rect x="${f(left - pad)}" y="${f(top - pad)}" width="${f(w + pad * 2)}" height="${f(h + pad * 2)}"/></clipPath></defs>` +
      `<g style="mix-blend-mode:multiply" clip-path="url(#c)"><image x="${f(left - box.x * scale)}" y="${f(top - box.y * scale)}" width="${f(box.width * scale)}" height="${f(box.height * scale)}" preserveAspectRatio="none" xlink:href="${art}"/></g>` +
      (label ? `<rect x="${(540 - pill / 2).toFixed(1)}" y="1018" width="${pill.toFixed(1)}" height="56" rx="28" fill="${INK}"/>${text(label, 540, baseline(1022, 40, 1.2), 40, CREAM, 'middle')}` : '') +
      text(title, 540, baseline(1094 + (96 - size * 1.2) / 2, size, 1.2), size, INK, 'middle'),
  );
}
