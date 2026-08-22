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
/* ============ 首页 & 实验 01：哈希 ============ */
function bindHash(inId,outId){
  var inp=$(inId), out=$(outId);
  if(!inp||!out) return;
  function go(){ out.textContent = inp.value==="" ? "（空输入也有指纹）"+sha256("") : sha256(inp.value); }
  inp.addEventListener("input",go); go();
}
bindHash("heroIn","heroOut");
bindHash("h1in","h1out");
Array.prototype.forEach.call(document.querySelectorAll("[data-h1]"),function(b){
  b.addEventListener("click",function(){
    var t=$("h1in"); t.value=b.getAttribute("data-h1");
    t.dispatchEvent(new Event("input"));
  });
});

/* ============ 实验 02：区块链篡改 ============ */
var DIFF="0000", GEN="0".repeat(64);
var SEED=[
  "创世：系统给 Alice 记 50 枚",
  "Alice 转给 Bob 12 枚",
  "Bob 转给 Carol 5 枚",
  "Carol 转给 Alice 2 枚"
];
var chain=[], busy=false;
function bodyOf(b){return b.i+"|"+b.data+"|"+b.prev+"|"+b.nonce;}
function reHash(b){b.hash=sha256(bodyOf(b));}
function okBlock(i){
  var b=chain[i];
  var prevOk = i===0 ? b.prev===GEN : b.prev===chain[i-1].hash;
  return prevOk && b.hash.indexOf(DIFF)===0;
}
function cascade(from){
  for(var i=from;i<chain.length;i++){
    chain[i].prev = i===0 ? GEN : chain[i-1].hash;
    reHash(chain[i]);
  }
}
function mine(i,onTick,done){
  var b=chain[i], n=0;
  function chunk(){
    var start=n;
    while(n-start<4000){
      b.nonce=n; reHash(b);
      if(b.hash.indexOf(DIFF)===0){ cascade(i+1); done(n); return; }
      n++;
    }
    onTick(n);
    requestAnimationFrame(chunk);
  }
  chunk();
}
function renderChain(){
  var box=$("chainBox"); if(!box) return;
  box.innerHTML="";
  chain.forEach(function(b,i){
    var ok=okBlock(i);
    var el=document.createElement("div");
    el.className="block"+(ok?"":" bad");
    el.innerHTML=
      '<div class="block-top"><span class="block-n">区块 #'+b.i+'</span>'+
      '<span class="block-state">'+(ok?"有效":"失效")+'</span></div>'+
      '<div class="kv"><span>账目数据</span></div>'+
      '<input type="text" data-edit="'+i+'" value="">'+
      '<div class="kv"><span>上一块指纹 prev</span><code>'+cut(b.prev,26)+'</code></div>'+
      '<div class="kv"><span>随机数 nonce</span><code>'+b.nonce+'</code></div>'+
      '<div class="kv"><span>本块指纹 hash</span><code>'+cut(b.hash,26)+'</code></div>'+
      (ok?'':'<div><button data-mine="'+i+'">重新挖矿</button></div>');
    box.appendChild(el);
    el.querySelector("input").value=b.data;
  });
  Array.prototype.forEach.call(box.querySelectorAll("[data-edit]"),function(inp){
    inp.addEventListener("input",function(){
      if(busy) return;
      var i=+inp.getAttribute("data-edit");
      chain[i].data=inp.value; cascade(i);
      var pos=inp.selectionStart;
      renderChain();
      var again=$("chainBox").querySelector('[data-edit="'+i+'"]');
      if(again){again.focus(); try{again.setSelectionRange(pos,pos);}catch(e){}}
      $("chainMsg").textContent="链已断裂 —— 从 #"+i+" 开始，后面每一块都要重新挖。";
    });
  });
  Array.prototype.forEach.call(box.querySelectorAll("[data-mine]"),function(btn){
    btn.addEventListener("click",function(){
      if(busy) return; busy=true;
      var i=+btn.getAttribute("data-mine");
      btn.textContent="挖矿中 0";
      mine(i,function(n){btn.textContent="挖矿中 "+n.toLocaleString();},function(n){
        busy=false;
        $("chainMsg").textContent="区块 #"+i+" 重新挖出：试了 "+n.toLocaleString()+" 次随机数。";
        renderChain();
      });
    });
  });
}
function buildChain(){
  chain=SEED.map(function(d,i){return {i:i,data:d,prev:i===0?GEN:"",nonce:0,hash:""};});
  busy=true;
  $("chainMsg").textContent="正在挖出初始的 4 个区块…";
  var idx=0;
  function next(){
    if(idx>=chain.length){busy=false;$("chainMsg").textContent="四个区块都有效，链是完整的。现在去改一改任意一块的账目内容。";renderChain();return;}
    chain[idx].prev = idx===0?GEN:chain[idx-1].hash;
    mine(idx,function(n){$("chainMsg").textContent="正在挖区块 #"+idx+"… 已试 "+n.toLocaleString()+" 次";},function(){
      idx++; renderChain(); next();
    });
  }
  next();
}
if($("chainBox")){
  buildChain();
  $("chainReset").addEventListener("click",function(){ if(!busy) buildChain(); });
}

