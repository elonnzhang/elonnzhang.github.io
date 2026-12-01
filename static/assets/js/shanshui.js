// 高山流水: ASCII landscape in the empty gutters beside an article.
//
// After 伯牙 and 钟子期 (《列子·汤问》): "峨峨兮若泰山，洋洋兮若江河".
//
//   left   高山  three ranges (far ridge, middle, near) with pines, a
//               pavilion and cun hatching on the shaded flanks; cloud round
//               the waist of the mountain, a waterfall through the gap into
//               a pool, birds overhead; in the bottom-left corner 子期 the
//               woodcutter sits by a campfire, listening
//   right  流水  a stream winding down past rocks and a bridge into a lake,
//               where 伯牙 plays the qin on a drifting boat and the sound
//               spreads over the water; the stream starts below the TOC, so
//               folding the TOC away reveals the rest of it. The 流水 seal
//               is stamped in the bottom-right corner.
//
// Water speeds up while the reader scrolls and settles when they stop. Shown
// only when the gutters exist (>=1360px, see tui-patch.css); skipped on
// E-Ink, drawn once and frozen for prefers-reduced-motion.
(function () {
  "use strict";

  var root = document.documentElement;
  var article = document.querySelector("article.post");
  if (!article || !article.querySelector(".article-heading") ||
      root.classList.contains("eink")) {
    return;
  }

  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var wide = window.matchMedia("(min-width: 1360px)");
  var toc = document.querySelector(".toc");

  function hash(x, y) {
    var h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
    return h - Math.floor(h);
  }

  function panel(side, seal, verse) {
    var el = document.createElement("div");
    var pre = document.createElement("pre");
    var mark = document.createElement("span");
    el.className = "shanshui shanshui--" + side;
    el.setAttribute("aria-hidden", "true");
    mark.className = "shanshui__mark";
    var stamp = document.createElement("span");
    var line = document.createElement("span");
    stamp.className = "shanshui__seal";
    stamp.textContent = seal;
    line.className = "shanshui__verse";
    line.textContent = verse;
    mark.appendChild(stamp);
    mark.appendChild(line);
    el.appendChild(pre);
    el.appendChild(mark);
    document.body.appendChild(el);
    return { el: el, pre: pre, seal: mark };
  }

  // 《列子·汤问》: 伯牙鼓琴，志在高山……志在流水，钟子期曰——
  var left = panel("left", "高山", "峨峨兮若泰山");
  var right = panel("right", "流水", "洋洋兮若江河");
  root.classList.add("has-shanshui");
  if (toc) root.classList.add("has-shanshui-toc");

  /* --- grid ---------------------------------------------------------------- */

  function Grid(w, h) {
    this.w = w;
    this.h = h;
    this.ch = new Array(w * h);
    this.cl = new Array(w * h);
    this.clear();
  }
  Grid.prototype.clear = function () {
    for (var i = 0; i < this.ch.length; i += 1) { this.ch[i] = " "; this.cl[i] = ""; }
  };
  Grid.prototype.put = function (r, c, ch, cl) {
    if (r < 0 || c < 0 || r >= this.h || c >= this.w) return;
    this.ch[r * this.w + c] = ch;
    this.cl[r * this.w + c] = cl;
  };
  Grid.prototype.blank = function (r, c) {
    return r >= 0 && c >= 0 && r < this.h && c < this.w && this.ch[r * this.w + c] === " ";
  };
  Grid.prototype.html = function (from) {
    var out = [];
    for (var r = from || 0; r < this.h; r += 1) {
      var line = "";
      var open = "";
      for (var c = 0; c < this.w; c += 1) {
        var i = r * this.w + c;
        var cl = this.ch[i] === " " ? open : this.cl[i];
        if (cl !== open) {
          if (open) line += "</b>";
          if (cl) line += '<b class="' + cl + '">';
          open = cl;
        }
        line += this.ch[i];
      }
      if (open) line += "</b>";
      out.push(line);
    }
    return out.join("\n");
  };

  /* --- geometry ------------------------------------------------------------ */

  var cw = 6.75;
  var lh = 13;
  var L = null;
  var R = null;
  var scene = null;

  function measure() {
    var probe = document.createElement("span");
    probe.textContent = "0000000000";
    left.pre.textContent = "";
    left.pre.appendChild(probe);
    var box = probe.getBoundingClientRect();
    cw = box.width / 10 || cw;
    lh = parseFloat(getComputedStyle(left.pre).lineHeight) || box.height || lh;
    left.pre.textContent = "";

    var a = article.getBoundingClientRect();
    var vw = root.clientWidth;
    var gutterL = Math.max(0, a.left);
    var gutterR = Math.max(0, vw - a.right);
    left.el.style.width = gutterL + "px";
    right.el.style.width = gutterR + "px";

    var rows = Math.max(24, Math.floor(window.innerHeight / lh));
    var colsL = Math.max(20, Math.min(46, Math.floor((gutterL - 48) / cw)));
    var colsR = Math.max(16, Math.min(46, Math.floor((gutterR - 56) / cw)));

    L = new Grid(colsL, rows);
    R = new Grid(colsR, rows);
    scene = buildScene(colsL, rows);
    scene.lake = Math.min(rows, Math.max(8, Math.floor(12 * 15 / lh)));
    scene.stream = buildStream(colsR, rows, scene.lake);
    fire = makeFire(colsL >= 30 ? 9 : 0, 7);
  }

  // A mountain range as a ridge profile: for each column, the row of the
  // ridge (lower row = higher ground). Each peak has its own left and right
  // slope (rows per column, <= 1 so the ridge reads as clean / and \).
  function range(w, peaks, floor) {
    var out = [];
    for (var c = 0; c < w; c += 1) {
      var best = floor;
      var owner = -1;
      for (var i = 0; i < peaks.length; i += 1) {
        var p = peaks[i];
        var d = c - p.c;
        var row = p.r + (d < 0 ? -d * p.sl : d * p.sr);
        if (row < best) { best = row; owner = i; }
      }
      out.push({ r: Math.round(best), owner: owner });
    }
    return out;
  }

  function buildScene(w, h) {
    var pool = Math.round(h * 0.84);
    var far = range(w, [
      { c: w * 0.18, r: h * 0.13, sl: 0.5, sr: 0.45 },
      { c: w * 0.58, r: h * 0.07, sl: 0.45, sr: 0.55 },
      { c: w * 0.95, r: h * 0.15, sl: 0.5, sr: 0.5 }
    ], h);
    var mid = range(w, [
      { c: w * 0.02, r: h * 0.3, sl: 0.6, sr: 0.6 },
      { c: w * 0.46, r: h * 0.24, sl: 0.65, sr: 0.6 },
      { c: w * 0.86, r: h * 0.28, sl: 0.6, sr: 0.7 }
    ], h);
    // The near range: 高山 itself on the left, a lower shoulder on the right,
    // the waterfall in the gap between them.
    var nearPeaks = [
      { c: w * 0.3, r: h * 0.19, sl: 0.95, sr: 0.85 },
      { c: w * 0.9, r: h * 0.4, sl: 0.9, sr: 1 }
    ];
    var near = range(w, nearPeaks, pool);
    var fall = Math.round(w * 0.6);
    for (var c = Math.round(w * 0.45); c <= Math.round(w * 0.75); c += 1) {
      if (near[c].r > near[fall].r) fall = c;
    }
    return {
      w: w, h: h, far: far, mid: mid, near: near, peaks: nearPeaks, pool: pool,
      fall: fall, fallTop: near[fall].r,
      haze: Math.round(h * 0.19), cloud: Math.round(h * 0.42)
    };
  }

  /* --- left: 高山 ---------------------------------------------------------- */

  function ridgeChar(rs, c) {
    var here = rs[c].r;
    var a = c > 0 ? rs[c - 1].r : here;
    var b = c < rs.length - 1 ? rs[c + 1].r : here;
    if (a > here && b > here) return "^";
    if (a < here && b < here) return "v";
    if (b < here || a > here) return "/";
    if (a < here || b > here) return "\\";
    return "_";
  }

  function mist(g, top, rows, t, rate, thresh) {
    var drift = t * rate;
    for (var r = top; r < top + rows; r += 1) {
      var k = r - top;
      for (var c = 0; c < g.w; c += 1) {
        var m = Math.sin((c + drift * (1 + k * 0.3)) * 0.38 + k * 1.9) +
          Math.sin((c - drift * 0.55) * 0.13 + k * 0.7);
        var edge = 1 - Math.abs(k - (rows - 1) / 2) / rows;
        if (m * edge > thresh) g.put(r, c, m * edge > thresh + 0.45 ? "~" : "-", "m");
      }
    }
  }

  function drawLeft(t) {
    var g = L;
    var s = scene;
    var w = g.w;
    var h = g.h;
    var r;
    var c;
    var i;
    g.clear();

    // Birds high in the sky.
    for (i = 0; i < 3; i += 1) {
      var span = w + 10;
      var bx = Math.round(((t * (0.001 + i * 0.0003) + i * 13) % span + span) % span) - 5;
      var by = Math.round(h * 0.03 + i * 1.5 + Math.sin(t * 0.002 + i * 2) * 0.7);
      g.put(by, bx, Math.floor(t / 380 + i) % 2 ? "v" : "~", "b");
    }

    // Far range: ridge line only.
    for (c = 0; c < w; c += 1) g.put(s.far[c].r, c, ridgeChar(s.far, c), "f");
    mist(g, s.haze, 3, t, 0.0008, 0.9);

    // Middle range: occludes the far one, a little stipple and pines.
    for (c = 0; c < w; c += 1) {
      var top = s.mid[c].r;
      for (r = top; r < s.pool; r += 1) g.put(r, c, " ", "");
      g.put(top, c, ridgeChar(s.mid, c), "md");
      if (hash(c, 41) < 0.16) g.put(top - 1, c, "^", "p");
      for (r = top + 1; r < Math.min(s.pool, top + 7); r += 1) {
        if (hash(c, r * 3) < 0.07) g.put(r, c, ".", "m");
      }
    }

    // Near range: blanks what it covers; ridge in ink, pines along it,
    // diagonal cun hatching on the shaded flank, stipple on the lit one.
    for (c = 0; c < w; c += 1) {
      var nt = s.near[c].r;
      if (nt >= s.pool) continue;
      for (r = nt; r < s.pool; r += 1) g.put(r, c, " ", "");
      g.put(nt, c, ridgeChar(s.near, c), "n");
      var pk = s.peaks[s.near[c].owner] || s.peaks[0];
      var shaded = c > pk.c;
      if (hash(c, 7) < (c < pk.c + 3 && c > pk.c - 6 ? 0.55 : 0.12)) g.put(nt - 1, c, "^", "p");
      for (r = nt + 1; r < s.pool - 1; r += 1) {
        var d = r - nt;
        var n = hash(c, r);
        if (shaded) {
          // Strokes parallel to the right flank, thinning with depth.
          if ((c - r) % 4 === 0 && d < 12 && n < 0.7 - d * 0.05) g.put(r, c, "\\", "s");
          else if (n < 0.05) g.put(r, c, ":", "s");
        } else {
          if ((c + r) % 5 === 0 && n < 0.35 - d * 0.02) g.put(r, c, "/", "s");
          else if (n < 0.06 - d * 0.002) g.put(r, c, ".", "s");
        }
      }
    }

    // A pavilion on the shoulder of the main peak.
    var pv = Math.round(s.peaks[0].c + 6);
    if (pv + 2 < w) {
      var pr = s.near[pv].r;
      g.put(pr - 3, pv, "^", "b");
      g.put(pr - 2, pv - 1, "/", "b"); g.put(pr - 2, pv, "_", "b"); g.put(pr - 2, pv + 1, "\\", "b");
      g.put(pr - 1, pv - 1, "|", "b"); g.put(pr - 1, pv, " ", ""); g.put(pr - 1, pv + 1, "|", "b");
    }

    // Waterfall: two strands falling through a gorge into the pool.
    var fx = s.fall;
    var phase = t * 0.012 * speed();
    for (r = s.fallTop; r < s.pool; r += 1) {
      g.put(r, fx - 1, r > s.fallTop + 1 ? (hash(r, 11) < 0.6 ? ")" : " ") : " ", "n");
      g.put(r, fx + 2, r > s.fallTop + 1 ? (hash(r, 13) < 0.6 ? "(" : " ") : " ", "n");
      for (var k = 0; k < 2; k += 1) {
        var q = ((r - phase + k * 2.5) % 6 + 6) % 6;
        g.put(r, fx + k, q < 1 ? ":" : (q < 2.2 ? "'" : "|"), q < 1 ? "wk" : "w");
      }
    }
    for (c = fx - 3; c <= fx + 4; c += 1) {
      if (hash(c, Math.floor(t / 160)) < 0.45) {
        g.put(s.pool - 1, c, hash(Math.floor(t / 160), c) < 0.5 ? "." : "'", "w");
      }
    }

    // Cloud wrapping the waist of the mountain.
    mist(g, s.cloud, 4, t, 0.0013, 0.85);

    // Pool, with a shore on the left for the fire and the listener.
    var flow = t * 0.006 * speed();
    var shore = fire.w ? fire.w + 6 : -1;
    for (r = s.pool; r < h; r += 1) {
      var row = r - s.pool;
      var edgeCol = shore + Math.max(0, 2 - row);
      for (c = Math.max(0, edgeCol); c < w; c += 1) {
        if (c === edgeCol) { g.put(r, c, row < 2 ? "\\" : ")", "n"); continue; }
        var dd = Math.abs(c - fx - 0.5);
        var q2 = ((dd - flow * (1 - row * 0.12) + row * 3.1) % 7 + 7) % 7;
        var ch = q2 < 1.2 ? "~" : (q2 < 2 ? "-" : (hash(c, r) < 0.06 ? "." : " "));
        if (ch !== " ") g.put(r, c, ch, row === 0 || q2 < 1.2 ? "w" : "s");
      }
    }

    if (fire.w) {
      drawFire(g, t);
      // 钟子期, the woodcutter, sitting by the fire with his bundle of
      // firewood, turned toward the water: listening.
      var zx = fire.w + 2;
      var zy = h - 4;
      g.put(zy, zx + 1, "o", "b");
      g.put(zy + 1, zx, "/", "b"); g.put(zy + 1, zx + 1, "|", "b"); g.put(zy + 1, zx + 2, ">", "b");
      g.put(zy + 2, zx, "/", "b"); g.put(zy + 2, zx + 1, "\\", "b");
      g.put(zy + 2, zx + 2, "#", "lg");
    }

    left.pre.innerHTML = g.html(0);
  }

  /* --- campfire (bottom-left corner of the left gutter) ------------------- */

  var fire = { w: 0 };
  var FLAME = " .,:;=+*#%@";

  function makeFire(w, h) {
    return { w: w, h: h, heat: new Array(w * h).fill(0), sparks: [], last: 0 };
  }

  function stepFire(now) {
    var f = fire;
    var w = f.w;
    var h = f.h;
    var c;
    var r;
    // Seed the bottom row, hottest in the middle, flickering.
    for (c = 0; c < w; c += 1) {
      var centre = 1 - Math.abs(c - (w - 1) / 2) / (w / 2);
      f.heat[(h - 1) * w + c] = Math.random() < 0.15 ? 4 : Math.round(6 + centre * 5 * Math.random() + centre * 3);
    }
    // Heat rises, drifts sideways and cools.
    for (r = 0; r < h - 1; r += 1) {
      for (c = 0; c < w; c += 1) {
        var src = Math.min(w - 1, Math.max(0, c + ((Math.random() * 3) | 0) - 1));
        var below = f.heat[(r + 1) * w + src];
        var cool = Math.random() * 2.6 + (Math.abs(c - (w - 1) / 2) > w * 0.35 ? 1.2 : 0);
        f.heat[r * w + c] = Math.max(0, below - cool);
      }
    }
    // Sparks.
    if (Math.random() < 0.35) {
      f.sparks.push({ x: (w - 1) / 2 + (Math.random() - 0.5) * 3, y: 0, vx: (Math.random() - 0.5) * 0.35, life: 8 + Math.random() * 10 });
    }
    f.sparks = f.sparks.filter(function (s) {
      s.y -= 0.6 + Math.random() * 0.4;
      s.x += s.vx + Math.sin(now * 0.004 + s.life) * 0.2;
      s.life -= 1;
      return s.life > 0;
    });
  }

  function drawFire(g, t) {
    var f = fire;
    var base = g.h - 2;            // log row
    var left0 = 1;
    var top = base - f.h;          // first flame row
    var c;
    var r;
    if (!reduce && t - f.last >= 90) { f.last = t; stepFire(t); }

    // Shore: land under and around the fire.
    for (r = scene.pool; r < g.h; r += 1) {
      for (c = 0; c < f.w + 3; c += 1) {
        if (hash(c, r) < 0.08) g.put(r, c, hash(r, c) < 0.5 ? "," : ".", "s");
      }
    }
    // Flames.
    for (r = 0; r < f.h; r += 1) {
      for (c = 0; c < f.w; c += 1) {
        var v = Math.round(f.heat[r * f.w + c]);
        if (v <= 0) continue;
        var ch = FLAME.charAt(Math.min(FLAME.length - 1, v));
        g.put(top + r, left0 + c, ch, v > 8 ? "fh" : (v > 5 ? "fm" : "fl"));
      }
    }
    // Logs and ring stones.
    var mid = left0 + Math.floor((f.w - 6) / 2);
    var logs = ["\\/\\/\\/", "/\\/\\/\\"];
    for (r = 0; r < 2; r += 1) {
      for (c = 0; c < 6; c += 1) g.put(base + r, mid + c, logs[r].charAt(c), "lg");
    }
    g.put(base + 1, mid - 1, "o", "n");
    g.put(base + 1, mid + 6, "o", "n");
    g.put(base + 1, mid - 2, "_", "n");
    g.put(base + 1, mid + 7, "_", "n");
    // Sparks drifting up.
    f.sparks.forEach(function (s) {
      var sr = Math.round(top + s.y);
      var sc = Math.round(left0 + s.x);
      if (sr >= 0 && g.blank(sr, sc)) g.put(sr, sc, s.life > 10 ? "*" : (s.life > 4 ? "'" : "."), "sp");
    });
  }

  /* --- right: 流水 --------------------------------------------------------- */

  function buildStream(w, h, lake) {
    var rows = [];
    for (var r = 0; r < h - lake; r += 1) {
      var x = w * 0.5 + w * 0.24 * Math.sin(r / 8 + 1.3);
      var nx = w * 0.5 + w * 0.24 * Math.sin((r + 1) / 8 + 1.3);
      var half = 1 + (r / h) * 3.5;
      rows.push({ x: x, lo: Math.round(x - half), hi: Math.round(x + half), d: nx - x, half: half });
    }
    return { rows: rows, bridge: Math.round((h - lake) * 0.55) };
  }

  function streamFrom() {
    // Start below the TOC wherever it ends: under an open TOC only the lake
    // remains; folded away, the stream runs from near the top.
    var from = 2;
    if (toc && getComputedStyle(toc).position === "fixed") {
      from = Math.ceil((toc.getBoundingClientRect().bottom + 16) / lh);
    }
    return Math.max(0, Math.min(R.h - scene.lake, from));
  }

  function drawRight(t) {
    var g = R;
    var w = g.w;
    var h = g.h;
    var lakeTop = h - scene.lake;
    var down = t * 0.008 * speed();
    var st = scene.stream;
    var from = streamFrom();
    var r;
    var c;
    var i;
    g.clear();

    for (r = from; r < lakeTop; r += 1) {
      var e = st.rows[r];
      var bank = e.d > 0.35 ? "\\" : (e.d < -0.35 ? "/" : "|");
      g.put(r, e.lo - 1, bank, "n");
      g.put(r, e.hi + 1, bank, "n");
      for (c = e.lo; c <= e.hi; c += 1) {
        if (hash(c, r) < 0.035) { g.put(r, c, "o", "n"); continue; }   // a rock
        var p = ((r - down + hash(c, 1) * 6) % 6 + 6) % 6;
        if (p < 1) g.put(r, c, "~", "w");
        else if (p < 1.8) g.put(r, c, ".", "w");
      }
      for (c = 0; c < w; c += 1) {
        if ((c < e.lo - 1 || c > e.hi + 1) && Math.abs(c - e.x) < e.half + 5 && hash(c, r) < 0.09) {
          g.put(r, c, hash(r, c) < 0.5 ? "," : ".", "s");
        }
      }
    }

    // A small arched bridge, when that stretch of stream is showing.
    var br = st.bridge;
    if (br > from + 1 && br < lakeTop) {
      var be = st.rows[br];
      for (c = be.lo - 2; c <= be.hi + 2; c += 1) g.put(br - 1, c, c === be.lo - 2 || c === be.hi + 2 ? "." : "_", "n");
      for (c = be.lo - 1; c <= be.hi + 1; c += 1) g.put(br - 2, c, c % 2 ? "|" : "-", "b");
      g.put(br, be.lo - 2, "/", "n");
      g.put(br, be.hi + 2, "\\", "n");
      g.put(br - 3, Math.round(be.x), "o", "b");  // someone crossing
    }

    // Lake: a shoreline, then slow currents.
    var across = t * 0.004 * speed();
    for (c = 0; c < w; c += 1) g.put(lakeTop, c, hash(c, 7) < 0.3 ? "." : "_", "n");
    for (r = lakeTop + 1; r < h; r += 1) {
      var k = r - lakeTop;
      for (c = 0; c < w; c += 1) {
        var q = ((c - across * (1.4 - k * 0.1) + hash(k, 3) * 20) % 9 + 9) % 9;
        if (q < 2.2) g.put(r, c, "~", k < 3 ? "w" : "s");
        else if (q < 3) g.put(r, c, "-", "s");
      }
    }

    // 伯牙 on the boat, playing the qin; sound spreads over the water in
    // arcs that widen and fade. The boat drifts slowly back and forth.
    var bt = lakeTop + 2;
    if (bt + 1 < h) {
      var travel = Math.max(1, w - 12);
      var bx = 2 + Math.round((Math.sin(t * 0.00018) * 0.5 + 0.5) * travel);
      g.put(bt, bx + 2, "o", "b");                       // 伯牙
      g.put(bt, bx + 3, "=", "lg"); g.put(bt, bx + 4, "=", "lg"); g.put(bt, bx + 5, "=", "lg"); // the qin
      g.put(bt + 1, bx, "\\", "b");
      for (c = 1; c <= 6; c += 1) g.put(bt + 1, bx + c, "_", "b");
      g.put(bt + 1, bx + 7, "/", "b");
      for (i = 0; i < 3; i += 1) {
        var age = ((t * 0.0012 + i / 3) % 1);
        var rad = 1 + Math.round(age * 6);
        if (age > 0.85) continue;
        var cls = age < 0.4 ? "sp" : "s";
        g.put(bt - 1, bx + 6 + rad, ")", cls);
        g.put(bt - 2, bx + 5 + rad, ")", cls);
        if (rad > 2) g.put(bt - 3, bx + 4 + rad, "'", cls);
      }
    }

    right.pre.innerHTML = g.html(from);
  }

  /* --- motion -------------------------------------------------------------- */

  var boost = 0;
  var lastY = window.scrollY;
  function speed() { return 1 + boost; }

  window.addEventListener("scroll", function () {
    var y = window.scrollY;
    boost = Math.min(5, boost + Math.abs(y - lastY) * 0.012);
    lastY = y;
  }, { passive: true });

  var clock = 0;
  var prev = 0;
  var running = false;

  function draw() {
    drawLeft(clock);
    drawRight(clock);
  }

  function frame(now) {
    if (!wide.matches || document.hidden) { running = false; return; }
    if (now - prev >= 80) {
      clock += Math.min(200, prev ? now - prev : 80);
      prev = now;
      boost *= 0.9;
      draw();
    }
    requestAnimationFrame(frame);
  }

  function start() {
    if (!wide.matches) return;
    measure();
    if (reduce) {
      clock = 4000;
      for (var i = 0; i < 12; i += 1) stepFire(i * 90);
      draw();
      return;
    }
    if (!running) {
      running = true;
      prev = 0;
      requestAnimationFrame(frame);
    }
  }

  var resizeTimer;
  window.addEventListener("resize", function () {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(start, 150);
  });
  document.addEventListener("visibilitychange", function () { if (!document.hidden) start(); });
  // Folding or opening the TOC changes how much stream shows; redraw at once.
  if (toc && "MutationObserver" in window) {
    new MutationObserver(function () { if (scene && wide.matches) draw(); })
      .observe(toc, { attributes: true, attributeFilter: ["class"] });
  }

  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(start);
  } else {
    start();
  }
}());
