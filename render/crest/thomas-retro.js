/* Front-view Thomas study in tube strokes, segmented cells and fine filaments. */
const THOMAS_FRAME = [
  'M -0.79 0.04 L -0.79 -0.21 C -0.76 -0.61 -0.49 -0.84 0 -0.85 C 0.49 -0.84 0.76 -0.61 0.79 -0.21 L 0.79 0.04',
  'M -0.80 -0.12 L -0.91 -0.04 L -0.91 0.26 L -0.78 0.35 L -0.67 0.58 L -0.42 0.72 L 0.42 0.72 L 0.67 0.58 L 0.78 0.35 L 0.91 0.26 L 0.91 -0.04 L 0.80 -0.12',
  'M -0.72 -0.18 Q 0 -0.27 0.72 -0.18 L 0.65 0.07 Q 0 0.15 -0.65 0.07 Z',
].map(path => new Path2D(path));

const THOMAS_PITCHES = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];

function thomasRiffDrive(t) {
  const window = COVERAGE?.auditions.find(riff => riff.start <= t && t < riff.end);
  const hit = window?.events.findLast(event => event[0] <= t);
  if (!hit || t - hit[0] > 0.24) return null;
  const [time, strength, pitch] = hit;
  const index = THOMAS_PITCHES.indexOf(pitch);
  return {gain: strength * Math.exp(-(t - time) * 12), index, label: window.label};
}

function drawThomasRetro(canvas, t, drives) {
  const ctx = canvas.getContext('2d');
  const {width, height} = canvas;
  const scale = Math.min(width, height) * 0.41;
  const phase = Math.floor(t * 24) / 24;
  const color = EL.harmony ? blendHex(HARM.c[0], '#afcbef', 0.32) : '#92c7ff';
  const warm = EL.harmony ? blendHex(HARM.c[1], '#ffbd72', 0.28) : '#ffc786';
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#020306';
  ctx.fillRect(0, 0, width, height);
  ctx.translate(width / 2, height * 0.53);
  ctx.scale(scale, scale);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.globalCompositeOperation = 'lighter';

  function stroke(path, tint, gain, weight = 0.004) {
    if (gain < 0.012) return;
    ctx.strokeStyle = tint;
    if (gain > 0.23) {
      ctx.globalAlpha = Math.min(0.25, gain * 0.23);
      ctx.lineWidth = weight * 4;
      ctx.stroke(path);
    }
    ctx.globalAlpha = Math.min(1, gain * 1.28);
    ctx.lineWidth = weight;
    ctx.stroke(path);
  }

  const bell = EL.bell ? drives.bell : 0;
  const bass = EL.bass ? drives.bass : 0;
  const hats = EL.hats ? drives.hats : 0;
  const introTint = t < SECS[1][0] ? '#ffd17d' : color;

  // Retain a legible brow, jaw and side modules while leaving the face open.
  THOMAS_FRAME.forEach((path, i) => {
    stroke(path, introTint, 0.18 + bass * 0.21 + bell * (i === 2 ? 0.41 : 0.24), 0.006);
    stroke(path, '#edf5ff', 0.11 + bell * 0.3, 0.0024);
  });

  if (bell > 0.015 || bass > 0.04) {
    for (const side of [-1, 1]) {
      for (let strand = 0; strand < 12; strand++) {
        const u = strand / 11;
        const bend = 0.19 * Math.sin(phase * 2 + u * 5);
        const path = new Path2D();
        path.moveTo(side * (0.12 + u * 0.44), -0.77 + u * 0.13);
        path.bezierCurveTo(side * (0.88 + bend), -0.63, side * (0.98 - u * 0.37), 0.27,
                           side * (0.55 + bend * 0.6 - u * 0.14), 0.59 + u * 0.12);
        stroke(path, introTint, (0.23 + 0.28 * u) * (bell + bass), 0.002);
      }
    }
  }

  // Phosphor cells only occupy the visor when their own cue is active.
  const riff = EL.lead ? thomasRiffDrive(t) : null;
  const nearest = riff?.index >= 0 ? Math.round(riff.index * 19 / 11) : 9.5;
  for (let col = 0; col < 20; col++) {
    const x = -0.62 + col * (1.24 / 19);
    const cell = hats * EQ32[16 + Math.floor(col * 0.8)] * 0.55;
    const riffGlow = (riff?.gain || 0) * Math.exp(-Math.abs(col - nearest) / 2.1);
    const gain = Math.max(cell, riffGlow);
    if (gain < 0.02) continue;
    ctx.globalAlpha = Math.min(1, gain * 1.15);
    ctx.fillStyle = riffGlow > cell ? warm : color;
    ctx.fillRect(x - 0.018, -0.075 - cell * 0.10, 0.036, 0.021 + Math.max(cell * 0.18, riffGlow * 0.055));
  }

  const last = EL.lead ? lastNote(t) : -1;
  if (last >= 0) {
    // The existing lead battle owns the authored solo. Other passages use riff candidates.
    const inSolo = secAt(t)[1] === 'Solo';
    const note = LN[last];
    const age = t - note[0];
    const noteColor = EL.harmony ? blendHex(rgbHex(HP[HK[note[4]]][0]), '#bacff5', 0.26) : color;
    if (inSolo && age < 0.22) {
      const gain = Math.pow(note[1], 0.75) * Math.exp(-age / 0.075);
      const side = note[3] % 2 === 0 ? -1 : 1;
      for (let line = 0; line < 11; line++) {
        const path = new Path2D();
        const v = line / 10;
        if (note[2] === 'lr') {
          path.moveTo(side * (0.06 + v * 0.54), -0.17);
          path.quadraticCurveTo(side * (0.23 + v * 0.55), 0.14, side * (0.19 + v * 0.49), 0.58 - v * 0.18);
        } else if (note[2] === 'ud') {
          const y = side === -1 ? -0.73 + v * 0.52 : 0.21 + v * 0.41;
          path.moveTo(-0.69 + v * 0.23, y);
          path.quadraticCurveTo(0, y - 0.13, 0.69 - v * 0.23, y);
        } else {
          const x = -0.62 + 1.24 * (note[3] % 8) / 7 + (v - 0.5) * 0.16;
          path.moveTo(x * 0.6, -0.67);
          path.quadraticCurveTo(x + v * 0.08, -0.07, x * 0.78, 0.58);
        }
        stroke(path, noteColor, gain * (0.32 + 0.43 * v), 0.004 + 0.004 * v);
      }
    }
  }

  if (EL.kick && CTRL.pulse !== 'off') {
    for (const [hit, strength] of recentBig(t, 0.62, CTRL.th)) {
      const age = t - hit;
      const ring = new Path2D();
      const radius = 0.93 + age * 0.72;
      ring.ellipse(0, 0.08, radius, radius * 0.75, 0, 0, 2 * Math.PI);
      stroke(ring, color, strength * Math.exp(-age * 5) * 0.47, 0.005);
    }
  }

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 0.09;
  ctx.fillStyle = '#000';
  ctx.globalCompositeOperation = 'source-over';
  for (let y = 1; y < height; y += 3) ctx.fillRect(0, y, width, 1);
  ctx.globalAlpha = 1;
}
