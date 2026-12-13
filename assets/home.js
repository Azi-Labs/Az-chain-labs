/* 首页：课程卡片 + 跨页总进度 */
(function (w, d) {
  'use strict';
  var SITE = w.SITE || { units: [] };
  var A = w.AZLABS;

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }

  function cards() {
    var box = d.getElementById('pathCards');
    if (!box) return;
    box.innerHTML = SITE.units.map(function (u, i) {
      var done = A ? A.labsDone(u.code) : 0;
      var tot = u.labCount || 0;
      var pctv = tot ? Math.round(done / tot * 100) : 0;
      var chs = (u.chapters || []).length;
      return '<a class="pcard" href="' + u.path + '" style="--u:var(--u-' + u.code + ',var(--brand))">' +
        '<div class="pc-top"><span class="pc-i">' + String(i + 1).padStart(2, '0') + '</span>' +
        '<span class="pc-sub">' + esc(u.sub) + '</span>' +
        (tot ? '<span class="pc-pct' + (pctv === 100 ? ' full' : '') + '">' + (done ? done + '/' + tot : '') + '</span>' : '') +
        '</div>' +
        '<h3>' + esc(u.title) + '</h3>' +
        '<p>' + esc(u.desc.replace(u.sub + '：', '')) + '</p>' +
        '<div class="pc-meta"><span>' + chs + ' 章</span>' + (tot ? '<span>' + tot + ' 个实验</span>' : '') + '<span>约 ' + u.mins + ' 分钟</span></div>' +
        (done ? '<div class="pc-bar"><i style="width:' + pctv + '%"></i></div>' : '') +
        '</a>';
    }).join('');
  }

  function resume() {
    var start = d.getElementById('startUnit'), last = A && A.prog.last;
    var unit = last && SITE.units.find(function (u) { return u.code === last.unit; });
    var chapter = unit && unit.chapters.find(function (c) { return c.id === last.chapter; });
    if (!chapter) return;
    start.href = unit.path + '#' + chapter.id;
    start.innerHTML = '继续阅读 <span aria-hidden="true">→</span>';
    start.title = unit.title + ' · ' + chapter.t;
    var info = d.querySelector('.lab-info');
    info.textContent = '上次读到　' + unit.title + ' · ' + chapter.t;
    info.classList.add('last-read');
  }

  // 实验序号在不同课程内从头计数，跳转和完成状态都带上课程代码。
  function unfinished() {
    for (var u of SITE.units) {
      var p = A.prog[u.code];
      for (var chapter of u.chapters) {
        for (var lab of chapter.labs || []) {
          if (!/^\d+$/.test(lab.n) || (p && p.labs && p.labs[lab.n])) continue;
          return { href: u.path + '#lab-' + lab.n, name: u.title + ' · ' + lab.t };
        }
      }
    }
  }

  function progress() {
    if (!A) return;
    var done = A.totalDone(), tot = A.totalLabs();
    var box = d.getElementById('homeProg');
    if (!box || !tot || (!done && !A.prog.last)) return;
    box.hidden = false;
    d.getElementById('hpN').textContent = done + ' / ' + tot + ' 个实验';
    d.getElementById('hpBar').style.width = (done / tot * 100) + '%';
    var nxt = unfinished();
    d.getElementById('hpNext').innerHTML = nxt
      ? '下一个实验　<a href="' + esc(nxt.href) + '">' + esc(nxt.name) + ' →</a>'
      : '<b>所有实验已完成。</b>';
  }

  function wireReset() {
    var b = d.getElementById('hpReset');
    if (!b) return;
    b.addEventListener('click', function () {
      if (!w.confirm('清除所有课程的实验完成记录和阅读进度？')) return;
      try { localStorage.removeItem('azlabs-progress'); } catch (e) { }
      w.location.reload();
    });
  }

  function init() {
    var initial = d.querySelector('.lab-info').cloneNode(true);
    cards(); resume(); progress(); wireReset();
    var model = d.querySelector('.block-model');
    if (model && !w.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      model.addEventListener('pointermove', function (e) {
        if (e.pointerType !== 'mouse') return;
        var rect = model.getBoundingClientRect();
        model.style.setProperty('--bearing', (-49 + 24 * (e.clientX - rect.left) / rect.width) + 'deg');
      });
      model.addEventListener('pointerleave', function () { model.style.removeProperty('--bearing'); });
    }
    // 后退命中浏览器的页面缓存时，更新离开首页后在课程里记下的进度。
    w.addEventListener('pageshow', function (e) {
      if (!e.persisted || !A) return;
      A.refreshHome();
      if (!A.prog.last) {
        d.querySelector('.lab-info').replaceWith(initial.cloneNode(true));
        var start = d.getElementById('startUnit');
        start.href = SITE.units[0].path;
        start.innerHTML = '开始第一课 <span aria-hidden="true">→</span>';
        start.removeAttribute('title');
      }
      d.getElementById('homeProg').hidden = true;
      cards(); resume(); progress();
    });
  }
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', init); else setTimeout(init, 0);
})(window, document);
