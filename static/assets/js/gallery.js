(function () {
  "use strict";
  var root = document.documentElement;
  var grid = document.querySelector("[data-gallery-grid]");
  var items = grid ? Array.prototype.slice.call(grid.querySelectorAll("[data-gallery-item]")) : [];
  var box = document.querySelector("[data-gallery-lightbox]");
  var current = 0;
  var trigger = null;

  /* Justified rows on wide screens; the CSS grid is the fallback (no JS,
     narrow screens, E-Ink). */
  function layout() {
    if (!grid || !items.length) return;
    if (window.innerWidth <= 720) {
      grid.classList.remove("is-justified");
      grid.style.height = "";
      items.forEach(function (item) { item.removeAttribute("style"); });
      return;
    }
    var rowHeight = 220, gap = 8, width = grid.getBoundingClientRect().width;
    var rows = [], row = [], ratio = 0;
    items.forEach(function (item, i) {
      var r = Number(item.dataset.galleryWidth) / Number(item.dataset.galleryHeight) || 1;
      row.push({ item: item, ratio: r });
      ratio += r;
      var avail = width - gap * (row.length - 1);
      var last = i === items.length - 1;
      if (ratio >= avail / rowHeight || last) {
        /* A short last row keeps the target height instead of stretching. */
        var h = ratio >= avail / rowHeight ? avail / ratio : rowHeight;
        rows.push({ boxes: row, height: Math.max(120, h) });
        row = []; ratio = 0;
      }
    });
    var top = 0;
    rows.forEach(function (entry) {
      var left = 0;
      entry.boxes.forEach(function (b) {
        var w = entry.height * b.ratio;
        b.item.style.cssText = "width:" + w + "px;height:" + entry.height + "px;left:" + left + "px;top:" + top + "px";
        left += w + gap;
      });
      top += entry.height + gap;
    });
    grid.style.height = Math.max(0, top - gap) + "px";
    grid.classList.add("is-justified");
  }

  function q(sel) { return box.querySelector(sel); }
  function pad(n) { return String(n).padStart(2, "0"); }

  function update(index) {
    var item = items[index];
    current = index;
    var img = q("[data-gallery-lightbox-image]");
    img.src = item.getAttribute("href");
    img.alt = item.dataset.galleryAlt || "";
    q("[data-gallery-lightbox-title]").textContent = item.dataset.galleryTitle || "#" + pad(index + 1);
    q("[data-gallery-lightbox-alt]").textContent = item.dataset.galleryAlt || "";
    q("[data-gallery-lightbox-count]").textContent = pad(index + 1) + "/" + pad(items.length);
  }

  function open(index, source) {
    if (!box || !items[index]) return;
    trigger = source;
    update(index);
    box.hidden = false;
    root.classList.add("gallery-is-open");
    q("[data-gallery-close]").focus();
  }

  function close() {
    if (!box || box.hidden) return;
    box.hidden = true;
    root.classList.remove("gallery-is-open");
    if (trigger && document.contains(trigger)) trigger.focus();
  }

  function move(step) { update((current + step + items.length) % items.length); }

  if (grid) {
    window.addEventListener("resize", layout);
    layout();
    grid.addEventListener("click", function (event) {
      var item = event.target.closest && event.target.closest("[data-gallery-item]");
      if (!item || root.classList.contains("eink") || event.metaKey || event.ctrlKey) return;
      event.preventDefault();
      open(items.indexOf(item), item);
    });
  }

  if (box) {
    box.addEventListener("click", function (event) {
      var t = event.target;
      if (t.closest("[data-gallery-close]") || t.hasAttribute("data-gallery-stage")) close();
      else if (t.closest("[data-gallery-prev]")) move(-1);
      else if (t.closest("[data-gallery-next]")) move(1);
    });
    document.addEventListener("keydown", function (event) {
      if (box.hidden) return;
      if (event.key === "Escape") { event.preventDefault(); close(); }
      else if (event.key === "ArrowLeft") { event.preventDefault(); move(-1); }
      else if (event.key === "ArrowRight") { event.preventDefault(); move(1); }
    });
  }
}());
