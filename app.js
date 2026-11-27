'use strict';
/* athanora v0.1: orderflow dari data publik Binance (WebSocket + REST). Tanpa backend, tanpa API key. */

const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];

/* pf = lebar bucket volume profile, fp = lebar bucket footprint, dp = desimal harga, m: f=futures, s=spot */
const SYMS=[
  {id:'BTCUSDT',m:'f',n:'Bitcoin',pf:10,fp:5,dp:1},
  {id:'ETHUSDT',m:'f',n:'Ethereum',pf:1,fp:.5,dp:2},
  {id:'XAUUSDT',m:'f',n:'Emas (perp)',pf:.5,fp:.1,dp:2},
  {id:'PAXGUSDT',m:'s',n:'PAX Gold (spot)',pf:.5,fp:.2,dp:2},
  {id:'SOLUSDT',m:'f',n:'Solana',pf:.1,fp:.05,dp:2}
];
const HOST={
  f:{ws:'wss://fstream.binance.com/stream?streams=',rest:'https://fapi.binance.com/fapi/v1/'},
  s:{ws:'wss://stream.binance.com:9443/stream?streams=',rest:'https://api.binance.com/api/v3/'}
};

/* warna dibaca dari CSS supaya satu sumber */
const col={},cs=getComputedStyle(document.documentElement);
['bg','s1','s2','line','tx','mu','dim','acc','up','dn','liq'].forEach(k=>col[k]=cs.getPropertyValue('--'+k).trim());

const F=(px,w=400)=>`${w} ${px}px ui-monospace,"SF Mono",Menlo,monospace`;
const nf=(v,d)=>v.toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d});
const kv=v=>{const a=Math.abs(v);return a>=1e3?(v/1e3).toFixed(1)+'k':a>=100?v.toFixed(0):a>=10?v.toFixed(1):a>=1?v.toFixed(2):v.toFixed(3)};
const sg=v=>(v>0?'+':'')+kv(v);

/* ---------- koneksi ---------- */
function sock(url,onMsg,onState){
  let ws,n=0,dead=0,t;
  const open=()=>{
    onState('connecting');
    ws=new WebSocket(url);
    ws.onopen=()=>{n=0;onState('live')};
    ws.onmessage=e=>{try{onMsg(JSON.parse(e.data))}catch(_){}};
    ws.onclose=()=>{if(dead)return;onState('offline');t=setTimeout(open,Math.min(1000*++n,8000))};
    ws.onerror=()=>ws.close();
  };
  open();
  return{close(){dead=1;clearTimeout(t);ws&&ws.close()}};
}

/* ---------- state ---------- */
let cur=SYMS[0],S,fs,conn='connecting',tab='ladder',view='pantau',dirty=1,hid=0;
const cvs=$('#cv');
const reset=()=>{S={book:{b:[],a:[]},bars:[],prof:new Map(),tr:[],heat:[],last:0,dir:0,cvd:0,id:0,hm:0}};
const bump=(m,k,s,q)=>{let v=m.get(k);if(!v){v=[0,0];m.set(k,v)}v[s]+=q};

/* s: 0 = buyer agresif (market buy), 1 = seller agresif (market sell) */
function trade(p,q,T,m,id){
  if(id<=S.id)return;S.id=id;
  if(S.last){if(p>S.last)S.dir=1;else if(p<S.last)S.dir=-1}
  S.last=p;
  const s=m?1:0;
  bump(S.prof,Math.floor(p/cur.pf+1e-9),s,q);
  const t0=T-T%6e4;let b=S.bars[S.bars.length-1];
  if(!b||b.t!==t0){b={t:t0,o:p,h:p,l:p,c:p,lv:new Map()};S.bars.push(b);if(S.bars.length>20)S.bars.shift()}
  if(p>b.h)b.h=p;if(p<b.l)b.l=p;b.c=p;
  bump(b.lv,Math.floor(p/cur.fp+1e-9),s,q);
  S.cvd+=m?-q:q;
  S.tr.push([T,p,q,s]);if(S.tr.length>800)S.tr.shift();
}
function depth(d){
  const f=l=>(l||[]).map(x=>[+x[0],+x[1]]),b=f(d.bids||d.b),a=f(d.asks||d.a);
  if(!b.length||!a.length)return;
  S.book={b,a};
  const n=Date.now();
  if(n-S.hm>500){S.hm=n;S.heat.push({t:n,b,a});if(S.heat.length>300)S.heat.shift()}
}

const LBL={live:'Live',connecting:'Menyambung',offline:'Terputus'};
function setConn(s){conn=s;const e=$('#conn');e.className='conn '+s;$('em',e).textContent=LBL[s];dirty=1}

