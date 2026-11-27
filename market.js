/* Proxy data harga (forex, emas, indeks) dari Yahoo Finance chart API. Tidak resmi: bisa dibatasi sewaktu-waktu. */
module.exports=async(req,res)=>{
  const{symbol='',interval='1d',range='1mo'}=req.query;
  if(!/^[\^A-Za-z0-9=.\-]{1,20}$/.test(symbol)||!/^[0-9a-z]{1,4}$/.test(interval)||!/^[0-9a-z]{1,4}$/.test(range))return res.status(400).json({error:'param'});
  for(const h of['query1','query2']){
    try{
      const r=await fetch('https://'+h+'.finance.yahoo.com/v8/finance/chart/'+encodeURIComponent(symbol)+'?interval='+interval+'&range='+range,{headers:{'user-agent':'Mozilla/5.0'}});
      if(!r.ok)continue;
      res.setHeader('Cache-Control','s-maxage=10,stale-while-revalidate=30');
      res.setHeader('Content-Type','application/json');
      return res.status(200).send(await r.text());
    }catch(e){}
  }
  res.status(502).json({error:'market'});
};
