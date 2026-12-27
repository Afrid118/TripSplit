// Short-lived encrypted packets are consumed on pickup. No trip records or keys.
export async function relay(request,db) {
  const cors=request.headers.get('origin')==='null'?{'Access-Control-Allow-Origin':'null','Access-Control-Allow-Methods':'POST','Access-Control-Allow-Headers':'Content-Type'}:{}
  const reply=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store',...cors}})
  if(request.method==='OPTIONS')return reply({})
  if(request.method!=='POST'||request.headers.get('content-type')!=='application/json')return reply({},405)
  if(request.headers.get('origin')!=='null' && request.headers.get('origin') && new URL(request.headers.get('origin')).host!==new URL(request.url).host)return reply({},403)
  const text=await request.text()
  if(text.length>90000)return reply({},413)
  let body
  try{body=JSON.parse(text)}catch{return reply({},400)}
  const {box,peer,packet}=body||{}
  if(typeof box!=='string'||!/^([a-f0-9]{48})$/.test(box))return reply({},400)
  const now=Date.now()
  const cleanup=db.prepare('DELETE FROM pairing WHERE expires <= ?').bind(now)
  if(packet!==undefined){
    if(typeof peer!=='string'||!/^[a-f0-9]{48}$/.test(peer)||typeof packet!=='string'||!/^[a-zA-Z0-9+/=]{40,85000}$/.test(packet))return reply({},400)
    await db.batch([cleanup,db.prepare('INSERT OR REPLACE INTO pairing(box,peer,packet,expires) VALUES(?,?,?,?)').bind(box,peer,packet,now+30000)])
    return reply([])
  }
  const [,result]=await db.batch([cleanup,db.prepare('DELETE FROM pairing WHERE rowid IN (SELECT rowid FROM pairing WHERE box=? LIMIT 10) RETURNING peer,packet').bind(box)])
  return reply(result.results)
}
