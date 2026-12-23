import {useSpace} from './space'
import {createContext, useCallback, useContext, useEffect, useRef, useState} from 'react';
import type {ReactNode} from 'react';
import {Bell, CalendarCheck, CheckCircle2, Coins, X} from 'lucide-react';
import {api} from './api';
import {eventLabel} from './rewards';
import type {CreditEvent} from './rewards';
import './daily.css';

type Wallet = {day:string; balance:number; events:CreditEvent[]; checkedIn:boolean; quizDone:boolean};
type Claim = {passed:boolean; score?:number; awarded:number; feedback?:string[]};
type Quiz = {day:string; questions:{prompt:string; options:string[]}[]};
const WalletContext = createContext<{wallet:Wallet|null; refresh:()=>void; failed:boolean}>({wallet:null,refresh:()=>{},failed:false});
export const useWallet = () => useContext(WalletContext);
const failure = (e:unknown) => e instanceof Error ? e.message : 'Please try again.';

export function WalletProvider({userId, children}:{userId?:string; children:ReactNode}) {
  const [data,setData] = useState<{id:string; wallet:Wallet}|null>(null);
  const [failed,setFailed] = useState(false);
  const request = useRef(0);
  const refresh = useCallback(async () => {
    if (!userId) return;
    const id = ++request.current;
    try {
      const wallet = await api<Wallet>('/credits/wallet');
      if (id === request.current) {setData({id:userId,wallet});setFailed(false)}
    } catch {if (id === request.current) setFailed(true)}
  }, [userId]);
  useEffect(() => {
    setData(null);setFailed(false);
    if (!userId) return;
    void refresh();
    const visible = () => {if (document.visibilityState === 'visible') void refresh()};
    const timer = setInterval(visible,60000);
    document.addEventListener('visibilitychange',visible);
    window.addEventListener('focus',visible);
    window.addEventListener('bnb-credits',refresh);
    return () => {
      request.current++;
      clearInterval(timer);
      document.removeEventListener('visibilitychange',visible);
      window.removeEventListener('focus',visible);
      window.removeEventListener('bnb-credits',refresh);
    };
  },[refresh,userId]);
  const wallet = data && data.id === userId ? data.wallet : null;
  return <WalletContext.Provider value={{wallet,refresh,failed}}>{children}</WalletContext.Provider>;
}

