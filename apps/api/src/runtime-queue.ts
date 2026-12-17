import type {PrismaClient,Prisma,RuntimeJob} from '@prisma/client';
import {randomUUID} from 'node:crypto';
import {VerificationError,potentialCredits} from './verification.ts';

export const runtimeEnabled=()=>process.env.RUNTIME_VERIFICATION_ENABLED==='true';
export function hasRuntimeChecker(slug:string,version:number,phase:number,key:string){
 return slug==='todo'&&version===1&&phase===1&&key==='dependencies';
}
export const publicJobSelect={id:true,state:true,message:true,commitSha:true,createdAt:true,updatedAt:true} as const;
type Evidence={repositoryId:string;repositoryFullName:string;commitSha:string};
type Tx=Prisma.TransactionClient;
const leaseMs=4*60*1000;
const queueMs=15*60*1000;
const problem=(status:number,code:string,message:string)=>new VerificationError(status,code,message);
function dailyLimit(){
 const n=Number(process.env.RUNTIME_DAILY_JOB_LIMIT??8);
 return Number.isInteger(n)&&n>=1&&n<=50?n:8;
}
async function runtimeContext(tx:Tx,userId:string,enrollmentId:string,taskId:string){
 const enrollment=await tx.enrollment.findFirst({where:{id:enrollmentId,userId},include:{project:true,version:true,proof:true}});
 const task=enrollment&&await tx.task.findFirst({where:{id:taskId,phase:{versionId:enrollment.versionId}},include:{phase:true}});
 if(!enrollment||!task||enrollment.version.projectId!==enrollment.projectId)throw problem(404,'NOT_FOUND','Task not found.');
 if(enrollment.version.accessTier!=='FREE'||!hasRuntimeChecker(enrollment.project.slug,enrollment.version.number,task.phase.position,task.logicalKey))throw problem(409,'CHECK_UNAVAILABLE','This task has no runtime checker.');
 const prerequisite=await tx.taskCompletion.findFirst({where:{enrollmentId,task:{phaseId:task.phaseId,logicalKey:'setup'}}});
 if(!prerequisite||!enrollment.proof?.repositoryId||prerequisite.repositoryId!==enrollment.proof.repositoryId)throw problem(409,'PREREQUISITE_REQUIRED','Verify Initialize React first.');
 return {enrollment,task,proof:enrollment.proof};
}
export async function expireRuntimeJobs(db:PrismaClient,now=new Date()){
 await db.runtimeJob.updateMany({where:{OR:[{state:'QUEUED',createdAt:{lt:new Date(now.getTime()-queueMs)}},{state:'RUNNING',leaseExpiresAt:{lte:now}}]},data:{state:'ERROR',activeKey:null,leaseToken:null,leaseExpiresAt:null,message:'Verification expired. Please try again.'}});
}
export async function queueRuntimeJob(db:PrismaClient,userId:string,enrollmentId:string,taskId:string,evidence:Evidence){
 await expireRuntimeJobs(db);
 const activeKey=enrollmentId+':'+taskId;
 for(let attempt=0;attempt<3;attempt++){
  try{return await db.$transaction(async tx=>{
   const {proof}=await runtimeContext(tx,userId,enrollmentId,taskId);
   if(proof.repositoryId!==evidence.repositoryId)throw problem(409,'REPOSITORY_LOCKED','Use the same repository you verified during setup.');
   const existing=await tx.runtimeJob.findUnique({where:{activeKey},select:publicJobSelect});
   if(existing)return existing;
   if(await tx.taskCompletion.findUnique({where:{enrollmentId_taskId:{enrollmentId,taskId}}}))throw problem(409,'ALREADY_VERIFIED','This task is already verified.');
   const since=new Date(Date.now()-24*60*60*1000);
   const global=await tx.runtimeJob.count({where:{createdAt:{gte:since}}});
   const personal=await tx.runtimeJob.count({where:{createdAt:{gte:since},enrollment:{userId}}});
   if(global>=dailyLimit()||personal>=3)throw problem(429,'RUNTIME_QUOTA','Daily runtime verification limit reached. Try again tomorrow.');
   return tx.runtimeJob.create({data:{enrollmentId,taskId,...evidence,activeKey},select:publicJobSelect});
  },{isolationLevel:'Serializable'})}
  catch(e){
   const code=e&&typeof e==='object'&&'code' in e?e.code:null;
   if(code!=='P2034'&&code!=='P2002')throw e;
   if(attempt===2)throw problem(503,'QUEUE_BUSY','Verification queue is busy. Try again shortly.');
  }
 }
 throw problem(503,'QUEUE_BUSY','Verification queue is busy.');
}
export async function claimRuntimeJob(db:PrismaClient):Promise<RuntimeJob|null>{
 await expireRuntimeJobs(db);
 const next=await db.runtimeJob.findFirst({where:{state:'QUEUED'},orderBy:{createdAt:'asc'}});
 if(!next)return null;
 const leaseToken=randomUUID(),leaseExpiresAt=new Date(Date.now()+leaseMs);
 const changed=await db.runtimeJob.updateMany({where:{id:next.id,state:'QUEUED'},data:{state:'RUNNING',leaseToken,leaseExpiresAt,message:'Installing, building and checking the server in isolation.'}});
 return changed.count===1?db.runtimeJob.findUnique({where:{id:next.id}}):null;
}
export type RuntimeOutcome={state:'PASSED'|'FAILED'|'ERROR';message:string};
// Only a trusted worker calls this. The lease check, task completion and award commit atomically.
export async function finishRuntimeJob(db:PrismaClient,jobId:string,leaseToken:string,outcome:RuntimeOutcome){
 return db.$transaction(async tx=>{
  const job=await tx.runtimeJob.findUnique({where:{id:jobId},include:{enrollment:{select:{userId:true}}}});
  if(!job)return false;
  const changed=await tx.runtimeJob.updateMany({where:{id:jobId,state:'RUNNING',leaseToken,leaseExpiresAt:{gt:new Date()}},data:{state:outcome.state,message:outcome.message.slice(0,240),activeKey:null,leaseToken:null,leaseExpiresAt:null}});
  if(changed.count!==1)return false;
  if(outcome.state!=='PASSED')return true;
  const {enrollment,task,proof}=await runtimeContext(tx,job.enrollment.userId,job.enrollmentId,job.taskId);
  const locked=await tx.repositoryProof.updateMany({where:{enrollmentId:job.enrollmentId,repositoryId:job.repositoryId,token:proof.token},data:{repositoryFullName:job.repositoryFullName}});
  if(locked.count!==1)throw problem(409,'REPOSITORY_LOCKED','Linked repository changed.');
  if(await tx.taskCompletion.findUnique({where:{enrollmentId_taskId:{enrollmentId:job.enrollmentId,taskId:job.taskId}}}))return true;
  const xp=task.eligible?task.xp:0,credits=potentialCredits(enrollment.version.difficulty,task.eligible,enrollment.version.accessTier);
  await tx.taskCompletion.create({data:{enrollmentId:job.enrollmentId,taskId:job.taskId,repositoryId:job.repositoryId,commitSha:job.commitSha,xp,credits}});
  if(credits)await tx.creditEvent.create({data:{userId:enrollment.userId,sourceKey:'verified-task:'+job.enrollmentId+':'+job.taskId,delta:credits}});
  return true;
 });
}