/* ============ 实验 03：钥匙推导（教学模拟） ============ */
var WORDS=("abandon ability able about above absent absorb abstract absurd acid across action actor adapt add adjust admit adult advance aerobic afford afraid again agent agree ahead aim air alarm album alert alien alley allow almost alone alpha already also alter always amateur amazing among amount amused anchor ancient anger angle angry animal ankle announce annual another answer antenna antique anxiety apart apology appear apple approve april arch arctic area arena argue armor army around arrange arrest arrive arrow art artist artwork ask aspect assault asset assist assume asthma athlete atom attack attend").split(" ");
function randHex(n){
  var a=new Uint8Array(n); 
  if(window.crypto&&crypto.getRandomValues){crypto.getRandomValues(a);}
  else{for(var i=0;i<n;i++)a[i]=Math.floor(Math.random()*256);}
  var s="";for(var j=0;j<n;j++)s+=("0"+a[j].toString(16)).slice(-2);
  return s;
}
function genKeys(){
  var ws=[];
  var pick=new Uint32Array(12);
  if(window.crypto&&crypto.getRandomValues){crypto.getRandomValues(pick);}
  for(var i=0;i<12;i++){ ws.push(WORDS[(pick[i]||Math.floor(Math.random()*4294967296))%WORDS.length]); }
  var mn=ws.join(" ");
  var priv=sha256(mn+"|"+randHex(16));
  var pub="02"+sha256(priv);
  var addr="0x"+sha256(pub).slice(24);
  $("kMnemonic").textContent=mn;
  $("kPriv").textContent=priv;
  $("kPub").textContent=pub;
  $("kAddr").textContent=addr;
}
if($("genKey")){ $("genKey").addEventListener("click",genKeys); $("genKey2").addEventListener("click",genKeys); }

/* ============ 实验 04：Gas ============ */
function gas(){
  var lim=+$("gsAct").value, gp=+$("gsPrice").value, px=+$("gsEth").value;
  if(!(lim>=0)||!(gp>=0)){$("gsOut").textContent="—";return;}
  var eth=lim*gp*1e-9;
  var usd=eth*(px>=0?px:0);
  var ethStr = eth===0?"0":(eth<0.0001?eth.toFixed(9):eth.toFixed(6));
  ethStr = ethStr.indexOf(".")>=0 ? ethStr.replace(/0+$/,"").replace(/\.$/,"") : ethStr;
  $("gsOut").innerHTML = ethStr+" 枚主币<br><small>≈ "+(usd<0.01?usd.toFixed(4):usd.toFixed(2))+" 美元</small>";
}
["gsAct","gsPrice","gsEth"].forEach(function(id){ if($(id)) $(id).addEventListener("input",gas); });
if($("gsAct")){ $("gsAct").addEventListener("change",gas);
  Array.prototype.forEach.call(document.querySelectorAll("[data-gp]"),function(b){
    b.addEventListener("click",function(){ $("gsPrice").value=b.getAttribute("data-gp"); gas(); });
  });
  gas();
}

