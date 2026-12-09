'use strict';
/* Crest × Aerodynamic event map.
   Lanes of measured events (from analysis/build_event_map.py) are routed to helmet fixtures.
   Every light is computed from the events themselves, so scrubbing, pausing and playing agree. */

const $ = id => document.getElementById(id);
const BEAT = MAP.clock.beat_s, T0 = MAP.clock.t0, DUR = MAP.duration;
const SECS = MAP.sections;                // [start, name, firstBar, lastBar]
const NOTE = 'C C# D D# E F F# G G# A A# B'.split(' ');
const fmt = t => { t = Math.max(0, t); const m = Math.floor(t / 60), s = t - m * 60; return m + ':' + (s < 10 ? '0' : '') + s.toFixed(3); };
const place = t => { const n = Math.max(0, Math.round((t - T0) / (BEAT / 4))); return [Math.floor(n / 16) + 1, Math.floor(n / 4) % 4 + 1, n % 4 + 1, Math.round((t - (T0 + n * BEAT / 4)) * 1000)]; };
const secAt = t => { let i = 0; for (let k = 0; k < SECS.length; k++) if (SECS[k][0] <= t + 1e-6) i = k; return i; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const hex2 = v => Math.round(clamp(v, 0, 1) * 255).toString(16).padStart(2, '0');
const rgbHex = c => '#' + c.map(hex2).join('');

/* ---------- lanes ---------- */
const LANE_COLORS = { Percussion: '#ffb35c', Tonal: '#8fd3ff', 'Tonal components': '#b9a7ff', Structure: '#9aa3ad', Patterns: '#7dffc8' };
const LANES = [];       // {key,name,group,events:[{t,s,bar,beat,six,dev,...}],note,source,stats}
const LANE = {};
function addLane(def) {
  const ev = def.events.map(r => { const o = { t: r[0], s: r[1], bar: r[2], beat: r[3], six: r[4], dev: r[5] };
    def.columns.slice(6).forEach((c, i) => o[c] = r[6 + i]); return o; });
  const l = { key: def.key, name: def.name, group: def.group, note: def.note, source: def.source, events: ev,
    stats: { n: def.count, abs: def.grid_ms_median, signed: def.grid_ms_signed_median } };
  if (LANE[l.key]) LANES.splice(LANES.indexOf(LANE[l.key]), 1, l); else LANES.push(l);
  LANE[l.key] = l; return l;
}
MAP.lanes.forEach(addLane);
const midiRange = {};
for (const l of LANES) { const m = l.events.map(e => e.midi).filter(v => v != null); if (m.length) midiRange[l.key] = [Math.min(...m), Math.max(...m)]; }

/* ---------- patterns (beat designer) as event lanes ---------- */
let PATTERNS = { 'Three-hit pickup': '1001001000000000', 'Four on the floor': '1000100010001000', 'Offbeat 8ths': '0010001000100010' };
function patternLane(name, grid) {
  const rows = [], bars = Math.ceil((DUR - T0) / (4 * BEAT));
  for (let b = 0; b < bars; b++) for (let i = 0; i < 16; i++) if (grid[i] === '1') {
    const t = T0 + (b * 16 + i) * BEAT / 4; if (t < DUR) rows.push([t, 1, b + 1, Math.floor(i / 4) + 1, i % 4 + 1, 0]);
  }
  return addLane({ key: 'pat:' + name, name: 'Pattern · ' + name, group: 'Patterns', note: 'Authored 16-step pattern on the shared clock.', source: 'step pattern', columns: ['t', 's', 'bar', 'beat', 'six', 'dev'], events: rows, count: rows.length, grid_ms_median: 0, grid_ms_signed_median: 0 });
}

/* ---------- fixtures: an original front view of the Crest helmet ---------- */
const VX0 = .235, VX1 = .765, VC = .5;
const vTop = x => .40 + .07 * (1 - Math.abs(x - VC) / (VC - VX0));
const vBot = x => .50 + .075 * (1 - Math.abs(x - VC) / (VC - VX0));
const vMid = x => (vTop(x) + vBot(x)) / 2;
const FIX = {};   // id -> {name, group, kind:'fill'|'stroke', path:Path2D (unit coords), at:[x,y] label}
function fx(id, name, group, kind, build, at, width) { const p = new Path2D(); build(p); FIX[id] = { id, name, group, kind, path: p, at, width: width || .006 }; }
function cell(p, x0, x1, row) {   // row 0 = top half, 1 = bottom half, 2 = full height
  const n = 6, top = row === 1 ? vMid : vTop, bot = row === 0 ? vMid : vBot;
  p.moveTo(x0, top(x0)); for (let i = 1; i <= n; i++) { const x = x0 + (x1 - x0) * i / n; p.lineTo(x, top(x)); }
  for (let i = n; i >= 0; i--) { const x = x0 + (x1 - x0) * i / n; p.lineTo(x, bot(x)); } p.closePath();
}
const COLS = 8, colX = i => VX0 + (VX1 - VX0) * i / COLS;
for (let i = 0; i < COLS; i++) fx('col' + (i + 1), 'Visor column ' + (i + 1), 'Visor', 'fill', p => cell(p, colX(i) + .002, colX(i + 1) - .002, 2), [(colX(i) + colX(i + 1)) / 2, .56]);
fx('visorL', 'Visor left half', 'Visor', 'fill', p => cell(p, VX0, VC - .003, 2), [.36, .47]);
fx('visorR', 'Visor right half', 'Visor', 'fill', p => cell(p, VC + .003, VX1, 2), [.64, .47]);
fx('visorTop', 'Visor upper', 'Visor', 'fill', p => cell(p, VX0, VX1, 0), [.5, .44]);
fx('visorBot', 'Visor lower', 'Visor', 'fill', p => cell(p, VX0, VX1, 1), [.5, .53]);
fx('visor', 'Whole visor', 'Visor', 'fill', p => cell(p, VX0, VX1, 2), [.5, .49]);
fx('browL', 'Brow left', 'Face', 'stroke', p => { p.moveTo(.265, vTop(.265) - .035); p.quadraticCurveTo(.38, .405, .485, vTop(.485) - .03); }, [.36, .36]);
fx('browR', 'Brow right', 'Face', 'stroke', p => { p.moveTo(.735, vTop(.735) - .035); p.quadraticCurveTo(.62, .405, .515, vTop(.515) - .03); }, [.64, .36]);
const brim = (p, a, b) => { p.moveTo(a, vBot(a) + .028); for (let i = 1; i <= 8; i++) { const x = a + (b - a) * i / 8; p.lineTo(x, vBot(x) + .028); } };
fx('brimL', 'Brim left', 'Face', 'stroke', p => brim(p, .255, .41), [.33, .58]);
fx('brimC', 'Brim center', 'Face', 'stroke', p => brim(p, .43, .57), [.5, .64]);
fx('brimR', 'Brim right', 'Face', 'stroke', p => brim(p, .59, .745), [.67, .58]);
fx('earL', 'Ear left', 'Face', 'fill', p => { p.ellipse(.205, .505, .028, .05, 0, 0, 7); }, [.205, .505]);
fx('earR', 'Ear right', 'Face', 'fill', p => { p.ellipse(.795, .505, .028, .05, 0, 0, 7); }, [.795, .505]);
const rib = (p, a, b) => { for (let k = 0; k < 4; k++) { const y = .655 + k * .03, w = .25 - k * .028;
  const xa = Math.max(a, .5 - w), xb = Math.min(b, .5 + w); if (xb <= xa) continue;
  p.moveTo(xa, y + .02 * ((xa - .5) / .25) ** 2); for (let i = 1; i <= 8; i++) { const x = xa + (xb - xa) * i / 8; p.lineTo(x, y + .02 * ((x - .5) / .25) ** 2); } } };
fx('jawL', 'Jaw ribs left', 'Jaw', 'stroke', p => rib(p, 0, .435), [.33, .71]);
fx('jawC', 'Jaw ribs center', 'Jaw', 'stroke', p => rib(p, .445, .555), [.5, .73]);
fx('jawR', 'Jaw ribs right', 'Jaw', 'stroke', p => rib(p, .565, 1), [.67, .71]);
fx('ridge', 'Center ridge', 'Shell', 'stroke', p => { p.moveTo(.5, .105); p.lineTo(.5, vTop(.5) - .02); }, [.5, .25]);
fx('crown', 'Crown arc', 'Shell', 'stroke', p => { p.moveTo(.31, .245); p.quadraticCurveTo(.5, .06, .69, .245); }, [.5, .15]);
const shellPath = p => { p.moveTo(.5, .095); p.bezierCurveTo(.70, .095, .795, .29, .795, .47); p.bezierCurveTo(.795, .64, .71, .765, .60, .80);
  p.lineTo(.40, .80); p.bezierCurveTo(.29, .765, .205, .64, .205, .47); p.bezierCurveTo(.205, .29, .30, .095, .5, .095); p.closePath(); };
fx('shell', 'Shell outline', 'Shell', 'stroke', shellPath, [.5, .085]);
fx('shellL', 'Shell left side', 'Shell', 'stroke', p => { p.moveTo(.5, .095); p.bezierCurveTo(.30, .095, .205, .29, .205, .47); p.bezierCurveTo(.205, .64, .29, .765, .40, .80); }, [.23, .3]);
fx('shellR', 'Shell right side', 'Shell', 'stroke', p => { p.moveTo(.5, .095); p.bezierCurveTo(.70, .095, .795, .29, .795, .47); p.bezierCurveTo(.795, .64, .71, .765, .60, .80); }, [.77, .3]);
fx('collar', 'Ring collar', 'Shell', 'stroke', p => p.ellipse(.5, .835, .17, .032, 0, 0, 7), [.5, .87]);
fx('halo', 'Outside halo', 'Stage', 'stroke', p => p.ellipse(.5, .47, .405, .44, 0, 0, 7), [.5, .02]);
fx('haloL', 'Halo left arc', 'Stage', 'stroke', p => p.ellipse(.5, .47, .44, .47, 0, Math.PI * .62, Math.PI * 1.38), [.05, .47]);
fx('haloR', 'Halo right arc', 'Stage', 'stroke', p => p.ellipse(.5, .47, .44, .47, 0, -Math.PI * .38, Math.PI * .38), [.95, .47]);
fx('wingL', 'Wing beams left', 'Stage', 'stroke', p => { for (let i = 0; i < 6; i++) { p.moveTo(.17, .5); p.lineTo(0, .14 + i * .15); } }, [.06, .9]);
fx('wingR', 'Wing beams right', 'Stage', 'stroke', p => { for (let i = 0; i < 6; i++) { p.moveTo(.83, .5); p.lineTo(1, .14 + i * .15); } }, [.94, .9]);
fx('floor', 'Floor grid', 'Stage', 'stroke', p => { for (let i = -6; i <= 6; i++) { p.moveTo(.5 + i * .02, .9); p.lineTo(.5 + i * .14, 1); } for (const y of [.9, .925, .955, .99]) { p.moveTo(0, y); p.lineTo(1, y); } }, [.5, .965]);
const FIXIDS = Object.keys(FIX);

/* ---------- routes ---------- */
const MODES = {
  all: 'All targets together', cycle: 'Cycle through targets', alternate: 'Alternate (1st ↔ 2nd)', slot: 'By groove slot (1-2-3)',
  side: 'By stereo side (L / C / R)', pitch: 'By pitch (low → high)', beat: 'By beat in the bar', battle: 'Lead battle (L/R · up/down · sideways)'
};
const COLOR_KINDS = { fixed: 'Fixed colour', chord: 'Chord colour', pitch: 'Pitch colour' };
let uid = 1;
const openPick = new Set();
const R = (lane, targets, o = {}) => ({ id: uid++, on: true, solo: false, lane, targets, mode: o.mode || (targets.length > 1 ? 'cycle' : 'all'),
  min: o.min ?? 0, side: o.side || 'any', color: o.color || '#ffffff', colorKind: o.colorKind || 'fixed', decay: o.decay ?? 180,
  attack: o.attack ?? 12, offset: o.offset ?? 0, snap: !!o.snap, sections: o.sections || [], gain: o.gain ?? 1 });
const S = name => SECS.findIndex(s => s[1] === name);
const PRESETS = {
  'One part, one fixture (look D)': () => [
    R('bell', ['shell', 'visor', 'halo'], { mode: 'all', color: '#ffe2a0', decay: 650, attack: 40 }),
    R('kick', ['halo'], { min: .55, color: '#ff4b3e', decay: 220 }),
    R('brim', ['brimL', 'brimC', 'brimR'], { mode: 'slot', color: '#ff7a2e', decay: 160 }),
    R('hats', ['col1', 'col2', 'col3', 'col4', 'col5', 'col6', 'col7', 'col8'], { mode: 'cycle', color: '#bfe9ff', decay: 90, sections: [S('Beat enters'), S('Full groove'), S('Beat returns'), S('Full groove II')] }),
    R('bass', ['jawL', 'jawC', 'jawR'], { mode: 'pitch', colorKind: 'chord', decay: 260 }),
    R('lead', [], { mode: 'battle', colorKind: 'chord', decay: 90, attack: 6, sections: [S('Solo'), S('Beat returns'), S('Full groove II'), S('Breakdown')] }),
    R('chord', ['collar'], { colorKind: 'chord', decay: 1400, attack: 120 }),
    R('outroDrum', ['shellL', 'shellR'], { mode: 'alternate', min: .5, color: '#ffae3c', decay: 200, sections: [S('Outro groove')] }),
    R('outroBass', ['earL', 'earR'], { mode: 'pitch', min: .3, color: '#e9eef5', decay: 300 }),
    R('synth', ['crown', 'ridge'], { mode: 'all', color: '#a06bff', decay: 1600, attack: 400 }),
  ],
  'Studio player as routed events': () => [
    R('bell', ['visorTop', 'shell'], { mode: 'all', color: '#fff4d6', decay: 600, attack: 30 }),
    R('brim', ['brimL', 'brimC', 'brimR'], { mode: 'slot', color: '#ff3d3d', decay: 105 }),
    R('hats', ['visorL', 'visor', 'visorR'], { mode: 'side', color: '#ffffff', decay: 60 }),
    R('kick', ['wingL', 'wingR', 'floor'], { mode: 'all', min: .55, color: '#ff2d2d', decay: 270, sections: [S('Full groove'), S('Full groove II')] }),
    R('lead', [], { mode: 'battle', colorKind: 'chord', decay: 90 }),
    R('outroDrum', ['shell'], { min: .45, color: '#ffae3c', decay: 220 }),
    R('outroBass', ['earL', 'earR'], { mode: 'pitch', color: '#d7dde5', decay: 300 }),
    R('synth', ['visor'], { color: '#9455eb', decay: 1500, attack: 400 }),
  ],
  'PR #1 starter · groove grid': () => [
    R('kick', ['floor'], { min: .3, color: '#4b82ff', decay: 200 }),
    R('hats', ['brimL', 'brimC', 'brimR'], { mode: 'all', color: '#c2edff', decay: 80 }),
    R('bass', ['jawL', 'jawC', 'jawR'], { mode: 'all', color: '#9077fe', decay: 240 }),
  ],
  'Empty': () => [],
};
let routes = PRESETS['One part, one fixture (look D)']();

/* filtered, ordered event list per route (recomputed when a route changes) */
const cache = new Map();
function routeEvents(r) {
  const key = JSON.stringify([r.lane, r.min, r.side, r.sections, r.snap, LANE[r.lane]?.events.length]);
  const c = cache.get(r.id); if (c && c.key === key) return c.ev;
  const l = LANE[r.lane]; if (!l) return [];
  const secs = new Set(r.sections);
  const ev = l.events.filter(e => e.s >= r.min && (r.side === 'any' || e.side === r.side) && (!secs.size || secs.has(secAt(e.t))))
    .map((e, i) => ({ ...e, i, ft: r.snap ? T0 + Math.round((e.t - T0) / (BEAT / 4)) * BEAT / 4 : e.t }));
  cache.set(r.id, { key, ev }); return ev;
}
const BATTLE_START = SECS[S('Solo')][2];   // bar the lead battle phrases count from
function targetsFor(r, e, ev) {
  const T = r.targets, n = T.length;
  switch (r.mode) {
    case 'all': return T;
    case 'cycle': return n ? [T[e.i % n]] : [];
    case 'alternate': return n ? [T[e.i % Math.min(2, n)]] : [];
    case 'slot': return n ? [T[(e.slot ?? 0) % n]] : [];
    case 'side': return n ? (e.side === 'L' ? [T[0]] : e.side === 'R' ? [T[n - 1]] : [T[Math.floor(n / 2)]]) : [];
    case 'beat': return n ? [T[(e.beat - 1) % n]] : [];
    case 'pitch': { if (!n) return []; const rg = midiRange[r.lane]; if (e.midi == null || !rg) return T;
      return [T[Math.min(n - 1, Math.floor((e.midi - rg[0]) / Math.max(1, rg[1] - rg[0] + 1) * n))]]; }
    case 'battle': {
      const ph = ((e.bar - BATTLE_START) % 4 + 4) % 4;
      // ordinal of this note inside its bar, for the sideways step
      let k = 0; for (let j = e.i - 1; j >= 0 && ev[j].bar === e.bar; j--) k++;
      if (ph < 2) return [e.i % 2 ? 'visorR' : 'visorL'];
      if (ph === 2) return [e.i % 2 ? 'visorBot' : 'visorTop'];
      const step = k % 14, c = step < 8 ? step : 14 - step; return ['col' + (c + 1)];
    }
  }
  return T;
}
function chordAt(t) { const l = LANE.chord.events; let k = null; for (let i = 0; i < l.length && l[i].t <= t + 1e-3; i++) k = l[i].key; return k || 'A'; }
function colorFor(r, e) {
  if (r.colorKind === 'chord') { const pal = MAP.harmony.palettes[chordAt(e.t)]; return pal ? rgbHex(pal[e.i % 2 ? 1 : 0]) : r.color; }
  if (r.colorKind === 'pitch') { const pc = e.midi != null ? e.midi % 12 : e.note ? NOTE.indexOf(e.note) : 0; return `hsl(${pc * 30},95%,62%)`; }
  return r.color;
}
function lastIndexAtOrBefore(ev, t) { let lo = 0, hi = ev.length; while (lo < hi) { const m = (lo + hi) >> 1; if (ev[m].ft <= t) lo = m + 1; else hi = m; } return lo - 1; }
function envelope(age, r) { const a = r.attack / 1000, d = Math.max(.02, r.decay / 1000); if (age < 0) return 0; return (age < a ? age / a : 1) * Math.exp(-Math.max(0, age - a) / d); }
const nudge = () => (+$('nudge').value || 0) / 1000;
function activeRoutes() { const solo = routes.filter(r => r.solo); return (solo.length ? solo : routes).filter(r => r.on && LANE[r.lane]); }

/* intensities of every fixture at time t: {id: {v, color, by}} */
function lightAt(t) {
  const out = {};
  for (const r of activeRoutes()) {
    const ev = routeEvents(r), tt = t - nudge() - r.offset / 1000;
    let i = lastIndexAtOrBefore(ev, tt);
    const horizon = r.attack / 1000 + 5 * r.decay / 1000;
    for (; i >= 0 && tt - ev[i].ft < horizon; i--) {
      const e = ev[i], v = envelope(tt - e.ft, r) * (.35 + .65 * e.s) * r.gain; if (v < .01) continue;
      const col = colorFor(r, e);
      for (const id of targetsFor(r, e, ev)) { const o = out[id]; if (!o || v > o.v) out[id] = { v: Math.min(1, v), color: col, by: r }; }
    }
  }
  return out;
}

/* ---------- drawing the helmet ---------- */
const stage = $('stage'), sx = stage.getContext('2d');
function drawStage(t) {
  const W = stage.width; sx.setTransform(1, 0, 0, 1, 0, 0); sx.globalCompositeOperation = 'source-over'; sx.fillStyle = '#000'; sx.fillRect(0, 0, W, W);
  sx.setTransform(W, 0, 0, W, 0, 0); sx.lineJoin = sx.lineCap = 'round';
  const L = lightAt(t), ghost = $('ghost').checked;
  if (ghost) for (const id of FIXIDS) { const f = FIX[id]; if (f.group === 'Stage' || id === 'visor' || id.startsWith('visor') || id === 'shellL' || id === 'shellR') continue;
    sx.lineWidth = .0028; sx.strokeStyle = '#2a3037'; sx.fillStyle = '#0c0f12'; if (f.kind === 'fill') { sx.fill(f.path); sx.stroke(f.path); } else sx.stroke(f.path); }
  sx.globalCompositeOperation = 'lighter';
  // larger, softer groups first so small fixtures read on top
  const order = Object.entries(L).sort((a, b) => (FIX[a[0]].group === 'Stage' ? 0 : FIX[a[0]].kind === 'fill' ? 1 : 2) - (FIX[b[0]].group === 'Stage' ? 0 : FIX[b[0]].kind === 'fill' ? 1 : 2));
  for (const [id, o] of order) {
    const f = FIX[id]; sx.globalAlpha = o.v; sx.shadowColor = o.color; sx.shadowBlur = 40 * o.v;
    if (f.kind === 'fill') { sx.fillStyle = o.color; sx.fill(f.path); }
    else { sx.strokeStyle = o.color; sx.lineWidth = f.group === 'Stage' ? .003 : .008; sx.stroke(f.path); sx.lineWidth *= .4; sx.strokeStyle = '#fff'; sx.globalAlpha = o.v * .6; sx.stroke(f.path); }
  }
  sx.globalAlpha = 1; sx.shadowBlur = 0; sx.globalCompositeOperation = 'source-over';
  if ($('labels').checked) { sx.font = '.017px Helvetica, Arial'; sx.textAlign = 'center'; sx.fillStyle = '#8d97a2';
    for (const id of FIXIDS) { if (/^col\d/.test(id) && id !== 'col1' && id !== 'col8') continue; const f = FIX[id]; sx.fillText(id, f.at[0], f.at[1]); } }
  const names = Object.entries(L).filter(([, o]) => o.v > .25).map(([id, o]) => `<span style="border-color:${o.color}">${FIX[id].name}</span>`);
  $('firing').innerHTML = names.length ? names.join('') : '<span class="dim" style="border:0">No fixture above 25%</span>';
}

/* ---------- transport ---------- */
let playing = false, playT = 0, startPerf = 0, startT = 0, audio = null, trackOK = false;
const rate = () => +$('rate').value;
function now() { if (audio && trackOK && !audio.paused) return audio.currentTime; return playing ? startT + (performance.now() - startPerf) / 1000 * rate() : playT; }
function seek(t) { t = clamp(t, 0, DUR); playT = t; startT = t; startPerf = performance.now(); if (audio && trackOK) audio.currentTime = t; resetClicks(); }
function setPlay(on) {
  if (on === playing) return; const t = now(); playing = on; playT = t; startT = t; startPerf = performance.now();
  if (audio && trackOK) { audio.playbackRate = rate(); audio.currentTime = t; on ? audio.play() : audio.pause(); }
  $('play').textContent = on ? '❚❚ Pause' : '▶ Play'; resetClicks(); if (on) ensureAudioCtx();
}
$('play').onclick = () => setPlay(!playing);
$('rate').onchange = () => { const t = now(); startT = t; startPerf = performance.now(); if (audio) audio.playbackRate = rate(); resetClicks(); };
document.addEventListener('keydown', e => { if (e.target.matches('input,select,textarea')) return;
  if (e.code === 'Space') { e.preventDefault(); setPlay(!playing); }
  if (e.code === 'ArrowLeft') seek(now() - (e.shiftKey ? 4 * BEAT : BEAT / 4));
  if (e.code === 'ArrowRight') seek(now() + (e.shiftKey ? 4 * BEAT : BEAT / 4)); });
SECS.slice(0, -1).forEach((s, i) => { const b = document.createElement('button'); b.textContent = `${s[1]} · ${fmt(s[0]).slice(0, -4)}`; b.onclick = () => seek(Math.max(0, s[0] - .05)); $('jumps').append(b); });
$('jumps').append(Object.assign(document.createElement('button'), { textContent: 'Solo battle starts · 1:02.7', onclick: () => seek(62.6) }));
$('jumps').append(Object.assign(document.createElement('button'), { textContent: 'Three-hit groove · 0:31.5', onclick: () => seek(31.3) }));

/* loading the recording: stays on this device; the hash says whether the event clock applies */
$('loadBtn').onclick = () => $('file').click();
$('file').onchange = async e => {
  const f = e.target.files[0]; if (!f) return;
  const buf = await f.arrayBuffer();
  let sha = '';
  try { sha = [...new Uint8Array(await crypto.subtle.digest('SHA-256', buf))].map(b => b.toString(16).padStart(2, '0')).join(''); } catch {}
  if (audio) { audio.pause(); URL.revokeObjectURL(audio.src); }
  audio = new Audio(URL.createObjectURL(new Blob([buf], { type: f.type || 'audio/mpeg' }))); audio.preload = 'auto';
  audio.onended = () => setPlay(false); trackOK = true;
  const match = sha === MAP.source_audio_sha256;
  $('trackInfo').textContent = match ? `${f.name} · matches the measured recording` : sha ? `${f.name} · different file from the measured recording: event times may not line up` : `${f.name} · loaded`;
  const was = playing; playing = false; setPlay(was); seek(now());
};

/* ---------- hear the map: synthesized clicks and notes, scheduled ahead ---------- */
let actx = null, schedUpTo = 0, noiseBuf = null;
function ensureAudioCtx() {
  if (!actx) { try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
    noiseBuf = actx.createBuffer(1, actx.sampleRate * .2, actx.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  if (actx.state === 'suspended') actx.resume();
}
function resetClicks() { schedUpTo = now() - nudge(); }
const midiHz = m => 440 * 2 ** ((m - 69) / 12);
function voice(lane, e, when, gain) {
  const g = actx.createGain(); g.connect(actx.destination);
  const env = (a, d, peak) => { g.gain.setValueAtTime(0, when); g.gain.linearRampToValueAtTime(peak, when + a); g.gain.exponentialRampToValueAtTime(.0001, when + a + d); };
  const osc = (type, f, f2) => { const o = actx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, when); if (f2) o.frequency.exponentialRampToValueAtTime(f2, when + .12); o.connect(g); o.start(when); o.stop(when + 1.6); };
  const noise = hp => { const s = actx.createBufferSource(); s.buffer = noiseBuf; const f = actx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = hp; s.connect(f); f.connect(g); s.start(when); s.stop(when + .2); };
  const v = .08 + .22 * e.s * gain;
  if (lane === 'kick' || lane === 'phrase' || lane === 'outroDrum') { env(.002, .16, v * 1.6); osc('sine', 140, 45); }
  else if (lane === 'brim') { env(.001, .07, v * 1.2); osc('triangle', [700, 900, 1150][e.slot ?? 0]); }
  else if (lane === 'hats') { env(.001, .035, v * .7); noise(7000); }
  else if (lane === 'bell') { env(.005, 1.4, v); osc('sine', 880); osc('sine', 1318.5); }
  else if (e.midi != null) { env(.004, lane === 'lead' ? .12 : .25, v * .8); osc(lane === 'lead' ? 'sawtooth' : 'triangle', midiHz(e.midi)); }
  else if (lane === 'chord' || lane === 'loop' || lane === 'motif') { env(.002, .05, v * .5); osc('square', 2200); }
  else { env(.002, .06, v * .6); osc('triangle', 1500); }
}
function schedule() {
  if (!playing || !actx || $('hear').getAttribute('aria-pressed') !== 'true') { schedUpTo = now() - nudge(); return; }
  const t = now() - nudge(), ahead = t + .15 * rate(), heard = new Set();
  for (const r of activeRoutes()) {
    if (heard.has(r.lane)) continue; heard.add(r.lane);
    const ev = routeEvents(r), from = schedUpTo - r.offset / 1000, to = ahead - r.offset / 1000;
    for (let i = lastIndexAtOrBefore(ev, from) + 1; i < ev.length && ev[i].ft <= to; i++) {
      const when = actx.currentTime + Math.max(0, (ev[i].ft + r.offset / 1000 - t) / rate());
      voice(r.lane, ev[i], when, r.gain);
    }
  }
  schedUpTo = ahead;
}
$('hear').onclick = e => { const on = e.target.getAttribute('aria-pressed') !== 'true'; e.target.setAttribute('aria-pressed', on); if (on) ensureAudioCtx(); resetClicks(); };

/* ---------- routing UI ---------- */
function el(tag, props = {}, ...kids) { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; }
function sel(options, value, onchange, label) { const s = el('select'); for (const [v, t] of options) s.add(new Option(t, v)); s.value = value; s.onchange = () => onchange(s.value); if (label) s.setAttribute('aria-label', label); return s; }
function laneOptions() { const groups = {}; for (const l of LANES) (groups[l.group] ||= []).push([l.key, `${l.name} (${l.events.length})`]); return Object.values(groups).flat(); }
function changed() { cache.clear(); drawRoutes(); drawTimeline(); drawCues(); }
function drawRoutes() {
  const root = $('routes'); root.replaceChildren();
  routes.forEach((r, idx) => {
    const lane = LANE[r.lane], n = routeEvents(r).length;
    const box = el('div', { className: 'route' + (r.on ? '' : ' off') });
    const on = el('input', { type: 'checkbox', checked: r.on, title: 'Route on' }); on.onchange = () => { r.on = on.checked; changed(); };
    const solo = el('button', { textContent: 'S', title: 'Solo this route' }); solo.setAttribute('aria-pressed', r.solo); solo.onclick = () => { r.solo = !r.solo; changed(); };
    const rm = el('button', { textContent: '×', title: 'Remove route' }); rm.onclick = () => { routes.splice(idx, 1); changed(); };
    const dup = el('button', { textContent: '⧉', title: 'Duplicate route' }); dup.onclick = () => { routes.splice(idx + 1, 0, { ...structuredClone(r), id: uid++, solo: false }); changed(); };
    const audition = el('button', { textContent: '▶ First hit', title: 'Jump to this route\'s first event' }); audition.onclick = () => { const ev = routeEvents(r); if (ev.length) { seek(ev[0].ft - 1); setPlay(true); } };
    const swatch = el('span', { className: 'sw' }); swatch.style.background = r.colorKind === 'fixed' ? r.color : 'conic-gradient(#4bf,#f5a,#fd4,#4bf)';
    box.append(el('div', { className: 'row' }, on, swatch, sel(laneOptions(), r.lane, v => { r.lane = v; changed(); }, 'Event lane'), ' → ',
      sel(Object.entries(MODES), r.mode, v => { r.mode = v; changed(); }, 'Movement rule'), solo, dup, rm, el('span', { className: 'count', textContent: `${n} hits` })));
    // filters and timing
    const num = (label, key, step, min, max, title) => { const i = el('input', { type: 'number', step, min, max, value: r[key], title }); i.onchange = () => { r[key] = clamp(+i.value || 0, min, max); changed(); }; return el('label', { className: 'row' }, label, i); };
    const row2 = el('div', { className: 'row' },
      num('min strength', 'min', .05, 0, 1, 'Ignore events weaker than this'),
      num('attack ms', 'attack', 2, 0, 2000), num('decay ms', 'decay', 10, 10, 5000), num('offset ms', 'offset', 5, -500, 500, 'Fire this route earlier (negative) or later'));
    const snap = el('input', { type: 'checkbox', checked: r.snap }); snap.onchange = () => { r.snap = snap.checked; changed(); };
    row2.append(el('label', { className: 'row', title: 'Quantise every hit to the nearest 16th of the shared clock' }, snap, 'snap to grid'));
    if (lane && lane.events.some(e => e.side)) row2.append(el('label', { className: 'row' }, 'side', sel([['any', 'any'], ['L', 'L'], ['C', 'C'], ['R', 'R']], r.side, v => { r.side = v; changed(); }, 'Stereo side')));
    const colorKind = sel(Object.entries(COLOR_KINDS), r.colorKind, v => { r.colorKind = v; changed(); }, 'Colour source');
    const color = el('input', { type: 'color', value: r.color }); color.oninput = () => { r.color = color.value; swatch.style.background = color.value; };
    color.onchange = changed; row2.append(colorKind, color);
    box.append(row2);
    // targets
    const pick = el('details'); pick.open = !!openPick.has(r.id); pick.ontoggle = () => pick.open ? openPick.add(r.id) : openPick.delete(r.id);
    const tsum = r.mode === 'battle' ? 'visor battle' : r.targets.length ? r.targets.join(r.mode === 'all' ? ' + ' : ' → ') : 'no targets yet';
    pick.append(el('summary', { textContent: `Targets: ${tsum} · ${r.sections.length ? r.sections.map(i => SECS[i][1]).join(', ') : 'whole track'}` }));
    if (r.mode !== 'battle') {
      const fxRow = el('div', { className: 'fx' });
      for (const id of FIXIDS) { const b = el('button', { textContent: id, title: FIX[id].name }); const k = r.targets.indexOf(id); b.setAttribute('aria-pressed', k >= 0);
        if (k >= 0 && r.targets.length > 1) b.textContent = `${k + 1}·${id}`;
        b.onclick = () => { const j = r.targets.indexOf(id); j >= 0 ? r.targets.splice(j, 1) : r.targets.push(id); changed(); }; fxRow.append(b); }
      pick.append(el('div', { className: 'row' }, el('small', { textContent: 'Targets in order:' })), fxRow);
    } else pick.append(el('div', { className: 'row' }, el('small', { textContent: `Uses the visor: bars 1–2 of each 4-bar phrase alternate left/right, bar 3 upper/lower, bar 4 steps a column across and back. Phrases count from bar ${BATTLE_START}.` })));
    const secRow = el('div', { className: 'secs' }, el('small', { textContent: 'Sections: ' }));
    SECS.slice(0, -1).forEach((s, i) => { const b = el('button', { textContent: s[1] }); b.setAttribute('aria-pressed', r.sections.includes(i)); b.title = 'Limit this route to the chosen sections (none chosen = whole track)';
      b.onclick = () => { const j = r.sections.indexOf(i); j >= 0 ? r.sections.splice(j, 1) : r.sections.push(i); changed(); }; secRow.append(b); });
    pick.append(secRow);
    box.append(pick);
    box.append(el('div', { className: 'row' }, el('small', { textContent: lane ? lane.note : 'Unknown lane' }), audition));
    root.append(box);
  });
}
$('preset').append(...Object.keys(PRESETS).map(k => new Option(k, k)));
$('preset').onchange = e => { routes = PRESETS[e.target.value](); changed(); tell('Loaded ' + e.target.value); };
$('addRoute').onclick = () => { routes.push(R('kick', ['halo'], { min: .55, color: '#ffffff' })); changed(); };
$('soloClear').onclick = () => { routes.forEach(r => r.solo = false); changed(); };
const tell = s => { $('msg').textContent = s; };

/* save / export / import */
const STORE = 'ram-event-map-v1:' + MAP.source_audio_sha256;
let saved = {}; try { saved = JSON.parse(localStorage.getItem(STORE) || '{}'); } catch {}
const routingDoc = () => ({ version: 1, kind: 'crest-event-routing', recording: MAP.source_audio_sha256, clock: MAP.clock, nudge_ms: +$('nudge').value || 0,
  patterns: PATTERNS, routes: routes.map(({ id, solo, ...r }) => r) });
function applyDoc(d) {
  if (!d || d.version !== 1 || d.kind !== 'crest-event-routing' || !Array.isArray(d.routes)) throw Error('Not a routing file');
  if (d.recording && d.recording !== MAP.source_audio_sha256) throw Error('Routing was made for a different recording');
  for (const [n, g] of Object.entries(d.patterns || {})) if (/^[01]{16}$/.test(g)) { PATTERNS[n] = g; patternLane(n, g); }
  const ok = d.routes.filter(r => LANE[r.lane] && Object.hasOwn(MODES, r.mode) && Array.isArray(r.targets) && r.targets.every(t => FIX[t]));
  routes = ok.map(r => ({ ...R(r.lane, r.targets), ...r, id: uid++, solo: false, sections: (r.sections || []).filter(i => i >= 0 && i < SECS.length - 1) }));
  $('nudge').value = d.nudge_ms || 0; listPatterns(); changed();
  return d.routes.length - ok.length;
}
function listMixes() { const s = $('mixRecall'); s.replaceChildren(new Option('Recall a saved mix', '')); Object.keys(saved).forEach(n => s.add(new Option(n, n))); }
$('mixSave').onclick = () => { const n = $('mixName').value.trim(); if (!n) return tell('Name the mix first.'); saved[n] = routingDoc(); listMixes(); $('mixRecall').value = n;
  try { localStorage.setItem(STORE, JSON.stringify(saved)); tell('Saved ' + n); } catch { tell('Browser storage is unavailable here. Export the routing JSON to keep it.'); } };
$('mixRecall').onchange = e => { const d = saved[e.target.value]; if (d) { applyDoc(d); $('mixName').value = e.target.value; tell('Loaded ' + e.target.value); } };
function download(name, text, type) { const a = el('a', { href: URL.createObjectURL(new Blob([text], { type })), download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }
$('expRouting').onclick = () => download('crest-event-routing.json', JSON.stringify(routingDoc(), null, 2), 'application/json');
$('impBtn').onclick = () => $('impFile').click();
$('impFile').onchange = async e => { try { const skipped = applyDoc(JSON.parse(await e.target.files[0].text())); tell(skipped ? `Imported; ${skipped} route(s) skipped (unknown lane, rule or fixture).` : 'Imported routing.'); } catch (err) { tell('Could not import: ' + err.message); } e.target.value = ''; };
function allCues() {
  const rows = [];
  for (const r of activeRoutes()) { const ev = routeEvents(r); for (const e of ev) {
    const t = e.ft + r.offset / 1000 + nudge(), [bar, beat, six, dev] = place(t);
    rows.push([t, bar, beat, six, dev, r.lane, e.s, detail(e), targetsFor(r, e, ev).join(' '), colorFor(r, e), r.attack, r.decay]); } }
  return rows.sort((a, b) => a[0] - b[0]);
}
function detail(e) { return [e.slot != null ? 'slot ' + (e.slot + 1) : '', e.side ? 'side ' + e.side : '', e.note ? e.note + (e.midi != null ? ' (' + e.midi + ')' : '') : '', e.key ? e.key : '', e.motif != null ? 'motif ' + e.motif : '', e.loop_id != null ? 'loop ' + e.loop_id : ''].filter(Boolean).join(' · '); }
$('expCues').onclick = () => { const head = 'time_s,bar,beat,sixteenth,grid_ms,lane,strength,detail,fixtures,color,attack_ms,decay_ms';
  download('crest-aerodynamic-cue-sheet.csv', head + '\n' + allCues().map(r => r.map((v, i) => i === 0 ? v.toFixed(3) : typeof v === 'string' && /[, ]/.test(v) ? `"${v}"` : v).join(',')).join('\n'), 'text/csv'); };

/* step patterns */
const bits = Array(16).fill(false);
for (let i = 0; i < 16; i++) { const b = el('button', { textContent: i + 1 }); b.setAttribute('aria-pressed', false); b.onclick = () => { bits[i] = !bits[i]; b.setAttribute('aria-pressed', bits[i]); }; $('steps').append(b); }
const showBits = g => [...$('steps').children].forEach((b, i) => { bits[i] = g[i] === '1'; b.setAttribute('aria-pressed', bits[i]); });
function listPatterns() { const s = $('patLoad'); s.replaceChildren(new Option('Load a pattern', '')); Object.keys(PATTERNS).forEach(n => s.add(new Option(n, n))); }
$('patLoad').onchange = e => { const g = PATTERNS[e.target.value]; if (g) { showBits(g); $('patName').value = e.target.value; } };
$('patSave').onclick = () => { const n = $('patName').value.trim(); if (!n) return tell('Name the pattern.'); if (!bits.some(Boolean)) return tell('Turn on at least one step.');
  PATTERNS[n] = bits.map(Number).join(''); patternLane(n, PATTERNS[n]); listPatterns(); fillLaneSelects(); changed(); tell(`Pattern · ${n} is now a lane every route can use.`); };
function fillLaneSelects() { const s = $('patLane'); s.replaceChildren(); for (const l of LANES) if (l.group !== 'Patterns' && l.group !== 'Structure') s.add(new Option(l.name, l.key)); s.value = 'brim'; }
$('patFrom').onclick = () => { // the most common 16th positions of a measured lane inside the current section
  const l = LANE[$('patLane').value], si = secAt(now()), cnt = Array(16).fill(0); let bars = new Set();
  for (const e of l.events) if (secAt(e.t) === si) { cnt[(e.beat - 1) * 4 + e.six - 1]++; bars.add(e.bar); }
  const nb = Math.max(1, bars.size); showBits(cnt.map(c => c / nb >= .5 ? '1' : '0').join('')); $('patName').value = `${l.name} · ${SECS[si][1]}`;
  tell(`Steps that ${l.name} hits in at least half the bars of ${SECS[si][1]} (${nb} bars).`); };
for (const [n, g] of Object.entries(PATTERNS)) patternLane(n, g);
listPatterns(); fillLaneSelects(); listMixes();

/* ---------- timeline ---------- */
const tl = $('timeline'), tx = tl.getContext('2d'), ov = $('overview'), ox = ov.getContext('2d');
const LABEL_W = 170, ROW_H = 17, HEAD_H = 34;
let windowBars = 8, view0 = 0;
const ZOOMS = [[2, '2 bars'], [4, '4'], [8, '8'], [16, '16'], [32, '32'], [0, 'All']];
for (const [b, t] of ZOOMS) { const k = el('button', { textContent: t }); k.setAttribute('aria-pressed', b === windowBars); k.onclick = () => { windowBars = b; [...$('zooms').children].forEach(c => c.setAttribute('aria-pressed', c === k)); drawTimeline(); }; $('zooms').append(k); }
function visibleLanes() { return LANES; }
function routeColorForLane(key) { const r = activeRoutes().find(r => r.lane === key); return r ? (r.colorKind === 'fixed' ? r.color : '#cfe6ff') : null; }
function viewSpan() { return windowBars ? windowBars * 4 * BEAT : DUR; }
function sizeTimeline() { const w = tl.clientWidth * devicePixelRatio, h = (HEAD_H + visibleLanes().length * ROW_H + 6) * devicePixelRatio;
  if (tl.width !== w || tl.height !== h) { tl.width = w; tl.height = h; tl.style.height = h / devicePixelRatio + 'px'; }
  const ow = ov.clientWidth * devicePixelRatio; if (ov.width !== ow) { ov.width = ow; ov.height = 34 * devicePixelRatio; } }
const SEC_COLORS = ['#2b2f36', '#3a3020', '#3d2222', '#1d3346', '#2c3a22', '#3d2222', '#2a2340', '#3a2d1f', '#222'];
function drawTimeline() {
  sizeTimeline(); const dpr = devicePixelRatio, W = tl.width / dpr, t = now();
  const span = viewSpan();
  if ($('follow').checked && windowBars) view0 = clamp(t - span * .25, 0, Math.max(0, DUR - span)); if (!windowBars) view0 = 0;
  const X = s => LABEL_W + (s - view0) / span * (W - LABEL_W - 8);
  tx.setTransform(dpr, 0, 0, dpr, 0, 0); tx.fillStyle = '#000'; tx.fillRect(0, 0, W, tl.height / dpr);
  const lanes = visibleLanes(), H = HEAD_H + lanes.length * ROW_H;
  // sections band
  SECS.forEach((s, i) => { const a = X(s[0]), b = X(SECS[i + 1] ? SECS[i + 1][0] : DUR); if (b < LABEL_W || a > W) return;
    tx.fillStyle = SEC_COLORS[i % SEC_COLORS.length]; tx.fillRect(Math.max(a, LABEL_W), 0, b - Math.max(a, LABEL_W), 14);
    tx.fillStyle = '#cfd6dd'; tx.font = '11px Helvetica, Arial'; tx.fillText(s[1], Math.max(a, LABEL_W) + 4, 11); });
  // bar / beat grid
  const firstBar = Math.max(1, Math.floor((view0 - T0) / (4 * BEAT))), lastBar = Math.ceil((view0 + span - T0) / (4 * BEAT)) + 1;
  const showBeats = span / BEAT < 80, every = span / (4 * BEAT) > 40 ? 8 : span / (4 * BEAT) > 16 ? 4 : 1;
  tx.font = '10px ui-monospace, Menlo, monospace';
  for (let b = firstBar; b <= lastBar; b++) { const tb = T0 + (b - 1) * 4 * BEAT, x = X(tb); if (x < LABEL_W || x > W) continue;
    if ((b - 1) % every === 0) { tx.fillStyle = '#7d8791'; tx.fillText(String(b), x + 3, 27); }
    tx.fillStyle = (b - 1) % 4 === 0 ? '#2e353d' : '#1c2127'; tx.fillRect(x, 16, 1, H - 16);
    if (showBeats) for (let k = 1; k < 4; k++) { const xb = X(tb + k * BEAT); tx.fillStyle = '#121519'; tx.fillRect(xb, HEAD_H, 1, H - HEAD_H); } }
  // lanes
  lanes.forEach((l, i) => {
    const y = HEAD_H + i * ROW_H, col = routeColorForLane(l.key);
    tx.fillStyle = i % 2 ? '#050607' : '#08090b'; tx.fillRect(0, y, W, ROW_H);
    tx.fillStyle = col ? '#e9edf1' : '#5f6872'; tx.font = '11px Helvetica, Arial'; tx.fillText(l.name.slice(0, 26), 8, y + 12);
    if (col) { tx.fillStyle = col; tx.fillRect(0, y + 3, 3, ROW_H - 6); }
    const ev = l.events, a = lowerBound(ev, view0 - .5), base = col || '#3d454e';
    for (let j = a; j < ev.length && ev[j].t <= view0 + span + .5; j++) {
      const e = ev[j], x = X(e.t + nudge()); if (x < LABEL_W) continue;
      const h = 3 + (ROW_H - 6) * e.s, recent = t - (e.t + nudge());
      tx.fillStyle = recent >= 0 && recent < .12 ? '#ffffff' : base;
      tx.fillRect(x - (span < 20 ? 1 : .5), y + ROW_H - 2 - h, span < 20 ? 2.5 : 1.2, h);
    }
  });
  // envelope for the outro synth under its lane
  const syn = MAP.envelopes.synth, si = lanes.findIndex(l => l.key === 'synth');
  if (si >= 0) { const y = HEAD_H + si * ROW_H; tx.strokeStyle = '#6f4fbf'; tx.beginPath();
    for (let k = 0; k < syn.level.length; k++) { const x = X(syn.start + k / syn.fps); if (x < LABEL_W || x > W) continue; const yy = y + ROW_H - 2 - (ROW_H - 4) * (+syn.level[k] / 9); k ? tx.lineTo(x, yy) : tx.moveTo(x, yy); } tx.stroke(); }
  // playhead
  const px = X(t); if (px >= LABEL_W && px <= W) { tx.fillStyle = '#fff'; tx.fillRect(px, 0, 1.5, H); }
  drawOverview(t);
}
function lowerBound(ev, t) { let lo = 0, hi = ev.length; while (lo < hi) { const m = (lo + hi) >> 1; if (ev[m].t < t) lo = m + 1; else hi = m; } return lo; }
function drawOverview(t) {
  const dpr = devicePixelRatio, W = ov.width / dpr, H = 34, X = s => s / DUR * W; ox.setTransform(dpr, 0, 0, dpr, 0, 0); ox.fillStyle = '#000'; ox.fillRect(0, 0, W, H);
  SECS.forEach((s, i) => { ox.fillStyle = SEC_COLORS[i % SEC_COLORS.length]; ox.fillRect(X(s[0]), 0, X(SECS[i + 1] ? SECS[i + 1][0] : DUR) - X(s[0]), H); });
  // density of routed hits
  const bins = new Float32Array(Math.ceil(W)); for (const r of activeRoutes()) for (const e of routeEvents(r)) bins[Math.min(bins.length - 1, Math.floor(X(e.ft)))] += e.s;
  const mx = Math.max(1, ...bins); ox.fillStyle = 'rgba(235,240,245,.55)'; bins.forEach((v, i) => { const h = (H - 6) * Math.sqrt(v / mx); ox.fillRect(i, H - h, 1, h); });
  if (windowBars) { ox.strokeStyle = '#8fd3ff'; ox.strokeRect(X(view0) + .5, .5, X(viewSpan()), H - 1); }
  ox.fillStyle = '#fff'; ox.fillRect(X(t), 0, 2, H);
}
ov.onclick = e => { const r = ov.getBoundingClientRect(); seek((e.clientX - r.left) / r.width * DUR); };
function tlHit(e) {
  const r = tl.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, W = r.width, span = viewSpan();
  const tt = view0 + (x - LABEL_W) / (W - LABEL_W - 8) * span, i = Math.floor((y - HEAD_H) / ROW_H), l = visibleLanes()[i];
  return { x, tt, l };
}
tl.onclick = e => { const h = tlHit(e); if (h.x > LABEL_W) seek(h.tt); };
tl.onmousemove = e => {
  const h = tlHit(e), tip = $('tip'); if (!h.l || h.x < LABEL_W) { tip.style.display = 'none'; return; }
  const ev = h.l.events, k = lowerBound(ev, h.tt), span = viewSpan(), tol = span / tl.clientWidth * 6;
  const cand = [ev[k - 1], ev[k]].filter(Boolean).sort((a, b) => Math.abs(a.t - h.tt) - Math.abs(b.t - h.tt))[0];
  if (!cand || Math.abs(cand.t - h.tt) > tol) { tip.innerHTML = `${h.l.name}<br><span style="color:#9aa3ad">${h.l.source}</span>`; }
  else { const rs = activeRoutes().filter(r => r.lane === h.l.key), fixes = [];
    for (const r of rs) { const rev = routeEvents(r), m = rev.find(x => x.t === cand.t); if (m) fixes.push(targetsFor(r, m, rev).join(', ')); }
    tip.innerHTML = `<b>${h.l.name}</b><br>${fmt(cand.t)} · bar ${cand.bar}.${cand.beat}.${cand.six} · grid ${cand.dev > 0 ? '+' : ''}${cand.dev} ms<br>strength ${cand.s.toFixed(2)}${detail(cand) ? ' · ' + detail(cand) : ''}<br>${fixes.length ? '→ ' + fixes.join(' | ') : '<span style="color:#9aa3ad">not routed</span>'}`; }
  tip.style.display = 'block'; tip.style.left = Math.min(innerWidth - 350, e.clientX + 14) + 'px'; tip.style.top = e.clientY + 14 + 'px';
};
tl.onmouseleave = () => $('tip').style.display = 'none';

/* ---------- cue sheet + timing check ---------- */
let lastCueDraw = -1;
function drawCues() {
  const t = now(), rows = [];
  for (const r of activeRoutes()) { const ev = routeEvents(r); let i = Math.max(0, lastIndexAtOrBefore(ev, t - nudge() - r.offset / 1000 - .25));
    for (let c = 0; i < ev.length && c < 14; i++, c++) { const e = ev[i]; rows.push([e.ft + r.offset / 1000 + nudge(), r, e, ev]); } }
  rows.sort((a, b) => a[0] - b[0]);
  const upcoming = rows.filter(r => r[0] >= t - .25);
  $('cues').replaceChildren(...upcoming.slice(0, 16).map(([tt, r, e, ev]) => { const [bar, beat, six, dev] = place(tt);
    const tr = el('tr', { className: tt <= t && t - tt < .25 ? 'now' : '' });
    const sw = `<span class="sw" style="display:inline-block;width:9px;height:9px;border-radius:2px;background:${colorFor(r, e)};margin-right:5px"></span>`;
    tr.innerHTML = `<td class="mono">${fmt(tt)}</td><td class="mono">${bar}.${beat}.${six}</td><td class="mono">${dev > 0 ? '+' : ''}${dev}</td><td>${LANE[r.lane].name}${detail(e) ? ' · ' + detail(e) : ''}</td><td>${sw}${targetsFor(r, e, ev).join(' ')}</td>`;
    return tr; }));
}
function drawTiming() {
  const kick = LANES.filter(l => ['kick', 'brim', 'phrase', 'lead', 'hats', 'bell'].includes(l.key));
  $('clockNote').innerHTML = `Shared clock: ${MAP.clock.bpm} BPM, bar 1 at ${MAP.clock.t0}s, one 16th = ${(BEAT / 4 * 1000).toFixed(1)} ms. Offsets are measured event time minus the nearest 16th. A median offset near zero means the lane sits on the clock; a steady signed offset is a lane that runs early or late and is worth a route offset or a clock nudge. Bass, chord, loop and motif lanes are built on the grid, so they read 0.`;
  $('timing').replaceChildren(...LANES.filter(l => l.group !== 'Patterns').map(l => { const tr = el('tr');
    tr.innerHTML = `<td>${l.name}</td><td class="mono">${l.events.length}</td><td class="mono">${l.stats.abs ?? '–'} ms</td><td class="mono">${l.stats.signed > 0 ? '+' : ''}${l.stats.signed ?? '–'} ms</td><td class="dim">${l.source}</td>`; return tr; }));
}

/* ---------- loop ---------- */
function clockText(t) { const [bar, beat, six] = place(t); return `${fmt(t)} · bar <b>${bar}</b>.${beat}.${six} · ${SECS[secAt(t)][1]}`; }
let lastT = -1;
function frame() {
  const t = now();
  if (playing && t >= DUR) setPlay(false);
  schedule();
  if (t !== lastT || playing) { drawStage(t); drawTimeline(); $('clock').innerHTML = clockText(t);
    if (Math.abs(t - lastCueDraw) > .08) { drawCues(); lastCueDraw = t; } lastT = t; }
  requestAnimationFrame(frame);
}
$('labels').onchange = $('ghost').onchange = () => drawStage(now());
$('nudge').onchange = () => { resetClicks(); changed(); };
addEventListener('resize', () => drawTimeline());
drawRoutes(); drawTiming(); seek(0);
const start = new URLSearchParams(location.hash.slice(1)).get('t'); if (start) seek(+start);
requestAnimationFrame(frame);
