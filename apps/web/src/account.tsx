import {Ideas} from './ideas';
import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import {ActivityHeatmap,AchievementGrid,LevelCard,ProjectBadges,ProjectProgressList} from './progress';
import type {Progress} from './progress';
export type Account={emailVerifiedAt:string|null;id:string;email:string;username:string;name:string;phone:string|null;avatarUrl:string|null;role:'STUDENT'|'ADMIN'};
import {useOptions} from './identity';
import { api } from './api';
export { api } from './api';
import { RewardStore } from './rewards';
import {useMembership} from './subscriptions';
export function Avatar({account}:{account:Account}){return account.avatarUrl?<img className="account-avatar" src={account.avatarUrl} alt="Profile photo"/>:<span className="account-avatar initials">{(account.name||account.username).slice(0,2).toUpperCase()}</span>}
export function AuthForm({mode,onMode,onSuccess}:{mode:'login'|'register';onMode:()=>void;onSuccess:(account:Account)=>void}){
 const options=useOptions();const [forgot,setForgot]=useState(false),[notice,setNotice]=useState('');
 const [email,setEmail]=useState(''),[password,setPassword]=useState(''),[name,setName]=useState(''),[username,setUsername]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 async function submit(e:FormEvent){e.preventDefault();setBusy(true);setError('');try{if(forgot){await api('/auth/forgot','POST',{email});setNotice('If this email has a password account, check your inbox for a reset link.');return}const account=await api<Account>('/auth/'+mode,'POST',mode==='register'?{email,password,name,username}:{email,password});setPassword('');onSuccess(account)}catch(e){setError(e instanceof Error?e.message:'Request failed.')}finally{setBusy(false)}}
 return <form className="account-form" onSubmit={submit}>
 {!forgot&&(options.github||options.google)&&<div className="providers">{options.google&&<a href="/api/v1/auth/google/start">Continue with Google</a>}{options.github&&<a href="/api/v1/auth/github/start">Continue with GitHub</a>}<small>or use your email</small></div>}
 {mode==='register'&&<><label>Full name<input required maxLength={80} autoComplete="name" value={name} onChange={e=>setName(e.target.value)}/></label><label>Username<input required pattern="[a-z0-9_]{3,24}" maxLength={24} autoComplete="username" value={username} onChange={e=>setUsername(e.target.value)} placeholder="your_username"/></label></>}
 <label>Email<input type="email" required maxLength={254} autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)}/></label>
 {!forgot&&<label>Password<input type="password" required minLength={mode==='register'?12:1} maxLength={128} autoComplete={mode==='register'?'new-password':'current-password'} value={password} onChange={e=>setPassword(e.target.value)}/></label>}
 {mode==='register'&&<small>Use at least 12 characters. {options.email?'Check your inbox after signing up.':''}</small>}
 {error&&<p role="alert">{error}</p>}<button className="primary" disabled={busy}>{busy?'Please wait…':forgot?'Send reset link':mode==='register'?'Create account':'Sign in'}</button>
 {notice&&<p role="status">{notice}</p>}
 {mode==='login'&&options.email&&<button type="button" disabled={busy} onClick={()=>{setForgot(!forgot);setPassword('');setNotice('');setError('')}}>{forgot?'Back to sign in':'Forgot password?'}</button>}
 {!forgot&&<button type="button" disabled={busy} onClick={()=>{setError('');setPassword('');onMode()}}>{mode==='register'?'Already have an account? Sign in':'New here? Create an account'}</button>}</form>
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
 const member=useMembership(account.id);
 return <><div className="page-heading"><span className="eyebrow">YOUR WORKSPACE</span><h1>Welcome, {account.name||account.username}.</h1><p>Keep building, one task at a time.</p></div>{member&&<section className="panel membership-banner"><div><h2>{member.plan==='FREE'?'Free':member.plan==='PLUS'?'Plus':'Pro'} membership</h2><p>{member.expiresAt?'Active until '+new Date(member.expiresAt).toLocaleDateString():'Explore free learning projects.'}</p></div><a href="#subscriptions" className="text-link">Manage plan →</a></section>}{error?<ProgressError error={error} retry={retry}/>:!p?<p role="status">Loading learning progress…</p>:<>
 <div className="progress-stats">{[['Enrolled projects',p.enrollments],['Verified XP',p.xp],['Available credits',p.credits],['Verified tasks',p.verifiedTasks]].map(([label,value])=><article className="stat" key={label}><small>{label}</small><h2>{Number(value).toLocaleString()}</h2></article>)}</div>
 <LevelCard progress={p}/><ActivityHeatmap activity={p.activity}/><ProjectProgressList progress={p}/><AchievementGrid progress={p}/><ProjectBadges progress={p}/></>}<a className="primary" href="#projects">Explore projects →</a></>
}
export function RewardsPage({account,onSignIn}:{account:Account|null;onSignIn:()=>void}){
 const {progress:p,error,retry}=useLearningProgress(account?.id);
 return <><div className="page-heading"><h1>XP &amp; Rewards</h1><p>Verify tasks for XP. Complete a project to earn redeemable credits.</p></div>
 {account?(error?<ProgressError error={error} retry={retry}/>:p?<><div className="three-grid"><article className="stat"><small>Available credits</small><h2>{p.credits.toLocaleString()}</h2><p>From your credit ledger</p></article><article className="stat"><small>Verified XP</small><h2>{p.xp.toLocaleString()}</h2><p>From completed tasks</p></article><article className="stat"><small>Achievements</small><h2>{p.achievements.filter(a=>a.unlocked).length}</h2><p>Unlocked milestones</p></article></div><LevelCard progress={p}/></>:<p role="status">Loading your rewards…</p>):<section className="panel"><h2>Your learning rewards</h2><p>Sign in to see your XP, credits and achievements.</p><button className="primary" onClick={onSignIn}>Sign in</button></section>}
 <section className="panel"><h2>Earn credits</h2><p>Each verified task earns XP. Finish every required task to earn credits once per project. XP tracks progress and cannot be spent. Check the store below for current Plus pass availability.</p><div className="three-grid credit-rules">{[['Basic','1'],['Intermediate','2'],['Advanced / Premium','5']].map(([t,n])=><article className="stat" key={t}><small>{t}</small><h2>{n}</h2><p>Credits per completed project</p></article>)}</div></section>
 <Ideas key={account?.id} signedIn={!!account} onSignIn={onSignIn}/>
 <RewardStore key={account?.id??'guest'} account={account} credits={p?.credits??null} onSignIn={onSignIn} onBalanceChange={retry}/>{p&&<AchievementGrid progress={p}/>}</>;
}
