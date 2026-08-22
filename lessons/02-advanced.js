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
var $=function(id){return document.getElementById(id);};
var FIRST_LESSON="01-basics.html";
if($("firstLink")) $("firstLink").href=FIRST_LESSON;

/* 本页三张图的几何与悬停状态 */
var GEO = {}, HOV = {};

/* ---------- 实验 01 默克尔树 ---------- */
var TXS=["Alice → Bob  12","Bob → Carol  5","Carol → Dave  2","Dave → Erin  7",
         "Erin → Frank 1","Frank → Gina 9","Gina → Hank  3","Hank → Alice 4"];
var mkSel=-1;
function buildTree(leaves){
  var levels=[leaves.map(function(t){return sha256(t);})];
  while(levels[levels.length-1].length>1){
    var prev=levels[levels.length-1], next=[];
    for(var i=0;i<prev.length;i+=2) next.push(sha256(prev[i]+prev[i+1]));
    levels.push(next);
  }
  return levels;
}
function renderMerkle(){
  var box=$("mkBox"); if(!box) return;
  var levels=buildTree(TXS);
  var path={}, proof=[];
  if(mkSel>=0){
    var idx=mkSel;
    for(var L=0;L<levels.length-1;L++){
      path[L+":"+idx]=1;
      var sib=idx^1;
      proof.push({lvl:L,idx:sib,h:levels[L][sib]});
      idx=idx>>1;
    }
    path[(levels.length-1)+":0"]=1;
  }
  box.innerHTML="";
  for(var L=levels.length-1;L>=0;L--){
    var row=document.createElement("div"); row.className="mk-row";
    var lbl=document.createElement("div"); lbl.className="mk-lbl";
    lbl.textContent = L===levels.length-1?"默克尔根":(L===0?"交易哈希（叶子）":"第 "+L+" 层");
    lbl.style.width="100%"; lbl.style.textAlign="center";
    box.appendChild(lbl);
    for(var i=0;i<levels[L].length;i++){
      var n=document.createElement("div");
      n.className="mk-n"+(L===levels.length-1?" root":"")+(L===0?" leaf":"");
      if(path[L+":"+i]) n.className+=" path";
      if(L===0&&i===mkSel) n.className=n.className.replace(" path","")+" sel";
      n.textContent=cut(levels[L][i],10);
      n.title=levels[L][i];
      if(L===0){ (function(i){ n.addEventListener("click",function(){ mkSel=i; renderMerkle(); }); })(i); }
      row.appendChild(n);
    }
    box.appendChild(row);
  }
  $("mkRoot").innerHTML="<b>默克尔根：</b>"+levels[levels.length-1][0];
  if(mkSel>=0){
    $("mkSel").innerHTML="第 "+(mkSel+1)+" 笔：<b>"+TXS[mkSel]+"</b><br>哈希 "+levels[0][mkSel];
    $("mkProof").innerHTML=proof.map(function(p,i){return "["+(i+1)+"] "+cut(p.h,24);}).join("<br>")
      +"<br><span style='color:var(--text-3)'>共 "+proof.length+" 个哈希，就能证明这笔交易在这个区块里。</span>";
    $("mkEdit").value=TXS[mkSel];
    $("mkEdit").placeholder="";
  }else{
    $("mkSel").textContent="点上面任意一个叶子";
    $("mkProof").textContent="—";
  }
}
if($("mkBox")){
  renderMerkle();
  $("mkEdit").addEventListener("input",function(){
    if(mkSel<0) return;
    TXS[mkSel]=$("mkEdit").value;
    var v=$("mkEdit").value, pos=$("mkEdit").selectionStart;
    renderMerkle();
    $("mkEdit").value=v; $("mkEdit").focus();
    try{$("mkEdit").setSelectionRange(pos,pos);}catch(e){}
  });
}

/* ---------- 实验 02 UTXO vs 账户 ---------- */
var utxos, accts, mdDone;
function mdInit(){
  utxos=[{id:"#a1",v:5,own:"Alice",spent:false},{id:"#a2",v:2,own:"Alice",spent:false},
         {id:"#b1",v:8,own:"Bob",spent:false}];
  accts=[{a:"Alice",bal:7,n:12},{a:"Bob",bal:8,n:3}];
  mdDone=false; mdRender(); $("mdMsg").textContent="点“执行这笔转账”，看两边各自发生了什么。";
}
function mdRender(){
  $("mdUtxo").innerHTML=utxos.map(function(u){
    return "<tr><td class='m'>"+u.id+"</td><td class='m'>"+u.v+"</td><td>"+u.own+"</td><td>"+
      (u.spent?"<span style='color:var(--text-3)'>已花费</span>":"<span style='color:var(--ok)'>未花费</span>")+"</td></tr>";
  }).join("");
  $("mdAcct").innerHTML=accts.map(function(a){
    return "<tr><td>"+a.a+"</td><td class='m'>"+a.bal.toFixed(1)+"</td><td class='m'>"+a.n+"</td></tr>";
  }).join("");
}
if($("mdGo")){
  mdInit();
  $("mdReset").addEventListener("click",mdInit);
  $("mdGo").addEventListener("click",function(){
    if(mdDone){ $("mdMsg").textContent="已经转过了，先点重置。"; return; }
    var amt=+$("mdAmt").value;
    var avail=utxos.filter(function(u){return u.own==="Alice"&&!u.spent;});
    var total=avail.reduce(function(s,u){return s+u.v;},0);
    if(!(amt>0)||amt>total){ $("mdMsg").textContent="Alice 的零钱加起来只有 "+total+"，转不了这么多。"; return; }
    var use=[],sum=0;
    for(var i=0;i<avail.length&&sum<amt;i++){ use.push(avail[i]); sum+=avail[i].v; }
    use.forEach(function(u){u.spent=true;});
    utxos.push({id:"#n"+(utxos.length+1),v:amt,own:"Bob",spent:false});
    var change=+(sum-amt).toFixed(4);
    var msg="UTXO：花掉了 "+use.map(function(u){return u.id;}).join("+")+"（共 "+sum+"），生成一张 "+amt+" 给 Bob";
    if(change>0){ utxos.push({id:"#n"+(utxos.length+1),v:change,own:"Alice(找零)",spent:false}); msg+="，外加一张 "+change+" 的找零回 Alice 的新地址"; }
    msg+="。　账户：Alice 直接减 "+amt+"、Bob 加 "+amt+"，Alice 的 nonce 从 "+accts[0].n+" 变成 "+(accts[0].n+1)+"。";
    accts[0].bal-=amt; accts[1].bal+=amt; accts[0].n+=1;
    mdDone=true; mdRender(); $("mdMsg").textContent=msg;
  });
}

/* ---------- 实验 03 验证者 ---------- */
function vsCalc(){
  var st=+$("vsStake").value, apr=+$("vsApr").value, off=+$("vsOff").value;
  $("vsStakeV").textContent=st+" ETH"+(st>32?"（EIP-7251 之后单验证者最多 2048）":"");
  $("vsAprV").textContent=apr.toFixed(1)+"%";
  $("vsOffV").textContent=off+" 天";
  var gross=st*apr/100;
  var missed=gross*(off/365);
  var penalty=st*0.000002*off;
  var net=gross-missed-penalty;
  $("vsOut").innerHTML=net.toFixed(3)+" ETH<br><small>应得 "+gross.toFixed(3)+" · 离线少收 "+missed.toFixed(3)+" · 离线罚金 "+penalty.toFixed(4)+"</small>";
  $("vsOut").className="readout"+(off>0?" bad":"");
}
if($("vsStake")){
  ["vsStake","vsApr","vsOff"].forEach(function(id){$(id).addEventListener("input",vsCalc);});
  vsCalc();
  $("vsSlash").addEventListener("click",function(){
    var st=+$("vsStake").value;
    var min=Math.max(st/32,1);
    $("vsMsg").innerHTML="双签被抓：立即罚没约 <b>"+min.toFixed(2)+" ETH</b> 起（与同期作恶人数相关，最坏可罚没全部 "+st+" ETH），并被强制退出，退出期内还会持续扣减。这就是 PoS 里“作恶要押上本金”的字面意思。";
  });
}

