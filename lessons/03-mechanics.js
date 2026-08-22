(function(){
"use strict";
/* 公共函数来自 assets/labs.js —— 这里只是取个短名，保持下面的业务代码不动 */
var $ = LAB.$, fmt = LAB.fmt, pct = LAB.pct, cut = LAB.cut,
    sha256 = LAB.sha256, randHex = LAB.randHex, tok = LAB.tok,
    base = LAB.base, gridY = LAB.gridY, yLab = LAB.yLab, xLab = LAB.xLab,
    xhair = LAB.xhair, dot = LAB.dot, hookHover = LAB.hookHover,
    placeTip = LAB.placeTip, logLine = LAB.logLine,
    lcg = LAB.lcg, redrawAll = LAB.redrawAll,
    prep = LAB.prep, axes = LAB.axes, yLabels = LAB.yLabels, crosshair = LAB.crosshair;
/* 旧写法 charts.push(fn) 直接转成全局重绘登记 */
var charts = { push: function (f) { LAB.chart(f); } };
var $=function(i){return document.getElementById(i);};
var fmt=function(n,d){return (n==null||!isFinite(n))?"—":n.toLocaleString(undefined,{minimumFractionDigits:d||0,maximumFractionDigits:d||0});};
var pct=function(n,d){return (n==null||!isFinite(n))?"—":(n>=0?"+":"")+n.toFixed(d==null?2:d)+"%";};
var SC=["--s1","--s2","--s3","--s4","--accent"];

/* ================= 模拟 01：存储布局 ================= */
var DEFV=[{n:"feeBps",t:"uint128",b:16},{n:"totalSupply",t:"uint256",b:32},{n:"lastUpdate",t:"uint128",b:16},
          {n:"owner",t:"address",b:20},{n:"paused",t:"bool",b:1},{n:"decimals",t:"uint8",b:1}];
var VARS=DEFV.slice();
function bestOrder(vs){
  var big=vs.filter(function(v){return v.b>=32;});
  var small=vs.filter(function(v){return v.b<32;}).slice().sort(function(a,b){return b.b-a.b;});
  var bins=[];
  small.forEach(function(v){
    var placed=false;
    for(var i=0;i<bins.length;i++){
      var used=bins[i].reduce(function(a,x){return a+x.b;},0);
      if(used+v.b<=32){bins[i].push(v);placed=true;break;}
    }
    if(!placed) bins.push([v]);
  });
  var out=big.slice();
  bins.forEach(function(bn){ bn.forEach(function(v){out.push(v);}); });
  return out;
}
function layout(vs){
  var slots=[],cur=[],used=0;
  vs.forEach(function(v,i){
    if(v.b===32){ if(cur.length){slots.push({items:cur,used:used});cur=[];used=0;} slots.push({items:[{v:v,i:i}],used:32}); return; }
    if(used+v.b>32){ slots.push({items:cur,used:used}); cur=[]; used=0; }
    cur.push({v:v,i:i}); used+=v.b;
  });
  if(cur.length) slots.push({items:cur,used:used});
  return slots;
}
function slRender(){
  var box=$("slVars"); if(!box) return;
  box.innerHTML="";
  VARS.forEach(function(v,i){
    var d=document.createElement("div"); d.className="varrow";
    d.innerHTML='<span class="sw" style="background:var('+SC[i%SC.length]+')"></span>'+
      '<span class="nm">'+v.t+' '+v.n+'<span style="color:var(--text-3)"> · '+v.b+'B</span></span>'+
      '<button class="ghost" data-mv="'+i+'" data-dir="-1"'+(i===0?" disabled":"")+'>↑</button>'+
      '<button class="ghost" data-mv="'+i+'" data-dir="1"'+(i===VARS.length-1?" disabled":"")+'>↓</button>';
    box.appendChild(d);
  });
  Array.prototype.forEach.call(box.querySelectorAll("[data-mv]"),function(b){
    b.addEventListener("click",function(){
      var i=+b.getAttribute("data-mv"),d=+b.getAttribute("data-dir"),j=i+d;
      if(j<0||j>=VARS.length)return;
      var t=VARS[i];VARS[i]=VARS[j];VARS[j]=t; slRender();
    });
  });
  var slots=layout(VARS), sb=$("slSlots"); sb.innerHTML="";
  slots.forEach(function(sl,si){
    var row=document.createElement("div"); row.className="slot";
    var segs=sl.items.map(function(it){
      return '<div class="slot-seg" style="flex:'+it.v.b+';background:var('+SC[it.i%SC.length]+')" title="'+it.v.n+'">'+
        (it.v.b>=8?it.v.n:"")+'</div>';
    }).join("");
    var free=32-sl.used;
    if(free>0) segs+='<div class="slot-seg empty" style="flex:'+free+'">空 '+free+'B</div>';
    row.innerHTML='<div class="slot-n">slot '+si+'</div><div class="slot-bar">'+segs+'</div>';
    sb.appendChild(row);
  });
  $("slCount").textContent=slots.length+" 槽";
  var g=slots.length*22100;
  $("slGas").innerHTML=fmt(g)+" gas<br><small>按冷写零值槽 22,100/槽 计</small>";
  var best=layout(bestOrder(DEFV)).length;
  var wasted=slots.length-best;
  $("slMsg").innerHTML= wasted>0
    ? "<b>还能再省 "+wasted+" 个槽</b>（约 "+fmt(wasted*22100)+" gas）。规律：把 32 字节的大变量单独放，把小变量凑到一起——但注意，<b>顺序只影响相邻元素能否合槽，编译器不会替你重排</b>。"
    : "<b style='color:var(--ok)'>已经是最优布局。</b>比默认顺序省了 "+fmt((layout(DEFV).length-slots.length)*22100)+" gas —— 只是换了几行代码的顺序。";
}
if($("slVars")){
  slRender();
  $("slReset").addEventListener("click",function(){VARS=DEFV.slice();slRender();});
  $("slBest").addEventListener("click",function(){VARS=bestOrder(VARS);slRender();});
}

/* ================= 模拟 02：BEP-20 状态机 ================= */
var TK,TKA;
function tkInit(){
  TK={Alice:1000,Bob:0,Carol:0,Dave:0}; TKA={};
  $("tkLog").innerHTML=""; logLine($("tkLog"),"d","// 初始状态：Alice 持有 1000，allowances 表为空");
  tkRender();
}
function tkRender(){
  $("tkBal").innerHTML=Object.keys(TK).map(function(k){
    return "<tr><td>"+k+"</td><td class='m'>"+fmt(TK[k])+"</td></tr>";}).join("");
  var ks=Object.keys(TKA);
  $("tkAllow").innerHTML= ks.length? ks.map(function(k){
    return "<tr><td class='m'>"+k+"</td><td class='m'>"+fmt(TKA[k])+"</td></tr>";}).join("")
    : "<tr><td colspan='2' style='color:var(--text-3)'>（空）</td></tr>";
}
if($("tkGo")){
  tkInit();
  $("tkReset").addEventListener("click",tkInit);
  $("tkGo").addEventListener("click",function(){
    var op=$("tkOp").value, who=$("tkWho").value, amt=+$("tkAmt").value, L=$("tkLog");
    if(!(amt>0)){logLine(L,"a","× 数量必须大于 0");return;}
    if(op==="transfer"){
      if(TK.Alice<amt){logLine(L,"a","× revert: ERC20: transfer amount exceeds balance（Alice 只有 "+fmt(TK.Alice)+"）");return;}
      TK.Alice-=amt; TK[who]+=amt;
      logLine(L,"i","→ Alice 调用 transfer("+who+", "+fmt(amt)+")　selector 0xa9059cbb");
      logLine(L,"","　 balances[Alice] -= "+fmt(amt)+"；balances["+who+"] += "+fmt(amt));
      logLine(L,"o","　 emit Transfer(Alice, "+who+", "+fmt(amt)+")");
    } else if(op==="approve"){
      var k="Alice → "+who; TKA[k]=amt;
      logLine(L,"i","→ Alice 调用 approve("+who+", "+fmt(amt)+")　selector 0x095ea7b3");
      logLine(L,"","　 allowances[Alice]["+who+"] = "+fmt(amt)+"　<b>注意：这一步不动任何余额</b>");
      logLine(L,"o","　 emit Approval(Alice, "+who+", "+fmt(amt)+")");
    } else {
      var key="Alice → Carol", al=TKA[key]||0;
      logLine(L,"i","→ Carol 调用 transferFrom(Alice, "+who+", "+fmt(amt)+")　selector 0x23b872dd");
      if(al<amt){logLine(L,"a","× revert: ERC20: insufficient allowance（当前额度 "+fmt(al)+"）——<b>没有先 approve 就转不走</b>");return;}
      if(TK.Alice<amt){logLine(L,"a","× revert: transfer amount exceeds balance");return;}
      TKA[key]=al-amt; if(TKA[key]===0) delete TKA[key];
      TK.Alice-=amt; TK[who]+=amt;
      logLine(L,"","　 allowances[Alice][Carol] -= "+fmt(amt)+"　<b>额度同时被扣</b>");
      logLine(L,"","　 balances[Alice] -= "+fmt(amt)+"；balances["+who+"] += "+fmt(amt));
      logLine(L,"o","　 emit Transfer(Alice, "+who+", "+fmt(amt)+")");
    }
    tkRender();
  });
}

/* ================= 模拟 03：事件解码 ================= */
var TOPIC0="0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";
var AMOUNT=1500000000;
var EVROWS=[
 ["address","0x55d398326f99059fF775485246999027B3197955",
  "发出这条日志的合约地址。<b>先看它是不是你以为的那个代币合约</b>——任何人都能部署一个 symbol 相同的合约，发出一模一样格式的日志。"],
 ["topics[0]",TOPIC0,
  "事件签名的 keccak256 哈希，即 <code>keccak256(\"Transfer(address,address,uint256)\")</code>。注意签名里用的是<b>规范类型名、没有变量名、没有空格</b>——写成 <code>uint</code> 或者带上参数名，算出来就是另一个值。所有 ERC-20/BEP-20 的 Transfer 事件，这一行永远相同。"],
 ["topics[1]","0x0000000000000000000000007c2f...91ad",
  "第一个 indexed 参数：<b>from</b>。地址只有 20 字节，被<b>左侧补零</b>到 32 字节。这就是为什么日志里的地址前面有一长串 0。"],
 ["topics[2]","0x0000000000000000000000003fc9...1f2b",
  "第二个 indexed 参数：<b>to</b>。indexed 的意义是可以被节点按 topic 过滤检索（有布隆索引加速），代价是每个 topic 要额外花 375 gas。"],
 ["data","0x0000000000000000000000000000000000000000000000000000000059682f00",
  "所有<b>非 indexed</b> 参数按 ABI 编码拼在这里。这条日志只有一个：转账金额。把它按十六进制解出来就是下面那个整数。<br><b>关键：金额没有被 indexed</b>，所以你不能用「金额等于 X」去过滤日志——这是 ERC-20 标准定死的。"]
];
(function(){
  var box=$("evBox"); if(!box) return;
  box.innerHTML='<div class="sig" id="evRows"></div>';
  var rows=$("evRows");
  rows.className=""; rows.style.cssText="border:1px solid var(--border);border-radius:3px;background:var(--bg);overflow:hidden";
  EVROWS.forEach(function(r){
    var d=document.createElement("div");
    d.style.cssText="display:grid;grid-template-columns:6rem 1fr;gap:.5rem;padding:.45rem .7rem;border-bottom:1px solid var(--border-light);cursor:pointer;align-items:baseline";
    d.tabIndex=0; d.setAttribute("role","button");
    var v=r[1].length>46?r[1].slice(0,46)+"…":r[1];
    d.innerHTML='<span style="font-family:\'IBM Plex Mono\',monospace;font-size:.64rem;letter-spacing:.08em;color:var(--text-3)">'+r[0]+'</span>'+
      '<span style="font-family:\'IBM Plex Mono\',monospace;font-size:.75rem;word-break:break-all;line-height:1.6">'+v+'</span>';
    function sel(){
      Array.prototype.forEach.call(rows.children,function(c){c.style.background="";});
      d.style.background="var(--brand-light)";
      $("evWhy").innerHTML="<b>"+r[0]+"</b> — "+r[2];
    }
    d.addEventListener("click",sel);
    d.addEventListener("keydown",function(e){if(e.key==="Enter"||e.key===" "){e.preventDefault();sel();}});
    rows.appendChild(d);
  });
  $("evRaw").textContent=AMOUNT.toString()+"  （0x"+AMOUNT.toString(16)+"）";
  $("evHuman").innerHTML=fmt(AMOUNT/1e6,2)+"<br><small>1,500 USDT · decimals 是合约自己声明的，可以撒谎</small>";
})();

/* ================= 模拟 04：重入 ================= */
var VAULT="bad", vTotal, vRecord, vGot;
var VCODE={
 bad:{t:"有漏洞的版本（Interactions 在 Effects 之前）",c:
"function withdraw() external {\n    uint256 amt = balances[msg.sender];\n    require(amt > 0);\n\n    // ← 先把钱打出去，控制权交给对方\n    (bool ok, ) = msg.sender.call{value: amt}(\"\");\n    require(ok);\n\n    balances[msg.sender] = 0;   // ← 才清零，太晚了\n}"},
 cei:{t:"CEI 修复版（先改账，再转钱）",c:
"function withdraw() external {\n    uint256 amt = balances[msg.sender];\n    require(amt > 0);\n\n    balances[msg.sender] = 0;   // ← Effects 先落盘\n\n    // ← 再把控制权交出去，此时账已经是 0\n    (bool ok, ) = msg.sender.call{value: amt}(\"\");\n    require(ok);\n}"},
 guard:{t:"加了重入锁（仍是坏顺序，但被锁住）",c:
"function withdraw() external nonReentrant {\n    uint256 amt = balances[msg.sender];\n    require(amt > 0);\n\n    (bool ok, ) = msg.sender.call{value: amt}(\"\");\n    require(ok);\n\n    balances[msg.sender] = 0;\n}\n// nonReentrant 用 EIP-1153 瞬态存储，约 100 gas"}
};
function vInit(){
  vTotal=100; vRecord=10; vGot=0;
  $("vLog").innerHTML=""; logLine($("vLog"),"d","// 金库里共有 100 BNB，攻击者存了 10 BNB");
  vRender();
}
function vRender(){
  $("vaultTitle").textContent=VCODE[VAULT].t;
  $("vaultCode").textContent=VCODE[VAULT].c;
  $("vTotal").textContent=vTotal.toFixed(0)+" BNB";
  $("vRecord").textContent=vRecord.toFixed(0)+" BNB";
  $("vGot").textContent=vGot.toFixed(0)+" BNB";
  $("vGot").className="readout"+(vGot>10?" bad":(vGot>0?" good":""));
}
if($("vAttack")){
  vInit();
  Array.prototype.forEach.call(document.querySelectorAll("[data-vault]"),function(b){
    b.addEventListener("click",function(){
      VAULT=b.getAttribute("data-vault");
      Array.prototype.forEach.call(document.querySelectorAll("[data-vault]"),function(x){x.classList.toggle("on",x===b);});
      vInit();
    });
  });
  $("vReset").addEventListener("click",vInit);
  $("vAttack").addEventListener("click",function(){
    var L=$("vLog"); L.innerHTML="";
    vTotal=100; vRecord=10; vGot=0;
    logLine(L,"i","→ 攻击者调用 withdraw()");
    if(VAULT==="guard"){
      logLine(L,"","　 nonReentrant 上锁");
      logLine(L,"","　 读到 balances[攻击者] = 10，转出 10 BNB");
      vTotal-=10; vGot+=10;
      logLine(L,"a","　 ↳ fallback 触发，再次调用 withdraw()");
      logLine(L,"a","　 × revert: ReentrancyGuard: reentrant call");
      logLine(L,"","　 外层继续执行：balances[攻击者] = 0");
      vRecord=0;
      logLine(L,"o","✓ 攻击失败。攻击者只拿回了自己存的 10 BNB");
    } else if(VAULT==="cei"){
      logLine(L,"","　 读到 balances[攻击者] = 10");
      logLine(L,"o","　 <b>balances[攻击者] = 0（先落盘）</b>");
      logLine(L,"","　 转出 10 BNB");
      vTotal-=10; vGot+=10; vRecord=0;
      logLine(L,"a","　 ↳ fallback 触发，再次调用 withdraw()");
      logLine(L,"","　 读到 balances[攻击者] = <b>0</b>");
      logLine(L,"a","　 × revert: require(amt > 0) 失败");
      logLine(L,"o","✓ 攻击失败。攻击者只拿回了自己存的 10 BNB");
    } else {
      var depth=0;
      while(vTotal>=10 && depth<12){
        depth++;
        logLine(L,"","　 第 "+depth+" 层：读到 balances[攻击者] = <b>"+vRecord+"</b>（还没清零！）");
        vTotal-=10; vGot+=10;
        logLine(L,"a","　 转出 10 BNB → 金库剩 "+vTotal+"，攻击者已拿 "+vGot);
        if(vTotal>=10) logLine(L,"a","　 ↳ fallback 触发，<b>重新进入 withdraw()</b>");
      }
      logLine(L,"","　 递归到底，逐层返回，最后才执行 balances[攻击者] = 0");
      vRecord=0;
      logLine(L,"a","✗ 金库被掏空：攻击者存了 10，拿走了 <b>"+vGot+" BNB</b>");
    }
    vRender();
  });
}

/* ================= 模拟 05：预言机操纵 ================= */
function omDraw(loan,curPrice){
  var cv=$("omCanvas"); if(!cv) return;
  var x=+$("omX").value,y=+$("omY").value,k=x*y;
  var g=base(cv,{l:48,r:12,t:12,b:26});
  var maxL=200000;
  function P(L){var out=x-k/(y+L);return (y+L)/(x-out);}
  var pmax=P(maxL)*1.05, pmin=0;
  function X(L){return g.pad.l+L/maxL*g.iw;}
  function Y(p){return g.pad.t+g.ih-(p-pmin)/(pmax-pmin)*g.ih;}
  gridY(g,4);
  var yl=[];for(var i=0;i<=4;i++){var vv=pmax-(pmax-pmin)*i/4;yl.push({v:vv,y:g.pad.t+g.ih*i/4});}
  yLab(g,yl,function(v){return v.toFixed(v<10?2:0);});
  var xl=[];for(i=0;i<=4;i++){var L=maxL*i/4;xl.push({v:L,x:X(L)});}
  xLab(g,xl,function(v){return (v/1000)+"k";});
  g.c.strokeStyle=tok("--s2");g.c.lineWidth=2;g.c.beginPath();
  for(i=0;i<=200;i++){var L=maxL*i/200;if(i===0)g.c.moveTo(X(L),Y(P(L)));else g.c.lineTo(X(L),Y(P(L)));}
  g.c.stroke();
  g.c.strokeStyle=tok("--text-3");g.c.globalAlpha=.6;g.c.setLineDash([4,3]);g.c.lineWidth=1;
  g.c.beginPath();g.c.moveTo(g.pad.l,Y(y/x));g.c.lineTo(g.pad.l+g.iw,Y(y/x));g.c.stroke();
  g.c.setLineDash([]);g.c.globalAlpha=1;
  g.c.fillStyle=tok("--text-3");g.c.font='600 9px "IBM Plex Mono",monospace';g.c.textAlign="left";
  g.c.fillText("真实价 "+(y/x).toFixed(2),g.pad.l+4,Y(y/x)-5);
  if(loan>0) dot(g,X(loan),Y(curPrice),"--accent");
  omGeo={l:g.pad.l,iw:g.iw,maxL:maxL,P:P,X:X,Y:Y,g:g};
  if(omHov!=null){
    var L2=Math.max(0,Math.min(maxL,omHov));
    xhair(g,X(L2)); dot(g,X(L2),Y(P(L2)),"--text-3");
    placeTip($("tip_omCanvas"),cv,X(L2),"闪电贷 <b>"+fmt(L2)+"</b> USDC<br>报价被推到 <b>"+P(L2).toFixed(2)+"</b><br>是真实价的 <b>"+(P(L2)/(y/x)).toFixed(1)+"×</b>");
  }
}
var omGeo=null, omHov=null;
function omCalc(){
  var x=+$("omX").value,y=+$("omY").value,ltv=+$("omLtv").value/100,L=+$("omLoan").value;
  $("omLoanV").textContent=fmt(L)+" USDC";
  if(!(x>0&&y>0)){return;}
  var k=x*y, out=L>0?(x-k/(y+L)):0;
  var price=(y+L)/(x-out);
  var real=y/x;
  var coll=1000*price, borrow=coll*ltv;
  $("omPrice").innerHTML=price.toFixed(2)+"<br><small>真实价 "+real.toFixed(2)+" · 被推高 "+(price/real).toFixed(1)+" 倍</small>";
  $("omColl").innerHTML="$"+fmt(coll);
  $("omBorrow").innerHTML="$"+fmt(borrow);
  $("omBorrow").className="readout"+(price/real>1.5?" bad":"");
  var honest=1000*real*ltv;
  $("omMsg").innerHTML= L>0
    ? "同样 1000 枚 TOKEN，按真实价只能借出 <b>$"+fmt(honest)+"</b>，现在能借 <b>$"+fmt(borrow)+"</b>——<b>凭空多出 $"+fmt(borrow-honest)+"</b>。这笔差额就是攻击者的利润，而闪电贷在同一笔交易里就还掉了，他的本金投入是 <b>0</b>。"
    : "把闪电贷滑杆往右拉。注意池子越浅（把「池中 TOKEN」改小试试），同样的钱能把价格推得越离谱。";
  omDraw(L,price);
}
if($("omLoan")){
  ["omX","omY","omLtv","omLoan"].forEach(function(id){$(id).addEventListener("input",omCalc);});
  charts.push(omCalc); omCalc();
  hookHover($("omCanvas"),$("tip_omCanvas"),function(px){
    if(!omGeo)return;
    if(px==null){if(omHov!=null){omHov=null;omCalc();}return;}
    var v=Math.round((px-omGeo.l)/omGeo.iw*omGeo.maxL/1000)*1000;
    if(v!==omHov){omHov=v;omCalc();}
  });
}

/* ================= 模拟 06：存储冲突 ================= */
var UPMODE="append";
var V1=[{n:"owner",t:"address",v:"0x7c2f…91ad"},{n:"totalSupply",t:"uint256",v:"1,000,000"},{n:"paused",t:"bool",v:"false"}];
function upRender(){
  $("upV1").innerHTML=V1.map(function(v,i){
    return "<tr><td class='m'>"+i+"</td><td class='m'>"+v.t+" "+v.n+"</td><td class='m'>"+v.v+"</td></tr>";}).join("");
  var v2,msg;
  if(UPMODE==="append"){
    v2=[{n:"owner",t:"address",r:V1[0].v,ok:1},{n:"totalSupply",t:"uint256",r:V1[1].v,ok:1},
        {n:"paused",t:"bool",r:V1[2].v,ok:1},{n:"newFee",t:"uint256",r:"0",ok:1}];
    msg="<b style='color:var(--ok)'>全部正确。</b>新变量落在槽 3，那里本来就是空的，读出来是 0。<b>这是唯一安全的升级方式。</b>";
  } else if(UPMODE==="insert"){
    v2=[{n:"owner",t:"address",r:V1[0].v,ok:1},{n:"newFee",t:"uint256",r:V1[1].v.replace(/,/g,"")+" ← 这其实是 totalSupply",ok:0},
        {n:"totalSupply",t:"uint256",r:"0（读到的是 paused 的 false）",ok:0},{n:"paused",t:"bool",r:"false（槽 3 是空的）",ok:0}];
    msg="<b style='color:var(--danger)'>灾难。</b>在中间插了一个变量，从它往后<b>全部错位一格</b>：新的手续费字段读到了总供应量（一百万），总供应量读到了 <code>paused</code> 的 false（也就是 0）——<b>协议以为自己没有代币了</b>。存储一个字节都没变，只是解释方式变了。";
  } else {
    v2=[{n:"totalSupply",t:"uint256",r:"0x7c2f…91ad 当成数字 ← 是 owner 的地址",ok:0},
        {n:"owner",t:"address",r:"0x…00f4240 ← 是 1000000 当成地址",ok:0},
        {n:"paused",t:"bool",r:V1[2].v,ok:1}];
    msg="<b style='color:var(--danger)'>灾难。</b>只是调换了两个变量的声明顺序，<b>owner 就变成了一个由数字 1000000 拼出来的地址</b>——那个地址没有对应的私钥，谁也控制不了它。协议的管理权当场蒸发。";
  }
  $("upV2").innerHTML=v2.map(function(v,i){
    return "<tr><td class='m'>"+i+"</td><td class='m'>"+v.t+" "+v.n+"</td><td class='m'"+(v.ok?"":" style='color:var(--danger)'")+">"+v.r+"</td></tr>";}).join("");
  $("upMsg").innerHTML=msg;
}
if($("upV1")){
  upRender();
  Array.prototype.forEach.call(document.querySelectorAll("[data-up]"),function(b){
    b.addEventListener("click",function(){
      UPMODE=b.getAttribute("data-up");
      Array.prototype.forEach.call(document.querySelectorAll("[data-up]"),function(x){x.classList.toggle("on",x===b);});
      upRender();
    });
  });
}

/* ================= 模拟 07：蜜罐 ================= */
var HP="normal", hpBnb, hpShown, hpReal;
var HPCODE={
 normal:{c:"function _transfer(address from, address to, uint256 amt) internal {\n    balances[from] -= amt;\n    balances[to]   += amt;\n    emit Transfer(from, to, amt);\n}"},
 blacklist:{c:"mapping(address => bool) private _isBlacklisted;\n\nfunction _transfer(address from, address to, uint256 amt) internal {\n    require(!_isBlacklisted[from], \"blacklisted\");   // ← 卖出时挡住你\n    balances[from] -= amt;\n    balances[to]   += amt;\n    emit Transfer(from, to, amt);\n}\n\n// 买入后 owner 悄悄把你加进黑名单"},
 fee:{c:"function _transfer(address from, address to, uint256 amt) internal {\n    uint256 fee = 2;                 // 买入 2%\n    if (to == pair) { fee = 99; }    // ← 卖给交易对时收 99%\n    uint256 net = amt * (100 - fee) / 100;\n    balances[from] -= amt;\n    balances[to]   += net;\n    emit Transfer(from, to, net);\n}"},
 balance:{c:"function reset(address[] calldata who) external onlyOwner {\n    for (uint i = 0; i < who.length; i++) {\n        balances[who[i]] = 1;    // ← 直接改掉余额\n        // 注意：这里没有 emit Transfer\n        // → 浏览器上你的余额看起来一点没变\n    }\n}"}
};
function hpInit(){
  hpBnb=10; hpShown=0; hpReal=0;
  $("hpLog").innerHTML=""; logLine($("hpLog"),"d","// 你有 10 BNB。这个代币的池子看起来很正常");
  hpRender();
}
function hpRender(){
  $("hpCode").textContent=HPCODE[HP].c;
  $("hpBnb").textContent=hpBnb.toFixed(3)+" BNB";
  $("hpShown").textContent=fmt(hpShown);
  $("hpReal").textContent=fmt(hpReal);
  $("hpReal").className="readout"+(hpReal<hpShown?" bad":"");
  $("hpShown").className="readout";
}
if($("hpBuy")){
  hpInit();
  Array.prototype.forEach.call(document.querySelectorAll("[data-hp]"),function(b){
    b.addEventListener("click",function(){
      HP=b.getAttribute("data-hp");
      Array.prototype.forEach.call(document.querySelectorAll("[data-hp]"),function(x){x.classList.toggle("on",x===b);});
      hpInit();
    });
  });
  $("hpReset").addEventListener("click",hpInit);
  $("hpBuy").addEventListener("click",function(){
    var L=$("hpLog");
    if(hpBnb<1){logLine(L,"a","× BNB 不够了");return;}
    hpBnb-=1;
    var got=HP==="fee"?980:1000;
    hpShown+=got; hpReal+=got;
    logLine(L,"i","→ 在 PancakeSwap 用 1 BNB 买入");
    logLine(L,"o","　 到账 "+fmt(got)+" 枚"+(HP==="fee"?"（买入扣了 2% 手续费，看起来很正常）":""));
    if(HP==="blacklist"){ logLine(L,"a","　 ⚠ 与此同时，owner 把你的地址加进了黑名单（链上有这笔交易，但没人会去看）"); }
    if(HP==="balance"){ hpReal=1; logLine(L,"a","　 ⚠ owner 调用 reset() 把你的真实余额改成了 1，<b>且没有 emit 任何事件</b>"); }
    hpRender();
  });
  $("hpSell").addEventListener("click",function(){
    var L=$("hpLog");
    if(hpShown<=0){logLine(L,"a","× 你还没有代币");return;}
    logLine(L,"i","→ 在 PancakeSwap 全部卖出 "+fmt(hpShown)+" 枚");
    if(HP==="normal"){
      var back=hpShown/1000*0.98; hpBnb+=back; hpShown=0; hpReal=0;
      logLine(L,"o","✓ 成功，收到 "+back.toFixed(3)+" BNB");
    } else if(HP==="blacklist"){
      logLine(L,"a","× revert: blacklisted");
      logLine(L,"a","✗ <b>卖不掉。</b>你的代币还在，价格还在涨，就是变不成钱。");
    } else if(HP==="fee"){
      var b2=hpShown/1000*0.98*0.01; hpBnb+=b2; hpShown=0; hpReal=0;
      logLine(L,"a","　 检测到 to == pair，费率 99%");
      logLine(L,"a","✗ 只收到 <b>"+b2.toFixed(4)+" BNB</b>——技术上「卖成功了」，实际血本无归。");
    } else {
      var b3=hpReal/1000*0.98; hpBnb+=b3;
      logLine(L,"a","　 合约读取真实余额：<b>"+hpReal+"</b>（不是浏览器显示的 "+fmt(hpShown)+"）");
      hpShown=0; hpReal=0;
      logLine(L,"a","✗ 只收到 <b>"+b3.toFixed(6)+" BNB</b>。<b>你一直看着的那个余额是假的。</b>");
    }
    hpRender();
  });
}

/* ================= 模拟 08：订单簿 ================= */
function obCalc(){
  var size=+$("obSize").value, mult=+$("obDepth").value;
  $("obSizeV").textContent=size+" BTC";
  var best=70000, levels=[];
  for(var i=0;i<14;i++){
    levels.push({p:best*(1+0.0006*i+0.00025*i*i), q:(0.8+i*0.55)*mult});
  }
  var need=size, cost=0, eaten=[];
  for(i=0;i<levels.length;i++){
    var take=Math.min(need,levels[i].q);
    if(take>0){cost+=take*levels[i].p; need-=take; eaten.push({i:i,take:take,full:take>=levels[i].q-1e-9});}
    if(need<=1e-9) break;
  }
  var filled=size-Math.max(0,need);
  var avg=filled>0?cost/filled:0;
  var slip=avg>0?(avg/best-1)*100:0;
  var maxQ=levels[levels.length-1].q;
  $("obBook").innerHTML=levels.map(function(l,i){
    var e=eaten.find(function(x){return x.i===i;});
    var w=Math.min(100,l.q/maxQ*100);
    return '<div class="dl'+(e?' eaten':'')+'"><span>'+l.p.toFixed(0)+'</span>'+
      '<span class="b"><i style="width:'+w+'%;background:var('+(e?'--s2':'--border')+')"></i><em>'+l.q.toFixed(2)+'</em></span>'+
      '<span>'+(e?(e.full?'全吃':'吃 '+e.take.toFixed(2)):'')+'</span></div>';
  }).join("");
  $("obBest").textContent=fmt(best);
  $("obAvg").innerHTML=fmt(avg,0)+(filled<size?'<br><small style="color:var(--danger)">只成交了 '+filled.toFixed(2)+' / '+size+'</small>':'');
  $("obSlip").innerHTML=pct(slip);
  $("obSlip").className="readout"+(slip>1?" bad":"");
  $("obMsg").innerHTML= filled<size
    ? "<b style='color:var(--danger)'>整个可见盘口都吃完了还不够。</b>剩下的 "+(size-filled).toFixed(2)+" BTC 无处成交——这就是「流动性枯竭」的字面意思。"
    : "吃穿了 <b>"+eaten.length+" 档</b>，成交均价比盘口差 <b>"+slip.toFixed(2)+"%</b>。这部分差价不是手续费，没人收走它，它是<b>你自己把价格推上去的结果</b>。";
}
if($("obSize")){ ["obSize","obDepth"].forEach(function(id){$(id).addEventListener("input",obCalc);});
  $("obDepth").addEventListener("change",obCalc); obCalc(); }

/* ================= 模拟 09：资金费率 ================= */
function frCalc(){
  var P=+$("frP").value/1000, N=+$("frN").value, pos=+$("frPos").value;
  $("frPV").textContent=(P>=0?"+":"")+P.toFixed(3)+"%";
  var I=0.01;
  var inner=Math.max(-0.05,Math.min(0.05,I-P));
  var F=(P+inner)/(8/N);
  F=Math.max(-2,Math.min(2,F));
  var pay=pos*F/100;
  var perYear=F*(24/N)*365;
  $("frOut").innerHTML=F.toFixed(4)+"%";
  $("frOut").className="readout"+(Math.abs(F-0.01)<1e-9?"":" bad");
  $("frPay").innerHTML=(F>=0?"多头付 ":"空头付 ")+"$"+Math.abs(pay).toFixed(2)+"<br><small>每 "+N+" 小时一次</small>";
  $("frAnn").innerHTML=perYear.toFixed(1)+"%";
  $("frAnn").className="readout"+(Math.abs(perYear)>30?" bad":"");
  var inFlat=(I-P)>=-0.05&&(I-P)<=0.05;
  $("frMsg").innerHTML= inFlat
    ? "<b>此刻你正站在 clamp 的平台区里</b>：溢价 "+P.toFixed(3)+"% 落在 [−0.04%, +0.06%] 内，<code>I − P</code> 没被截断，两项相加恒等于 0.01%。<b>这个数字什么信息都没提供。</b>"
    : "溢价已经大到把 clamp 顶穿了，费率开始真实反映多空失衡。此时 <b>"+(F>0?"多头":"空头")+"每 "+N+" 小时要付出 "+Math.abs(F).toFixed(4)+"%</b>，年化 "+Math.abs(perYear).toFixed(0)+"% —— 方向做对也未必划算。";
}
if($("frP")){ ["frP","frN","frPos"].forEach(function(id){$(id).addEventListener("input",frCalc);});
  $("frN").addEventListener("change",frCalc); frCalc(); }

/* ================= 模拟 10：清算价 ================= */
function lqCalc(){
  var EP=+$("lqEP").value, L=+$("lqL").value, M=+$("lqMMR").value/100;
  $("lqLV").textContent=L+"×";
  if(!(EP>0&&L>=1)){return;}
  var lp=EP*(1-1/L)/(1-M);
  var room=(1-lp/EP)*100;
  $("lqLong").innerHTML="$"+fmt(lp,0);
  $("lqRoom").innerHTML="−"+room.toFixed(2)+"%";
  $("lqRoom").className="readout"+(room<5?" bad":(room<15?"":" good"));
  var cmp = room<1?"BTC 一小时内的普通波动":room<3?"BTC 一天内的普通波动":room<10?"BTC 一周内的常见波动":room<30?"一轮回调":"一轮熊市";
  $("lqCmp").innerHTML='<span style="font-size:.9rem">'+cmp+'</span>';
  var rows=[2,5,10,20,50,100,125].map(function(l){
    var p=EP*(1-1/l)/(1-M), r=(1-p/EP)*100;
    var c=r<1?"BTC 一小时内的普通波动":r<3?"BTC 一天内的普通波动":r<10?"BTC 一周内的常见波动":r<30?"一轮回调":"一轮熊市";
    return "<tr><td class='m'"+(l===L?" style='color:var(--accent);font-weight:600'":"")+">"+l+"×</td><td class='m'"+(r<5?" style='color:var(--danger)'":"")+">−"+r.toFixed(2)+"%</td><td>"+c+"</td></tr>";
  }).join("");
  $("lqTable").innerHTML=rows;
}
if($("lqEP")){ ["lqEP","lqL","lqMMR"].forEach(function(id){$(id).addEventListener("input",lqCalc);}); lqCalc(); }

/* ================= 模拟 11：清算级联 ================= */
var csPath=null, csHov=null;
function csRun(){
  var shock=+$("csShock").value, lev=+$("csLev").value, depth=+$("csDepth").value/100;
  $("csShockV").textContent="−"+shock.toFixed(1)+"%";
  $("csLevV").textContent=lev+"×";
  $("csDepthV").textContent=(depth*100).toFixed(0)+"%"+(depth<0.5?"（薄）":depth>1.2?"（厚）":"（正常）");
  var oi=1000;
  // 按杠杆档位铺开：L 倍杠杆约在下跌 1/L 处被清算
  var LEVS=[125,100,75,50,40,30,25,20,15,12,10,8,6,5,4,3,2];
  var tiers=[], wsum=0;
  LEVS.forEach(function(L){
    var w=Math.exp(-Math.pow(Math.log(L)-Math.log(lev),2)/(2*0.62*0.62));
    wsum+=w;
    tiers.push({trig:100*(1-1/L), w:w, done:false});
  });
  tiers.forEach(function(t){ t.notional=oi*0.5*t.w/wsum; });
  var price=100*(1-shock/100), path=[100,price], liq=[0,0], total=0, rounds=0;
  for(var r=0;r<24;r++){
    var wave=0;
    tiers.forEach(function(t){ if(!t.done && price<=t.trig){ t.done=true; wave+=t.notional; } });
    if(wave<=0.3) break;
    rounds++; total+=wave;
    var impact=wave/(oi*depth*2.2)*100;
    price=price*(1-Math.min(impact,18)/100);
    path.push(price); liq.push(wave);
  }
  csPath={path:path,liq:liq};
  var drop=(1-price/100)*100;
  $("csDrop").innerHTML="−"+drop.toFixed(1)+"%";
  $("csTotal").innerHTML=fmt(total,0)+"<br><small>相对名义未平仓量的单位</small>";
  $("csRounds").innerHTML=rounds+" 轮";
  $("csMsg").innerHTML= rounds>=3
    ? "初始冲击只有 <b>"+shock.toFixed(1)+"%</b>，级联走完变成 <b>"+drop.toFixed(1)+"%</b> —— <b>放大了 "+(drop/shock).toFixed(1)+" 倍</b>。多出来的那部分不是「市场看空」，是强平单自己砸出来的。"
    : "这次没烧起来：要么杠杆不够高、要么盘口够厚，第一批强平被深度吃掉了，没能推到下一档清算线。";
  csDraw();
}
function csDraw(){
  var cv=$("csCanvas"); if(!cv||!csPath) return;
  var g=base(cv,{l:42,r:12,t:12,b:26});
  var path=csPath.path, liq=csPath.liq, n=path.length;
  var lo=Math.min.apply(null,path)*0.98, hi=101;
  var lmax=Math.max.apply(null,liq)||1;
  function X(i){return g.pad.l+(n>1?i/(n-1):0)*g.iw;}
  function Y(v){return g.pad.t+g.ih-(v-lo)/(hi-lo)*g.ih;}
  gridY(g,4);
  var yl=[];for(var i=0;i<=4;i++){var vv=hi-(hi-lo)*i/4;yl.push({v:vv,y:g.pad.t+g.ih*i/4});}
  yLab(g,yl,function(v){return v.toFixed(0);});
  var bw=Math.max(2,g.iw/n*0.45);
  for(i=0;i<n;i++){ if(liq[i]<=0)continue;
    var hgt=liq[i]/lmax*g.ih*0.42;
    g.c.fillStyle=tok("--s2");g.c.globalAlpha=.5;
    g.c.fillRect(X(i)-bw/2,g.pad.t+g.ih-hgt,bw,hgt);g.c.globalAlpha=1;}
  g.c.strokeStyle=tok("--s1");g.c.lineWidth=2;g.c.beginPath();
  for(i=0;i<n;i++){if(i===0)g.c.moveTo(X(i),Y(path[i]));else g.c.lineTo(X(i),Y(path[i]));}
  g.c.stroke();
  var xl=[];for(i=0;i<Math.min(n,6);i++){var k=Math.round((n-1)*i/Math.min(n-1,5));xl.push({v:k,x:X(k)});}
  xLab(g,xl,function(v){return v===0?"起点":"第"+v+"轮";});
  if(csHov!=null&&csHov>=0&&csHov<n){
    xhair(g,X(csHov)); dot(g,X(csHov),Y(path[csHov]),"--s1");
    placeTip($("tip_csCanvas"),cv,X(csHov),(csHov===0?"<b>起点</b>":"<b>第 "+csHov+" 轮</b>")+
      "<br>价格 <b>"+path[csHov].toFixed(1)+"</b>（"+pct((path[csHov]/100-1)*100,1)+"）<br>本轮清算 "+fmt(liq[csHov],0));
  }
}
if($("csShock")){
  ["csShock","csLev","csDepth"].forEach(function(id){$(id).addEventListener("input",csRun);});
  charts.push(csDraw); csRun();
  hookHover($("csCanvas"),$("tip_csCanvas"),function(px){
    if(!csPath)return;
    if(px==null){if(csHov!=null){csHov=null;csDraw();}return;}
    var cv=$("csCanvas"),n=csPath.path.length,iw=cv.clientWidth-42-12;
    var i=Math.max(0,Math.min(n-1,Math.round((px-42)/iw*(n-1))));
    if(i!==csHov){csHov=i;csDraw();}
  });
}

/* ================= 模拟 12：杠杆衰减 ================= */
function decay(b,sig,t){return Math.exp(-(b*b-b)*sig*sig*t/2);}
var dcHov=null;
function dcDraw(){
  var cv=$("dcCanvas"); if(!cv) return;
  var sig=+$("dcSig").value/100, t=+$("dcT").value, B=+$("dcB").value;
  var g=base(cv,{l:44,r:12,t:12,b:26});
  var bmin=-5,bmax=10;
  function X(b){return g.pad.l+(b-bmin)/(bmax-bmin)*g.iw;}
  function Y(v){return g.pad.t+g.ih-Math.max(0,Math.min(1,v))*g.ih;}
  gridY(g,4);
  yLab(g,[{v:1,y:Y(1)},{v:.75,y:Y(.75)},{v:.5,y:Y(.5)},{v:.25,y:Y(.25)},{v:0,y:Y(0)}],function(v){return (v*100).toFixed(0)+"%";});
  var xl=[];[-5,-2,1,4,7,10].forEach(function(b){xl.push({v:b,x:X(b)});});
  xLab(g,xl,function(v){return v+"×";});
  g.c.strokeStyle=tok("--s2");g.c.lineWidth=2;g.c.beginPath();
  for(var i=0;i<=180;i++){var b=bmin+(bmax-bmin)*i/180;var v=decay(b,sig,t);
    if(i===0)g.c.moveTo(X(b),Y(v));else g.c.lineTo(X(b),Y(v));}
  g.c.stroke();
  dot(g,X(B),Y(decay(B,sig,t)),"--accent");
  if(dcHov!=null){
    var hb=Math.max(bmin,Math.min(bmax,dcHov));
    xhair(g,X(hb)); dot(g,X(hb),Y(decay(hb,sig,t)),"--text-3");
    placeTip($("tip_dcCanvas"),cv,X(hb),"杠杆 <b>"+hb.toFixed(1)+"×</b><br>剩余 <b>"+(decay(hb,sig,t)*100).toFixed(1)+"%</b>");
  }
}
function dcCalc(){
  var sig=+$("dcSig").value/100, t=+$("dcT").value, B=+$("dcB").value;
  $("dcSigV").textContent=(sig*100).toFixed(0)+"%";
  $("dcTV").textContent=t.toFixed(1)+" 年";
  $("dcBV").textContent=B+"×"+(B<0?"（反向）":"");
  var d=decay(B,sig,t);
  $("dcOut").innerHTML=(d*100).toFixed(1)+"%";
  $("dcOut").className="readout"+(d<0.9?" bad":" good");
  $("dcWhy").innerHTML= B===1||B===0
    ? "β = "+B+" 时 (β²−β)/2 = "+((B*B-B)/2).toFixed(1)+"，<b>没有衰减</b>。持有现货不会因为波动而凭空损耗。"
    : "(β²−β)/2 = <b>"+((B*B-B)/2).toFixed(1)+"</b>，乘以 σ²t = "+(sig*sig*t).toFixed(3)+"，得到指数 −"+((B*B-B)*sig*sig*t/2).toFixed(3)+"。<b>注意 β 是平方进去的</b>——杠杆翻倍，衰减指数变成四倍。"+(B<0?"<br>反向杠杆同样有衰减，这就是为什么做空杠杆产品长期拿也会磨损。":"");
  dcDraw();
}
if($("dcSig")){
  ["dcSig","dcT","dcB"].forEach(function(id){$(id).addEventListener("input",dcCalc);});
  charts.push(dcDraw); dcCalc();
  hookHover($("dcCanvas"),$("tip_dcCanvas"),function(px){
    if(px==null){if(dcHov!=null){dcHov=null;dcDraw();}return;}
    var cv=$("dcCanvas"),iw=cv.clientWidth-44-12;
    var b=Math.round((-5+(px-44)/iw*15)*10)/10;
    if(b!==dcHov){dcHov=b;dcDraw();}
  });
}

/* ================= 模拟 13：凯利 ================= */
function ndf(x){ /* 标准正态 CDF，Abramowitz-Stegun */
  var t=1/(1+0.2316419*Math.abs(x));
  var d=0.3989423*Math.exp(-x*x/2);
  var p=d*t*(0.3193815+t*(-0.3565638+t*(1.781478+t*(-1.821256+t*1.330274))));
  return x>0?1-p:p;
}
function ruinProb(mu,sig,f,frac,T){
  var m=f*mu-0.5*f*f*sig*sig;
  var s=f*sig;
  if(s<=0) return m<0?1:0;
  var a=Math.log(1/frac);
  if(a<=0) return 1;
  var z1=(-a-m*T)/(s*Math.sqrt(T));
  var z2=(-a+m*T)/(s*Math.sqrt(T));
  var p=ndf(z1)+Math.exp(-2*m*a/(s*s))*ndf(z2);
  return Math.max(0,Math.min(1,p));
}
var kHov=null;
function kDraw(){
  var cv=$("kCanvas"); if(!cv) return;
  var mu=+$("kMu").value/100, sig=+$("kSig").value/100, f=+$("kF").value/100;
  var fstar=sig>0?mu/(sig*sig):0;
  var g=base(cv,{l:48,r:12,t:12,b:26});
  var fmax=Math.max(3,fstar*3.2);
  function G(x){return x*mu-x*x*sig*sig/2;}
  var gmax=G(fstar)*1.25||0.1, gmin=Math.min(G(fmax),-gmax*0.6);
  function X(x){return g.pad.l+x/fmax*g.iw;}
  function Y(v){return g.pad.t+g.ih-(v-gmin)/(gmax-gmin)*g.ih;}
  gridY(g,4);
  var yl=[];for(var i=0;i<=4;i++){var vv=gmax-(gmax-gmin)*i/4;yl.push({v:vv,y:g.pad.t+g.ih*i/4});}
  yLab(g,yl,function(v){return (v*100).toFixed(0)+"%";});
  var xl=[];for(i=0;i<=4;i++){var xx=fmax*i/4;xl.push({v:xx,x:X(xx)});}
  xLab(g,xl,function(v){return v.toFixed(1)+"×";});
  g.c.strokeStyle=tok("--border");g.c.lineWidth=1.5;
  g.c.beginPath();g.c.moveTo(g.pad.l,Y(0));g.c.lineTo(g.pad.l+g.iw,Y(0));g.c.stroke();
  g.c.strokeStyle=tok("--s1");g.c.lineWidth=2;g.c.beginPath();
  for(i=0;i<=200;i++){var x=fmax*i/200;if(i===0)g.c.moveTo(X(x),Y(G(x)));else g.c.lineTo(X(x),Y(G(x)));}
  g.c.stroke();
  [[fstar,"--s4","f*"],[2*fstar,"--danger","2f*"]].forEach(function(p){
    if(p[0]>fmax)return;
    g.c.strokeStyle=tok(p[1]);g.c.lineWidth=1.5;g.c.globalAlpha=.75;g.c.setLineDash([4,3]);
    g.c.beginPath();g.c.moveTo(X(p[0]),g.pad.t);g.c.lineTo(X(p[0]),g.pad.t+g.ih);g.c.stroke();
    g.c.setLineDash([]);g.c.globalAlpha=1;
    g.c.fillStyle=tok(p[1]);g.c.font='600 9px "IBM Plex Mono",monospace';g.c.textAlign="center";
    g.c.fillText(p[2],X(p[0]),g.pad.t+9);
  });
  if(f<=fmax) dot(g,X(f),Y(G(f)),"--s2");
  if(kHov!=null){
    var hf=Math.max(0,Math.min(fmax,kHov));
    xhair(g,X(hf)); dot(g,X(hf),Y(G(hf)),"--text-3");
    placeTip($("tip_kCanvas"),cv,X(hf),"仓位 <b>"+hf.toFixed(2)+"×</b><br>长期增长率 <b>"+(G(hf)*100).toFixed(1)+"%</b>/年");
  }
}
function kCalc(){
  var mu=+$("kMu").value/100, sig=+$("kSig").value/100, f=+$("kF").value/100;
  $("kMuV").textContent=(mu*100).toFixed(0)+"%";
  $("kSigV").textContent=(sig*100).toFixed(0)+"%";
  $("kFV").textContent=f.toFixed(2)+"×";
  var fstar=sig>0?mu/(sig*sig):0;
  var G=f*mu-f*f*sig*sig/2;
  $("kStar").innerHTML=fstar.toFixed(2)+"×<br><small>2f* = "+(2*fstar).toFixed(2)+"×</small>";
  $("kG").innerHTML=(G*100).toFixed(1)+"%<br><small>每年，对数增长</small>";
  $("kG").className="readout"+(G<0?" bad":(G>0?" good":""));
  var rp=ruinProb(mu,sig,f,0.2,3);
  $("kRuin").innerHTML=(rp*100).toFixed(1)+"%<br><small>三年内</small>";
  $("kRuin").className="readout"+(rp>0.3?" bad":"");
  var ratio=fstar>0?f/fstar:0;
  $("kMsg").innerHTML= f<=1e-9 ? "仓位为 0，增长率为 0。这也是一个选择。"
    : ratio<=0.55 ? "你在 <b>"+ratio.toFixed(2)+" 倍凯利</b>——偏保守。半凯利只损失约 25% 的增长率，却把波动砍掉一半，这是实务上普遍采用分数凯利的数学理由。"
    : ratio<=1.1 ? "你在 <b>"+ratio.toFixed(2)+" 倍凯利</b>附近，增长率接近理论最大值。<b>但注意全凯利的波动极大</b>，中途回撤 50% 以上是常态。"
    : ratio<2 ? "你已经超过凯利最优点。<b>再加仓不会让你赚更多，只会让波动更大</b>——曲线右半边是往下走的。"
    : "<b style='color:var(--danger)'>你在 "+ratio.toFixed(2)+" 倍凯利。</b>在 2f* 这一点上长期增长率恰好归零：你承担了全部波动，却什么都没多赚。再往右，增长率为负，<b>时间越长越接近必然破产</b>。";
  kDraw();
}
if($("kMu")){
  ["kMu","kSig","kF"].forEach(function(id){$(id).addEventListener("input",kCalc);});
  charts.push(kDraw); kCalc();
  hookHover($("kCanvas"),$("tip_kCanvas"),function(px){
    if(px==null){if(kHov!=null){kHov=null;kDraw();}return;}
    var cv=$("kCanvas"),iw=cv.clientWidth-48-12;
    var mu=+$("kMu").value/100,sig=+$("kSig").value/100;
    var fstar=sig>0?mu/(sig*sig):0, fmax=Math.max(3,fstar*3.2);
    var v=Math.round((px-48)/iw*fmax*100)/100;
    if(v!==kHov){kHov=v;kDraw();}
  });
}

/* ================= 模拟 14：蒙特卡洛 ================= */
var mcSeed=12345;
function rnd(){mcSeed=(mcSeed*1664525+1013904223)>>>0;return mcSeed/4294967296;}
function gauss(){var u=Math.max(rnd(),1e-12),v=rnd();return Math.sqrt(-2*Math.log(u))*Math.cos(2*Math.PI*v);}
var mcData=null;
function mcRun(){
  var mu=+$("kMu").value/100, sig=+$("kSig").value/100;
  var B=+$("mcB").value, T=+$("mcT").value, frac=+$("mcRuin").value/100;
  $("mcBV").textContent=B+"×"; $("mcTV").textContent=T.toFixed(1)+" 年"; $("mcRuinV").textContent=(frac*100).toFixed(0)+"%";
  var N=2000, steps=120, dt=T/steps;
  var m=B*mu-0.5*B*B*sig*sig, s=B*sig;
  var ruined=0, finals=[], keep=[];
  for(var p=0;p<N;p++){
    var lx=0, minx=0, path=(p<120)?[1]:null;
    for(var i=0;i<steps;i++){
      lx+=m*dt+s*Math.sqrt(dt)*gauss();
      if(lx<minx)minx=lx;
      if(path)path.push(Math.exp(lx));
    }
    if(Math.exp(minx)<=frac) ruined++;
    finals.push(Math.exp(lx));
    if(path)keep.push({p:path,r:Math.exp(minx)<=frac});
  }
  finals.sort(function(a,b){return a-b;});
  mcData={keep:keep,frac:frac};
  var th=ruinProb(mu,sig,B,frac,T);
  $("mcOut").innerHTML=(ruined/N*100).toFixed(1)+"%";
  $("mcTheory").innerHTML=(th*100).toFixed(1)+"%<br><small>反射原理闭式解</small>";
  var med=finals[Math.floor(N/2)], mean=finals.reduce(function(a,b){return a+b;},0)/N;
  $("mcMed").innerHTML=med.toFixed(2)+"×<br><small>平均值 "+mean.toFixed(2)+"×</small>";
  $("mcMed").className="readout"+(med<1?" bad":" good");
  $("mcMsg").innerHTML="模拟 2000 条，画出其中 120 条。"+
    (mean>med*1.3?" <b>注意平均值（"+mean.toFixed(2)+"×）远高于中位数（"+med.toFixed(2)+"×）</b>——少数暴涨路径把均值拉了上去，而你大概率经历的是中位数。":"");
  mcDraw();
}
function mcDraw(){
  var cv=$("mcCanvas"); if(!cv||!mcData) return;
  var g=base(cv,{l:44,r:12,t:12,b:22});
  var lo=Math.log(0.02), hi=Math.log(12);
  function Y(v){return g.pad.t+g.ih-(Math.log(Math.max(v,0.02))-lo)/(hi-lo)*g.ih;}
  function X(i,n){return g.pad.l+i/(n-1)*g.iw;}
  gridY(g,4);
  yLab(g,[{v:12,y:Y(12)},{v:3,y:Y(3)},{v:1,y:Y(1)},{v:0.3,y:Y(0.3)},{v:0.05,y:Y(0.05)}],function(v){return v>=1?v+"×":v.toFixed(2)+"×";});
  g.c.strokeStyle=tok("--danger");g.c.lineWidth=1.5;g.c.setLineDash([5,4]);
  g.c.beginPath();g.c.moveTo(g.pad.l,Y(mcData.frac));g.c.lineTo(g.pad.l+g.iw,Y(mcData.frac));g.c.stroke();
  g.c.setLineDash([]);
  g.c.fillStyle=tok("--danger");g.c.font='600 9px "IBM Plex Mono",monospace';g.c.textAlign="left";
  g.c.fillText("爆仓线",g.pad.l+4,Y(mcData.frac)-4);
  mcData.keep.forEach(function(o){
    g.c.strokeStyle=tok(o.r?"--danger":"--s1");
    g.c.globalAlpha=o.r?.30:.20;g.c.lineWidth=1;g.c.beginPath();
    o.p.forEach(function(v,i){var x=X(i,o.p.length);if(i===0)g.c.moveTo(x,Y(v));else g.c.lineTo(x,Y(v));});
    g.c.stroke();
  });
  g.c.globalAlpha=1;
}
if($("mcB")){
  ["mcB","mcT","mcRuin"].forEach(function(id){$(id).addEventListener("input",function(){mcSeed=12345;mcRun();});});
  ["kMu","kSig"].forEach(function(id){if($(id))$(id).addEventListener("input",function(){mcSeed=12345;mcRun();});});
  $("mcRun").addEventListener("click",function(){mcSeed=(mcSeed*7919+13)>>>0;mcRun();});
  charts.push(mcDraw); mcRun();
}

/* ================= 模拟 15：TVL 循环 ================= */
var tvHov=null, tvSeries=null;
function tvCalc(){
  var ltv=+$("tvLtv").value/100, R=+$("tvRounds").value;
  $("tvLtvV").textContent=(ltv*100).toFixed(0)+"%";
  $("tvRoundsV").textContent=R+" 轮";
  var dep=[], cum=0, cur=1;
  for(var i=0;i<R;i++){ cum+=cur; dep.push(cum); cur*=ltv; }
  tvSeries=dep;
  var total=cum, maxT=1/(1-ltv);
  $("tvTotal").innerHTML=total.toFixed(2)+" BNB";
  $("tvNet").innerHTML="1.00 BNB";
  $("tvMax").innerHTML=maxT.toFixed(2)+"×";
  $("tvMsg").innerHTML="本金始终只有 <b>1 BNB</b>，但协议的「总存款」显示 <b>"+total.toFixed(2)+" BNB</b>——虚增了 "+((total-1)*100).toFixed(0)+"%。轮数再多也逼近上限 <b>1/(1−LTV) = "+maxT.toFixed(2)+"</b>。<b>该看的是净 TVL = 总存款 − 总借款 = 1 BNB。</b>";
  tvDraw();
}
function tvDraw(){
  var cv=$("tvCanvas"); if(!cv||!tvSeries) return;
  var g=base(cv,{l:38,r:12,t:12,b:24});
  var n=tvSeries.length, hi=Math.max(tvSeries[n-1]*1.1,1.5);
  function X(i){return g.pad.l+(i+0.5)/n*g.iw;}
  function Y(v){return g.pad.t+g.ih-v/hi*g.ih;}
  gridY(g,4);
  var yl=[];for(var i=0;i<=4;i++){var vv=hi-hi*i/4;yl.push({v:vv,y:g.pad.t+g.ih*i/4});}
  yLab(g,yl,function(v){return v.toFixed(1);});
  var bw=Math.max(3,g.iw/n*0.6);
  for(i=0;i<n;i++){
    var y0=Y(0),y1=Y(tvSeries[i]),yb=Y(1);
    g.c.fillStyle=tok("--s2");g.c.globalAlpha=.75;
    g.c.fillRect(X(i)-bw/2,y1,bw,yb-y1);
    g.c.fillStyle=tok("--text-3");g.c.globalAlpha=.45;
    g.c.fillRect(X(i)-bw/2,yb,bw,y0-yb);
    g.c.globalAlpha=1;
  }
  var xl=[];for(i=0;i<n;i+=Math.max(1,Math.ceil(n/6))){xl.push({v:i+1,x:X(i)});}
  xLab(g,xl,function(v){return "第"+v+"轮";});
  if(tvHov!=null&&tvHov>=0&&tvHov<n){
    xhair(g,X(tvHov));
    placeTip($("tip_tvCanvas"),cv,X(tvHov),"<b>第 "+(tvHov+1)+" 轮</b><br>账面总存款 <b>"+tvSeries[tvHov].toFixed(3)+"</b><br>真实本金 1.000");
  }
}
if($("tvLtv")){
  ["tvLtv","tvRounds"].forEach(function(id){$(id).addEventListener("input",tvCalc);});
  charts.push(tvDraw); tvCalc();
  hookHover($("tvCanvas"),$("tip_tvCanvas"),function(px){
    if(!tvSeries)return;
    if(px==null){if(tvHov!=null){tvHov=null;tvDraw();}return;}
    var cv=$("tvCanvas"),n=tvSeries.length,iw=cv.clientWidth-38-12;
    var i=Math.max(0,Math.min(n-1,Math.floor((px-38)/iw*n)));
    if(i!==tvHov){tvHov=i;tvDraw();}
  });
}

/* ================= 模拟 16：刷量识别 ================= */
var wtNodes=[], wtEdges=[], wtSel={}, wtRing=[], wtDone=false;
function wtGen(){
  var N=9, cx=0, R=1;
  wtNodes=[]; wtEdges=[]; wtSel={}; wtDone=false;
  for(var i=0;i<N;i++) wtNodes.push({id:i,label:String.fromCharCode(65+i)});
  var ringLen=3+Math.floor(rnd()*2);
  var pool=[]; for(i=0;i<N;i++)pool.push(i);
  for(i=pool.length-1;i>0;i--){var j=Math.floor(rnd()*(i+1));var t=pool[i];pool[i]=pool[j];pool[j]=t;}
  wtRing=pool.slice(0,ringLen);
  for(i=0;i<ringLen;i++) wtEdges.push({a:wtRing[i],b:wtRing[(i+1)%ringLen],ring:true});
  var rest=pool.slice(ringLen);
  for(i=0;i<rest.length;i++){
    var from=rest[i], to=rest[(i+1)%rest.length];
    if(from!==to) wtEdges.push({a:from,b:to,ring:false});
  }
  for(i=0;i<4;i++){
    var a=pool[Math.floor(rnd()*N)], b=pool[Math.floor(rnd()*N)];
    if(a!==b && !wtEdges.some(function(e){return e.a===a&&e.b===b;})) wtEdges.push({a:a,b:b,ring:false});
  }
  $("wtMsg").textContent="点画布上的节点来选中或取消。";
  $("wtScore").textContent="已选 0 个";
  wtDraw();
}
function wtPos(cv){
  var w=cv.clientWidth, h=cv.__h||270;
  var cx=w/2, cy=h/2, R=Math.min(w,h)*0.36;
  return wtNodes.map(function(n,i){
    var a=-Math.PI/2+i/wtNodes.length*Math.PI*2;
    return {x:cx+Math.cos(a)*R,y:cy+Math.sin(a)*R};
  });
}
function wtDraw(){
  var cv=$("wtCanvas"); if(!cv) return;
  var g=base(cv,{l:0,r:0,t:0,b:0}), c=g.c;
  var pos=wtPos(cv);
  wtEdges.forEach(function(e){
    var p=pos[e.a],q=pos[e.b];
    var show=wtDone&&e.ring;
    c.strokeStyle=tok(show?"--danger":"--border");
    c.lineWidth=show?2:1.2; c.globalAlpha=show?.9:.7;
    var dx=q.x-p.x, dy=q.y-p.y, L=Math.hypot(dx,dy)||1;
    var ux=dx/L, uy=dy/L, r=17;
    var x1=p.x+ux*r, y1=p.y+uy*r, x2=q.x-ux*r, y2=q.y-uy*r;
    c.beginPath();c.moveTo(x1,y1);c.lineTo(x2,y2);c.stroke();
    var ax=Math.atan2(dy,dx);
    c.beginPath();c.moveTo(x2,y2);
    c.lineTo(x2-8*Math.cos(ax-0.4),y2-8*Math.sin(ax-0.4));
    c.lineTo(x2-8*Math.cos(ax+0.4),y2-8*Math.sin(ax+0.4));
    c.closePath();c.fillStyle=tok(show?"--danger":"--text-3");c.fill();
    c.globalAlpha=1;
  });
  wtNodes.forEach(function(n,i){
    var p=pos[i], sel=!!wtSel[i], isRing=wtRing.indexOf(i)>=0;
    c.beginPath();c.arc(p.x,p.y,17,0,7);
    c.fillStyle= wtDone ? tok(isRing?"--danger-soft":"--bg-soft") : (sel?tok("--brand-light"):tok("--bg"));
    c.fill();
    c.lineWidth=2;
    c.strokeStyle= wtDone ? tok(isRing?"--danger":"--border") : (sel?tok("--accent"):tok("--border"));
    c.stroke();
    c.fillStyle= wtDone&&isRing ? tok("--danger") : (sel?tok("--accent"):tok("--text-2"));
    c.font='600 13px "IBM Plex Mono",monospace';c.textAlign="center";c.textBaseline="middle";
    c.fillText(n.label,p.x,p.y);
  });
  c.textBaseline="alphabetic";
}
if($("wtCanvas")){
  wtGen();
  charts.push(wtDraw);
  $("wtCanvas").addEventListener("click",function(ev){
    if(wtDone)return;
    var cv=$("wtCanvas"), r=cv.getBoundingClientRect();
    var x=ev.clientX-r.left, y=ev.clientY-r.top;
    var pos=wtPos(cv);
    for(var i=0;i<pos.length;i++){
      if(Math.hypot(pos[i].x-x,pos[i].y-y)<=19){ wtSel[i]=!wtSel[i]; break; }
    }
    var n=0; for(var k in wtSel){if(wtSel[k])n++;}
    $("wtScore").textContent="已选 "+n+" 个";
    wtDraw();
  });
  $("wtNew").addEventListener("click",function(){mcSeed=(mcSeed*7919+13)>>>0;wtGen();});
  $("wtCheck").addEventListener("click",function(){
    wtDone=true;
    var hit=0, miss=0, wrong=0;
    wtRing.forEach(function(i){ if(wtSel[i])hit++; else miss++; });
    for(var k in wtSel){ if(wtSel[k] && wtRing.indexOf(+k)<0) wrong++; }
    var names=wtRing.map(function(i){return wtNodes[i].label;}).join(" → ")+" → "+wtNodes[wtRing[0]].label;
    $("wtMsg").innerHTML="闭环是 <b>"+names+"</b>（红色）。你找对 "+hit+" 个、漏掉 "+miss+" 个、误判 "+wrong+" 个。<br>"+
      (hit===wtRing.length&&wrong===0
        ? "<b style='color:var(--ok)'>全对。</b>真实场景里节点是几千个、边是几十万条，靠肉眼看不出来——所以要用强连通分量算法自动找。"
        : "闭环的特征是<b>资产绕一圈回到起点</b>：正常交易里没有理由这么做。真实分析里用强连通分量算法自动找，人眼只用来复核。");
    wtDraw();
  });
}

/* ================= 模拟 17：解锁曲线 ================= */
var ukHov=null, ukSeries=null;
function ukCalc(){
  var f0=+$("ukFloat").value/100, cliff=+$("ukCliff").value, vest=+$("ukVest").value;
  $("ukFloatV").textContent=(f0*100).toFixed(0)+"%";
  $("ukCliffV").textContent=cliff+" 个月";
  $("ukVestV").textContent=vest+" 个月";
  var months=Math.max(cliff+vest+6,36), locked=1-f0;
  var cliffPart=locked*0.35, linPart=locked-cliffPart;
  var circ=[], add=[];
  for(var m=0;m<=months;m++){
    var c=f0;
    if(m>=cliff) c+=cliffPart;
    if(m>cliff) c+=linPart*Math.min(1,(m-cliff)/vest);
    circ.push(Math.min(1,c));
    add.push(m===0?0:circ[m]-circ[m-1]);
  }
  ukSeries={circ:circ,add:add,cliff:cliff};
  var beforeCliff=cliff>0?circ[cliff-1]:f0;
  var shock=circ[cliff]-beforeCliff;
  $("ukShock").innerHTML=(shock*100).toFixed(1)+"%<br><small>占总量</small>";
  $("ukRatio").innerHTML=(shock/beforeCliff*100).toFixed(0)+"%";
  $("ukAbsorb").innerHTML=(1/f0).toFixed(1)+"×<br><small>当前流通盘</small>";
  $("ukMsg").innerHTML="初始只有 <b>"+(f0*100).toFixed(0)+"%</b> 在流通，意味着价格是由这么薄的一层盘子决定的，而 FDV 是拿这个价格乘以全部供应量。"+
    (cliff>0?"悬崖到期那一天，流通量一次性增加 <b>"+(shock/beforeCliff*100).toFixed(0)+"%</b>。":"")+
    "等全部解锁完成，要维持同样的 FDV，市场需要吸收 <b>"+(1/f0).toFixed(1)+" 倍</b>于当前流通盘的卖压。<b>这是个算术问题，不是信心问题。</b>";
  ukDraw();
}
function ukDraw(){
  var cv=$("ukCanvas"); if(!cv||!ukSeries) return;
  var g=base(cv,{l:42,r:12,t:12,b:24});
  var circ=ukSeries.circ, add=ukSeries.add, n=circ.length;
  var amax=Math.max.apply(null,add)||0.01;
  function X(i){return g.pad.l+i/(n-1)*g.iw;}
  function Y(v){return g.pad.t+g.ih-v*g.ih;}
  gridY(g,4);
  yLab(g,[{v:1,y:Y(1)},{v:.75,y:Y(.75)},{v:.5,y:Y(.5)},{v:.25,y:Y(.25)},{v:0,y:Y(0)}],function(v){return (v*100).toFixed(0)+"%";});
  var bw=Math.max(1.5,g.iw/n*0.5);
  for(var i=0;i<n;i++){ if(add[i]<=0)continue;
    var hgt=add[i]/amax*g.ih*0.4;
    g.c.fillStyle=tok("--s1");g.c.globalAlpha=.5;
    g.c.fillRect(X(i)-bw/2,g.pad.t+g.ih-hgt,bw,hgt);g.c.globalAlpha=1;}
  g.c.strokeStyle=tok("--s2");g.c.lineWidth=2;g.c.beginPath();
  for(i=0;i<n;i++){if(i===0)g.c.moveTo(X(i),Y(circ[i]));else g.c.lineTo(X(i),Y(circ[i]));}
  g.c.stroke();
  var xl=[];for(i=0;i<n;i+=Math.max(1,Math.round(n/5))){xl.push({v:i,x:X(i)});}
  xLab(g,xl,function(v){return v+"月";});
  if(ukHov!=null&&ukHov>=0&&ukHov<n){
    xhair(g,X(ukHov)); dot(g,X(ukHov),Y(circ[ukHov]),"--s2");
    placeTip($("tip_ukCanvas"),cv,X(ukHov),"<b>第 "+ukHov+" 个月</b><br>流通 <b>"+(circ[ukHov]*100).toFixed(1)+"%</b><br>当月新解锁 "+(add[ukHov]*100).toFixed(2)+"%");
  }
}
if($("ukFloat")){
  ["ukFloat","ukCliff","ukVest"].forEach(function(id){$(id).addEventListener("input",ukCalc);});
  charts.push(ukDraw); ukCalc();
  hookHover($("ukCanvas"),$("tip_ukCanvas"),function(px){
    if(!ukSeries)return;
    if(px==null){if(ukHov!=null){ukHov=null;ukDraw();}return;}
    var cv=$("ukCanvas"),n=ukSeries.circ.length,iw=cv.clientWidth-42-12;
    var i=Math.max(0,Math.min(n-1,Math.round((px-42)/iw*(n-1))));
    if(i!==ukHov){ukHov=i;ukDraw();}
  });
}

/* ================= 模拟 18：空投获客成本 ================= */
function adCalc(){
  var total=+$("adTotal").value*10000, wallets=+$("adWallets").value*10000;
  var sybil=+$("adSybil").value/100, retain=+$("adRetain").value/100;
  $("adSybilV").textContent=(sybil*100).toFixed(0)+"%";
  $("adRetainV").textContent=(retain*100).toFixed(0)+"%";
  var real=wallets*(1-sybil)*retain;
  var cac=real>0?total/real:Infinity;
  $("adCac").innerHTML= real>0 ? "$"+fmt(cac,0)+"<br><small>每个真实留存用户</small>" : "—";
  $("adCac").className="readout"+(cac>500?" bad":"");
  var naive=wallets>0?total/wallets:0;
  $("adMsg").innerHTML="表面上看，"+fmt(total/1e4,0)+" 万美元发给 "+fmt(wallets/1e4,1)+" 万个钱包，平均每个 <b>$"+fmt(naive,0)+"</b>。"+
    "但扣掉 "+(sybil*100).toFixed(0)+"% 的女巫、再乘上 "+(retain*100).toFixed(0)+"% 的留存率，真正留下来的只有 <b>"+fmt(real,0)+" 人</b>——"+
    "实际获客成本是 <b>$"+fmt(cac,0)+"</b>，是表面数字的 <b>"+(cac/naive).toFixed(1)+" 倍</b>。<br>"+
    "<b>反过来对你的含义：</b>你在撸空投上花的时间和 gas，是在和几十万个专业女巫工作室抢同一个奖池。";
}
if($("adTotal")){ ["adTotal","adWallets","adSybil","adRetain"].forEach(function(id){$(id).addEventListener("input",adCalc);}); adCalc(); }

/* ================= 模拟 19：中本聪系数 ================= */
var gvHov=null, gvHold=null;
function gvCalc(){
  var alpha=+$("gvAlpha").value/100, thresh=+$("gvThresh").value/100, quorum=+$("gvQuorum").value/100;
  $("gvAlphaV").textContent=alpha<0.9?"极度集中":alpha<1.3?"较集中":alpha<1.8?"中等":"较分散";
  $("gvThreshV").textContent=(thresh*100).toFixed(0)+"%";
  $("gvQuorumV").textContent=(quorum*100).toFixed(0)+"%";
  var N=400, raw=[];
  for(var i=1;i<=N;i++) raw.push(Math.pow(i,-alpha));
  var sum=raw.reduce(function(a,b){return a+b;},0);
  var w=raw.map(function(x){return x/sum;});
  gvHold=w;
  var cum=0,nak=0;
  for(i=0;i<N;i++){cum+=w[i];nak=i+1;if(cum>=thresh)break;}
  var top10=w.slice(0,10).reduce(function(a,b){return a+b;},0);
  // 投票率：假设投票者按持币量从大到小参与
  var need=thresh*quorum, c2=0, nak2=0;
  for(i=0;i<N;i++){c2+=w[i];nak2=i+1;if(c2>=need)break;}
  $("gvNak").innerHTML=nak+"<br><small>个地址即可达到 "+(thresh*100).toFixed(0)+"%</small>";
  $("gvNak").className="readout"+(nak<=5?" bad":"");
  $("gvTop10").innerHTML=(top10*100).toFixed(1)+"%";
  $("gvReal").innerHTML=nak2+"<br><small>投票率 "+(quorum*100).toFixed(0)+"% 时</small>";
  $("gvReal").className="readout"+(nak2<=5?" bad":"");
  $("gvMsg").innerHTML="名义上有 "+N+" 个持有者，但只要最大的 <b>"+nak+"</b> 个地址联手，就能控制 "+(thresh*100).toFixed(0)+"% 的代币。"+
    "<b>考虑到实际只有 "+(quorum*100).toFixed(0)+"% 的代币会去投票，这个数字降到 "+nak2+"。</b>"+
    (nak2<=5?"<br><b style='color:var(--danger)'>在这个配置下，「去中心化治理」是一个和事实不符的描述。</b>":"");
  gvDraw();
}
function gvDraw(){
  var cv=$("gvCanvas"); if(!cv||!gvHold) return;
  var thresh=+$("gvThresh").value/100;
  var g=base(cv,{l:38,r:12,t:12,b:22});
  var K=40, w=gvHold.slice(0,K), hi=w[0]*1.12;
  var cum=0,nak=0;
  for(var i=0;i<gvHold.length;i++){cum+=gvHold[i];nak=i+1;if(cum>=thresh)break;}
  function X(i){return g.pad.l+(i+0.5)/K*g.iw;}
  function Y(v){return g.pad.t+g.ih-v/hi*g.ih;}
  gridY(g,4);
  var yl=[];for(i=0;i<=4;i++){var vv=hi-hi*i/4;yl.push({v:vv,y:g.pad.t+g.ih*i/4});}
  yLab(g,yl,function(v){return (v*100).toFixed(1)+"%";});
  var bw=Math.max(2,g.iw/K*0.66);
  for(i=0;i<K;i++){
    g.c.fillStyle=tok(i<nak?"--danger":"--s1");
    g.c.globalAlpha=i<nak?.9:.45;
    var y1=Y(w[i]);
    g.c.fillRect(X(i)-bw/2,y1,bw,g.pad.t+g.ih-y1);
    g.c.globalAlpha=1;
  }
  var xl=[{v:1,x:X(0)},{v:10,x:X(9)},{v:20,x:X(19)},{v:40,x:X(39)}];
  xLab(g,xl,function(v){return "#"+v;});
  if(gvHov!=null&&gvHov>=0&&gvHov<K){
    xhair(g,X(gvHov));
    var c3=0;for(i=0;i<=gvHov;i++)c3+=gvHold[i];
    placeTip($("tip_gvCanvas"),cv,X(gvHov),"<b>第 "+(gvHov+1)+" 大持有者</b><br>持有 <b>"+(w[gvHov]*100).toFixed(2)+"%</b><br>前 "+(gvHov+1)+" 名累计 <b>"+(c3*100).toFixed(1)+"%</b>");
  }
}
if($("gvAlpha")){
  ["gvAlpha","gvThresh","gvQuorum"].forEach(function(id){$(id).addEventListener("input",gvCalc);});
  charts.push(gvDraw); gvCalc();
  hookHover($("gvCanvas"),$("tip_gvCanvas"),function(px){
    if(!gvHold)return;
    if(px==null){if(gvHov!=null){gvHov=null;gvDraw();}return;}
    var cv=$("gvCanvas"),iw=cv.clientWidth-38-12;
    var i=Math.max(0,Math.min(39,Math.floor((px-38)/iw*40)));
    if(i!==gvHov){gvHov=i;gvDraw();}
  });
}


var GEO={}, HOV={};

/* ================= PART V · 排序与锚定 ================= */

/* ---------- 实验 20 三明治 ---------- */
var SW_FEE=0.0025, SW_PX=600;
function swOut(X,Y,dy){ /* 用 dy USDT 买 BNB，返回拿到的 BNB。X=BNB 储备，Y=USDT 储备 */
  var dyf=dy*(1-SW_FEE); return X-X*Y/(Y+dyf);
}
function swSell(X,Y,dx){ /* 卖 dx BNB，返回拿到的 USDT */
  var dxf=dx*(1-SW_FEE); return Y-X*Y/(X+dxf);
}
function swAttack(X,Y,U,tol){
  /* 攻击者抢跑 a USDT，使你的成交恰好贴到 minOut；二分求最大 a */
  var out0=swOut(X,Y,U), minOut=out0*(1-tol);
  var lo=0, hi=Y*2;
  for(var i=0;i<60;i++){
    var a=(lo+hi)/2, b=swOut(X,Y,a), X1=X-b, Y1=Y+a*(1-SW_FEE);
    if(swOut(X1,Y1,U)>=minOut) lo=a; else hi=a;
  }
  var a=lo, b=swOut(X,Y,a), X1=X-b, Y1=Y+a*(1-SW_FEE);
  var you=swOut(X1,Y1,U), X2=X1-you, Y2=Y1+U*(1-SW_FEE);
  var back=swSell(X2,Y2,b);
  return {a:a,b:b,you:you,out0:out0,back:back,profit:back-a,loss:out0-you};
}
function swDraw(X,Y,U,tol,priv){
  var cv=$("swCanvas"); if(!cv) return;
  var g=base(cv,{l:54,r:12,t:12,b:26}), c=g.c;
  var xs=[],ps=[],ls=[];
  for(var i=1;i<=50;i++){var t=i/10; var r=swAttack(X,Y,U,t/100); xs.push(t); ps.push(Math.max(0,r.profit)); ls.push(r.loss*SW_PX);}
  var ymax=Math.max(1,Math.max.apply(null,ls))*1.1;
  function XX(v){return g.pad.l+(v-0.1)/4.9*g.iw;}
  function YY(v){return g.pad.t+g.ih-Math.min(v,ymax)/ymax*g.ih;}
  gridY(g,4);
  yLab(g,[0,1,2,3,4].map(function(i){return {v:ymax*i/4,y:YY(ymax*i/4)};}),function(v){return "$"+fmt(v,0);});
  xLab(g,[0.1,1,2,3,4,5].map(function(v){return {v:v,x:XX(v)};}),function(v){return v+"%";});
  if(!priv){
    c.strokeStyle=tok("--s3");c.lineWidth=1.5;c.setLineDash([4,3]);c.beginPath();xs.forEach(function(x,i){ if(i===0)c.moveTo(XX(x),YY(ls[i])); else c.lineTo(XX(x),YY(ls[i])); });c.stroke();c.setLineDash([]);
    c.strokeStyle=tok("--s1");c.lineWidth=2;c.beginPath();xs.forEach(function(x,i){ if(i===0)c.moveTo(XX(x),YY(ps[i])); else c.lineTo(XX(x),YY(ps[i])); });c.stroke();
    var cur=swAttack(X,Y,U,tol/100);
    dot(g,XX(tol),YY(Math.max(0,cur.profit)),"--s2");
  } else {
    c.strokeStyle=tok("--s1");c.lineWidth=2;c.beginPath();c.moveTo(XX(0.1),YY(0));c.lineTo(XX(5),YY(0));c.stroke();
    c.fillStyle=tok("--text-3");c.font='500 10px '+tok("--font-mono");c.textAlign="center";c.fillText("私有通道：攻击者看不见你的交易，曲线为零",g.pad.l+g.iw/2,g.pad.t+g.ih/2);
    dot(g,XX(tol),YY(0),"--s2");
  }
  GEO.sw={l:g.pad.l,iw:g.iw};
  if(HOV.sw!=null&&!priv){
    var ht=Math.max(0.1,Math.min(5,HOV.sw)), hr=swAttack(X,Y,U,ht/100);
    xhair(g,XX(ht)); dot(g,XX(ht),YY(Math.max(0,hr.profit)),"--text-3");
    placeTip($("tip_swCanvas"),cv,XX(ht),"滑点容忍 <b>"+ht.toFixed(1)+"%</b><br>攻击者利润 <b>$"+fmt(hr.profit,0)+"</b><br>你少拿 <b>"+fmt(hr.loss,3)+" BNB</b>（≈ $"+fmt(hr.loss*SW_PX,0)+"）");
  }
}
function swCalc(){
  var X=+$("swPool").value, Y=X*SW_PX, U=+$("swIn").value, tol=+$("swTol").value, priv=$("swRoute").value==="private";
  $("swTolV").textContent=tol.toFixed(1)+"%";
  if(!(X>0&&U>0)) return;
  var r=swAttack(X,Y,U,tol/100);
  var seq=$("swSeq");
  if(priv){
    seq.innerHTML='<div class="seq-tx atk off"><span class="n">—</span><span>攻击者抢跑买入</span><span class="amt">看不见你的交易</span></div>'+
      '<div class="seq-tx you"><span class="n">#1</span><span>你：用 '+fmt(U,0)+' USDT 买 BNB</span><span class="amt">得 '+fmt(r.out0,3)+' BNB</span></div>'+
      '<div class="seq-tx atk off"><span class="n">—</span><span>攻击者尾随卖出</span><span class="amt">—</span></div>';
    $("swGot").textContent=fmt(r.out0,3)+" BNB"; $("swGot").className="readout good";
    $("swLoss").textContent="0"; $("swLoss").className="readout good";
    $("swProfit").textContent="0"; $("swProfit").className="readout";
    $("swMsg").innerHTML="你的交易没有进公开内存池，条件 ① 不成立，三明治无从发生。代价是你在信任那个 builder：它看得见你的交易，只是承诺不夹你。";
  } else {
    seq.innerHTML='<div class="seq-tx atk"><span class="n">#1</span><span>攻击者：用 '+fmt(r.a,0)+' USDT 抢先买入</span><span class="amt">得 '+fmt(r.b,3)+' BNB</span></div>'+
      '<div class="seq-tx you"><span class="n">#2</span><span>你：用 '+fmt(U,0)+' USDT 买 BNB（价格已被推高）</span><span class="amt">得 '+fmt(r.you,3)+' BNB</span></div>'+
      '<div class="seq-tx atk"><span class="n">#3</span><span>攻击者：把 '+fmt(r.b,3)+' BNB 卖回给池子</span><span class="amt">得 '+fmt(r.back,0)+' USDT</span></div>';
    $("swGot").textContent=fmt(r.you,3)+" BNB"; $("swGot").className="readout"+(r.loss>0.001?" bad":"");
    $("swLoss").innerHTML=fmt(r.loss,3)+" BNB<br><small>≈ $"+fmt(r.loss*SW_PX,0)+"，占你本金 "+(r.loss*SW_PX/U*100).toFixed(2)+"%</small>"; $("swLoss").className="readout"+(r.loss>0.001?" bad":"");
    $("swProfit").textContent=(r.profit>0?"$"+fmt(r.profit,0):"无利可图"); $("swProfit").className="readout"+(r.profit>0?" bad":" good");
    $("swMsg").innerHTML= r.profit<=0 ? "容忍度太小，抢跑后你的交易会因为低于 minOut 而回滚——攻击者白付 gas，所以它不会做。但你的交易在正常波动下也会频繁失败，这是取舍。"
      : "攻击者抢跑了 "+fmt(r.a,0)+" USDT，把你恰好推到容忍上限；你的 "+tol.toFixed(1)+"% 容忍度里，"+((r.loss/r.out0)/(tol/100)*100).toFixed(0)+"% 被它拿走了。注意它的利润（$"+fmt(r.profit,0)+"）略低于你的损失（$"+fmt(r.loss*SW_PX,0)+"）——差额是两笔交易付给池子的手续费，归 LP。";
  }
  swDraw(X,Y,U,tol,priv);
}
if($("swPool")){
  ["swPool","swIn","swTol"].forEach(function(id){$(id).addEventListener("input",swCalc);});
  $("swRoute").addEventListener("change",swCalc);
  charts.push(swCalc); swCalc();
  hookHover($("swCanvas"),$("tip_swCanvas"),function(x){
    var G=GEO.sw; if(!G) return;
    if(x==null){ if(HOV.sw!=null){HOV.sw=null;swCalc();} return; }
    var v=Math.round((0.1+(x-G.l)/G.iw*4.9)*10)/10;
    if(v!==HOV.sw){HOV.sw=v;swCalc();}
  });
}

/* ---------- 实验 21 稳定币脱锚 ---------- */
var PG_FIELDS={fiat:["pgFLiq","pgFHair"],cdp:["pgFCR","pgFDrop","pgFCap"],algo:["pgFBack","pgFRef"]};
var PG_ALL=["pgFLiq","pgFHair","pgFCR","pgFDrop","pgFCap","pgFBack","pgFRef"];
var pgSeries=null;
function pgSim(){
  var mode=$("pgMode").value;
  PG_ALL.forEach(function(id){$(id).hidden=PG_FIELDS[mode].indexOf(id)<0;});
  var r=+$("pgRedeem").value/100, panic=+$("pgPanic").value;
  var liq=+$("pgLiq").value/100, hair=+$("pgHair").value/100, cr=+$("pgCR").value/100, drop=+$("pgDrop").value/100, cap=+$("pgCap").value/100, back=+$("pgBack").value, ref=+$("pgRef").value/100;
  $("pgRedeemV").textContent=(r*100).toFixed(1)+"%"; $("pgPanicV").textContent=panic+" 个百分点"; $("pgLiqV").textContent=Math.round(liq*100)+"%"; $("pgHairV").textContent=Math.round(hair*100)+"%";
  $("pgCRV").textContent=Math.round(cr*100)+"%"; $("pgDropV").textContent=(drop*100).toFixed(1)+"%"; $("pgCapV").textContent=Math.round(cap*100)+"%"; $("pgBackV").textContent=back.toFixed(1)+"×"; $("pgRefV").textContent=(ref*100).toFixed(2)+"%";
  var S=100, P=1, price=[], ratio=[], S0=S, done=false, rat=1, suspended=false;
  var L=S*liq, N=S*(1-liq);                    /* 法币型两桶 */
  var C=S*cr, D=S, bad=0;                      /* 抵押型 */
  var B=S*back;                                /* 算法型 */
  for(var t=0;t<30;t++){
    if(done){price.push(P);ratio.push(rat);continue;}   /* 已全部赎回 / 债务清零：状态冻结 */
    var R=Math.min(S, S*(r+panic*Math.max(0,1-P)));   /* 恐慌放大后的当日赎回 */
    if(mode==="fiat"){
      /* 流动桶还在：按面值兑付；耗尽后发行方只能暂停赎回，二级市场按可收回储备定价 */
      if(L>=R-1e-9){ L-=R; S-=R; P=1; rat=(L+N*(1-hair))/(S||1); }
      else { S-=L; L=0; suspended=true; rat=S>0?N*(1-hair)/S:1; P=Math.min(1,Math.max(0,rat)); }
      if(S<=0.01){S=0;done=true;}
    } else if(mode==="cdp"){
      C*=(1-drop);
      if(C/D<1.10){ var liqAmt=Math.min(D*cap, D); D-=liqAmt; C-=liqAmt; }  /* 清算：卖抵押品还债，1:1 消掉 */
      var ratio0=C/(D||1), repay=Math.min(D, R); D-=repay; C-=repay*Math.min(ratio0,1.5);  /* 赎回=借款人还债取回抵押，按当前抵押率取回 */
      if(C<0)C=0; rat=D>0?C/D:rat; P=Math.min(1,rat); S=D; bad=Math.max(bad,D-C);
      if(D<=0.01){D=0;done=true;}
    } else {
      B*=Math.max(0,1-ref*100*(R/(S||1)));   /* 每赎回 1% 供应，支撑币跌 ref */
      S-=R; rat=S>0?B/S:rat; P=Math.min(1,Math.max(0,rat));
      if(B<=0.01){P=0;rat=0;}
      if(S<=0.01){S=0;done=true;}
    }
    price.push(P); ratio.push(rat);
  }
  pgSeries={price:price,ratio:ratio,mode:mode};
  var dayBreak=-1; for(t=0;t<30;t++){ if(price[t]<0.98){dayBreak=t+1;break;} }
  var minP=Math.min.apply(null,price);
  $("pgDay").textContent=dayBreak<0?"没跌破":"第 "+dayBreak+" 天"; $("pgDay").className="readout"+(dayBreak<0?" good":(dayBreak<=7?" bad":""));
  $("pgMin").textContent="$"+minP.toFixed(3); $("pgMin").className="readout"+(minP<0.9?" bad":(minP>=0.98?" good":""));
  var end=price[29], endTxt;
  var allOut=(mode==="cdp"&&D<=0)||(mode==="algo"&&S<=0);
  if(mode==="fiat") endTxt= suspended?"流动储备耗尽、赎回暂停，按可收回价值 $"+end.toFixed(2)+" 定价":"锚定正常，流动储备还剩 "+fmt(L,0)+"%";
  else if(mode==="cdp") endTxt= end>=0.995?"抵押充足":(bad>0||end<1?"出现坏账，系统抵押率 "+(end*100).toFixed(0)+"%":"");
  else endTxt= end>=0.995?"支撑率尚在 1 以上":(end>0.3?"支撑币市值已不足以覆盖供应":"死亡螺旋，支撑币趋近于零");
  if(allOut) endTxt=(mode==="cdp"?"债务已全部清算或偿还，尾部抵押率 "+(end*100).toFixed(0)+"%":(end>=0.995?"供应已全部赎回，始终按面值":"供应已全部赎回，尾部按 $"+end.toFixed(2)+" 兑付"));
  $("pgEnd").textContent=endTxt; $("pgEnd").className="readout"+(end<0.98?" bad":" good");
  var msgs={
    fiat:"法币型的价格在储备耗尽前几乎不动——这就是它「抗恐慌」的来源，也是它最危险的地方：<b>不到最后一刻看不出问题</b>。拨低「现金与短期国债占比」、拨高「折价」，你在重演 2023 年 3 月那个周末。",
    cdp:"抵押型对「赎回压力」几乎免疫，对「抵押品跌速 vs 清算能力」极其敏感。把跌幅拨到 15%、清算能力拨到 5%，几天之内就出坏账——这就是第 1x 章讲的连环清算在系统层面的样子。",
    algo:"算法型是三者中唯一一个<b>价格下跌会反过来加速机制失效</b>的：赎回 → 支撑币稀释 → 支撑率下降 → 恐慌 → 更多赎回。支撑倍数只是延迟了这个过程，反身性系数决定它有多快。"
  };
  $("pgMsg").innerHTML=msgs[mode];
  pgDraw();
}
function pgDraw(){
  var cv=$("pgCanvas"); if(!cv||!pgSeries) return;
  var S=pgSeries, g=base(cv,{l:44,r:44,t:12,b:26}), c=g.c, n=30;
  var rmax=Math.max(1.2,Math.min(10,Math.max.apply(null,S.ratio)*1.05));
  function X(i){return g.pad.l+i/(n-1)*g.iw;}
  function Y(p){return g.pad.t+g.ih-p*g.ih;}
  function Y2(r){return g.pad.t+g.ih-Math.min(r,rmax)/rmax*g.ih;}
  gridY(g,4);
  yLab(g,[0,0.25,0.5,0.75,1].map(function(p){return {v:p,y:Y(p)};}),function(v){return "$"+v.toFixed(2);});
  xLab(g,[0,7,14,21,29].map(function(i){return {v:i,x:X(i)};}),function(v){return "第 "+(v+1)+" 天";});
  c.fillStyle=tok("--s2");c.font='500 9px '+tok("--font-mono");c.textAlign="left";
  [0,0.5,1].forEach(function(f){c.fillText((rmax*f).toFixed(1)+"×",g.pad.l+g.iw+4,Y2(rmax*f)+3);});
  c.strokeStyle=tok("--danger");c.lineWidth=1;c.setLineDash([4,3]);c.beginPath();c.moveTo(g.pad.l,Y(0.98));c.lineTo(g.pad.l+g.iw,Y(0.98));c.stroke();c.setLineDash([]);
  c.strokeStyle=tok("--s2");c.lineWidth=1.5;c.setLineDash([2,3]);c.beginPath();for(var i=0;i<n;i++){ if(i===0)c.moveTo(X(i),Y2(S.ratio[i])); else c.lineTo(X(i),Y2(S.ratio[i])); }c.stroke();c.setLineDash([]);
  c.strokeStyle=tok("--s1");c.lineWidth=2;c.beginPath();for(i=0;i<n;i++){ if(i===0)c.moveTo(X(i),Y(S.price[i])); else c.lineTo(X(i),Y(S.price[i])); }c.stroke();
  GEO.pg={l:g.pad.l,iw:g.iw,n:n};
  if(HOV.pg!=null){
    var hi=Math.max(0,Math.min(n-1,HOV.pg));
    xhair(g,X(hi)); dot(g,X(hi),Y(S.price[hi]),"--s1");
    placeTip($("tip_pgCanvas"),cv,X(hi),"第 <b>"+(hi+1)+"</b> 天<br>价格 <b>$"+S.price[hi].toFixed(3)+"</b><br>支撑率 <b>"+S.ratio[hi].toFixed(2)+"×</b>");
  }
}
if($("pgMode")){
  ["pgMode","pgRedeem","pgPanic","pgLiq","pgHair","pgCR","pgDrop","pgCap","pgBack","pgRef"].forEach(function(id){$(id).addEventListener("input",pgSim);$(id).addEventListener("change",pgSim);});
  charts.push(pgDraw); pgSim();
  hookHover($("pgCanvas"),$("tip_pgCanvas"),function(x){
    var G=GEO.pg; if(!G) return;
    if(x==null){ if(HOV.pg!=null){HOV.pg=null;pgDraw();} return; }
    var i=Math.round((x-G.l)/G.iw*(G.n-1));
    if(i!==HOV.pg){HOV.pg=i;pgDraw();}
  });
}

})();
