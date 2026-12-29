/* 首页：转账示意、课程路径与跨页进度 */
(function (w, d) {
  'use strict';
  var SITE = w.SITE || { units: [] };
  var A = w.AZLABS;

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }

  function journey() {
    var buttons = d.querySelectorAll('.stages button');
    var note = d.querySelector('.stage-note');
    var notes = [
      note.textContent,
      '出块者挑选待处理的交易，把这笔转账写进新区块。',
      '新区块被接受。后面的区块接上来，确认数随之增加。'
    ];
    var nodes = d.querySelectorAll('.ledger .node');
    function choose(i) {
      buttons.forEach(function (button, n) {
        button.setAttribute('aria-pressed', String(n === i));
        nodes[n].classList.toggle('active', n === i);
      });
      note.textContent = notes[i];
    }
    buttons.forEach(function (button, i) {
      button.addEventListener('click', function () { choose(i); });
      nodes[i].addEventListener('click', function () { choose(i); });
    });
    choose(0);
  }

  function cards() {
    var box = d.getElementById('pathCards');
    if (!box) return;
    var questions = {
      L1: '转账之后，怎样查到这笔记录？',
      L2: '一行合约代码是怎样执行的？',
      L3: '同一笔转账，能在链上留下哪些线索？',
      LAB: '换一段时间，图上的线为什么变了？'
    };
    box.innerHTML = SITE.units.map(function (u, i) {
      var done = A ? A.labsDone(u.code) : 0;
      var tot = u.labCount || 0;
      var details = [u.chapters.length + ' 章', tot ? tot + ' 个实验' : '教学数据', '约 ' + u.mins + ' 分钟'];
      return '<a class="pcard" href="' + u.path + '" style="--u:var(--u-' + u.code + ',var(--brand))">' +
        '<span class="pc-i">' + String(i + 1).padStart(2, '0') + '</span>' +
        '<div class="pc-name"><h3>' + esc(u.title) + '</h3>' +
        '<p>' + esc(questions[u.code] || u.desc) + '</p></div>' +
        '<div class="pc-meta"><span>' + details.join('</span><span>') + '</span>' +
        (done ? '<span class="pc-pct">已完成 ' + done + '/' + tot + '</span>' : '') + '</div>' +
        '<span class="pc-go" aria-hidden="true">↗</span></a>';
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
    journey();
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
