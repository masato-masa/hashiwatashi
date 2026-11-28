// 盤の部品の絵。コード製の SVG（ChatGPT の画像生成につながらなかったため）。
// 盤の座標は 1 マス = U（100）。島は格子点の中心に置く。

export const U = 100;

/** 橋 1 本ぶん（本数 n = 1 or 2）。板を渡した木の橋。x1,y1 → x2,y2 は島の中心。 */
export function bridgeSvg(k: number, x1: number, y1: number, x2: number, y2: number, n: number, cls = ''): string {
  const horiz = y1 === y2;
  const offs = n === 2 ? [-9, 9] : [0];
  const w = n === 2 ? 9 : 12;
  const lines = offs
    .map((o) => {
      const [ax, ay, bx, by] = horiz ? [x1, y1 + o, x2, y2 + o] : [x1 + o, y1, x2 + o, y2];
      return (
        `<line x1="${ax}" y1="${ay}" x2="${bx}" y2="${by}" stroke="#7a5230" stroke-width="${w + 3}" stroke-linecap="butt"/>` +
        `<line x1="${ax}" y1="${ay}" x2="${bx}" y2="${by}" stroke="#d2a468" stroke-width="${w}" stroke-linecap="butt"/>` +
        `<line x1="${ax}" y1="${ay}" x2="${bx}" y2="${by}" stroke="#9c6b3d" stroke-width="${w}" stroke-dasharray="2.5 9.5" stroke-dashoffset="-1"/>`
      );
    })
    .join('');
  return `<g class="br ${horiz ? 'h' : 'v'} ${cls}" data-k="${k}">${lines}</g>`;
}

export type IslandMode = 'idle' | 'done' | 'bad' | 'lit';

/** 島。数字つき。mode で色が変わる。 */
export function islandSvg(i: number, cx: number, cy: number, n: number, mode: IslandMode, extra = '', sc = 1): string {
  const fill = mode === 'bad' ? '#ffd9d4' : mode === 'lit' ? '#ffe9a0' : mode === 'done' ? '#bfe6b4' : '#f8ecc8';
  const edge = mode === 'bad' ? '#d9453c' : mode === 'lit' ? '#f0b83a' : mode === 'done' ? '#62b36a' : '#d7bf88';
  const ink = mode === 'bad' ? '#b3261e' : mode === 'lit' ? '#8a5a12' : mode === 'done' ? '#255f35' : '#6b4a3a';
  const halo =
    mode === 'lit' ? `<circle class="halo" cx="0" cy="0" r="54" fill="#ffe28a" opacity="0.55"/>` : '';
  return (
    `<g class="isl ${mode} ${extra}" data-i="${i}" transform="translate(${cx} ${cy})${sc === 1 ? '' : ` scale(${sc})`}">` +
    `<g class="isl-in">` +
    halo +
    `<ellipse cx="0" cy="9" rx="37" ry="32" fill="#1c4a66" opacity="0.18"/>` +
    `<circle class="isl-body" cx="0" cy="0" r="34" fill="${fill}" stroke="${edge}" stroke-width="${mode === 'bad' ? 6 : 4.5}"/>` +
    `<circle cx="-11" cy="-12" r="6" fill="#fff" opacity="0.45"/>` +
    `<text x="0" y="1" text-anchor="middle" dominant-baseline="central" font-size="${n >= 10 ? 34 : 42}" font-weight="800" fill="${ink}" font-family="'Open Sans', system-ui, sans-serif">${n}</text>` +
    `</g></g>`
  );
}

/** ホームの絵: 島 4 つと、それをつなぐ橋。 */
export function heroSvg(): string {
  const pts = [
    [60, 140, 3],
    [190, 140, 4],
    [190, 50, 2],
    [320, 140, 1],
  ] as const;
  const br =
    bridgeSvg(0, 60, 140, 190, 140, 2) +
    bridgeSvg(1, 190, 140, 190, 50, 1) +
    bridgeSvg(2, 190, 140, 320, 140, 1);
  const isl = pts.map(([x, y, n], i) => islandSvg(i, x, y, n, i % 2 ? 'done' : 'idle')).join('');
  return `<svg class="hero-svg" viewBox="0 0 380 200" aria-hidden="true" focusable="false">
    <path d="M0 176 q24 -9 48 0 t48 0 t48 0 t48 0 t48 0 t48 0 t48 0 t48 0 V200 H0 Z" fill="#ffffff" opacity="0.28"/>
    <path d="M0 188 q24 -8 48 0 t48 0 t48 0 t48 0 t48 0 t48 0 t48 0 t48 0 V200 H0 Z" fill="#ffffff" opacity="0.2"/>
    ${br}${isl}</svg>`;
}

/** アプリアイコンの絵（scripts/build-icons.mjs が使う）。100x100。 */
export const iconBody = (): string =>
  bridgeSvg(0, 26, 54, 74, 54, 2) +
  bridgeSvg(1, 74, 54, 74, 22, 1) +
  islandSvg(0, 26, 54, 3, 'idle').replace(/font-size="\d+"/, 'font-size="46"') +
  islandSvg(1, 74, 54, 3, 'done') +
  islandSvg(2, 74, 22, 1, 'idle');
