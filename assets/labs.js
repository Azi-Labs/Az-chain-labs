/* ============================================
   Az-chain-labs 实验公共库
   原来这些函数在四个页面里各有一份（SHA-256 两份、画图工具三份），
   现在合并到这里，各页只保留自己的业务逻辑。
   全部挂在 window.LAB 下，不污染全局。
   ============================================ */
(function (w) {
  'use strict';

  /* ---------- 小工具 ---------- */
  var $ = function (id) { return document.getElementById(id); };
  var fmt = function (n, d) {
    return (n == null || !isFinite(n)) ? '—'
      : n.toLocaleString(undefined, { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 });
  };
  var pct = function (n, d) {
    return (n == null || !isFinite(n)) ? '—' : (n >= 0 ? '+' : '') + n.toFixed(d == null ? 2 : d) + '%';
  };
  var cut = function (s, n) { return s.length > n ? s.slice(0, n) + '…' : s; };

  /* 固定种子的伪随机，保证演示数据可复现 */
  function lcg(seed) { var s = seed >>> 0; return function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
  function gaussFrom(r) { var u = Math.max(r(), 1e-12), v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }

  /* ---------- SHA-256（纯 JS，本地计算，与比特币同一算法） ---------- */
  var K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2]);
  var ENC = new TextEncoder(), W = new Uint32Array(64), HEX = '0123456789abcdef';
  function rotr(x, n) { return (x >>> n) | (x << (32 - n)); }

  function sha256(str) {
    var data = ENC.encode(str), l = data.length, bits = l * 8;
    var pad = (56 - (l + 1) % 64 + 64) % 64, total = l + 1 + pad + 8;
    var m = new Uint8Array(total); m.set(data); m[l] = 0x80;
    var hi = Math.floor(bits / 4294967296), lo = bits >>> 0;
    m[total - 8] = (hi >>> 24) & 255; m[total - 7] = (hi >>> 16) & 255; m[total - 6] = (hi >>> 8) & 255; m[total - 5] = hi & 255;
    m[total - 4] = (lo >>> 24) & 255; m[total - 3] = (lo >>> 16) & 255; m[total - 2] = (lo >>> 8) & 255; m[total - 1] = lo & 255;
    var h0 = 0x6a09e667, h1 = 0xbb67ae85, h2 = 0x3c6ef372, h3 = 0xa54ff53a,
        h4 = 0x510e527f, h5 = 0x9b05688c, h6 = 0x1f83d9ab, h7 = 0x5be0cd19;
    for (var off = 0; off < total; off += 64) {
      for (var i = 0; i < 16; i++) { var j = off + i * 4; W[i] = ((m[j] << 24) | (m[j + 1] << 16) | (m[j + 2] << 8) | m[j + 3]) >>> 0; }
      for (i = 16; i < 64; i++) {
        var x = W[i - 15], y = W[i - 2];
        var s0 = (rotr(x, 7) ^ rotr(x, 18) ^ (x >>> 3)) >>> 0;
        var s1 = (rotr(y, 17) ^ rotr(y, 19) ^ (y >>> 10)) >>> 0;
        W[i] = (W[i - 16] + s0 + W[i - 7] + s1) >>> 0;
      }
      var a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
      for (i = 0; i < 64; i++) {
        var S1 = (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) >>> 0;
        var ch = ((e & f) ^ ((~e) & g)) >>> 0;
        var t1 = (h + S1 + ch + K[i] + W[i]) >>> 0;
        var S0 = (rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) >>> 0;
        var mj = ((a & b) ^ (a & c) ^ (b & c)) >>> 0;
        var t2 = (S0 + mj) >>> 0;
        h = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
      }
      h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0;
      h4 = (h4 + e) >>> 0; h5 = (h5 + f) >>> 0; h6 = (h6 + g) >>> 0; h7 = (h7 + h) >>> 0;
    }
    var out = '', hs = [h0, h1, h2, h3, h4, h5, h6, h7];
    for (i = 0; i < 8; i++) { var v = hs[i]; for (var k = 28; k >= 0; k -= 4) out += HEX[(v >>> k) & 15]; }
    return out;
  }

  function randHex(n) {
    var a = new Uint8Array(n);
    if (w.crypto && crypto.getRandomValues) crypto.getRandomValues(a);
    else for (var i = 0; i < n; i++) a[i] = Math.floor(Math.random() * 256);
    var s = ''; for (var j = 0; j < n; j++) s += ('0' + a[j].toString(16)).slice(-2);
    return s;
  }

  /* ---------- 画布 ---------- */
  function tok(name) { return getComputedStyle(document.documentElement).getPropertyValue(name).trim(); }

  /* ⚠ 高度只在第一次读取并锁存。canvas.height 会回写 height 属性，
     若每次都从属性读，在 dpr>1 的屏幕上高度会被逐次放大、页面被无限拉高。 */
  function base(cv, pad) {
    var dpr = Math.min(w.devicePixelRatio || 1, 2);
    if (!cv.__h) cv.__h = parseInt(cv.getAttribute('height'), 10) || 180;
    var width = cv.clientWidth || 600, height = cv.__h;
    cv.width = Math.round(width * dpr); cv.height = Math.round(height * dpr);
    cv.style.height = height + 'px';
    var c = cv.getContext('2d');
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, width, height);
    return { c: c, w: width, h: height, pad: pad, iw: width - pad.l - pad.r, ih: height - pad.t - pad.b };
  }
  function gridY(g, n) {
    g.c.strokeStyle = tok('--grid'); g.c.lineWidth = 1;
    for (var i = 0; i <= n; i++) {
      var y = g.pad.t + g.ih * i / n;
      g.c.beginPath(); g.c.moveTo(g.pad.l, y); g.c.lineTo(g.pad.l + g.iw, y); g.c.stroke();
    }
  }
  function yLab(g, arr, f) {
    g.c.fillStyle = tok('--text-3'); g.c.font = '500 9px ' + tok('--font-mono'); g.c.textAlign = 'right';
    arr.forEach(function (o) { g.c.fillText(f(o.v), g.pad.l - 5, o.y + 3); });
  }
  function xLab(g, arr, f) {
    g.c.fillStyle = tok('--text-3'); g.c.font = '500 9px ' + tok('--font-mono'); g.c.textAlign = 'center';
    arr.forEach(function (o) { g.c.fillText(f(o.v), o.x, g.h - 6); });
  }
  function xhair(g, x, y0, y1) {
    /* 兼容第二课早期的 (ctx, x, yTop, yBottom) 写法 */
    if (g && typeof g.beginPath === 'function') g = { c: g, pad: { t: y0 || 0 }, ih: (y1 || 0) - (y0 || 0) };
    g.c.strokeStyle = tok('--text-3'); g.c.lineWidth = 1; g.c.globalAlpha = .55; g.c.setLineDash([3, 3]);
    g.c.beginPath(); g.c.moveTo(x, g.pad.t); g.c.lineTo(x, g.pad.t + g.ih); g.c.stroke();
    g.c.setLineDash([]); g.c.globalAlpha = 1;
  }
  function dot(g, x, y, colVar) {
    g.c.beginPath(); g.c.arc(x, y, 4.5, 0, 7); g.c.fillStyle = tok(colVar); g.c.fill();
    g.c.lineWidth = 2; g.c.strokeStyle = tok('--bg'); g.c.stroke();
  }

  /* ---------- 悬停读数 ---------- */
  function hookHover(cv, tip, onMove) {
    function handle(ev) {
      var r = cv.getBoundingClientRect(), pt = (ev.touches && ev.touches[0]) || ev;
      var x = pt.clientX - r.left;
      if (x < 0 || x > r.width) { onMove(null); return; }
      onMove(x);
    }
    cv.addEventListener('mousemove', handle);
    cv.addEventListener('touchmove', handle, { passive: true });
    cv.addEventListener('mouseleave', function () { onMove(null); tip.classList.remove('show'); });
  }
  function placeTip(tip, cv, px, html) {
    tip.innerHTML = html; tip.classList.add('show');
    var tw = tip.offsetWidth, cw = cv.clientWidth;
    var left = px + 12; if (left + tw > cw) left = px - tw - 12; if (left < 0) left = 0;
    tip.style.left = left + 'px'; tip.style.top = '6px';
  }

  /* ---------- 重绘登记：换主题、改窗宽时统一重画 ---------- */
  var charts = [];
  function chart(fn) { charts.push(fn); return fn; }
  function redrawAll() { charts.forEach(function (f) { try { f(); } catch (e) { } }); }
  var lastW = w.innerWidth;
  w.addEventListener('resize', function () {
    if (w.innerWidth === lastW) return;      /* 只有宽度变了才重画，避免高度抖动自我触发 */
    lastW = w.innerWidth;
    clearTimeout(w.__labT); w.__labT = setTimeout(redrawAll, 150);
  });
  if (w.matchMedia) {
    var mq = w.matchMedia('(prefers-color-scheme: dark)');
    if (mq.addEventListener) mq.addEventListener('change', redrawAll);
  }
  document.addEventListener('azlabs:themechange', redrawAll);

  function logLine(box, cls, txt) {
    var d = document.createElement('div');
    if (cls) d.className = cls;
    d.innerHTML = txt; box.appendChild(d); box.scrollTop = box.scrollHeight;
  }


  /* ---------- 兼容层：第二课与看板早期用的几个别名 ---------- */
  /* prep(cv,h)：不带 pad 的简版画布准备，第二课的三张图在用 */
  function prep(cv, h) {
    var dpr = Math.min(w.devicePixelRatio || 1, 2);
    if (!cv.__h) cv.__h = h;
    var width = cv.clientWidth || 600, height = cv.__h;
    cv.width = Math.round(width * dpr); cv.height = Math.round(height * dpr);
    cv.style.height = height + 'px';
    var c = cv.getContext('2d');
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, width, height);
    return { c: c, w: width, h: height };
  }
  /* axes(c,w,h,pad,xLabel,yLabel)：画网格 + 两条轴 + 轴标题 */
  function axes(c, width, height, pad, xl, yl) {
    c.strokeStyle = tok('--grid'); c.lineWidth = 1;
    for (var i = 0; i <= 4; i++) {
      var y = pad.t + (height - pad.t - pad.b) * i / 4;
      c.beginPath(); c.moveTo(pad.l, y); c.lineTo(width - pad.r, y); c.stroke();
    }
    c.strokeStyle = tok('--border');
    c.beginPath(); c.moveTo(pad.l, pad.t); c.lineTo(pad.l, height - pad.b); c.lineTo(width - pad.r, height - pad.b); c.stroke();
    c.fillStyle = tok('--text-3'); c.font = '500 10px ' + tok('--font-mono');
    if (xl) { c.textAlign = 'center'; c.fillText(xl, (pad.l + width - pad.r) / 2, height - 3); }
    if (yl) { c.textAlign = 'left'; c.fillText(yl, pad.l + 2, 10); }
  }

  w.LAB = {
    $: $, fmt: fmt, pct: pct, cut: cut, lcg: lcg, gaussFrom: gaussFrom,
    sha256: sha256, randHex: randHex,
    tok: tok, base: base, gridY: gridY, yLab: yLab, xLab: xLab, xhair: xhair, dot: dot,
    hookHover: hookHover, placeTip: placeTip, chart: chart, redrawAll: redrawAll, logLine: logLine,
    prep: prep, axes: axes,
    /* 别名：保持各页原有写法可用 */
    yLabels: yLab, crosshair: xhair
  };
})(window);
