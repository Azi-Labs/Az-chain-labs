/* ==== 数据注入点 ================================================
   本地脚本 build_dashboard.py 会把下面这一行整体替换成真实数据。
   格式： var DATA = {meta:{...}, days:[...], o:[],h:[],l:[],c:[],v:[],
                     fgi:[], stable:[], btcMcap:[], dom:[]};
   ============================================================== */
var DATA = null;
/* ==== 数据注入点结束 ============================================ */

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

/* ---------- 演示数据（固定种子，可复现） ---------- */
function lcg(seed){var s=seed>>>0;return function(){s=(s*1664525+1013904223)>>>0;return s/4294967296;};}
function gauss(r){var u=Math.max(r(),1e-12),v=r();return Math.sqrt(-2*Math.log(u))*Math.cos(2*Math.PI*v);}
function makeDemo(){
  var r=lcg(20260820), N=1400;
  var regimes=[], t=0;
  while(t<N){
    var len=Math.floor(60+r()*220), kind=r();
    var mu,sg;
    if(kind<0.34){mu=0.0022;sg=0.030;}       /* 牛 */
    else if(kind<0.62){mu=-0.0020;sg=0.036;} /* 熊 */
    else {mu=0.0002;sg=0.021;}               /* 震荡 */
    regimes.push({s:t,e:Math.min(t+len,N),mu:mu,sg:sg}); t+=len;
  }
  var days=[],o=[],h=[],l=[],c=[],v=[],fgi=[],stable=[],btcM=[],dom=[];
  var px=21000, st=95e9, dm=48;
  var base=new Date(Date.UTC(2026,7,20)-(N-1)*86400000);
  for(var i=0;i<N;i++){
    var rg=regimes.find(function(x){return i>=x.s&&i<x.e;})||regimes[regimes.length-1];
    var ret=rg.mu+gauss(r)*rg.sg;
    if(r()<0.012) ret+=gauss(r)*rg.sg*3.2;  /* 肥尾 */
    var prev=px; px=Math.max(px*Math.exp(ret),500);
    var hi=Math.max(prev,px)*(1+Math.abs(gauss(r))*0.011);
    var lo=Math.min(prev,px)*(1-Math.abs(gauss(r))*0.011);
    var d=new Date(base.getTime()+i*86400000);
    days.push(d.toISOString().slice(0,10));
    o.push(prev);h.push(hi);l.push(lo);c.push(px);
    v.push(Math.round((1.6e10+Math.abs(ret)*2.4e11)*(0.6+r()*0.9)));
    /* FGI：动量 + 波动 + 噪声，再压到 5–95（真实指数同样含价格成分） */
    var mom=i>29?(px/c[i-30]-1):0;
    var f=50+mom*150-Math.abs(ret)*260+gauss(r)*7;
    fgi.push(Math.max(5,Math.min(95,Math.round(f))));
    st=st*(1+0.00045+gauss(r)*0.006); stable.push(st);
    btcM.push(px*19.9e6);
    dm=Math.max(38,Math.min(64,dm+gauss(r)*0.28)); dom.push(dm);
  }
  return {meta:{mode:"demo",source:"内置演示数据（固定种子生成）",generated:days[N-1]},
          days:days,o:o,h:h,l:l,c:c,v:v,fgi:fgi,stable:stable,btcMcap:btcM,dom:dom};
}
if(!DATA) DATA=makeDemo();
var D=DATA, N=D.c.length;

/* ---------- 指标 ---------- */
function sma(a,n){var out=new Array(a.length).fill(null),s=0;
  for(var i=0;i<a.length;i++){s+=a[i];if(i>=n)s-=a[i-n];if(i>=n-1)out[i]=s/n;}return out;}
function ema(a,n){var out=new Array(a.length).fill(null),k=2/(n+1),p=null;
  for(var i=0;i<a.length;i++){p=(p==null)?a[i]:a[i]*k+p*(1-k);if(i>=n-1)out[i]=p;}return out;}
function stdev(a,n){var out=new Array(a.length).fill(null);
  for(var i=n-1;i<a.length;i++){var m=0;for(var j=i-n+1;j<=i;j++)m+=a[j];m/=n;
    var s=0;for(j=i-n+1;j<=i;j++){var d=a[j]-m;s+=d*d;}out[i]=Math.sqrt(s/n);}return out;}
function rsi(a,n){
  var out=new Array(a.length).fill(null),ag=0,al=0;
  for(var i=1;i<a.length;i++){
    var ch=a[i]-a[i-1], g=Math.max(ch,0), ls=Math.max(-ch,0);
    if(i<=n){ag+=g/n;al+=ls/n;if(i===n)out[i]=al===0?100:100-100/(1+ag/al);}
    else{ag=(ag*(n-1)+g)/n;al=(al*(n-1)+ls)/n;out[i]=al===0?100:100-100/(1+ag/al);}
  }return out;}
function macd(a){
  var f=ema(a,12),s=ema(a,26),m=a.map(function(_,i){return (f[i]!=null&&s[i]!=null)?f[i]-s[i]:null;});
  var valid=m.map(function(x){return x==null?0:x;});
  var sig=ema(valid,9).map(function(x,i){return m[i]==null?null:x;});
  return {m:m,s:sig,h:m.map(function(x,i){return (x==null||sig[i]==null)?null:x-sig[i];})};
}
function realizedVol(c,n){
  var lr=c.map(function(x,i){return i?Math.log(x/c[i-1]):0;});
  var sd=stdev(lr,n);
  return sd.map(function(x){return x==null?null:x*Math.sqrt(365)*100;});
}

/* ---------- 统计 ---------- */
function rank(a){
  var idx=a.map(function(v,i){return [v,i];}).sort(function(x,y){return x[0]-y[0];});
  var r=new Array(a.length);
  for(var i=0;i<idx.length;){
    var j=i;while(j+1<idx.length&&idx[j+1][0]===idx[i][0])j++;
    var avg=(i+j)/2+1;
    for(var k=i;k<=j;k++) r[idx[k][1]]=avg;
    i=j+1;
  }return r;}
function spearman(x,y){
  if(x.length<3) return null;
  var rx=rank(x),ry=rank(y),n=x.length;
  var mx=0,my=0;for(var i=0;i<n;i++){mx+=rx[i];my+=ry[i];}mx/=n;my/=n;
  var sn=0,dx=0,dy=0;
  for(i=0;i<n;i++){var a=rx[i]-mx,b=ry[i]-my;sn+=a*b;dx+=a*a;dy+=b*b;}
  if(dx===0||dy===0) return null;
  return sn/Math.sqrt(dx*dy);}
function tstat(r,n){ if(r==null||n<4) return null; var d=1-r*r; if(d<=1e-12) return null;
  return r*Math.sqrt((n-2)/d);}

