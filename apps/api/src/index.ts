import {learnerSpace,settingsPatch} from './space.ts';
import {importProject} from './cms.ts';
import {resolveLab} from './lab-template.ts';
import {wallet, publicQuiz, claimDaily} from './daily.ts';
import {ideas,submitIdea,reviewIdea} from './ideas.ts';
import {identity,sendAction} from './identity.ts';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import { PrismaClient, Prisma } from '@prisma/client';
import rateLimit from 'express-rate-limit';
import { randomBytes, scrypt, timingSafeEqual, createHash } from 'node:crypto';
import { promisify } from 'node:util';
import {VerificationError,parseSubmission,hasStaticChecker,getProof,potentialCredits,verifyGithubEvidence,recordCompletion} from './verification.ts';
import {runtimeEnabled,hasRuntimeChecker,publicJobSelect,queueRuntimeJob,expireRuntimeJobs} from './runtime-queue.ts';
import {CmsError,overview,listModules,createModule,listProjects,createProject,newDraft,readVersion,saveDraft,publishDraft} from './cms.ts';
import {SubscriptionError,membership,canAccess} from './subscriptions.ts';
import {plans,createCheckout,paymentHistory,refreshCheckout,handlePaymentWebhook} from './payments.ts';
import {getLearningProgress} from './progress.ts';
import {RewardError,parseRedemption,parseFulfillment,listRewards,listRedemptions,creditHistory,redeemReward,transitionRedemption,adminRewards,createReward,updateReward,adminRedemptions,adminRedemption} from './rewards.ts';