function connect(){
  const id=cur.id.toLowerCase();
  fs=sock(HOST[cur.m].ws+id+'@aggTrade/'+id+'@depth20@100ms',m=>{
    const d=m.data;if(!d)return;
    if(d.e==='aggTrade')trade(+d.p,+d.q,d.T,d.m,d.a);else depth(d);
    dirty=1;
  },setConn);
}
async function seed(s){
  try{
    const c=new AbortController();setTimeout(()=>c.abort(),4000);
    const a=await(await fetch(HOST[s.m].rest+'aggTrades?symbol='+s.id+'&limit=1000',{signal:c.signal})).json();
    if(s===cur&&Array.isArray(a))a.forEach(t=>trade(+t.p,+t.q,t.T,t.m,t.a));
  }catch(_){}
}
function pick(s){
  fs&&fs.close();cur=s;reset();setConn('connecting');
  $('#symName').textContent=s.id;$('#symSrc').textContent=s.m==='f'?'Futures':'Spot';
  $$('.opt').forEach(o=>o.classList.toggle('on',o.dataset.id===s.id));
  seed(s).then(()=>{if(cur===s)connect()});
  dirty=1;
}

/* ---------- canvas ---------- */
function fit(){
  const r=cvs.getBoundingClientRect(),d=Math.min(devicePixelRatio||1,3),w=Math.round(r.width*d),h=Math.round(r.height*d);
  if(cvs.width!==w||cvs.height!==h){cvs.width=w;cvs.height=h}
  const x=cvs.getContext('2d');x.setTransform(d,0,0,d,0,0);x.clearRect(0,0,r.width,r.height);x.textBaseline='middle';
  return{x,w:r.width,h:r.height};
}
function empty(x,w,h,t){
  x.fillStyle=col.mu;x.font='400 13px -apple-system,system-ui,sans-serif';x.textAlign='center';
  x.fillText(t||(conn==='offline'?'Terputus dari Binance. Mencoba menyambung lagi.':'Menunggu data dari Binance.'),w/2,h/2);
  x.textAlign='left';
}

/* Ladder: antrean limit order terdekat. Garis amber di kiri = dinding (ukuran >= 3x rata-rata sisi itu). */
function drawLadder(){
  const{x,w,h}=fit(),{b,a}=S.book;if(!b.length)return empty(x,w,h);
  const N=Math.max(4,Math.min(16,Math.floor((h/24-1)/2))),rh=h/(2*N+1),pad=16;
  const A=a.slice(0,N),B=b.slice(0,N);
  const cum=l=>{let s=0;return l.map(v=>s+=v[1])},ca=cum(A),cb=cum(B),mx=Math.max(ca[ca.length-1],cb[cb.length-1]);
  const avg=l=>l.reduce((s,v)=>s+v[1],0)/l.length,wa=avg(A)*3,wb=avg(B)*3;
  const row=(y,p,q,c,cm,wall)=>{
    const len=w*.8*cm/mx;
    x.globalAlpha=.16;x.fillStyle=c;x.fillRect(w-len,y+1,len,rh-2);x.globalAlpha=1;
    if(wall){x.fillStyle=col.acc;x.fillRect(0,y+2,2,rh-4)}
    x.font=F(13,wall?700:500);x.textAlign='left';x.fillStyle=c;x.fillText(nf(p,cur.dp),pad,y+rh/2);
    x.textAlign='right';x.fillStyle=col.tx;x.fillText(kv(q),w-pad,y+rh/2);
  };
  for(let i=0;i<N;i++){const j=N-1-i;row(i*rh,A[j][0],A[j][1],col.dn,ca[j],A[j][1]>=wa)}
  for(let i=0;i<N;i++)row((N+1+i)*rh,B[i][0],B[i][1],col.up,cb[i],B[i][1]>=wb);
  const y=N*rh;x.fillStyle=col.s2;x.fillRect(0,y,w,rh);
  x.font='400 12px -apple-system,system-ui,sans-serif';x.fillStyle=col.mu;x.textAlign='left';x.fillText('Spread',pad,y+rh/2);
  x.font=F(12);x.textAlign='right';x.fillText(nf(a[0][0]-b[0][0],cur.dp),w-pad,y+rh/2);x.textAlign='left';
}

/* Footprint: 3 candle 1 menit terakhir. Kiri = volume sell agresif, kanan = buy agresif.
   Merah/hijau terang = imbalance diagonal >= 3:1. Kotak amber = POC candle. */