/* ============ 实验 05：区块浏览器解剖 ============ */
var EXP=[
 ["Transaction Hash","0x7f3a9c2e5b81d4a06c93fe27bb1450d8e6a2f79c34815bd0e29a6cf1873b45de","这笔交易的唯一编号。别人说给你转过钱，就问他要这个——拿着它到区块浏览器一搜，真假立刻见分晓，截图是可以 P 的，哈希不能。"],
 ["Status","<span class=\"badge-ok\">Success</span>","成功 / 失败 / 待确认。注意：交易若在<b>执行中</b>失败（revert / gas 耗尽），状态会回滚但<b>已消耗的 gas 不退</b>——矿工确实为你算了；若在入块前的校验阶段就被拒绝，则不上链、也不扣费。"],
 ["Block","21,845,203","被打包进了第几个区块。它后面每多一个新区块，这笔交易被推翻的可能性就越低。"],
 ["Confirmations","132","确认数。交易所通常要求若干个确认才给你上账——这就是为什么充值有时候要等几分钟。"],
 ["From","0x9a41…e7b2","付款地址。链上没有实名，但同一个地址的全部历史都是公开的，可以一路往回追。"],
 ["To","0x1f88…03cd","收款地址。<b>签名前必须核对的一行。</b>如果 To 是一个合约而不是个人地址，你其实是在调用一段代码，务必先弄清楚它会做什么。"],
 ["Value","0.4200 ETH","真正转移的主币数量。注意：如果转的是 USDT 这类代币，这一行往往是 0，实际金额要看下面的 Token Transfer。"],
 ["Token Transfer","1,500 USDT → 0x1f88…03cd","代币的实际流向。转稳定币时看这一行，别看 Value。"],
 ["Transaction Fee","0.00072 ETH","本次手续费 = Gas 用量 × Gas 单价，第 03 章那个计算器算的就是它。"],
 ["Nonce","87","这个地址发出的第几笔交易，从 0 开始数。它保证了同一笔交易不会被重复执行两次。"]
];
(function(){
  var box=$("expBox"), why=$("expWhy"); if(!box) return;
  EXP.forEach(function(r,i){
    var row=document.createElement("div");
    row.className="exp-row"; row.setAttribute("tabindex","0"); row.setAttribute("role","button");
    row.innerHTML='<span class="exp-k">'+r[0]+'</span><span class="exp-v">'+r[1]+'</span>';
    function sel(){
      Array.prototype.forEach.call(box.children,function(c){c.classList.remove("on");});
      row.classList.add("on"); why.innerHTML="<b>"+r[0]+"</b> — "+r[2];
    }
    row.addEventListener("click",sel);
    row.addEventListener("keydown",function(e){ if(e.key==="Enter"||e.key===" "){e.preventDefault();sel();} });
    box.appendChild(row);
  });
})();

/* ============ 实验 06：市值 ============ */
function cn(n){
  if(!isFinite(n)) return "—";
  if(n>=1e12) return (n/1e12).toFixed(2)+" 万亿";
  if(n>=1e8) return (n/1e8).toFixed(2)+" 亿";
  if(n>=1e4) return (n/1e4).toFixed(2)+" 万";
  return n.toFixed(2);
}
function mcap(){
  var p=+$("mcP").value, s=+$("mcS").value, t=+$("mcT").value;
  if(!(p>0)||!(s>0)||!(t>0)){$("mcOut").textContent="—";$("mcNote").textContent="";return;}
  var target=t*s, mult=t/p, now=p*s;
  $("mcOut").innerHTML=cn(target)+"美元<br><small>相当于现在（"+cn(now)+"美元）的 "+mult.toLocaleString(undefined,{maximumFractionDigits:0})+" 倍</small>";
  var cmp="";
  if(target>=2e12) cmp="作为参照：人类历史上市值最高的那几家公司，也就在数万亿美元这个量级。";
  else if(target>=1e11) cmp="作为参照：这已经是一家超大型上市公司的体量了。";
  else cmp="把它和同类项目的实际市值比一比，再判断这个目标现不现实。";
  $("mcNote").textContent="所谓「涨到 X 块」，真正的意思是「总市值涨到上面这个数」。"+cmp+"单价看起来低，往往只是因为发行量大。";
}
["mcP","mcS","mcT"].forEach(function(id){ if($(id)) $(id).addEventListener("input",mcap); });
if($("mcP")) mcap();

/* ============ 实验 07：回本数学 ============ */
function dd(){
  var d=+$("dvIn").value;
  if(!(d>=0)||d>=100){$("dvOut").textContent="—";return;}
  var need=(1/(1-d/100)-1)*100;
  $("dvOut").innerHTML=need.toFixed(need>=100?0:1)+"%";
}
if($("dvIn")){
  $("dvIn").addEventListener("input",dd); dd();
  var tb=$("dvTable");
  [10,25,50,70,90,95,99].forEach(function(d){
    var need=(1/(1-d/100)-1)*100;
    var tr=document.createElement("tr");
    tr.innerHTML='<td class="m">−'+d+'%</td><td class="m">+'+need.toFixed(0)+'%</td>';
    tb.appendChild(tr);
  });
}

