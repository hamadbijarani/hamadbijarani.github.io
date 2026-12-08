/* Shared script: theme (persist + prefers-color-scheme), copy, sidebar follow, quant sim, PEFT explorer */
(function () {
  "use strict";
  var $ = function (s) { return document.querySelector(s); };
  var $$ = function (s) { return Array.prototype.slice.call(document.querySelectorAll(s)); };

  // Theme
  var root = document.documentElement;
  var tb = $("[data-theme-toggle]");
  function applyTheme(isDark) {
    root.classList.toggle("dark", isDark);
    if (!tb) return;
    var icon = tb.querySelector(".theme-toggle__icon");
    var text = tb.querySelector(".theme-toggle__text");
    if (icon) icon.textContent = isDark ? "☀" : "☾";
    if (text) text.textContent = isDark ? "Light" : "Dark";
    tb.setAttribute("aria-label", isDark ? "Switch to light mode" : "Switch to dark mode");
    tb.title = isDark ? "Switch to light mode" : "Switch to dark mode";
  }
  var saved = null;
  try { saved = localStorage.getItem("hb-theme"); } catch (e) {}
  var prefersDark = false;
  try { prefersDark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches; } catch (e) {}
  applyTheme(saved ? saved === "dark" : prefersDark);

  if (tb) {
    tb.addEventListener("click", function () {
      var isDark = !root.classList.contains("dark");
      applyTheme(isDark);
      try { localStorage.setItem("hb-theme", isDark ? "dark" : "light"); } catch (e) {}
    });
  }

  // Copy buttons
  $$("[data-copy]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var status = btn.parentElement.querySelector('[role="status"]');
      function say(msg) {
        if (status) { status.textContent = msg; setTimeout(function () { status.textContent = ""; }, 2000); }
      }
      var textToCopy = btn.getAttribute("data-copy") || "";
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(textToCopy).then(function () { say("Copied"); }, function () { say("Unable to copy"); });
      } else {
        say("Unable to copy");
      }
    });
  });

  // Follow toggle (mobile sidebar)
  var fb = $("[data-follow]");
  if (fb) {
    fb.addEventListener("click", function () {
      var list = document.getElementById("author-links");
      if (!list) return;
      var isOpen = list.classList.toggle("is-open");
      fb.setAttribute("aria-expanded", String(isOpen));
    });
  }

  // Quantization simulator
  var qRoot = $("[data-quantization]");
  if (qRoot) (function () {
    var slider = $("[data-quant-slider]");
    var outl = $("[data-quant-outliers]");
    var lc = $("[data-q-line]");
    var mc = $("[data-q-mat]");
    var presets = $$("[data-quant-preset]");
    var seed = 7, W = [], OUT = { 37: 1, 150: -0.95, 201: 0.9 };
    function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
    function gauss() { return Math.sqrt(-2 * Math.log(rnd() || 1e-9)) * Math.cos(2 * Math.PI * rnd()); }
    for (var i = 0; i < 256; i++) W.push(Math.max(-0.7, Math.min(0.7, gauss() * 0.22)));
    function setup(c) {
      var dpr = window.devicePixelRatio || 1;
      var w = c.clientWidth, h = c.clientHeight;
      var ctx = c.getContext("2d");
      c.width = Math.round(w * dpr);
      c.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      return { ctx: ctx, w: w, h: h };
    }
    function heat(v, isDark) {
      var a = Math.min(1, Math.abs(v) * 1.15).toFixed(2);
      if (v >= 0) return (isDark ? "rgba(125,179,240," : "rgba(42,93,176,") + a + ")";
      return "rgba(220,120,80," + a + ")";
    }
    function draw() {
      if (!slider) return;
      var bits = Number(slider.value);
      var levels = Math.pow(2, bits);
      var isDark = document.documentElement.classList.contains("dark");
      var wArr = W.map(function (v, idx) { return (outl && outl.checked && OUT[idx] !== undefined) ? OUT[idx] : v; });
      var m = Math.max.apply(null, wArr.map(Math.abs));
      if (m === 0) m = 1e-9;
      var step = 2 * m / (levels - 1);
      var qArr = wArr.map(function (v) { return Math.round((v + m) / step) * step - m; });
      var mse = 0, pow = 0;
      wArr.forEach(function (v, idx) { mse += (v - qArr[idx]) * (v - qArr[idx]); pow += v * v; });
      mse /= 256; pow /= 256;
      var bitsOut = $("[data-quant-bits]"); if (bitsOut) bitsOut.textContent = String(bits);
      var memOut = $("[data-quant-memory]");
      if (memOut) memOut.textContent = Math.round(bits / 16 * 100) + "%";
      var levelsOut = $("[data-quant-levels]"); if (levelsOut) levelsOut.textContent = levels.toLocaleString();
      var mseOut = $("[data-quant-mse]"); if (mseOut) mseOut.textContent = mse.toExponential(2);
      var snrOut = $("[data-quant-snr]"); if (snrOut) snrOut.textContent = (pow > 0 && mse > 0 ? (10 * Math.log10(pow / mse)).toFixed(1) : "0") + " dB";
      presets.forEach(function (b) { b.setAttribute("aria-pressed", String(Number(b.getAttribute("data-quant-preset")) === bits)); });

      // Line chart
      if (lc) {
        var L = setup(lc), ctx = L.ctx, pad = 10, n = 64, dx = (L.w - 2 * pad) / n;
        function X(i) { return pad + (i + 0.5) * dx; }
        function Y(v) { return L.h / 2 - (v / (m * 1.08)) * (L.h / 2 - pad); }
        ctx.strokeStyle = isDark ? "#444" : "#ccc";
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(pad, Y(0)); ctx.lineTo(L.w - pad, Y(0)); ctx.stroke();
        if (bits <= 5) {
          ctx.globalAlpha = 0.5;
          for (var k = 0; k < levels; k++) {
            ctx.beginPath(); ctx.moveTo(pad, Y(-m + k * step)); ctx.lineTo(L.w - pad, Y(-m + k * step)); ctx.stroke();
          }
          ctx.globalAlpha = 1;
        }
        ctx.strokeStyle = isDark ? "#a0aec0" : "#666";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        for (var i2 = 0; i2 < n; i2++) { i2 === 0 ? ctx.moveTo(X(i2), Y(wArr[i2])) : ctx.lineTo(X(i2), Y(wArr[i2])); }
        ctx.stroke();
        ctx.strokeStyle = isDark ? "#7db3f0" : "#2a5db0";
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (var j = 0; j < n; j++) {
          var xa = X(j) - dx / 2, xb = X(j) + dx / 2;
          if (j === 0) ctx.moveTo(xa, Y(qArr[j]));
          else ctx.lineTo(xa, Y(qArr[j]));
          ctx.lineTo(xb, Y(qArr[j]));
        }
        ctx.stroke();
      }
      // Matrix heatmaps
      if (mc) {
        var M = setup(mc), ctx2 = M.ctx, gap = 8, pw = (M.w - 2 * gap) / 3, cell = Math.min(pw, M.h - 24) / 16, names = ["Original", "Quantized", "Error"];
        for (var p = 0; p < 3; p++) {
          var ox = p * (pw + gap) + (pw - cell * 16) / 2;
          for (var r = 0; r < 256; r++) {
            var v = p === 0 ? wArr[r] : p === 1 ? qArr[r] : (wArr[r] - qArr[r]) / (m * 0.5 || 1);
            ctx2.fillStyle = heat(v, isDark);
            ctx2.fillRect(ox + (r % 16) * cell, 4 + Math.floor(r / 16) * cell, cell + 0.4, cell + 0.4);
          }
          ctx2.strokeStyle = isDark ? "#444" : "#ccc";
          ctx2.strokeRect(ox, 4, cell * 16, cell * 16);
          ctx2.fillStyle = isDark ? "#a0aec0" : "#666";
          ctx2.font = "11px Inter, sans-serif";
          ctx2.textAlign = "center";
          ctx2.fillText(names[p], ox + cell * 8, M.h - 6);
        }
      }
    }
    if (slider) slider.addEventListener("input", draw);
    if (outl) outl.addEventListener("change", draw);
    presets.forEach(function (b) { b.addEventListener("click", function () { if (slider) { slider.value = b.getAttribute("data-quant-preset"); draw(); } }); });
    window.addEventListener("resize", draw);
    try {
      new MutationObserver(draw).observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    } catch (e) {}
    draw();
  })();

  // PEFT explorer (peft-explorer.html)
  var sel = {}, out = {};
  $$("[data-peft-select]").forEach(function (s) { sel[s.getAttribute("data-peft-select")] = s; });
  if (sel.model) {
    $$("[data-peft-out]").forEach(function (o) { out[o.getAttribute("data-peft-out")] = o; });
    var BB = [
      { n: "1.1B", p: 1.1e9, l: 24, h: 2048, f: 5504 },
      { n: "3.2B", p: 3.2e9, l: 32, h: 3072, f: 8192 },
      { n: "8.0B", p: 8.0e9, l: 32, h: 4096, f: 14336 },
      { n: "14.7B", p: 14.7e9, l: 40, h: 5120, f: 13824 }
    ];
    var RANKS = [4, 8, 16, 32, 64];
    var TARGETS = ["qv", "attention", "linear"];
    var TL = ["Q + V", "All attention", "All linear"];
    var PREC = ["FP16", "INT8", "INT4"];
    var BYTES = [2, 1, 0.5];
    var GIB = Math.pow(2, 30);
    function fillSelect(s, arr) { arr.forEach(function (t, i) { var o = document.createElement("option"); o.value = i; o.textContent = t; s.appendChild(o); }); }
    if (sel.model && sel.model.options.length === 0) fillSelect(sel.model, BB.map(function (b) { return b.n; }));
    if (sel.rank && sel.rank.options.length === 0) fillSelect(sel.rank, RANKS.map(String));
    if (sel.target && sel.target.options.length === 0) fillSelect(sel.target, TL);
    if (sel.precision && sel.precision.options.length === 0) fillSelect(sel.precision, PREC);
    if (sel.model) sel.model.value = 2;
    if (sel.rank) sel.rank.value = 2;
    if (sel.target) sel.target.value = 0;
    if (sel.precision) sel.precision.value = 0;
    function fmt(n) {
      if (n >= 1e9) return (n / 1e9).toFixed(2) + " B";
      if (n >= 1e6) return (n / 1e6).toFixed(2) + " M";
      return (n / 1e3).toFixed(1) + " K";
    }
    function recompute() {
      var m = BB[Number(sel.model.value)];
      var r = RANKS[Number(sel.rank.value)];
      var t = TARGETS[Number(sel.target.value)];
      var tr = m.l * r * ((t === "qv" ? 4 * m.h : 8 * m.h) + (t === "linear" ? 3 * (m.h + m.f) : 0));
      var peft = (m.p * BYTES[Number(sel.precision.value)] * 1.2 + tr * 16) / GIB + 2;
      var full = m.p * 16 / GIB + 2;
      if (out.trainable) out.trainable.textContent = fmt(tr);
      if (out.reduction) out.reduction.textContent = ((1 - tr / m.p) * 100).toFixed(2) + " %";
      if (out.peftvram) out.peftvram.textContent = peft.toFixed(1) + " GiB";
      if (out.peftvram2) out.peftvram2.textContent = peft.toFixed(1) + " GiB";
      if (out.fullvram) out.fullvram.textContent = full.toFixed(1) + " GiB";
      var bar = $("[data-peft-bar]");
      if (bar) bar.style.width = Math.max(2, Math.min(100, (peft / full) * 100)) + "%";
      var note = $("[data-peft-note]");
      if (note) note.textContent = peft <= 24 ? "Within a 24 GiB consumer GPU budget" : "Exceeds a 24 GiB consumer GPU budget";
    }
    Object.keys(sel).forEach(function (k) { if (sel[k]) sel[k].addEventListener("change", recompute); });
    recompute();
  }
})();
