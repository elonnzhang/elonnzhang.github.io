(function () {
  "use strict";

  if (document.documentElement.classList.contains("eink")) return;

  document.querySelectorAll(".interactive-embed").forEach(function (figure) {
    var frame = figure.querySelector("iframe[data-src]");
    if (!frame) return;
    figure.classList.add("interactive-embed--ready");
    frame.src = frame.dataset.src;
  });
})();