/* ---------- 实验 04 EVM ---------- */
var PROG=[["PUSH1 0x02","把 2 压栈",3],["PUSH1 0x03","把 3 压栈",3],["ADD","弹出两个数相加，结果压栈",3],
          ["PUSH1 0x04","把 4 压栈",3],["MUL","弹出两个数相乘",5],["PUSH1 0x00","内存槽位 0",3],
          ["MSTORE","把结果写进内存",3],["PUSH1 0x00","存储槽位 0",3],["SSTORE","写入永久存储",20000],["STOP","结束",0]];
var vmPc=0,vmStack=[],vmGas=0;
function vmRender(){
  $("vmCode").innerHTML=PROG.map(function(p,i){
    return "<div class='"+(i===vmPc?"cur":"")+"'><span>"+p[0]+"</span><span class='g'>"+p[2]+" gas</span></div>";
  }).join("");
  $("vmStack").innerHTML=vmStack.map(function(v){return "<b>"+v+"</b>";}).join("")||"<span class='mk-lbl'>栈是空的</span>";
  $("vmGas").innerHTML=vmGas.toLocaleString()+"<br><small>"+(vmPc<PROG.length?"下一条："+PROG[vmPc][1]:"程序结束")+"</small>";
}
function vmReset(){vmPc=0;vmStack=[];vmGas=0;vmRender();$("vmStep").disabled=false;}
if($("vmCode")){
  vmReset();
  $("vmReset").addEventListener("click",vmReset);
  $("vmStep").addEventListener("click",function(){
    if(vmPc>=PROG.length){return;}
    var op=PROG[vmPc][0], a, b;
    vmGas+=PROG[vmPc][2];
    if(op.indexOf("PUSH1")===0){ vmStack.push(parseInt(op.split("0x")[1],16)); }
    else if(op==="ADD"){ b=vmStack.pop();a=vmStack.pop();vmStack.push(a+b); }
    else if(op==="MUL"){ b=vmStack.pop();a=vmStack.pop();vmStack.push(a*b); }
    else if(op==="MSTORE"||op==="SSTORE"){ vmStack.pop();vmStack.pop(); }
    vmPc++;
    if(vmPc>=PROG.length) $("vmStep").disabled=true;
    vmRender();
  });
}

/* ---------- 实验 05 AMM ---------- */
function amDraw(x0,y0,x1,y1){
  var cv=$("amCanvas"); if(!cv) return;
  var p=prep(cv,260), c=p.c, w=p.w, h=p.h, pad={l:46,r:14,t:14,b:26};
  var k=x0*y0;
  var xmin=Math.max(Math.min(x0,x1)*0.55,0.5), xmax=Math.max(x0,x1)*1.9;
  var ymax=k/xmin*1.08, ymin=Math.max(k/xmax*0.55,0);
  function px(x){return pad.l+(x-xmin)/(xmax-xmin)*(w-pad.l-pad.r);}
  function py(y){return h-pad.b-(y-ymin)/(ymax-ymin)*(h-pad.t-pad.b);}
  axes(c,w,h,pad,"池中 ETH","池中 USDC");
  c.fillStyle=tok("--text-3"); c.font='500 9px "IBM Plex Mono",monospace'; c.textAlign="right";
  for(var i=0;i<=4;i++){var yy=ymin+(ymax-ymin)*(4-i)/4; c.fillText(Math.round(yy/1000)+"k",pad.l-5,pad.t+(h-pad.t-pad.b)*i/4+3);}
  c.textAlign="center";
  for(i=0;i<=3;i++){var xx=xmin+(xmax-xmin)*i/3; c.fillText(Math.round(xx),px(xx),h-pad.b+13);}
  c.strokeStyle=tok("--text-3"); c.lineWidth=2; c.globalAlpha=.55; c.beginPath();
  for(i=0;i<=160;i++){ var X=xmin+(xmax-xmin)*i/160, Y=k/X; if(i===0)c.moveTo(px(X),py(Y)); else c.lineTo(px(X),py(Y)); }
  c.stroke(); c.globalAlpha=1;
  function dot(x,y,col){
    c.beginPath();c.arc(px(x),py(y),5.5,0,7);c.fillStyle=col;c.fill();
    c.lineWidth=2;c.strokeStyle=tok("--bg");c.stroke();
  }
  dot(x0,y0,tok("--s1")); dot(x1,y1,tok("--s2"));
  GEO.am={l:pad.l,iw:w-pad.l-pad.r,xmin:xmin,xmax:xmax,k:k,px:px,py:py,t:pad.t,b:h-pad.b};
  if(HOV.am!=null){
    var hx=Math.max(xmin,Math.min(xmax,HOV.am)), hy=k/hx;
    xhair(c,px(hx),pad.t,h-pad.b);
    c.beginPath();c.arc(px(hx),py(hy),4,0,7);c.fillStyle=tok("--text-3");c.fill();
    c.lineWidth=2;c.strokeStyle=tok("--bg");c.stroke();
    placeTip($("tip_amCanvas"),$("amCanvas"),px(hx),
      "池中 ETH <b>"+hx.toFixed(1)+"</b><br>池中 USDC <b>"+Math.round(hy).toLocaleString()+"</b><br>此处挂牌价 <b>"+(hy/hx).toFixed(2)+"</b>");
  }
}
function amCalc(){
  var x=+$("amX").value, y=+$("amY").value, fee=+$("amFee").value/100, dx=+$("amIn").value;
  $("amInV").textContent=dx+" ETH";
  if(!(x>0&&y>0&&dx>0)){return;}
  var spot=y/x;
  var dxe=dx*(1-fee);
  var out=y-(x*y)/(x+dxe);
  var avg=out/dx;
  var slip=(1-avg/spot)*100;
  $("amOut").innerHTML=out.toFixed(2)+" USDC";
  $("amPx").innerHTML=avg.toFixed(2)+"<br><small>挂牌价 "+spot.toFixed(2)+"</small>";
  $("amSlip").innerHTML="−"+slip.toFixed(2)+"%";
  $("amSlip").className="readout"+(slip>3?" bad":"");
  amDraw(x,y,x+dxe,y-out);
}
if($("amX")){
  ["amX","amY","amFee","amIn"].forEach(function(id){$(id).addEventListener("input",amCalc);});
  charts.push(amCalc); amCalc();
  hookHover($("amCanvas"),$("tip_amCanvas"),function(x){
    var G=GEO.am; if(!G) return;
    if(x==null){ if(HOV.am!=null){HOV.am=null;amCalc();} return; }
    var v=G.xmin+(x-G.l)/G.iw*(G.xmax-G.xmin);
    v=Math.round(v*10)/10;
    if(v!==HOV.am){HOV.am=v;amCalc();}
  });
}

