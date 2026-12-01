// ASCII motion layer for the TUI patch. Four small effects, all in glyphs,
// none of which moves layout (monospace in, monospace out):
//
//   1. decode   page titles resolve left to right out of ASCII noise
//   2. flicker  menu / footer links scramble briefly on hover
//   3. tide     the footer rule is a row of dots that a swell rolls across;
//               the pointer raises its own ripple
//   4. count    the home "N notes" counter rolls up from zero
//
// Skipped entirely for prefers-reduced-motion and E-Ink (html.eink). The
// inline script in head.html hides titles (html.fx-pending) only when this
// file is going to decode them, with a CSS failsafe if it never runs.
(function () {
  "use strict";

  var root = document.documentElement;
  var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function release() { root.classList.remove("fx-pending"); }

  if (reduce || root.classList.contains("eink")) {
    release();
    return;
  }

  var NOISE = "#$%&*+=?@<>/\\|~^:;!_-";
  var NOISE_WIDE = "＃＄％＆＊＋＝？＠＜＞／＼｜～＾：；！";
  var WIDE = /[⺀-鿿豈-﫿가-힯]/;
  var ALNUM = /[A-Za-z0-9]/;

  function pick(set) { return set.charAt((Math.random() * set.length) | 0); }

  // Noise of the same advance width as the character it stands in for;
  // spaces and punctuation stay put so the title keeps its shape.
  function noiseFor(ch) {
    if (WIDE.test(ch)) return pick(NOISE_WIDE);
    if (ALNUM.test(ch)) return pick(NOISE);
    return null;
  }

  /* --- 1. decode ---------------------------------------------------------- */

  function decode(el) {
    var cells = [];
    var swaps = [];
    var walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, null);
    var node;
    var texts = [];

    while ((node = walker.nextNode())) {
      if (node.nodeValue) texts.push(node);
    }
    if (!texts.length) return;

    el.setAttribute("aria-label", el.textContent.replace(/\s+/g, " ").trim());

    texts.forEach(function (text) {
      var wrap = document.createElement("span");
      var chars = Array.from(text.nodeValue);
      chars.forEach(function (ch) {
        var span = document.createElement("span");
        span.textContent = ch;
        if (noiseFor(ch) !== null) {
          span.className = "fx-noise";
          span.textContent = noiseFor(ch);
          cells.push({ el: span, ch: ch });
        }
        wrap.appendChild(span);
      });
      wrap.setAttribute("aria-hidden", "true");
      text.parentNode.replaceChild(wrap, text);
      swaps.push({ wrap: wrap, text: text });
    });

    var n = cells.length;
    var step = Math.min(34, 620 / Math.max(n, 1));
    var start = performance.now() + 60;
    cells.forEach(function (cell, i) {
      cell.at = start + i * step + Math.random() * 140;
    });

    release();

    var last = 0;
    function frame(now) {
      var pending = 0;
      var tick = now - last > 45;
      if (tick) last = now;
      for (var i = 0; i < n; i += 1) {
        var cell = cells[i];
        if (cell.done) continue;
        if (now >= cell.at) {
          cell.el.textContent = cell.ch;
          cell.el.className = "";
          cell.done = true;
        } else {
          pending += 1;
          if (tick) cell.el.textContent = noiseFor(cell.ch);
        }
      }
      if (pending) {
        requestAnimationFrame(frame);
      } else {
        swaps.forEach(function (s) { s.wrap.parentNode.replaceChild(s.text, s.wrap); });
        el.removeAttribute("aria-label");
      }
    }
    requestAnimationFrame(frame);
  }

  /* --- 2. flicker --------------------------------------------------------- */

  function flicker(link) {
    var original = link.textContent;
    if (!/^[\x21-\x7e ]+$/.test(original) || link.children.length) return;
    var busy = false;

    link.addEventListener("pointerenter", function () {
      if (busy) return;
      busy = true;
      var chars = Array.from(original);
      var t0 = performance.now();
      var span = 240;
      var last = 0;
      function frame(now) {
        var p = (now - t0) / span;
        if (p >= 1) {
          link.textContent = original;
          busy = false;
          return;
        }
        if (now - last > 40) {
          last = now;
          var settled = Math.floor(p * chars.length);
          link.textContent = chars.map(function (ch, i) {
            return i < settled || ch === " " ? ch : pick(NOISE);
          }).join("");
        }
        requestAnimationFrame(frame);
      }
      requestAnimationFrame(frame);
    });
  }

  /* --- 3. tide ------------------------------------------------------------ */

  function tide(footer) {
    var line = document.createElement("div");
    line.className = "ascii-tide";
    line.setAttribute("aria-hidden", "true");
    footer.insertBefore(line, footer.firstChild);

    var cols = 0;
    var swell = { x: -40, speed: 0, wait: 900 };
    var touch = { x: -99, amp: 0 };
    var visible = true;
    var last = 0;
    var running = false;

    function measure() {
      var probe = document.createElement("span");
      probe.textContent = "..........";
      line.textContent = "";
      line.appendChild(probe);
      var cw = probe.getBoundingClientRect().width / 10 || 7;
      cols = Math.max(10, Math.floor(line.clientWidth / cw));
      line.textContent = "";
    }

    function launch() {
      swell.x = -18;
      swell.speed = cols / (7000 + Math.random() * 3000); // cols per ms
      swell.wait = 0;
    }

    // Height of the water at column c, 0..1.
    function height(c) {
      var h = 0;
      var d = c - swell.x;
      if (Math.abs(d) < 14) h = Math.max(h, Math.cos(d / 14 * Math.PI / 2));
      if (touch.amp > 0.02) {
        var dt = Math.abs(c - touch.x);
        if (dt < 7) h = Math.max(h, touch.amp * Math.cos(dt / 7 * Math.PI / 2));
      }
      return h;
    }

    function glyph(h) {
      if (h > 0.82) return "^";
      if (h > 0.55) return "~";
      if (h > 0.25) return "-";
      return ".";
    }

    function render() {
      var out = "";
      var open = false;
      for (var c = 0; c < cols; c += 1) {
        var h = height(c);
        var crest = h > 0.55;
        if (crest && !open) { out += '<b>'; open = true; }
        if (!crest && open) { out += "</b>"; open = false; }
        out += glyph(h);
      }
      if (open) out += "</b>";
      line.innerHTML = out;
    }

    function frame(now) {
      if (!visible || document.hidden) { running = false; return; }
      if (now - last >= 70) {
        var elapsed = last ? Math.min(200, now - last) : 70;
        last = now;
        if (swell.speed) {
          swell.x += swell.speed * elapsed;
          if (swell.x > cols + 18) { swell.speed = 0; swell.wait = now + 2500 + Math.random() * 4000; }
        } else if (now > swell.wait) {
          launch();
        }
        touch.amp *= 0.86;
        render();
      }
      requestAnimationFrame(frame);
    }

    function run() {
      if (running) return;
      running = true;
      last = 0;
      requestAnimationFrame(frame);
    }

    measure();
    root.classList.add("has-tide");
    swell.wait = performance.now() + 600;
    render();

    line.addEventListener("pointermove", function (e) {
      var r = line.getBoundingClientRect();
      touch.x = (e.clientX - r.left) / r.width * cols;
      touch.amp = 1;
    });

    var resizeTimer;
    window.addEventListener("resize", function () {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(function () { measure(); render(); }, 120);
    });
    document.addEventListener("visibilitychange", function () { if (!document.hidden && visible) run(); });
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(function (entries) {
        visible = entries[0].isIntersecting;
        if (visible) run();
      }).observe(line);
    } else {
      run();
    }
  }

  /* --- 4. count ----------------------------------------------------------- */

  function count(el) {
    var target = parseInt(el.textContent, 10);
    if (!(target > 0)) return;
    var width = String(target).length;
    var t0 = performance.now() + 250;
    var span = 900;
    el.style.fontVariantNumeric = "tabular-nums";
    function pad(v) { var s = String(v); while (s.length < width) s = "0" + s; return s; }
    el.textContent = pad(0);
    function frame(now) {
      var p = Math.max(0, Math.min(1, (now - t0) / span));
      var eased = 1 - Math.pow(1 - p, 3);
      el.textContent = p < 1 ? pad(Math.round(eased * target)) : String(target);
      if (p < 1) requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  /* --- boot --------------------------------------------------------------- */

  function boot() {
    Array.prototype.forEach.call(document.querySelectorAll(".notebook-cover__title h1, .page-title, .article-heading h1"), decode);
    release();
    Array.prototype.forEach.call(
      document.querySelectorAll(".masthead__nav a, .colophon a, .tui-back"),
      flicker
    );
    var footer = document.querySelector("footer.colophon");
    if (footer) tide(footer);
    var stat = document.querySelector(".notebook-cover__stat span");
    if (stat) count(stat);
  }

  var fontsReady = document.fonts && document.fonts.ready;
  if (fontsReady) {
    // Wait for Paper Mono / WenKai so the tide measures real glyph widths,
    // but never hold the titles back for long.
    var booted = false;
    var go = function () { if (!booted) { booted = true; boot(); } };
    fontsReady.then(go);
    setTimeout(go, 350);
  } else {
    boot();
  }
}());
