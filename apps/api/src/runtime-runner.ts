import {Sandbox} from '@vercel/sandbox';
import type {RuntimeOutcome} from './runtime-queue.ts';
import {parseSubmission} from './verification.ts';

type RuntimeEvidence={repositoryFullName:string;commitSha:string};
type CommandOptions={cmd:string;args:string[];cwd:string;timeoutMs:number;detached?:boolean;env?:Record<string,string>};
type Finished={exitCode:number|null;stdout():Promise<string>};
export type RunnerBox={
 run(options:CommandOptions):Promise<Finished>;
 restrictRegistry():Promise<void>;
 denyNetwork():Promise<void>;
 stop():Promise<void>;
};
type Factory=(input:RuntimeEvidence)=>Promise<RunnerBox>;
const cwd='/vercel/sandbox';
const failed=(message:string):RuntimeOutcome=>({state:'FAILED',message});
const unavailable=():RuntimeOutcome=>({state:'ERROR',message:'The isolated runtime was unavailable. Please retry.'});
export function sandboxConfigured(){
 return !!(process.env.BNB_SANDBOX_TOKEN&&process.env.BNB_SANDBOX_TEAM_ID&&process.env.BNB_SANDBOX_PROJECT_ID);
}
export async function createRunnerBox(evidence:RuntimeEvidence):Promise<RunnerBox>{
 if(!sandboxConfigured())throw new Error('Sandbox credentials not configured.');
 const input=parseSubmission({repositoryUrl:'https://github.com/'+evidence.repositoryFullName,commitSha:evidence.commitSha});
 if(input.commitSha===null)throw new Error('Runtime verification requires an exact commit SHA.');
 const sandbox=await Sandbox.create({
  token:process.env.BNB_SANDBOX_TOKEN!,teamId:process.env.BNB_SANDBOX_TEAM_ID!,projectId:process.env.BNB_SANDBOX_PROJECT_ID!,
  source:{type:'git',url:'https://github.com/'+input.owner+'/'+input.repo+'.git',revision:input.commitSha,depth:1},
  image:'vercel/sandbox/node:22',resources:{vcpus:1},timeout:150000,persistent:false,ports:[],
  // Allow the provider's public repository checkout; restrict to npm before installing.
  networkPolicy:{allow:['github.com','registry.npmjs.org']}
 });
 return {
  async run(options){
   if(options.detached){
    const cmd=await sandbox.runCommand({...options,detached:true});
    return {exitCode:cmd.exitCode,stdout:async()=>''};
   }
   const cmd=await sandbox.runCommand({...options,detached:false});
   return {exitCode:cmd.exitCode,stdout:()=>cmd.stdout()};
  },
  async restrictRegistry(){await sandbox.update({networkPolicy:{allow:['registry.npmjs.org']}})},
  async denyNetwork(){await sandbox.update({networkPolicy:'deny-all'})},
  async stop(){await sandbox.stop()}
 };
}
// These scripts are verifier-owned and never read from the learner's repository.
const buildCheck="const fs=require('node:fs'); const p='/tmp/bnb-verify-build/index.html'; if(!fs.existsSync(p)||!fs.statSync(p).isFile()||fs.statSync(p).size===0)process.exit(1);";
const probe=`(async()=>{
 for(let n=0;n<12;n++){
  try{
   const r=await fetch('http://127.0.0.1:4173/',{signal:AbortSignal.timeout(1000),redirect:'manual'});
   if(r.status===200&&r.headers.get('content-type')?.includes('text/html')){
    const reader=r.body?.getReader();if(reader){let count=0;let html='';const decoder=new TextDecoder();
     try{while(true){const part=await reader.read();if(part.done)break;count+=part.value.length;if(count>65536)break;html+=decoder.decode(part.value,{stream:true});}}finally{await reader.cancel().catch(()=>{});}
     if(count<=65536&&html.includes('<')&&html.includes('root')&&html.includes('<script'))return;
    }
   }else await r.body?.cancel();
  }catch{}
  await new Promise(r=>setTimeout(r,500));
 }process.exitCode=1;
})().catch(()=>{process.exitCode=1});`;
export async function runViteRuntime(evidence:RuntimeEvidence,factory:Factory=createRunnerBox):Promise<RuntimeOutcome>{
 let box:RunnerBox|undefined;
 try{
  // The factory is trusted infrastructure, never a student URL or command.
  const input=parseSubmission({repositoryUrl:'https://github.com/'+evidence.repositoryFullName,commitSha:evidence.commitSha});
 if(input.commitSha===null)throw new Error('Runtime verification requires an exact commit SHA.');
  box=await factory({repositoryFullName:input.owner+'/'+input.repo,commitSha:input.commitSha});
  const command=(cmd:string,args:string[],timeoutMs:number,detached=false)=>box!.run({cmd,args,cwd,timeoutMs,detached,env:{CI:'true'}});
  const revision=await command('git',['rev-parse','HEAD'],5000);
  if(revision.exitCode!==0||(await revision.stdout()).trim()!==input.commitSha)return failed('The isolated checkout did not match the submitted commit.');
  await box.restrictRegistry();
  const installed=await command('npm',['ci','--ignore-scripts','--no-audit','--no-fund','--registry=https://registry.npmjs.org'],65000);
  if(installed.exitCode!==0)return failed('Dependency installation failed. Commit a valid package-lock.json and check npm ci locally.');
  // Do not proceed if the provider cannot confirm the outbound deny policy update.
  await box.denyNetwork();
  const built=await command('node',['node_modules/vite/bin/vite.js','build','--outDir','/tmp/bnb-verify-build','--emptyOutDir'],30000);
  if(built.exitCode!==0)return failed('Vite build failed. Fix build errors and push a new commit.');
  if((await command('node',['-e',buildCheck],5000)).exitCode!==0)return failed('Vite did not produce an HTML build artifact.');
  const server=await command('npm',['run','dev','--','--host','127.0.0.1','--port','4173','--strictPort'],20000,true);
  if(server.exitCode!==null&&server.exitCode!==0)return failed('The development server could not start.');
  if((await command('node',['-e',probe],18000)).exitCode!==0)return failed('The development server did not return a React HTML page.');
  return {state:'PASSED',message:'Dependency installation, Vite build and local HTTP server checks passed.'};
 }catch{return unavailable()}
 finally{if(box)await box.stop().catch(()=>{});}
}