var HOR=30;
var fwd=D.c.map(function(_,i){return (i+HOR<N)?(D.c[i+HOR]/D.c[i]-1):null;});
var stableRatio=D.stable.map(function(s,i){return s/D.btcMcap[i]*100;});
var FACTORS=[
 {key:"fgi",name:"恐惧贪婪指数",color:"--s1",vals:D.fgi},
 {key:"sr",name:"稳定币 / BTC 市值",color:"--s2",vals:stableRatio},
 {key:"dev",name:"200 日均线偏离",color:"--s3",vals:null}
];


/* xLabels 依赖本页的 D.days，所以留在页面里 */
function xLabels(g,idxs,X){
  g.c.fillStyle=tok("--text-3");g.c.font='500 9px '+tok("--font-mono");g.c.textAlign="center";
  idxs.forEach(function(i){g.c.fillText(D.days[i].slice(2,7),X(i),g.h-6);});
}

/* ---------- 视图状态 ---------- */
var VIEW=Math.min(N,420), V0=N-VIEW;
var P={ma1:20,ma2:200,boll:20,sig:2.0,rsi:14,look:180};
var overlay="none", sampMode="daily", btSplit="all";
var hoverMain=null,hoverRsi=null,hoverMacd=null,hoverIc=null,hoverEq=null;

var MA200=sma(D.c,200);
var DEV200=D.c.map(function(x,i){return MA200[i]==null?null:(x/MA200[i]-1)*100;});
FACTORS[2].vals=DEV200;
var VOL30=realizedVol(D.c,30);

/* ---------- 主图：K线 + 叠加 ---------- */
function drawMain(){
  var cv=$("cMain"); if(!cv) return;
  var g=base(cv,{l:52,r:10,t:10,b:34});
  var volH=42, priceH=g.ih-volH-6;
  var lo=Infinity,hi=-Infinity;
  for(var i=V0;i<N;i++){lo=Math.min(lo,D.l[i]);hi=Math.max(hi,D.h[i]);}
  var ma1=sma(D.c,P.ma1), ma2=sma(D.c,P.ma2), mb=sma(D.c,P.boll), sd=stdev(D.c,P.boll);
  if(overlay==="ma"){for(i=V0;i<N;i++){if(ma1[i]!=null){lo=Math.min(lo,ma1[i]);hi=Math.max(hi,ma1[i]);}if(ma2[i]!=null){lo=Math.min(lo,ma2[i]);hi=Math.max(hi,ma2[i]);}}}
  if(overlay==="boll"){for(i=V0;i<N;i++){if(mb[i]!=null){lo=Math.min(lo,mb[i]-sd[i]*P.sig);hi=Math.max(hi,mb[i]+sd[i]*P.sig);}}}
  var padv=(hi-lo)*0.06; lo-=padv; hi+=padv;
  var vmax=0; for(i=V0;i<N;i++) vmax=Math.max(vmax,D.v[i]);
  function X(i){return g.pad.l+(i-V0+0.5)/VIEW*g.iw;}
  function Y(v){return g.pad.t+priceH-(v-lo)/(hi-lo)*priceH;}
  function VY(v){return g.pad.t+g.ih-(v/vmax)*volH;}
  gridY({c:g.c,pad:g.pad,iw:g.iw,ih:priceH},4);
  var yl=[];for(i=0;i<=4;i++){var vv=hi-(hi-lo)*i/4;yl.push({v:vv,y:g.pad.t+priceH*i/4});}
  yLabels(g,yl,function(v){return v>=1000?Math.round(v/1000)+"k":v.toFixed(0);});
  var bw=Math.max(1,g.iw/VIEW*0.62);
  for(i=V0;i<N;i++){
    var up=D.c[i]>=D.o[i], col=up?tok("--ok"):tok("--danger");
    g.c.strokeStyle=col;g.c.fillStyle=col;g.c.lineWidth=1;
    var x=X(i);
    g.c.beginPath();g.c.moveTo(x,Y(D.h[i]));g.c.lineTo(x,Y(D.l[i]));g.c.stroke();
    var yo=Y(D.o[i]),yc=Y(D.c[i]);
    g.c.fillRect(x-bw/2,Math.min(yo,yc),bw,Math.max(1,Math.abs(yc-yo)));
    g.c.globalAlpha=.32;g.c.fillRect(x-bw/2,VY(D.v[i]),bw,g.pad.t+g.ih-VY(D.v[i]));g.c.globalAlpha=1;
  }
  function line(arr,color,w,alpha){
    g.c.strokeStyle=color;g.c.lineWidth=w||2;g.c.globalAlpha=alpha||1;g.c.beginPath();var st=false;
    for(var i=V0;i<N;i++){if(arr[i]==null){st=false;continue;}
      if(!st){g.c.moveTo(X(i),Y(arr[i]));st=true;}else g.c.lineTo(X(i),Y(arr[i]));}
    g.c.stroke();g.c.globalAlpha=1;
  }
  var leg="";
  if(overlay==="ma"){
    line(ma1,tok("--s1"),2);line(ma2,tok("--s3"),2);
    leg='<span><i style="background:var(--s1)"></i>MA'+P.ma1+'</span><span><i style="background:var(--s3)"></i>MA'+P.ma2+'</span>';
  }else if(overlay==="boll"){
    var up2=mb.map(function(m,i){return m==null?null:m+sd[i]*P.sig;});
    var dn2=mb.map(function(m,i){return m==null?null:m-sd[i]*P.sig;});
    line(up2,tok("--s2"),1.5,.85);line(dn2,tok("--s2"),1.5,.85);line(mb,tok("--s1"),2);
    leg='<span><i style="background:var(--s1)"></i>中轨 SMA'+P.boll+'</span><span><i style="background:var(--s2)"></i>±'+P.sig.toFixed(1)+'σ</span>';
  }
  leg+='<span><i style="background:var(--ok)"></i>收涨</span><span><i style="background:var(--danger)"></i>收跌</span><span><i style="background:var(--text-3)"></i>成交量</span>';
  $("mainLegend").innerHTML=leg;
  var xi=[];for(i=0;i<5;i++)xi.push(V0+Math.round((VIEW-1)*i/4));
  xLabels(g,xi,X);
  if(hoverMain!=null&&hoverMain>=V0&&hoverMain<N){
    crosshair(g,X(hoverMain));
    var i2=hoverMain, ch=(D.c[i2]/D.o[i2]-1)*100;
    var html="<b>"+D.days[i2]+"</b><br>开 "+fmt(D.o[i2])+"　高 "+fmt(D.h[i2])+"<br>低 "+fmt(D.l[i2])+"　收 <b>"+fmt(D.c[i2])+"</b><br><span class='"+(ch>=0?"up":"down")+"'>"+pct(ch)+"</span>　量 "+(D.v[i2]/1e9).toFixed(1)+"B";
    if(overlay==="ma"&&ma1[i2]!=null) html+="<br>MA"+P.ma1+" "+fmt(ma1[i2])+(ma2[i2]!=null?"　MA"+P.ma2+" "+fmt(ma2[i2]):"");
    if(overlay==="boll"&&mb[i2]!=null) html+="<br>中轨 "+fmt(mb[i2])+"　带宽 "+fmt(sd[i2]*P.sig*2);
    placeTip($("tipMain"),cv,X(hoverMain),html);
  }
}
hookHover($("cMain"),$("tipMain"),function(x){
  if(x==null){ if(hoverMain!==null){hoverMain=null;drawMain();} return; }
  var cv=$("cMain"),pad=52,iw=cv.clientWidth-pad-10;
  var i=V0+Math.round((x-pad)/iw*VIEW-0.5);
  i=Math.max(V0,Math.min(N-1,i));
  if(i!==hoverMain){hoverMain=i;drawMain();}
});

