// Local development and ZIP distribution. Connection requests live only in RAM.
import http from 'node:http'
import fs from 'node:fs'
import {relay} from './relay.mjs'
import {DatabaseSync} from 'node:sqlite'
const mem=new DatabaseSync(':memory:')
mem.exec(fs.readFileSync(new URL('./drizzle/0000_pairing.sql',import.meta.url),'utf8'))
const db={prepare:sql=>({bind:(...args)=>()=>({results:mem.prepare(sql).all(...args)})}),batch:arr=>arr.map(fn=>fn())}
setInterval(()=>mem.prepare('DELETE FROM pairing WHERE expires<=?').run(Date.now()),15000).unref()
const port=Number(process.env.PORT||process.argv[process.argv.indexOf('--port')+1]||3000)||3000
const server=http.createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,'http://'+req.headers.host)
  if(url.pathname==='/pair'){
   let body=''
   for await(const part of req){body+=part;if(body.length>90000){res.writeHead(413).end();return}}
   const response=await relay(new Request(url,{method:req.method,headers:req.headers,body:body||undefined}),db)
   res.writeHead(response.status,Object.fromEntries(response.headers)).end(await response.text());return
  }
  const name=url.pathname==='/'?'index.html':url.pathname.slice(1)
  if(!/^[a-zA-Z0-9_.-]+\.(html|css|js|ttf|txt|png|webp)$/.test(name))throw Error()
  const file=fs.readFileSync(new URL('./public/'+name,import.meta.url))
  res.writeHead(200,{'Content-Type':{png:'image/png',webp:'image/webp',js:'text/javascript',css:'text/css',html:'text/html',ttf:'font/ttf',txt:'text/plain'}[name.split('.').pop()],'Cache-Control':'no-store'}).end(file)
 }catch{res.writeHead(404).end('Not found')}
})
server.listen(port,'0.0.0.0',()=>console.log('TripSplit running on http://localhost:'+port))
