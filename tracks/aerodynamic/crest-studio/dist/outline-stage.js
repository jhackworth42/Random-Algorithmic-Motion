// A 960 × 540 stage surrounds the separately rendered, square helmet plate.
function drawOutlineStage(canvas, time, hits, threshold, enabled) {
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (!enabled) return;
  const last = hits.findLast(([at, strength]) => at <= time && strength >= threshold);
  if (!last) return;
  const age = time - last[0];
  if (age >= 0.47) return;
  const ease = (a, b) => {
    const v = Math.max(0, Math.min(1, (age - a) / (b - a)));
    return v * v * (3 - 2 * v);
  };
  const envelope = ease(-0.028, 0.045) * (1 - ease(0.15, 0.47));
  const decay = Math.exp(-age / 0.27);
  const front = 480 - 960 * (0.52 - 0.337 * ease(0, 0.24));
  function line(a, b, color, width) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(...a);
    ctx.lineTo(...b);
    ctx.stroke();
  }
  function point(i, j) {
    return [27 + (220*i + 196*j)/3, 359 - 290*j/3];
  }
  for (const side of [1, -1]) {
    ctx.save();
    ctx.scale(canvas.width/960, canvas.height/540);
    if (side < 0) { ctx.translate(960, 0); ctx.scale(-1, 1); }
    ctx.globalAlpha = Math.min(1, envelope * (0.22 + 0.88 * decay));
    for (let j = 0; j <= 3; j++) {
      for (let i = 0; i+j <= 3; i++) {
        const a = point(i,j);
        if (i+j < 3) {
          line(a, point(i+1,j), '#4d191b', 1.15);
          line(a, point(i,j+1), '#a72a26', 1.15);
        }
        if (i > 0) line(a, point(i-1,j+1), '#5d1f20', 1.15);
      }
    }
    line(point(0,0), point(0,3), '#c0352d', 1.6);
    const band = ctx.createLinearGradient(front-96,0,front+96,0);
    for (const stop of [0,.25,.5,.75,1]) {
      const amp = .15 + .38*decay + 1.08*Math.exp(-Math.pow((stop-.5)*3,2))*(1-ease(.20,.43));
      band.addColorStop(stop, 'rgba(234,55,37,' + Math.min(1,amp) + ')');
    }
    ctx.globalAlpha = envelope;
    for (const [outer,inner] of [[-84,288],[9,300],[78,311]]) line([outer,544],[inner,357],band,1.65);
    ctx.restore();
  }
}