/* ---------- 实验 06 无常损失 ---------- */
function il(r){return 2*Math.sqrt(r)/(1+r)-1;}
function ilDraw(cur){
  var cv=$("ilCanvas"); if(!cv) return;
  var p=prep(cv,240), c=p.c, w=p.w, h=p.h, pad={l:44,r:14,t:14,b:26};
  var lmin=Math.log(0.1), lmax=Math.log(10), ymin=-0.45, ymax=0.02;
  function px(r){return pad.l+(Math.log(r)-lmin)/(lmax-lmin)*(w-pad.l-pad.r);}
  function py(v){return h-pad.b-(v-ymin)/(ymax-ymin)*(h-pad.t-pad.b);}
  axes(c,w,h,pad,"价格变成原来的倍数（对数）","无常损失");
  c.fillStyle=tok("--text-3");c.font='500 9px "IBM Plex Mono",monospace';c.textAlign="right";
  [0,-0.1,-0.2,-0.3,-0.4].forEach(function(v){c.fillText((v*100).toFixed(0)+"%",pad.l-5,py(v)+3);});
  c.textAlign="center";
  [0.1,0.25,0.5,1,2,4,10].forEach(function(r){c.fillText(r+"×",px(r),h-pad.b+13);});
  c.strokeStyle=tok("--s1");c.lineWidth=2;c.beginPath();
  for(var i=0;i<=200;i++){var r=Math.exp(lmin+(lmax-lmin)*i/200), v=il(r);
    if(i===0)c.moveTo(px(r),py(v)); else c.lineTo(px(r),py(v));}
  c.stroke();
  c.beginPath();c.arc(px(cur),py(il(cur)),5.5,0,7);c.fillStyle=tok("--s2");c.fill();
  c.lineWidth=2;c.strokeStyle=tok("--bg");c.stroke();
  GEO.il={l:pad.l,iw:w-pad.l-pad.r,lmin:lmin,lmax:lmax};
  if(HOV.il!=null){
    var hr=Math.exp(Math.max(lmin,Math.min(lmax,Math.log(HOV.il)))), hv=il(hr);
    xhair(c,px(hr),pad.t,h-pad.b);
    c.beginPath();c.arc(px(hr),py(hv),4,0,7);c.fillStyle=tok("--text-3");c.fill();
    c.lineWidth=2;c.strokeStyle=tok("--bg");c.stroke();
    placeTip($("tip_ilCanvas"),$("ilCanvas"),px(hr),
      "价格变为 <b>"+hr.toFixed(2)+"×</b><br>无常损失 <b>"+(hv*100).toFixed(2)+"%</b><br>即比单纯持币少 "+Math.abs(hv*100).toFixed(2)+"%");
  }
}
function ilCalc(){
  var s=+$("ilR").value;
  var r=Math.exp(s/100*Math.log(5));
  $("ilRV").textContent=r.toFixed(2)+"×";
  var v=il(r);
  $("ilOut").innerHTML=(v*100).toFixed(2)+"%";
  ilDraw(r);
}
if($("ilR")){
  $("ilR").addEventListener("input",ilCalc);
  charts.push(ilCalc); ilCalc();
  hookHover($("ilCanvas"),$("tip_ilCanvas"),function(x){
    var G=GEO.il; if(!G) return;
    if(x==null){ if(HOV.il!=null){HOV.il=null;ilCalc();} return; }
    var r=Math.exp(G.lmin+(x-G.l)/G.iw*(G.lmax-G.lmin));
    r=Math.round(r*100)/100;
    if(r!==HOV.il){HOV.il=r;ilCalc();}
  });
  $("ilTable").innerHTML=[[0.2,"跌 80%"],[0.5,"跌 50%"],[1,"不变"],[1.5,"涨 50%"],[2,"翻倍"],[5,"涨 5 倍"],[10,"涨 10 倍"]]
    .map(function(p){var v=-il(p[0])*100;
      return "<tr><td>"+p[1]+"（"+p[0]+"×）</td><td class='m'>−"+v.toFixed(2)+"%</td><td class='m'>"+(v<0.005?"—":"+"+v.toFixed(2)+"%")+"</td></tr>";}).join("");
}

/* ---------- 实验 07 清算 ---------- */
function lqDraw(px0,coll,borrow,thr,cur){
  var cv=$("lqCanvas"); if(!cv) return;
  var p=prep(cv,230), c=p.c, w=p.w, h=p.h, pad={l:40,r:14,t:14,b:26};
  var xmin=0, xmax=px0*1.3, ymin=0, ymax=4;
  function X(v){return pad.l+(v-xmin)/(xmax-xmin)*(w-pad.l-pad.r);}
  function Y(v){return h-pad.b-(Math.min(v,ymax)-ymin)/(ymax-ymin)*(h-pad.t-pad.b);}
  axes(c,w,h,pad,"ETH 价格（美元）","健康因子");
  c.fillStyle=tok("--text-3");c.font='500 9px "IBM Plex Mono",monospace';c.textAlign="right";
  [0,1,2,3,4].forEach(function(v){c.fillText(v.toFixed(0),pad.l-5,Y(v)+3);});
  c.textAlign="center";
  for(var i=0;i<=4;i++){var xx=xmin+(xmax-xmin)*i/4;c.fillText(Math.round(xx),X(xx),h-pad.b+13);}
  c.strokeStyle=tok("--danger");c.lineWidth=2;c.setLineDash([5,4]);
  c.beginPath();c.moveTo(pad.l,Y(1));c.lineTo(w-pad.r,Y(1));c.stroke();c.setLineDash([]);
  c.fillStyle=tok("--danger");c.font='600 9px "IBM Plex Mono",monospace';c.textAlign="left";
  c.fillText("清算线 HF=1",pad.l+4,Y(1)-5);
  c.strokeStyle=tok("--s1");c.lineWidth=2;c.beginPath();
  for(i=0;i<=200;i++){var pxv=xmin+(xmax-xmin)*i/200, hf=borrow>0?(coll*pxv*thr)/borrow:ymax;
    var yy=Y(hf); if(i===0)c.moveTo(X(pxv),yy); else c.lineTo(X(pxv),yy);}
  c.stroke();
  var chf=borrow>0?(coll*cur*thr)/borrow:ymax;
  c.beginPath();c.arc(X(cur),Y(chf),5.5,0,7);c.fillStyle=tok("--s2");c.fill();
  c.lineWidth=2;c.strokeStyle=tok("--bg");c.stroke();
  GEO.lq={l:pad.l,iw:w-pad.l-pad.r,xmin:xmin,xmax:xmax};
  if(HOV.lq!=null&&borrow>0){
    var hp=Math.max(xmin,Math.min(xmax,HOV.lq)), hhf=(coll*hp*thr)/borrow;
    xhair(c,X(hp),pad.t,h-pad.b);
    c.beginPath();c.arc(X(hp),Y(hhf),4,0,7);c.fillStyle=tok("--text-3");c.fill();
    c.lineWidth=2;c.strokeStyle=tok("--bg");c.stroke();
    placeTip($("tip_lqCanvas"),$("lqCanvas"),X(hp),
      "ETH 价格 <b>$"+Math.round(hp).toLocaleString()+"</b><br>健康因子 <b>"+hhf.toFixed(2)+"</b><br>"+
      (hhf<1?"<span style='color:var(--danger)'>已被清算</span>":"安全"));
  }
}
function lqCalc(){
  var coll=+$("lqColl").value, px0=+$("lqPx0").value, borrow=+$("lqBorrow").value;
  var thr=+$("lqThr").value/100, drop=+$("lqDrop").value;
  $("lqThrV").textContent=(thr*100).toFixed(0)+"%";
  $("lqDropV").textContent=drop+"%";
  var cur=px0*(1-drop/100);
  if(!(coll>0&&px0>0)){return;}
  if(borrow<=0){ $("lqHf").textContent="∞"; $("lqPrice").textContent="—"; $("lqRoom").textContent="—";
    $("lqMsg").textContent="没借钱就不会被清算。"; lqDraw(px0,coll,0,thr,cur); return; }
  var hf=(coll*cur*thr)/borrow;
  var liqPx=borrow/(coll*thr);
  var room=(1-liqPx/cur)*100;
  $("lqHf").innerHTML=hf.toFixed(2);
  $("lqHf").className="readout"+(hf<1?" bad":(hf<1.5?"":" good"));
  $("lqPrice").innerHTML="$"+liqPx.toFixed(0);
  $("lqRoom").innerHTML=(room>0?"−"+room.toFixed(1)+"%":"已触发");
  $("lqRoom").className="readout"+(room<15?" bad":"");
  var penalty=borrow*0.075;
  $("lqMsg").innerHTML = hf<1
    ? "<b style='color:var(--danger)'>已经被清算了。</b>清算人替你还掉债务、拿走等值抵押品，再额外拿走约 <b>"+penalty.toFixed(0)+" 美元</b>（按 7.5% 罚金估）。这笔钱是从你的抵押品里出的。"
    : "现在还安全。但注意：借款利息在持续累积，<b>就算价格一动不动，健康因子也会自己往下滑</b>；而且触发清算用的是预言机价格，插针也算数。留 30% 以上的缓冲不是保守，是常识。";
  lqDraw(px0,coll,borrow,thr,cur);
}
if($("lqColl")){
  ["lqColl","lqPx0","lqBorrow","lqThr","lqDrop"].forEach(function(id){$(id).addEventListener("input",lqCalc);});
  charts.push(lqCalc); lqCalc();
  hookHover($("lqCanvas"),$("tip_lqCanvas"),function(x){
    var G=GEO.lq; if(!G) return;
    if(x==null){ if(HOV.lq!=null){HOV.lq=null;lqCalc();} return; }
    var v=G.xmin+(x-G.l)/G.iw*(G.xmax-G.xmin);
    v=Math.round(v/5)*5;
    if(v!==HOV.lq){HOV.lq=v;lqCalc();}
  });
}

