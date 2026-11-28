'use strict';
/* athanora v0.2: Daftar Pantau, chart candlestick, Jelajahi (berita + kalender). Memakai helper dari app.js. */
const API=u=>fetch(u).then(r=>{if(!r.ok){const e=new Error(r.status);e.code=r.status;throw e}return r.json()});
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const TFM={'1m':6e4,'5m':3e5,'15m':9e5,'1h':36e5,'4h':144e5,'1d':864e5,'1w':6048e5};
const TFL={'1m':'1m','5m':'5m','15m':'15m','1h':'1h','4h':'4h','1d':'1D','1w':'1W'};
const YF={'1m':['1m','1d'],'5m':['5m','5d'],'15m':['15m','5d'],'1h':['60m','1mo'],'1d':['1d','1y'],'1w':['1wk','5y']};
const yf=j=>{const r=j.chart.result[0],q=r.indicators.quote[0],c=[];(r.timestamp||[]).forEach((t,i)=>{if(q.open[i]!=null&&q.high[i]!=null&&q.low[i]!=null&&q.close[i]!=null)c.push({t:t*1000,o:q.open[i],h:q.high[i],l:q.low[i],c:q.close[i]})});return{c,meta:r.meta}};

/* s: y = Yahoo Finance lewat /api/market, f = Binance Futures, s = Binance Spot */
const WL=[
  {h:'Indeks'},
  {id:'^JKSE',n:'COMPOSITE',d:'Indeks Harga Saham Gabungan',s:'y',dp:2},
  {id:'^GSPC',n:'SPX',d:'Indeks S&P 500',s:'y',dp:2},
  {id:'DX-Y.NYB',n:'DXY',d:'Indeks Mata Uang Dollar A.S.',s:'y',dp:3},
  {h:'Forex dan emas'},
  {id:'XAUUSD=X',n:'XAUUSD',d:'Emas/Dollar AS',s:'y',dp:2},
  {id:'GC=F',n:'GC1!',d:'Emas Berjangka COMEX',s:'y',dp:2},
  {id:'EURUSD=X',n:'EURUSD',d:'Euro/Dollar AS',s:'y',dp:5},
  {id:'GBPUSD=X',n:'GBPUSD',d:'Pound Inggris/Dollar AS',s:'y',dp:5},
  {id:'AUDCHF=X',n:'AUDCHF',d:'Dollar Australia/Franc Swiss',s:'y',dp:5},
  {id:'USDJPY=X',n:'USDJPY',d:'Dollar AS/Yen Jepang',s:'y',dp:3},
  {h:'Kripto'},
  {id:'BTCUSDT',n:'BTCUSDT',d:'Bitcoin/TetherUS (Futures)',s:'f',dp:1},
  {id:'ETHUSDT',n:'ETHUSDT',d:'Ethereum/TetherUS (Futures)',s:'f',dp:2},
  {id:'SOLUSDT',n:'SOLUSDT',d:'Solana/TetherUS (Futures)',s:'f',dp:2},
  {id:'PAXGUSDT',n:'PAXGUSDT',d:'PAX Gold/TetherUS (Spot)',s:'s',dp:2}
];
const hue=s=>{let h=0;for(const c of s)h=(h*31+c.charCodeAt(0))%360;return h};
$('#list').innerHTML=WL.map((w,i)=>w.h?`<h2 class="sec">${w.h}</h2>`:`<button class="wr" data-i="${i}"><span class="ic">${w.n.slice(0,2)}</span><span class="nm"><b>${w.n}</b><small>${w.d}</small></span><span class="pr"><b id="p${i}" class="num">—</b><small id="c${i}" class="num">—</small></span></button>`).join('');
$('#list').onclick=e=>{const b=e.target.closest('.wr');if(b)openChart(WL[+b.dataset.i])};

