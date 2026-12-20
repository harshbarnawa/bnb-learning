import type {PrismaClient,Prisma,RewardKind,RedemptionStatus} from '@prisma/client';

import {grantSubscription,isPaidPlan} from './subscriptions.ts';

export class RewardError extends Error {
 readonly status:number;readonly code:string;
 constructor(status:number,code:string,message:string){super(message);this.status=status;this.code=code}
}
const fail=(status:number,code:string,message:string)=>new RewardError(status,code,message);
type Obj=Record<string,unknown>;
function obj(value:unknown):Obj{if(!value||typeof value!=='object'||Array.isArray(value))throw fail(400,'INVALID_REWARD_INPUT','Provide a valid request.');return value as Obj}
function string(value:unknown,min:number,max:number){return typeof value==='string'&&value.trim().length>=min&&value.trim().length<=max&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value)?value.trim():null}
function integer(value:unknown,min:number,max:number):value is number{return typeof value==='number'&&Number.isInteger(value)&&value>=min&&value<=max}
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
export function parseRedemption(body:unknown){
 const data=obj(body),shipping=data.shipping===undefined?null:obj(data.shipping);
 const recipient=shipping?string(shipping.recipient,2,100):null,deliveryAddress=shipping?string(shipping.address,12,500):null,deliveryPhone=shipping?string(shipping.phone,7,24):null;
 if(typeof data.rewardId!=='string'||!UUID.test(data.rewardId)||typeof data.idempotencyKey!=='string'||!UUID.test(data.idempotencyKey)||!integer(data.expectedCreditCost,1,100000)||shipping&&(!recipient||!deliveryAddress||!deliveryPhone||!/^\+?[0-9 ()-]{7,24}$/.test(deliveryPhone)))throw fail(400,'INVALID_REDEMPTION','Provide the reward, displayed credit cost, unique request ID and valid delivery details.');
 return {rewardId:data.rewardId,idempotencyKey:data.idempotencyKey.toLowerCase(),expectedCreditCost:data.expectedCreditCost,recipient,deliveryAddress,deliveryPhone};
}
export function parseRewardSettings(body:unknown,kind:RewardKind){
 const data=obj(body),title=string(data.title,2,100),description=string(data.description,5,500);
 if(!title||!description||!integer(data.creditCost,0,100000)||!integer(data.stock,0,100000)||typeof data.active!=='boolean')throw fail(400,'INVALID_REWARD_INPUT','Enter title, description, credit cost, available inventory and active status.');
 if(data.active&&data.creditCost===0)throw fail(400,'INVALID_REWARD_INPUT','Set a positive credit cost before publishing.');
 const subscriptionPlan=kind==='SUBSCRIPTION'&&isPaidPlan(data.subscriptionPlan)?data.subscriptionPlan:null;
 const subscriptionDays=kind==='SUBSCRIPTION'&&integer(data.subscriptionDays,1,365)?data.subscriptionDays:null;
 if(kind==='SUBSCRIPTION'&&(!subscriptionPlan||!subscriptionDays))throw fail(409,'INVALID_SUBSCRIPTION_REWARD','Choose an eligible paid plan and duration (1–365 days).');
 return {title,description,creditCost:data.creditCost,stock:data.stock,active:data.active,subscriptionPlan,subscriptionDays};
}
export function parseRewardCreate(body:unknown){
 const data=obj(body);
 if(typeof data.slug!=='string'||! /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(data.slug)||data.slug.length>60||!(data.kind==='MERCHANDISE'||data.kind==='SUBSCRIPTION'))throw fail(400,'INVALID_REWARD_INPUT','Use a unique lowercase reward slug and valid reward kind.');
 return {slug:data.slug,kind:data.kind as RewardKind,...parseRewardSettings(data,data.kind)};
}
export function parseFulfillment(body:unknown){
 const data=obj(body);
 if(data.status!=='PROCESSING'&&data.status!=='FULFILLED'&&data.status!=='CANCELLED')throw fail(400,'INVALID_STATUS','Choose PROCESSING, FULFILLED or CANCELLED.');
 const reference=data.status==='FULFILLED'?string(data.reference,2,120):null;
 if(data.status==='FULFILLED'&&!reference)throw fail(400,'REFERENCE_REQUIRED','Enter a delivery or handover reference after fulfillment.');
 return {status:data.status,reference} as const;
}