/* ---------- RSI ---------- */
function drawRsi(){
  var cv=$("cRsi");if(!cv)return;
  var g=base(cv,{l:34,r:10,t:10,b:24});
  var r=rsi(D.c,P.rsi);
  function X(i){return g.pad.l+(i-V0+0.5)/VIEW*g.iw;}
  function Y(v){return g.pad.t+g.ih-(v/100)*g.ih;}
  gridY(g,4);
  yLabels(g,[{v:100,y:Y(100)},{v:70,y:Y(70)},{v:50,y:Y(50)},{v:30,y:Y(30)},{v:0,y:Y(0)}],function(v){return v.toFixed(0);});
  g.c.strokeStyle=tok("--text-3");g.c.globalAlpha=.6;g.c.setLineDash([4,3]);g.c.lineWidth=1;
  [70,30].forEach(function(v){g.c.beginPath();g.c.moveTo(g.pad.l,Y(v));g.c.lineTo(g.pad.l+g.iw,Y(v));g.c.stroke();});
  g.c.setLineDash([]);g.c.globalAlpha=1;
  g.c.strokeStyle=tok("--s1");g.c.lineWidth=2;g.c.beginPath();var st=false;
  for(var i=V0;i<N;i++){if(r[i]==null){st=false;continue;}
    if(!st){g.c.moveTo(X(i),Y(r[i]));st=true;}else g.c.lineTo(X(i),Y(r[i]));}
  g.c.stroke();
  var xi=[];for(i=0;i<4;i++)xi.push(V0+Math.round((VIEW-1)*i/3));
  xLabels(g,xi,X);
  var ob=0,os=0;for(i=V0;i<N;i++){if(r[i]>70)ob++;if(r[i]!=null&&r[i]<30)os++;}
  $("rsiChip").textContent="周期 "+P.rsi+" · 超买 "+ob+" 天 / 超卖 "+os+" 天";
  var last=r[N-1];
  if(hoverRsi!=null&&r[hoverRsi]!=null){
    crosshair(g,X(hoverRsi));
    placeTip($("tipRsi"),cv,X(hoverRsi),"<b>"+D.days[hoverRsi]+"</b><br>RSI("+P.rsi+") <b>"+r[hoverRsi].toFixed(1)+"</b>");
  }
  return last;
}
hookHover($("cRsi"),$("tipRsi"),function(x){
  if(x==null){ if(hoverRsi!==null){hoverRsi=null;drawRsi();} return; }
  var cv=$("cRsi"),pad=34,iw=cv.clientWidth-pad-10;
  var i=Math.max(V0,Math.min(N-1,V0+Math.round((x-pad)/iw*VIEW-0.5)));
  if(i!==hoverRsi){hoverRsi=i;drawRsi();}
});

/* ---------- MACD ---------- */
function drawMacd(){
  var cv=$("cMacd");if(!cv)return;
  var g=base(cv,{l:40,r:10,t:10,b:24});
  var M=macd(D.c);
  var lo=0,hi=0;
  for(var i=V0;i<N;i++){[M.m[i],M.s[i],M.h[i]].forEach(function(v){if(v!=null){lo=Math.min(lo,v);hi=Math.max(hi,v);}});}
  var pd=(hi-lo)*0.1;lo-=pd;hi+=pd;
  function X(i){return g.pad.l+(i-V0+0.5)/VIEW*g.iw;}
  function Y(v){return g.pad.t+g.ih-(v-lo)/(hi-lo)*g.ih;}
  gridY(g,4);
  var yl=[];for(i=0;i<=4;i++){var vv=hi-(hi-lo)*i/4;yl.push({v:vv,y:g.pad.t+g.ih*i/4});}
  yLabels(g,yl,function(v){return Math.abs(v)>=1000?(v/1000).toFixed(1)+"k":v.toFixed(0);});
  var bw=Math.max(1,g.iw/VIEW*0.6);
  for(i=V0;i<N;i++){ if(M.h[i]==null)continue;
    g.c.fillStyle=M.h[i]>=0?tok("--ok"):tok("--danger");g.c.globalAlpha=.45;
    var y0=Y(0),y1=Y(M.h[i]);
    g.c.fillRect(X(i)-bw/2,Math.min(y0,y1),bw,Math.max(1,Math.abs(y1-y0)));}
  g.c.globalAlpha=1;
  [[M.m,"--s1"],[M.s,"--s2"]].forEach(function(p){
    g.c.strokeStyle=tok(p[1]);g.c.lineWidth=2;g.c.beginPath();var st=false;
    for(var i=V0;i<N;i++){if(p[0][i]==null){st=false;continue;}
      if(!st){g.c.moveTo(X(i),Y(p[0][i]));st=true;}else g.c.lineTo(X(i),Y(p[0][i]));}
    g.c.stroke();});
  var xi=[];for(i=0;i<4;i++)xi.push(V0+Math.round((VIEW-1)*i/3));
  xLabels(g,xi,X);
  var cross=0;for(i=V0+1;i<N;i++){if(M.h[i]!=null&&M.h[i-1]!=null&&(M.h[i]>0)!==(M.h[i-1]>0))cross++;}
  $("macdChip").textContent="视窗内金叉/死叉共 "+cross+" 次";
  if(hoverMacd!=null&&M.m[hoverMacd]!=null){
    crosshair(g,X(hoverMacd));
    placeTip($("tipMacd"),cv,X(hoverMacd),"<b>"+D.days[hoverMacd]+"</b><br>MACD "+M.m[hoverMacd].toFixed(1)+"<br>信号 "+M.s[hoverMacd].toFixed(1)+"<br>柱 "+M.h[hoverMacd].toFixed(1));
  }
}
hookHover($("cMacd"),$("tipMacd"),function(x){
  if(x==null){ if(hoverMacd!==null){hoverMacd=null;drawMacd();} return; }
  var cv=$("cMacd"),pad=40,iw=cv.clientWidth-pad-10;
  var i=Math.max(V0,Math.min(N-1,V0+Math.round((x-pad)/iw*VIEW-0.5)));
  if(i!==hoverMacd){hoverMacd=i;drawMacd();}
});

