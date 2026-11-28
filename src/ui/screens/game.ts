import { analyze, buildPuzzle, cycle, edgeBetween, solutionOf } from '../../engine.ts';
import type { Analysis } from '../../engine.ts';
import { getLevel, nextLevelId, starsFor } from '../../levels.ts';
import { hintFor } from '../../solver.ts';
import { iconBack, iconGear, iconHelp, iconHint, iconReset, iconUndo } from '../icons.ts';
import { openHelpSheet, openSettingsSheet } from '../sheets.ts';
import { sfx } from '../sfx.ts';
import { bridgeSvg, islandSvg, U } from '../sprites.ts';
import type { IslandMode } from '../sprites.ts';
import type { Deps } from '../types.ts';

/** ドラッグとタップを分ける距離（px） */
const DRAG_PX = 7;
/** 島を指で押せる半径（盤の 1 マスに対する割合）。見た目の島より広く取り、44px 以上の的にする。 */
const HIT = 0.8;

/** はじめの数面だけ、盤の下に 1 行の手引きを出す。 */
const TUTORIAL: Record<string, string> = {
  '1-1': '島から 島へ ドラッグ。数字ぶんだけ 橋を かけよう',
  '1-2': 'もう 1 回で 2 本。3 回目で 消える（2 つの島を 順にタップでも OK）',
  '1-3': 'ぜんぶの島が 1 つに つながれば クリア',
  '1-5': '橋は 交差できない。島は とびこえない',
  '2-1': '数字が 大きい島は、行ける先を よく 数えてみよう',
  '3-1': '全部がつながる前に 輪が とじる橋は かけられない',
};