/* ---------- 实验 08 授权爆炸半径 ---------- */
function apCalc(){
  var t=$("apType").value, bal=+$("apBal").value, need=+$("apNeed").value, fut=+$("apFuture").value;
  var risk, win, msg;
  if(t==="inf"){ risk=bal+fut; win="永久";
    msg="无限额度意味着：这个合约在任何时候都能把你这个代币的<b>全部余额</b>拿走——包括你今天还没拥有、一年后才转进来的那些。绝大多数被清空的钱包，用的都是几个月甚至几年前点下的这个默认选项。"; }
  else if(t==="exact"){ risk=need; win="永久（但额度用完即止）";
    msg="精确额度把损失锁死在本次所需。缺点是每次交易都要多签一次、多付一次 gas——这就是很多网站默认给你无限额度的原因：省事，代价由你承担。"; }
  else { risk=need; win="到期自动失效";
    msg="Permit2 的额度既有上限又有过期时间，是目前最好的形态。但它<b>挡不住签名钓鱼</b>——你在假网站上签出的授权同样有效，只是爆炸半径被限制住了。"; }
  $("apOut").innerHTML=risk.toLocaleString()+"<br><small>占你未来总额的 "+(bal+fut>0?(risk/(bal+fut)*100).toFixed(0):0)+"%</small>";
  $("apOut").className="readout"+(risk>need*2?" bad":" good");
  $("apWin").innerHTML=win;
  $("apWin").className="readout"+(t==="p2"?" good":(t==="inf"?" bad":""));
  $("apMsg").innerHTML=msg;
}
if($("apType")){
  ["apType","apBal","apNeed","apFuture"].forEach(function(id){$(id).addEventListener("input",apCalc);});
  $("apType").addEventListener("change",apCalc);
  apCalc();
}

/* ---------- 实验 09 EIP-712 解剖 ---------- */
var SIGS={
 A:{bad:false,tag:"来自你正在使用的 DEX",rows:[
  ["domain.name","USD Coin","签名所属的代币合约名。和你要授权的代币对得上吗？对不上就是假币合约。"],
  ["domain.verifyingContract","0xA0b8…eB48","真正会验证这个签名的合约地址。<b>把它粘到区块浏览器搜一下</b>——正规资产会有官方标签和已验证源码。这一行是钓鱼站最常露馅的地方。"],
  ["domain.chainId","1","链 ID。如果你以为在 Base 上操作却看到 1（以太坊主网），停下。"],
  ["primaryType","Permit","签名的类型。Permit 意味着这是一次<b>授权</b>，不是登录、不是验证身份。任何把 Permit 说成“验证钱包”的页面都在撒谎。"],
  ["message.owner","0x7c2f…91ad","授权人 —— 应该就是你自己的地址。"],
  ["message.spender","0x3fC9…1F2b","<b>被授权方。</b>它应该是你正在用的那个协议的合约。是个陌生的普通地址？立刻拒绝。"],
  ["message.value","250000000","授权额度（含 6 位小数，即 250 USDC）。和你这次要花的钱对得上，正常。"],
  ["message.deadline","1755782400","过期时间戳。换算过来是几十分钟后，正常。"]]},
 B:{bad:true,tag:"来自一个“领空投”页面",rows:[
  ["domain.name","USD Coin","名字可以随便填，光看这一行看不出问题——所以要看下一行。"],
  ["domain.verifyingContract","0xA0b8…eB48","看上去没问题。攻击者会把这些“像样”的字段做对，把陷阱藏在下面。"],
  ["domain.chainId","1","正常。"],
  ["primaryType","Permit","<b>注意：这是授权，不是登录。</b>页面告诉你这是“验证钱包所有权”，但 Permit 类型的签名从来不做那件事。"],
  ["message.owner","0x7c2f…91ad","是你。"],
  ["message.spender","0x9F1e…c07d","<b>陷阱在这里。</b>这是一个刚部署几小时、没有任何标签、源码未验证的地址。你正在把资产的支配权交给一个陌生合约。"],
  ["message.value","115792089237316195423570985008687907853269984665640564039457584007913129639935","<b>陷阱在这里。</b>这就是 2²⁵⁶−1，无限额度。你钱包里现在有多少、以后有多少，它都能拿走。"],
  ["message.deadline","1893456000","<b>陷阱在这里。</b>换算过来是 2030 年——四年后仍然有效。正常的 permit 是几分钟到几小时。"]]}
};
var sigCur="A";
function sigRender(){
  var s=SIGS[sigCur], box=$("sigBox");
  $("sigTag").textContent=s.tag;
  $("sigA").className="ghost"+(sigCur==="A"?" on":"");
  $("sigB").className="ghost"+(sigCur==="B"?" on":"");
  box.innerHTML="";
  s.rows.forEach(function(r){
    var danger=/陷阱在这里/.test(r[2]);
    var row=document.createElement("div");
    row.className="sig-row"; row.tabIndex=0; row.setAttribute("role","button");
    var v=r[1].length>44?r[1].slice(0,44)+"…":r[1];
    row.innerHTML='<span class="sig-k">'+r[0]+'</span><span class="sig-v'+(danger?" danger":"")+'">'+v+'</span>';
    function sel(){
      Array.prototype.forEach.call(box.children,function(c){c.classList.remove("on");});
      row.classList.add("on"); $("sigWhy").innerHTML="<b>"+r[0]+"</b> — "+r[2];
    }
    row.addEventListener("click",sel);
    row.addEventListener("keydown",function(e){if(e.key==="Enter"||e.key===" "){e.preventDefault();sel();}});
    box.appendChild(row);
  });
  $("sigWhy").innerHTML="点任意一行，这里解释这个字段是什么、以及怎么判断它有没有问题。";
  $("sigAns").textContent="";
}
if($("sigBox")){
  sigRender();
  $("sigA").addEventListener("click",function(){sigCur="A";sigRender();});
  $("sigB").addEventListener("click",function(){sigCur="B";sigRender();});
  $("sigJudge").addEventListener("click",function(){
    $("sigAns").innerHTML="<b>签名 B 是陷阱</b>，而且它同时踩了三条线：陌生的 spender、无限的 value、四年后的 deadline。签名 A 三项都正常。";
  });
}

/* ---------- 实验 10 地址投毒 ---------- */
var poN=0,poOk=0,poCur=null,poT=null,poLeft=10;
function randAddr(){
  var s="0x"; var c="0123456789abcdef";
  var b=new Uint8Array(40);
  if(window.crypto&&crypto.getRandomValues) crypto.getRandomValues(b);
  for(var i=0;i<40;i++) s+=c[b[i]%16];
  return s;
}
function poison(a){
  var head=a.slice(0,8), tail=a.slice(-6);
  var mid=randAddr().slice(8,36);
  return head+mid+tail;
}
function poRound(){
  clearInterval(poT);
  var real=randAddr(), fake=poison(real);
  var flip=Math.random()<0.5;
  poCur={real:real,opts:flip?[real,fake]:[fake,real]};
  $("poTarget").textContent=real;
  $("poBox").innerHTML="";
  poCur.opts.forEach(function(a,i){
    var b=document.createElement("button");
    b.className="addrbtn";
    b.innerHTML="<em>"+a.slice(0,8)+"</em>"+a.slice(8,-6)+"<em>"+a.slice(-6)+"</em>";
    b.addEventListener("click",function(){ poAnswer(a,b); });
    $("poBox").appendChild(b);
  });
  poLeft=10; $("poMsg").textContent="剩余 10 秒…";
  poT=setInterval(function(){
    poLeft--; 
    if(poLeft<=0){ clearInterval(poT); $("poMsg").innerHTML="<b style='color:var(--danger)'>超时。</b>现实里没人会给你 10 秒 —— 你只会瞟一眼头尾就点确认。"; }
    else $("poMsg").textContent="剩余 "+poLeft+" 秒…";
  },1000);
}
function poAnswer(a,btn){
  clearInterval(poT);
  poN++;
  var right=(a===poCur.real);
  if(right) poOk++;
  Array.prototype.forEach.call($("poBox").children,function(b,i){
    b.disabled=true;
    b.className="addrbtn"+(poCur.opts[i]===poCur.real?" right":(poCur.opts[i]===a?" wrong":""));
  });
  $("poScore").textContent=poOk+" / "+poN;
  $("poMsg").innerHTML=right
    ? "对了。但注意你花了多久 —— 而真实转账时你不会花这么久。"
    : "<b style='color:var(--danger)'>选错了。</b>两个地址的<b>前 6 位和后 6 位十六进制完全一样</b>，这正是投毒地址的构造方式。黄色高亮的部分就是攻击者刻意对齐的、你会去瞟的那几位。";
}
if($("poBox")){
  poRound();
  $("poNext").addEventListener("click",poRound);
}

