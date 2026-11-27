/* Berita lewat Google News RSS (server-side supaya tidak kena CORS). */
const dec=s=>s.replace(/<!\[CDATA\[|\]\]>/g,'').replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&lt;/g,'<').replace(/&gt;/g,'>').trim();
const tag=(x,t)=>{const m=x.match(new RegExp('<'+t+'[^>]*>([\\s\\S]*?)</'+t+'>'));return m?dec(m[1]):''};
module.exports=async(req,res)=>{
  const q=String(req.query.q||'ekonomi OR forex OR saham OR emas').slice(0,120);
  try{
    const r=await fetch('https://news.google.com/rss/search?q='+encodeURIComponent(q+' when:2d')+'&hl=id&gl=ID&ceid=ID:id',{headers:{'user-agent':'Mozilla/5.0'}});
    if(!r.ok)throw new Error(r.status);
    const x=await r.text();
    const items=(x.match(/<item>[\s\S]*?<\/item>/g)||[]).slice(0,30).map(i=>{
      const src=tag(i,'source'),t=tag(i,'title');
      return{title:src&&t.endsWith(' - '+src)?t.slice(0,-(src.length+3)):t,source:src,link:tag(i,'link'),t:Date.parse(tag(i,'pubDate'))||Date.now()};
    });
    res.setHeader('Cache-Control','s-maxage=120,stale-while-revalidate=600');
    res.status(200).json(items);
  }catch(e){res.status(502).json({error:'news'})}
};
