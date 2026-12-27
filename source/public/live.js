// Direct channels with a temporary encrypted mailbox fallback for restricted networks.
const hosted='https://tripsplit-ride-735b.neighborlypecan8.chatgpt.site/'
const base=location.protocol==='file:'?hosted:new URL('./',location.href).href
const randomHex=n=>Array.from(crypto.getRandomValues(new Uint8Array(n)),b=>b.toString(16).padStart(2,'0')).join('')
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms))
const connected=new Set(),pending=new Set()
let mode='solo',inviteURL='',epoch=0,failures=0
function stop(){
  epoch++
  for(const p of [...pending,...connected])p.close()
  waiting.clear();bridges.clear();pending.clear();connected.clear()
  mode='solo';inviteURL='';failures=0
}
function sendAll(message){
  const data=JSON.stringify(message)
  for(const peer of connected)try{peer.channel.send(data)}catch{peer.close()}
}
async function exchange(box,peer,packet){
  const res=await fetch(base+'pair',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({box,peer,packet}),keepalive:!!packet&&packet.length<200,cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(8000)})
  if(!res.ok)throw Error('Pairing unavailable')
  const body=await res.json()
  if(!Array.isArray(body))throw Error('Pairing unavailable')
  return body
}
async function makeKey(secret){
  const key=typeof secret==="object"?secret:await crypto.subtle.importKey('raw',new Uint8Array(secret.match(/../g).map(v=>parseInt(v,16))),'AES-GCM',false,['encrypt','decrypt'])
  return {
    async seal(description){
      const iv=crypto.getRandomValues(new Uint8Array(12))
      const bytes=new TextEncoder().encode(JSON.stringify(description))
      const output=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,bytes)
      return btoa(String.fromCharCode(...iv,...new Uint8Array(output)))
    },
    async open(packet){
      const data=Uint8Array.from(atob(packet),c=>c.charCodeAt(0))
      const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:data.slice(0,12)},key,data.slice(12))
      return JSON.parse(new TextDecoder().decode(plain))
    }
  }
}
// A fresh key pair per connection keeps queued packets unreadable after the tabs close.
async function pairKeys(){
  const keys=await crypto.subtle.generateKey({name:'ECDH',namedCurve:'P-256'},false,['deriveKey'])
  return {pub:await crypto.subtle.exportKey('jwk',keys.publicKey),async shared(pub){
    const remote=await crypto.subtle.importKey('jwk',pub,{name:'ECDH',namedCurve:'P-256'},false,[])
    return makeKey(await crypto.subtle.deriveKey({name:'ECDH',public:remote},keys.privateKey,{name:'AES-GCM',length:256},false,['encrypt','decrypt']))
  }}
}
const bridges=new Map(),waiting=new Map()
function bridge(token,host,box,peer,key,reconnect){
  let last=Date.now(),sent=0,sequence=0,ack=0,version=0,received=0,delivered=0,ops=[],warning='',closed=false,writing=false
  let timer
  const client={channel:{send(data){
    const msg=JSON.parse(data)
    if(msg.end){finish(true);return}
    if(host)version++
    else if(msg.op)ops.push({id:++sequence,op:msg.op})
    schedule()
  }},close:()=>finish(true)}
  const active=()=>!closed&&token===epoch
  const send=async content=>{
    const packet=await key.seal(content)
    if(active()||content.end)await exchange(host?peer:box,host?box:peer,packet)
  }
  function finish(notify){
    if(closed)return
    if(notify)send({end:true}).catch(()=>{})
    closed=true;clearTimeout(timer)
    connected.delete(client);bridges.delete(peer)
    if(token===epoch){
      if(host)statusLine()
      else endSession('This live split has ended.')
    }
  }
  function schedule(){
    clearTimeout(timer)
    timer=setTimeout(flush,120)
  }
  async function flush(){
    if(!active()||writing)return
    writing=true
    try{
      if(host)await send({version,ack,...(delivered<version?{state:trip}:{}),warning})
      else await send({received,ops:ops.slice(0,40)})
      sent=Date.now()
    }catch{sent=0}
    finally{writing=false}
  }
  async function receive(packet){
    const msg=await key.open(packet)
    if(!active())return
    if(msg.end)return finish(false)
    last=Date.now()
    if(host){
      delivered=Math.max(delivered,Math.min(msg.received||0,version))
      for(const item of msg.ops||[]){
        if(item.id!==ack+1)continue
        ack=item.id
        try{warning=commit(item.op)||''}catch{warning='Check your entries.'}
        if(warning)version++
      }
      if(msg.ops?.length||delivered<version)schedule()
    }else{
      ops=ops.filter(x=>x.id>msg.ack)
      if(msg.state&&msg.version>received&&valid(msg.state)){
        received=msg.version
        trip=msg.state
        for(const x of ops)change(trip,x.op)
        mode='guest';$('notice').textContent='';render()
        if(msg.warning)toast(msg.warning)
        schedule()
      }
    }
  }
  connected.add(client)
  if(host){
    bridges.set(peer,receive);version=1;statusLine()
  }
  if(host)flush()
  else {
    sent=Date.now()
    // Retry the handshake if the host was briefly in the background.
    const retry=async()=>{
      if(!active()||mode!=='joining')return
      try{await reconnect()}catch{}
    }
    if(reconnect){setTimeout(retry,4800);setTimeout(retry,9200)}
  }
  ;(async()=>{
    while(active()){
      await sleep(1100)
      if(!active())return
      if(!host){
        try{for(const e of await exchange(peer))if(e.peer===box)await receive(e.packet)}catch{}
      }
      if(!active())return
      if(Date.now()-last>25000)return finish(false)
      if(!host&&Date.now()-last>10500)$('notice').textContent='Waiting for the host to reconnect…'
      else if(!host&&mode==='guest')$('notice').textContent=''
      if(Date.now()-sent>((host?delivered<version:ops.length)?1800:5000))flush()
    }
  })()
}
function newPeer(token,host){
  const pc=new RTCPeerConnection({iceServers:[{urls:'stun:stun.l.google.com:19302'}]})
  pending.add(pc)
  let closed=false
  function drop(){
    if(closed)return
    closed=true
    const wasLive=connected.delete(pc)
    pending.delete(pc)
    pc.close()
    if(token!==epoch)return
    if(wasLive&&!host)endSession('The host ended the split or the connection closed.')
    else if(host)statusLine()
  }
  pc.onconnectionstatechange=()=>{
    if(pc.connectionState==='failed'||pc.connectionState==='closed')drop()
    if(pc.connectionState==='disconnected')setTimeout(()=>{if(pc.connectionState==='disconnected')drop()},6000)
  }
  setTimeout(()=>{if(pending.has(pc))drop()},30000)
  function wire(channel){
    pc.channel=channel
    channel.onclose=drop
    channel.onerror=drop
    channel.onopen=()=>{
      if(token!==epoch||closed)return drop()
      pending.delete(pc);connected.add(pc)
      if(host)channel.send(JSON.stringify({state:trip}))
      else{mode='guest';$('notice').textContent=''}
      statusLine()
    }
    channel.onmessage=e=>{
      if(token!==epoch||closed||typeof e.data!=='string'||e.data.length>65000)return
      try{
        const msg=JSON.parse(e.data)
        if(host){
          const error=commit(msg.op)
          if(error)channel.send(JSON.stringify({error,state:trip}))
        }else if(msg.end)endSession('The host ended this split.')
        else if(msg.state){
          if(!valid(msg.state))return drop()
          trip=msg.state;render()
          if(msg.error)toast(msg.error)
        }
      }catch{drop()}
    }
  }
  if(host)pc.ondatachannel=e=>wire(e.channel)
  else wire(pc.createDataChannel('split'))
  return pc
}
async function description(pc){
  await pc.setLocalDescription()
  if(pc.iceGatheringState!=='complete'){
    await Promise.race([sleep(2400),new Promise(resolve=>pc.addEventListener('icegatheringstatechange',()=>{if(pc.iceGatheringState==='complete')resolve()}))])
  }
  return pc.localDescription.toJSON()
}
async function answer(token,box,key,entry){
  if(bridges.has(entry.peer))return bridges.get(entry.peer)(entry.packet)
  if(pending.size+connected.size>=50)return
  const offer=await key.open(entry.packet)
  if(offer.type==='bridge'){
    const keys=await pairKeys(),shared=await keys.shared(offer.pub)
    if(token!==epoch)return
    const hello=await key.seal({type:'ready',pub:keys.pub})
    await exchange(entry.peer,box,hello)
    if(token===epoch)waiting.set(entry.peer,{shared,token,time:Date.now()})
    return
  }
  if(offer.type==='connect'){
    const saved=waiting.get(entry.peer)
    if(saved&&saved.token===epoch){
      waiting.delete(entry.peer)
      bridge(token,true,box,entry.peer,saved.shared)
    }
    return
  }
  if(offer.type!=='offer'||token!==epoch)return
  const pc=newPeer(token,true)
  await pc.setRemoteDescription(offer)
  const packet=await key.seal(await description(pc))
  if(token===epoch)await exchange(entry.peer,box,packet)
}
async function startLive(){
  if(mode!=='solo')return
  const token=++epoch
  try{
    if(!window.crypto?.subtle)throw Error()
    mode='starting';statusLine()
    const box=randomHex(24),secret=randomHex(32),key=await makeKey(secret)
    await exchange(box)
    if(token!==epoch)return
    mode='host'
    inviteURL=base+'#live='+box+secret
    statusLine()
    if($('dialog').open)invitePanel()
    while(token===epoch){
      await sleep(1100)
      for(const [id,w] of waiting)if(Date.now()-w.time>30000)waiting.delete(id)
      if(token!==epoch)return
      try{
        const packets=await exchange(box)
        if(token!==epoch)return
        for(const e of packets)answer(token,box,key,e).catch(()=>{})
        if(failures)$('notice').textContent=''
        failures=0
      }catch{
        if(token===epoch&&++failures>=2)$('notice').textContent='New connections paused. Retrying…'
      }
    }
  }catch{
    if(token!==epoch)return
    stop();statusLine()
    const warning='Live sharing needs a secure connection. Check your network or open the online version.'
    $('notice').textContent=warning
    if($('dialog').open)panel('Unable to invite','<p>'+warning+'</p><a href="'+hosted+'" target="_blank" rel="noreferrer">Open online version</a>')
  }
}
async function join(code){
  const token=++epoch
  mode='joining';statusLine()
  $('notice').textContent='Connecting to the host…'
  try{
    if(!/^[a-f0-9]{112}$/.test(code))throw Error()
    const box=code.slice(0,48),key=await makeKey(code.slice(48)),peer=randomHex(24)
    if(token!==epoch)return
    let pc
    try{
      pc=newPeer(token,false)
      const desc=await description(pc)
      if(token!==epoch)return
      if(desc.sdp.includes('a=candidate:')){
        await exchange(box,peer,await key.seal(desc))
        const until=Date.now()+7200
        let answered=false
        while(token===epoch&&mode==='joining'&&Date.now()<until){
          await sleep(850)
          if(token!==epoch||mode!=='joining')return
          if(!answered)for(const e of await exchange(peer)){
            const response=await key.open(e.packet)
            if(response.type==='answer'){await pc.setRemoteDescription(response);answered=true;break}
          }
        }
      }
    }catch{}
    if(token!==epoch||mode!=='joining')return
    if(pc){pc.close();pending.delete(pc)}
    $('notice').textContent='Connecting through the temporary relay…'
    const side=randomHex(24),keys=await pairKeys()
    await exchange(box,side,await key.seal({type:'bridge',pub:keys.pub}))
    const deadline=Date.now()+25000
    while(token===epoch&&Date.now()<deadline){
      await sleep(950)
      if(token!==epoch)return
      for(const e of await exchange(side)){
        const resp=await key.open(e.packet)
        if(resp.type!=='ready')continue
        const shared=await keys.shared(resp.pub)
        await exchange(box,side,await key.seal({type:'connect'}))
        if(token===epoch)bridge(token,false,box,side,shared,async()=>exchange(box,side,await key.seal({type:'connect'})))
        return
      }
    }
    throw Error()
  }catch{
    if(token!==epoch)return
    stop();statusLine()
    panel('Could not join','<p>Ask the host to keep the split visible and check that your invitation is still active.</p><div class="actions"><button id="own">New split</button><button class="primary" id="retry">Try again</button></div>')
    $('notice').textContent=''
    $('own').onclick=()=>dialog.close()
    $('retry').onclick=()=>{dialog.close();join(code)}
  }
}