/* ---------- 01 指标总览 ---------- */
function renderTiles(){
  var i=N-1, r=rsi(D.c,14), M=macd(D.c);
  var chg=(D.c[i]/D.c[i-1]-1)*100;
  var chg30=(D.c[i]/D.c[i-30]-1)*100;
  var f=D.fgi[i];
  var fLabel=f<25?"极度恐惧":f<45?"恐惧":f<55?"中性":f<75?"贪婪":"极度贪婪";
  var items=[
    {k:"BTC 收盘价",tag:"价格",v:fmt(D.c[i]),u:"USD",
     d:"<span class='"+(chg>=0?"up":"down")+"'>"+pct(chg)+"</span> 当日 · <span class='"+(chg30>=0?"up":"down")+"'>"+pct(chg30)+"</span> 近 30 日",
     n:"它只是最后一笔成交价，不代表你能按这个价成交多少量。"},
    {k:"RSI(14)",tag:"技术",v:r[i]==null?"—":r[i].toFixed(1),u:"",
     d:(r[i]>70?"<span class='chip f'>常规口径的超买区</span>":r[i]<30?"<span class='chip f'>常规口径的超卖区</span>":"<span class='chip'>中性区间</span>"),
     n:"它测不到趋势强度——强趋势里 RSI 能在 70 以上待几个月。"},
    {k:"MACD 柱",tag:"技术",v:M.h[i]==null?"—":M.h[i].toFixed(0),u:"",
     d:(M.h[i]>=0?"<span class='chip g'>快线在信号线上方</span>":"<span class='chip'>快线在信号线下方</span>"),
     n:"它是两条均线之差，按定义永远滞后于价格。"},
    {k:"200 日均线偏离",tag:"结构",v:DEV200[i]==null?"—":pct(DEV200[i],1),u:"",
     d:(DEV200[i]>0?"价格在长期均线<b>上方</b>":"价格在长期均线<b>下方</b>"),
     n:"“偏离多少算极端”没有固定阈值，历史阈值本身在漂移。"},
    {k:"已实现波动率",tag:"风险",v:VOL30[i]==null?"—":VOL30[i].toFixed(1),u:"% 年化",
     d:"基于最近 30 日对数收益",
     n:"它不含方向——高波动既可能是暴涨也可能是暴跌。"},
    {k:"恐惧贪婪指数",tag:"情绪",v:f,u:"/ 100",
     d:"<span class='chip "+(f<45||f>75?"f":"")+"'>"+fLabel+"</span>",
     n:"它本身有相当大一部分成分就是价格的函数，所以和价格高度自相关。"},
    {k:"稳定币 / BTC 市值",tag:"结构",v:stableRatio[i].toFixed(1),u:"%",
     d:"常被解读为“场外弹药”",
     n:"数字分不清这些钱是在等着入场，还是刚从别处撤退出来。"},
    {k:"BTC 主导率",tag:"结构",v:D.dom[i].toFixed(1),u:"%",
     d:"BTC 市值占加密总市值比重",
     n:"分母里包含大量流动性极差的币，市值本身就不可信。"}
  ];
  $("tiles").innerHTML=items.map(function(t){
    return '<div class="tile"><div class="tile-k"><span>'+t.k+'</span><em>'+t.tag+'</em></div>'+
      '<div class="tile-v">'+t.v+(t.u?'<small>'+t.u+'</small>':'')+'</div>'+
      '<div class="tile-d">'+t.d+'</div>'+
      '<div class="tile-d" style="border-top:1px solid var(--border-light);margin-top:.35rem;padding-top:.35rem"><b>它测不到：</b>'+t.n+'</div></div>';
  }).join("");
  $("b1").textContent="截至 "+D.days[i];
  $("pillDate").innerHTML="数据截至 <b>"+D.days[i]+"</b>";
  $("sfRange").textContent=D.days[0]+" → "+D.days[i];
  $("sfN").textContent=N+" 根日 K";
}

