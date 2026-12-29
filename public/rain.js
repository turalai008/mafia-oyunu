// Yağış: yalnız gecə, səhifə görünəndə və hərəkət azaldılmayıbsa.
const cv = document.getElementById('rain'), g = cv.getContext('2d');
const still = matchMedia('(prefers-reduced-motion: reduce)');
let drops = [], level = 1, goal = 1, on = false, last = 0;
function size() {
  const k = Math.min(devicePixelRatio, 1.5);
  cv.width = innerWidth * k; cv.height = innerHeight * k; g.setTransform(k, 0, 0, k, 0, 0);
  drops = Array.from({ length: Math.min(170, innerWidth / 6) }, () => ({ x: Math.random() * 1.2, y: Math.random(), z: 0.35 + Math.random() * 0.65 }));
}
function frame(t) {
  const dt = Math.min(0.05, (t - last) / 1000); last = t;
  level += (goal - level) * dt * 0.8;
  g.clearRect(0, 0, innerWidth, innerHeight);
  if (level < 0.02 && goal === 0) { on = false; return; }
  for (const d of drops) {
    d.y += dt * (1.1 + d.z * 1.2); d.x -= dt * 0.09;
    if (d.y > 1.05) { d.y = -0.1; d.x = Math.random() * 1.2; }
    const x = d.x * innerWidth, y = d.y * innerHeight, l = 12 + d.z * 26;
    g.strokeStyle = `rgba(236,208,160,${0.17 * d.z * level})`; g.lineWidth = d.z;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x - l * 0.06, y + l); g.stroke();
  }
  requestAnimationFrame(frame);
}
export function rain(yes) {
  goal = yes && !still.matches ? 1 : 0;
  if (goal && !on) { on = true; last = performance.now(); requestAnimationFrame(frame); }
}
addEventListener('resize', size); size();
