import {resolveLab} from './lab-template.ts';
import type {PrismaClient,Prisma,Difficulty,Plan,TaskChecker} from '@prisma/client';
import {runtimeEnabled} from './runtime-queue.ts';

export class CmsError extends Error {
 readonly status:number;readonly code:string;
 constructor(status:number,code:string,message:string){super(message);this.status=status;this.code=code}
}
const problem=(status:number,code:string,message:string)=>new CmsError(status,code,message);
type Obj=Record<string,unknown>;
function object(value:unknown):Obj{if(!value||typeof value!=='object'||Array.isArray(value))throw problem(400,'INVALID_CURRICULUM','Provide a valid JSON object.');return value as Obj}
function str(value:unknown,min:number,max:number,name:string){
 if(typeof value!=='string'||value.trim().length<min||value.trim().length>max||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value))throw problem(400,'INVALID_CURRICULUM',name+' must contain '+min+'–'+max+' characters.');
 return value.trim();
}
function slug(value:unknown,name:string){const v=str(value,2,60,name);if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(v))throw problem(400,'INVALID_CURRICULUM',name+' must be lowercase words separated by hyphens.');return v}
function integer(value:unknown,min:number,max:number,name:string){if(typeof value!=='number'||!Number.isInteger(value)||value<min||value>max)throw problem(400,'INVALID_CURRICULUM',name+' must be an integer between '+min+' and '+max+'.');return value}
function difficulty(value:unknown):Difficulty{if(value!=='BASIC'&&value!=='INTERMEDIATE'&&value!=='ADVANCED')throw problem(400,'INVALID_CURRICULUM','Choose a difficulty.');return value}
function tier(value:unknown):Plan{if(value!=='FREE'&&value!=='PLUS'&&value!=='PRO')throw problem(400,'INVALID_CURRICULUM','Choose an access plan.');return value}
function checker(value:unknown):TaskChecker{if(value!=='LAB_CHECK'&&value!=='NONE'&&value!=='GITHUB_REACT_SETUP'&&value!=='VITE_RUNTIME')throw problem(400,'INVALID_CURRICULUM','Choose a supported verification template.');return value}
type DraftTask={logicalKey:string;title:string;instructions:string;position:number;xp:number;eligible:boolean;checker:TaskChecker};
type DraftPhase={title:string;position:number;tasks:DraftTask[]};
type Draft={difficulty:Difficulty;accessTier:Plan;phases:DraftPhase[]};
export function parseDraft(body:unknown):Draft&{revision:number}{
 const data=object(body),revision=integer(data.revision,1,2147483646,'Revision');
 if(!Array.isArray(data.phases)||data.phases.length>25)throw problem(400,'INVALID_CURRICULUM','A curriculum may contain up to 25 phases.');
 let taskCount=0;
 const phases:DraftPhase[]=data.phases.map((value,i)=>{
  const phase=object(value);if(!Array.isArray(phase.tasks)||phase.tasks.length>25)throw problem(400,'INVALID_CURRICULUM','Each phase may have up to 25 tasks.');
  const keys=new Set<string>();
  const tasks:DraftTask[]=phase.tasks.map((item,j)=>{
   const t=object(item),logicalKey=slug(t.logicalKey??'task-'+(j+1),'Task key');
   if(keys.has(logicalKey))throw problem(400,'INVALID_CURRICULUM','Task keys must be unique within each phase.');
   keys.add(logicalKey);taskCount++;
   if(typeof t.eligible!=='boolean')throw problem(400,'INVALID_CURRICULUM','Choose whether the task is reward eligible.');
   return {logicalKey,title:str(t.title,0,120,'Task title'),instructions:str(t.instructions,0,12000,'Task instructions'),position:j+1,xp:integer(t.xp,0,500,'Task XP'),eligible:t.eligible,checker:checker(t.checker)};
  });
  return {title:str(phase.title,0,100,'Phase title'),position:i+1,tasks};
 });
 if(taskCount>100)throw problem(400,'INVALID_CURRICULUM','A curriculum may contain up to 100 tasks.');
 return {revision,difficulty:difficulty(data.difficulty),accessTier:tier(data.accessTier),phases};
}
// A draft can be incomplete, but publication fails closed instead of offering unverifiable progress.
import {labs,portfolio} from '../../../packages/contracts/src/labs.ts';
export function validateDraft(draft:Draft,runtimeReady:boolean,slug=''){
 const blockers:string[]=[],warnings:string[]=[];
 const tasks=draft.phases.flatMap(p=>p.tasks.map(t=>({p,t})));
 if(!draft.phases.length)blockers.push('Add at least one phase.');
 for(const p of draft.phases){
  if(!p.title.trim())blockers.push('Phase '+p.position+' needs a title.');
  if(!p.tasks.length)blockers.push('Phase '+p.position+' needs at least one task.');
  for(const t of p.tasks){
   const label='Phase '+p.position+', task '+t.position;
   if(!t.title.trim()||t.instructions.trim().length<10)blockers.push(label+' needs a title and meaningful instructions.');
   if(t.checker==='NONE')blockers.push(label+' has no verification checker.');
   if(t.eligible&&t.xp<1||!t.eligible&&t.xp!==0)blockers.push(label+' must have positive XP if reward eligible, otherwise 0 XP.');
  }
 }
 const setups=tasks.filter(x=>x.t.checker==='GITHUB_REACT_SETUP'),runtimes=tasks.filter(x=>x.t.checker==='VITE_RUNTIME');
 if(tasks.some(x=>x.t.checker==='LAB_CHECK')){
 const template=resolveLab(slug,tasks.find(x=>x.t.checker==='LAB_CHECK')!.t.logicalKey).slug;
 const lab=labs.find(l=>l.slug===template);
 const keys=template==='portfolio'?portfolio.map((_,i)=>'portfolio-'+(i+1)):lab?['setup',...lab.features.map((_,i)=>'logic-'+(i+1)),'interface']:[];
 const expected=keys.map(key=>template===slug||key==='setup'?key:template+'-'+key);
 if(expected.length!==tasks.length||tasks.some(({t},i)=>t.logicalKey!==expected[i]||t.checker!==(expected[i]==='setup'?'GITHUB_REACT_SETUP':'LAB_CHECK')))blockers.push('Built-in labs must retain their original task keys, order and checks.');
 }else if(setups.length!==1||tasks[0]?.t.checker!=='GITHUB_REACT_SETUP')blockers.push('Use exactly one GitHub React setup checker as the first task.');
 if(runtimes.length>1)blockers.push('Only one Vite runtime checker is supported per project version.');
 if(runtimes.length&&!runtimeReady)blockers.push('Runtime verification is disabled. Enable and test the isolated worker before publishing this curriculum.');
 if(draft.accessTier!=='FREE')warnings.push('Premium content requires the configured subscription tier.');
 warnings.push('Keep instructions consistent with the configured checks. Changing text does not change the tests.');
 return {valid:blockers.length===0,blockers,warnings,phaseCount:draft.phases.length,taskCount:tasks.length};
}