/* ---------- 03 小图 ---------- */
var SPARKS={}, sparkHover={};
function sparkPanel(id,title,arr,color,fmtFn,note,bands){
  return '<div class="panel"><div class="panel-h"><span class="panel-t">'+title+'</span>'+
    '<span class="panel-s">'+note+'</span></div><div class="panel-b">'+
    '<div class="chartwrap"><canvas id="'+id+'" height="120"></canvas><div class="tip" id="'+id+'t"></div></div>'+
    '<div class="tile-d" style="margin-top:.4rem"><b>当前</b> '+fmtFn(arr[N-1])+'</div></div></div>';
}
function drawSpark(id,arr,color,bands){
  var cv=$(id);if(!cv)return;
  var g=base(cv,{l:40,r:10,t:8,b:20});
  var lo=Infinity,hi=-Infinity;
  for(var i=V0;i<N;i++){if(arr[i]==null)continue;lo=Math.min(lo,arr[i]);hi=Math.max(hi,arr[i]);}
  if(bands){lo=Math.min(lo,bands[0]);hi=Math.max(hi,bands[1]);}
  var pd=(hi-lo)*0.08||1;lo-=pd;hi+=pd;
  function X(i){return g.pad.l+(i-V0+0.5)/VIEW*g.iw;}
  function Y(v){return g.pad.t+g.ih-(v-lo)/(hi-lo)*g.ih;}
  gridY(g,3);
  var yl=[];for(i=0;i<=3;i++){var vv=hi-(hi-lo)*i/3;yl.push({v:vv,y:g.pad.t+g.ih*i/3});}
  yLabels(g,yl,function(v){return Math.abs(v)>=1000?(v/1000).toFixed(0)+"k":v.toFixed(Math.abs(v)<10?1:0);});
  if(bands){
    g.c.strokeStyle=tok("--text-3");g.c.globalAlpha=.5;g.c.setLineDash([4,3]);
    bands.forEach(function(v){g.c.beginPath();g.c.moveTo(g.pad.l,Y(v));g.c.lineTo(g.pad.l+g.iw,Y(v));g.c.stroke();});
    g.c.setLineDash([]);g.c.globalAlpha=1;
  }
  g.c.strokeStyle=tok(color);g.c.lineWidth=2;g.c.beginPath();var st=false;
  for(i=V0;i<N;i++){if(arr[i]==null){st=false;continue;}
    if(!st){g.c.moveTo(X(i),Y(arr[i]));st=true;}else g.c.lineTo(X(i),Y(arr[i]));}
  g.c.stroke();
  var xi=[];for(i=0;i<3;i++)xi.push(V0+Math.round((VIEW-1)*i/2));
  xLabels(g,xi,X);
  var hv=sparkHover[id];
  if(hv!=null&&arr[hv]!=null){
    crosshair(g,X(hv));
    g.c.beginPath();g.c.arc(X(hv),Y(arr[hv]),4,0,7);g.c.fillStyle=tok(color);g.c.fill();
    g.c.lineWidth=2;g.c.strokeStyle=tok("--bg");g.c.stroke();
    var meta=SPARKS[id]||{};
    placeTip($(id+"t"),cv,X(hv),"<b>"+D.days[hv]+"</b><br>"+(meta.label||"")+" <b>"+meta.fmt(arr[hv])+"</b>");
  }
}
function renderF(){
  SPARKS={
    fk1:{arr:D.fgi,color:"--s1",bands:[25,75],label:"恐惧贪婪",fmt:function(v){return v+" / 100";}},
    fk2:{arr:stableRatio,color:"--s2",bands:null,label:"稳定币/BTC",fmt:function(v){return v.toFixed(2)+"%";}},
    fk3:{arr:DEV200,color:"--s3",bands:[0,0],label:"200 日偏离",fmt:function(v){return v==null?"—":pct(v,1);}},
    fk4:{arr:VOL30,color:"--s4",bands:null,label:"已实现波动率",fmt:function(v){return v==null?"—":v.toFixed(1)+"% 年化";}}
  };
  $("fBox").innerHTML=
    sparkPanel("fk1","恐惧贪婪指数",D.fgi,"--s1",SPARKS.fk1.fmt,"0–100，虚线为 25 / 75")+
    sparkPanel("fk2","稳定币 / BTC 市值",stableRatio,"--s2",SPARKS.fk2.fmt,"比值越高，常被解读为场外资金越多")+
    sparkPanel("fk3","200 日均线偏离",DEV200,"--s3",SPARKS.fk3.fmt,"虚线为 0%，即价格正好等于长期均线")+
    sparkPanel("fk4","已实现波动率 30 日",VOL30,"--s4",SPARKS.fk4.fmt,"只有幅度，没有方向");
  Object.keys(SPARKS).forEach(function(id){
    sparkHover[id]=null;
    hookHover($(id),$(id+"t"),function(x){
      if(x==null){ if(sparkHover[id]!==null){sparkHover[id]=null;drawSpark(id,SPARKS[id].arr,SPARKS[id].color,SPARKS[id].bands);} return; }
      var cv=$(id),pad=40,iw=cv.clientWidth-pad-10;
      var i=Math.max(V0,Math.min(N-1,V0+Math.round((x-pad)/iw*VIEW-0.5)));
      if(i!==sparkHover[id]){sparkHover[id]=i;drawSpark(id,SPARKS[id].arr,SPARKS[id].color,SPARKS[id].bands);}
    });
  });
  drawSparks();
}
function drawSparks(){
  Object.keys(SPARKS).forEach(function(id){drawSpark(id,SPARKS[id].arr,SPARKS[id].color,SPARKS[id].bands);});
}

/* ---------- 04 IC ---------- */
function sampleIdx(mode){
  var out=[];
  for(var i=200;i<N-HOR;i++){
    if(mode==="daily") out.push(i);
    else { var d=new Date(D.days[i]+"T00:00:00Z"), nx=new Date(D.days[i+1]+"T00:00:00Z");
      if(d.getUTCMonth()!==nx.getUTCMonth()) out.push(i); }
  }
  return out;
}
function icByYear(mode){
  var idx=sampleIdx(mode), years={};
  idx.forEach(function(i){var y=D.days[i].slice(0,4);(years[y]=years[y]||[]).push(i);});
  var ys=Object.keys(years).sort();
  return {years:ys,data:FACTORS.map(function(f){
    return ys.map(function(y){
      var ii=years[y].filter(function(i){return f.vals[i]!=null&&fwd[i]!=null;});
      if(ii.length<8) return null;
      return spearman(ii.map(function(i){return f.vals[i];}),ii.map(function(i){return fwd[i];}));
    });})};
}
var IC_R=null, IC_GEO=null;
function drawIc(){
  var cv=$("cIc");if(!cv)return;
  var R=icByYear(sampMode); IC_R=R;
  var g=base(cv,{l:44,r:10,t:12,b:26});
  var hi=0.75, lo=-0.75;
  function Y(v){return g.pad.t+g.ih-(v-lo)/(hi-lo)*g.ih;}
  gridY(g,6);
  var yl=[];for(var i=0;i<=6;i++){var vv=hi-(hi-lo)*i/6;yl.push({v:vv,y:g.pad.t+g.ih*i/6});}
  yLabels(g,yl,function(v){return v.toFixed(2);});
  g.c.strokeStyle=tok("--border");g.c.lineWidth=1.5;
  g.c.beginPath();g.c.moveTo(g.pad.l,Y(0));g.c.lineTo(g.pad.l+g.iw,Y(0));g.c.stroke();
  var ny=R.years.length, gw=g.iw/ny, bw=Math.min(16,gw/4.2);
  IC_GEO={l:g.pad.l,iw:g.iw,gw:gw,ny:ny};
  if(hoverIc!=null&&hoverIc>=0&&hoverIc<ny){
    g.c.fillStyle=tok("--accent");g.c.globalAlpha=.07;
    g.c.fillRect(g.pad.l+gw*hoverIc,g.pad.t,gw,g.ih);g.c.globalAlpha=1;
  }
  R.years.forEach(function(y,yi){
    FACTORS.forEach(function(f,fi){
      var v=R.data[fi][yi]; if(v==null) return;
      var cx=g.pad.l+gw*(yi+0.5)+(fi-1)*(bw+3);
      var y0=Y(0),y1=Y(v);
      g.c.fillStyle=tok(f.color);
      var top=Math.min(y0,y1), hgt=Math.max(2,Math.abs(y1-y0));
      var rr=Math.min(3,bw/2);
      g.c.beginPath();
      if(v>=0){g.c.moveTo(cx-bw/2,y0);g.c.lineTo(cx-bw/2,top+rr);g.c.quadraticCurveTo(cx-bw/2,top,cx-bw/2+rr,top);
        g.c.lineTo(cx+bw/2-rr,top);g.c.quadraticCurveTo(cx+bw/2,top,cx+bw/2,top+rr);g.c.lineTo(cx+bw/2,y0);}
      else{g.c.moveTo(cx-bw/2,y0);g.c.lineTo(cx-bw/2,top+hgt-rr);g.c.quadraticCurveTo(cx-bw/2,top+hgt,cx-bw/2+rr,top+hgt);
        g.c.lineTo(cx+bw/2-rr,top+hgt);g.c.quadraticCurveTo(cx+bw/2,top+hgt,cx+bw/2,top+hgt-rr);g.c.lineTo(cx+bw/2,y0);}
      g.c.closePath();g.c.fill();
      g.c.strokeStyle=tok("--bg");g.c.lineWidth=2;g.c.stroke();
    });
    g.c.fillStyle=tok("--text-3");g.c.font='500 9px "IBM Plex Mono",monospace';g.c.textAlign="center";
    g.c.fillText(y,g.pad.l+gw*(yi+0.5),g.h-8);
  });
  if(hoverIc!=null&&hoverIc>=0&&hoverIc<ny){
    var rows=FACTORS.map(function(f,fi){
      var v=R.data[fi][hoverIc];
      return '<span style="display:inline-block;width:.55rem;height:.55rem;border-radius:2px;background:var('+f.color+');margin-right:.35rem"></span>'+
             f.name+" <b>"+(v==null?"样本不足":v.toFixed(3))+"</b>";
    }).join("<br>");
    placeTip($("tipIc"),cv,g.pad.l+gw*(hoverIc+0.5),"<b>"+R.years[hoverIc]+" 年</b><br>"+rows);
  }
  $("icSub").innerHTML = sampMode==="daily"
    ? "当前：<b>日频重叠采样</b> —— 相邻观测的 30 日窗口有 29 天是重合的，这会系统性夸大显著性。"
    : "当前：<b>月末采样</b> —— 每月只取一个点，窗口互不重叠。看下面那张表的 t 值怎么塌下去。";
  renderIcTable();
}
function renderIcTable(){
  var idx=sampleIdx(sampMode);
  $("icTable").innerHTML=FACTORS.map(function(f){
    var ii=idx.filter(function(i){return f.vals[i]!=null&&fwd[i]!=null;});
    var ic=spearman(ii.map(function(i){return f.vals[i];}),ii.map(function(i){return fwd[i];}));
    var t=tstat(ic,ii.length);
    var sig=t!=null&&Math.abs(t)>1.96;
    return "<tr><td><span style='display:inline-block;width:.6rem;height:.6rem;border-radius:2px;background:var("+f.color+");margin-right:.4rem'></span>"+f.name+"</td>"+
      "<td class='m'>"+(ic==null?"—":ic.toFixed(4))+"</td><td class='m'>"+ii.length+"</td>"+
      "<td class='m'>"+(t==null?"—":t.toFixed(2))+"</td>"+
      "<td class='"+(sig?"sig-yes":"sig-no")+"'>"+(sig?"显著":"不显著")+"</td></tr>";
  }).join("");
}