/* ---------- 实验 11 跟做清单 ---------- */
var STEPS=[
 ["装一个自托管钱包","浏览器插件里 MetaMask 或 Rabby 都行（Rabby 的优点是签名前会模拟这笔交易、告诉你余额会怎么变，做安全练习更合适）；BNB Chain 生态里 Trust Wallet、Binance Wallet、OKX Wallet、TokenPocket 也很常见，且<b>默认开启了 MEV 保护</b>。<b>只从官方域名安装</b>；另外官方那个「BNB Chain Wallet」浏览器插件已经弃用下架了，看到别装。","检查点：能看到一个 0x 开头的地址。"],
 ["抄下助记词，然后验证一遍","手抄在纸上，不拍照、不存网盘、不发给自己。抄完把钱包删掉、用助记词恢复一次。","检查点：恢复后地址和之前<b>一模一样</b>。这一步没做过，你的备份就是没验证过的。"],
 ["切到 BSC 测试网","钱包里添加网络：Chain ID <code>97</code>，RPC <code>https://bsc-testnet-dataseed.bnbchain.org</code>，代币符号 tBNB。想练以太坊那侧就用 Sepolia（<code>11155111</code>），<b>但不要用 Holesky</b>，它 2025 年 9 月就停用了。","检查点：钱包顶部显示 BSC Testnet，余额 0。"],
 ["领测试币","BSC 用官方水龙头（需主网地址有 ≥0.002 BNB），每 24 小时 0.3 tBNB。领不到就换一个，多数是储备空了而不是你操作错了。","检查点：钱包里出现了 tBNB。"],
 ["给自己转一笔","再建一个账户，从账户 1 转 0.01 给账户 2。<b>先看一眼当前 gas</b>，估算一下手续费。","检查点：两个账户余额都变了，差额略大于 0.01（差的那点就是手续费）。"],
 ["去区块浏览器查这笔交易","复制交易哈希，粘进 testnet.bscscan.com（以太坊侧是 sepolia.etherscan.io）。逐个字段对照第一课第 04 章讲的内容。","检查点：能说出这笔交易的 From / To / Value / Gas 用量 / Nonce 分别是多少。"],
 ["读一次自己的 nonce","看账户 1 的 nonce 是不是从 0 变成了 1。","检查点：明白 nonce 是“这个地址发出的第几笔交易”，不是随机数。"],
 ["跨到一条 L2 测试网","BSC 侧可以跨到 opBNB 测试网（Chain ID <code>5611</code>）；以太坊侧可用 bridge.arbitrum.io 跨到 Arbitrum Sepolia（<code>421614</code>），或直接领 Base Sepolia 的测试币省事。","检查点：钱包切到 L2 后能看到余额，并且同一个地址在两条链上是一样的。"],
 ["在 L2 上再转一笔，对比手续费","同样金额、同样操作，记下 L1 和 L2 各花了多少。","检查点：能说出差了大概多少倍。"],
 ["和一个测试网合约交互一次，然后撤销授权","在 PancakeSwap 的测试网版本做一次兑换，会要求你 approve。做完立刻去 revoke.cash 或 BscScan 的 Token Approvals 页把这个授权撤掉。","检查点：撤销前后在 revoke.cash 上能看到那条授权消失了。"],
 ["检查有没有 EIP-7702 委托残留","如果钱包里开过“智能账户 / Smart Contract Account”，去钱包设置里逐链确认状态。<b>revoke.cash 只能显示、撤不掉它。</b>","检查点：知道自己每条链上有没有开着委托。"]
];
(function(){
  var box=$("ckBox"); if(!box) return;
  var done={};
  try{ done=JSON.parse(localStorage.getItem("csl_ck")||"{}")||{}; }catch(e){ done={}; }
  function score(){
    var n=0; for(var k in done){ if(done[k]) n++; }
    $("ckScore").textContent=n+" / "+STEPS.length;
    $("ckScore").className="readout"+(n===STEPS.length?" good":"");
  }
  function save(){ try{ localStorage.setItem("csl_ck",JSON.stringify(done)); }catch(e){} }
  STEPS.forEach(function(s,i){
    var d=document.createElement("label");
    d.className="ck-item"+(done[i]?" done":"");
    d.innerHTML='<input type="checkbox" '+(done[i]?"checked":"")+'><span class="ck-b">'+
      '<span class="ck-t">'+(i+1)+'. '+s[0]+'</span>'+
      '<span class="ck-d">'+s[1]+'</span>'+
      '<span class="ck-d" style="color:var(--ok)">'+s[2]+'</span></span>';
    d.querySelector("input").addEventListener("change",function(e){
      done[i]=e.target.checked; d.className="ck-item"+(done[i]?" done":""); save(); score();
    });
    box.appendChild(d);
  });
  score();
  $("ckReset").addEventListener("click",function(){
    done={}; save();
    Array.prototype.forEach.call(box.querySelectorAll("input"),function(x){x.checked=false;});
    Array.prototype.forEach.call(box.children,function(x){x.className="ck-item";});
    score();
  });
})();


/* ================= PART V · 2026 专题 ================= */

