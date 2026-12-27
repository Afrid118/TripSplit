const $=id=>document.getElementById(id),dialog=$('dialog')
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const money=n=>'₹'+(n/100).toLocaleString('en-IN',{minimumFractionDigits:n%100?2:0,maximumFractionDigits:2})
const blank=(n=4)=>({people:Array.from({length:n},(_,i)=>({id:String(i),name:''})),bills:[]})
let trip=blank(),editId='',editingRevision=0,tab='payments',toastTimer
function toast(s){
  clearTimeout(toastTimer);$('toast').textContent=s
  toastTimer=setTimeout(()=>$('toast').textContent='',3500)
}
function panel(title,content){
  dialog.innerHTML='<div class="section-title"><h2 id="title">'+esc(title)+'</h2><button aria-label="Close" id="close">×</button></div>'+content
  $('close').onclick=()=>dialog.close()
  if(!dialog.open)dialog.showModal()
}
function ask(title,explanation,label,yes){
  panel(title,'<p>'+esc(explanation)+'</p><div class="actions"><button id="no">Cancel</button><button class="danger" id="yes">'+esc(label)+'</button></div>')
  $('no').onclick=()=>dialog.close()
  $('yes').onclick=()=>{dialog.close();yes()}
}
function statusLine(){
  const live=mode==='host'||mode==='guest'
  $('invite').innerHTML='<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9" cy="8" r="3.6"/><path d="M2 20v-1.5C2 13 16 13 16 18.5V20M19 7v6m-3-3h6"/></svg>'+(mode==='starting'?'Connecting…':mode==='guest'?'Live split':mode==='joining'?'Joining…':'Invite friends')
  $('invite').disabled=mode==='starting'||mode==='joining'
  $('resetText').textContent=mode==='host'?'End split':mode==='guest'||mode==='joining'?'Leave split':'Start over'
  $('reset').title=$('resetText').textContent
  $('reset').setAttribute('aria-label',$('resetText').textContent)
  $('intro').textContent=mode==='host'?'Live split · '+(connected.size+1)+' connected. Keep this tab open.':mode==='guest'?'Connected to the group. Changes are shared live.':mode==='joining'?'Waiting for the host.':'Add your group and expenses to see who owes whom.'
  $('privacy').textContent=live?'This split ends when the host closes or refreshes the tab.':'Temporary session. Refreshing clears this split.'
  $('quick').hidden=document.querySelector('.layout').inert=mode==='joining'
  if($('example'))$('example').hidden=mode!=='solo'
}
function endSession(message){
  if(mode==='host')sendAll({end:true})
  stop();dialog.close();dialog.innerHTML=''
  trip=blank();tab='payments'
  $('notice').textContent='';$('names').replaceChildren()
  $('toast').textContent=''
  clearForm();render()
  window.scrollTo(0,0)
  if(message)toast(message)
}
function valid(t){
  if(!Array.isArray(t?.people)||t.people.length<2||t.people.length>50||!Array.isArray(t.bills)||t.bills.length>150)return false
  const people=t.people
  if(people.some((p,i)=>p.id!==String(i)||typeof p.name!=='string'||p.name.length>32))return false
  const used=new Set()
  for(const b of t.bills){
    if(typeof b.id!=='string'||!/^[a-f0-9]{24}$/.test(b.id)||used.has(b.id)||!Number.isInteger(b.rev))return false
    used.add(b.id)
    if(typeof b.name!=='string'||!b.name.trim()||b.name.length>60||!Number.isSafeInteger(b.amount)||b.amount<1||b.amount>99999999999)return false
    if(!people.some(p=>p.id===b.payer)||!Array.isArray(b.ids)||!b.ids.length||new Set(b.ids).size!==b.ids.length||b.ids.some(id=>!people.some(p=>p.id===id)))return false
    if(typeof b.everyone!=='boolean'||(b.everyone&&b.ids.length!==people.length))return false
  }
  return true
}
function change(t,o){
  const stale='The group changed. Please check the details and try again.'
  if(!o)return stale
  if(o.type==='name'){
    const p=t.people.find(p=>p.id===o.id)
    if(!p||typeof o.name!=='string')return stale
    p.name=o.name.trim().slice(0,32)
  }else if(o.type==='count'){
    if(!Number.isInteger(o.n)||o.n<2||o.n>50||o.was!==t.people.length)return stale
    if(t.bills.some(b=>Number(b.payer)>=o.n||(!b.everyone&&b.ids.some(id=>Number(id)>=o.n))))return 'Edit or remove the expenses linked to this person first.'
    t.people=blank(o.n).people.map((p,i)=>t.people[i]||p)
    for(const b of t.bills)if(b.everyone)b.ids=t.people.map(p=>p.id)
  }else if(o.type==='remove'){
    const i=t.bills.findIndex(b=>b.id===o.id&&b.rev===o.rev)
    if(i<0)return stale
    t.bills.splice(i,1)
  }else if(o.type==='bill'){
    const {id,rev,name,amount,payer,ids,everyone}=o.bill
    if(o.count!==t.people.length||namesIssue(t.people))return stale
    const i=t.bills.findIndex(b=>b.id===id)
    if((i>=0&&t.bills[i].rev!==rev)||(i<0&&rev!==0))return 'Someone changed this expense. Open it again to edit.'
    if(i<0&&t.bills.length>=150)return 'This split already has 150 expenses.'
    const bill={id,rev:rev+1,name,amount,payer,ids,everyone}
    if(i<0)t.bills.push(bill)
    else t.bills[i]=bill
  }else return stale
  if(!valid(t)||new TextEncoder().encode(JSON.stringify(t)).length>60000)return 'This change is too large. Shorten the names or reduce the number of expenses.'
}
function commit(op){
  const t=structuredClone(trip)
  const issue=change(t,op)
  if(issue)return issue
  trip=t
  if(mode==='host')sendAll({state:trip})
  if(mode==='guest')sendAll({op})
  render()
}
function namesIssue(people){
  if(people.some(p=>!p.name.trim()))return 'Enter every name or reduce the group size.'
  if(new Set(people.map(p=>p.name.toLowerCase())).size!==people.length)return 'Use a distinct name or nickname for each person.'
  return ''
}
const display=p=>p.name||'Friend '+(Number(p.id)+1)
function render(){
  const {people,bills}=trip,n=people.length
  if(editId&&!bills.some(b=>b.id===editId))clearForm()
  if(document.activeElement!==$('count'))$('count').value=n
  $('less').disabled=n===2;$('more').disabled=n===50
  const names=$('names')
  while(names.children.length>n)names.lastElementChild.remove()
  people.forEach((p,i)=>{
    if(!names.children[i]){
      const label=document.createElement('label')
      label.innerHTML='<span class="avatar" aria-hidden="true"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="3.7"/><path d="M5.5 20c0-7.4 13-7.4 13 0"/></svg></span><input maxlength="32" aria-label="Friend '+(i+1)+'" placeholder="Friend '+(i+1)+'" autocomplete="off">'
      names.append(label)
      const field=label.querySelector('input')
      field.oninput=()=>{
        const issue=commit({type:'name',id:p.id,name:field.value})
        if(issue)toast(issue)
      }
      field.onblur=()=>{if(trip.people[i])field.value=trip.people[i].name}
    }
    const field=names.children[i].querySelector('input')
    const badge=names.children[i].firstElementChild
    if(p.name)badge.textContent=Array.from(p.name)[0].toUpperCase()
    else if(!badge.querySelector('svg'))badge.innerHTML='<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="3.7"/><path d="M5.5 20c0-7.4 13-7.4 13 0"/></svg>'
    field.enterKeyHint='next'
    field.autocapitalize='words'
    if(field!==document.activeElement)field.value=p.name
  })
  const issue=namesIssue(people)
  $('nameError').textContent=issue&&(!people.some(p=>!p.name)||bills.length)?issue:''
  const payer=$('payer'),old=payer.value
  payer.innerHTML='<option value="">Choose payer</option>'+people.map(p=>'<option value="'+p.id+'">'+esc(display(p))+'</option>').join('')
  payer.value=people.some(p=>p.id===old)?old:''
  const selected=selectedIds(),first=!$('checks').children.length
  $('checks').innerHTML=people.map(p=>'<label><input type="checkbox" value="'+p.id+'" '+(first||selected.includes(p.id)?'checked':'')+'>'+esc(display(p))+'</label>').join('')
  const {total,transfers,byId,all,people:balances}=split(trip)
  $('total').textContent=$('quickTotal').textContent=money(total)
  $('avg').textContent=all&&total%n===0?'Per person':'Average per person'
  $('each').textContent=money(Math.round(total/n))
  $('npeople').textContent=n+' people'
  $('list').innerHTML=bills.length?'<h3>Expenses ('+bills.length+')</h3>'+bills.map(b=>`<div class="entry"><div><b>${esc(b.name)}</b><small>Paid by ${esc(display(byId.get(b.payer)))} · ${b.everyone?'Everyone':b.ids.length+' of '+n}</small></div><b>${money(b.amount)}</b><button data-edit="${b.id}" aria-label="Edit ${esc(b.name)}">Edit</button><button class="remove" data-delete="${b.id}" aria-label="Delete ${esc(b.name)}">×</button></div>`).join(''):''
  $('payments').setAttribute('aria-pressed',tab==='payments')
  $('balances').setAttribute('aria-pressed',tab==='balances')
  const view=$('out')
  if(tab==='balances')view.innerHTML=balances.map(p=>`<div class="bal"><div class="spread"><b>${esc(display(p))}</b><b class="${p.balance>0?'positive':p.balance<0?'negative':''}">${balance(p)}</b></div><small>Paid ${money(p.paid)} · Share ${money(p.share)}</small></div>`).join('')
  else if(!total)view.innerHTML='<div class="blank"><svg class="empty-art" viewBox="0 0 114 82" fill="none" aria-hidden="true"><ellipse cx="55" cy="72" rx="43" ry="4" fill="#e8eee9"/><g stroke-linejoin="round" stroke-linecap="round" stroke-width="2"><path d="M24 28h53l9 40H31z" fill="#cee5dc" stroke="#286354"/><path d="M42 48L36 9l6 2 5-4 6 3 5-4 6 2 5-4 7 45" fill="#fff" stroke="#34685b"/><path d="M45 19l17-3m-16 9 18-3m-17 9 9-1.5" stroke="#95b8ae"/><path d="M22 34h27l5 5h24a4 4 0 0 1 4 4v23a4 4 0 0 1-4 4H28a5 5 0 0 1-5-4l-5-27q-1-5 4-5Z" fill="#fcd062" stroke="#524227"/><path d="M24 43h52" stroke="#fff3c7" stroke-dasharray="3 4"/><circle cx="82" cy="58" r="15" fill="#fff2be" stroke="#544831"/><path d="M77 51h10m-10 4h10m-10-4c10 0 9 9 0 8l8 7" stroke="#70541c"/><path d="M15 13v8m-4-4h8m71 5v9m-4-4h8" stroke="#da9a21"/><path d="M100 37h1M9 51h1" stroke="#45846f"/></g></svg><b>No expenses yet</b><p>Add your first expense to see who pays whom.</p><button id="example">Try an example</button></div>'
  else if(!transfers.length)view.innerHTML='<div class="blank settled"><b>All settled</b><p>Everyone has paid their share.</p></div>'
  else view.innerHTML=transfers.map(t=>`<div class="pay"><div class="who"><b>${esc(display(t.from))}</b><span>pays</span><b>${esc(display(t.to))}</b></div><b class="positive">${money(t.amount)}</b></div>`).join('')
  $('share').hidden=!total
  statusLine()
  requestAnimationFrame(updateQuick)
}
function selectedIds(){return Array.from($('checks').querySelectorAll('input:checked'),x=>x.value)}
function clearForm(){
  editId='';editingRevision=0;$('form').reset()
  $('payer').value='';$('checks').replaceChildren();$('checks').hidden=true
  $('error').textContent='';$('heading').textContent='Add an expense'
  $('cancel').hidden=true;$('add').textContent='+ Add expense'
}
function resize(n){
  const was=trip.people.length
  $('count').value=was
  if(n===was)return
  if(!Number.isInteger(n)||n<2||n>50)return toast('Choose between 2 and 50 people.')
  const apply=()=>{const warning=commit({type:'count',n,was});if(warning)toast(warning)}
  if(n<was&&trip.people.slice(n).some(p=>p.name))ask('Reduce group size?','This removes the last '+(was-n)+' name(s) and recalculates shared expenses.','Remove',apply)
  else apply()
}
$('more').onclick=()=>resize(trip.people.length+1)
$('less').onclick=()=>resize(trip.people.length-1)
$('count').onchange=()=>resize(Number($('count').value))
$('count').onkeydown=e=>{if(e.key==='Enter')e.target.blur()}
$('between').onchange=()=>$('checks').hidden=$('between').value==='all'
$('cancel').onclick=()=>{clearForm();render()}
$('form').onsubmit=e=>{
  e.preventDefault()
  const issue=namesIssue(trip.people)
  if(issue){
    $('nameError').textContent=issue
    const i=trip.people.findIndex((p,i,list)=>!p.name||list.some((other,j)=>j<i&&other.name.toLowerCase()===p.name.toLowerCase()))
    const field=$('names').children[Math.max(0,i)].querySelector('input')
    field.focus()
    toast(issue)
    return
  }
  const name=$('desc').value.trim(),raw=$('amount').value.trim(),amount=Math.round(Number(raw)*100)
  if(!name)return $('error').textContent='Enter an expense name.'
  if(!/^(?:\d{1,9}(?:\.\d{0,2})?|\.\d{1,2})$/.test(raw)||!amount)return $('error').textContent='Enter a positive amount with up to two decimal places.'
  const everyone=$('between').value==='all',ids=everyone?trip.people.map(p=>p.id):selectedIds()
  if(!ids.length)return $('error').textContent='Choose at least one person.'
  const editing=!!editId
  const msg=commit({type:'bill',count:trip.people.length,bill:{id:editId||randomHex(12),rev:editingRevision,name,amount,payer:$('payer').value,ids,everyone}})
  if(msg)return $('error').textContent=msg
  document.activeElement?.blur()
  clearForm();render();toast(editing?'Expense updated':'Expense added')
}
$('list').onclick=e=>{
  const btn=e.target.closest('button')
  if(!btn)return
  const b=trip.bills.find(b=>b.id===(btn.dataset.edit||btn.dataset.delete))
  if(!b)return
  if(btn.dataset.delete)return ask('Delete expense?','Remove “'+b.name+'” and recalculate the split?','Delete',()=>{
    const err=commit({type:'remove',id:b.id,rev:b.rev});if(err)toast(err)
  })
  editId=b.id;editingRevision=b.rev
  $('desc').value=b.name;$('amount').value=b.amount/100;$('payer').value=b.payer
  $('between').value=b.everyone?'all':'some';$('checks').hidden=b.everyone
  for(const c of $('checks').querySelectorAll('input'))c.checked=b.ids.includes(c.value)
  $('heading').textContent='Edit expense';$('error').textContent=''
  $('cancel').hidden=false;$('add').textContent='Save changes'
  $('desc').focus({preventScroll:true})
  $('expenses').scrollIntoView({block:'start'})
}
function showTab(next){
  tab=next
  render()
  if(phone.matches&&$('summary').getBoundingClientRect().top>16)$('summary').scrollIntoView({block:'start'})
}
$('payments').onclick=()=>showTab('payments')
$('balances').onclick=()=>showTab('balances')
$('out').onclick=e=>{
  if(!e.target.closest('#example')||mode!=='solo')return
  const load=()=>{
    trip=blank()
    ;['Arun','Priya','Kiran','Ravi'].forEach((name,i)=>trip.people[i].name=name)
    trip.bills=['Bus tickets','Train tickets','Auto fare','Food'].map((name,i)=>({name,id:randomHex(12),amount:[180000,120000,35000,65000][i],payer:String(i),ids:['0','1','2','3'],everyone:true,rev:1}))
    clearForm();render()
  }
  if(trip.people.some(p=>p.name)||$('desc').value||$('amount').value)ask('Load example?','Your current entries will be replaced.','Load example',load)
  else load()
}
const balance=p=>p.balance>0?'Gets '+money(p.balance):p.balance<0?'Owes '+money(-p.balance):'Settled'
function textActions(text,isURL){
  $('text').value=text
  $('text').onclick=()=>{if(isURL)$('text').select()}
  $('copy').onclick=async()=>{
    try{await navigator.clipboard.writeText(text)}
    catch{
      $('text').select()
      if(!document.execCommand('copy'))return $('copy').textContent='Select and copy manually'
    }
    $('copy').textContent='Copied'
  }
  if(navigator.share){
    $('send').hidden=false
    $('send').onclick=async()=>{
      try{await navigator.share(isURL?{title:'Join my split',url:text}:{text})}
      catch(e){if(e.name!=='AbortError')$('send').textContent='Use copy instead'}
    }
  }
}
const toolsHTML=label=>'<div class="actions"><button class="secondary" id="send" hidden>Share</button><button class="primary" id="copy">'+label+'</button></div>'
function invitePanel(){
  panel('Invite friends','<p>Anyone with this link can view and edit the split while your tab stays open.</p><input id="text" aria-label="Invite link" readonly><p>Send the link to your group. Each friend can add expenses from their own phone.</p>'+toolsHTML('Copy link'))
  textActions(inviteURL,true)
}
$('invite').onclick=()=>{
  if(mode==='guest')return panel('Live split','<p>You can edit names and expenses. Ask the host to invite more people. Leave this split to clear your screen.</p>')
  if(mode==='host')return invitePanel()
  panel('Invite friends','<p>Creating a temporary invitation…</p>')
  startLive()
}
$('share').onclick=()=>{
  const {total,people,transfers,byId}=split(trip)
  const text=['TripSplit · '+money(total),'',...trip.bills.map(b=>b.name+' — '+money(b.amount)+' paid by '+display(byId.get(b.payer))+(b.everyone?'':' (for '+b.ids.map(id=>display(byId.get(id))).join(', ')+')')),'','Balances',...people.map(p=>display(p)+': paid '+money(p.paid)+', share '+money(p.share)+' · '+balance(p)),'','Who pays whom',...(transfers.length?transfers.map(t=>display(t.from)+' pays '+display(t.to)+' '+money(t.amount)):['All settled'])].join('\n')
  panel('Share summary','<textarea id="text" aria-label="Split summary" readonly></textarea>'+toolsHTML('Copy summary'))
  textActions(text,false)
}
$('help').onclick=()=>panel('How it works','<p><b>Enter your group.</b> Use + or − to change the count. Include yourself and use unique names.</p><p><b>Add each bill.</b> Enter the full amount and who paid. Share it with everyone or choose specific people.</p><p><b>Check the split.</b> Balances shows each person’s share. Who pays whom lists the payments to make. Any extra paise are distributed across the group.</p><p><b>Work together.</b> Invite friends to edit in real time. Keep the host tab open. If a direct connection fails, an encrypted relay briefly queues messages. Undelivered messages expire after 30 seconds.</p><p><b>Keep a copy if needed.</b> Share the summary before the host closes the tab. TripSplit keeps no trip history.</p>')
$('reset').onclick=()=>ask($('resetText').textContent+'?',mode==='host'?'Everyone will disconnect and the split will be cleared.':mode==='guest'?'This will clear the split on your device.':'Clear all names and expenses from this tab?', $('resetText').textContent,()=>endSession())
window.addEventListener('pagehide',()=>endSession())
window.addEventListener('pageshow',e=>{if(e.persisted)endSession()})
function openLink(){
  const code=location.hash.slice(6)
  endSession()
  if(location.hash.startsWith('#live=')){
    history.replaceState(null,'',location.pathname+location.search)
    join(code)
  }
}
// The two sections remain in document order for scrolling and desktop use.
const phone=matchMedia('(max-width:780px), (max-height:500px) and (max-width:980px) and (pointer:coarse)')
const reduced=matchMedia('(prefers-reduced-motion:reduce)')
function updateQuick(){
  if(!phone.matches)return
  const dock=$('quick'),result=$('summary').getBoundingClientRect()
  const atSummary=($('expenses').getBoundingClientRect().top<0&&result.top<Math.max(150,(innerHeight-dock.offsetHeight)*.54))||
    (result.top<innerHeight-dock.offsetHeight-100 && window.scrollY+innerHeight>=document.documentElement.scrollHeight-4)
  const action=$('jump'),target=atSummary?'expenses':'summary'
  if(action.getAttribute('aria-controls')!==target){
    action.setAttribute('aria-controls',target)
    action.textContent=atSummary?'Back to expenses':'View split'
  }
  if(dock.offsetHeight && document.documentElement.style.getPropertyValue('--dock-height')!==dock.offsetHeight+'px')document.documentElement.style.setProperty('--dock-height',dock.offsetHeight+'px')
}
$('jump').onclick=()=>{
  const target=$($('jump').getAttribute('aria-controls'))
  target.focus({preventScroll:true})
  target.scrollIntoView({block:'start',behavior:reduced.matches?'instant':'smooth'})
}
window.addEventListener('scroll',updateQuick,{passive:true})
window.addEventListener('resize',updateQuick)
if(window.ResizeObserver){
  const observer=new ResizeObserver(updateQuick)
  observer.observe($('quick'));observer.observe(document.querySelector('.layout'))
}
$('names').addEventListener('keydown',e=>{
  if(e.key!=='Enter'||e.isComposing)return
  e.preventDefault()
  const next=e.target.closest('label').nextElementSibling
  ;(next?next.querySelector('input'):$('desc')).focus()
})
$('desc').onkeydown=e=>{
  if(e.key==='Enter'&&!e.isComposing){e.preventDefault();$('amount').focus()}
}
$('amount').onkeydown=e=>{
  if(e.key==='Enter'&&!$('payer').value){
    e.preventDefault();e.target.blur();$('payer').focus()
  }
}
window.addEventListener('hashchange',openLink)
openLink()