const got={};
function paint(i,p,pv){
  const w=WL[i],d=p-pv,u=d>=0,e=$('#c'+i);got[i]=1;
  $('#p'+i).textContent=nf(p,w.dp);
  e.textContent=(u?'+':'')+nf(d,w.dp)+'  '+(u?'+':'')+(d/pv*100).toFixed(2)+'%';e.className='num '+(u?'up':'dn');
}
const miss=(i,c)=>{if(!got[i])$('#c'+i).textContent=c===404?'Folder api belum ter-deploy':'Tidak tersedia'};
WL.forEach((w,i)=>{
  if(w.h||w.s==='y')return;
  sock(HOST[w.s].ws+w.id.toLowerCase()+'@miniTicker',m=>{const d=m.data;if(d&&d.c)paint(i,+d.c,+d.o)},()=>{});
  const poll=async()=>{try{const t=await API(HOST[w.s].rest+'ticker/24hr?symbol='+w.id);paint(i,+t.lastPrice,+t.openPrice)}catch(_){miss(i)}};
  setTimeout(()=>{if(!got[i]){poll();setInterval(()=>{if(!document.hidden)poll()},5000)}},6000);
});
async function pollY(){
  if(document.hidden)return;
  await Promise.all(WL.map(async(w,i)=>{
    if(w.s!=='y')return;
    try{
      const{c,meta}=yf(await API('/api/market?symbol='+encodeURIComponent(w.id)+'&interval=1d&range=5d')),cl=c.map(k=>k.c);
      paint(i,meta.regularMarketPrice||cl[cl.length-1],cl.length>1?cl[cl.length-2]:meta.chartPreviousClose);
    }catch(e){miss(i,e.code)}
  }));
}
pollY();setInterval(pollY,20000);

