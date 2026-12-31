/* Доп. фишки: переключатель темы, скрэмбл заголовков, счётчики фактов, кастомный курсор. Без библиотек. */
(function () {
  "use strict";

  var doc = document;
  var root = doc.documentElement;
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var fine = window.matchMedia("(hover: hover) and (pointer: fine)").matches;

  /* ---------- светлая и тёмная тема ---------- */
  var toggle = doc.getElementById("themeToggle");

  var paintToggle = function (light) {
    if (!toggle) return;
    toggle.setAttribute("aria-pressed", light ? "true" : "false");
    toggle.setAttribute("aria-label", light ? "Тёмная тема" : "Светлая тема");
  };

  var setTheme = function (light) {
    if (light) root.setAttribute("data-theme", "light");
    else root.removeAttribute("data-theme");
    paintToggle(light);
    try { localStorage.setItem("theme", light ? "light" : "dark"); } catch (error) { /* приватный режим */ }
  };

  if (toggle) {
    paintToggle(root.getAttribute("data-theme") === "light");
    toggle.addEventListener("click", function () {
      setTheme(root.getAttribute("data-theme") !== "light");
    });
  }

  /* ---------- появление при прокрутке ---------- */
  var onView = function (els, fn) {
    if (!els.length) return;
    if (!("IntersectionObserver" in window)) { els.forEach(fn); return; }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        fn(entry.target);
        io.unobserve(entry.target);
      });
    }, { threshold: 0.6 });
    els.forEach(function (el) { io.observe(el); });
  };

  /* ---------- скрэмбл заголовка: символы складываются в нужный текст ---------- */
  var CHARS = "АБВГДЕЖЗИКЛМНОПРСТУФХЦЧШЩЭЮЯ0123456789#/+";
  var scramble = function (el) {
    var final = el.getAttribute("data-scramble") || el.textContent;
    var frame = 0;
    var total = 18;
    el.setAttribute("aria-label", final);
    var step = function () {
      var out = "";
      for (var i = 0; i < final.length; i++) {
        var ch = final.charAt(i);
        if (ch === " " || i < (frame / total) * final.length) out += ch;
        else out += CHARS.charAt(Math.floor(Math.random() * CHARS.length));
      }
      el.textContent = out;
      frame++;
      if (frame <= total) window.setTimeout(step, 40);
      else el.textContent = final;
    };
    step();
  };

  /* ---------- счётчик фактов от нуля до значения ---------- */
  var count = function (el) {
    var target = parseInt(el.textContent, 10);
    if (isNaN(target)) return;
    var start = performance.now();
    var tick = function (now) {
      var p = Math.min(1, (now - start) / 900);
      el.textContent = String(Math.round(target * (1 - Math.pow(1 - p, 3))));
      if (p < 1) window.requestAnimationFrame(tick);
    };
    window.requestAnimationFrame(tick);
  };

  if (!reduce) {
    onView(Array.prototype.slice.call(doc.querySelectorAll("[data-scramble]")), scramble);
    onView(Array.prototype.slice.call(doc.querySelectorAll(".facts b")), count);
  }

  /* ---------- кастомный курсор: только мышь с точным указателем ---------- */
  if (!reduce && fine) {
    var dot = doc.createElement("div");
    dot.className = "cursor";
    dot.setAttribute("aria-hidden", "true");
    doc.body.appendChild(dot);

    var x = 0, y = 0, cx = 0, cy = 0, raf = 0;
    var loop = function () {
      cx += (x - cx) * 0.2;
      cy += (y - cy) * 0.2;
      dot.style.transform = "translate3d(" + cx.toFixed(1) + "px," + cy.toFixed(1) + "px,0)";
      raf = Math.abs(x - cx) + Math.abs(y - cy) > 0.1 ? window.requestAnimationFrame(loop) : 0;
    };

    doc.addEventListener("pointermove", function (event) {
      if (event.pointerType !== "mouse") return;
      x = event.clientX;
      y = event.clientY;
      dot.classList.add("is-visible");
      if (!raf) raf = window.requestAnimationFrame(loop);
    }, { passive: true });

    doc.addEventListener("pointerover", function (event) {
      var over = event.target.closest && event.target.closest("a, button, .work__media, .sheet__card");
      dot.classList.toggle("is-link", !!over);
    });

    doc.addEventListener("pointerout", function (event) {
      if (!event.relatedTarget) dot.classList.remove("is-visible");
    });
  }
})();
