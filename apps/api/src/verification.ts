import {checkJsonRules} from './json-check.ts';
import {portfolioCheck,codeCheck} from './labs.ts';
import {canAccess} from './subscriptions.ts';
import type { PrismaClient, Prisma } from '@prisma/client';
import { randomBytes } from 'node:crypto';

export class VerificationError extends Error {
 readonly status:number;
 readonly code:string;
 constructor(status:number,code:string,message:string){super(message);this.status=status;this.code=code}
}
export type Submission={owner:string;repo:string;commitSha:string|null};
type Evidence={repositoryId:string;repositoryFullName:string;commitSha:string};
const invalid=(message:string)=>new VerificationError(400,'INVALID_EVIDENCE',message);
const failed=(message:string)=>new VerificationError(422,'CHECK_FAILED',message);
const unavailable=(message='GitHub checks are temporarily unavailable. Retry later.')=>new VerificationError(503,'VERIFIER_UNAVAILABLE',message);
export function parseSubmission(body:unknown):Submission{
 if(!body||typeof body!=='object')throw invalid('Enter a public GitHub repository URL.');
 const {repositoryUrl,commitSha,useLatest}=body as Record<string,unknown>;
 const automatic=useLatest===true&&commitSha===undefined;
 if(typeof repositoryUrl!=='string'||(!automatic&&(typeof commitSha!=='string'||! /^[a-f0-9]{40}$/i.test(commitSha))))throw invalid('Enter a public GitHub repository URL and, if specified, the 40-character commit SHA.');
 const match=/^https:\/\/github\.com\/([a-z0-9][a-z0-9-]{0,38})\/([a-z0-9_.-]{1,100})\/?$/i.exec(repositoryUrl.trim());
 if(!match)throw invalid('Use a GitHub repository URL such as https://github.com/owner/project.');
 const repo=match[2].replace(/\.git$/i,'');
 if(!repo||repo==='.'||repo==='..')throw invalid('Invalid repository name.');
 return {owner:match[1].toLowerCase(),repo:repo.toLowerCase(),commitSha:automatic?null:(commitSha as string).toLowerCase()};
}
// A published task explicitly selects a trusted, server-owned checker.
export function hasStaticChecker(checker:string){return checker==='GITHUB_REACT_SETUP'||checker==='LAB_CHECK'||checker==='JSON_CHECK';}
type Fetcher=typeof fetch;
type Obj=Record<string,unknown>;
function object(value:unknown):Obj|null{return value!==null&&typeof value==='object'&&!Array.isArray(value)?value as Obj:null}
async function readJson(path:string,signal:AbortSignal,fetcher:Fetcher):Promise<unknown|null>{
 let response:Response;
 const credential=process.env.GITHUB_VERIFIER_TOKEN?.trim();
 const clientId=process.env.GITHUB_CLIENT_ID?.trim(),clientSecret=process.env.GITHUB_CLIENT_SECRET?.trim();
 // GitHub documents server-side OAuth app credentials for authenticated public-data reads.
 const authorization=credential?'Bearer '+credential:clientId&&clientSecret?'Basic '+Buffer.from(clientId+':'+clientSecret).toString('base64'):null;
 try{
  response=await fetcher('https://api.github.com'+path,{redirect:'error',signal,headers:{Accept:'application/vnd.github+json','User-Agent':'BNB-Learning-Verification','X-GitHub-Api-Version':'2022-11-28',...(authorization?{Authorization:authorization}:{})}});
 }catch{
  console.warn('GitHub verifier request failed',signal.aborted?'timeout':'network or redirect error');
  throw unavailable(signal.aborted?'GitHub took too long to respond. Please try again.':'Could not connect to GitHub. Please retry shortly.');
 }
 if(response.status===404){await response.body?.cancel();return null}
 if(!response.ok){
  const limited=response.status===429||(response.status===403&&(response.headers.get('x-ratelimit-remaining')==='0'||response.headers.has('retry-after')));
  console.warn('GitHub verifier upstream HTTP',response.status,'rateLimited='+limited,'credentialConfigured='+Boolean(authorization));
  await response.body?.cancel();
  if(limited)throw unavailable('GitHub API request limit reached. Please wait before retrying; your code does not need to change.');
  if(response.status===401||response.status===403)throw unavailable('GitHub denied the verification service access. Please contact BNB Learning support; your code does not need to change.');
  if(response.status===409)throw failed('Push at least one commit to your repository default branch.');
  throw unavailable();
 }
 // Read a bounded response even if the upstream does not send Content-Length.
 const reader=response.body?.getReader();if(!reader)throw unavailable();
 const chunks:Uint8Array[]=[];let size=0;
 try{
  while(true){const part=await reader.read();if(part.done)break;size+=part.value.length;if(size>192*1024){await reader.cancel();throw failed('Repository evidence file is too large.');}chunks.push(part.value)}
  return JSON.parse(Buffer.concat(chunks).toString('utf8')) as unknown;
 }catch(e){if(e instanceof VerificationError)throw e;throw unavailable()}
 finally{reader.releaseLock()}
}
async function file(base:string,path:string,sha:string,signal:AbortSignal,fetcher:Fetcher):Promise<string|null>{
 const value=await readJson(base+'/contents/'+path+'?ref='+sha,signal,fetcher);if(value===null)return null;
 const row=object(value);
 if(!row||row.type!=='file'||row.encoding!=='base64'||typeof row.content!=='string'||typeof row.size!=='number'||row.size<1||row.size>64*1024)throw failed('Use a regular, non-empty evidence file under 64 KB.');
 const bytes=Buffer.from(row.content,'base64');if(bytes.length!==row.size)throw unavailable();
 return bytes.toString('utf8');
}
// Read files at an exact default-branch commit. Never clone a repository. Only lab functions run inside the bounded VM.
export async function verifyGithubEvidence(submission:Submission,token:string,fetcher:Fetcher=fetch,lab?:{slug:string;key:string},rules?:unknown[]):Promise<Evidence>{
 const signal=AbortSignal.timeout(12000);
 const base='/repos/'+encodeURIComponent(submission.owner)+'/'+encodeURIComponent(submission.repo);
 const metadata=object(await readJson(base,signal,fetcher));
 if(!metadata||metadata.private!==false||!Number.isSafeInteger(metadata.id)||Number(metadata.id)<=0||typeof metadata.full_name!=='string'||metadata.full_name.toLowerCase()!==submission.owner+'/'+submission.repo||typeof metadata.default_branch!=='string')throw failed('Repository must be public and accessible at the supplied URL.');
 const head=object(await readJson(base+'/commits/'+encodeURIComponent(metadata.default_branch),signal,fetcher));
 if(!head||typeof head.sha!=='string'||! /^[a-f0-9]{40}$/i.test(head.sha))throw failed('Push your work to the repository default branch.');
 const commitSha=head.sha.toLowerCase();
 if(submission.commitSha!==null&&commitSha!==submission.commitSha)throw failed('Push your work to the default branch and submit its latest full commit SHA.');
 if(lab){
  const get=(path:string)=>file(base,path,commitSha,signal,fetcher);
  if((await get('.bnb-verification'))?.trim()!==token)throw failed('Push the exact proof in .bnb-verification at the repository root.');
  let reason:string|null;
  if(lab.slug==='portfolio'){
   const [html,css]=await Promise.all([get('index.html'),get('style.css')]);
   if(!html||!css)throw failed('Commit index.html and style.css at the repository root.');
   reason=portfolioCheck(html,css,Number(/^portfolio-(\d+)$/.exec(lab.key)?.[1]));
  }else{
   const source=await get('src/logic.js');if(!source)throw failed('Commit src/logic.js to your default branch.');
   const app=lab.key==='interface'?(await get('src/App.jsx')??await get('src/App.tsx')):'';
   reason=await codeCheck(lab.slug,lab.key,source,app??'');
  }
  if(reason)throw failed(reason);
  return {repositoryId:String(metadata.id),repositoryFullName:metadata.full_name,commitSha};
 }
 const [proof,pkg,html]=await Promise.all([
  file(base,'.bnb-verification',commitSha,signal,fetcher),
  file(base,'package.json',commitSha,signal,fetcher),
  file(base,'index.html',commitSha,signal,fetcher)
 ]);
 if(proof?.trim()!==token)throw failed('Add the exact enrollment proof to .bnb-verification and push it with your project.');
 if(!pkg||!html?.trim())throw failed('Commit package.json and index.html at the project root.');
 let manifest:Obj|null;try{manifest=object(JSON.parse(pkg));}catch{throw failed('package.json must contain valid JSON.')}
 const deps=object(manifest?.dependencies),devDeps=object(manifest?.devDependencies),scripts=object(manifest?.scripts);
 if(typeof deps?.react!=='string'||!deps.react.trim()||typeof deps?.['react-dom']!=='string'||!deps['react-dom'].trim()||typeof (devDeps?.vite??deps?.vite)!=='string'||typeof scripts?.dev!=='string'||!/^vite(?:\s|$)/.test(scripts.dev))throw failed('Use a Vite React starter with React, React DOM, Vite and a dev script.');
 const jsx=await file(base,'src/App.jsx',commitSha,signal,fetcher);
 const app=jsx??await file(base,'src/App.tsx',commitSha,signal,fetcher);
 if(!app?.trim())throw failed('Commit a non-empty src/App.jsx or src/App.tsx.');
 if(rules){
  const source=rules.length>1?await file(base,'src/logic.js',commitSha,signal,fetcher):'';
  const reason=await checkJsonRules(rules,source??'',app,jsx?'src/App.jsx':'src/App.tsx');
  if(reason)throw failed(reason);
 }
 return {repositoryId:String(metadata.id),repositoryFullName:metadata.full_name,commitSha};
}
export async function getProof(db:PrismaClient,enrollmentId:string){
 return db.repositoryProof.upsert({where:{enrollmentId},create:{enrollmentId,token:randomBytes(24).toString('hex')},update:{},select:{token:true,repositoryFullName:true}});
}
export function potentialCredits(difficulty:string,eligible:boolean,accessTier='FREE'){
 return !eligible?0:accessTier!=='FREE'||difficulty==='ADVANCED'?5:difficulty==='INTERMEDIATE'?2:1;
}
// Both verification paths hold the enrollment proof lock before checking remaining work.
export async function projectAward(tx:Prisma.TransactionClient, enrollment:{id:string;userId:string;versionId:string;version:{difficulty:string;accessTier:string}}, taskId:string) {
 const {id:enrollmentId,userId,versionId,version}=enrollment;
 const phases=await tx.phase.findMany({where:{versionId},select:{tasks:{select:{id:true,eligible:true,completions:{where:{enrollmentId},select:{credits:true}}}}}});
 if(!phases.length||phases.some(p=>!p.tasks.length))return 0;
 const tasks=phases.flatMap(p=>p.tasks);
 if(tasks.some(t=>t.id!==taskId&&!t.completions.length))return 0;
 // Count legacy task awards towards the cap without clawing back spent balances.
 const previous=tasks.reduce((sum,t)=>sum+(t.completions[0]?.credits??0),0);
 const delta=potentialCredits(version.difficulty,tasks.some(t=>t.eligible),version.accessTier)-previous;
 if(delta<=0)return 0;
 await tx.creditEvent.create({data:{userId,sourceKey:'project:'+enrollmentId,delta}});
 return delta;
}
// A proof row lock serializes concurrent submissions. Both completion and credits commit together.
export async function recordCompletion(db:PrismaClient,userId:string,enrollmentId:string,taskId:string,token:string,evidence:Evidence){
 return db.$transaction(async tx=>{
  const enrollment=await tx.enrollment.findFirst({where:{id:enrollmentId,userId},include:{project:true,version:true}});
  const task=enrollment&&await tx.task.findFirst({where:{id:taskId,phase:{versionId:enrollment.versionId}},include:{phase:true}});
  if(!enrollment||!task||enrollment.projectId!==enrollment.version.projectId)throw new VerificationError(404,'NOT_FOUND','Task not found.');
  if(!await canAccess(tx,userId,enrollment.version.accessTier)||!hasStaticChecker(task.checker))throw new VerificationError(403,'CHECK_UNAVAILABLE','This task cannot be verified yet.');
  const locked=await tx.repositoryProof.updateMany({where:{enrollmentId,token,OR:[{repositoryId:null},{repositoryId:evidence.repositoryId}]},data:{repositoryId:evidence.repositoryId,repositoryFullName:evidence.repositoryFullName}});
  if(locked.count!==1)throw new VerificationError(409,'REPOSITORY_LOCKED','This project is already linked to a different repository.');
  const existing=await tx.taskCompletion.findUnique({where:{enrollmentId_taskId:{enrollmentId,taskId}}});
  if(existing)return {completion:existing,alreadyVerified:true};
  const xp=task.eligible?task.xp:0,credits=await projectAward(tx,enrollment,taskId);
  const completion=await tx.taskCompletion.create({data:{enrollmentId,taskId,repositoryId:evidence.repositoryId,commitSha:evidence.commitSha,xp,credits}});
  return {completion,alreadyVerified:false};
 });
}
