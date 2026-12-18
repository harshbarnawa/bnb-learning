import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import {ActivityHeatmap,AchievementGrid,LevelCard,ProjectBadges,ProjectProgressList} from './progress';
import type {Progress} from './progress';
export type Account={id:string;email:string;username:string;name:string;phone:string|null;avatarUrl:string|null};
export async function api<T>(path:string,method='GET',body?:unknown):Promise<T>{
 const res=await fetch('/api/v1'+path,{method,credentials:'same-origin',headers:{'x-bnb-request':'1',...(body!==undefined?{'Content-Type':'application/json'}:{})},...(body!==undefined?{body:JSON.stringify(body)}:{})});
 if(res.status===204)return undefined as T;
 if(!(res.headers.get('content-type')??'').includes('application/json'))throw new Error('Account service is not available yet.');
 const result=await res.json();if(!res.ok)throw new Error(result.error?.message??'Request failed.');return result.data as T;
}
export function Avatar({account}:{account:Account}){return account.avatarUrl?<img className="account-avatar" src={account.avatarUrl} alt="Profile photo"/>:<span className="account-avatar initials">{(account.name||account.username).slice(0,2).toUpperCase()}</span>}
export function AuthForm({mode,onMode,onSuccess}:{mode:'login'|'register';onMode:()=>void;onSuccess:(account:Account)=>void}){
 const [email,setEmail]=useState(''),[password,setPassword]=useState(''),[name,setName]=useState(''),[username,setUsername]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 async function submit(e:FormEvent){e.preventDefault();setBusy(true);setError('');try{const account=await api<Account>('/auth/'+mode,'POST',mode==='register'?{email,password,name,username}:{email,password});setPassword('');onSuccess(account)}catch(e){setError(e instanceof Error?e.message:'Request failed.')}finally{setBusy(false)}}
 return <form className="account-form" onSubmit={submit}>
 {mode==='register'&&<><label>Full name<input required maxLength={80} autoComplete="name" value={name} onChange={e=>setName(e.target.value)}/></label><label>Username<input required pattern="[a-z0-9_]{3,24}" maxLength={24} autoComplete="username" value={username} onChange={e=>setUsername(e.target.value)} placeholder="your_username"/></label></>}
 <label>Email<input type="email" required maxLength={254} autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)}/></label>
 <label>Password<input type="password" required minLength={mode==='register'?12:1} maxLength={128} autoComplete={mode==='register'?'new-password':'current-password'} value={password} onChange={e=>setPassword(e.target.value)}/></label>
 {mode==='register'&&<small>Use at least 12 characters. Email verification is not yet available.</small>}
 {error&&<p role="alert">{error}</p>}<button className="primary" disabled={busy}>{busy?'Please wait…':mode==='register'?'Create account':'Sign in'}</button>
 <button type="button" disabled={busy} onClick={()=>{setError('');setPassword('');onMode()}}>{mode==='register'?'Already have an account? Sign in':'New here? Create an account'}</button></form>
}
function useLearningProgress(accountId:string|undefined){
 const [progress,setProgress]=useState<Progress|null>(null),[error,setError]=useState(''),[attempt,setAttempt]=useState(0);
 useEffect(()=>{
  let live=true;setProgress(null);setError('');
  if(accountId)api<Progress>('/dashboard').then(d=>{if(live)setProgress(d)}).catch(e=>{if(live)setError(e instanceof Error?e.message:'Could not load progress.')});
  return()=>{live=false};
 },[accountId,attempt]);
 return {progress,error,retry:()=>setAttempt(n=>n+1)};
}
function ProgressError({error,retry}:{error:string;retry:()=>void}){return <div className="panel" role="alert"><p>{error}</p><button onClick={retry}>Retry</button></div>}
export function Profile({account,onUpdate}:{account:Account;onUpdate:(a:Account)=>void}){
 const {progress,error,retry}=useLearningProgress(account.id);
 const [name,setName]=useState(account.name),[username,setUsername]=useState(account.username),[phone,setPhone]=useState(account.phone??''),[avatarUrl,setAvatar]=useState(account.avatarUrl),[message,setMessage]=useState(''),[busy,setBusy]=useState(false);
 async function photo(file:File|undefined){if(!file)return;setMessage('');if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>128*1024){setMessage('Choose a PNG, JPEG or WebP under 128 KB.');return;}const reader=new FileReader();reader.onload=()=>setAvatar(String(reader.result));reader.onerror=()=>setMessage('Could not read image.');reader.readAsDataURL(file);}
 async function save(e:FormEvent){e.preventDefault();setBusy(true);setMessage('');try{const updated=await api<Account>('/profile','PATCH',{name,username,phone:phone.trim()||null,avatarUrl});onUpdate(updated);setMessage('Profile saved.')}catch(e){setMessage(e instanceof Error?e.message:'Could not save profile.')}finally{setBusy(false)}}
 return <><div className="page-heading"><h1>Profile settings</h1><p>Manage your personal information.</p></div><section className="panel profile"><div className="profile-header"><Avatar account={{...account,avatarUrl}}/><div><h2>{account.name}</h2><p>@{account.username}</p></div></div><form className="account-form" onSubmit={save}><label>Profile photo<input type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>void photo(e.target.files?.[0])}/></label><button type="button" onClick={()=>setAvatar(null)}>Remove photo</button><label>Full name<input required maxLength={80} value={name} onChange={e=>setName(e.target.value)}/></label><label>Username<input required pattern="[a-z0-9_]{3,24}" value={username} onChange={e=>setUsername(e.target.value)}/></label><label>Email<input readOnly type="email" value={account.email}/><small>Email changes will require verification when available.</small></label><label>Phone<input type="tel" maxLength={24} value={phone} onChange={e=>setPhone(e.target.value)}/></label>{message&&<p role="status">{message}</p>}<button className="primary" disabled={busy}>{busy?'Saving…':'Save changes'}</button></form></section>{error?<ProgressError error={error} retry={retry}/>:!progress?<p role="status">Loading learning progress…</p>:<><LevelCard progress={progress}/><ActivityHeatmap activity={progress.activity}/><AchievementGrid progress={progress}/><ProjectBadges progress={progress}/></>}</>
}
export function Dashboard({account}:{account:Account}){
 const {progress:p,error,retry}=useLearningProgress(account.id);
 return <><div className="page-heading"><span className="eyebrow">YOUR WORKSPACE</span><h1>Welcome, {account.name||account.username}.</h1><p>Keep building, one task at a time.</p></div>{error?<ProgressError error={error} retry={retry}/>:!p?<p role="status">Loading learning progress…</p>:<>
 <div className="progress-stats">{[['Enrolled projects',p.enrollments],['Verified XP',p.xp],['Available credits',p.credits],['Verified tasks',p.verifiedTasks]].map(([label,value])=><article className="stat" key={label}><small>{label}</small><h2>{Number(value).toLocaleString()}</h2></article>)}</div>
 <LevelCard progress={p}/><ActivityHeatmap activity={p.activity}/><ProjectProgressList progress={p}/><AchievementGrid progress={p}/><ProjectBadges progress={p}/></>}<a className="primary" href="#projects">Explore projects →</a></>
}
export function RewardsPage({account,onSignIn}:{account:Account|null;onSignIn:()=>void}){
 const {progress:p,error,retry}=useLearningProgress(account?.id);
 return <><div className="page-heading"><h1>XP &amp; Rewards</h1><p>Earn XP and redeemable credits from verified tasks.</p></div>
 {account?(error?<ProgressError error={error} retry={retry}/>:p?<><div className="three-grid"><article className="stat"><small>Available credits</small><h2>{p.credits.toLocaleString()}</h2><p>From your credit ledger</p></article><article className="stat"><small>Verified XP</small><h2>{p.xp.toLocaleString()}</h2><p>From completed tasks</p></article><article className="stat"><small>Achievements</small><h2>{p.achievements.filter(a=>a.unlocked).length}</h2><p>Unlocked milestones</p></article></div><LevelCard progress={p}/></>:<p role="status">Loading your rewards…</p>):<section className="panel"><h2>Your learning rewards</h2><p>Sign in to see your XP, credits and achievements.</p><button className="primary" onClick={onSignIn}>Sign in</button></section>}
 <section className="panel"><h2>How credits work</h2><div className="three-grid credit-rules">{[['Basic','1'],['Intermediate','2'],['Advanced / Premium','5']].map(([t,n])=><article className="stat" key={t}><small>{t}</small><h2>{n}</h2><p>Credits per eligible verified task</p></article>)}</div></section>
 {p&&<AchievementGrid progress={p}/>}<section className="panel"><h2>Rewards store</h2><p>Redemption is not open yet. Merchandise and subscription rewards will become available after the store and fulfillment system are connected.</p></section></>;
}