/* ============ 实验 08：防骗自测 ============ */
var QUIZ=[
 ["群里刚问完问题，就有人私聊你，自称官方客服，说你的钱包“需要同步验证”，让你在一个页面里输入 12 个助记词。",
  ["按他说的做，毕竟是官方","先问问群主这个客服是不是真的","直接拉黑；助记词不输入到任何地方"],2,
  "助记词等于资产本身。真正的官方永远不会私聊你，也永远不需要你的助记词——这一条没有例外，不存在“验证钱包”这种流程。"],
 ["某个页面说你有空投可以领，连上钱包后弹出一个签名请求，内容是一串你看不懂的英文和十六进制。",
  ["先签，签名又不花钱","拒绝并关掉页面","签一个，反正钱包里钱不多"],1,
  "签名不等于转账，但一个恶意签名可以一次性授权对方转走你的全部某种代币。看不懂的授权一律拒绝；真要试，用一个只放极小额的独立钱包。"],
 ["朋友在社交软件上认识了一个人，对方带他在某个“内部平台”投资，前两次提现都到账了，现在建议加大金额。",
  ["能提现说明平台靠谱，可以加","这是典型的杀猪盘，小额提现是鱼饵","让他先查平台有没有备案"],1,
  "杀猪盘的标准剧本就是先让你赚、让你提现，等你加大金额后再一次性收网。平台本身就是对方做的，后台数字随他改。"],
 ["有人说给你转了 1500 USDT，发来一张“转账成功”的截图，催你先发货。",
  ["截图可以作为到账凭证","问他要交易哈希，自己去区块浏览器查","等十分钟应该就到了"],1,
  "截图是最容易伪造的东西。链上交易人人可查，拿哈希去区块浏览器搜一下，金额、收款地址、确认数一目了然。"],
 ["某项目宣称“每天固定 1% 收益，稳赚不赔”，还有推荐奖励。",
  ["收益不算离谱，可以小试一下","承诺固定收益 + 拉人头奖励，直接走","看看别人有没有赚到再说"],1,
  "在一个价格一天能波动两位数的市场里，没有任何东西能承诺固定日收益。“固定收益”加“拉人头”是资金盘的两个标准特征，早期参与者的收益来自后来者的本金。"]
];
(function(){
  var box=$("quizBox"); if(!box) return;
  var answered={};
  function render(){
    box.innerHTML=""; 
    QUIZ.forEach(function(q,qi){
      var d=document.createElement("div"); d.className="q";
      var opts=q[1].map(function(o,oi){return '<button class="opt" data-q="'+qi+'" data-o="'+oi+'">'+o+'</button>';}).join("");
      d.innerHTML='<div class="q-t">'+(qi+1)+'. '+q[0]+'</div><div class="q-opts">'+opts+'</div><div class="q-fb" id="fb'+qi+'">'+q[3]+'</div>';
      box.appendChild(d);
    });
    Array.prototype.forEach.call(box.querySelectorAll(".opt"),function(b){
      b.addEventListener("click",function(){
        var qi=+b.getAttribute("data-q"), oi=+b.getAttribute("data-o");
        if(answered[qi]!==undefined) return;
        answered[qi]=oi;
        var right=QUIZ[qi][2];
        Array.prototype.forEach.call(box.querySelectorAll('.opt[data-q="'+qi+'"]'),function(x){
          var o=+x.getAttribute("data-o");
          if(o===right) x.classList.add("right");
          else if(o===oi) x.classList.add("wrong");
          x.disabled=true;
        });
        $("fb"+qi).classList.add("show");
        if(oi!==right) b.classList.add("shake");
        var s=0; for(var k in answered){ if(answered[k]===QUIZ[k][2]) s++; }
        $("quizScore").textContent=s+" / "+QUIZ.length;
      });
    });
  }
  render();
  $("quizReset").addEventListener("click",function(){ answered={}; $("quizScore").textContent="0 / "+QUIZ.length; render(); });
})();

/* ============ 术语表 ============ */
/* 词条统一来自 assets/glossary.js（三课共用一份），这里只负责渲染与筛选 */
var GLOSS = Object.keys(window.GLOSSARY || {}).map(function (k) {
  var g = window.GLOSSARY[k];
  return [k, g.en || '', g.d];
});
(function(){
  var box=$("glBox"), inp=$("glIn"), none=$("glNone"); if(!box) return;
  GLOSS.forEach(function(g){
    var d=document.createElement("div"); d.className="gl-item";
    d.innerHTML='<div class="gl-t">'+g[0]+'<em>'+g[1]+'</em></div><div class="gl-d">'+g[2]+'</div>';
    d.setAttribute("data-s",(g[0]+" "+g[1]+" "+g[2]).toLowerCase());
    box.appendChild(d);
  });
  inp.addEventListener("input",function(){
    var q=inp.value.trim().toLowerCase(), hit=0;
    Array.prototype.forEach.call(box.children,function(c){
      var m = !q || c.getAttribute("data-s").indexOf(q)>=0;
      c.style.display = m?"":"none"; if(m) hit++;
    });
    none.style.display = hit?"none":"block";
  });
})();

})();
