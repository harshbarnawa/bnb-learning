import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {PrismaClient} from '@prisma/client';
import {applyProviderLink} from '../../apps/api/src/payments.ts';

const db=new PrismaClient();
const base='http://127.0.0.1:4000/api/v1';
async function call(path,method='GET',body,cookie=''){
 const response=await fetch(base+path,{method,headers:{'x-bnb-request':'1',...(cookie?{cookie}:{}),...(body!==undefined?{'content-type':'application/json'}:{})},...(body!==undefined?{body:JSON.stringify(body)}:{})});
 return {response,data:await response.json()};
}
const shipping={recipient:'CI Learner',address:'123 Test Street, Test City, 123456, India',phone:'+911234567890'};
const suffix=Date.now().toString(36);
async function register(prefix){
 const result=await call('/auth/register','POST',{name:'CI '+prefix,username:prefix+suffix,email:prefix+suffix+'@example.com',password:'test-password-123456',role:'ADMIN'});
 assert.equal(result.response.status,201);assert.equal(result.data.data.role,'STUDENT');
 return {id:result.data.data.id,cookie:result.response.headers.get('set-cookie').split(';')[0]};
}
const balance=async user=>(await call('/dashboard','GET',undefined,user.cookie)).data.data.credits;

test('reward stock, credit debits, idempotency, private history, cancellation and authorized fulfillment',async()=>{
 try{
  assert.equal((await call('/redemptions')).response.status,401);
  assert.equal((await call('/credits/history')).response.status,401);
  assert.equal((await call('/admin/rewards')).response.status,401);
  const initial=await call('/rewards');assert.equal(initial.response.status,200);assert.equal(initial.data.data.some(r=>r.slug==='bnb-tshirt'),false);const launch=initial.data.data.find(r=>r.slug==='plus-30-days');assert.deepEqual([launch.creditCost,launch.subscriptionDays,launch.stock],[200,30,5]);
  const a=await register('rwa_'),b=await register('rwb_'),admin=await register('rwx_');
  assert.equal((await call('/admin/rewards','GET',undefined,a.cookie)).response.status,403);
  await db.user.update({where:{id:admin.id},data:{role:'ADMIN'}});
  const drafts=await call('/admin/rewards','GET',undefined,admin.cookie);assert.equal(drafts.response.status,200);
  const subscription=drafts.data.data.find(r=>r.kind==='SUBSCRIPTION');assert.ok(subscription);
  assert.equal((await call('/admin/rewards/'+subscription.id,'PATCH',{revision:subscription.revision,title:subscription.title,description:subscription.description,creditCost:10,stock:1,active:true},admin.cookie)).response.status,409);
  const configuration={slug:'ci-reward-'+suffix,title:'Test merchandise',description:'Disposable test inventory only',kind:'MERCHANDISE',creditCost:4,stock:2,active:false};
  const created=await call('/admin/rewards','POST',configuration,admin.cookie);assert.equal(created.response.status,201);
  const reward=created.data.data;
  assert.equal((await call('/rewards')).data.data.some(r=>r.id===reward.id),false);
  const published=await call('/admin/rewards/'+reward.id,'PATCH',{...configuration,active:true,revision:reward.revision},admin.cookie);assert.equal(published.response.status,200);
  assert.equal((await call('/admin/rewards/'+reward.id,'PATCH',{...configuration,active:false,revision:reward.revision},admin.cookie)).response.status,409);
  assert.equal((await call('/rewards')).data.data.find(r=>r.id===reward.id).stock,2);
  await db.creditEvent.create({data:{userId:a.id,sourceKey:'ci-fixture-credit',delta:5}});
  const input=(key=randomUUID(),cost=4)=>({rewardId:reward.id,idempotencyKey:key,expectedCreditCost:cost,shipping});
  assert.equal((await call('/redemptions','POST',input(),b.cookie)).response.status,409);
  assert.equal((await call('/redemptions','POST',input(randomUUID(),3),a.cookie)).response.status,409);
  const bodies=[input(),input()];
  const attempts=await Promise.all(bodies.map(body=>call('/redemptions','POST',body,a.cookie)));
  assert.equal(attempts.filter(r=>r.response.status===201).length,1);
  assert.equal(attempts.filter(r=>r.response.status===409).length,1);
  const index=attempts.findIndex(r=>r.response.status===201),order=attempts[index].data.data.redemption;
  assert.equal(await balance(a),1);
  const repeat=await call('/redemptions','POST',bodies[index],a.cookie);
  assert.equal(repeat.response.status,200);assert.equal(repeat.data.data.replayed,true);assert.equal(repeat.data.data.redemption.id,order.id);
  assert.equal(await balance(a),1);assert.equal((await db.reward.findUnique({where:{id:reward.id}})).stock,1);
  const history=await call('/redemptions','GET',undefined,a.cookie);assert.equal(history.data.data.length,1);
  assert.equal(JSON.stringify(history.data).includes(shipping.address),false);assert.equal(JSON.stringify(history.data).includes(shipping.phone),false);
  assert.deepEqual((await call('/redemptions','GET',undefined,b.cookie)).data.data,[]);
  assert.equal((await call('/redemptions/'+order.id+'/cancel','POST',undefined,b.cookie)).response.status,404);
  assert.equal((await call('/admin/redemptions/'+order.id,'GET',undefined,a.cookie)).response.status,403);
  const adminList=await call('/admin/redemptions','GET',undefined,admin.cookie);
  assert.equal(JSON.stringify(adminList.data).includes(shipping.address),false);
  const detail=await call('/admin/redemptions/'+order.id,'GET',undefined,admin.cookie);assert.equal(detail.data.data.deliveryAddress,shipping.address);
  const cancelled=await Promise.all([1,2].map(()=>call('/redemptions/'+order.id+'/cancel','POST',undefined,a.cookie)));
  assert.ok(cancelled.every(r=>r.response.status===200));
  assert.equal(await balance(a),5);assert.equal((await db.reward.findUnique({where:{id:reward.id}})).stock,2);
  assert.equal(await db.creditEvent.count({where:{userId:a.id,sourceKey:'redemption-refund:'+order.id}}),1);
  assert.equal((await db.redemption.findUnique({where:{id:order.id}})).deliveryAddress,null);
  assert.equal((await call('/redemptions','POST',bodies[index],a.cookie)).data.data.redemption.status,'CANCELLED');
  // Distinct funded learners race for one available item.
  const live=await db.reward.findUnique({where:{id:reward.id}});
  assert.equal((await call('/admin/rewards/'+reward.id,'PATCH',{...configuration,stock:1,active:true,revision:live.revision},admin.cookie)).response.status,200);
  await db.creditEvent.create({data:{userId:b.id,sourceKey:'ci-fixture-credit',delta:5}});
  const buyers=[a,b],race=await Promise.all(buyers.map(user=>call('/redemptions','POST',input(),user.cookie)));
  assert.equal(race.filter(r=>r.response.status===201).length,1);
  const winnerIndex=race.findIndex(r=>r.response.status===201),winner=buyers[winnerIndex],other=buyers[1-winnerIndex],second=race[winnerIndex].data.data.redemption;
  assert.equal(await balance(winner),1);assert.equal(await balance(other),5);assert.equal((await db.reward.findUnique({where:{id:reward.id}})).stock,0);
  assert.equal((await call('/admin/redemptions/'+second.id,'PATCH',{status:'FULFILLED',reference:'test'},admin.cookie)).response.status,409);
  assert.equal((await call('/admin/redemptions/'+second.id,'PATCH',{status:'PROCESSING'},admin.cookie)).response.status,200);
  assert.equal((await call('/redemptions/'+second.id+'/cancel','POST',undefined,winner.cookie)).response.status,409);
  assert.equal((await call('/admin/redemptions/'+second.id,'PATCH',{status:'FULFILLED'},admin.cookie)).response.status,400);
  const fulfilled=await call('/admin/redemptions/'+second.id,'PATCH',{status:'FULFILLED',reference:'CI-handover'},admin.cookie);
  assert.equal(fulfilled.response.status,200);assert.equal(fulfilled.data.data.status,'FULFILLED');
  assert.deepEqual(fulfilled.data.data.events.map(e=>e.status),['REQUESTED','PROCESSING','FULFILLED']);
  assert.equal((await call('/admin/redemptions/'+second.id,'PATCH',{status:'FULFILLED',reference:'CI-handover'},admin.cookie)).response.status,200);
  assert.equal((await call('/admin/redemptions/'+second.id,'PATCH',{status:'CANCELLED'},admin.cookie)).response.status,409);
  assert.equal((await db.redemption.findUnique({where:{id:second.id}})).deliveryPhone,null);
  assert.equal(await balance(winner),1);
  const creditEvents=await call('/credits/history','GET',undefined,a.cookie);
  assert.ok(creditEvents.data.data.some(e=>e.kind==='REDEMPTION'&&e.delta===-4));
  assert.ok(creditEvents.data.data.some(e=>e.kind==='REFUND'&&e.delta===4));
  assert.equal(JSON.stringify(creditEvents.data).includes(shipping.address),false);
  // A subscription reward grants access atomically without shipping or external payment.
  assert.equal((await call('/subscriptions/me','GET',undefined,a.cookie)).data.data.plan,'FREE');
  assert.equal((await call('/subscriptions/checkout','POST',{plan:'PLUS',expectedAmount:100},a.cookie)).response.status,503);
  assert.equal((await call('/subscriptions/me')).response.status,401);
  await db.creditEvent.create({data:{userId:a.id,sourceKey:'ci-subscription-credit',delta:200}});
  const subscriptionLive=await call('/admin/rewards/'+subscription.id,'PATCH',{revision:subscription.revision,title:subscription.title,description:subscription.description,creditCost:200,stock:2,active:true,subscriptionPlan:'PLUS',subscriptionDays:30},admin.cookie);
  assert.equal(subscriptionLive.response.status,200);
  const before=await balance(a);
  const subBody={rewardId:subscription.id,idempotencyKey:randomUUID(),expectedCreditCost:200};
  assert.equal((await call('/redemptions','POST',{...subBody,expectedCreditCost:500},a.cookie)).response.status,409);
  assert.equal(await balance(a),before);
  const sub=await call('/redemptions','POST',subBody,a.cookie);
  assert.equal(sub.response.status,201);assert.equal(sub.data.data.redemption.status,'FULFILLED');
  assert.equal(await balance(a),before-200);
  const again=await call('/redemptions','POST',subBody,a.cookie);assert.equal(again.response.status,200);
  assert.equal(await db.subscriptionGrant.count({where:{userId:a.id}}),1);
  assert.equal((await call('/redemptions/'+sub.data.data.redemption.id+'/cancel','POST',undefined,a.cookie)).response.status,409);
  const member=(await call('/subscriptions/me','GET',undefined,a.cookie)).data.data;assert.equal(member.plan,'PLUS');
  const enroll=await call('/projects/store/enroll','POST',undefined,a.cookie);assert.equal(enroll.response.status,200);
  assert.equal((await call('/projects/store/enroll','POST',undefined,b.cookie)).response.status,403);
  // Provider confirmation is simulated in the disposable database; never contact Razorpay in CI.
  const checkout=await db.paymentCheckout.create({data:{userId:a.id,plan:'PRO',amount:12300,mode:'TEST',expiresAt:new Date(Date.now()+3600000),activeKey:a.id}});
  const link={id:'plink_Test123',reference_id:checkout.id,amount:12300,amount_paid:12300,currency:'INR',status:'paid',short_url:'https://rzp.io/i/test'};
  await assert.rejects(()=>applyProviderLink(db,checkout.id,'TEST',{...link,amount_paid:100}),{code:'GATEWAY_MISMATCH'});
  assert.equal((await call('/subscriptions/payments/'+checkout.id+'/refresh','POST',undefined,b.cookie)).response.status,404);
  const confirmed=await Promise.all([applyProviderLink(db,checkout.id,'TEST',link),applyProviderLink(db,checkout.id,'TEST',link)]);
  assert.ok(confirmed.every(x=>x.state==='PAID'));
  assert.equal(await db.subscriptionGrant.count({where:{sourceKey:'payment:'+checkout.id}}),1);
  assert.equal((await call('/subscriptions/me','GET',undefined,a.cookie)).data.data.plan,'PRO');
  // Expire both grants; the project enrollment survives but access is blocked until renewed.
  await db.subscriptionGrant.updateMany({where:{userId:a.id},data:{startsAt:new Date(Date.now()-86400000*2),endsAt:new Date(Date.now()-1000)}});
  assert.equal((await call('/subscriptions/me','GET',undefined,a.cookie)).data.data.plan,'FREE');
  assert.equal((await call('/enrollments/'+enroll.data.data.id,'GET',undefined,a.cookie)).response.status,403);
  assert.equal(await db.enrollment.count({where:{id:enroll.data.data.id,userId:a.id}}),1);
 }finally{await db.$disconnect()}
});
