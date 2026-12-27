// All monetary values are integer paise. Rotate the first extra paisa across shared bills.
function split(trip){
  const people=trip.people.map(p=>({...p,paid:0,share:0}))
  const byId=new Map(people.map(p=>[p.id,p]))
  let total=0,offset=0,all=true
  for(const bill of trip.bills){
    const n=bill.ids.length
    if(n!==people.length) all=false
    byId.get(bill.payer).paid+=bill.amount
    total+=bill.amount
    const base=Math.floor(bill.amount/n),extra=bill.amount%n
    for(let j=0;j<n;j++) byId.get(bill.ids[(j+offset)%n]).share+=base+(j<extra?1:0)
    offset=(offset+extra)%people.length
  }
  for(const p of people) p.balance=p.paid-p.share
  const debts=people.filter(p=>p.balance<0).map(p=>({p,left:-p.balance})).sort((a,b)=>b.left-a.left)
  const credits=people.filter(p=>p.balance>0).map(p=>({p,left:p.balance})).sort((a,b)=>b.left-a.left)
  let transfers=[],i=0
  for(const debt of debts){
    while(debt.left){
      const credit=credits[i], amount=Math.min(debt.left,credit.left)
      transfers.push({from:debt.p,to:credit.p,amount})
      debt.left-=amount
      credit.left-=amount
      if(!credit.left) i++
    }
  }
  return {people,total,transfers,all,byId}
}
if(typeof module!=='undefined')module.exports=split