const historySelect={id:true,rewardId:true,rewardTitle:true,kind:true,creditCost:true,status:true,reference:true,createdAt:true,updatedAt:true,events:{orderBy:{createdAt:'asc' as const},select:{id:true,status:true,createdAt:true}}} as const;
const adminListSelect={...historySelect,user:{select:{id:true,username:true}}} as const;
const adminDetailSelect={...adminListSelect,recipient:true,deliveryAddress:true,deliveryPhone:true} as const;
export const catalogSelect={id:true,slug:true,title:true,description:true,kind:true,creditCost:true,stock:true,subscriptionPlan:true,subscriptionDays:true} as const;
type Tx=Prisma.TransactionClient;
async function serializable<T>(db:PrismaClient,operation:(tx:Tx)=>Promise<T>):Promise<T>{
 for(let attempt=0;attempt<4;attempt++){
  try{return await db.$transaction(operation,{isolationLevel:'Serializable'})}
  catch(e){
   const code=e&&typeof e==='object'&&'code' in e?e.code:null;
   if(code!=='P2034'&&code!=='P2002')throw e;
   if(attempt===3)throw fail(503,'REWARD_BUSY','The rewards store is busy. Retry the same request.');
  }
 }
 throw fail(503,'REWARD_BUSY','Please try again.');
}
export async function listRewards(db:PrismaClient){
 return db.reward.findMany({where:{active:true,creditCost:{gt:0},OR:[{kind:'MERCHANDISE'},{kind:'SUBSCRIPTION',subscriptionPlan:{in:['PLUS','PRO']},subscriptionDays:{gt:0}}]},orderBy:[{creditCost:'asc'},{title:'asc'}],select:catalogSelect});
}
export async function listRedemptions(db:PrismaClient,userId:string){
 return db.redemption.findMany({where:{userId},orderBy:{createdAt:'desc'},take:100,select:historySelect});
}
export async function creditHistory(db:PrismaClient|Tx,userId:string,positiveOnly=false){
 const events=await db.creditEvent.findMany({where:{userId,...(positiveOnly?{delta:{gt:0}}:{})},orderBy:[{createdAt:'desc'},{id:'desc'}],take:positiveOnly?20:100,select:{id:true,sourceKey:true,delta:true,createdAt:true}});
 return events.map(({sourceKey,...e})=>({...e,kind:sourceKey.startsWith('daily:checkin:')?'CHECK_IN':sourceKey.startsWith('daily:quiz:')?'QUIZ':sourceKey.startsWith('idea:')?'IDEA':sourceKey.startsWith('project:')?'PROJECT':sourceKey.startsWith('verified-task:')?'VERIFIED_TASK':sourceKey.startsWith('redemption-refund:')?'REFUND':sourceKey.startsWith('redemption:')?'REDEMPTION':'OTHER'}));
}
export async function redeemReward(db:PrismaClient,userId:string,input:ReturnType<typeof parseRedemption>){
 return serializable(db,async tx=>{
  const replay=await tx.redemption.findUnique({where:{userId_idempotencyKey:{userId,idempotencyKey:input.idempotencyKey}},select:historySelect});
  if(replay){if(replay.rewardId!==input.rewardId||replay.creditCost!==input.expectedCreditCost)throw fail(409,'IDEMPOTENCY_CONFLICT','This request ID has already been used for another redemption.');return {redemption:replay,replayed:true}}
  const reward=await tx.reward.findUnique({where:{id:input.rewardId}});
  if(!reward||!reward.active||reward.creditCost<1)throw fail(404,'REWARD_UNAVAILABLE','This reward is not available.');
  if(reward.kind==='MERCHANDISE'&&(!input.recipient||!input.deliveryAddress||!input.deliveryPhone))throw fail(400,'INVALID_REDEMPTION','Delivery details are required for merchandise.');
  if(reward.kind==='SUBSCRIPTION'&&(!isPaidPlan(reward.subscriptionPlan)||!reward.subscriptionDays))throw fail(409,'INVALID_SUBSCRIPTION_REWARD','This reward is not configured.');
  if(reward.creditCost!==input.expectedCreditCost)throw fail(409,'PRICE_CHANGED','The reward credit cost changed. Refresh the store before confirming.');
  if(reward.stock<1)throw fail(409,'OUT_OF_STOCK','This reward is out of stock.');
  const balance=await tx.creditEvent.aggregate({where:{userId},_sum:{delta:true}});
  if((balance._sum.delta??0)<reward.creditCost)throw fail(409,'INSUFFICIENT_CREDITS','You do not have enough verified credits for this reward.');
  const reserved=await tx.reward.updateMany({where:{id:reward.id,revision:reward.revision,active:true,stock:{gt:0}},data:{stock:{decrement:1},revision:{increment:1}}});
  if(reserved.count!==1)throw fail(409,'REWARD_CHANGED','Availability changed. Refresh the store.');
  const redemption=await tx.redemption.create({data:{userId,rewardId:reward.id,idempotencyKey:input.idempotencyKey,rewardTitle:reward.title,kind:reward.kind,creditCost:reward.creditCost,recipient:reward.kind==='MERCHANDISE'?input.recipient:null,deliveryAddress:reward.kind==='MERCHANDISE'?input.deliveryAddress:null,deliveryPhone:reward.kind==='MERCHANDISE'?input.deliveryPhone:null,status:reward.kind==='SUBSCRIPTION'?'FULFILLED':'REQUESTED'}});
  await tx.creditEvent.create({data:{userId,sourceKey:'redemption:'+redemption.id,delta:-reward.creditCost}});
  await tx.redemptionEvent.create({data:{redemptionId:redemption.id,actorId:userId,status:'REQUESTED'}});
  if(reward.kind==='SUBSCRIPTION'&&isPaidPlan(reward.subscriptionPlan)&&reward.subscriptionDays){
   const grant=await grantSubscription(tx,userId,reward.subscriptionPlan,reward.subscriptionDays,'redemption:'+redemption.id);
   await tx.redemption.update({where:{id:redemption.id},data:{reference:reward.subscriptionPlan+' access until '+grant.endsAt.toISOString().slice(0,10)}});
   await tx.redemptionEvent.create({data:{redemptionId:redemption.id,actorId:userId,status:'FULFILLED'}});
  }
  return {redemption:await tx.redemption.findUniqueOrThrow({where:{id:redemption.id},select:historySelect}),replayed:false};
 });
}
export async function adminRewards(db:PrismaClient){return db.reward.findMany({orderBy:{createdAt:'desc'}})}
export async function createReward(db:PrismaClient,body:unknown){return db.reward.create({data:parseRewardCreate(body)})}
export async function updateReward(db:PrismaClient,id:string,body:unknown){
 const data=obj(body);
 if(!integer(data.revision,1,2147483646))throw fail(400,'REVISION_REQUIRED','Include the current reward revision.');
 const reward=await db.reward.findUnique({where:{id}});
 if(!reward)throw fail(404,'NOT_FOUND','Reward not found.');
 const settings=parseRewardSettings(data,reward.kind);
 const result=await db.reward.updateMany({where:{id,revision:data.revision},data:{...settings,revision:{increment:1}}});
 if(result.count!==1)throw fail(409,'REWARD_CHANGED','Reward inventory or settings changed. Reload before editing.');
 return db.reward.findUniqueOrThrow({where:{id}});
}
export async function adminRedemptions(db:PrismaClient){return db.redemption.findMany({orderBy:{createdAt:'desc'},take:100,select:adminListSelect})}
export async function adminRedemption(db:PrismaClient,id:string){
 const row=await db.redemption.findUnique({where:{id},select:adminDetailSelect});
 if(!row)throw fail(404,'NOT_FOUND','Redemption not found.');return row;
}
export async function transitionRedemption(db:PrismaClient,actorId:string,id:string,desired:RedemptionStatus,reference:string|null,adminMode:boolean){
 return serializable(db,async tx=>{
  const actor=await tx.user.findUnique({where:{id:actorId},select:{role:true}});
  if(!actor||adminMode&&actor.role!=='ADMIN')throw fail(403,'ADMIN_REQUIRED','Administrator access required.');
  const row=await tx.redemption.findUnique({where:{id}});
  if(!row||!adminMode&&row.userId!==actorId)throw fail(404,'NOT_FOUND','Redemption not found.');
  if(!adminMode&&desired!=='CANCELLED')throw fail(403,'NOT_ALLOWED','Students can only cancel a pending request.');
  if(row.status===desired)return tx.redemption.findUniqueOrThrow({where:{id},select:historySelect});
  const allowed=adminMode
   ?row.status==='REQUESTED'&&(desired==='PROCESSING'||desired==='CANCELLED')||row.status==='PROCESSING'&&(desired==='FULFILLED'||desired==='CANCELLED')
   :row.status==='REQUESTED'&&desired==='CANCELLED';
  if(!allowed)throw fail(409,'INVALID_TRANSITION','This redemption cannot change to that status.');
  if(desired==='FULFILLED'&&!reference)throw fail(400,'REFERENCE_REQUIRED','A fulfillment reference is required.');
  const terminal=desired==='CANCELLED'||desired==='FULFILLED';
  const changed=await tx.redemption.updateMany({where:{id,status:row.status},data:{status:desired,reference:desired==='FULFILLED'?reference:null,...(terminal?{recipient:null,deliveryAddress:null,deliveryPhone:null}:{})}});
  if(changed.count!==1)throw fail(409,'REDEMPTION_CHANGED','The redemption status changed. Refresh the page.');
  if(desired==='CANCELLED'){
   await tx.reward.update({where:{id:row.rewardId},data:{stock:{increment:1},revision:{increment:1}}});
   await tx.creditEvent.create({data:{userId:row.userId,sourceKey:'redemption-refund:'+row.id,delta:row.creditCost}});
  }
  await tx.redemptionEvent.create({data:{redemptionId:row.id,actorId,status:desired}});
  return tx.redemption.findUniqueOrThrow({where:{id},select:historySelect});
 });
}
