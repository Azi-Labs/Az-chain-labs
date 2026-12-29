/* ============================================
   Az-chain-labs 全站壳层
   每个页面只写自己的正文，导航 / 主题 / 进度 / 搜索 / 交叉引用 / 术语
   全部由这个文件在运行时接管。
   页面契约：<body data-unit="L1" data-base="../">
   ============================================ */
(function (w, d) {
  'use strict';

  var BODY = d.body;
  var UNIT = BODY.getAttribute('data-unit') || '';
  var BASE = BODY.getAttribute('data-base') || '';
  var SITE = w.SITE || { units: [] };
  var unit = SITE.units.filter(function (u) { return u.code === UNIT; })[0] || null;
  var PROG_KEY = 'azlabs-progress';
  var THEME_KEY = 'azi-theme';          /* 与 azi36.com 主站同一个键 */

  function el(tag, cls, html) {
    var e = d.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    return e;
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }

  /* ---------- 进度：跨页共享一份 ---------- */
  function readProgress() {
    try { return JSON.parse(localStorage.getItem(PROG_KEY) || '{}') || {}; }
    catch (e) { return {}; }
  }
  var prog = readProgress();
  // 首页可能直接从前进/后退缓存恢复。回到它时再读取课程页的最新记录。
  function refreshHome() {
    if (!unit) w.AZLABS.prog = prog = readProgress();
  }
  function saveProg() { try { localStorage.setItem(PROG_KEY, JSON.stringify(prog)); } catch (e) { } }
  function unitProg(code) {
    if (!prog[code]) prog[code] = { labs: {}, read: 0 };
    if (!prog[code].labs) prog[code].labs = {};
    return prog[code];
  }
  function labsDone(code) { var p = prog[code]; if (!p || !p.labs) return 0; var n = 0; for (var k in p.labs) if (p.labs[k]) n++; return n; }
  function totalDone() { var n = 0; SITE.units.forEach(function (u) { n += labsDone(u.code); }); return n; }
  function totalLabs() { var n = 0; SITE.units.forEach(function (u) { n += u.labCount || 0; }); return n; }
  w.AZLABS = { prog: prog, refreshHome: refreshHome, save: saveProg, labsDone: labsDone, totalDone: totalDone, totalLabs: totalLabs, unitProg: unitProg };

  /* ---------- 主题 ---------- */
  function curTheme() {
    var t = d.documentElement.getAttribute('data-theme');
    if (t) return t;
    return (w.matchMedia && w.matchMedia('(prefers-color-scheme: dark)').matches) ? 'dark' : 'light';
  }
  function setTheme(t) {
    if (t) d.documentElement.setAttribute('data-theme', t);
    else d.documentElement.removeAttribute('data-theme');
    try { t ? localStorage.setItem(THEME_KEY, t) : localStorage.removeItem(THEME_KEY); } catch (e) { }
    d.dispatchEvent(new CustomEvent('azlabs:themechange'));
    syncThemeBtn();
  }
  var themeBtn = null;
  function syncThemeBtn() {
    if (!themeBtn) return;
    var dark = curTheme() === 'dark';
    themeBtn.setAttribute('aria-label', dark ? '切换到浅色' : '切换到深色');
    themeBtn.title = dark ? '切换到浅色' : '切换到深色';
    themeBtn.innerHTML = dark
      ? '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5 5l1.4 1.4M17.6 17.6L19 19M19 5l-1.4 1.4M6.4 17.6L5 19"/></svg>'
      : '<svg viewBox="0 0 24 24"><path d="M20 14.5A8.2 8.2 0 0 1 9.5 4 8.3 8.3 0 1 0 20 14.5z"/></svg>';
  }

  /* ---------- 顶部导航 ---------- */
  /* 颜色本体在 style.css 的 --u-XX 里（成对定义，深浅两套），这里只做引用，
     免得深色模式下顶栏点还用亮色模式的深色值。 */
  function buildHeader() {
    var h = el('header', 'site-header');
    var bar = el('div', 'bar');

    var logo = el('a', 'site-logo');
    logo.href = BASE || './';
    logo.setAttribute('aria-label', 'Az-chain labs 首页');
    var mark = el('img', 'logo-mark');
    mark.src = d.querySelector('link[rel="icon"]').href;
    mark.alt = '';
    logo.appendChild(mark);
    logo.appendChild(el('span', 'wordmark', 'Az-chain<b>labs</b>'));
    bar.appendChild(logo);

    var nav = el('nav', 'unit-nav');
    nav.setAttribute('aria-label', '课程导航');
    SITE.units.forEach(function (u, i) {
      var a = el('a');
      a.href = BASE + u.path;
      a.style.setProperty('--u', 'var(--u-' + u.code + ', var(--brand))');
      a.innerHTML = '<span class="dot"></span><span class="unit-title">' + esc(u.title) + '</span>' +
        '<span class="short-name">' + esc(({ L1: '入门', L2: '进阶', L3: '机制', LAB: '看板' })[u.code] || u.title) + '</span>';
      a.title = u.title;
      a.setAttribute('aria-label', u.title);
      if (u.code === UNIT) a.setAttribute('aria-current', 'page');
      nav.appendChild(a);
    });
    bar.appendChild(nav);

    var act = el('div', 'hdr-actions');
    var sh = el('button', 'search-hint');
    sh.type = 'button';
    sh.innerHTML = '<svg style="width:.85rem;height:.85rem;fill:none;stroke:currentColor;stroke-width:2" viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg><span>搜索章节与实验</span><kbd>' + (/Mac/.test(navigator.platform) ? '⌘K' : 'Ctrl K') + '</kbd>';
    sh.addEventListener('click', openSearch);
    act.appendChild(sh);

    var sBtn = el('button', 'icon-btn only-narrow');
    sBtn.type = 'button'; sBtn.title = '搜索'; sBtn.setAttribute('aria-label', '搜索');
    sBtn.innerHTML = '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>';
    sBtn.addEventListener('click', openSearch);
    act.appendChild(sBtn);

    themeBtn = el('button', 'icon-btn');
    themeBtn.type = 'button';
    themeBtn.addEventListener('click', function () { setTheme(curTheme() === 'dark' ? 'light' : 'dark'); });
    act.appendChild(themeBtn);
    bar.appendChild(act);

    h.appendChild(bar);
    var rb = el('div', 'read-bar', '<i></i>');
    h.appendChild(rb);
    BODY.insertBefore(h, BODY.firstChild);
    syncThemeBtn();
    return rb.firstChild;
  }

  /* ---------- 搜索 ---------- */
  var mask, input, results, idx = [], sel = 0, onlyLabs = false, opener;
  function buildIndex() {
    SITE.units.forEach(function (u) {
      idx.push({ u: u.title, t: u.title + ' · ' + u.sub, k: '课程', href: BASE + u.path, s: u.title + ' ' + u.sub + ' ' + u.desc });
      (u.chapters || []).forEach(function (c) {
        idx.push({ u: u.title, t: c.n + ' ' + c.t, k: c.part || '章节', href: BASE + u.path + '#' + c.id, s: c.t + ' ' + c.n + ' ' + (c.part || '') });
        (c.labs || []).forEach(function (l) {
          var numbered = /^\d+$/.test(l.n);
          idx.push({
            u: u.title, t: '实验 ' + l.n + ' · ' + l.t, k: '实验', numbered: numbered,
            href: BASE + u.path + '#' + (numbered ? 'lab-' + l.n : c.id),
            s: l.t + ' 实验 ' + l.n + ' ' + u.title
          });
        });
      });
    });
  }
  function buildSearch() {
    mask = el('div', 'search-mask');
    var box = el('div', 'search-box');
    input = el('input');
    input.type = 'text'; input.placeholder = '搜章节、实验、术语…'; input.setAttribute('aria-label', '搜索');
    var head = el('div', 'search-head');
    var cancel = el('button', 'search-cancel', '关闭');
    cancel.type = 'button';
    cancel.addEventListener('click', closeSearch);
    head.appendChild(input);
    head.appendChild(cancel);
    box.appendChild(head);
    results = el('div', 'search-results');
    box.appendChild(results);
    box.appendChild(el('div', 'search-foot', '<span><kbd>↑</kbd><kbd>↓</kbd> 选择</span><span><kbd>↵</kbd> 打开</span><span><kbd>Esc</kbd> 关闭</span>'));
    mask.appendChild(box);
    mask.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeSearch(); });
    mask.addEventListener('click', function (e) { if (e.target === mask) closeSearch(); });
    input.addEventListener('input', function () { render(input.value); });
    input.addEventListener('keydown', function (e) {
      if (e.isComposing) return;
      var items = results.querySelectorAll('.sr');
      if (e.key === 'ArrowDown') { e.preventDefault(); sel = Math.min(sel + 1, items.length - 1); mark(items); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); sel = Math.max(sel - 1, 0); mark(items); }
      else if (e.key === 'Enter') { if (items[sel]) items[sel].click(); }
    });
    d.body.appendChild(mask);
  }
  function mark(items) {
    items.forEach(function (x, i) { x.classList.toggle('on', i === sel); });
    if (items[sel]) items[sel].scrollIntoView({ block: 'nearest' });
  }
  function hi(text, q) {
    if (!q) return esc(text);
    var i = text.toLowerCase().indexOf(q.toLowerCase());
    if (i < 0) return esc(text);
    return esc(text.slice(0, i)) + '<mark>' + esc(text.slice(i, i + q.length)) + '</mark>' + esc(text.slice(i + q.length));
  }
  function render(q) {
    q = (q || '').trim(); sel = 0;
    var pool = onlyLabs ? idx.filter(function (r) { return r.numbered; }) : idx;
    var list = q ? pool.filter(function (r) { return r.s.toLowerCase().indexOf(q.toLowerCase()) >= 0; }) : pool;
    if (!list.length) { results.innerHTML = '<div class="search-empty">没找到「' + esc(q) + '」<br><span style="font-size:.8rem">试试「重入」「资金费率」「无常损失」「蜜罐」</span></div>'; return; }
    results.innerHTML = '';
    list.forEach(function (r) {
      var a = el('a', 'sr');
      a.href = r.href;
      a.addEventListener('click', function (e) { if (!e.metaKey && !e.ctrlKey) closeSearch(); });
      a.innerHTML = '<span class="u">' + esc(r.u.replace('链上', '').replace('指标读法', '')) + '</span><span class="t">' + hi(r.t, q) + '</span><span class="k">' + esc(r.k) + '</span>';
      results.appendChild(a);
    });
    mark(results.querySelectorAll('.sr'));
  }
  // iOS 弹出键盘时布局高度可以不变，列表须跟随实际可见区域。
  function fitSearch() {
    var view = w.visualViewport;
    mask.style.setProperty('--view-top', view.offsetTop + 'px');
    mask.style.setProperty('--view-height', view.height + 'px');
  }
  function openSearch(mode) {
    onlyLabs = mode === 'labs';
    opener = d.activeElement;
    mask.classList.add('open');
    if (w.visualViewport) {
      fitSearch();
      w.visualViewport.addEventListener('resize', fitSearch);
      w.visualViewport.addEventListener('scroll', fitSearch);
    }
    input.placeholder = onlyLabs ? '按名称筛选实验…' : '搜章节、实验、术语…';
    input.value = ''; render(''); input.focus();
  }
  function closeSearch() {
    if (w.visualViewport) {
      w.visualViewport.removeEventListener('resize', fitSearch);
      w.visualViewport.removeEventListener('scroll', fitSearch);
    }
    input.blur();
    mask.classList.remove('open');
    if (opener) opener.focus({ preventScroll: true });
  }

  /* ---------- 左侧目录 ---------- */
  function buildRail() {
    var list = d.getElementById('railList');
    if (!list || !unit) return null;
    var secs = [].slice.call(d.querySelectorAll('.chap, .sec'));
    var links = [], lastPart = null, ol = null;
    secs.forEach(function (s) {
      var part = s.getAttribute('data-part') || '';
      if (part !== lastPart) {
        if (part) list.appendChild(el('div', 'rail-part', esc(part)));
        ol = el('ol'); list.appendChild(ol); lastPart = part;
      }
      if (!ol) { ol = el('ol'); list.appendChild(ol); }
      var numEl = s.querySelector('.chap-num, .sn');
      var ttlEl = s.querySelector('h2, h3');
      if (!numEl || !ttlEl) return;
      var num = numEl.textContent.replace(/[^\d]/g, '') || numEl.textContent.trim();
      var t = ttlEl.textContent.split('：')[0].split('，')[0];
      var li = el('li');
      li.innerHTML = '<a href="#' + s.id + '"><span class="n">' + esc(num) + '</span><span>' + esc(t) + '</span></a>';
      ol.appendChild(li); links.push(li.firstChild);
    });
    if ('IntersectionObserver' in w) {
      var io = new IntersectionObserver(function (es) {
        es.forEach(function (e) {
          if (!e.isIntersecting) return;
          var i = secs.indexOf(e.target);
          if (!prog.last || prog.last.unit !== UNIT || prog.last.chapter !== e.target.id) {
            prog.last = { unit: UNIT, chapter: e.target.id };
            saveProg();
          }
          links.forEach(function (a, j) { a.classList.toggle('on', j === i); });
        });
      }, { rootMargin: '-15% 0px -70% 0px' });
      secs.forEach(function (s) { io.observe(s); });
    }
    return links;
  }

  /* ---------- 实验完成状态 ---------- */
  function wireLabs() {
    if (!unit) return;
    var p = unitProg(UNIT);
    [].forEach.call(d.querySelectorAll('.lab'), function (lab, i) {
      var head = lab.querySelector('.lab-head');
      var idEl = lab.querySelector('.lab-id');
      if (!head || !idEl) return;
      /* 只有带编号的实验才计入进度；「先试一下」「附录」这类面板不参与，
         否则单元进度会出现 10/8 这种数字。 */
      var num = idEl.textContent.match(/\d+/);
      if (!num) return;
      var key = num[0];
      if (!lab.id) lab.id = 'lab-' + key;
      var b = el('button', 'lab-done');
      b.type = 'button';
      function sync() {
        var on = !!p.labs[key];
        b.setAttribute('data-done', on ? '1' : '0');
        b.innerHTML = on ? '✓ 已完成' : '标记完成';
      }
      b.addEventListener('click', function () {
        p.labs[key] = !p.labs[key]; saveProg(); sync(); paintFoot();
      });
      sync(); head.appendChild(b);
    });
  }

  /* ---------- 交叉引用活化 ---------- */
  var UNIT_BY_NAME = { '第一课': 'L1', '第二课': 'L2', '第三课': 'L3' };
  function chapHref(code, num) {
    var u = SITE.units.filter(function (x) { return x.code === code; })[0];
    if (!u) return null;
    var c = (u.chapters || []).filter(function (x) { return parseInt(x.n, 10) === parseInt(num, 10); })[0];
    if (!c) return null;
    return (code === UNIT ? '' : BASE + u.path) + '#' + c.id;
  }
  var SKIP = /^(A|CODE|PRE|SCRIPT|STYLE|BUTTON|INPUT|TEXTAREA|SELECT|H1|H2|H3|H4)$/;
  function walkText(root, fn) {
    var wk = d.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode: function (n) {
        for (var p = n.parentNode; p && p !== root; p = p.parentNode) {
          if (SKIP.test(p.nodeName) || p.classList && (p.classList.contains('term') || p.classList.contains('rail') || p.classList.contains('site-header'))) return NodeFilter.FILTER_REJECT;
        }
        return n.nodeValue && n.nodeValue.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
      }
    });
    var nodes = [], n;
    while ((n = wk.nextNode())) nodes.push(n);
    nodes.forEach(fn);
  }
  function activateXrefs(root) {
    var re = /(第[一二三]课)?第\s*0?(\d{1,2})\s*章|(第[一二三]课)/g;
    walkText(root, function (node) {
      var txt = node.nodeValue;
      if (!/第\s*0?\d{1,2}\s*章|第[一二三]课/.test(txt)) return;
      var frag = d.createDocumentFragment(), last = 0, m;
      re.lastIndex = 0;
      while ((m = re.exec(txt))) {
        var whole = m[0], code, href, num;
        if (m[2] != null) { code = m[1] ? UNIT_BY_NAME[m[1]] : UNIT; num = m[2]; href = chapHref(code, num); }
        else { code = UNIT_BY_NAME[m[3]]; var u = SITE.units.filter(function (x) { return x.code === code; })[0]; href = (code === UNIT || !u) ? null : BASE + u.path; }
        if (!href) continue;
        if (m.index > last) frag.appendChild(d.createTextNode(txt.slice(last, m.index)));
        var a = el('a', 'xref', esc(whole));
        a.href = href;
        frag.appendChild(a);
        last = m.index + whole.length;
      }
      if (!last) return;
      if (last < txt.length) frag.appendChild(d.createTextNode(txt.slice(last)));
      node.parentNode.replaceChild(frag, node);
    });
  }

  /* ---------- 术语悬停 ---------- */
  var pop = null;
  function activateTerms(root) {
    var G = w.GLOSSARY;
    if (!G) return;
    var seen = {};
    var terms = Object.keys(G).sort(function (a, b) { return b.length - a.length; });
    walkText(root, function (node) {
      var txt = node.nodeValue, hit = null, at = -1;
      for (var i = 0; i < terms.length; i++) {
        if (seen[terms[i]]) continue;
        var p = txt.indexOf(terms[i]);
        if (p >= 0 && (at < 0 || p < at)) { at = p; hit = terms[i]; }
      }
      if (!hit) return;
      seen[hit] = 1;
      var frag = d.createDocumentFragment();
      frag.appendChild(d.createTextNode(txt.slice(0, at)));
      var s = el('span', 'term', esc(hit));
      s.setAttribute('data-term', hit);
      frag.appendChild(s);
      frag.appendChild(d.createTextNode(txt.slice(at + hit.length)));
      node.parentNode.replaceChild(frag, node);
    });
    if (pop) return;
    pop = el('div', 'term-pop'); d.body.appendChild(pop);
    d.addEventListener('mouseover', function (e) {
      var t = e.target.closest && e.target.closest('.term');
      if (!t) return;
      var g = G[t.getAttribute('data-term')];
      if (!g) return;
      pop.innerHTML = '<b>' + esc(t.getAttribute('data-term')) + (g.en ? ' <em>' + esc(g.en) + '</em>' : '') + '</b>' + esc(g.d);
      pop.classList.add('show');
      var r = t.getBoundingClientRect();
      var top = r.bottom + 8, left = Math.min(Math.max(8, r.left), w.innerWidth - pop.offsetWidth - 8);
      if (top + pop.offsetHeight > w.innerHeight - 8) top = r.top - pop.offsetHeight - 8;
      pop.style.top = top + 'px'; pop.style.left = left + 'px';
    });
    d.addEventListener('mouseout', function (e) {
      if (e.target.closest && e.target.closest('.term')) pop.classList.remove('show');
    });
  }

  /* ---------- 「深入」弹窗 ----------
     正文：<button class="deep" data-deep="ID">标题</button>
     内容：<template id="ID" data-title="标题">…</template>（同页任意位置）
     打开时把模板克隆进弹窗，并对弹窗内容跑一遍交叉引用与术语活化。 */
  var deepMask, deepBody, deepTitle, deepLast = null, deepKey = 'azlabs-deep';
  var deepSeen = {};
  try { deepSeen = JSON.parse(localStorage.getItem(deepKey) || '{}') || {}; } catch (e) { deepSeen = {}; }
  function buildDeep() {
    if (!d.querySelector('[data-deep]')) return;
    deepMask = el('div', 'deep-mask');
    deepMask.setAttribute('role', 'dialog'); deepMask.setAttribute('aria-modal', 'true');
    var box = el('div', 'deep-box');
    var head = el('div', 'deep-head');
    head.appendChild(el('span', 'deep-k', '深入'));
    deepTitle = el('h3'); head.appendChild(deepTitle);
    var x = el('button', 'icon-btn'); x.type = 'button'; x.title = '关闭'; x.setAttribute('aria-label', '关闭');
    x.innerHTML = '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>';
    x.addEventListener('click', closeDeep);
    head.appendChild(x);
    box.appendChild(head);
    deepBody = el('div', 'deep-body'); box.appendChild(deepBody);
    box.appendChild(el('div', 'deep-foot', '<span>深入内容不计入进度，跳过也不影响实验</span><span><kbd>Esc</kbd> 关闭</span>'));
    deepMask.appendChild(box);
    deepMask.addEventListener('click', function (e) { if (e.target === deepMask) closeDeep(); });
    d.body.appendChild(deepMask);
    d.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('[data-deep]');
      if (b) { e.preventDefault(); openDeep(b.getAttribute('data-deep'), b); }
    });
    d.addEventListener('keydown', function (e) { if (e.key === 'Escape' && deepMask.classList.contains('open')) closeDeep(); });
    [].forEach.call(d.querySelectorAll('[data-deep]'), function (b) { if (deepSeen[b.getAttribute('data-deep')]) b.classList.add('seen'); });
  }
  function openDeep(id, from) {
    var tpl = d.getElementById(id);
    if (!tpl || !deepMask) return;
    deepTitle.textContent = tpl.getAttribute('data-title') || (from && from.textContent) || '';
    deepBody.innerHTML = '';
    deepBody.appendChild(tpl.content ? tpl.content.cloneNode(true) : d.createRange().createContextualFragment(tpl.innerHTML));
    activateXrefs(deepBody); activateTerms(deepBody);
    deepLast = from || null;
    deepMask.classList.add('open'); BODY.classList.add('deep-lock');
    deepBody.scrollTop = 0;
    deepSeen[id] = 1; try { localStorage.setItem(deepKey, JSON.stringify(deepSeen)); } catch (e) { }
    if (from) from.classList.add('seen');
    setTimeout(function () { var f = deepMask.querySelector('.icon-btn'); if (f) f.focus(); }, 30);
  }
  function closeDeep() {
    if (!deepMask) return;
    deepMask.classList.remove('open'); BODY.classList.remove('deep-lock');
    if (deepLast && deepLast.focus) deepLast.focus();
  }

  /* ---------- 页脚翻页 ---------- */
  function buildPager() {
    var foot = d.querySelector('.foot');
    if (!foot || !unit) return;
    var i = SITE.units.findIndex(function (u) { return u.code === UNIT; });
    var prev = SITE.units[i - 1], next = SITE.units[i + 1];
    if (!prev && !next) return;
    var p = el('div', 'pager');
    if (prev) p.innerHTML += '<a href="' + BASE + prev.path + '"><span class="lbl">← 上一课</span><span class="ttl">' + esc(prev.title) + '</span></a>';
    if (next) p.innerHTML += '<a href="' + BASE + next.path + '"><span class="lbl">下一课 →</span><span class="ttl">' + esc(next.title) + '</span></a>';
    foot.insertBefore(p, foot.firstChild);
  }

  /* ---------- 进度显示 ---------- */
  var railBar, railPct, topBar;
  function paintFoot() {
    if (!unit) return;
    var done = labsDone(UNIT), tot = unit.labCount || 0;
    if (railPct) railPct.textContent = tot ? (done + ' / ' + tot + ' 个实验') : '';
    if (railBar) railBar.style.width = (tot ? done / tot * 100 : 0) + '%';
  }
  function wireProgress() {
    var foot = d.querySelector('.rail-foot');
    if (foot) {
      foot.innerHTML = '本课进度 <span id="_rp"></span><div class="rail-bar"><i id="_rb"></i></div>';
      railPct = d.getElementById('_rp'); railBar = d.getElementById('_rb');
    }
    paintFoot();
    function upd() {
      var h = d.documentElement, max = h.scrollHeight - h.clientHeight;
      var p = max > 0 ? Math.min(100, w.scrollY / max * 100) : 0;
      if (topBar) topBar.style.width = p + '%';
      if (unit) { var up = unitProg(UNIT); if (Math.round(p) > (up.read || 0)) { up.read = Math.round(p); saveProg(); } }
    }
    w.addEventListener('scroll', upd, { passive: true });
    w.addEventListener('resize', upd);
    upd();
  }

  /* ---------- 启动 ---------- */
  /* 复核日期只在 site.js 写一次；data-reviewed="cn" 输出「2026 年 8 月 22 日」，否则输出 ISO。 */
  function fillReviewed() {
    var iso = SITE.reviewed || '';
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
    var cn = m ? m[1] + ' 年 ' + (+m[2]) + ' 月 ' + (+m[3]) + ' 日' : iso;
    d.querySelectorAll('[data-reviewed]').forEach(function (el) { el.textContent = el.getAttribute('data-reviewed') === 'cn' ? cn : iso; });
  }
  function init() {
    fillReviewed();
    topBar = buildHeader();
    buildIndex();
    buildSearch();
    var findLab = d.getElementById('findLab');
    if (findLab) findLab.addEventListener('click', function () { openSearch('labs'); });
    buildRail();
    wireLabs();
    buildPager();
    wireProgress();
    var main = d.querySelector('main') || d.body;
    activateXrefs(main);
    activateTerms(main);
    buildDeep();
    d.addEventListener('keydown', function (e) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); mask.classList.contains('open') ? closeSearch() : openSearch(); }
      else if (e.key === '/' && !/^(INPUT|TEXTAREA|SELECT)$/.test(d.activeElement.tagName)) { e.preventDefault(); openSearch(); }
    });
  }
  /* 各页自己的脚本也是 defer，会紧跟在本文件之后同步执行。
     所以这里不能立刻 init，否则拿不到页面脚本注入的内容。 */
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', init);
  else setTimeout(init, 0);
})(window, document);
