import {useEffect,useState} from 'react';
import {api} from './account';

type TaskSummary={id:string;title:string;position:number;xp:number};
type Phase={id:string;title:string;position:number;tasks:TaskSummary[]};
type Roadmap={id:string;project:{title:string;slug:string};version:{number:number;phases:Phase[]}};
type TaskDetail={id:string;title:string;instructions:string;phase:{title:string;position:number};xp:number;potentialCredits:number;verificationStatus:'NOT_VERIFIED';verificationAvailable:boolean};

export function LearningWorkspace({enrollmentId}:{enrollmentId:string}){
 const [roadmap,setRoadmap]=useState<Roadmap|null>(null),[roadmapError,setRoadmapError]=useState(''),[selected,setSelected]=useState(''),[detail,setDetail]=useState<TaskDetail|null>(null),[taskError,setTaskError]=useState(''),[retry,setRetry]=useState(0),[roadmapRetry,setRoadmapRetry]=useState(0);
 const base='/enrollments/'+encodeURIComponent(enrollmentId);
 useEffect(()=>{
  let active=true;
  setRoadmap(null);setRoadmapError('');setSelected('');
  api<Roadmap>(base).then(r=>{if(active){setRoadmap(r);setSelected(r.version.phases.flatMap(p=>p.tasks)[0]?.id??'')}})
  .catch(e=>{if(active)setRoadmapError(e instanceof Error?e.message:'Could not load project.')});
  return()=>{active=false};
 },[base,roadmapRetry]);
 useEffect(()=>{
  let active=true;setDetail(null);setTaskError('');
  if(selected)api<TaskDetail>(base+'/tasks/'+encodeURIComponent(selected)).then(t=>{if(active)setDetail(t)})
  .catch(e=>{if(active)setTaskError(e instanceof Error?e.message:'Could not load task.')});
  return()=>{active=false};
 },[base,selected,retry]);
 const tasks=roadmap?.version.phases.flatMap(p=>p.tasks)??[];
 const index=tasks.findIndex(t=>t.id===selected);
 const current=detail?.id===selected?detail:null;
 return <>
  <a href="#dashboard" className="text-link">← My projects</a>
  {roadmapError?<section className="panel" role="alert"><p>{roadmapError}</p><button onClick={()=>setRoadmapRetry(n=>n+1)}>Retry</button></section>:!roadmap?<p role="status">Loading your project…</p>:<>
   <div className="page-heading learning-heading"><h1>{roadmap.project.title}</h1><p>{roadmap.version.phases.length} phases · {tasks.length} tasks · Curriculum {roadmap.version.number}</p></div>
   {!tasks.length?<section className="panel"><p>This curriculum does not contain tasks yet.</p></section>:<div className="learning-layout">
    <aside className="learning-outline" aria-label="Project phases">
     <h2>Project roadmap</h2>
     {roadmap.version.phases.map(p=><div className="learning-phase" key={p.id}>
      <h3>Phase {p.position} · {p.title}</h3>
      {p.tasks.map(t=><button key={t.id} className={'learning-task'+(selected===t.id?' selected':'')} aria-current={selected===t.id?'step':undefined} onClick={()=>setSelected(t.id)}><span aria-hidden="true" className="task-indicator">○</span><span>{t.title}</span></button>)}
     </div>)}
    </aside>
    <section className="learning-content" aria-label="Task instructions">
     {taskError?<div role="alert"><p>{taskError}</p><button onClick={()=>setRetry(n=>n+1)}>Retry</button></div>:!current?<p role="status">Loading task…</p>:<>
      <div className="learning-task-header"><small>Phase {current.phase.position} · Task {index+1} of {tasks.length}</small><h2>{current.title}</h2><div className="tags"><span>Not verified</span><span>+{current.xp} XP</span><span>+{current.potentialCredits} {current.potentialCredits===1?'credit':'credits'}</span></div></div>
      <div className="learning-instructions"><h3>What to build</h3><p>{current.instructions}</p></div>
      <div className="verification-panel"><h3>Verify your work</h3><p>Automatic task verification is not available yet. Reading instructions does not complete this task or award rewards.</p><button disabled>Verify task</button></div>
      <div className="learning-navigation"><button disabled={index<=0} onClick={()=>setSelected(tasks[index-1].id)}>← Previous task</button><button className="primary" disabled={index<0||index===tasks.length-1} onClick={()=>setSelected(tasks[index+1].id)}>Next task →</button></div>
     </>}
    </section>
   </div>}
  </>}
 </>;
}