hookHover($("cIc"),$("tipIc"),function(x){
  if(x==null||!IC_GEO){ if(hoverIc!==null){hoverIc=null;drawIc();} return; }
  var i=Math.floor((x-IC_GEO.l)/IC_GEO.gw);
  if(i<0||i>=IC_GEO.ny) i=null;
  if(i!==hoverIc){hoverIc=i;drawIc();}
});

/* ---------- 05 回测 ---------- */
function zroll(arr,look){
  var out=new Array(N).fill(null);
  for(var i=look;i<N;i++){
    if(arr[i]==null)continue;
    var w=[],ok=true;
    for(var j=i-look+1;j<=i;j++){ if(arr[j]==null){ok=false;break;} w.push(arr[j]); }
    if(!ok)continue;
    var m=0;for(j=0;j<w.length;j++)m+=w[j];m/=w.length;
    var s=0;for(j=0;j<w.length;j++){var d=w[j]-m;s+=d*d;}s=Math.sqrt(s/w.length);
    out[i]=s>0?(arr[i]-m)/s:0;
  }
  return out;
}
function backtest(look){
  var zf=zroll(D.fgi,look), zs=zroll(stableRatio,look), zd=zroll(DEV200,look);
  var pos=new Array(N).fill(null), sig=new Array(N).fill(null);
  for(var i=0;i<N;i++){
    if(zf[i]==null||zs[i]==null||zd[i]==null)continue;
    var s=(-zf[i]+zs[i]-zd[i])/3;           /* FGI 逆向、稳定币占比顺向、200 日偏离逆向 */
    s=Math.max(-1,Math.min(1,s/1.5));
    sig[i]=s; pos[i]=Math.max(0,Math.min(1,0.5+0.5*s));
  }
  var start=pos.findIndex(function(x){return x!=null;});
  if(start<0) start=N-1;
  var eqS=new Array(N).fill(null), eqB=new Array(N).fill(null), held=new Array(N).fill(null);
  var vS=1,vB=1,cur=0;
  for(i=start;i<N;i++){
    if(i>start){
      var ret=D.c[i]/D.c[i-1]-1;
      vS*=1+cur*ret; vB*=1+ret;
      if((i-start)%7===0){ var tgt=pos[i]; vS*=1-Math.abs(tgt-cur)*0.001; cur=tgt; }
    } else { cur=pos[i]; }
    eqS[i]=vS; eqB[i]=vB; held[i]=cur*100;
  }
  return {eqS:eqS,eqB:eqB,pos:held,start:start};
}
function metrics(eq,from,to){
  var v=[],days=[];
  for(var i=from;i<=to;i++){ if(eq[i]!=null){v.push(eq[i]);days.push(i);} }
  if(v.length<10) return null;
  var norm=v.map(function(x){return x/v[0];});
  var totalRet=(norm[norm.length-1]-1)*100;
  var yrs=v.length/365;
  var cagr=(Math.pow(norm[norm.length-1],1/yrs)-1)*100;
  var peak=norm[0],mdd=0,dd=[];
  norm.forEach(function(x){peak=Math.max(peak,x);var d=(x/peak-1)*100;dd.push(d);mdd=Math.min(mdd,d);});
  var rets=[];for(i=1;i<norm.length;i++)rets.push(norm[i]/norm[i-1]-1);
  var m=0;rets.forEach(function(x){m+=x;});m/=rets.length;
  var s=0;rets.forEach(function(x){s+=(x-m)*(x-m);});s=Math.sqrt(s/rets.length);
  var sharpe=s>0?(m*365)/(s*Math.sqrt(365)):0;
  var calmar=mdd<0?cagr/Math.abs(mdd):0;
  return {total:totalRet,cagr:cagr,mdd:mdd,sharpe:sharpe,calmar:calmar,dd:dd,days:days,norm:norm};
}
var BT=null,MS=null,MB=null,RANGE=null;
function runBt(){
  BT=backtest(P.look);
  var from=BT.start, to=N-1;
  var split=Math.floor(BT.start+(N-1-BT.start)*0.7);
  if(btSplit==="is"){to=split;} else if(btSplit==="oos"){from=split;}
  RANGE=[from,to];
  MS=metrics(BT.eqS,from,to); MB=metrics(BT.eqB,from,to);
  $("btRange").textContent=D.days[from]+" → "+D.days[to]+"　共 "+(to-from+1)+" 天";
  var rows=[["累计收益",MS&&MS.total,MB&&MB.total,"%"],["年化收益",MS&&MS.cagr,MB&&MB.cagr,"%"],
            ["最大回撤",MS&&MS.mdd,MB&&MB.mdd,"%"],["夏普比率",MS&&MS.sharpe,MB&&MB.sharpe,""],
            ["卡玛比率",MS&&MS.calmar,MB&&MB.calmar,""]];
  $("btTable").innerHTML=rows.map(function(r){
    var a=r[1],b=r[2],diff=(a!=null&&b!=null)?a-b:null;
    var f=function(x){return x==null?"—":(r[3]==="%"?x.toFixed(1)+"%":x.toFixed(2));};
    var cls=diff==null?"":(diff>0?"up":"down");
    return "<tr><td>"+r[0]+"</td><td class='m'>"+f(a)+"</td><td class='m'>"+f(b)+"</td>"+
      "<td class='m "+cls+"'>"+(diff==null?"—":(diff>0?"+":"")+diff.toFixed(r[3]==="%"?1:2))+"</td></tr>";
  }).join("");
  var beat=MS&&MB&&MS.total>MB.total;
  $("ofNote").innerHTML="窗口 <b>"+P.look+" 日</b> 时，策略累计收益 "+(MS?MS.total.toFixed(1):"—")+"%，买入持有 "+(MB?MB.total.toFixed(1):"—")+"%。"+
    (beat?"<b>此刻它跑赢了。</b>再拖几下滑杆——你会发现“跑赢”和“跑输”之间只隔着一个你随手调的参数。这正是过拟合的样子。"
        :"它跑输了。<b>这才是常态</b>：择时策略用降低收益换取回撤的改善，多数时候换不划算。");
  drawEq();drawPos();drawDd();
}
function drawEq(){
  var cv=$("cEq");if(!cv||!MS||!MB)return;
  var g=base(cv,{l:46,r:10,t:12,b:26});
  var f=RANGE[0],t=RANGE[1],n=t-f+1;
  var lo=Infinity,hi=-Infinity;
  MS.norm.concat(MB.norm).forEach(function(v){lo=Math.min(lo,v);hi=Math.max(hi,v);});
  var pd=(hi-lo)*0.08;lo-=pd;hi+=pd;
  function X(i){return g.pad.l+(i-f)/(n-1)*g.iw;}
  function Y(v){return g.pad.t+g.ih-(v-lo)/(hi-lo)*g.ih;}
  gridY(g,4);
  var yl=[];for(var i=0;i<=4;i++){var vv=hi-(hi-lo)*i/4;yl.push({v:vv,y:g.pad.t+g.ih*i/4});}
  yLabels(g,yl,function(v){return v.toFixed(2);});
  [[MS,"--s1"],[MB,"--s2"]].forEach(function(p){
    g.c.strokeStyle=tok(p[1]);g.c.lineWidth=2;g.c.beginPath();
    p[0].norm.forEach(function(v,k){var x=X(p[0].days[k]);if(k===0)g.c.moveTo(x,Y(v));else g.c.lineTo(x,Y(v));});
    g.c.stroke();});
  var xi=[];for(i=0;i<5;i++)xi.push(f+Math.round((n-1)*i/4));
  xLabels(g,xi,X);
  if(hoverEq!=null&&hoverEq>=f&&hoverEq<=t){
    crosshair(g,X(hoverEq));
    var k1=MS.days.indexOf(hoverEq),k2=MB.days.indexOf(hoverEq);
    placeTip($("tipEq"),cv,X(hoverEq),"<b>"+D.days[hoverEq]+"</b><br>策略 <b>"+(k1>=0?MS.norm[k1].toFixed(3):"—")+"</b><br>持有 <b>"+(k2>=0?MB.norm[k2].toFixed(3):"—")+"</b><br>仓位 "+(BT.pos[hoverEq]!=null?BT.pos[hoverEq].toFixed(0)+"%":"—"));
  }
}
hookHover($("cEq"),$("tipEq"),function(x){
  if(x==null||!RANGE){ if(hoverEq!==null){hoverEq=null;drawEq();drawPos();drawDd();} return; }
  var cv=$("cEq"),pad=46,iw=cv.clientWidth-pad-10,f=RANGE[0],t=RANGE[1];
  var i=Math.max(f,Math.min(t,f+Math.round((x-pad)/iw*(t-f))));
  if(i!==hoverEq){hoverEq=i;drawEq();drawPos();drawDd();}
});
function drawPos(){
  var cv=$("cPos");if(!cv||!BT||!RANGE)return;
  var g=base(cv,{l:34,r:10,t:8,b:14});
  var f=RANGE[0],t=RANGE[1],n=t-f+1;
  function X(i){return g.pad.l+(i-f)/(n-1)*g.iw;}
  function Y(v){return g.pad.t+g.ih-(v/100)*g.ih;}
  gridY(g,2);
  yLabels(g,[{v:100,y:Y(100)},{v:50,y:Y(50)},{v:0,y:Y(0)}],function(v){return v+"%";});
  g.c.beginPath();g.c.moveTo(X(f),Y(0));
  for(var i=f;i<=t;i++){ if(BT.pos[i]!=null) g.c.lineTo(X(i),Y(BT.pos[i])); }
  g.c.lineTo(X(t),Y(0));g.c.closePath();
  g.c.fillStyle=tok("--s3");g.c.globalAlpha=.22;g.c.fill();g.c.globalAlpha=1;
  g.c.strokeStyle=tok("--s3");g.c.lineWidth=2;g.c.beginPath();var st=false;
  for(i=f;i<=t;i++){if(BT.pos[i]==null){st=false;continue;}
    if(!st){g.c.moveTo(X(i),Y(BT.pos[i]));st=true;}else g.c.lineTo(X(i),Y(BT.pos[i]));}
  g.c.stroke();
  if(hoverEq!=null&&hoverEq>=f&&hoverEq<=t){
    crosshair(g,X(hoverEq));
    if(BT.pos[hoverEq]!=null){
      g.c.beginPath();g.c.arc(X(hoverEq),Y(BT.pos[hoverEq]),4,0,7);g.c.fillStyle=tok("--s3");g.c.fill();
      g.c.lineWidth=2;g.c.strokeStyle=tok("--bg");g.c.stroke();
      placeTip($("tipPos"),cv,X(hoverEq),"<b>"+D.days[hoverEq]+"</b><br>仓位 <b>"+BT.pos[hoverEq].toFixed(0)+"%</b>");
    }
  }else{ var tp=$("tipPos"); if(tp) tp.classList.remove("show"); }
}
function drawDd(){
  var cv=$("cDd");if(!cv||!MS||!MB)return;
  var g=base(cv,{l:34,r:10,t:8,b:18});
  var f=RANGE[0],t=RANGE[1],n=t-f+1;
  var lo=Math.min(MS.mdd,MB.mdd)*1.08;
  function X(i){return g.pad.l+(i-f)/(n-1)*g.iw;}
  function Y(v){return g.pad.t+(v/lo)*g.ih;}
  gridY(g,3);
  var yl=[];for(var i=0;i<=3;i++){var vv=lo*i/3;yl.push({v:vv,y:g.pad.t+g.ih*i/3});}
  yLabels(g,yl,function(v){return v.toFixed(0)+"%";});
  [[MS,"--s1"],[MB,"--s2"]].forEach(function(p){
    g.c.strokeStyle=tok(p[1]);g.c.lineWidth=1.8;g.c.beginPath();
    p[0].dd.forEach(function(v,k){var x=X(p[0].days[k]);if(k===0)g.c.moveTo(x,Y(v));else g.c.lineTo(x,Y(v));});
    g.c.stroke();});
  var xi=[];for(i=0;i<3;i++)xi.push(f+Math.round((n-1)*i/2));
  xLabels(g,xi,X);
  if(hoverEq!=null&&hoverEq>=f&&hoverEq<=t){
    crosshair(g,X(hoverEq));
    var k1=MS.days.indexOf(hoverEq),k2=MB.days.indexOf(hoverEq);
    placeTip($("tipDd"),cv,X(hoverEq),"<b>"+D.days[hoverEq]+"</b><br>策略回撤 <b>"+(k1>=0?MS.dd[k1].toFixed(1)+"%":"—")+
      "</b><br>持有回撤 <b>"+(k2>=0?MB.dd[k2].toFixed(1)+"%":"—")+"</b>");
  }else{ var td=$("tipDd"); if(td) td.classList.remove("show"); }
}
function syncBt(){drawEq();drawPos();drawDd();}
function btHover(cv,pad,tip){
  hookHover(cv,tip,function(x){
    if(x==null||!RANGE){ if(hoverEq!==null){hoverEq=null;syncBt();} return; }
    var iw=cv.clientWidth-pad-10,f=RANGE[0],t=RANGE[1];
    var i=Math.max(f,Math.min(t,f+Math.round((x-pad)/iw*(t-f))));
    if(i!==hoverEq){hoverEq=i;syncBt();}
  });
}
btHover($("cPos"),34,$("tipPos"));
btHover($("cDd"),34,$("tipDd"));

