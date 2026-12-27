// 사진이 없을 때 모델에 건네는 라벨 없는 병 밑그림. 모양만 참고하게 단순하게 그린다.
const SHAPES = {
  // 보르도형 와인병
  wine: { d: 'M286 90 h68 v250 c0 70 62 80 62 170 v400 q0 30 -30 30 h-132 q-30 0 -30 -30 v-400 c0 -90 62 -100 62 -170 z', glass: '#24382a', cap: [280, 70, 80, 150, '#6d1f2a'], label: [238, 560, 164, 210] },
  // 어깨가 둥근 증류주병
  spirit: { d: 'M280 110 h80 v150 c0 50 96 50 96 130 v510 q0 40 -40 40 h-192 q-40 0 -40 -40 v-510 c0 -80 96 -80 96 -130 z', glass: '#c98a3c', cap: [272, 60, 96, 90, '#3b2a22'], label: [206, 500, 228, 260] },
} as const;

export type Shape = keyof typeof SHAPES;

export function shapeSvg(id: string): string {
  const s = SHAPES[id as Shape] ?? SHAPES.spirit;
  const [cx, cy, cw, ch, cf] = s.cap;
  const [lx, ly, lw, lh] = s.label;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="1000"><rect width="640" height="1000" fill="#fff"/><path d="${s.d}" fill="${s.glass}"/><path d="M232 470 q-14 200 0 420" stroke="#fff" stroke-opacity=".35" stroke-width="12" fill="none"/><rect x="${cx}" y="${cy}" width="${cw}" height="${ch}" rx="8" fill="${cf}"/><rect x="${lx}" y="${ly}" width="${lw}" height="${lh}" rx="6" fill="#f3e6cc"/></svg>`;
}