/* ---------- 实验 12 跨链桥攻击成本 ---------- */
var BR_FIELDS={msig:["brFBribe","brFN","brFK"],pos:["brFBribe","brFN","brFK","brFStake"],lc:["brFSrc","brFBug"],opt:["brFW","brFP"]};
var BR_ALL=["brFBribe","brFN","brFK","brFStake","brFSrc","brFBug","brFW","brFP"];
function brCostAt(model,x,P){
  /* x：横轴变量。msig/pos 是阈值 k；lc 是攻陷来源链的比例；opt 是诚实观察者数 m。返回「攻击成本」或「期望损失」（百万美元） */
  if(model==="msig") return x*P.bribe/100;
  if(model==="pos") return x*(P.stake+P.bribe)/100;
  if(model==="lc") return P.bug?0:x*P.src*100;
  return P.tvl*Math.pow(P.p,x);   /* opt：期望损失 = 锁仓 × 所有观察者同时失效的概率 */
}
function brDraw(model,P,cur){
  var cv=$("brCanvas"); if(!cv) return;
  var g=base(cv,{l:54,r:12,t:12,b:26}), c=g.c;
  var xs=[], xmin, xmax, xl;
  if(model==="msig"||model==="pos"){ xmin=1; xmax=Math.max(P.n,2); for(var i=xmin;i<=xmax;i++) xs.push(i); xl="阈值 k"; }
  else if(model==="lc"){ xmin=0.05; xmax=0.67; for(i=0;i<=40;i++) xs.push(xmin+(xmax-xmin)*i/40); xl="需攻陷的来源链质押比例"; }
  else { xmin=1; xmax=20; for(i=1;i<=20;i++) xs.push(i); xl="诚实观察者数 m"; }
  var ys=xs.map(function(x){return brCostAt(model,x,P);});
  var ymax=Math.max(P.tvl*1.15, Math.max.apply(null,ys)*1.05, 1);
  function X(v){return g.pad.l+(v-xmin)/(xmax-xmin)*g.iw;}
  function Y(v){return g.pad.t+g.ih-Math.min(v,ymax)/ymax*g.ih;}
  gridY(g,4);
  yLab(g,[0,1,2,3,4].map(function(i){return {v:ymax*i/4,y:Y(ymax*i/4)};}),function(v){return "$"+fmt(v,0)+"M";});
  xLab(g,[0,1,2,3,4].map(function(i){var v=xmin+(xmax-xmin)*i/4;return {v:v,x:X(v)};}),function(v){return model==="lc"?Math.round(v*100)+"%":Math.round(v);});
  c.fillStyle=tok("--text-3");c.font='500 9px '+tok("--font-mono");c.textAlign="right";c.fillText(xl,g.pad.l+g.iw,g.pad.t+10);
  c.strokeStyle=tok("--danger");c.lineWidth=1.5;c.setLineDash([5,4]);c.beginPath();c.moveTo(g.pad.l,Y(P.tvl));c.lineTo(g.pad.l+g.iw,Y(P.tvl));c.stroke();c.setLineDash([]);
  c.strokeStyle=tok("--s1");c.lineWidth=2;c.beginPath();
  xs.forEach(function(x,i){ if(i===0)c.moveTo(X(x),Y(ys[i])); else c.lineTo(X(x),Y(ys[i])); });c.stroke();
  /* 负期望区间（曲线在锁仓线之下）淡红填充 */
  c.fillStyle=tok("--danger");c.globalAlpha=.08;c.beginPath();c.moveTo(X(xs[0]),Y(P.tvl));
  xs.forEach(function(x,i){c.lineTo(X(x),Y(Math.min(ys[i],P.tvl)));});c.lineTo(X(xs[xs.length-1]),Y(P.tvl));c.closePath();c.fill();c.globalAlpha=1;
  dot(g,X(cur),Y(brCostAt(model,cur,P)),"--s2");
  GEO.br={l:g.pad.l,iw:g.iw,xmin:xmin,xmax:xmax,model:model};
  if(HOV.br!=null){
    var hx=Math.max(xmin,Math.min(xmax,HOV.br)); if(model!=="lc") hx=Math.round(hx);
    var hy=brCostAt(model,hx,P);
    xhair(g,X(hx)); dot(g,X(hx),Y(hy),"--text-3");
    placeTip($("tip_brCanvas"),cv,X(hx),(model==="lc"?"攻陷 <b>"+Math.round(hx*100)+"%</b> 质押":(model==="opt"?"<b>"+hx+"</b> 个诚实观察者":"阈值 k = <b>"+hx+"</b>"))+"<br>"+(model==="opt"?"期望损失":"攻击成本")+" <b>$"+fmt(hy,1)+"M</b><br>"+(hy<P.tvl?"<span style='color:var(--danger)'>低于锁仓</span>":"高于锁仓"));
  }
}
function brCalc(){
  var model=$("brModel").value;
  BR_ALL.forEach(function(id){$(id).hidden=BR_FIELDS[model].indexOf(id)<0;});
  var n=+$("brN").value, k=Math.min(+$("brK").value,n); $("brK").max=n; if(+$("brK").value>n)$("brK").value=n;
  $("brNV").textContent=n; $("brKV").textContent=k+" / "+n; $("brWV").textContent=$("brW").value; $("brPV").textContent=$("brP").value+"%";
  var P={tvl:+$("brTvl").value, bribe:+$("brBribe").value, n:n, stake:+$("brStake").value, src:+$("brSrc").value, bug:+$("brBug").value, p:+$("brP").value/100};
  var cur = model==="lc"?0.34:(model==="opt"?+$("brW").value:k);
  var cost=brCostAt(model,cur,P), isOpt=model==="opt";
  var margin=isOpt?(cost>0?P.tvl/cost:Infinity):cost/P.tvl;
  $("brCost").innerHTML=(isOpt?"期望损失 ":"")+"$"+fmt(cost,1)+"M"+(isOpt?"":"<br><small>"+(model==="lc"?"攻陷 1/3 来源链质押":"攻陷 "+cur+" 个签名者")+"</small>");
  $("brMargin").textContent=isOpt?"—":(isFinite(margin)?margin.toFixed(2)+"×":"∞");
  var bad = isOpt ? cost>P.tvl*0.05 : margin<1;
  $("brCost").className="readout"+(bad?" bad":"");
  $("brVerdict").textContent= isOpt ? (bad?"活性风险高":"活性风险可控") : (margin<1?"偷它是赚的":(margin<3?"边际太薄":"成本高于收益"));
  $("brVerdict").className="readout"+(bad?" bad":(isOpt||margin>=3?" good":""));
  $("brFigT").textContent= model==="lc"?"攻击成本随需攻陷的来源链质押比例变化":(isOpt?"期望损失随诚实观察者数变化":"攻击成本随阈值 k 变化");
  var msgs={
    msig:"多签桥的成本就是 k × 单个签名者的代价。注意这里假设 k 把钥匙在 k 个互不相干的人手里；现实中常常是同一家公司的几台机器。",
    pos:"有质押的验证者集多了一项「被罚没的质押」，所以攻击者要么出钱收买、要么承担质押损失——两者之和才是成本。KelpDAO 的案例说明还有第三条路：不收买，直接污染节点。",
    lc:"轻客户端桥的成本等于攻陷来源链共识的成本——通常大到不可行。但它有一个零成本的后门：验证代码的 bug。把上面的开关拨到「是」，就是 2022 年 BSC Token Hub 的情形。",
    opt:"乐观桥不谈「攻击成本」，谈的是「所有诚实观察者同时失效的概率」。m 每加 1，这个概率就乘一次 p——所以它对观察者数量极其敏感，而对挑战期长度的依赖是通过 p 间接体现的。"
  };
  $("brMsg").textContent=msgs[model];
  brDraw(model,P,cur);
}
if($("brModel")){
  ["brModel","brTvl","brBribe","brN","brK","brStake","brSrc","brBug","brW","brP"].forEach(function(id){$(id).addEventListener("input",brCalc);$(id).addEventListener("change",brCalc);});
  charts.push(brCalc); brCalc();
  hookHover($("brCanvas"),$("tip_brCanvas"),function(x){
    var G=GEO.br; if(!G) return;
    if(x==null){ if(HOV.br!=null){HOV.br=null;brCalc();} return; }
    var v=G.xmin+(x-G.l)/G.iw*(G.xmax-G.xmin);
    if(G.model!=="lc") v=Math.round(v); else v=Math.round(v*100)/100;
    if(v!==HOV.br){HOV.br=v;brCalc();}
  });
}