/* ---------- 控件 ---------- */
function bindRange(id,vid,key,fmtF,after){
  var el=$(id); if(!el) return;
  el.addEventListener("input",function(){
    P[key]=key==="sig"?(+el.value/10):(+el.value);
    $(vid).innerHTML=fmtF(P[key]); after();
  });
  $(vid).innerHTML=fmtF(P[key]);
}
bindRange("pMa1","vMa1","ma1",function(v){return v+" 日";},drawMain);
bindRange("pMa2","vMa2","ma2",function(v){return v+" 日";},drawMain);
bindRange("pBoll","vBoll","boll",function(v){return v+" 日";},drawMain);
bindRange("pSig","vSig","sig",function(v){return v.toFixed(1)+" σ";},drawMain);
bindRange("pRsi","vRsi","rsi",function(v){return v+" 日 · 拖动看“超买”出现的次数怎么变";},drawRsi);
bindRange("pLook","vLook","look",function(v){return v+" 日";},runBt);

Array.prototype.forEach.call(document.querySelectorAll("#ovCtrls .tg"),function(b){
  b.addEventListener("click",function(){
    overlay=b.getAttribute("data-ov");
    Array.prototype.forEach.call(document.querySelectorAll("#ovCtrls .tg"),function(x){x.classList.toggle("on",x===b);});
    $("mainParams").style.display = overlay==="none" ? "none" : "";
    Array.prototype.forEach.call(document.querySelectorAll("#mainParams [data-p]"),function(f){
      f.style.display = f.getAttribute("data-p")===overlay ? "" : "none";});
    drawMain();
  });
});
Array.prototype.forEach.call(document.querySelectorAll("#icCtrls .tg"),function(b){
  b.addEventListener("click",function(){
    sampMode=b.getAttribute("data-samp");
    Array.prototype.forEach.call(document.querySelectorAll("#icCtrls .tg"),function(x){x.classList.toggle("on",x===b);});
    drawIc();
  });
});
Array.prototype.forEach.call(document.querySelectorAll("#btCtrls .tg"),function(b){
  b.addEventListener("click",function(){
    btSplit=b.getAttribute("data-split");
    Array.prototype.forEach.call(document.querySelectorAll("#btCtrls .tg"),function(x){x.classList.toggle("on",x===b);});
    runBt();
  });
});

