import type {PrismaClient,Prisma,Plan} from '@prisma/client';
type Db=PrismaClient|Prisma.TransactionClient;
export type PaidPlan='PLUS'|'PRO';
export const isPaidPlan=(value:unknown):value is PaidPlan=>value==='PLUS'||value==='PRO';
const rank:Record<Plan,number>={FREE:0,PLUS:1,PRO:2};
export const allowsPlan=(actual:Plan,required:Plan)=>rank[actual]>=rank[required];
export class SubscriptionError extends Error {
 readonly status:number;readonly code:string;
 constructor(status:number,code:string,message:string){super(message);this.status=status;this.code=code}
}
export const subscriptionError=(status:number,code:string,message:string)=>new SubscriptionError(status,code,message);
export async function membership(db:Db,userId:string,now=new Date()){
 const rows=await db.subscriptionGrant.findMany({where:{userId,endsAt:{gt:now}},orderBy:{endsAt:'desc'},select:{plan:true,startsAt:true,endsAt:true}});
 const active=rows.filter(r=>r.startsAt<=now);
 const plan:Plan=active.some(r=>r.plan==='PRO')?'PRO':active.some(r=>r.plan==='PLUS')?'PLUS':'FREE';
 const expiresAt=plan==='FREE'?null:rows.find(r=>r.plan===plan)?.endsAt??null;
 return {plan,expiresAt,grants:rows};
}
export async function canAccess(db:Db,userId:string,required:Plan,now=new Date()){
 if(required==='FREE')return true;
 // Testing access follows the current role, without creating or extending a paid grant.
 const actor=await db.user.findUnique({where:{id:userId},select:{role:true}});
 if(actor?.role==='ADMIN')return true;
 return allowsPlan((await membership(db,userId,now)).plan,required);
}
// Call inside a serializable transaction, alongside the debit or confirmed payment.
export async function grantSubscription(tx:Prisma.TransactionClient,userId:string,plan:PaidPlan,days:number,sourceKey:string,now=new Date()){
 if(!isPaidPlan(plan)||!Number.isInteger(days)||days<1||days>365)throw subscriptionError(400,'INVALID_PLAN','Invalid subscription duration or tier.');
 const previous=await tx.subscriptionGrant.findUnique({where:{sourceKey}});
 if(previous){
  if(previous.userId!==userId||previous.plan!==plan)throw subscriptionError(409,'GRANT_CONFLICT','Subscription source is already assigned.');
  return previous;
 }
 const latest=await tx.subscriptionGrant.findFirst({where:{userId,plan,endsAt:{gt:now}},orderBy:{endsAt:'desc'}});
 const startsAt=latest?.endsAt??now;
 return tx.subscriptionGrant.create({data:{userId,plan,sourceKey,startsAt,endsAt:new Date(startsAt.getTime()+days*86400000)}});
}
export async function subscriptionTransaction<T>(db:PrismaClient,run:(tx:Prisma.TransactionClient)=>Promise<T>):Promise<T>{
 for(let i=0;i<4;i++){
  try{return await db.$transaction(run,{isolationLevel:'Serializable'})}
  catch(e){const code=e&&typeof e==='object'&&'code'in e?e.code:null;if(code!=='P2034'&&code!=='P2002')throw e;if(i===3)throw subscriptionError(503,'SUBSCRIPTION_BUSY','Retry this request shortly.')}
 }
 throw subscriptionError(503,'SUBSCRIPTION_BUSY','Retry this request shortly.');
}