/* ---------- 实验 13 EIP-7702 委托 ---------- */
var DG={signed:false,revoked:false,nonce:17,inSum:0,keep:0,lost:0};
var DG_ADDR={wallet:"0x4D5e…A7c1（某钱包 · Smart Account v1，源码已验证）",sweeper:"0x9F1e…c07d（无标签 · 3 小时前部署 · 源码未验证）"};
function dgTuple(){
  var t=$("dgTarget").value, chain=$("dgChain").value, bad=t==="sweeper";
  var rows=[["chain_id",chain+(chain==="0"?"　← 在所有链上都生效":""),chain==="0"],
            ["address",DG_ADDR[t],bad],
            ["nonce",String(DG.nonce),false],
            ["y_parity, r, s","（签名本体，由你的私钥生成）",false]];
  $("dgTuple").innerHTML=rows.map(function(r){return '<div class="dlg-row'+(r[2]?" bad":"")+'"><span class="k">'+r[0]+'</span><span class="v">'+r[1]+'</span></div>';}).join("");
}
function dgStat(){
  $("dgIn").textContent=fmt(DG.inSum,0)+" USDT"; $("dgKeep").textContent=fmt(DG.keep,0)+" USDT"; $("dgLost").textContent=fmt(DG.lost,0)+" USDT";
  $("dgLost").className="readout"+(DG.lost>0?" bad":""); $("dgKeep").className="readout"+(DG.keep>0&&DG.lost===0?" good":"");
}
function dgRender(){
  dgTuple();
  var t=$("dgTarget").value, bad=t==="sweeper";
  if(!DG.signed) $("dgCode").innerHTML="（空）—— 普通地址没有代码";
  else if(DG.revoked) $("dgCode").innerHTML="（空）—— 已撤销，恢复为普通地址";
  else $("dgCode").innerHTML="0x<b>ef0100</b>"+(bad?"9f1e…c07d":"4d5e…a7c1")+"<br><small>23 字节：前缀 ef0100 + 委托目标地址。此后任何人调用你的地址，跑的都是那份代码</small>";
  dgStat();
  $("dgMsg").innerHTML = !DG.signed ? "现在你还是一个普通地址。注意左边那份元组<b>不是交易</b>——签它不花 gas、不会出现在交易记录里，这是它和第 09 章 Permit 钓鱼最大的不同。"
    : DG.revoked ? "撤销成功：你用当前 nonce 签了一份指向零地址的授权，代码被清空。<b>但撤销之前自动转走的钱不会回来。</b>"+(($("dgChain").value==="0")?"另外，当初的授权 chain_id 是 0——这次撤销只对当前这条链有效，其他链上要分别再撤。":"")
    : (bad ? "<b style='color:var(--danger)'>你的地址现在是攻击者合约的壳。</b>再点「模拟收到转账」看钱去哪了——你不需要再签任何东西，它自己会走。" : "你的地址挂上了钱包官方的智能账户代码：收到的钱还是你的，只是多了批量操作和代付 gas 的能力。这才是 7702 的本意。");
}
function dgLog(cls,txt){ logLine($("dgLog"),cls,txt); }
if($("dgTarget")){
  dgRender();
  ["dgTarget","dgChain"].forEach(function(id){$(id).addEventListener("change",function(){ if(DG.signed){ dgLog("d","（已签署的授权不会因为你换了选项而改变；要换目标请先重置）"); } dgRender(); });});
  $("dgSign").addEventListener("click",function(){
    if(DG.signed&&!DG.revoked){dgLog("d","已经签过了。");return;}
    DG.signed=true; DG.revoked=false; DG.nonce++;
    var bad=$("dgTarget").value==="sweeper";
    dgLog(bad?"a":"o","你签了授权元组 → 对方把它放进一笔 0x04 交易并代付 gas 提交 → 你的地址写入代码 0xef0100‖"+(bad?"9f1e…c07d":"4d5e…a7c1"));
    dgRender();
  });
  $("dgRecv").addEventListener("click",function(){
    var amt=500; DG.inSum+=amt;
    var bad=$("dgTarget").value==="sweeper";
    if(DG.signed&&!DG.revoked&&bad){ DG.lost+=amt; dgLog("a","收到 500 USDT → 你地址上的代码被触发 → <b>500 USDT 自动转到 0x9F1e…c07d</b>（你没有签任何东西）"); }
    else { DG.keep+=amt; dgLog("o","收到 500 USDT → 留在你的地址里"); }
    dgRender();
  });
  $("dgRevoke").addEventListener("click",function(){
    if(!DG.signed||DG.revoked){dgLog("d","当前没有生效的委托。");return;}
    DG.revoked=true; DG.nonce++;
    dgLog("i","你用 nonce "+(DG.nonce-1)+" 签了一份 address = 0x000…000 的授权 → 提交 → 地址上的代码被清空");
    dgRender();
  });
  $("dgReset").addEventListener("click",function(){ DG={signed:false,revoked:false,nonce:17,inSum:0,keep:0,lost:0}; $("dgLog").innerHTML=""; dgRender(); });
}

/* ---------- 实验 14 blob 费市场 ---------- */
var BLOB_GAS=131072;
var BF_PRESETS={d:{t:3,m:6,f:3338477},p:{t:6,m:9,f:5007716},"1":{t:10,m:15,f:8346193},"2":{t:14,m:21,f:11684671},"3":{t:18,m:27,f:15023149}};
var bfSeries=null;
function bfSim(){
  var pr=BF_PRESETS[$("bfPreset").value], demand=+$("bfDemand").value, eth=+$("bfEth").value;
  $("bfDemandV").textContent=demand+"（目标 "+pr.t+"，上限 "+pr.m+"）";
  var r=lcg(20260822), excess=0, fees=[], used=[];
  for(var i=0;i<400;i++){
    var u=Math.round(demand+LAB.gaussFrom(r)*Math.max(1,demand*0.35)); u=Math.max(0,Math.min(pr.m,u));
    excess=Math.max(0,excess+u*BLOB_GAS-pr.t*BLOB_GAS);
    fees.push(Math.exp(excess/pr.f));   /* wei */
    used.push(u);
  }
  bfSeries={fees:fees,used:used,pr:pr,eth:eth};
  var last=fees[fees.length-1], gwei=last/1e9, blobEth=last*BLOB_GAS/1e18, blobUsd=blobEth*eth;
  $("bfFee").innerHTML=(gwei<1e-6?fmt(last,0)+" wei":fmt(gwei,gwei<1?4:2)+" gwei");
  $("bfBlob").innerHTML=(blobUsd<0.01?"$"+blobUsd.toExponential(2):"$"+fmt(blobUsd,blobUsd<1?4:2))+"<br><small>"+blobEth.toExponential(2)+" ETH</small>";
  var perTx=blobUsd/2000;
  $("bfTx").innerHTML=perTx<0.0001?"≈ $0":"$"+fmt(perTx,perTx<0.01?5:3);
  $("bfFee").className="readout"+(gwei>1?" bad":(last<=1?" good":""));
  $("bfMsg").innerHTML= demand<pr.t*0.9 ? "需求低于目标：超额量归零，价格贴在 1 wei 的地板上——一个 blob 的数据费约 "+(BLOB_GAS/1e18*eth).toExponential(1)+" 美元，可以忽略。这是 2026 年 8 月主网的状态。"
    : demand<=pr.t*1.1 ? "需求在目标附近：价格随机游走，时涨时跌。这是协议设计的「理想态」——费率刚好让需求停在目标位。"
    : "需求持续高于目标："+fmt((demand-pr.t)*BLOB_GAS/pr.f*100,1)+"% 每块的复利。400 块（约 80 分钟）后单价已经涨到 "+fmt(gwei,2)+" gwei——L2 会被迫减少提交频率，需求回落到目标位，这就是机制想要的结果。";
  bfDraw();
}
function bfDraw(){
  var cv=$("bfCanvas"); if(!cv||!bfSeries) return;
  var S=bfSeries, g=base(cv,{l:54,r:40,t:12,b:26}), c=g.c, n=S.fees.length;
  var lg=S.fees.map(function(f){return Math.log10(Math.max(f,1)/1e9);}); /* log10 gwei */
  var ymin=-9.5, ymax=Math.max(2,Math.ceil(Math.max.apply(null,lg))+0.5);
  function X(i){return g.pad.l+i/(n-1)*g.iw;}
  function Y(v){return g.pad.t+g.ih-(v-ymin)/(ymax-ymin)*g.ih;}
  function Y2(u){return g.pad.t+g.ih-u/S.pr.m*g.ih;}
  gridY(g,4);
  var ticks=[];for(var i=0;i<=4;i++){var v=ymin+(ymax-ymin)*i/4;ticks.push({v:v,y:Y(v)});}
  yLab(g,ticks,function(v){return v<-6?"1 wei":(v<0?"1e"+Math.round(v):("1e"+Math.round(v)));});
  xLab(g,[0,100,200,300,399].map(function(i){return {v:i,x:X(i)};}),function(v){return "块 "+v;});
  /* 右轴：当块 blob 数 */
  c.fillStyle=tok("--s2");c.globalAlpha=.35;
  for(i=0;i<n;i++){var bw=Math.max(1,g.iw/n);c.fillRect(X(i)-bw/2,Y2(S.used[i]),bw,g.pad.t+g.ih-Y2(S.used[i]));}
  c.globalAlpha=1;
  c.strokeStyle=tok("--text-3");c.setLineDash([3,3]);c.beginPath();c.moveTo(g.pad.l,Y2(S.pr.t));c.lineTo(g.pad.l+g.iw,Y2(S.pr.t));c.stroke();c.setLineDash([]);
  c.fillStyle=tok("--text-3");c.font='500 9px '+tok("--font-mono");c.textAlign="left";
  c.fillText("目标 "+S.pr.t,g.pad.l+g.iw+4,Y2(S.pr.t)+3);c.fillText("上限 "+S.pr.m,g.pad.l+g.iw+4,Y2(S.pr.m)+9);
  c.strokeStyle=tok("--s1");c.lineWidth=2;c.beginPath();
  for(i=0;i<n;i++){ if(i===0)c.moveTo(X(i),Y(lg[i])); else c.lineTo(X(i),Y(lg[i])); }c.stroke();
  GEO.bf={l:g.pad.l,iw:g.iw,n:n};
  if(HOV.bf!=null){
    var hi=Math.max(0,Math.min(n-1,HOV.bf)), f=S.fees[hi], gw=f/1e9;
    xhair(g,X(hi)); dot(g,X(hi),Y(lg[hi]),"--s1");
    placeTip($("tip_bfCanvas"),cv,X(hi),"块 <b>"+hi+"</b>　本块 blob <b>"+S.used[hi]+"</b> / 目标 "+S.pr.t+"<br>单价 <b>"+(gw<1e-6?fmt(f,0)+" wei":fmt(gw,gw<1?4:2)+" gwei")+"</b><br>一个 blob ≈ $"+fmt(f*BLOB_GAS/1e18*S.eth,4));
  }
}
if($("bfPreset")){
  $("bfPreset").addEventListener("change",function(){ var pr=BF_PRESETS[$("bfPreset").value]; $("bfDemand").max=pr.m; if(+$("bfDemand").value>pr.m)$("bfDemand").value=pr.m; bfSim(); });
  ["bfDemand","bfEth"].forEach(function(id){$(id).addEventListener("input",bfSim);});
  charts.push(bfDraw); bfSim();
  hookHover($("bfCanvas"),$("tip_bfCanvas"),function(x){
    var G=GEO.bf; if(!G) return;
    if(x==null){ if(HOV.bf!=null){HOV.bf=null;bfDraw();} return; }
    var i=Math.round((x-G.l)/G.iw*(G.n-1));
    if(i!==HOV.bf){HOV.bf=i;bfDraw();}
  });
}

