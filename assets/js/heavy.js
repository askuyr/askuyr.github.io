/* Тяжёлые эффекты сайта: WebGL-фон, 3D-тилт карточек, лист работ с инерцией, плавный скролл. Без библиотек. */
(function () {
  "use strict";

  var doc = document;
  var root = doc.documentElement;
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var fine = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  var coarse = window.matchMedia("(pointer: coarse)").matches;
  var conn = navigator.connection || {};
  var saveData = !!(conn.saveData || /(^|-)2g$/.test(conn.effectiveType || ""));
  var lowPower = saveData || (navigator.hardwareConcurrency || 8) <= 4;

  /* ---------- WebGL-фон: контурные линии ---------- */
  (function () {
    var canvas = doc.createElement("canvas");
    canvas.className = "fx-bg";
    canvas.id = "fxBg";
    canvas.setAttribute("aria-hidden", "true");
    doc.body.insertBefore(canvas, doc.body.firstChild);

    var gl = canvas.getContext("webgl", { alpha: true, antialias: false, premultipliedAlpha: true, powerPreference: "low-power" });
    if (!gl) { canvas.remove(); return; }

    var VERT = "attribute vec2 a;void main(){gl_Position=vec4(a,0.0,1.0);}";
    var FRAG = [
      "precision mediump float;",
      "uniform vec2 uRes;uniform float uTime;uniform float uScroll;uniform vec2 uPointer;",
      "float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453123);}",
      "float noise(vec2 p){vec2 i=floor(p);vec2 f=fract(p);f=f*f*(3.0-2.0*f);",
      "return mix(mix(hash(i),hash(i+vec2(1.0,0.0)),f.x),mix(hash(i+vec2(0.0,1.0)),hash(i+vec2(1.0,1.0)),f.x),f.y);}",
      "float fbm(vec2 p){float v=0.0;float a=0.5;for(int i=0;i<4;i++){v+=a*noise(p);p=p*2.02+vec2(11.3,7.1);a*=0.5;}return v;}",
      "void main(){",
      "vec2 uv=gl_FragCoord.xy/uRes;",
      "vec2 p=vec2(uv.x*uRes.x/uRes.y,uv.y);",
      "float t=uTime*0.05;",
      "vec2 q=p*1.6+vec2(t*0.7,-t*0.4)+uPointer*0.18+vec2(0.0,uScroll*1.6);",
      "float n=fbm(q+fbm(q*1.35+vec2(3.7,-t*0.8))*0.85);",
      "float cell=fract(n*9.0);",
      "float d=min(cell,1.0-cell);",
      "float line=smoothstep(0.045,0.0,d);",
      "float halo=smoothstep(0.16,0.0,d)*0.22;",
      "float mask=smoothstep(0.25,0.8,n)*(0.55+0.45*uv.y);",
      "vec3 mint=vec3(0.561,0.839,0.804);",
      "vec3 bone=vec3(0.929,0.918,0.890);",
      "vec3 col=mix(mint,bone,smoothstep(0.35,0.75,n));",
      "float a=(line*0.55+halo)*(0.12+0.30*mask);",
      "gl_FragColor=vec4(col*a,a);",
      "}"
    ].join("\n");

    var compile = function (type, src) {
      var sh = gl.createShader(type);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) { gl.deleteShader(sh); return null; }
      return sh;
    };
    var vs = compile(gl.VERTEX_SHADER, VERT);
    var fs = compile(gl.FRAGMENT_SHADER, FRAG);
    if (!vs || !fs) { canvas.remove(); return; }
    var prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { canvas.remove(); return; }
    gl.useProgram(prog);

    var buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    var loc = gl.getAttribLocation(prog, "a");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    var uRes = gl.getUniformLocation(prog, "uRes");
    var uTime = gl.getUniformLocation(prog, "uTime");
    var uScroll = gl.getUniformLocation(prog, "uScroll");
    var uPointer = gl.getUniformLocation(prog, "uPointer");

    var raf = 0;
    var start = performance.now();
    var vis = !doc.hidden;
    var scrollCur = 0;
    var scrollGoal = 0;
    var px = 0, py = 0, tx = 0, ty = 0;

    /* reduced-motion, Save-Data и слабый CPU получают статичный кадр */
    var animated = !reduce && !saveData && !lowPower;

    var size = function () {
      var dpr = Math.min(window.devicePixelRatio || 1, coarse ? 1.25 : 1.5);
      var scale = coarse ? 0.5 : 0.8;
      if (lowPower) scale *= 0.75;
      var w = Math.max(1, Math.round(window.innerWidth * dpr * scale));
      var h = Math.max(1, Math.round(window.innerHeight * dpr * scale));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        gl.viewport(0, 0, w, h);
      }
    };

    var paint = function (now) {
      scrollCur += (scrollGoal - scrollCur) * 0.08;
      px += (tx - px) * 0.06;
      py += (ty - py) * 0.06;
      gl.uniform2f(uRes, canvas.width, canvas.height);
      gl.uniform1f(uTime, animated ? (now - start) / 1000 : 0);
      gl.uniform1f(uScroll, scrollCur);
      gl.uniform2f(uPointer, px, py);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (!canvas.classList.contains("is-on")) canvas.classList.add("is-on");
    };

    var loop = function (now) {
      raf = 0;
      if (!vis) return;
      paint(now);
      if (animated) raf = window.requestAnimationFrame(loop);
    };
    var wake = function () { if (!raf && vis) raf = window.requestAnimationFrame(loop); };

    var readScroll = function () {
      var max = Math.max(1, root.scrollHeight - window.innerHeight);
      scrollGoal = Math.min(1, window.scrollY / max);
    };

    canvas.addEventListener("webglcontextlost", function (event) {
      event.preventDefault();
      vis = false;
    });
    doc.addEventListener("visibilitychange", function () {
      vis = !doc.hidden;
      if (vis) wake();
    });
    window.addEventListener("resize", function () {
      size();
      if (!animated) paint(performance.now());
    });
    if (animated) {
      window.addEventListener("scroll", readScroll, { passive: true });
      window.addEventListener("pointermove", function (event) {
        tx = (event.clientX / window.innerWidth - 0.5) * 2;
        ty = (0.5 - event.clientY / window.innerHeight) * 2;
      }, { passive: true });
      readScroll();
    }

    size();
    if (animated) wake(); else paint(performance.now());
  })();

  /* ---------- 3D-тилт карточек работ ---------- */
  (function () {
    if (reduce || !fine) return;
    var cards = doc.querySelectorAll(".work__media");
    if (!cards.length) return;
    root.classList.add("heavy-tilt");

    Array.prototype.forEach.call(cards, function (media) {
      var raf = 0;
      var rx = 0;
      var ry = 0;
      var apply = function () {
        raf = 0;
        media.style.transform = "rotateX(" + rx.toFixed(2) + "deg) rotateY(" + ry.toFixed(2) + "deg) scale(1.02)";
      };

      media.addEventListener("pointermove", function (event) {
        if (event.pointerType !== "mouse") return;
        var box = media.getBoundingClientRect();
        var x = (event.clientX - box.left) / box.width;
        var y = (event.clientY - box.top) / box.height;
        rx = (0.5 - y) * 9;
        ry = (x - 0.5) * 12;
        media.style.setProperty("--gx", (x * 100).toFixed(1) + "%");
        media.style.setProperty("--gy", (y * 100).toFixed(1) + "%");
        media.classList.add("is-tilt");
        if (!raf) raf = window.requestAnimationFrame(apply);
      });

      media.addEventListener("pointerleave", function () {
        if (raf) { window.cancelAnimationFrame(raf); raf = 0; }
        media.classList.remove("is-tilt");
        media.style.transform = "";
      });
    });
  })();

  /* ---------- Лист работ: перетаскивание мышью с инерцией ---------- */
  (function () {
    var sheet = doc.getElementById("sheet");
    if (!sheet) return;

    var down = false;
    var pid = 0;
    var startX = 0;
    var startLeft = 0;
    var lastX = 0;
    var lastT = 0;
    var vel = 0;
    var moved = 0;
    var raf = 0;

    var stop = function () {
      if (raf) { window.cancelAnimationFrame(raf); raf = 0; }
    };

    var glide = function () {
      raf = 0;
      if (Math.abs(vel) < 0.02) return;
      sheet.scrollLeft -= vel * 16;
      vel *= 0.94;
      raf = window.requestAnimationFrame(glide);
    };

    sheet.addEventListener("pointerdown", function (event) {
      if (event.pointerType !== "mouse" || event.button !== 0) return;
      stop();
      down = true;
      pid = event.pointerId;
      startX = event.clientX;
      lastX = event.clientX;
      lastT = performance.now();
      startLeft = sheet.scrollLeft;
      vel = 0;
      moved = 0;
      try { sheet.setPointerCapture(pid); } catch (error) { /* старые браузеры без capture */ }
      sheet.classList.add("is-dragging");
    });

    sheet.addEventListener("pointermove", function (event) {
      if (!down || event.pointerId !== pid) return;
      var now = performance.now();
      var dx = event.clientX - lastX;
      var dt = Math.max(1, now - lastT);
      vel = vel * 0.6 + (dx / dt) * 0.4;
      lastX = event.clientX;
      lastT = now;
      moved += Math.abs(dx);
      sheet.scrollLeft = startLeft - (event.clientX - startX);
    });

    var end = function (event) {
      if (!down || event.pointerId !== pid) return;
      down = false;
      sheet.classList.remove("is-dragging");
      try { sheet.releasePointerCapture(pid); } catch (error) { /* уже отпущен */ }
      if (!reduce && performance.now() - lastT < 90 && Math.abs(vel) > 0.05) {
        stop();
        raf = window.requestAnimationFrame(glide);
      }
      window.setTimeout(function () { moved = 0; }, 0);
    };
    sheet.addEventListener("pointerup", end);
    sheet.addEventListener("pointercancel", end);

    /* после перетаскивания клик по карточке не открывает ссылку */
    sheet.addEventListener("click", function (event) {
      if (moved > 8) { event.preventDefault(); event.stopPropagation(); }
      moved = 0;
    }, true);

    /* стрелки, Home и End листают лист с клавиатуры */
    sheet.addEventListener("keydown", function (event) {
      var item = sheet.querySelector(".sheet__item");
      var step = item ? item.getBoundingClientRect().width + 16 : 300;
      var x = sheet.scrollLeft;
      if (event.key === "ArrowRight") x += step;
      else if (event.key === "ArrowLeft") x -= step;
      else if (event.key === "Home") x = 0;
      else if (event.key === "End") x = sheet.scrollWidth;
      else return;
      event.preventDefault();
      stop();
      sheet.scrollTo({ left: x, behavior: reduce ? "auto" : "smooth" });
    });
  })();

  /* ---------- Плавный скролл колесом ---------- */
  (function () {
    if (reduce || !fine) return;
    root.classList.add("heavy-smooth");

    var target = window.scrollY;
    var current = target;
    var running = false;
    var lastProg = 0;

    var maxY = function () { return Math.max(0, root.scrollHeight - window.innerHeight); };

    var step = function () {
      var max = maxY();
      if (target > max) target = max;
      current += (target - current) * 0.12;
      if (Math.abs(target - current) < 0.4) { current = target; running = false; }
      lastProg = performance.now();
      window.scrollTo(0, current);
      if (running) window.requestAnimationFrame(step);
    };

    var wake = function () {
      if (running) return;
      running = true;
      window.requestAnimationFrame(step);
    };

    window.addEventListener("wheel", function (event) {
      if (event.ctrlKey || event.defaultPrevented) return;
      if (doc.body.style.overflow === "hidden") return;
      if (event.target.closest && event.target.closest(".lightbox")) return;
      var dx = event.deltaX;
      var dy = event.deltaY;
      /* горизонтальный жест над листом работ отдаём нативному скроллу */
      if ((event.shiftKey || Math.abs(dx) > Math.abs(dy)) && event.target.closest && event.target.closest(".sheet")) return;
      if (event.shiftKey || Math.abs(dx) > Math.abs(dy)) return;

      var unit = event.deltaMode === 1 ? 32 : event.deltaMode === 2 ? window.innerHeight : 1;
      event.preventDefault();
      if (!running) { current = target = window.scrollY; }
      target = Math.max(0, Math.min(maxY(), target + dy * unit));
      wake();
    }, { passive: false });

    /* скролл клавиатурой, колесом поверх листа или ползунком синхронизирует цель */
    window.addEventListener("scroll", function () {
      if (performance.now() - lastProg > 150) { target = current = window.scrollY; }
    }, { passive: true });

    /* якорные ссылки едут тем же циклом и сохраняют фокус */
    doc.addEventListener("click", function (event) {
      var link = event.target.closest && event.target.closest('a[href^="#"]');
      if (!link) return;
      var hash = link.getAttribute("href");
      if (hash.length < 2) return;
      var el = doc.getElementById(hash.slice(1));
      if (!el) return;
      event.preventDefault();
      var top = el.getBoundingClientRect().top + window.scrollY - 76;
      target = Math.max(0, Math.min(maxY(), top));
      current = window.scrollY;
      wake();
      if (el.id === "main") {
        el.setAttribute("tabindex", "-1");
        el.focus({ preventScroll: true });
      }
    });
  })();
})();