const versionInclude={phases:{orderBy:{position:'asc' as const},include:{tasks:{orderBy:{position:'asc' as const}}}}} as const;
type Tx=Prisma.TransactionClient;
const versionData=(phases:DraftPhase[])=>phases.map(p=>({title:p.title,position:p.position,tasks:{create:p.tasks.map(t=>({logicalKey:t.logicalKey,title:t.title,instructions:t.instructions,position:t.position,xp:t.xp,eligible:t.eligible,checker:t.checker}))}}));
async function adminRole(tx:Tx,actorId:string){
 const actor=await tx.user.findUnique({where:{id:actorId},select:{role:true}});
 if(actor?.role!=='ADMIN')throw problem(403,'ADMIN_REQUIRED','Administrator access required.');
}
export async function overview(db:PrismaClient){
 const [students,modules,projects,drafts,published,enrollments,requests]=await Promise.all([db.user.count({where:{role:'STUDENT'}}),db.learningModule.count(),db.project.count(),db.projectVersion.count({where:{state:'DRAFT'}}),db.project.count({where:{latestVersion:{is:{state:'PUBLISHED'}}}}),db.enrollment.count(),db.redemption.count({where:{status:{in:['REQUESTED','PROCESSING']}}})]);
 return {students,modules,projects,drafts,published,enrollments,pendingRedemptions:requests};
}
export async function listModules(db:PrismaClient){return db.learningModule.findMany({orderBy:{title:'asc'},include:{_count:{select:{projects:true}}}})}
export async function createModule(db:PrismaClient,body:unknown){const data=object(body);return db.learningModule.create({data:{slug:slug(data.slug,'Module slug'),title:str(data.title,2,100,'Module title')}})}
export async function listProjects(db:PrismaClient){
 return db.project.findMany({orderBy:{title:'asc'},select:{id:true,slug:true,title:true,module:{select:{id:true,title:true}},latestVersionId:true,versions:{orderBy:{number:'desc'},select:{id:true,number:true,state:true,difficulty:true,accessTier:true,revision:true,publishedAt:true,_count:{select:{enrollments:true}}}}}});
}
export async function createProject(db:PrismaClient,body:unknown){
 const data=object(body),moduleId=str(data.moduleId,1,80,'Module ID');
 return db.$transaction(async tx=>{
  if(!await tx.learningModule.findUnique({where:{id:moduleId}}))throw problem(404,'NOT_FOUND','Module not found.');
  const project=await tx.project.create({data:{moduleId,slug:slug(data.slug,'Project slug'),title:str(data.title,2,120,'Project title')}});
  const version=await tx.projectVersion.create({data:{projectId:project.id,number:1,difficulty:difficulty(data.difficulty),accessTier:tier(data.accessTier)}});
  return {project,version};
 });
}
export async function newDraft(db:PrismaClient,projectId:string){
 for(let attempt=0;attempt<3;attempt++){
  try{return await db.$transaction(async tx=>{
   const project=await tx.project.findUnique({where:{id:projectId},include:{latestVersion:{include:versionInclude},versions:{orderBy:{number:'desc'},take:1}}});
   if(!project)throw problem(404,'NOT_FOUND','Project not found.');
   if(await tx.projectVersion.findFirst({where:{projectId,state:'DRAFT'}}))throw problem(409,'DRAFT_EXISTS','This project already has a draft. Open it instead.');
   const latest=project.latestVersion;
   if(!latest)throw problem(409,'NO_PUBLISHED_VERSION','No published version to clone.');
   return tx.projectVersion.create({data:{projectId,number:(project.versions[0]?.number??0)+1,difficulty:latest.difficulty,accessTier:latest.accessTier,phases:{create:versionData(latest.phases)}}});
  },{isolationLevel:'Serializable'})}
  catch(e){const code=e&&typeof e==='object'&&'code'in e?e.code:null;if(code!=='P2034'&&code!=='P2002')throw e;if(attempt===2)throw problem(409,'DRAFT_EXISTS','Another draft was created. Reload the project.')}
 }
 throw problem(409,'DRAFT_EXISTS','Reload the project.');
}
export async function readVersion(db:PrismaClient,id:string){
 const version=await db.projectVersion.findUnique({where:{id},include:{...versionInclude,project:{select:{id:true,slug:true,title:true,module:{select:{title:true}}}}}});
 if(!version)throw problem(404,'NOT_FOUND','Curriculum version not found.');
 return {version,validation:validateDraft(version,runtimeEnabled(),version.project.slug)};
}
export async function saveDraft(db:PrismaClient,id:string,body:unknown){
 const draft=parseDraft(body);
 await db.$transaction(async tx=>{
  const row=await tx.projectVersion.findUnique({where:{id},select:{state:true}});
  if(!row)throw problem(404,'NOT_FOUND','Curriculum version not found.');
  if(row.state!=='DRAFT')throw problem(409,'IMMUTABLE_VERSION','Published versions cannot be edited. Create a new draft.');
  const changed=await tx.projectVersion.updateMany({where:{id,state:'DRAFT',revision:draft.revision},data:{difficulty:draft.difficulty,accessTier:draft.accessTier,revision:{increment:1}}});
  if(changed.count!==1)throw problem(409,'DRAFT_CHANGED','This draft was changed. Reload before saving.');
  // Only draft content is replaced; published task identifiers remain untouched.
  await tx.task.deleteMany({where:{phase:{versionId:id}}});
  await tx.phase.deleteMany({where:{versionId:id}});
  await tx.projectVersion.update({where:{id},data:{phases:{create:versionData(draft.phases)}}});
 });
 return readVersion(db,id);
}
export async function publishDraft(db:PrismaClient,id:string,actorId:string,body:unknown){
 const revision=integer(object(body).revision,1,2147483646,'Revision');
 await db.$transaction(async tx=>{
  await adminRole(tx,actorId);
  const draft=await tx.projectVersion.findUnique({where:{id},include:versionInclude});
  if(!draft)throw problem(404,'NOT_FOUND','Curriculum version not found.');
  if(draft.state!=='DRAFT')throw problem(409,'IMMUTABLE_VERSION','Only a draft may be published.');
  if(draft.revision!==revision)throw problem(409,'DRAFT_CHANGED','Reload the latest draft before publishing.');
  const result=validateDraft(draft,runtimeEnabled(),(await tx.project.findUniqueOrThrow({where:{id:draft.projectId}})).slug);
  if(!result.valid)throw problem(409,'VALIDATION_FAILED',result.blockers[0]??'Draft validation failed.');
  const changed=await tx.projectVersion.updateMany({where:{id,state:'DRAFT',revision},data:{state:'PUBLISHED',revision:{increment:1},publishedAt:new Date(),publishedById:actorId}});
  if(changed.count!==1)throw problem(409,'DRAFT_CHANGED','This draft was changed. Reload it.');
  // One transaction makes the complete new roadmap visible in the public catalog.
  await tx.project.update({where:{id:draft.projectId},data:{latestVersionId:draft.id}});
 });
 return readVersion(db,id);
}

