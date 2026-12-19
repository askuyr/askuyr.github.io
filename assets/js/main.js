/* Денис Воронков — меню, появление блоков, просмотр работ, копирование почты. */
(function () {
  "use strict";

  var doc = document;
  window.__siteReady = true;

  var year = doc.getElementById("year");
  if (year) year.textContent = new Date().getFullYear();

  /* ---------- меню ---------- */
  var toggle = doc.getElementById("navToggle");
  var nav = doc.getElementById("nav");

  if (toggle && nav) {
    var setMenu = function (open) {
      nav.classList.toggle("is-open", open);
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
      doc.body.style.overflow = open ? "hidden" : "";
      if (open) {
        var first = nav.querySelector("a");
        if (first) first.focus();
      }
    };

    toggle.addEventListener("click", function () {
      setMenu(toggle.getAttribute("aria-expanded") !== "true");
    });

    nav.addEventListener("click", function (event) {
      if (event.target.closest("a")) setMenu(false);
    });

    /* Тап мимо панели или уход фокуса в страницу закрывают меню */
    doc.addEventListener("click", function (event) {
      if (toggle.getAttribute("aria-expanded") !== "true") return;
      if (event.target.closest("#nav") || event.target.closest("#navToggle")) return;
      setMenu(false);
    });

    doc.addEventListener("focusin", function (event) {
      if (toggle.getAttribute("aria-expanded") !== "true") return;
      if (event.target === toggle || nav.contains(event.target)) return;
      setMenu(false);
    });

    doc.addEventListener("keydown", function (event) {
      if (event.key === "Escape" && toggle.getAttribute("aria-expanded") === "true") {
        setMenu(false);
        toggle.focus();
      }
    });

    window.addEventListener("resize", function () {
      if (window.innerWidth > 820) setMenu(false);
    });
  }

  /* ---------- появление блоков ---------- */
  var reveals = Array.prototype.slice.call(doc.querySelectorAll(".reveal"));

  var stagger = function (block) {
    var kids = block.children;
    for (var i = 0; i < kids.length; i++) {
      kids[i].style.setProperty("--i", Math.min(i, 6));
    }
  };

  var reveal = function (block) {
    stagger(block);
    block.classList.add("is-in");
  };

  if ("IntersectionObserver" in window && reveals.length) {
    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        reveal(entry.target);
        observer.unobserve(entry.target);
      });
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });

    reveals.forEach(function (block) { observer.observe(block); });

    /* страховка: если наблюдатель не сработал, текст всё равно показывается */
    window.setTimeout(function () {
      reveals.forEach(reveal);
    }, 1600);
  } else {
    reveals.forEach(reveal);
  }

  /* ---------- движение: маски, прогресс и портрет ---------- */
  var motion = window.matchMedia("(prefers-reduced-motion: reduce)");

  if (!motion.matches) {
    doc.documentElement.classList.add("motion-ok");

    /* Текст остаётся цельным для читалки: маска лишь прячет его при входе. */
    var title = doc.querySelector(".hero .mega, .page-head h1:not(.mega)");
    if (title) {
      var titleText = doc.createElement("span");
      titleText.className = "motion-title";
      while (title.firstChild) titleText.appendChild(title.firstChild);
      title.appendChild(titleText);
    }

    Array.prototype.forEach.call(doc.querySelectorAll(".facts li"), function (item, i) {
      item.style.setProperty("--fact-delay", (0.65 + i * 0.12) + "s");
    });

    var heroImage = doc.querySelector(".hero__media img");
    var scrollFrame = 0;
    var paintScroll = function () {
      var limit = Math.max(1, doc.documentElement.scrollHeight - window.innerHeight);
      doc.documentElement.style.setProperty("--scroll-progress", Math.min(1, window.scrollY / limit).toFixed(4));
      if (heroImage) {
        /* Небольшой ход остаётся внутри увеличенного кадра и не обнажает края. */
        var offset = Math.min(28, Math.max(0, window.scrollY) * 0.04);
        heroImage.style.setProperty("--hero-y", offset.toFixed(2) + "px");
      }
      scrollFrame = 0;
    };
    var onScroll = function () {
      if (scrollFrame) return;
      scrollFrame = window.requestAnimationFrame(paintScroll);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    paintScroll();

    var heroMedia = doc.querySelector(".hero__media");
    if (heroMedia && window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
      heroMedia.addEventListener("pointermove", function (event) {
        var bounds = heroMedia.getBoundingClientRect();
        heroImage.style.setProperty("--pointer-x", (((event.clientX - bounds.left) / bounds.width - 0.5) * 10).toFixed(2) + "px");
        heroImage.style.setProperty("--pointer-y", (((event.clientY - bounds.top) / bounds.height - 0.5) * 8).toFixed(2) + "px");
      });
      heroMedia.addEventListener("pointerleave", function () {
        heroImage.style.setProperty("--pointer-x", "0px");
        heroImage.style.setProperty("--pointer-y", "0px");
      });
    }
  }

  /* ---------- просмотр работ ---------- */
  var box = doc.getElementById("lightbox");

  if (box) {
    var links = Array.prototype.slice.call(doc.querySelectorAll("[data-lightbox]"));
    var lbImg = doc.getElementById("lbImg");
    var lbCaption = doc.getElementById("lbCaption");
    var lbCount = doc.getElementById("lbCount");
    var index = 0;
    var lastFocus = null;
    var page = [doc.querySelector(".skip"), doc.querySelector("header"), doc.querySelector("main"), doc.querySelector("footer")].filter(Boolean);

    /* Фон диалога нельзя сфокусировать с клавиатуры */
    var setPageInert = function (inert) {
      page.forEach(function (el) { el.inert = inert; });
    };

    var pad = function (n) { return (n < 10 ? "0" : "") + n; };

    var show = function (i) {
      if (!links.length) return;
      index = (i + links.length) % links.length;
      var link = links[index];
      var source = link.querySelector("img");
      lbImg.src = link.getAttribute("href");
      lbImg.alt = source ? source.alt : "";
      lbCaption.textContent = link.getAttribute("data-caption") || "";
      lbCount.textContent = pad(index + 1) + " / " + pad(links.length);
    };

    var open = function (i) {
      lastFocus = links[i];
      show(i);
      box.hidden = false;
      setPageInert(true);
      doc.body.style.overflow = "hidden";
      doc.getElementById("lbClose").focus();
    };

    var close = function () {
      box.hidden = true;
      setPageInert(false);
      doc.body.style.overflow = "";
      if (lastFocus) lastFocus.focus();
    };

    links.forEach(function (link, i) {
      link.addEventListener("click", function (event) {
        event.preventDefault();
        open(i);
      });
    });

    doc.getElementById("lbClose").addEventListener("click", close);
    doc.getElementById("lbPrev").addEventListener("click", function () { show(index - 1); });
    doc.getElementById("lbNext").addEventListener("click", function () { show(index + 1); });

    box.addEventListener("click", function (event) {
      if (event.target === box) close();
    });

    doc.addEventListener("keydown", function (event) {
      if (box.hidden) return;
      if (event.key === "Tab") {
        var controls = box.querySelectorAll("button");
        var first = controls[0];
        var last = controls[controls.length - 1];
        if (event.shiftKey && doc.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && doc.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
      if (event.key === "Escape") close();
      if (event.key === "ArrowLeft") show(index - 1);
      if (event.key === "ArrowRight") show(index + 1);
    });
  }

  /* ---------- копирование почты ---------- */
  var copy = doc.getElementById("copyEmail");

  if (copy) {
    var reset = function () {
      copy.textContent = copy.getAttribute("data-label") || "Скопировать почту";
    };

    var done = function () {
      copy.textContent = "Скопировано";
      window.setTimeout(reset, 2000);
    };

    var fallback = function (email) {
      var field = doc.createElement("textarea");
      field.value = email;
      field.setAttribute("readonly", "");
      field.style.position = "fixed";
      field.style.opacity = "0";
      doc.body.appendChild(field);
      field.select();
      try {
        doc.execCommand("copy");
        done();
      } catch (error) {
        /* остаётся ручное копирование из ссылки рядом */
      }
      doc.body.removeChild(field);
    };

    copy.addEventListener("click", function () {
      var email = copy.getAttribute("data-email");
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(email).then(done, function () { fallback(email); });
      } else {
        fallback(email);
      }
    });
  }
})();
