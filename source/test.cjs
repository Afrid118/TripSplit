const assert=require('node:assert/strict')
const split=require('./public/split.js')
const people=['A','B','C','D'].map(id=>({id})),ids=people.map(p=>p.id)
const four=split({people,bills:[180000,120000,35000,65000].map((amount,i)=>({payer:ids[i],amount,ids}))})
assert.deepEqual(four.transfers.map(t=>[t.from.id,t.to.id,t.amount]),[['C','A',65000],['D','A',15000],['D','B',20000]])
assert.deepEqual(split({people,bills:[{payer:'A',ids:ids.slice(1),amount:10000}]}).people.map(p=>p.share),[0,3334,3333,3333])
for(let n=2;n<=50;n++){
 const people=Array.from({length:n},(_,id)=>({id})),bills=[]
 for(let k=0;k<150;k++){
   const payer=k%n,ids=people.filter(p=>(k+p.id)%3).map(p=>p.id)
   bills.push({payer,ids:ids.length?ids:[payer],amount:1+k*1017})
 }
 const a=split({people,bills}),balances=a.people.map(p=>p.balance)
 assert.equal(a.total,a.people.reduce((s,p)=>s+p.share,0))
 for(const t of a.transfers){balances[t.from.id]+=t.amount;balances[t.to.id]-=t.amount;assert(t.amount>0)}
 assert(balances.every(b=>b===0))
}
console.log('Split tests passed')
