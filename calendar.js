/* Kalender ekonomi minggu ini + minggu depan (feed JSON publik Faireconomy). Feed ini tidak memuat angka Aktual. */
module.exports=async(req,res)=>{
  try{
    const get=w=>fetch('https://nfs.faireconomy.media/ff_calendar_'+w+'.json',{headers:{'user-agent':'Mozilla/5.0'}}).then(r=>r.ok?r.json():[]).catch(()=>[]);
    const a=(await Promise.all([get('thisweek'),get('nextweek')])).flat();
    if(!a.length)throw new Error('kosong');
    res.setHeader('Cache-Control','s-maxage=300,stale-while-revalidate=1800');
    res.status(200).json(a);
  }catch(e){res.status(502).json({error:'calendar'})}
};