function Coin() {
  return <span className="bnb-coin" aria-hidden="true"><Coins size={16} strokeWidth={2.3}/></span>;
}
export function WalletNav({userId}:{userId:string}) {
  const {wallet,refresh,failed} = useWallet();
  const [open,setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const key = 'bnb:credits:seen:'+userId;
  const [seen,setSeen] = useState(()=>{try{return localStorage.getItem(key)}catch{return null}});
  const {preferences:p}=useSpace()
  const events=wallet?.events.filter(e=>['CHECK_IN','QUIZ'].includes(e.kind)?p.notifyDaily:['PROJECT','VERIFIED_TASK'].includes(e.kind)?p.notifyProjects:p.notifyCredits)??[]
  const latest=events[0]?.id;
  const unread = !!latest && seen !== latest;
  useEffect(()=>{
    if(!open) return;
    if(latest){
      setSeen(latest);
      try{localStorage.setItem(key,latest)}catch{/* Browser storage disabled. */}
    }
    const outside = (e:PointerEvent) => {if(!root.current?.contains(e.target as Node))setOpen(false)};
    const escape = (e:KeyboardEvent) => {if(e.key==='Escape'){setOpen(false);trigger.current?.focus()}};
    document.addEventListener('pointerdown',outside);
    document.addEventListener('keydown',escape);
    return ()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',escape)};
  },[open,latest,key]);
  return <div className="wallet-nav" ref={root}>
    <a href="#redeem" className="wallet-balance" title="Redeem credits" onClick={()=>setOpen(false)}>
      <Coin/><span aria-live="polite">{wallet?.balance.toLocaleString() ?? '…'}</span><span className="coin-unit">{wallet?.balance===1?'credit':'credits'}</span>
    </a>
    <button ref={trigger} type="button" className="wallet-bell" aria-label={'Credit notifications'+(unread?', unread':'')} aria-expanded={open}
      onClick={()=>{if(!open)refresh();setOpen(!open)}}><Bell size={20}/>{unread&&<i/>}</button>
    {open&&<section className="wallet-pop" aria-label="Credit notifications">
      <div><strong>Credit notifications</strong><button aria-label="Close notifications" onClick={()=>setOpen(false)}><X size={16}/></button></div>
      {failed&&<button onClick={refresh}>Couldn’t sync. Retry</button>}
      {!wallet ? !failed&&<p>Loading…</p> : !events.length ? <p>No credit notifications to show.</p> :
        <ul>{events.map(event=><li key={event.id}><Coin/><div>{eventLabel[event.kind]}<small>{new Date(event.createdAt).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'})}</small></div><b>+{event.delta}</b></li>)}</ul>}
      <a className="text-link" href="#credits" onClick={()=>setOpen(false)}>View credit history →</a>
    </section>}
  </div>;
}

export function DailyActions({onQuiz=false}:{onQuiz?:boolean}) {
  const {wallet,refresh,failed} = useWallet();
  const [busy,setBusy] = useState(false);
  const [message,setMessage] = useState('');
  useEffect(()=>setMessage(''),[wallet?.day]);
  async function checkIn(){
    if(!wallet||busy||wallet.checkedIn) return;
    setBusy(true);
    try {
      const result = await api<Claim>('/daily/checkin','POST',{day:wallet.day});
      setMessage(result.awarded ? '+1 credit added' : 'Already checked in today.');
    } catch(e){setMessage(failure(e))}
    finally {refresh();setBusy(false)}
  }
  if(!wallet) return failed?<button onClick={refresh}>Retry daily activities</button>:<p>Loading daily activities…</p>;
  return <section className="daily-strip">
    <CalendarCheck aria-hidden="true" size={24}/>
    <div><strong>Daily check-in</strong><small role="status">{message || (wallet.checkedIn?'1 credit earned today':'Resets at midnight IST')}</small></div>
    <button disabled={busy||wallet.checkedIn} onClick={checkIn}>{wallet.checkedIn?'✓ Checked in':busy?'Saving…':'Check in · +1'}</button>
    {!onQuiz&&<a className="primary" href="#quiz">{wallet.quizDone?'✓ Quiz complete':'Daily quiz · +5'}</a>}
  </section>;
}

export function DailyQuiz({signedIn,onSignIn}:{signedIn:boolean; onSignIn:()=>void}){
  const {wallet,refresh,failed}=useWallet();
  const [quiz,setQuiz]=useState<Quiz|null>(null);
  const [answers,setAnswers]=useState<number[]>([]);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [result,setResult]=useState<Claim|null>(null);
  const [revision,retry]=useState(0);
  const day=wallet?.day;
  const done=wallet?.quizDone;
  useEffect(()=>{
    setAnswers([]);setQuiz(null);setError('');setResult(null);
  },[day]);
  useEffect(()=>{
    if(!day||done) return;
    let active=true;
    setError('');
    api<Quiz>('/daily/quiz').then(data=>{if(active){if(data.day!==day)refresh();else setQuiz(data)}})
      .catch(e=>{if(active)setError(failure(e))});
    return ()=>{active=false};
  },[day,done,revision,refresh]);
  async function submit(){
    if(!quiz||busy) return;
    setBusy(true);setError('');
    try{
      const next=await api<Claim>('/daily/quiz','POST',{day:quiz.day,answers});
      setResult(next);
      if(next.passed)refresh();
    }catch(e){setError(failure(e));refresh()}
    finally{setBusy(false)}
  }
  return <div className="daily-page">
    <div className="page-heading"><h1>Daily quiz</h1><p>Get all three answers right to earn 5 credits. Retry until midnight IST.</p></div>
    {!signedIn?<button className="primary" onClick={onSignIn}>Sign in to play</button>:<>
      <DailyActions onQuiz/>
      {error&&<p role="alert">{error} <button onClick={()=>retry(n=>n+1)}>Retry</button></p>}
      {done||result?.passed?<section className="panel quiz-win"><CheckCircle2 size={32}/><h2>Daily quiz complete</h2>
        <p>{result?.awarded ? '+5 credits added to your balance.' : 'You’ve earned today’s 5 credits.'} Come back tomorrow for a new quiz.</p>
        {result?.feedback&&<ul>{result.feedback.map(text=><li key={text}>{text}</li>)}</ul>}
        <a href="#redeem" className="text-link">Redeem credits →</a></section>:
        quiz&&quiz.day===day?<form className="panel daily-form" onSubmit={e=>{e.preventDefault();void submit()}}>
          {quiz.questions.map((q,i)=><fieldset key={q.prompt} disabled={busy}>
            <legend>{i+1}. {q.prompt}</legend>
            {q.options.map((choice,j)=><label key={j}><input type="radio" name={'q'+i} required checked={answers[i]===j}
              onChange={()=>{setResult(null);setAnswers(old=>{const a=[...old];a[i]=j;return a})}}/>{choice}</label>)}
          </fieldset>)}
          {result&&!result.passed&&<p role="status">You got {result.score} out of 3. Review your choices and try again.</p>}
          <button className="primary" disabled={busy||!quiz.questions.every((_,i)=>answers[i]!==undefined)}>{busy?'Checking…':'Submit answers'}</button>
        </form>:!error&&!failed&&<p>Loading today’s questions…</p>}
    </>}
  </div>;
}
