import {ImportProject,Outline} from './import-project';
import {Ideas} from './ideas';
import {useEffect,useState} from 'react';
import type {FormEvent} from 'react';
import {api} from './api';


type Version={id:string;number:number;state:'DRAFT'|'PUBLISHED'|'ARCHIVED';difficulty:string;accessTier:string;revision:number;_count:{enrollments:number}};
type Project={id:string;slug:string;title:string;module:{title:string};latestVersionId:string|null;versions:Version[]};
type Task={logicalKey:string;title:string;instructions:string;xp:number;eligible:boolean;checker:string;verification?:{type:string}};
type Phase={title:string;tasks:Task[]};
type Draft=Version&{guide?:unknown;project:{title:string;slug:string;module:{title:string;slug:string}};phases:Phase[]};
type Bundle={version:Draft;validation:{valid:boolean;blockers:string[];warnings:string[]}};
type Overview={students:number;modules:number;projects:number;drafts:number;published:number;enrollments:number;pendingRedemptions:number};
const message=(e:unknown)=>e instanceof Error?e.message:'Request failed.';
const slugify=(title:string)=>title.toLowerCase().trim().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,60);
const difficulties=['BASIC','INTERMEDIATE','ADVANCED'],plans=['FREE','PLUS','PRO'];
const checkerOptions=[['LAB_CHECK','Built-in lab checkpoint'],['NONE','Not configured'],['GITHUB_REACT_SETUP','GitHub React / Vite setup'],['VITE_RUNTIME','Isolated Vite build and HTTP check']];
function selectOptions(values:string[]){return values.map(v=><option key={v}>{v}</option>)}
function ErrorLine({error}:{error:string}){return error?<p className="admin-error" role="alert">{error}</p>:null}
function swap<T>(items:T[],i:number,j:number){const copy=[...items];[copy[i],copy[j]]=[copy[j],copy[i]];return copy}