/* ---------- 实验 15 色盲验证者 ---------- */
var ZK={rounds:[],failed:false};
var zkRand=lcg(7702);
function zkRound(){
  if(ZK.failed) return;
  var swap=zkRand()<0.5;                       /* 验证者的随机挑战 */
  var honest=$("zkMode").value==="honest";
  var answer= honest ? swap : (zkRand()<0.5);  /* 作弊者只能猜 */
  var ok=answer===swap;
  ZK.rounds.push(ok); if(!ok) ZK.failed=true;
  /* 球的左右随挑战变化，给验证者看——它看到的只是两个一样的灰球 */
  $("zkBalls").innerHTML='<span class="zk-ball" style="background:'+(swap?"var(--ok)":"var(--danger)")+'"></span>左　<span class="zk-ball" style="background:'+(swap?"var(--danger)":"var(--ok)")+'"></span>右　<small style="font-size:.7rem;color:var(--text-3)">（上帝视角；验证者看到的是两个灰球）</small>';
}
function zkDraw(){
  var cv=$("zkCanvas"); if(!cv) return;
  var g=base(cv,{l:54,r:12,t:12,b:26}), c=g.c, N=40;
  function X(i){return g.pad.l+i/N*g.iw;}
  function Y(l){return g.pad.t+(-l)/12*g.ih;}  /* l = log10(p)，0 … −12 */
  gridY(g,4);
  yLab(g,[0,-3,-6,-9,-12].map(function(l){return {v:l,y:Y(l)};}),function(l){return l===0?"100%":"1e"+l;});
  xLab(g,[0,10,20,30,40].map(function(i){return {v:i,x:X(i)};}),function(v){return v+" 轮";});
  c.strokeStyle=tok("--s1");c.lineWidth=2;c.beginPath();
  for(var i=0;i<=N;i++){var l=-i*Math.log10(2); if(i===0)c.moveTo(X(i),Y(l)); else c.lineTo(X(i),Y(l));}c.stroke();
  var k=ZK.rounds.filter(function(x){return x;}).length;
  dot(g,X(Math.min(k,N)),Y(-Math.min(k,N)*Math.log10(2)),ZK.failed?"--danger":"--s2");
  GEO.zk={l:g.pad.l,iw:g.iw,N:N};
  if(HOV.zk!=null){
    var h=Math.max(0,Math.min(N,HOV.zk)), p=Math.pow(2,-h);
    xhair(g,X(h)); dot(g,X(h),Y(-h*Math.log10(2)),"--text-3");
    placeTip($("tip_zkCanvas"),cv,X(h),"通过 <b>"+h+"</b> 轮<br>作弊者蒙混到此的概率 <b>"+(h<10?(p*100).toFixed(h<4?1:3)+"%":"1 / "+fmt(Math.pow(2,h),0))+"</b>");
  }
}
function zkRender(){
  var box=$("zkRounds"); box.innerHTML=ZK.rounds.map(function(ok,i){return '<span class="zk-r '+(ok?"ok":"bad")+'" title="第 '+(i+1)+' 轮">'+(ok?"✓":"✗")+'</span>';}).join("");
  var k=ZK.rounds.filter(function(x){return x;}).length;
  $("zkN").textContent=k;
  var p=Math.pow(2,-k);
  $("zkP").textContent= k===0?"100%":(k<10?(p*100).toFixed(k<4?1:3)+"%":"1 / "+fmt(Math.pow(2,k),0));
  $("zkP").className="readout"+(k>=20?" good":"");
  $("zkMsg").innerHTML= ZK.failed ? "<b style='color:var(--danger)'>第 "+ZK.rounds.length+" 轮答错——作弊者暴露了。</b>注意它之前能连对 "+(ZK.rounds.length-1)+" 轮纯属运气；可靠性说的就是这种运气的上限。"
    : (k===0?"还没开始。选好证明者，点「问一轮」。":(k<20?"已通过 "+k+" 轮。"+($("zkMode").value==="cheat"?"作弊者还在蒙——它能走到这里的概率只有 "+(p*100).toFixed(2)+"%。":"诚实证明者每轮必过，这是完备性。"):"20 轮全过：验证者有 99.9999% 的把握——而它对颜色的了解仍然是零。"));
  zkDraw();
}
function zkFS(){
  var h=sha256($("zkCommit").value), bits="";
  for(var i=0;i<8;i++){ bits+=("0000"+parseInt(h[i],16).toString(2)).slice(-4); }
  $("zkFS").innerHTML=bits.split("").map(function(b){return b==="1"?"<b style='color:var(--accent)'>换</b>":"<span style='color:var(--text-3)'>留</span>";}).join(" ")+"<br><small>sha256 = "+h.slice(0,16)+"…　证明者改一个字，32 个挑战全变</small>";
}
if($("zkMode")){
  $("zkOne").addEventListener("click",function(){zkRound();zkRender();});
  $("zkTen").addEventListener("click",function(){for(var i=0;i<10;i++)zkRound();zkRender();});
  $("zkReset").addEventListener("click",function(){ZK={rounds:[],failed:false};zkRender();});
  $("zkMode").addEventListener("change",function(){ZK={rounds:[],failed:false};zkRender();});
  $("zkCommit").addEventListener("input",zkFS);
  charts.push(zkDraw); zkRender(); zkFS();
  hookHover($("zkCanvas"),$("tip_zkCanvas"),function(x){
    var G=GEO.zk; if(!G) return;
    if(x==null){ if(HOV.zk!=null){HOV.zk=null;zkDraw();} return; }
    var i=Math.round((x-G.l)/G.iw*G.N);
    if(i!==HOV.zk){HOV.zk=i;zkDraw();}
  });
}

})();