function drawFP(){
  const{x,w,h}=fit(),bars=S.bars.slice(-3);if(!bars.length)return empty(x,w,h);
  const st=cur.fp,hd=26,ft=26,ax=62,R=Math.max(8,Math.floor((h-hd-ft)/18)),rh=(h-hd-ft)/R,top=Math.floor(S.last/st+1e-9)+(R>>1),cw=(w-ax)/3;
  const Y=p=>hd+(top+1-p/st)*rh;
  let mx=1;bars.forEach(b=>b.lv.forEach((v,k)=>{if(k<=top&&k>top-R&&v[0]+v[1]>mx)mx=v[0]+v[1]}));
  x.font=F(10);x.fillStyle=col.dim;x.textAlign='left';
  for(let r=0;r<R;r++)x.fillText(nf((top-r)*st,cur.dp),6,hd+r*rh+rh/2);
  bars.forEach((b,i)=>{
    const x0=ax+(3-bars.length+i)*cw;let poc=0,pm=0,bd=0,sm=0,n=0;
    b.lv.forEach((v,k)=>{const t=v[0]+v[1];bd+=v[0]-v[1];sm+=t;n++;if(t>pm){pm=t;poc=k}});
    const av=sm/n;
    x.fillStyle=col.line;x.fillRect(x0,0,1,h);
    x.save();x.beginPath();x.rect(x0,hd,cw,h-hd-ft);x.clip();
    for(let r=0;r<R;r++){
      const k=top-r,v=b.lv.get(k);if(!v)continue;
      const y=hd+r*rh,lo=b.lv.get(k-1),hi=b.lv.get(k+1),
        bi=v[0]>=3*(lo?lo[1]:0)&&v[0]>=av*.6,si=v[1]>=3*(hi?hi[0]:0)&&v[1]>=av*.6;
      x.globalAlpha=.07+.3*(v[0]+v[1])/mx;x.fillStyle=v[0]>=v[1]?col.up:col.dn;x.fillRect(x0+8,y+1,cw-10,rh-2);x.globalAlpha=1;
      if(k===poc){x.strokeStyle=col.acc;x.lineWidth=1;x.strokeRect(x0+8.5,y+1.5,cw-11,rh-3)}
      x.font=F(10,500);x.textAlign='right';x.fillStyle=si?col.dn:col.tx;x.fillText(kv(v[1]),x0+cw/2+2,y+rh/2);
      x.textAlign='left';x.fillStyle=bi?col.up:col.tx;x.fillText(kv(v[0]),x0+cw/2+6,y+rh/2);
    }
    x.fillStyle=b.c>=b.o?col.up:col.dn;
    x.fillRect(x0+3,Y(b.h),1,Math.max(1,Y(b.l)-Y(b.h)));
    x.fillRect(x0+1,Math.min(Y(b.o),Y(b.c)),5,Math.max(1,Math.abs(Y(b.o)-Y(b.c))));
    x.restore();
    x.textAlign='center';x.font=F(10,500);x.fillStyle=col.mu;
    x.fillText(new Date(b.t).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'}),x0+cw/2,hd/2);
    x.fillStyle=bd>=0?col.up:col.dn;x.fillText(sg(bd),x0+cw/2,h-ft/2);
  });
  x.textAlign='left';x.font='400 11px -apple-system,system-ui,sans-serif';x.fillStyle=col.mu;x.fillText('Delta',6,h-ft/2);
}

/* Volume profile sesi ini (sejak data dimuat): POC dan value area 70%. */
function drawProf(){
  const{x,w,h}=fit();if(!S.prof.size)return empty(x,w,h);
  const st=cur.pf,ax=64;let tot=0,poc=0,pm=0,lo=1e18,hi=-1e18;
  S.prof.forEach((v,k)=>{const t=v[0]+v[1];tot+=t;if(t>pm){pm=t;poc=k}if(k<lo)lo=k;if(k>hi)hi=k});
  const tv=k=>{const v=S.prof.get(k);return v?v[0]+v[1]:0};
  let L=poc,H=poc,ac=pm;
  while(ac<tot*.7&&(L>lo||H<hi)){const d=L>lo?tv(L-1):-1,u=H<hi?tv(H+1):-1;if(u>=d){H++;ac+=tv(H)}else{L--;ac+=tv(L)}}
  const rh=11,R=Math.floor((h-8)/rh),top=Math.floor(S.last/st+1e-9)+(R>>1);
  for(let r=0;r<R;r++){
    const k=top-r,y=4+r*rh,v=S.prof.get(k);
    if(k>=L&&k<=H){x.globalAlpha=.08;x.fillStyle=col.acc;x.fillRect(0,y,w,rh);x.globalAlpha=1}
    if(v){
      const t=v[0]+v[1],len=(w-ax-12)*t/pm,sl=len*v[1]/t;
      x.globalAlpha=.85;x.fillStyle=col.dn;x.fillRect(ax,y+1,sl,rh-2);x.fillStyle=col.up;x.fillRect(ax+sl,y+1,len-sl,rh-2);x.globalAlpha=1;
    }
    if(r%3===0||k===poc){x.font=F(10,k===poc?700:400);x.textAlign='left';x.fillStyle=k===poc?col.acc:col.dim;x.fillText(nf(k*st,cur.dp),6,y+rh/2)}
  }
  const yl=4+(top+1-S.last/st)*rh;
  x.strokeStyle=col.tx;x.lineWidth=1;x.setLineDash([3,3]);x.beginPath();x.moveTo(ax-4,yl);x.lineTo(w,yl);x.stroke();x.setLineDash([]);
  x.fillStyle=col.bg;x.fillRect(w-170,2,166,28);x.font=F(10,500);x.textAlign='right';
  x.fillStyle=col.acc;x.fillText('POC '+nf(poc*st,cur.dp),w-8,10);
  x.fillStyle=col.mu;x.fillText('VA '+nf(L*st,cur.dp)+' – '+nf((H+1)*st,cur.dp),w-8,23);
  x.textAlign='left';
}

/* Heatmap likuiditas: 20 level terdekat tiap sisi, 150 detik terakhir. Biru = ukuran order antre,
   lingkaran = transaksi besar (hijau buy, merah sell), garis putih = mid price. */
function drawHeat(){
  const{x,w,h}=fit(),H=S.heat;if(H.length<2)return empty(x,w,h,'Mengumpulkan snapshot order book.');
  const L=H[H.length-1],gaps=[];
  for(let i=1;i<L.a.length;i++)gaps.push(L.a[i][0]-L.a[i-1][0]);
  for(let i=1;i<L.b.length;i++)gaps.push(L.b[i-1][0]-L.b[i][0]);
  const tick=Math.min(...gaps.filter(g=>g>0));if(!isFinite(tick))return empty(x,w,h);
  const lo=L.b[L.b.length-1][0],hi=L.a[L.a.length-1][0],rows=Math.round((hi-lo)/tick)+1,rh=(h-22)/rows,ax=60,span=15e4,t0=Date.now()-span,W=w-ax;
  const X=t=>ax+(t-t0)/span*W,Y=p=>(hi-p)/tick*rh+rh/2;
  let qm=1;H.forEach(s=>{s.b.forEach(l=>{if(l[1]>qm)qm=l[1]});s.a.forEach(l=>{if(l[1]>qm)qm=l[1]})});
  x.fillStyle=col.liq;
  H.forEach((s,i)=>{
    const x0=X(s.t),x1=i<H.length-1?X(H[i+1].t):x0+W*500/span;
    [s.b,s.a].forEach(ls=>ls.forEach(l=>{
      if(l[0]<lo-1e-9||l[0]>hi+1e-9)return;
      x.globalAlpha=Math.min(1,Math.sqrt(l[1]/qm))*.95;x.fillRect(x0,Y(l[0])-rh/2,x1-x0+1,rh);
    }));
  });
  x.globalAlpha=1;
  x.strokeStyle=col.tx;x.lineWidth=1.2;x.beginPath();
  H.forEach((s,i)=>{const m=(s.b[0][0]+s.a[0][0])/2;i?x.lineTo(X(s.t),Y(m)):x.moveTo(X(s.t),Y(m))});x.stroke();
  const T=S.tr.filter(t=>t[0]>=t0&&t[1]>=lo&&t[1]<=hi);
  if(T.length){
    const qa=T.reduce((s,t)=>s+t[2],0)/T.length;
    T.forEach(t=>{
      if(t[2]<qa*1.5)return;
      x.globalAlpha=.6;x.fillStyle=t[3]?col.dn:col.up;x.beginPath();
      x.arc(X(t[0]),Y(t[1]),Math.min(14,2+Math.sqrt(t[2]/qa)*2),0,7);x.fill();
    });
    x.globalAlpha=1;
  }
  x.font=F(10);x.fillStyle=col.dim;x.textAlign='left';
  for(let i=0;i<5;i++){const p=hi-i*(hi-lo)/4;x.fillText(nf(p,cur.dp),6,Math.min(h-30,Math.max(8,Y(p))))}
  x.font='400 11px -apple-system,system-ui,sans-serif';x.fillStyle=col.mu;
  x.fillText('2,5 menit lalu',ax,h-8);x.textAlign='right';x.fillText('sekarang',w-6,h-8);x.textAlign='left';
}

const DRAW={ladder:drawLadder,fp:drawFP,prof:drawProf,heat:drawHeat};
const el={px:$('#px'),sp:$('#sp'),im:$('#im'),cd:$('#cd')};
function put(e,t,c){if(e.textContent!==t)e.textContent=t;e.className='num '+(c||'')}
function quote(){
  const{b,a}=S.book;
  put(el.px,S.last?nf(S.last,cur.dp):'—',S.dir>0?'up':S.dir<0?'dn':'');
  if(b.length){
    put(el.sp,nf(a[0][0]-b[0][0],cur.dp));
    const sum=l=>l.slice(0,10).reduce((s,v)=>s+v[1],0),B=sum(b),A=sum(a),im=(B-A)/(B+A)*100;
    put(el.im,(im>0?'+':'')+im.toFixed(0)+'%',im>0?'up':im<0?'dn':'');
  }
  put(el.cd,sg(S.cvd),S.cvd>0?'up':S.cvd<0?'dn':'');
}
function frame(){
  if(dirty&&view==='flow'&&!document.hidden){dirty=0;DRAW[tab]();quote()}
  requestAnimationFrame(frame);
}

/* ---------- daftar pantau ---------- */
$('#list').innerHTML=SYMS.map(s=>`<button class="row" data-id="${s.id}"><span class="l"><b>${s.id}</b><small>${s.n}</small></span><span class="r"><span class="p" id="p-${s.id}">—</span><span class="c" id="c-${s.id}">—</span></span><span class="rg"><i id="g-${s.id}"></i></span></button>`).join('');
function watch(){
  ['f','s'].forEach(m=>{
    const L=SYMS.filter(s=>s.m===m);if(!L.length)return;
    sock(HOST[m].ws+L.map(s=>s.id.toLowerCase()+'@miniTicker').join('/'),msg=>{
      const d=msg.data,s=d&&SYMS.find(z=>z.id===d.s);if(!s)return;
      const c=+d.c,o=+d.o,hh=+d.h,l=+d.l,ch=(c-o)/o*100,e=$('#c-'+s.id);
      $('#p-'+s.id).textContent=nf(c,s.dp);
      e.textContent=(ch>=0?'▲ ':'▼ ')+Math.abs(ch).toFixed(2)+'%';e.className='c '+(ch>=0?'up':'dn');
      $('#g-'+s.id).style.left=(hh>l?(c-l)/(hh-l)*100:50)+'%';
    },()=>{});
  });
}

/* ---------- navigasi ---------- */
function go(v){
  view=v;
  $$('.view').forEach(e=>e.classList.toggle('on',e.id==='v-'+v));
  $$('.tb').forEach(b=>{const on=b.dataset.v===v;b.classList.toggle('on',on);b.setAttribute('aria-current',on?'page':'false')});
  dirty=1;
}
$$('.tb').forEach(b=>b.onclick=()=>go(b.dataset.v));
$$('.seg button').forEach(b=>b.onclick=()=>{
  tab=b.dataset.t;
  $$('.seg button').forEach(z=>{z.classList.toggle('on',z===b);z.setAttribute('aria-selected',z===b)});
  dirty=1;
});
$('#list').onclick=e=>{const r=e.target.closest('.row');if(!r)return;pick(SYMS.find(s=>s.id===r.dataset.id));go('flow')};

const sheet=$('#sheet'),scrim=$('#scrim'),tog=on=>{sheet.classList.toggle('on',on);scrim.classList.toggle('on',on)};
sheet.innerHTML=SYMS.map(s=>`<button class="opt" data-id="${s.id}"><span><b>${s.id}</b><small>${s.n}</small></span></button>`).join('');
sheet.onclick=e=>{const o=e.target.closest('.opt');if(!o)return;pick(SYMS.find(s=>s.id===o.dataset.id));tog(0)};
$('#symBtn').onclick=()=>tog(1);
scrim.onclick=()=>tog(0);

/* iOS menutup WebSocket saat app di background: sambung ulang dan muat ulang data kalau lama pergi */
document.addEventListener('visibilitychange',()=>{
  if(document.hidden){hid=Date.now();return}
  if(Date.now()-hid>15000)pick(cur);
  dirty=1;
});
addEventListener('resize',()=>dirty=1);

reset();watch();pick(SYMS[0]);requestAnimationFrame(frame);
