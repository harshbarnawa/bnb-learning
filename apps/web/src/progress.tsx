import {useEffect,useRef} from 'react';

export type Activity={timezone:string;currentStreak:number;longestStreak:number;activeDays:number;todayCount:number;activeDaysLast365:number;verifiedLast365:number;startDate:string;endDate:string;days:{date:string;count:number}[]};
type Achievement={id:string;title:string;description:string;target:number;value:number;progress:number;unlocked:boolean;icon:string};
type ProjectBadge={id:string;title:string;slug:string;version:number;earnedAt:string};
export type ProjectProgress={difficulty:string;accessTier:string;nextTask?:string;enrollmentId:string;slug:string;title:string;version:number;totalTasks:number;verifiedTasks:number;completed:boolean;completedAt:string|null};
export type Progress={enrollments:number;credits:number;xp:number;verifiedTasks:number;completedProjects:number;level:number;levelStartXp:number;nextLevelXp:number;xpInLevel:number;xpToNext:number;levelProgress:number;activity:Activity;achievements:Achievement[];projectBadges:ProjectBadge[];projects:ProjectProgress[]};
const dateFormat=new Intl.DateTimeFormat('en',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'});
const monthFormat=new Intl.DateTimeFormat('en',{month:'short',timeZone:'UTC'});
const formatDate=(date:string)=>dateFormat.format(new Date(date));
const icon:Record<string,string>={check:'✓',layers:'▤',zap:'ϟ',flame:'♨',trophy:'★'};

export function LevelCard({progress:p}:{progress:Progress}){
 return <section className="panel level-panel"><div className="level-emblem" aria-hidden="true">{p.level}</div><div className="level-body"><div className="level-title"><h2>Level {p.level}</h2><strong>{p.xp.toLocaleString()} XP</strong></div><p>{p.xpToNext} XP until Level {p.level+1}</p><progress className="level-bar" max={100} value={p.levelProgress} aria-label="Progress to next level"/><small>{p.xpInLevel} / {p.nextLevelXp-p.levelStartXp} XP in this level</small></div></section>
}

export function ActivityHeatmap({activity:a}:{activity:Activity}){
 const scroll=useRef<HTMLDivElement>(null);
 useEffect(()=>{if(scroll.current)scroll.current.scrollLeft=scroll.current.scrollWidth},[a.endDate]);
 const first=new Date(a.startDate+'T00:00:00Z');
 const pad=(first.getUTCDay()+6)%7;
 const cells:(Activity['days'][number]|null)[]=[...Array.from({length:pad},()=>null),...a.days];
 while(cells.length%7)cells.push(null);
 const weeks=Array.from({length:cells.length/7},(_,n)=>cells.slice(n*7,n*7+7));
 let lastMonth='';
 const labels=weeks.map(week=>{const day=week.find(d=>d&&d.date.slice(8)==='01')??(!lastMonth?week.find(Boolean):null);if(!day)return '';const month=monthFormat.format(new Date(day.date+'T00:00:00Z'));if(month===lastMonth)return '';lastMonth=month;return month});
 return <section className="panel activity-panel">
  <div className="section-title"><div><h2>Learning activity</h2><p>{a.verifiedLast365} verified {a.verifiedLast365===1?'task':'tasks'} in the last 365 days</p></div><span className="activity-timezone">UTC</span></div>
  <div className="activity-stats"><div><strong>{a.currentStreak} <small>days</small></strong><span>Current streak</span></div><div><strong>{a.longestStreak} <small>days</small></strong><span>Longest streak</span></div><div><strong>{a.activeDaysLast365}</strong><span>Active days</span></div></div>
  <div className="activity-scroll" ref={scroll} tabIndex={0} role="region" aria-label="Activity calendar, scroll to explore dates">
   <div className="activity-calendar" role="img" aria-label={'Verified task activity from '+formatDate(a.startDate)+' to '+formatDate(a.endDate)}>
    <div className="activity-weekdays"><span></span><span>Mon</span><span></span><span>Wed</span><span></span><span>Fri</span><span></span><span></span></div>
    <div className="activity-weeks">{weeks.map((week,i)=><div className="activity-week" key={i}><span className="activity-month">{labels[i]}</span>{week.map((day,j)=>day?<span key={day.date} className={'activity-cell intensity-'+Math.min(4,day.count)} title={formatDate(day.date)+' — '+day.count+' verified '+(day.count===1?'task':'tasks')}/>:<span key={'blank-'+j} className="activity-blank"/>)}</div>)}</div>
   </div>
  </div>
  <div className="activity-legend"><small>{formatDate(a.startDate)} – {formatDate(a.endDate)}</small><span><small>Less</small>{[0,1,2,3,4].map(n=><i className={'activity-cell intensity-'+n} key={n}/>)}<small>More</small></span></div>
  {!a.verifiedLast365?<p className="small">Verify a task to start your activity history.</p>:<details className="activity-details"><summary>View active dates</summary><ul>{a.days.filter(d=>d.count>0).slice().reverse().map(d=><li key={d.date}>{formatDate(d.date)} — {d.count} verified {d.count===1?'task':'tasks'}</li>)}</ul></details>}
 </section>
}

export function AchievementGrid({progress:p}:{progress:Progress}){
 return <section className="panel"><div className="section-title"><div><h2>Achievements</h2><p>{p.achievements.filter(a=>a.unlocked).length} of {p.achievements.length} unlocked</p></div></div><div className="achievement-grid">{p.achievements.map(a=><article className={'achievement-card'+(a.unlocked?' unlocked':'')} key={a.id}><span className="achievement-icon" aria-hidden="true">{icon[a.icon]??'★'}</span><div><strong>{a.title}</strong><p>{a.description}</p><progress max={a.target} value={a.progress} aria-label={a.title+' progress'}/><small>{a.unlocked?'Unlocked ✓':a.progress+' / '+a.target}</small></div></article>)}</div></section>
}

export function ProjectBadges({progress:p}:{progress:Progress}){
 return <section className="panel"><div className="section-title"><div><h2>Project badges</h2><p>{p.completedProjects} completed {p.completedProjects===1?'project':'projects'}</p></div></div>{p.projectBadges.length?<div className="badge-grid">{p.projectBadges.map(b=><article className="project-badge" key={b.id}><div className="badge-emblem" aria-hidden="true">✓</div><div><strong>{b.title}</strong><p>Curriculum {b.version} · Completed</p><small>{formatDate(b.earnedAt)}</small></div></article>)}</div>:<div className="empty-badges"><span aria-hidden="true">☆</span><p>Complete all verified tasks in a project to earn its badge.</p><a href="#projects" className="text-link">Explore projects →</a></div>}</section>
}

export function ProjectProgressList({progress:p}:{progress:Progress}){
 if(!p.projects.length)return null;
 return <section className="panel"><h2>Project progress</h2><div className="project-progress-list">{p.projects.map(project=><div className="project-progress-row" key={project.enrollmentId}><div><strong>{project.title}</strong><p className="small">{project.verifiedTasks} / {project.totalTasks} tasks verified {project.completed?' · Completed':''}</p><progress max={Math.max(1,project.totalTasks)} value={project.verifiedTasks} aria-label={project.title+' verified tasks'}/></div><a className="text-link" href={'#learning/'+project.enrollmentId}>{project.completed?'Review':'Continue'} →</a></div>)}</div></section>
}