// Import uses the editor's limits and the same publication checks. Never evaluate
// code from an upload. Reusable LAB_CHECK keys select an existing server lab.
export function parseImport(body:unknown){
 const data=object(body);
 const module=object(data.module);
 const projectSlug=slug(data.slug,'Project slug');
 const draft=parseDraft({...data,revision:1});
 const validation=validateDraft(draft,runtimeEnabled(),projectSlug);
 if(!draft.phases.length||draft.phases.some(p=>!p.title||!p.tasks.length||p.tasks.some(t=>!t.title||t.instructions.length<10)))
  throw problem(400,'INVALID_CURRICULUM','Include a title for every phase and at least one named task with instructions of 10 or more characters.');
 return {
  module:{slug:slug(module.slug,'Module slug'),title:str(module.title,2,100,'Module title')},
  project:{slug:projectSlug,title:str(data.title,2,120,'Project title')},draft,validation
 };
}
export async function importProject(db:PrismaClient,actorId:string,body:unknown){
 const input=object(body);
 const {module,project,draft,validation}=parseImport(input.project);
 const publish=input.action==='publish';
 if(input.action==='preview'){
  if(await db.project.findUnique({where:{slug:project.slug}}))throw problem(409,'SLUG_EXISTS','This project slug already exists. Choose a new slug.');
  return {title:project.title,slug:project.slug,accessTier:draft.accessTier,validation};
 }
 if(!publish&&input.action!=='draft')throw problem(400,'INVALID_ACTION','Choose preview, draft or publish.');
 if(publish&&!validation.valid)throw problem(400,'INVALID_CURRICULUM',validation.blockers.join(' '));
 const id=await db.$transaction(async tx=>{
  await adminRole(tx,actorId);
  const target=await tx.learningModule.upsert({where:{slug:module.slug},create:module,update:{}});
  const created=await tx.project.create({data:{...project,moduleId:target.id}});
  const version=await tx.projectVersion.create({data:{
   projectId:created.id,number:1,difficulty:draft.difficulty,accessTier:draft.accessTier,
   phases:{create:versionData(draft.phases)},
   ...(publish?{state:'PUBLISHED' as const,publishedAt:new Date(),publishedById:actorId}:{})
  }});
  if(publish)await tx.project.update({where:{id:created.id},data:{latestVersionId:version.id}});
  return version.id;
 },{timeout:15000});
 return readVersion(db,id);
}
