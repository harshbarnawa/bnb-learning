import {PrismaClient} from '@prisma/client';
import {claimRuntimeJob,finishRuntimeJob,runtimeEnabled} from './runtime-queue.ts';
import {runViteRuntime,sandboxConfigured} from './runtime-runner.ts';

const db=new PrismaClient();
let stopping=false;
process.on('SIGTERM',()=>{stopping=true});
process.on('SIGINT',()=>{stopping=true});
const delay=(ms:number)=>new Promise<void>(resolve=>setTimeout(resolve,ms));
async function main(){
 if(!runtimeEnabled()||!sandboxConfigured())throw new Error('Runtime worker requires RUNTIME_VERIFICATION_ENABLED=true and server-only sandbox credentials.');
 console.log('BNB runtime worker ready.');
 while(!stopping){
  try{
   const job=await claimRuntimeJob(db);
   if(!job||!job.leaseToken){await delay(2500);continue}
   const result=await runViteRuntime(job);
   try{await finishRuntimeJob(db,job.id,job.leaseToken,result)}
   catch{await finishRuntimeJob(db,job.id,job.leaseToken,{state:'ERROR',message:'Could not save the verification result. Please retry.'})}
  }catch{console.error('Runtime worker encountered an infrastructure error.');await delay(5000)}
 }
}
main().catch(e=>{console.error(e instanceof Error?e.message:'Runtime worker startup failed.');process.exitCode=1})
.finally(()=>db.$disconnect());