const db = new PrismaClient();
const app = express();
const production = process.env.NODE_ENV === 'production';
const cookieName = production ? '__Host-bnb_session' : 'bnb_session';
const sessionMs = 7 * 24 * 60 * 60 * 1000;
const allowedOrigins = new Set((process.env.WEB_ORIGIN ?? 'http://localhost:5173,http://127.0.0.1:5173').split(',').map(s=>s.trim()));
const derive = promisify(scrypt);
const profileSelect = { emailVerifiedAt:true,id:true, email:true, username:true, name:true, phone:true, avatarUrl:true, role:true, createdAt:true } as const;
type Profile = Prisma.UserGetPayload<{select:typeof profileSelect}>;
const fail = (res:Response,status:number,code:string,message:string) => res.status(status).json({error:{code,message}});
const hash = (value:string) => createHash('sha256').update(value).digest('hex');
const passwordValid = (p:unknown):p is string => typeof p==='string' && p.length>=12 && p.length<=128;
const emailValid = (e:unknown):e is string => typeof e==='string' && e.length<=254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
const userValid = (u:unknown):u is string => typeof u==='string' && /^[a-z0-9_]{3,24}$/.test(u);
async function passwordHash(password:string) {
 const salt=randomBytes(16).toString('hex');
 return salt+':'+(await derive(password,salt,64) as Buffer).toString('hex');
}
async function matches(password:string,stored:string|null) {
 const [salt,hex]=(stored??'00000000000000000000000000000000:'+ '0'.repeat(128)).split(':');
 const actual=await derive(password,salt,64) as Buffer;
 const expected=Buffer.from(hex,'hex');
 return !!stored && expected.length===actual.length && timingSafeEqual(expected,actual);
}
function cookieToken(req:Request) {
 const raw=req.headers.cookie?.split(';').map(s=>s.trim()).find(s=>s.startsWith(cookieName+'='))?.slice(cookieName.length+1);
 return raw && /^[a-f0-9]{64}$/.test(raw)?raw:null;
}
async function current(req:Request):Promise<Profile|null> {
 const token=cookieToken(req); if(!token)return null;
 const row=await db.session.findUnique({where:{id:hash(token)},include:{user:{select:profileSelect}}});
 return row && row.expiresAt>new Date()?row.user:null;
}
async function newSession(req:Request,res:Response,userId:string) {
 const token=randomBytes(32).toString('hex');
 const prior=cookieToken(req);
 await db.$transaction(async tx=>{
  if(prior)await tx.session.deleteMany({where:{id:hash(prior)}});
  await tx.session.create({data:{id:hash(token),userId,expiresAt:new Date(Date.now()+sessionMs)}});
 });
 res.cookie(cookieName,token,{httpOnly:true,secure:production,sameSite:'lax',path:'/',maxAge:sessionMs});
}
function validAvatar(value:unknown):value is string|null {
 if(value===null)return true;
 if(typeof value!=='string'||value.length>175000)return false;
 const m=/^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
 if(!m)return false;
 const b=Buffer.from(m[2],'base64');if(b.length>128*1024)return false;
 return m[1]==='png'?b.length>=8&&b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])):m[1]==='jpeg'?b.length>=3&&b[0]===255&&b[1]===216&&b[2]===255:b.length>=12&&b.toString('ascii',0,4)==='RIFF'&&b.toString('ascii',8,12)==='WEBP';
}
app.disable('x-powered-by');
const proxyHops=Number(process.env.TRUST_PROXY_HOPS??0);
if(!Number.isInteger(proxyHops)||proxyHops<0||proxyHops>1)throw new Error('TRUST_PROXY_HOPS must be 0 or 1.');
if(proxyHops)app.set('trust proxy',proxyHops);
app.use((_req,res,next)=>{res.set('X-Content-Type-Options','nosniff');res.set('Cache-Control','no-store');next()});
// Provider callback uses its own raw-body authentication, not the browser session/header.
app.post('/api/v1/webhooks/razorpay',express.raw({type:'application/json',limit:'256kb'}),async(req,res)=>{
 await handlePaymentWebhook(db,req.body,req.get('x-razorpay-signature'));return res.sendStatus(200);
});
app.use(express.json({limit:'256kb'}));
app.use('/api/v1', (req,res,next)=>{
 res.set('Cache-Control','no-store');
 if(!['GET','HEAD','OPTIONS'].includes(req.method)){
  const origin=req.get('origin');
  if((origin&&!allowedOrigins.has(origin))||req.get('x-bnb-request')!=='1')return fail(res,403,'ORIGIN_REJECTED','Request origin or header not allowed.');
 }
 next();
});
const authLimit=rateLimit({windowMs:15*60*1000,limit:20,standardHeaders:'draft-7',legacyHeaders:false,handler:(_req,res)=>{fail(res,429,'RATE_LIMITED','Too many attempts. Try again later.')}});
app.get('/api/v1/health',(_req,res)=>res.json({data:{status:'ok',service:'bnb-api',stage:'learning'}}));
// Liveness does not depend on the datastore; readiness verifies the actual schema is reachable.
app.get('/api/v1/ready',async(_req,res)=>{
 try{await db.$queryRaw`SELECT 1`;await db.learningModule.count();await db.learnerSettings.findFirst({select:{userId:true}});return res.json({data:{status:'ready',service:'bnb-api'}})}
 catch{return fail(res,503,'DATABASE_UNAVAILABLE','Database is not ready. Try again shortly.')}
});
identity(app,db,rateLimit({windowMs:900000,limit:15}),current,newSession,passwordHash);
app.post('/api/v1/auth/register',authLimit,async(req,res)=>{
 const {email,username,name,password}=req.body??{};
 if(!emailValid(email)||!userValid(username)||typeof name!=='string'||!name.trim()||name.trim().length>80||!passwordValid(password))return fail(res,400,'INVALID_INPUT','Use a valid email, lowercase username (3–24 characters), name, and password (12–128 characters).');
 const user=await db.user.create({data:{email:email.toLowerCase(),username,name:name.trim(),passwordHash:await passwordHash(password)},select:profileSelect});
 await newSession(req,res,user.id);void sendAction(db,user,'verify').catch(()=>{});return res.status(201).json({data:user});
});
app.post('/api/v1/auth/login',authLimit,async(req,res)=>{
 const {email,password}=req.body??{};
 if(!emailValid(email)||typeof password!=='string'||password.length>128)return fail(res,401,'INVALID_CREDENTIALS','Email or password is incorrect.');
 const user=await db.user.findUnique({where:{email:email.toLowerCase()}});
 if(!await matches(password,user?.passwordHash??null)||!user)return fail(res,401,'INVALID_CREDENTIALS','Email or password is incorrect.');
 const profile=await db.user.findUniqueOrThrow({where:{id:user.id},select:profileSelect});
 await newSession(req,res,user.id);return res.json({data:profile});
});
app.post('/api/v1/auth/logout',async(req,res)=>{
 const token=cookieToken(req);if(token)await db.session.deleteMany({where:{id:hash(token)}});
 res.clearCookie(cookieName,{httpOnly:true,secure:production,sameSite:'lax',path:'/'});
 return res.status(204).end();
});
app.get('/api/v1/auth/me',async(req,res)=>{
 const user=await current(req);if(!user)return fail(res,401,'UNAUTHENTICATED','Sign in to continue.');return res.json({data:user});
});
app.patch('/api/v1/profile',async(req,res)=>{
 const user=await current(req);if(!user)return fail(res,401,'UNAUTHENTICATED','Sign in to continue.');
 const {name,username,phone,avatarUrl}=req.body??{};
 if(typeof name!=='string'||!name.trim()||name.trim().length>80||!userValid(username)||!(phone===null||typeof phone==='string'&&/^\+?[0-9 ()-]{7,24}$/.test(phone))||!validAvatar(avatarUrl))return fail(res,400,'INVALID_PROFILE','Check profile fields and use a PNG, JPEG or WebP image under 128 KB.');
 const extra=req.body.details===undefined?undefined:settingsPatch(req.body.details);
 if(extra===null || (extra&&Object.keys(extra).some(k=>!['bio','college','location','github','linkedin','website'].includes(k))))return fail(res,400,'INVALID_DETAILS','Check lengths and use HTTPS links for GitHub, LinkedIn and your website.');
 const updated=await db.user.update({where:{id:user.id},data:{name:name.trim(),username,phone,avatarUrl,...(extra?{preferences:{upsert:{create:extra,update:extra}}}:{})},select:profileSelect});
 return res.json({data:updated});
});
learnerSpace(app,db,current);
app.get('/api/v1/space/sessions',async(req,res)=>{
 const rows=await db.session.findMany({where:{userId:res.locals.learner,expiresAt:{gt:new Date()}},orderBy:{createdAt:'desc'}});
 res.json({data:rows.map(({id,createdAt,expiresAt})=>({createdAt,expiresAt,current:id===hash(cookieToken(req)!)}))});
});
app.delete('/api/v1/space/sessions',async(req,res)=>{
 const {count}=await db.session.deleteMany({where:{userId:res.locals.learner,id:{not:hash(cookieToken(req)!)}}});
 res.json({data:{count}});
});
const passwordChangeLimit=rateLimit({
 windowMs:15*60*1000,limit:5,keyGenerator:(_req,res)=>res.locals.learner,
 handler:(_req,res)=>{fail(res,429,'RATE_LIMITED','Too many password change attempts. Try again later.')}
});
app.post('/api/v1/space/password',passwordChangeLimit,async(req,res)=>{
 const id:string=res.locals.learner;
 const {oldPassword,password}=req.body??{};
 const user=await db.user.findUniqueOrThrow({where:{id},select:{passwordHash:true}});
 if(!passwordValid(password)||typeof oldPassword!=='string'||oldPassword.length>128||!await matches(oldPassword,user.passwordHash))
   return fail(res,400,'CHECK_PASSWORD','Check your current password and choose a 12–128 character password.');
 const next=await passwordHash(password);
 await db.$transaction(async tx=>{
  await tx.user.update({where:{id,passwordHash:user.passwordHash},data:{passwordHash:next}});
  await tx.session.deleteMany({where:{userId:id,id:{not:hash(cookieToken(req)!)}}});
  await tx.emailAction.deleteMany({where:{userId:id,kind:'reset'}});
 });
 res.status(204).end();
});
app.get('/api/v1/dashboard',async(req,res)=>{
 const user=await current(req);if(!user)return fail(res,401,'UNAUTHENTICATED','Sign in to continue.');
 return res.json({data:await getLearningProgress(db,user.id)});
});
// Public catalog exposes metadata only; task instructions require enrollment.
app.get('/api/v1/modules',async(_req,res)=>{
 const modules=await db.learningModule.findMany({orderBy:{title:'asc'},select:{id:true,slug:true,title:true,projects:{where:{latestVersion:{is:{state:'PUBLISHED'}}},select:{slug:true,title:true}}}});
 return res.json({data:modules});
});
app.get('/api/v1/subscriptions/plans',(_req,res)=>res.json({data:plans()}));
app.get('/api/v1/subscriptions/me',async(req,res)=>{
 const user=await current(req);if(!user)return fail(res,401,'UNAUTHENTICATED','Sign in to continue.');
 return res.json({data:await membership(db,user.id)});
});
app.get('/api/v1/subscriptions/payments',async(req,res)=>{
 const user=await current(req);if(!user)return fail(res,401,'UNAUTHENTICATED','Sign in to continue.');
 return res.json({data:await paymentHistory(db,user.id)});
});
const paymentLimit=rateLimit({windowMs:15*60*1000,limit:25,standardHeaders:'draft-7',legacyHeaders:false,handler:(_req,res)=>fail(res,429,'RATE_LIMITED','Too many payment requests. Try again later.')});
app.post('/api/v1/subscriptions/checkout',paymentLimit,async(req,res)=>{
 const user=await current(req);if(!user)return fail(res,401,'UNAUTHENTICATED','Sign in to continue.');
 return res.json({data:await createCheckout(db,user.id,req.body)});
});
app.post('/api/v1/subscriptions/payments/:id/refresh',paymentLimit,async(req,res)=>{
 const user=await current(req);if(!user)return fail(res,401,'UNAUTHENTICATED','Sign in to continue.');
 if(typeof req.params.id!=='string')return fail(res,400,'INVALID_PAYMENT','Invalid payment ID.');
 return res.json({data:await refreshCheckout(db,user.id,req.params.id)});
});
app.get('/api/v1/projects',async(_req,res)=>{
 const projects=await db.project.findMany({where:{latestVersion:{is:{state:'PUBLISHED'}}},orderBy:{title:'asc'},select:{id:true,slug:true,title:true,module:{select:{slug:true,title:true}},latestVersion:{select:{number:true,difficulty:true,accessTier:true,guide:true,publishedAt:true,phases:{orderBy:{position:'asc'},select:{title:true,position:true,tasks:{select:{checker:true,xp:true,eligible:true}}}}}}}});
 const data=projects.map(({latestVersion,...project})=>{
  if(!latestVersion)return {...project,latestVersion:null};
  const phases=latestVersion.phases.map(({tasks,...phase})=>({...phase,_count:{tasks:tasks.length}}));
  const fullyVerifiable=phases.length>0&&latestVersion.phases.every(p=>p.tasks.length>0&&p.tasks.every(t=>hasStaticChecker(t.checker)||(hasRuntimeChecker(t.checker)&&runtimeEnabled())));
  const tasks=latestVersion.phases.flatMap(p=>p.tasks);
  const xp=tasks.reduce((n,t)=>n+(t.eligible?t.xp:0),0);
  const credits=fullyVerifiable?potentialCredits(latestVersion.difficulty,tasks.some(t=>t.eligible),latestVersion.accessTier):0;
  return {...project,latestVersion:{...latestVersion,phases,fullyVerifiable,xp,credits}};
 });
 return res.json({data:data.sort((a,b)=>Number(b.slug==='portfolio')-Number(a.slug==='portfolio'))});
});
app.post('/api/v1/projects/:slug/enroll',async(req,res)=>{
 const user=await current(req);if(!user)return fail(res,401,'UNAUTHENTICATED','Sign in to continue.');
 const project=await db.project.findUnique({where:{slug:req.params.slug},include:{latestVersion:true}});
 if(!project?.latestVersion||project.latestVersion.state!=='PUBLISHED'||project.latestVersion.projectId!==project.id)return fail(res,404,'NOT_FOUND','Project not available.');
 // Existing enrollments retain the tier of their pinned curriculum.
 const prior=await db.enrollment.findUnique({where:{userId_projectId:{userId:user.id,projectId:project.id}},include:{version:true}});
 if(!await canAccess(db,user.id,prior?.version.accessTier??project.latestVersion.accessTier))return fail(res,403,'SUBSCRIPTION_REQUIRED','An active subscription for this plan is required.');
 if(prior)return res.json({data:{id:prior.id,projectId:prior.projectId,versionId:prior.versionId,createdAt:prior.createdAt}});
 const enrollment=await db.enrollment.upsert({where:{userId_projectId:{userId:user.id,projectId:project.id}},create:{userId:user.id,projectId:project.id,versionId:project.latestVersion.id},update:{},select:{id:true,projectId:true,versionId:true,createdAt:true}});
 return res.json({data:enrollment});
});
app.get('/api/v1/enrollments',async(req,res)=>{
 const user=await current(req);if(!user)return fail(res,401,'UNAUTHENTICATED','Sign in to continue.');
 const rows=await db.enrollment.findMany({where:{userId:user.id},orderBy:{createdAt:'desc'},select:{id:true,createdAt:true,project:{select:{slug:true,title:true}},version:{select:{number:true,difficulty:true,accessTier:true}}}});
 return res.json({data:rows});
});
app.get('/api/v1/enrollments/:id',async(req,res)=>{
 const user=await current(req);if(!user)return fail(res,401,'UNAUTHENTICATED','Sign in to continue.');
 const row=await db.enrollment.findFirst({where:{id:req.params.id,userId:user.id},select:{id:true,project:{select:{title:true,slug:true}},version:{select:{number:true,accessTier:true,phases:{orderBy:{position:'asc'},select:{id:true,title:true,position:true,tasks:{orderBy:{position:'asc'},select:{id:true,title:true,position:true,xp:true}}}}}}}});
 if(!row)return fail(res,404,'NOT_FOUND','Enrollment not found.');
 if(!await canAccess(db,user.id,row.version.accessTier))return fail(res,403,'SUBSCRIPTION_REQUIRED','An active subscription is required.');
 const completed=await db.taskCompletion.findMany({where:{enrollmentId:row.id},select:{taskId:true,xp:true,credits:true,verifiedAt:true}});
 const ids=new Set(completed.map(c=>c.taskId));
 let nextUnlocked=true;
 const phases=row.version.phases.map(p=>{const unlocked=nextUnlocked,completed=p.tasks.length>0&&p.tasks.every(t=>ids.has(t.id));nextUnlocked=unlocked&&completed;return {...p,unlocked,completed,tasks:p.tasks.map(t=>({...t,verified:ids.has(t.id)}))};});
 const taskIds=new Set(phases.flatMap(p=>p.tasks.map(t=>t.id)));
 const records=completed.filter(c=>taskIds.has(c.taskId));
 // The completion receipt and badge are derived from persisted awards, never granted by the UI.
 const completion=phases.length>0&&phases.every(p=>p.completed)?{
  xp:records.reduce((total,c)=>total+c.xp,0),
  credits:records.reduce((total,c)=>total+c.credits,0),
  completedAt:new Date(Math.max(...records.map(c=>c.verifiedAt.getTime()))).toISOString(),
  badge:{id:'project:'+row.id,title:row.project.title}
 }:null;
 return res.json({data:{...row,completion,version:{...row.version,phases}}});
});
// Task instructions are scoped to the authenticated student's pinned curriculum.
async function verificationContext(enrollmentId:string|string[],taskId:string|string[],userId:string){
 if(typeof enrollmentId!=='string'||typeof taskId!=='string')throw new VerificationError(400,'INVALID_ID','Invalid enrollment or task ID.');
 const enrollment=await db.enrollment.findFirst({where:{id:enrollmentId,userId},include:{version:true,project:true}});
 if(!enrollment||enrollment.projectId!==enrollment.version.projectId)throw new VerificationError(404,'NOT_FOUND','Enrollment not found.');
 if(!await canAccess(db,userId,enrollment.version.accessTier))throw new VerificationError(403,'SUBSCRIPTION_REQUIRED','An active subscription is required.');
 const task=await db.task.findFirst({where:{id:taskId,phase:{versionId:enrollment.versionId}},include:{phase:true}});
 if(!task)throw new VerificationError(404,'NOT_FOUND','Task not found in your project.');
 const preceding=await db.phase.findMany({where:{versionId:enrollment.versionId,position:{lt:task.phase.position}},select:{tasks:{select:{id:true}}}});
 if(preceding.length){
  const required=preceding.flatMap(p=>p.tasks.map(t=>t.id));
  const verifiedCount=await db.taskCompletion.count({where:{enrollmentId:enrollment.id,taskId:{in:required}}});
  if(preceding.some(p=>p.tasks.length===0)||verifiedCount!==required.length)throw new VerificationError(409,'PHASE_LOCKED','Verify every task in the previous phases to unlock this phase.');
 }
 return {enrollment,task,available:hasStaticChecker(task.checker),runtime:hasRuntimeChecker(task.checker)};
}
const completionSelect={commitSha:true,xp:true,credits:true,verifiedAt:true} as const;
app.get('/api/v1/enrollments/:id/tasks/:taskId',async(req,res)=>{
 const user=await current(req);if(!user)return fail(res,401,'UNAUTHENTICATED','Sign in to continue.');
 const {enrollment,task,available,runtime}=await verificationContext(req.params.id,req.params.taskId,user.id);
 if(runtime)await expireRuntimeJobs(db);
 const [completion,proof,prerequisite,runtimeJob]=await Promise.all([
  db.taskCompletion.findUnique({where:{enrollmentId_taskId:{enrollmentId:enrollment.id,taskId:task.id}},select:completionSelect}),
  available||runtime?db.repositoryProof.findUnique({where:{enrollmentId:enrollment.id},select:{token:true,repositoryFullName:true}}):null,
  runtime?db.taskCompletion.findFirst({where:{enrollmentId:enrollment.id,task:{checker:'GITHUB_REACT_SETUP',phase:{versionId:enrollment.versionId}}},select:{id:true}}):null,
  runtime?db.runtimeJob.findFirst({where:{enrollmentId:enrollment.id,taskId:task.id},orderBy:{createdAt:'desc'},select:publicJobSelect}):null
 ]);
 return res.json({data:{id:task.id,title:task.title,position:task.position,instructions:task.instructions,phase:{title:task.phase.title,position:task.phase.position},xp:task.eligible?task.xp:0,potentialCredits:potentialCredits(enrollment.version.difficulty,task.eligible,enrollment.version.accessTier),verificationStatus:completion?'VERIFIED':'NOT_VERIFIED',verificationAvailable:available||runtime&&runtimeEnabled()&&!!prerequisite,verificationKind:(task.checker==='LAB_CHECK'||task.checker==='JSON_CHECK')?'LAB_CHECK':available?'GITHUB_STATIC':runtime?'VITE_RUNTIME':null,verificationReason:runtime?(!prerequisite?'Verify the GitHub setup task first.':!runtimeEnabled()?'Runtime verification is not enabled yet.':null):null,runtimeJob,proof,completion}});
});
app.post('/api/v1/enrollments/:id/tasks/:taskId/proof',async(req,res)=>{
 const user=await current(req);if(!user)return fail(res,401,'UNAUTHENTICATED','Sign in to continue.');
 const {enrollment,available}=await verificationContext(req.params.id,req.params.taskId,user.id);
 if(!available)return fail(res,409,'CHECK_UNAVAILABLE','This task does not have a verification checker yet.');
 return res.json({data:await getProof(db,enrollment.id)});
});
const verifyLimit=rateLimit({windowMs:15*60*1000,limit:20,standardHeaders:'draft-7',legacyHeaders:false,handler:(_req,res)=>{fail(res,429,'RATE_LIMITED','Too many verification attempts. Try again later.')}});
app.post('/api/v1/enrollments/:id/tasks/:taskId/verify',verifyLimit,async(req,res)=>{
 const user=await current(req);if(!user)return fail(res,401,'UNAUTHENTICATED','Sign in to continue.');
 const {enrollment,task,available,runtime}=await verificationContext(req.params.id,req.params.taskId,user.id);
 if(!available&&!runtime)return fail(res,409,'CHECK_UNAVAILABLE','This task does not have a verification checker yet.');
 const existing=await db.taskCompletion.findUnique({where:{enrollmentId_taskId:{enrollmentId:enrollment.id,taskId:task.id}},select:completionSelect});
 if(existing)return res.json({data:{status:'VERIFIED',alreadyVerified:true,completion:existing}});
 if(runtime){
  if(!runtimeEnabled())return fail(res,503,'RUNTIME_DISABLED','Runtime verification is not enabled yet.');
  const prerequisite=await db.taskCompletion.findFirst({where:{enrollmentId:enrollment.id,task:{checker:'GITHUB_REACT_SETUP',phase:{versionId:enrollment.versionId}}}});
  if(!prerequisite)return fail(res,409,'PREREQUISITE_REQUIRED','Verify the GitHub setup task first.');
  await expireRuntimeJobs(db);
  const pending=await db.runtimeJob.findUnique({where:{activeKey:enrollment.id+':'+task.id},select:publicJobSelect});
  if(pending)return res.status(202).json({data:{status:pending.state,job:pending}});
 }
 const submission=parseSubmission(req.body);
 const proof=await db.repositoryProof.findUnique({where:{enrollmentId:enrollment.id}});
 if(!proof)return fail(res,409,'PROOF_REQUIRED','Generate your repository proof first.');
 // Only pinned, server-stored checks are used. Every later phase retests prior features at this SHA.
 let rules:unknown[]|undefined;
 if(task.checker==='JSON_CHECK'){
  const previous=await db.task.findMany({where:{phase:{versionId:enrollment.versionId,position:{lt:task.phase.position}}},
   select:{verification:true,checker:true},orderBy:[{phase:{position:'asc'}},{position:'asc'}]});
  if(!enrollment.version.guide||previous.some(t=>t.checker!=='JSON_CHECK')||!task.verification)
   return fail(res,409,'CHECK_UNAVAILABLE','Invalid curriculum. Contact support.');
  rules=[...previous.map(t=>t.verification),task.verification];
 }
 const evidence=await verifyGithubEvidence(submission,proof.token,fetch,task.checker==='LAB_CHECK'?resolveLab(enrollment.project.slug,task.logicalKey):undefined,rules);
 if(runtime){const job=await queueRuntimeJob(db,user.id,enrollment.id,task.id,evidence);return res.status(202).json({data:{status:job.state,job}});}
 try{
  const result=await recordCompletion(db,user.id,enrollment.id,task.id,proof.token,evidence);
  const {commitSha,xp,credits,verifiedAt}=result.completion;
  return res.json({data:{status:'VERIFIED',alreadyVerified:result.alreadyVerified,completion:{commitSha,xp,credits,verifiedAt}}});
 }catch(e){if(e instanceof Prisma.PrismaClientKnownRequestError&&e.code==='P2002')return fail(res,409,'REPOSITORY_USED','This repository is already linked to a learning project. Use a separate repository.');throw e}
});
// Public catalog excludes inactive drafts and unavailable subscription entitlements.
app.get('/api/v1/rewards',async(_req,res)=>res.json({data:await listRewards(db)}));
app.get('/api/v1/redemptions',async(req,res)=>{
 const user=await current(req);if(!user)return fail(res,401,'UNAUTHENTICATED','Sign in to continue.');
 return res.json({data:await listRedemptions(db,user.id)});
});
app.get('/api/v1/credits/wallet',async(req,res)=>{
 const user=await current(req);if(!user)return fail(res,401,'UNAUTHENTICATED','Sign in to continue.');
 return res.json({data:await wallet(db,user.id)});
});
app.get('/api/v1/daily/quiz',async(req,res)=>{
 const user=await current(req);if(!user)return fail(res,401,'UNAUTHENTICATED','Sign in to continue.');
 return res.json({data:publicQuiz()});
});
const dailyLimit=rateLimit({windowMs:60000,limit:30,handler:(_req,res)=>{fail(res,429,'RATE_LIMITED','Wait a minute before trying again.')}});
for(const kind of ['checkin','quiz'] as const){
 app.post('/api/v1/daily/'+kind,dailyLimit,async(req,res)=>{
  const user=await current(req);if(!user)return fail(res,401,'UNAUTHENTICATED','Sign in to continue.');
  return res.json({data:await claimDaily(db,user.id,kind,req.body)});
 });
}
app.get('/api/v1/credits/history',async(req,res)=>{
 const user=await current(req);if(!user)return fail(res,401,'UNAUTHENTICATED','Sign in to continue.');
 return res.json({data:await creditHistory(db,user.id)});
});
const redeemLimit=rateLimit({windowMs:15*60*1000,limit:25,standardHeaders:'draft-7',legacyHeaders:false,handler:(_req,res)=>{fail(res,429,'RATE_LIMITED','Too many reward requests. Try again later.')}});
app.post('/api/v1/redemptions',redeemLimit,async(req,res)=>{
 const user=await current(req);if(!user)return fail(res,401,'UNAUTHENTICATED','Sign in to continue.');
 const result=await redeemReward(db,user.id,parseRedemption(req.body));
 return res.status(result.replayed?200:201).json({data:result});
});
app.post('/api/v1/redemptions/:id/cancel',async(req,res)=>{
 const user=await current(req);if(!user)return fail(res,401,'UNAUTHENTICATED','Sign in to continue.');
 return res.json({data:await transitionRedemption(db,user.id,req.params.id,'CANCELLED',null,false)});
});
// The role is loaded from the current database session, never accepted from request data.
app.use('/api/v1/admin',async(req,res,next)=>{
 const user=await current(req);if(!user)return fail(res,401,'UNAUTHENTICATED','Sign in to continue.');
 if(user.role!=='ADMIN')return fail(res,403,'ADMIN_REQUIRED','Administrator access required.');
 res.locals.adminId=user.id;next();
});
app.get('/api/v1/admin/students',async(req,res)=>{
 const term=typeof req.query.q==='string'?req.query.q.trim().slice(0,64):'';
 const students=await db.user.findMany({
  where:{role:'STUDENT',OR:[{username:{contains:term,mode:'insensitive'}},{name:{contains:term,mode:'insensitive'}}]},
  orderBy:[{createdAt:'desc'},{id:'asc'}],take:30,
  select:{id:true,name:true,username:true,_count:{select:{enrollments:true,sessions:{where:{expiresAt:{gt:new Date()}}}}}}
 });
 return res.json({data:students});
});
app.post('/api/v1/admin/students/:id/sign-out',async(req,res)=>{
 const result=await db.session.deleteMany({where:{userId:req.params.id,user:{role:'STUDENT'}}});
 return res.json({data:{revoked:result.count}});
});
app.get('/api/v1/admin/overview',async(_req,res)=>res.json({data:await overview(db)}));
app.get('/api/v1/admin/modules',async(_req,res)=>res.json({data:await listModules(db)}));
app.post('/api/v1/admin/modules',async(req,res)=>{
 try{return res.status(201).json({data:await createModule(db,req.body)})}
 catch(e){if(e instanceof Prisma.PrismaClientKnownRequestError&&e.code==='P2002')return fail(res,409,'SLUG_EXISTS','This module slug already exists.');throw e}
});
app.get('/api/v1/admin/projects',async(_req,res)=>res.json({data:await listProjects(db)}));
app.post('/api/v1/admin/projects/import',async(req,res)=>{
 try{
  const data=await importProject(db,String(res.locals.adminId),req.body);
  return res.status(req.body.action==='preview'?200:201).json({data});
 }catch(e){
  if(e instanceof Prisma.PrismaClientKnownRequestError&&e.code==='P2002')return fail(res,409,'SLUG_EXISTS','This project slug already exists. Choose a new slug.');
  throw e;
 }
});
app.post('/api/v1/admin/projects',async(req,res)=>{
 try{return res.status(201).json({data:await createProject(db,req.body)})}
 catch(e){if(e instanceof Prisma.PrismaClientKnownRequestError&&e.code==='P2002')return fail(res,409,'SLUG_EXISTS','This project slug already exists.');throw e}
});
app.post('/api/v1/admin/projects/:id/drafts',async(req,res)=>res.status(201).json({data:await newDraft(db,req.params.id)}));
app.get('/api/v1/admin/versions/:id',async(req,res)=>res.json({data:await readVersion(db,req.params.id)}));
app.put('/api/v1/admin/versions/:id',async(req,res)=>res.json({data:await saveDraft(db,req.params.id,req.body)}));
app.post('/api/v1/admin/versions/:id/publish',async(req,res)=>res.json({data:await publishDraft(db,req.params.id,String(res.locals.adminId),req.body)}));
app.get('/api/v1/admin/rewards',async(_req,res)=>res.json({data:await adminRewards(db)}));
app.get('/api/v1/ideas',async(req,res)=>{
 const u=await current(req);if(!u)return fail(res,401,'UNAUTHENTICATED','Sign in to continue.');
 return res.json({data:await ideas(db,u.id)});
});
app.post('/api/v1/ideas',async(req,res)=>{
 const u=await current(req);if(!u)return fail(res,401,'UNAUTHENTICATED','Sign in to continue.');
 if(!u.emailVerifiedAt)return fail(res,403,'VERIFY_EMAIL','Verify your email before submitting ideas.');
 return res.status(201).json({data:await submitIdea(db,u.id,req.body)});
});
app.get('/api/v1/admin/ideas',async(_req,res)=>res.json({data:await ideas(db)}));
app.post('/api/v1/admin/ideas/:id',async(req,res)=>res.json({data:await reviewIdea(db,req.params.id,res.locals.adminId,req.body?.status)}));
app.post('/api/v1/admin/rewards',async(req,res)=>{
 try{return res.status(201).json({data:await createReward(db,req.body)})}
 catch(e){if(e instanceof Prisma.PrismaClientKnownRequestError&&e.code==='P2002')return fail(res,409,'REWARD_SLUG_EXISTS','This reward slug already exists.');throw e}
});
app.patch('/api/v1/admin/rewards/:id',async(req,res)=>res.json({data:await updateReward(db,req.params.id,req.body)}));
app.get('/api/v1/admin/redemptions',async(_req,res)=>res.json({data:await adminRedemptions(db)}));
app.get('/api/v1/admin/redemptions/:id',async(req,res)=>res.json({data:await adminRedemption(db,req.params.id)}));
app.patch('/api/v1/admin/redemptions/:id',async(req,res)=>{
 const input=parseFulfillment(req.body);
 return res.json({data:await transitionRedemption(db,String(res.locals.adminId),req.params.id,input.status,input.reference,true)});
});
app.use((_req,res)=>fail(res,404,'NOT_FOUND','Endpoint not implemented.'));
app.use((err:unknown,_req:Request,res:Response,_next:NextFunction)=>{
 if(err instanceof VerificationError||err instanceof RewardError||err instanceof CmsError||err instanceof SubscriptionError)return fail(res,err.status,err.code,err.message);
 if(err instanceof Prisma.PrismaClientKnownRequestError && err.code==='P2002')return fail(res,409,'CONFLICT','Email or username is already in use.');
 if(err && typeof err==='object' && 'status' in err && err.status===400)return fail(res,400,'INVALID_JSON','Invalid request body.');
 if(err && typeof err==='object' && 'status' in err && err.status===413)return fail(res,413,'BODY_TOO_LARGE','Request is too large.');
 console.error('API error',err instanceof Error?err.name:'unknown');
 return fail(res,503,'SERVICE_UNAVAILABLE','Service temporarily unavailable.');
});
const port=Number(process.env.PORT??4000);
if(!Number.isInteger(port)||port<1||port>65535)throw new Error('Invalid PORT');
if(production&&(!process.env.DATABASE_URL||!process.env.WEB_ORIGIN))throw new Error('Production requires DATABASE_URL and WEB_ORIGIN');
const server=app.listen(port,process.env.HOST??'127.0.0.1',()=>console.log('BNB API listening on port',port));
let stopping=false;
function shutdown(){
 if(stopping)return;stopping=true;
 const timeout=setTimeout(()=>process.exit(1),15000);timeout.unref();
 server.close(()=>{void db.$disconnect().finally(()=>{clearTimeout(timeout);process.exit(0)})});
}
process.on('SIGTERM',shutdown);process.on('SIGINT',shutdown);
