import test from 'node:test';
import assert from 'node:assert/strict';
import {PrismaClient} from '@prisma/client';
import {recordCompletion} from '../../apps/api/src/verification.ts';
import {queueRuntimeJob,claimRuntimeJob,finishRuntimeJob,expireRuntimeJobs} from '../../apps/api/src/runtime-queue.ts';
const base='http://127.0.0.1:4000/api/v1';
async function call(path,method='GET',body,cookie=''){
 const r=await fetch(base+path,{method,headers:{'x-bnb-request':'1',...(cookie?{cookie}:{}),...(body?{'content-type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
 return {r,data:await r.json()};
}
test('published catalog, premium restriction and version-pinned enrollment',async()=>{
 const list=await call('/projects');
 assert.equal(list.data.data.find(p=>p.slug==='react-starter').latestVersion.fullyVerifiable,true);
 assert.equal(list.data.data.find(p=>p.slug==='todo').latestVersion.fullyVerifiable,true);
 assert.equal(JSON.stringify(list.data).includes('checker'),false);
 assert.equal(list.r.status,200);assert.ok(list.data.data.some(p=>p.slug==='todo'));assert.equal(JSON.stringify(list.data).includes('instructions'),false);
 assert.equal((await call('/projects/todo/enroll','POST')).r.status,401);
 const suffix=Date.now().toString(36);
 const register=async(prefix)=>call('/auth/register','POST',{email:prefix+suffix+'@example.com',username:prefix+suffix,name:'Catalog tester',password:'local-test-password-123456'});
 const a=await register('cat_'),b=await register('catb_');assert.equal(a.r.status,201);assert.equal(b.r.status,201);
 const ca=a.r.headers.get('set-cookie').split(';')[0],cb=b.r.headers.get('set-cookie').split(';')[0];
 assert.equal((await call('/projects/store/enroll','POST',undefined,ca)).r.status,403);
 // A learner already working on v1 must keep the original runtime workflow.
 const fixture=new PrismaClient();
 const legacy=await fixture.projectVersion.findFirstOrThrow({where:{project:{slug:'todo'},number:1}});
 await fixture.enrollment.createMany({data:[a,b].map(x=>({userId:x.data.data.id,projectId:legacy.projectId,versionId:legacy.id}))});
 await fixture.$disconnect();
 const e=await call('/projects/todo/enroll','POST',undefined,ca);assert.equal(e.r.status,200);
 const again=await call('/projects/todo/enroll','POST',undefined,ca);assert.equal(again.data.data.id,e.data.data.id);
 assert.equal((await call('/enrollments', 'GET',undefined,ca)).data.data.length,1);
 assert.equal((await call('/enrollments/'+e.data.data.id,'GET',undefined,cb)).r.status,404);
 const own=await call('/enrollments/'+e.data.data.id,'GET',undefined,ca);assert.equal(own.r.status,200);assert.ok(own.data.data.version.phases.length);assert.equal(JSON.stringify(own.data).includes('instructions'),false);
 const enrollmentId=e.data.data.id;
 const taskId=own.data.data.version.phases[0].tasks[0].id;
 const taskPath='/enrollments/'+enrollmentId+'/tasks/'+taskId;
 const laterTaskPath='/enrollments/'+enrollmentId+'/tasks/'+own.data.data.version.phases[1].tasks[0].id;
 assert.equal(own.data.data.version.phases[0].unlocked,true);assert.equal(own.data.data.version.phases[1].unlocked,false);
 assert.equal((await call(laterTaskPath,'GET',undefined,ca)).r.status,409);
 assert.equal((await call(taskPath)).r.status,401);
 assert.equal((await call(taskPath,'GET',undefined,cb)).r.status,404);
 const detail=await call(taskPath,'GET',undefined,ca);
 assert.equal(detail.r.status,200);
 assert.ok(detail.data.data.instructions.includes('Expected result:'));
 assert.equal(detail.data.data.verificationStatus,'NOT_VERIFIED');
 assert.equal(detail.data.data.verificationAvailable,true);
 assert.equal(detail.data.data.proof,null);
 assert.equal(detail.data.data.potentialCredits,1);
 assert.equal(detail.data.data.xp,50);
 const notes=await call('/projects/notes/enroll','POST',undefined,ca);
 assert.equal(notes.r.status,200);
 const notesRoadmap=await call('/enrollments/'+notes.data.data.id,'GET',undefined,ca);
 const otherTask=notesRoadmap.data.data.version.phases[0].tasks[0].id;
 assert.equal((await call('/enrollments/'+enrollmentId+'/tasks/'+otherTask,'GET',undefined,ca)).r.status,404);
 assert.equal((await call('/dashboard','GET',undefined,ca)).data.data.credits,0);
 // The HTTP route never accepts a client-supplied result, XP or credit amount.
 assert.equal((await call(taskPath+'/verify','POST',{status:'VERIFIED',xp:10000},ca)).r.status,400);
 assert.equal((await call(taskPath+'/proof','POST',undefined,cb)).r.status,404);
 assert.equal((await call(taskPath+'/proof','POST')).r.status,401);
 assert.equal((await call('/enrollments/'+notes.data.data.id+'/tasks/'+otherTask+'/proof','POST',undefined,ca)).r.status,200);
 const proof=await call(taskPath+'/proof','POST',undefined,ca);
 assert.equal(proof.r.status,200);assert.match(proof.data.data.token,/^[a-f0-9]{48}$/);
 assert.equal((await call(taskPath+'/proof','POST',undefined,ca)).data.data.token,proof.data.data.token);
 assert.equal((await call(taskPath+'/verify','POST',{repositoryUrl:'https://wrong.example/test/repo',commitSha:'a'.repeat(40)},ca)).r.status,400);
 // Test the DB service against disposable PostgreSQL with trusted fixture evidence.
 // The external GitHub reader is tested separately with mock HTTP responses; no live rewards are affected.
 const db=new PrismaClient();
 try{
  const evidence={repositoryId:'fixture-'+suffix,repositoryFullName:'fixture/repository',commitSha:'a'.repeat(40)};
  const results=await Promise.all([1,2].map(()=>recordCompletion(db,a.data.data.id,enrollmentId,taskId,proof.data.data.token,evidence)));
  assert.equal(results.filter(x=>!x.alreadyVerified).length,1);
  assert.equal(await db.taskCompletion.count({where:{enrollmentId}}),1);
  assert.equal(await db.creditEvent.count({where:{userId:a.data.data.id}}),0);
  const verified=await call(taskPath,'GET',undefined,ca);assert.equal(verified.data.data.verificationStatus,'VERIFIED');
  assert.equal(verified.data.data.completion.xp,50);
  const progress=await call('/enrollments/'+enrollmentId,'GET',undefined,ca);
  assert.equal(progress.data.data.version.phases[0].tasks[0].verified,true);assert.equal(progress.data.data.version.phases[0].completed,false);
  const stats=await call('/dashboard','GET',undefined,ca);
  assert.equal(stats.data.data.credits,0);assert.equal(stats.data.data.xp,50);assert.equal(stats.data.data.verifiedTasks,1);
  assert.equal((await call(taskPath+'/verify','POST',{},ca)).data.data.alreadyVerified,true);
  await assert.rejects(recordCompletion(db,b.data.data.id,enrollmentId,taskId,proof.data.data.token,evidence),{code:'NOT_FOUND'});
  const other=await call('/projects/todo/enroll','POST',undefined,cb);
  const otherProof=await call('/enrollments/'+other.data.data.id+'/tasks/'+taskId+'/proof','POST',undefined,cb);
  await assert.rejects(recordCompletion(db,b.data.data.id,other.data.data.id,taskId,otherProof.data.data.token,evidence),{code:'P2002'});
  assert.equal((await call('/dashboard','GET',undefined,cb)).data.data.credits,0);
  // Runtime jobs use real PostgreSQL; provider calls are mocked in the runner unit tests.
  const runtimeTask=own.data.data.version.phases[0].tasks[1].id;
  const runtimePath='/enrollments/'+enrollmentId+'/tasks/'+runtimeTask;
  const taskDetail=await call(runtimePath,'GET',undefined,ca);
  assert.equal(taskDetail.data.data.verificationKind,'VITE_RUNTIME');
  assert.equal(taskDetail.data.data.verificationAvailable,false); // CI never enables paid sandbox execution
  assert.equal((await call(runtimePath+'/verify','POST',{},ca)).r.status,503);
  await assert.rejects(queueRuntimeJob(db,b.data.data.id,other.data.data.id,runtimeTask,evidence),{code:'PREREQUISITE_REQUIRED'});
  await assert.rejects(queueRuntimeJob(db,a.data.data.id,enrollmentId,runtimeTask,{...evidence,repositoryId:'other'}),{code:'REPOSITORY_LOCKED'});
  const submitted=await Promise.all([1,2].map(()=>queueRuntimeJob(db,a.data.data.id,enrollmentId,runtimeTask,evidence)));
  assert.equal(submitted[0].id,submitted[1].id);
  const job=await claimRuntimeJob(db);assert.equal(job.id,submitted[0].id);assert.equal(job.state,'RUNNING');
  assert.equal(await claimRuntimeJob(db),null);
  assert.equal(await finishRuntimeJob(db,job.id,'wrong-lease',{state:'PASSED',message:'Invalid lease'}),false);
  assert.equal(await finishRuntimeJob(db,job.id,job.leaseToken,{state:'FAILED',message:'Build failed'}),true);
  assert.equal((await call('/dashboard','GET',undefined,ca)).data.data.credits,0);
  const second=await queueRuntimeJob(db,a.data.data.id,enrollmentId,runtimeTask,evidence);
  const lease=await claimRuntimeJob(db);assert.equal(lease.id,second.id);
  await db.runtimeJob.update({where:{id:lease.id},data:{leaseExpiresAt:new Date(Date.now()-1000)}});
  await expireRuntimeJobs(db);assert.equal(await finishRuntimeJob(db,lease.id,lease.leaseToken,{state:'PASSED',message:'Expired'}),false);
  const third=await queueRuntimeJob(db,a.data.data.id,enrollmentId,runtimeTask,evidence);
  const finalJob=await claimRuntimeJob(db);assert.equal(finalJob.id,third.id);
  assert.equal(await finishRuntimeJob(db,finalJob.id,finalJob.leaseToken,{state:'PASSED',message:'Trusted fixture passed'}),true);
  assert.equal(await finishRuntimeJob(db,finalJob.id,finalJob.leaseToken,{state:'PASSED',message:'Duplicate'}),false);
  const runtimeResult=await call(runtimePath,'GET',undefined,ca);assert.equal(runtimeResult.data.data.runtimeJob.state,'PASSED');assert.equal(runtimeResult.data.data.verificationStatus,'VERIFIED');
  const finishedStats=await call('/dashboard','GET',undefined,ca);assert.equal(finishedStats.data.data.credits,0);assert.equal(finishedStats.data.data.xp,100);
  const summary=finishedStats.data.data;
  assert.equal(summary.level,1);assert.equal(summary.levelProgress,40);assert.equal(summary.verifiedTasks,2);
  assert.equal(summary.activity.days.length,365);assert.equal(summary.activity.verifiedLast365,2);assert.ok(summary.activity.currentStreak>=1);
  assert.equal(summary.achievements.find(a=>a.id==='first-step').unlocked,true);
  assert.equal(summary.achievements.find(a=>a.id==='project-first').unlocked,false);
  assert.equal(summary.projects.find(p=>p.enrollmentId===enrollmentId).verifiedTasks,2);
  assert.equal(summary.completedProjects,0);assert.deepEqual(summary.projectBadges,[]);
  const privateStats=(await call('/dashboard','GET',undefined,cb)).data.data;
  assert.equal(privateStats.xp,0);assert.equal(privateStats.activity.verifiedLast365,0);assert.ok(privateStats.achievements.every(a=>!a.unlocked));assert.deepEqual(privateStats.projectBadges,[]);
  assert.equal(JSON.stringify(summary).includes('instructions'),false);
  assert.equal(JSON.stringify(summary).includes(proof.data.data.token),false);
  const finishedRoadmap=await call('/enrollments/'+enrollmentId,'GET',undefined,ca);assert.equal(finishedRoadmap.data.data.version.phases[0].completed,true);assert.equal(finishedRoadmap.data.data.version.phases[1].completed,false);
  assert.equal(finishedRoadmap.data.data.version.phases[1].unlocked,true);assert.equal((await call(laterTaskPath,'GET',undefined,ca)).r.status,200);

 }finally{await db.$disconnect()}
});
