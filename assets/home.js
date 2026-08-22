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
        '<div class="pc-top"><span class="pc-i">' + esc(u.icon) + '</span>' +
        '<span class="pc-sub">' + esc(u.sub) + '</span>' +
        (tot ? '<span class="pc-pct' + (pctv === 100 ? ' full' : '') + '">' + (done ? done + '/' + tot : '') + '</span>' : '') +
        '</div>' +
        '<h3>' + esc(u.title) + '</h3>' +
        '<p>' + esc(u.desc) + '</p>' +
        '<div class="pc-meta"><span>' + chs + ' 章</span>' + (tot ? '<span>' + tot + ' 个实验</span>' : '') + '<span>约 ' + u.mins + ' 分钟</span></div>' +
        (tot ? '<div class="pc-bar"><i style="width:' + pctv + '%"></i></div>' : '') +
        '</a>';
    }).join('');
  }

  function progress() {
    if (!A) return;
    var done = A.totalDone(), tot = A.totalLabs();
    var box = d.getElementById('homeProg');
    if (!box || !tot) return;
    if (!done) { box.hidden = true; return; }
    box.hidden = false;
    d.getElementById('hpN').textContent = done + ' / ' + tot + ' 个实验（' + Math.round(done / tot * 100) + '%）';
    d.getElementById('hpBar').style.width = (done / tot * 100) + '%';
    var nxt = null;
    SITE.units.some(function (u) {
      if (!u.labCount) return false;
      if (A.labsDone(u.code) < u.labCount) { nxt = u; return true; }
      return false;
    });
    d.getElementById('hpNext').innerHTML = nxt
      ? '接着做：<a href="' + nxt.path + '">' + esc(nxt.title) + '</a>，还剩 ' + (nxt.labCount - A.labsDone(nxt.code)) + ' 个实验。'
      : '<b>全部做完了。</b>把参数再拨到极端值跑一遍，通常还能看出新东西。';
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

  function init() { cards(); progress(); wireReset(); }
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', init); else setTimeout(init, 0);
})(window, document);