/* ---------- 数据模式提示 ---------- */
if(D.meta&&D.meta.mode==="demo"&&D.meta.source&&D.meta.source.indexOf("内置")<0){
  $("bannerText").innerHTML+="<br><b>本次数据来源：</b>"+D.meta.source+
    (D.meta.generated?"　生成于 "+D.meta.generated:"");
}
if(D.meta&&D.meta.mode==="live"){
  $("pillMode").innerHTML="数据模式 <b>真实</b>";
  $("sfMode").textContent="真实数据";
  var b=$("banner"); b.style.borderColor="var(--border)"; b.style.background="var(--bg)";
  b.querySelector(".bi").style.background="var(--accent)";
  b.querySelector(".bi").textContent="数据源";
  $("bannerText").innerHTML="<b>当前展示的是真实历史数据。</b>来源："+(D.meta.source||"公开接口")+
    "，生成于 "+(D.meta.generated||"—")+"。数字是真的，但页面上所有结论仍然只是<b>方法论演示</b>，不构成任何投资建议。";
}

/* ---------- 启动 ---------- */
renderTiles(); renderF(); drawMain(); drawRsi(); drawMacd(); drawIc(); runBt();
charts.push(drawMain,drawRsi,drawMacd,drawSparks,drawIc,drawEq,drawPos,drawDd);
$("mainParams").style.display="none";
})();