/* ---------- chart ---------- */
const CH={w:null,tf:'1d',d:[],n:70,off:0,cx:null,cy:0,sk:null,tm:0,err:'',dirty:1,last:0};
const cvc=$('#chart');
const tfMark=()=>{$$('#chTf button').forEach(b=>b.classList.toggle('on',b.dataset.tf===CH.tf));$('#chCap').textContent=CH.w.n+'  '+TFL[CH.tf]};
function openChart(w){
  Object.assign(CH,{w,d:[],n:70,off:0,cx:null,err:'',dirty:1});
  if(w.s==='y'&&CH.tf==='4h')CH.tf='1h';
  $('#chSym').textContent=w.n;$('#chDesc').textContent=w.d;$('#chPx').textContent='';
  $('#chOf').hidden=!SYMS.some(s=>s.id===w.id);
  $$('#chTf button').forEach(b=>{b.hidden=w.s==='y'&&b.dataset.tf==='4h'});
  $('#v-chart').hidden=false;tfMark();loadChart();
}
function closeChart(){CH.sk&&CH.sk.close();CH.sk=null;clearInterval(CH.tm);$('#v-chart').hidden=true}
async function loadChart(){
  const w=CH.w,tf=CH.tf;
  CH.sk&&CH.sk.close();CH.sk=null;clearInterval(CH.tm);CH.d=[];CH.err='';CH.dirty=1;
  try{
    if(w.s==='y'){
      const[iv,rg]=YF[tf],get=async()=>yf(await API('/api/market?symbol='+encodeURIComponent(w.id)+'&interval='+iv+'&range='+rg)).c;
      const d=await get();if(w!==CH.w||tf!==CH.tf)return;CH.d=d;
      CH.tm=setInterval(async()=>{try{const n=await get();if(w===CH.w&&tf===CH.tf){CH.d=n;CH.dirty=1}}catch(_){}},15000);
    }else{
      const H=HOST[w.s],k=await API(H.rest+'klines?symbol='+w.id+'&interval='+tf+'&limit=500');
      if(w!==CH.w||tf!==CH.tf)return;
      CH.d=k.map(a=>({t:a[0],o:+a[1],h:+a[2],l:+a[3],c:+a[4]}));
      CH.sk=sock(H.ws+w.id.toLowerCase()+'@kline_'+tf,m=>{
        const q=m.data&&m.data.k;if(!q)return;
        const c={t:q.t,o:+q.o,h:+q.h,l:+q.l,c:+q.c},L=CH.d[CH.d.length-1];
        if(L&&L.t===c.t)CH.d[CH.d.length-1]=c;else CH.d.push(c);CH.dirty=1;
      },()=>{});
    }
    if(!CH.d.length)throw new Error('kosong');
  }catch(e){if(w===CH.w&&tf===CH.tf)CH.err=e.code===404?'Folder api belum ter-deploy di Vercel.':'Data chart tidak bisa dimuat. Ketuk timeframe untuk mencoba lagi.'}
  CH.dirty=1;
}
function drawChart(){
  const r=cvc.getBoundingClientRect();if(!r.width)return;
  const dr=Math.min(devicePixelRatio||1,3),W=r.width,H=r.height,SANS='-apple-system,system-ui,sans-serif',MONO='ui-monospace,"SF Mono",Menlo,monospace';
  if(cvc.width!==Math.round(W*dr)||cvc.height!==Math.round(H*dr)){cvc.width=Math.round(W*dr);cvc.height=Math.round(H*dr)}
  const x=cvc.getContext('2d');x.setTransform(dr,0,0,dr,0,0);x.fillStyle='#fff';x.fillRect(0,0,W,H);x.textBaseline='middle';
  const D=CH.d,dp=CH.w.dp;
  if(!D.length){x.fillStyle='#787b86';x.font='13px '+SANS;x.textAlign='center';x.fillText(CH.err||'Memuat chart…',W/2,H/2);return}
  x.font='11px '+MONO;const ax=CH.ax=Math.max(58,Math.ceil(x.measureText(nf(D[D.length-1].c*1.01,dp)).width)+16),bh=24,pw=W-ax,ph=H-bh,cw=pw/CH.n,right=D.length+6-CH.off;
  const i0=Math.max(0,Math.floor(right-CH.n)),i1=Math.min(D.length-1,Math.ceil(right));
  let hi=-1e18,lo=1e18;
  for(let i=i0;i<=i1;i++){if(D[i].h>hi)hi=D[i].h;if(D[i].l<lo)lo=D[i].l}
  const pd=(hi-lo)*.1||hi*.001;hi+=pd;lo-=pd;
  const X=i=>pw-(right-i-.5)*cw,Y=p=>ph*(1-(p-lo)/(hi-lo));
  const raw=(hi-lo)/6,mg=Math.pow(10,Math.floor(Math.log10(raw))),st=[1,2,5,10].map(m=>m*mg).find(s=>s>=raw);
  x.font='11px '+MONO;
  for(let p=Math.ceil(lo/st)*st;p<hi;p+=st){const y=Y(p);x.fillStyle='#eef0f4';x.fillRect(0,y,pw,1);x.fillStyle='#787b86';x.textAlign='left';x.fillText(nf(p,dp),pw+6,y)}
  const ks=Math.max(1,Math.ceil(84/cw)),dly=CH.tf==='1d'||CH.tf==='1w';
  x.textAlign='center';
  for(let i=i0;i<=i1;i++){
    if(i%ks)continue;const t=new Date(D[i].t);
    x.fillStyle='#eef0f4';x.fillRect(Math.round(X(i)),0,1,ph);
    x.fillStyle='#787b86';x.fillText(dly?t.toLocaleDateString('en-GB',{day:'2-digit',month:'short'}):t.toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'}),X(i),ph+bh/2);
  }
  /* candle: putih = naik, hitam = turun, dibanding penutupan sebelumnya (sama seperti pengaturan di TradingView-mu) */
  const bw=Math.max(1,Math.floor(cw*.7));x.lineWidth=1;x.strokeStyle='#000';
  for(let i=i0;i<=i1;i++){
    const k=D[i],up=i?k.c>=D[i-1].c:k.c>=k.o,cx=Math.round(X(i)),y0=Y(Math.max(k.o,k.c)),hh=Math.max(1,Math.abs(Y(k.o)-Y(k.c)));
    x.fillStyle='#000';x.fillRect(cx,Y(k.h),1,Math.max(1,Y(k.l)-Y(k.h)));
    x.fillStyle=up?'#fff':'#000';x.fillRect(cx-bw/2,y0,bw+1,hh);x.strokeRect(cx-bw/2+.5,y0+.5,bw,Math.max(0,hh-1));
  }
  const L=D[D.length-1],pq=D.length>1?D[D.length-2].c:L.o,ly=Math.min(ph-16,Math.max(16,Y(L.c))),cd=CH.w.s!=='y'||!dly;
  const rem=Math.max(0,Math.floor((L.t+TFM[CH.tf]-Date.now())/1000)),f=n=>String(n).padStart(2,'0');
  x.setLineDash([2,3]);x.strokeStyle='#2962ff';x.beginPath();x.moveTo(0,ly);x.lineTo(pw,ly);x.stroke();x.setLineDash([]);
  x.fillStyle='#2962ff';x.fillRect(pw,ly-(cd?16:9),ax,cd?32:18);
  x.fillStyle='#fff';x.textAlign='center';x.font='600 11px '+MONO;x.fillText(nf(L.c,dp),pw+ax/2,ly-(cd?6:0));
  if(cd){x.font='10px '+MONO;x.fillText(f(rem/3600|0)+':'+f(rem/60%60|0)+':'+f(rem%60),pw+ax/2,ly+8)}
  let k=L,pk=D.length>1?D[D.length-2]:L;
  if(CH.cx!=null){
    const ii=Math.min(D.length-1,Math.max(0,Math.round(right-.5-(pw-CH.cx)/cw))),cx=Math.min(pw,CH.cx),cy=Math.min(ph,Math.max(0,CH.cy));
    k=D[ii];pk=D[ii-1]||k;
    x.setLineDash([4,4]);x.strokeStyle='#787b86';x.beginPath();x.moveTo(cx,0);x.lineTo(cx,ph);x.moveTo(0,cy);x.lineTo(pw,cy);x.stroke();x.setLineDash([]);
    x.fillStyle='#131722';x.fillRect(pw,cy-9,ax,18);x.fillStyle='#fff';x.font='11px '+MONO;x.textAlign='center';x.fillText(nf(lo+(1-cy/ph)*(hi-lo),dp),pw+ax/2,cy);
  }
  x.font='11px '+MONO;x.textAlign='left';x.fillStyle=k.c>=pk.c?'#089981':'#f23645';
  x.fillText('O'+nf(k.o,dp)+' H'+nf(k.h,dp)+' L'+nf(k.l,dp)+' C'+nf(k.c,dp),8,12);
  const pe=$('#chPx'),u=L.c>=pq;
  pe.textContent=nf(L.c,dp)+'  '+(u?'+':'')+((L.c-pq)/pq*100).toFixed(2)+'%';pe.className='ch-p num '+(u?'up':'dn');
}
function cframe(){
  if(!$('#v-chart').hidden&&(CH.dirty||Date.now()-CH.last>1000)){CH.dirty=0;CH.last=Date.now();drawChart()}
  requestAnimationFrame(cframe);
}
requestAnimationFrame(cframe);

const PT=new Map();
cvc.onpointerdown=e=>{cvc.setPointerCapture(e.pointerId);PT.set(e.pointerId,{x:e.clientX,x0:e.clientX,mv:0})};
cvc.onpointermove=e=>{
  const p=PT.get(e.pointerId);if(!p)return;
  const cw=(cvc.getBoundingClientRect().width-(CH.ax||58))/CH.n;
  if(PT.size===2){
    const[a,b]=[...PT.values()],d0=Math.abs(a.x-b.x);p.x=e.clientX;
    const d1=Math.abs(a.x-b.x);if(d0>12&&d1>12)CH.n=Math.min(400,Math.max(15,CH.n*d0/d1));
    p.mv=1;
  }else{
    CH.off=Math.min(Math.max(CH.off+(e.clientX-p.x)/cw,-8),Math.max(0,CH.d.length-10));p.x=e.clientX;
    if(Math.abs(e.clientX-p.x0)>6)p.mv=1;
  }
  CH.dirty=1;
};
cvc.onpointerup=cvc.onpointercancel=e=>{
  const p=PT.get(e.pointerId);PT.delete(e.pointerId);
  if(p&&!p.mv&&!PT.size){
    const R=cvc.getBoundingClientRect(),px=e.clientX-R.left;
    CH.cx=CH.cx!=null&&Math.abs(CH.cx-px)<14?null:px;CH.cy=e.clientY-R.top;CH.dirty=1;
  }
};
$('#chBack').onclick=closeChart;
$('#chTf').onclick=e=>{const b=e.target.closest('button');if(!b)return;CH.tf=b.dataset.tf;CH.off=0;CH.cx=null;tfMark();loadChart()};
$('#chOf').onclick=()=>{const s=SYMS.find(z=>z.id===CH.w.id);if(!s)return;closeChart();pick(s);go('flow')};

/* ---------- Jelajahi ---------- */
const TOP={Semua:'ekonomi OR forex OR saham OR emas',Saham:'saham OR IHSG',Kripto:'bitcoin OR kripto',Forex:'forex OR dolar OR EURUSD',Emas:'harga emas OR XAUUSD',Makro:'The Fed OR inflasi OR suku bunga'};
const EX={m:'berita',t:'Semua',imp:1,ok:0};
const hm=d=>d.toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'});
async function exLoad(){
  const body=$('#exBody');
  $$('#exMode button').forEach(b=>b.classList.toggle('on',b.dataset.m===EX.m));
  $('#exChips').innerHTML=EX.m==='berita'?Object.keys(TOP).map(k=>`<button class="${k===EX.t?'on':''}" data-k="${k}">${k}</button>`).join(''):['Penting','Semua'].map((k,i)=>`<button class="${(i===0)===!!EX.imp?'on':''}" data-k="${k}">${k}</button>`).join('');
  body.innerHTML='<p class="msg">Memuat…</p>';
  try{
    if(EX.m==='berita'){
      const a=await API('/api/news?q='+encodeURIComponent(TOP[EX.t]));
      body.innerHTML=a.length?a.map(n=>{const d=new Date(n.t);return `<a class="nw" href="${/^https?:/.test(n.link)?esc(n.link):'#'}" target="_blank" rel="noopener"><small>${hm(d)} · ${d.toLocaleDateString('id-ID',{day:'numeric',month:'short'})} · ${esc(n.source)}</small><b>${esc(n.title)}</b></a>`}).join(''):'<p class="msg">Tidak ada berita untuk topik ini.</p>';
    }else{
      const a=(await API('/api/calendar')).filter(e=>e.date&&(!EX.imp||e.impact==='High')&&new Date(e.date)>Date.now()-108e5).sort((p,q)=>new Date(p.date)-new Date(q.date));
      let day='',h='';
      a.forEach(e=>{
        const d=new Date(e.date),k=d.toLocaleDateString('id-ID',{weekday:'long',day:'numeric',month:'long'}),n={High:3,Medium:2,Low:1}[e.impact]||0,soon=d-Date.now()<36e5&&d>Date.now()-36e5;
        if(k!==day){day=k;h+=`<h2 class="sec">${k}</h2>`}
        h+=`<div class="ev"><span class="evt${soon?' soon':''}">${hm(d)}</span><span class="cur">${esc(e.country)}</span><span class="bars">${[1,2,3].map(i=>`<i class="${i<=n?'on':''}"></i>`).join('')}</span><b class="evn">${esc(e.title)}</b><div class="evv"><span>Aktual<em>${esc(e.actual||'—')}</em></span><span>Proyeksi<em>${esc(e.forecast||'—')}</em></span><span>Sebelumnya<em>${esc(e.previous||'—')}</em></span></div></div>`;
      });
      body.innerHTML=h||'<p class="msg">Tidak ada event dengan filter ini.</p>';
    }
  }catch(e){body.innerHTML='<p class="msg">'+(e.code===404?'Fungsi server /api belum ter-deploy. Upload folder api bersama file lain, lalu deploy ulang.':'Data tidak bisa dimuat'+(e.code?' (kode '+e.code+')':'')+'. Periksa koneksi.')+' <button class="lnk" id="exRetry">Coba lagi</button></p>'}
}
$('#exMode').onclick=e=>{const b=e.target.closest('button');if(b){EX.m=b.dataset.m;exLoad()}};
$('#exChips').onclick=e=>{const b=e.target.closest('button');if(!b)return;if(EX.m==='berita')EX.t=b.dataset.k;else EX.imp=b.dataset.k==='Penting'?1:0;exLoad()};
$('#exBody').onclick=e=>{if(e.target.id==='exRetry')exLoad()};

/* navigasi: header hanya tampil di Orderflow, Jelajahi dimuat saat pertama dibuka */
const go0=go;
go=function(v){document.body.dataset.v=v;if(v==='jelajah'&&!EX.ok){EX.ok=1;exLoad()}go0(v)};