export function renderGame(root: HTMLElement, levelId: string, deps: Deps): () => void {
  const def = getLevel(levelId);
  if (!def) {
    deps.go({ screen: 'home' });
    return () => {};
  }
  const level = def;
  const p = buildPuzzle(level);
  const sol = solutionOf(p, level);
  const { w, h } = p;
  const N = p.n.length;
  const next = nextLevelId(level.id);

  let cnt: Uint8Array = new Uint8Array(p.edges.length);
  let history: Uint8Array[] = [];
  let hints = 0;
  let sel = -1;
  let cleared = false;
  let disposed = false;
  let hintMsg = '';
  let hintEdge = -1;
  let hintFocus: number[] = [];
  let hintWrong = false;
  let flashMsg = '';
  let lit = new Set<number>();
  let an: Analysis = analyze(p, cnt);
  const timers = new Set<number>();
  const later = (fn: () => void, ms: number): number => {
    const id = window.setTimeout(() => {
      timers.delete(id);
      fn();
    }, ms);
    timers.add(id);
    return id;
  };
  const cx = (i: number): number => (p.x[i]! + 0.5) * U;
  const cy = (i: number): number => (p.y[i]! + 0.5) * U;

  let dots = '';
  const isIsl = new Set(level.isl.map(([x, y]) => y * w + x));
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if (!isIsl.has(y * w + x)) dots += `<circle cx="${(x + 0.5) * U}" cy="${(y + 0.5) * U}" r="4" fill="#fff" opacity="0.38"/>`;

  root.innerHTML = `
    <div class="app app-game game-screen">
      <header class="header">
        <div class="header-row">
          <div class="header-left"><button class="icon-btn back-btn" type="button" aria-label="もどる">${iconBack()}</button></div>
          <h1 class="title">${level.id}</h1>
          <div class="header-actions">
            <button class="icon-btn help-btn" type="button" aria-label="あそびかた">${iconHelp()}</button>
            <button class="icon-btn settings-btn" type="button" aria-label="設定">${iconGear()}</button>
          </div>
        </div>
        <div class="status-bar">
          <span class="stat"><span class="stat-label">橋</span><span class="stat-num placed">0</span><span class="stat-label">/ ${p.total}</span></span>
          <span class="stat"><span class="stat-label">ヒント</span><span class="stat-num hintn">0</span></span>
        </div>
      </header>
      <div class="board-wrap">
        <div class="board" style="--cols:${w};--rows:${h}">
          <svg class="sea" viewBox="0 0 ${w * U} ${h * U}" aria-label="盤">
            <g class="dots">${dots}</g>
            <g class="bridges"></g>
            <g class="ghost"></g>
            <g class="preview"></g>
            <g class="islands"></g>
          </svg>
        </div>
        <p class="msg-line" aria-live="polite"></p>
      </div>
      <footer class="footer">
        <button class="tool undo-btn" type="button" aria-label="もどす" disabled>${iconUndo()}</button>
        <button class="tool retry-btn" type="button" aria-label="やりなおし">${iconReset()}</button>
        <button class="tool hint-btn" type="button" aria-label="ヒント">${iconHint()}</button>
      </footer>
      <div class="overlay game-message" hidden>
        <div class="sheet message-card">
          <p class="message-title">できた!</p>
          <div class="stars"></div>
          <p class="message-sub"></p>
          <div class="message-buttons">
            <button class="sheet-btn next-btn" type="button">つぎへ</button>
            <button class="sheet-btn quiet again-btn" type="button">もういちど</button>
            <button class="sheet-btn quiet select-btn" type="button">ステージせんたく</button>
          </div>
        </div>
      </div>
    </div>`;

  const q = <T extends HTMLElement | SVGElement>(sel: string): T => root.querySelector<T>(sel)!;
  const boardEl = q<HTMLElement>('.board');
  const svgEl = q<SVGSVGElement>('.sea');
  const gBridges = q<SVGGElement>('.bridges');
  const gIslands = q<SVGGElement>('.islands');
  const gGhost = q<SVGGElement>('.ghost');
  const gPreview = q<SVGGElement>('.preview');
  const msgEl = q<HTMLElement>('.msg-line');
  const placedEl = q<HTMLElement>('.placed');
  const hintnEl = q<HTMLElement>('.hintn');
  const undoBtn = q<HTMLButtonElement>('.undo-btn');
  const msg = q<HTMLElement>('.game-message');
  if (!next) q('.next-btn').setAttribute('hidden', '');

  const modeOf = (i: number): IslandMode => (lit.has(i) ? 'lit' : an.bad[i] ? 'bad' : an.done[i] ? 'done' : 'idle');

  // ---- 描画 ----
  function drawBridges(): void {
    gBridges.innerHTML = p.edges
      .map((e, k) => (cnt[k]! > 0 ? bridgeSvg(k, cx(e.a), cy(e.a), cx(e.b), cy(e.b), cnt[k]!) : ''))
      .join('');
  }
  let hover = -1;
  function drawIslands(): void {
    gIslands.innerHTML = p.n
      .map((n, i) => {
        const ex = [i === sel ? 'sel' : '', hintFocus.includes(i) ? 'focus' : '', i === hover ? 'hover' : '', hintWrong && hintFocus.includes(i) ? 'wrong' : '']
          .filter(Boolean)
          .join(' ');
        return islandSvg(i, cx(i), cy(i), n, modeOf(i), ex);
      })
      .join('');
  }
  function drawGhost(): void {
    if (hintEdge < 0) {
      gGhost.innerHTML = '';
      return;
    }
    const e = p.edges[hintEdge]!;
    gGhost.innerHTML = `<line class="ghost-line${hintWrong ? ' wrong' : ''}" x1="${cx(e.a)}" y1="${cy(e.a)}" x2="${cx(e.b)}" y2="${cy(e.b)}"/>`;
  }
  function renderMsg(): void {
    let t = '';
    let err = false;
    if (flashMsg) {
      t = flashMsg;
      err = true;
    } else if (hintMsg) {
      t = hintMsg;
    } else if (an.bad.some(Boolean)) {
      err = true;
      const over = an.bad.some((b, i) => b && an.deg[i]! > p.n[i]!);
      const closed = an.bad.some((b, i) => b && an.deg[i]! >= p.n[i]!) && !over;
      t = over ? '橋が 数字より 多い島が あるよ' : closed ? '数字が そろったまま 輪が とじているよ。ぜんぶを つなげたい' : 'もう 数字を 満たせない島が あるよ。橋を へらしてみよう';
    } else t = TUTORIAL[level.id] || '';
    msgEl.textContent = t;
    msgEl.classList.toggle('error', err);
  }
  function sync(): void {
    an = analyze(p, cnt);
    drawBridges();
    drawIslands();
    drawGhost();
    let n = 0;
    for (const v of cnt) n += v;
    placedEl.textContent = String(n);
    hintnEl.textContent = String(hints);
    undoBtn.disabled = history.length === 0 || cleared;
    renderMsg();
  }
  const el = <T extends Element>(sel: string): T | null => svgEl.querySelector<T>(sel);

  function clearHint(): void {
    hintMsg = '';
    hintEdge = -1;
    hintFocus = [];
    hintWrong = false;
  }

  /** 橋が落ちる（板が すとんと はまる） */
  function bump(k: number): void {
    const b = el<SVGGElement>(`.br[data-k="${k}"]`);
    if (!b) return;
    const horiz = p.edges[k]!.horiz;
    const sq = (s: number): string => (horiz ? `scale(1, ${s})` : `scale(${s}, 1)`);
    b.animate(
      [{ transform: sq(0.35) }, { transform: sq(1.4), offset: 0.5 }, { transform: sq(0.92), offset: 0.78 }, { transform: sq(1) }],
      { duration: 340, easing: 'cubic-bezier(0.3, 0.8, 0.4, 1)' },
    );
    const e = p.edges[k]!;
    for (const i of [e.a, e.b]) {
      el<SVGGElement>(`.isl[data-i="${i}"] .isl-in`)?.animate(
        [{ transform: 'scale(1)' }, { transform: 'scale(1.14)', offset: 0.35 }, { transform: 'scale(0.97)', offset: 0.7 }, { transform: 'scale(1)' }],
        { duration: 320, easing: 'ease-out' },
      );
    }
  }
  /** 引けないとき、島が軽く揺れる（交差なら相手の橋もまたたく） */
  function shake(ids: number[], crossK = -1): void {
    for (const i of ids) {
      el<SVGGElement>(`.isl[data-i="${i}"] .isl-in`)?.animate(
        [{ transform: 'translateX(0)' }, { transform: 'translateX(-7px)' }, { transform: 'translateX(6px)' }, { transform: 'translateX(-4px)' }, { transform: 'translateX(0)' }],
        { duration: 300, easing: 'ease-out' },
      );
    }
    if (crossK >= 0) {
      for (const c of p.cross[crossK]!) {
        if (cnt[c]! === 0) continue;
        el<SVGGElement>(`.br[data-k="${c}"]`)?.animate([{ opacity: 1 }, { opacity: 0.25 }, { opacity: 1 }, { opacity: 0.25 }, { opacity: 1 }], { duration: 420 });
      }
    }
  }
  function flash(t: string): void {
    flashMsg = t;
    renderMsg();
    later(() => {
      flashMsg = '';
      renderMsg();
    }, 2200);
  }

  // ---- 操作 ----
  function applyEdge(k: number): void {
    const r = cycle(p, cnt, k);
    const e = p.edges[k]!;
    if (!r.ok) {
      sfx.bad();
      shake([e.a, e.b], k);
      flash(r.why === 'cross' ? 'そこには 橋を かけられない（交差してしまう）' : '数字が いっぱいの島が あるよ');
      return;
    }
    history.push(cnt.slice());
    const before = an;
    cnt[k] = r.value;
    clearHint();
    sync();
    if (r.value > 0) {
      bump(k);
      sfx.bridge(r.value);
      if ((an.done[e.a] && !before.done[e.a]) || (an.done[e.b] && !before.done[e.b])) sfx.done();
    } else sfx.erase();
    checkWin();
  }

  function checkWin(): void {
    if (cleared || !an.win) return;
    cleared = true;
    clearHint();
    sel = -1;
    undoBtn.disabled = true;
    const order = Array.from({ length: N }, (_, i) => i).sort((a, b) => cy(a) - cy(b) || cx(a) - cx(b));
    order.forEach((i, k) => {
      later(() => {
        lit.add(i);
        sync();
        sfx.light(k);
        el<SVGGElement>(`.isl[data-i="${i}"] .isl-in`)?.animate(
          [{ transform: 'scale(0.9)' }, { transform: 'scale(1.22)', offset: 0.5 }, { transform: 'scale(1)' }],
          { duration: 360, easing: 'ease-out' },
        );
      }, 240 + k * 90);
    });
    boardEl.classList.add('won');
    later(showClear, 240 + N * 90 + 650);
  }

  function showClear(): void {
    if (disposed) return;
    const stars = starsFor(hints);
    deps.store.record(level.id, stars);
    sfx.clear();
    q('.stars').innerHTML = [0, 1, 2].map((i) => `<span class="star${i < stars ? ' on' : ''}" style="--i:${i}">★</span>`).join('');
    q('.message-sub').textContent = hints === 0 ? 'ヒントなしで クリア!' : `ヒント ${hints} 回 ・ ヒントなしで ★3`;
    msg.hidden = false;
  }

  function undo(): void {
    if (cleared || !history.length) return;
    cnt = history.pop()!;
    sfx.undo();
    clearHint();
    sync();
  }

  function reset(): void {
    timers.forEach((t) => window.clearTimeout(t));
    timers.clear();
    cnt = new Uint8Array(p.edges.length);
    history = [];
    cleared = false;
    sel = -1;
    lit = new Set();
    flashMsg = '';
    boardEl.classList.remove('won');
    msg.hidden = true;
    clearHint();
    sync();
  }

  function hint(): void {
    if (cleared || !msg.hidden) return;
    const hnt = hintFor(p, cnt, sol);
    if (!hnt) return;
    clearHint();
    hints++;
    sfx.hint();
    hintEdge = hnt.edge;
    hintFocus = hnt.focus;
    hintWrong = hnt.kind === 'wrong';
    hintMsg = hnt.kind === 'ded' ? `${hnt.reason}（→ ${hnt.value} 本）` : hnt.reason;
    sync();
  }

  // ---- ポインタ: ドラッグで橋をのばす / 2 つの島を順にタップ ----
  const toSvg = (cxp: number, cyp: number): [number, number] => {
    const r = svgEl.getBoundingClientRect();
    return [((cxp - r.left) / r.width) * w * U, ((cyp - r.top) / r.height) * h * U];
  };
  /** 指の位置にいちばん近い島（的の外なら -1） */
  const islandAt = (sx: number, sy: number): number => {
    let best = -1;
    let bd = HIT * U;
    for (let i = 0; i < N; i++) {
      const d = Math.hypot(cx(i) - sx, cy(i) - sy);
      if (d < bd) {
        bd = d;
        best = i;
      }
    }
    return best;
  };

  interface Gesture {
    id: number;
    px: number;
    py: number;
    src: number;
    moved: boolean;
    /** バネの先端（盤の座標） */
    tx: number;
    ty: number;
    vx: number;
    vy: number;
    /** 先端が向かう場所 */
    gx: number;
    gy: number;
    edge: number;
    raf: number;
  }
  let g: Gesture | null = null;

  /** 指の位置から、のばす先（線）と先端の目標を決める。 */
  function aim(gg: Gesture, sx: number, sy: number): void {
    const s = gg.src;
    const dx = sx - cx(s);
    const dy = sy - cy(s);
    const horiz = Math.abs(dx) >= Math.abs(dy);
    let edge = -1;
    for (const k of p.inc[s]!) {
      const e = p.edges[k]!;
      if (e.horiz !== horiz) continue;
      const o = e.a === s ? e.b : e.a;
      if (horiz ? Math.sign(cx(o) - cx(s)) === Math.sign(dx) : Math.sign(cy(o) - cy(s)) === Math.sign(dy)) edge = k;
    }
    gg.edge = edge;
    if (edge >= 0) {
      const e = p.edges[edge]!;
      const o = e.a === s ? e.b : e.a;
      gg.gx = horiz ? Math.min(Math.max(sx, Math.min(cx(s), cx(o))), Math.max(cx(s), cx(o))) : cx(s);
      gg.gy = horiz ? cy(s) : Math.min(Math.max(sy, Math.min(cy(s), cy(o))), Math.max(cy(s), cy(o)));
    } else {
      // 行き先が無い向きは、ゴムのように少しだけのびる
      const stub = Math.min(Math.hypot(dx, dy), 0.32 * U);
      gg.gx = horiz ? cx(s) + Math.sign(dx) * stub : cx(s);
      gg.gy = horiz ? cy(s) : cy(s) + Math.sign(dy) * stub;
    }
    const near = islandAt(sx, sy);
    const nh = near >= 0 && near !== s && edgeBetween(p, s, near) >= 0 ? near : -1;
    if (nh !== hover) {
      hover = nh;
      drawIslands();
    }
  }

  function drawPreview(gg: Gesture): void {
    const s = gg.src;
    const ok = gg.edge >= 0;
    gPreview.innerHTML =
      `<line class="pv${ok ? '' : ' none'}" x1="${cx(s)}" y1="${cy(s)}" x2="${gg.tx}" y2="${gg.ty}" />` +
      `<circle class="pv-tip${ok ? '' : ' none'}" cx="${gg.tx}" cy="${gg.ty}" r="9" />`;
  }

  /** バネ: 先端が目標へ、少し行き過ぎて戻りながら寄っていく。 */
  function tick(gg: Gesture): void {
    if (g !== gg) return;
    const K = 0.22;
    const D = 0.72;
    gg.vx = (gg.vx + (gg.gx - gg.tx) * K) * D;
    gg.vy = (gg.vy + (gg.gy - gg.ty) * K) * D;
    gg.tx += gg.vx;
    gg.ty += gg.vy;
    drawPreview(gg);
    gg.raf = requestAnimationFrame(() => tick(gg));
  }

  function endGesture(): void {
    if (g) cancelAnimationFrame(g.raf);
    g = null;
    gPreview.innerHTML = '';
    if (hover !== -1) {
      hover = -1;
      drawIslands();
    }
  }

  /** タップ: 1 つ目の島を選び、2 つ目の島で橋を回す。 */
  function tapIsland(i: number): void {
    if (sel < 0) {
      sel = i;
      sfx.pick();
      drawIslands();
      return;
    }
    if (sel === i) {
      sel = -1;
      drawIslands();
      return;
    }
    const k = edgeBetween(p, sel, i);
    if (k >= 0) {
      sel = -1;
      applyEdge(k);
    } else {
      const aligned = p.x[sel] === p.x[i] || p.y[sel] === p.y[i];
      if (aligned) {
        sfx.bad();
        shake([sel, i]);
        flash('そこへは とどかない（間に 島が ある）');
      }
      sel = i;
      sfx.pick();
      drawIslands();
    }
  }

  const onDown = (ev: PointerEvent): void => {
    if (cleared || !msg.hidden) return;
    const [sx, sy] = toSvg(ev.clientX, ev.clientY);
    const i = islandAt(sx, sy);
    if (i < 0) {
      if (sel >= 0) {
        sel = -1;
        drawIslands();
      }
      return;
    }
    ev.preventDefault();
    try {
      boardEl.setPointerCapture(ev.pointerId);
    } catch {
      /* 無視 */
    }
    g = { id: ev.pointerId, px: ev.clientX, py: ev.clientY, src: i, moved: false, tx: cx(i), ty: cy(i), vx: 0, vy: 0, gx: cx(i), gy: cy(i), edge: -1, raf: 0 };
  };
  const onMove = (ev: PointerEvent): void => {
    if (!g || ev.pointerId !== g.id) return;
    if (!g.moved) {
      if (Math.hypot(ev.clientX - g.px, ev.clientY - g.py) < DRAG_PX) return;
      g.moved = true;
      sel = -1;
      sfx.pick();
      drawIslands();
      g.raf = requestAnimationFrame(() => g && tick(g));
    }
    const [sx, sy] = toSvg(ev.clientX, ev.clientY);
    aim(g, sx, sy);
  };
  const onUp = (ev: PointerEvent): void => {
    if (!g || ev.pointerId !== g.id) return;
    const was = g;
    const [sx, sy] = toSvg(ev.clientX, ev.clientY);
    endGesture();
    if (!was.moved) {
      tapIsland(was.src);
      return;
    }
    const t = islandAt(sx, sy);
    if (t < 0 || t === was.src) return;
    const k = edgeBetween(p, was.src, t);
    if (k >= 0) applyEdge(k);
    else if (p.x[t] === p.x[was.src] || p.y[t] === p.y[was.src]) {
      sfx.bad();
      shake([was.src, t]);
      flash('そこへは とどかない（間に 島が ある）');
    }
  };
  boardEl.addEventListener('pointerdown', onDown);
  boardEl.addEventListener('pointermove', onMove);
  boardEl.addEventListener('pointerup', onUp);
  boardEl.addEventListener('pointercancel', endGesture);
  boardEl.addEventListener('contextmenu', (e) => e.preventDefault());

  const onClick = (ev: Event): void => {
    const t = ev.target as HTMLElement;
    if (t.closest('.back-btn')) deps.go({ screen: 'select' });
    else if (t.closest('.help-btn')) openHelpSheet();
    else if (t.closest('.settings-btn')) openSettingsSheet();
    else if (t.closest('.undo-btn')) undo();
    else if (t.closest('.retry-btn')) reset();
    else if (t.closest('.hint-btn')) hint();
    else if (t.closest('.next-btn') && next) deps.go({ screen: 'play', levelId: next });
    else if (t.closest('.again-btn')) reset();
    else if (t.closest('.select-btn')) deps.go({ screen: 'select' });
  };
  root.addEventListener('click', onClick);
  const onKey = (ev: KeyboardEvent): void => {
    if (ev.key === 'z' || ev.key === 'Backspace') undo();
  };
  window.addEventListener('keydown', onKey);

  sync();

  // 検証用（?debug）: 盤の状態を外から読む
  if (new URLSearchParams(location.search).has('debug')) {
    (window as unknown as Record<string, unknown>).__hashi = { p, sol, level, get cnt() { return cnt; }, tapIsland, applyEdge, hint };
  }

  return () => {
    disposed = true;
    timers.forEach((t) => window.clearTimeout(t));
    endGesture();
    boardEl.removeEventListener('pointerdown', onDown);
    boardEl.removeEventListener('pointermove', onMove);
    boardEl.removeEventListener('pointerup', onUp);
    root.removeEventListener('click', onClick);
    window.removeEventListener('keydown', onKey);
  };
}