function sourceFor(v:Draft){
 return JSON.stringify({schemaVersion:2,guide:v.guide,difficulty:v.difficulty,accessTier:v.accessTier,
 phases:v.phases.map(p=>({title:p.title,tasks:p.tasks.map(({logicalKey,title,instructions,xp,verification})=>({logicalKey,title,instructions,xp,verification}))}))},null,2)
}
function CurriculumEditor({initial,onSaved,onClose}:{initial:Bundle;onSaved:(b:Bundle)=>void;onClose:()=>void}){
 const [bundle,setBundle]=useState(initial),[draft,setDraft]=useState(initial.version),[dirty,setDirty]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const editable=draft.state==='DRAFT';
 const [source,setSource]=useState(()=>sourceFor(initial.version));
 function download(){
  const url=URL.createObjectURL(new Blob([JSON.stringify({...JSON.parse(sourceFor(draft)),title:draft.project.title,slug:draft.project.slug,module:draft.project.module},null,2)],{type:'application/json'}));
  const a=document.createElement('a');a.href=url;a.download=draft.project.slug+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 }
 function modify(patch:Partial<Draft>){setDraft(d=>({...d,...patch}));setDirty(true);setNotice('')}
 function updatePhase(i:number,patch:Partial<Phase>){modify({phases:draft.phases.map((p,k)=>k===i?{...p,...patch}:p)})}
 function updateTask(i:number,j:number,patch:Partial<Task>){updatePhase(i,{tasks:draft.phases[i].tasks.map((t,k)=>k===j?{...t,...patch}:t)})}
 function addTask(i:number){const p=draft.phases[i];let key='task-'+(p.tasks.length+1);while(p.tasks.some(t=>t.logicalKey===key))key+='-new';updatePhase(i,{tasks:[...p.tasks,{logicalKey:key,title:'',instructions:'',xp:10,eligible:true,checker:'NONE'}]})}
 function close(){if(!dirty||window.confirm('Discard your unsaved changes?'))onClose()}
 async function action(publish:boolean){
  if(publish&&(dirty||!bundle.validation.valid||!window.confirm('Publish this curriculum? Existing enrollments will keep their original version.')))return;
  setBusy(true);setError('');setNotice('');
  try{const next=await api<Bundle>('/admin/versions/'+draft.id+(publish?'/publish':''),publish?'POST':'PUT',publish?{revision:draft.revision}:draft.guide?{...JSON.parse(source),revision:draft.revision}:{revision:draft.revision,difficulty:draft.difficulty,accessTier:draft.accessTier,phases:draft.phases});setBundle(next);setDraft(next.version);setSource(sourceFor(next.version));setDirty(false);setNotice(publish?'Published. The catalog now uses this curriculum.':'Draft saved. Validation updated.');onSaved(next)}catch(e){setError(message(e))}finally{setBusy(false)}
 }
 return <section className="panel admin-editor"><div className="admin-row"><div><h2>{draft.project.title}</h2><p className="small">Curriculum {draft.number} · {draft.state} · revision {draft.revision}</p></div><button disabled={busy} onClick={close}>← Project list</button></div>
 <ErrorLine error={error}/>{notice&&<p role="status">{notice}</p>}
 {!editable&&<p>Published curriculum is read-only. Create a new draft to make changes.</p>}
 {draft.guide?<><div className="admin-row"><h3>Saved curriculum</h3><button disabled={dirty||busy} onClick={download}>Export JSON</button></div>
 <Outline phases={draft.phases}/>
 {editable&&<label>Edit version JSON (the project title, slug and module stay fixed)<textarea className="json-source" aria-label="Version JSON" disabled={busy} rows={16} spellCheck={false} value={source} onChange={e=>{setSource(e.target.value);setDirty(true);setNotice('')}}/></label>}</>:<fieldset disabled={!editable||busy} className="admin-fields"><div className="admin-grid"><label>Difficulty<select value={draft.difficulty} onChange={e=>modify({difficulty:e.target.value})}>{selectOptions(difficulties)}</select></label><label>Access plan<select value={draft.accessTier} onChange={e=>modify({accessTier:e.target.value})}>{selectOptions(plans)}</select></label></div>
 {draft.phases.map((p,i)=><div className="admin-phase" key={i}><div className="admin-row"><h3>Phase {i+1}</h3>{editable&&<div className="admin-actions"><button type="button" disabled={!i} onClick={()=>modify({phases:swap(draft.phases,i,i-1)})}>↑</button><button type="button" disabled={i===draft.phases.length-1} onClick={()=>modify({phases:swap(draft.phases,i,i+1)})}>↓</button><button type="button" onClick={()=>{if(window.confirm('Remove this phase and its tasks?'))modify({phases:draft.phases.filter((_,k)=>k!==i)})}}>Remove phase</button></div>}</div><label>Phase title<input value={p.title} maxLength={100} onChange={e=>updatePhase(i,{title:e.target.value})}/></label>
 {p.tasks.map((t,j)=><div className="admin-task" key={j}><div className="admin-row"><strong>Task {j+1}</strong>{editable&&<div className="admin-actions"><button type="button" disabled={!j} onClick={()=>updatePhase(i,{tasks:swap(p.tasks,j,j-1)})}>↑</button><button type="button" disabled={j===p.tasks.length-1} onClick={()=>updatePhase(i,{tasks:swap(p.tasks,j,j+1)})}>↓</button><button type="button" onClick={()=>updatePhase(i,{tasks:p.tasks.filter((_,k)=>k!==j)})}>Remove task</button></div>}</div><div className="admin-grid"><label>Task title<input value={t.title} maxLength={120} onChange={e=>updateTask(i,j,{title:e.target.value})}/></label><label>Task key<input value={t.logicalKey} maxLength={60} onChange={e=>updateTask(i,j,{logicalKey:e.target.value})}/></label></div><label>Instructions<textarea rows={5} value={t.instructions} maxLength={12000} onChange={e=>updateTask(i,j,{instructions:e.target.value})}/></label><div className="admin-grid"><label>Verification template<select value={t.checker} onChange={e=>updateTask(i,j,{checker:e.target.value})}>{checkerOptions.map(([value,label])=><option value={value} key={value}>{label}</option>)}</select></label><label>XP<input type="number" min={0} max={500} disabled={!t.eligible} value={t.xp} onChange={e=>updateTask(i,j,{xp:Number(e.target.value)})}/></label></div><label className="admin-check"><input type="checkbox" checked={t.eligible} onChange={e=>updateTask(i,j,{eligible:e.target.checked,xp:e.target.checked?10:0})}/> Earn XP and credits after verification</label></div>)}
 {editable&&<button type="button" disabled={p.tasks.length>=25} onClick={()=>addTask(i)}>+ Add task</button>}</div>)}
 {editable&&<button type="button" disabled={draft.phases.length>=25} onClick={()=>modify({phases:[...draft.phases,{title:'',tasks:[]}]})}>+ Add phase</button>}</fieldset>}
 <div className="admin-validation"><h3>{dirty?'Validation of last saved draft':bundle.validation.valid?'Ready to publish':'Publication checks'}</h3>{dirty&&<p>Save your changes to refresh checks.</p>}{bundle.validation.blockers.length>0&&<ul>{bundle.validation.blockers.map(b=><li key={b}>{b}</li>)}</ul>}{bundle.validation.warnings.map(w=><p className="small" key={w}>{w}</p>)}</div>
 {editable&&<div className="admin-actions"><button className="primary" disabled={busy||!dirty} onClick={()=>void action(false)}>Save draft</button><button className="primary" disabled={busy||dirty||!bundle.validation.valid} onClick={()=>void action(true)}>Publish curriculum</button>{dirty&&<span className="small">Unsaved changes</span>}</div>}</section>
}
function Curriculum(){
 const [projects,setProjects]=useState<Project[]>([]),[editor,setEditor]=useState<Bundle|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[loading,setLoading]=useState(true);
 const [search,setSearch]=useState(''),[limit,setLimit]=useState(30);
 const filtered=projects.filter(p=>(p.title+' '+p.slug+' '+p.module.title).toLowerCase().includes(search.trim().toLowerCase()));
 async function refresh(){setError('');try{setProjects(await api<Project[]>('/admin/projects'))}catch(e){setError(message(e))}finally{setLoading(false)}}
 useEffect(()=>{void refresh()},[]);
 async function request(work:()=>Promise<void>){setBusy(true);setError('');try{await work()}catch(e){setError(message(e))}finally{setBusy(false)}}
 async function open(id:string){await request(async()=>setEditor(await api<Bundle>('/admin/versions/'+id)))}
 if(editor)return <CurriculumEditor key={editor.version.id} initial={editor} onSaved={b=>{setEditor(b);void refresh()}} onClose={()=>{setEditor(null);void refresh()}}/>;
 return <><ErrorLine error={error}/><ImportProject onImported={async id=>{await refresh();await open(id)}}/><section className="panel"><div className="admin-row"><h2>Projects & curricula</h2><button disabled={busy} onClick={()=>void refresh()}>Refresh</button></div><input type="text" aria-label="Find a curriculum" placeholder="Search by title, slug or module" value={search} onChange={e=>{setSearch(e.target.value);setLimit(30)}}/>{loading?<p>Loading curriculum…</p>:filtered.length===0?<p>No matching projects.</p>:filtered.slice(0,limit).map(p=><div className="admin-project" key={p.id}><div className="admin-row"><div><h3>{p.title}</h3><p className="small">{p.module.title} · {p.slug}</p></div>{p.latestVersionId&&!p.versions.some(v=>v.state==='DRAFT')&&<button disabled={busy} onClick={()=>void request(async()=>{const v=await api<Version>('/admin/projects/'+p.id+'/drafts','POST');await refresh();setEditor(await api<Bundle>('/admin/versions/'+v.id))})}>+ New draft</button>}</div>{p.versions.map(v=><div key={v.id} className="admin-version"><div><strong>Curriculum {v.number}</strong> <span className="admin-tag">{p.latestVersionId===v.id?'Live':v.state}</span><p className="small">{v.difficulty} · {v.accessTier} · {v._count.enrollments} enrolled</p></div><button disabled={busy} onClick={()=>void open(v.id)}>{v.state==='DRAFT'?'Edit draft':'View'}</button></div>)}</div>)}{filtered.length>limit&&<button onClick={()=>setLimit(v=>v+30)}>Show more projects</button>}</section></>
}
type Reward={id:string;title:string;slug:string;description:string;kind:'MERCHANDISE'|'SUBSCRIPTION';creditCost:number;stock:number;active:boolean;revision:number;subscriptionPlan:string|null;subscriptionDays:number|null};
function RewardEditor({reward,onDone}:{reward?:Reward;onDone:()=>void}){
 const [subscriptionPlan,setSubscriptionPlan]=useState(reward?.subscriptionPlan??'PLUS'),[subscriptionDays,setSubscriptionDays]=useState(reward?.subscriptionDays??30);
 const [title,setTitle]=useState(reward?.title??''),[description,setDescription]=useState(reward?.description??''),[kind,setKind]=useState<Reward['kind']>(reward?.kind??'MERCHANDISE'),[creditCost,setCost]=useState(reward?.creditCost??0),[stock,setStock]=useState(reward?.stock??0),[active,setActive]=useState(reward?.active??false),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 async function submit(e:FormEvent){e.preventDefault();setBusy(true);setError('');try{await api('/admin/rewards'+(reward?'/'+reward.id:''),reward?'PATCH':'POST',{title,description,creditCost,stock,active,...(kind==='SUBSCRIPTION'?{subscriptionPlan,subscriptionDays}:{}),...(reward?{revision:reward.revision}:{slug:slugify(title),kind})});onDone()}catch(e){setError(message(e))}finally{setBusy(false)}}
 return <form onSubmit={submit} className="admin-fields admin-phase"><h3>{reward?'Edit '+reward.title:'Create reward'}</h3><ErrorLine error={error}/><label>Title<input required value={title} onChange={e=>setTitle(e.target.value)}/></label><label>Description<textarea required rows={3} value={description} onChange={e=>setDescription(e.target.value)}/></label>{!reward&&<label>Reward type<select value={kind} onChange={e=>{setKind(e.target.value as Reward['kind']);setActive(false)}}><option>MERCHANDISE</option><option>SUBSCRIPTION</option></select></label>}<div className="admin-grid"><label>Credits<input type="number" min={0} required value={creditCost} onChange={e=>setCost(Number(e.target.value))}/></label><label>Stock<input type="number" min={0} required value={stock} onChange={e=>setStock(Number(e.target.value))}/></label></div><label className="admin-check"><input type="checkbox" checked={active}  onChange={e=>setActive(e.target.checked)}/> Active in reward catalog</label>{kind==='SUBSCRIPTION'&&<div className="admin-grid"><label>Access plan<select value={subscriptionPlan} onChange={e=>setSubscriptionPlan(e.target.value)}><option>PLUS</option><option>PRO</option></select></label><label>Days of access<input type="number" min={1} max={365} required value={subscriptionDays} onChange={e=>setSubscriptionDays(Number(e.target.value))}/></label></div>}<button className="primary" disabled={busy}>Save reward</button></form>
}
function RewardAdmin(){
 const [rewards,setRewards]=useState<Reward[]>([]),[error,setError]=useState(''),[selected,setSelected]=useState<string|null>(null),[loading,setLoading]=useState(true);
 async function refresh(){try{setRewards(await api<Reward[]>('/admin/rewards'));setError('')}catch(e){setError(message(e))}finally{setLoading(false)}}
 useEffect(()=>{void refresh()},[]);
 return <section className="panel"><div className="admin-row"><h2>Reward catalog</h2><button onClick={()=>setSelected('new')}>+ Add reward</button></div><ErrorLine error={error}/>{selected==='new'&&<RewardEditor key="new" onDone={()=>{setSelected(null);void refresh()}}/>}{loading?<p>Loading…</p>:rewards.map(r=><div key={r.id} className="admin-project"><div className="admin-row"><div><h3>{r.title}</h3><p className="small">{r.creditCost} credits · {r.stock} in stock · {r.active?'Active':'Inactive'}</p></div><button onClick={()=>setSelected(selected===r.id?null:r.id)}>{selected===r.id?'Close':'Edit'}</button></div>{selected===r.id&&<RewardEditor key={r.id+':'+r.revision} reward={r} onDone={()=>{setSelected(null);void refresh()}}/>}</div>)}</section>
}
type Redemption={id:string;rewardTitle:string;creditCost:number;status:string;user:{username:string};recipient?:string;deliveryAddress?:string;deliveryPhone?:string;reference?:string|null};
function Fulfillment(){
 const [rows,setRows]=useState<Redemption[]>([]),[selected,setSelected]=useState<Redemption|null>(null),[reference,setReference]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[loading,setLoading]=useState(true);
 async function refresh(){try{setRows(await api<Redemption[]>('/admin/redemptions'));setError('')}catch(e){setError(message(e))}finally{setLoading(false)}}
 useEffect(()=>{void refresh()},[]);
 async function inspect(id:string){setBusy(true);setError('');try{const row=await api<Redemption>('/admin/redemptions/'+id);setSelected(row);setReference(row.reference??'')}catch(e){setError(message(e))}finally{setBusy(false)}}
 async function transition(status:string){if(!selected||!window.confirm('Change this redemption to '+status+'?'))return;setBusy(true);setError('');try{await api('/admin/redemptions/'+selected.id,'PATCH',{status,reference:status==='FULFILLED'?reference:null});setSelected(null);await refresh()}catch(e){setError(message(e))}finally{setBusy(false)}}
 return <section className="panel"><div className="admin-row"><h2>Redemption requests</h2><button onClick={()=>void refresh()}>Refresh</button></div><ErrorLine error={error}/>{loading?<p>Loading…</p>:!rows.length?<p>No redemption requests yet.</p>:rows.map(r=><div className="admin-version" key={r.id}><div><strong>{r.rewardTitle}</strong><p className="small">@{r.user.username} · {r.creditCost} credits · {r.status}</p></div><button disabled={busy} onClick={()=>void inspect(r.id)}>Details</button></div>)}{selected&&<div className="admin-phase admin-fields"><div className="admin-row"><h3>{selected.rewardTitle} · {selected.status}</h3><button disabled={busy} onClick={()=>setSelected(null)}>Close details</button></div><p>Recipient: {selected.recipient||'—'}</p><p>Address: {selected.deliveryAddress||'—'}</p><p>Phone: {selected.deliveryPhone||'—'}</p>{selected.status==='PROCESSING'&&<label>Fulfillment reference<input value={reference} onChange={e=>setReference(e.target.value)}/></label>}<div className="admin-actions">{selected.status==='REQUESTED'&&<button disabled={busy} className="primary" onClick={()=>void transition('PROCESSING')}>Start processing</button>}{selected.status==='PROCESSING'&&<button disabled={busy||!reference.trim()} className="primary" onClick={()=>void transition('FULFILLED')}>Mark fulfilled</button>}{['REQUESTED','PROCESSING'].includes(selected.status)&&<button disabled={busy} onClick={()=>void transition('CANCELLED')}>Cancel & refund</button>}</div>{selected.reference&&<p>Reference: {selected.reference}</p>}</div>}</section>
}
type Student={id:string;name:string;username:string;_count:{enrollments:number;sessions:number}};
function Students(){
 const [query,setQuery]=useState(''),[rows,setRows]=useState<Student[]>([]),[error,setError]=useState(''),[busy,setBusy]=useState(true);
 async function load(term:string,id?:string){
  setBusy(true);setError('');
  try{
   if(id)await api('/admin/students/'+id+'/sign-out','POST');
   setRows(await api<Student[]>('/admin/students?q='+encodeURIComponent(term.trim())));
  }catch(e){setError(message(e))}finally{setBusy(false)}
 }
 useEffect(()=>{void load('')},[]);
 return <section className="panel"><h2>Students</h2><p>Showing up to 30 newest matches.</p>
 <form className="inline-form" onSubmit={e=>{e.preventDefault();if(!busy)void load(query)}}>
 <input aria-label="Find students" placeholder="Name or username" value={query} maxLength={64} onChange={e=>setQuery(e.target.value)}/>
 <button disabled={busy}>Find</button></form><ErrorLine error={error}/>
 {busy?<p role="status">Loading students…</p>:rows.length===0&&!error?<p>No matching students.</p>:rows.map(s=><div key={s.id} className="task-row student-row">
 <div><strong>{s.name} @{s.username}</strong><p>{s._count.enrollments} projects · {s._count.sessions} active sessions</p></div>
 <button disabled={!s._count.sessions} onClick={()=>{if(window.confirm('Sign @'+s.username+' out on all devices?'))void load(query,s.id)}}>End sessions</button>
 </div>)}</section>
}
export function AdminDashboard(){
 const [tab,setTab]=useState('Overview'),[overview,setOverview]=useState<Overview|null>(null),[error,setError]=useState('');
 function refresh(){setError('');api<Overview>('/admin/overview').then(setOverview).catch(e=>setError(message(e)))}
 useEffect(()=>{if(tab==='Overview')refresh()},[tab]);
 return <div className="admin-page"><div className="page-heading"><h1>Admin dashboard</h1><p>Manage learning content, publication and rewards.</p></div><div className="admin-tabs" aria-label="Admin sections">{['Overview','Curriculum','Students','Rewards','Ideas','Fulfillment'].map(t=><button key={t} aria-pressed={tab===t} className={tab===t?'selected':''} onClick={()=>setTab(t)}>{t}</button>)}</div>{tab==='Overview'&&<><section className="panel import-row"><div><h2>Project tools</h2><p>Upload a curriculum or test any Plus or Pro project with admin access.</p></div><div className="admin-actions"><button className="primary" onClick={()=>setTab('Curriculum')}>Import project JSON</button><a className="text-link" href="#premium">Test premium projects →</a></div></section><ErrorLine error={error}/>{overview?<div className="admin-metrics">{([['Students',overview.students],['Modules',overview.modules],['Projects',overview.projects],['Published projects',overview.published],['Draft curricula',overview.drafts],['Enrollments',overview.enrollments],['Pending redemptions',overview.pendingRedemptions]] as const).map(([label,value])=><article className="stat" key={label}><p>{label}</p><h2>{value}</h2></article>)}</div>:!error?<p>Loading overview…</p>:<button onClick={refresh}>Retry</button>}</>}{tab==='Ideas'&&<Ideas admin/>}{tab==='Students'&&<Students/>}{tab==='Curriculum'&&<Curriculum/>}{tab==='Rewards'&&<RewardAdmin/>}{tab==='Fulfillment'&&<Fulfillment/>}</div>
}
