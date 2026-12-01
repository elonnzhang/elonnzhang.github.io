/* NoLE cube: animate the homepage ASCII drawing.
   - boot: glyphs decode from noise, radiating out from the apex
   - flow: the dotted fabric on the right face streams like a current
   - glint: a diagonal band sweeps the strokes, lifting their ink density
   - pointer: hover agitates nearby glyphs; click/tap sends a shockwave
   Reduced-motion users (and E-Ink) keep the static drawing. */
(() => {
  const pre = document.querySelector(".nole-ascii pre");
  if (!pre) return;
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  if (document.documentElement.classList.contains("eink")) return;

  const src = pre.textContent.split("\n");
  const rows = src.length;
  const cols = Math.max(...src.map((l) => l.length));
  const grid = src.map((l) => l.padEnd(cols, " ").split(""));

  const NOISE = "#%&@*+=:-~/\\<>";
  const LIFT = { ".": ":", ":": "+", "+": "#", "#": "@", "-": "=", "`": "'", "'": "`" };
  const INK = new Set(["#", "+", ":", "*", "@", "%"]);

  // Center crease: the column of the inner vertical edge.
  const crease = (() => {
    const counts = new Map();
    grid.forEach((row) => row.forEach((ch, c) => {
      if (ch === "|" && c > 0 && c < cols - 1) counts.set(c, (counts.get(c) || 0) + 1);
    }));
    let best = Math.floor(cols / 2), n = 0;
    counts.forEach((v, c) => { if (v > n) { n = v; best = c; } });
    return best;
  })();

  // Top face: the blank rhombus between the apex, the two side corners and
  // the crease top. |dc|/slope + |dr| < mid describes it in cell units.
  const apexC = grid[0].findIndex((ch) => ch !== " ");
  const mid = Math.max(1, grid.findIndex((row) => row[0] !== " "));
  const slope = apexC / mid;
  const onTop = (r, c) => Math.abs(c - apexC) / slope + Math.abs(r - mid) < mid - 1.1;

  // Fabric = isolated dots of the right-face texture (not stroke corners).
  const sep = (ch) => ch === " " || ch === "|";
  const kind = grid.map((row, r) => row.map((ch, c) => {
    if (ch === " ") return onTop(r, c) ? 4 : 0;
    if (ch === "." && c > crease && c > 0 && c < cols - 1 && sep(row[c - 1]) && (sep(row[c + 1]) || row[c + 1] === ":")) return 1;
    if (INK.has(ch)) return 2;
    return 3; // cube edges
  }));

  // Boot reveal order: distance from the apex, with jitter.
  const apex = { r: 0, c: grid[0].findIndex((ch) => ch !== " ") };
  const ASPECT = 1.6; // a cell is ~1.6x taller than wide at line-height .96
  const dist = (r, c, pr, pc) => Math.hypot(c - pc, (r - pr) * ASPECT);
  const maxD = dist(rows - 1, 0, apex.r, apex.c) || 1;
  const reveal = grid.map((row, r) => row.map((_, c) => (dist(r, c, apex.r, apex.c) / maxD) * 1100 + Math.random() * 260));

  const heat = new Float32Array(rows * cols); // pointer agitation, decays
  const waves = []; // click shockwaves {r, c, t0}
  let pointer = null;

  const esc = (ch) => (ch === "<" ? "&lt;" : ch === ">" ? "&gt;" : ch === "&" ? "&amp;" : ch);
  const pick = () => NOISE[(Math.random() * NOISE.length) | 0];

  const GLINT_PERIOD = 5200, GLINT_RUN = 1900;
  const span = cols + rows * 0.9 + 16;

  let t0 = performance.now(), last = 0, running = false, raf = 0;

  function frame() {
    const now = performance.now();
    raf = requestAnimationFrame(frame);
    if (now - last < 45) return; // ~22fps: terminal cadence, cheap
    const dt = Math.min(now - last, 120);
    last = now;
    const t = now - t0;

    // Glint band position along u = c + 0.9r (a slant matching the cube).
    const gp = (t - 1300) % GLINT_PERIOD;
    const gu = t > 1300 && gp < GLINT_RUN ? (gp / GLINT_RUN) * span - 8 : -999;

    if (pointer) {
      const { r: pr, c: pc } = pointer;
      for (let r = Math.max(0, (pr - 4) | 0); r <= Math.min(rows - 1, (pr + 4) | 0); r++)
        for (let c = Math.max(0, (pc - 7) | 0); c <= Math.min(cols - 1, (pc + 7) | 0); c++) {
          const d = dist(r, c, pr, pc);
          if (d < 6.5) heat[r * cols + c] = Math.max(heat[r * cols + c], 1 - d / 6.5);
        }
    }
    for (let i = waves.length - 1; i >= 0; i--) if (now - waves[i].t0 > 1400) waves.splice(i, 1);

    const decay = Math.pow(0.0025, dt / 1000);
    let html = "";
    for (let r = 0; r < rows; r++) {
      let line = "";
      for (let c = 0; c < cols; c++) {
        const base = grid[r][c];
        const k = kind[r][c];
        const i = r * cols + c;
        heat[i] *= decay;
        if (k === 0) { line += " "; continue; }

        if (t < reveal[r][c]) {
          line += k === 4 ? " " : reveal[r][c] - t < 160 ? `<b class="g">${esc(pick())}</b>` : Math.random() < 0.55 ? esc(pick()) : " ";
          continue;
        }

        let ch = base, cls = "";
        if (k === 4) {
          // Isometric ripple: circles on the top plane are 2:1 ellipses on
          // screen. Rings spread from the center and thin out toward the rim.
          const d = Math.hypot((c - apexC) / slope, r - mid);
          const edge = 1 - d / (mid - 1);
          const v = Math.sin(d * 2.1 - t * 0.0048) * Math.min(1, (t - reveal[r][c]) / 900);
          const swirl = Math.sin(Math.atan2(r - mid, (c - apexC) / slope) * 3 + t * 0.0011);
          ch = v > 0.9 - edge * 0.25 ? (d < 1.2 ? "o" : edge > 0.35 && swirl > 0.2 ? "~" : "-")
             : v > 0.62 && (r + c) % 2 ? "." : " ";
          if (d < 0.45) { ch = v > 0 ? "@" : "o"; cls = "a"; }
        }
        if (k === 1) {
          const v = Math.sin(c * 0.42 + r * 0.7 - t * 0.0034) + 0.45 * Math.sin(c * 0.13 - r * 0.31 - t * 0.0017);
          ch = v > 0.95 ? ":" : v < -0.85 ? " " : ".";
          if (v > 1.25) cls = "a";
        }

        const du = Math.abs(c + r * 0.9 - gu);
        if (k === 4) {
          if (du < 2.2 && ch !== " ") cls = "g";
        } else if (du < 3.2 && k !== 1) {
          ch = du < 1.4 ? LIFT[base] || base : base;
          cls = "g";
        } else if (du < 2.2 && k === 1) {
          ch = ":"; cls = "g";
        }

        for (const w of waves) {
          const ring = (now - w.t0) * 0.045;
          if (Math.abs(dist(r, c, w.r, w.c) - ring) < 1.4) { ch = k === 1 ? "*" : pick(); cls = "g"; }
        }

        const h = heat[i];
        if (h > 0.08) {
          if (Math.random() < h * 0.9) ch = k === 1 ? (h > 0.5 ? "*" : ":") : pick();
          if (h > 0.3) cls = "g";
        }

        line += cls ? `<b class="${cls}">${esc(ch)}</b>` : esc(ch);
      }
      html += (r ? "\n" : "") + line; // keep padding so the box never resizes
    }
    pre.innerHTML = html;
  }

  function start() { if (!running) { running = true; last = performance.now(); raf = requestAnimationFrame(frame); } }
  function stop() { running = false; cancelAnimationFrame(raf); }

  let visible = true;
  const sync = () => (visible && !document.hidden ? start() : stop());
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; sync(); }).observe(pre);
  document.addEventListener("visibilitychange", sync);

  const cellAt = (e) => {
    const b = pre.getBoundingClientRect();
    return { c: ((e.clientX - b.left) / b.width) * cols, r: ((e.clientY - b.top) / b.height) * rows };
  };
  pre.addEventListener("pointermove", (e) => { pointer = cellAt(e); });
  pre.addEventListener("pointerleave", () => { pointer = null; });
  pre.addEventListener("pointerdown", (e) => { const p = cellAt(e); waves.push({ ...p, t0: performance.now() }); });

  pre.classList.add("is-live");
  t0 = performance.now();
  sync();
})();
