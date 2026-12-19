import { useState } from 'react';
import { ArrowRight, ArrowUpRight, Minus, Plus, Atom, Layers, MessagesSquare, RotateCcw } from 'lucide-react';

export function HomeIntro({ browse, preview }: { browse: (term: string) => void; preview: () => void }) {
  const [count, setCount] = useState(0);
  return (
    <>
      <section className="intro">
        <div>
          <h1>Learn to code by building projects.</h1>
          <p>Start with a guided task, submit your code on GitHub and earn XP as you go.</p>
          <div className="hero-actions">
            <button className="primary" onClick={() => browse('')}>
              Explore projects <ArrowRight size={17} />
            </button>
            <button className="plain" onClick={preview}>
              Try a demo
            </button>
          </div>
        </div>
        <div className="lab">
          <div className="editor" aria-hidden="true">
            <div>
              <Atom size={16} /> Counter.jsx
            </div>
            <pre>
              <b>const</b> [count, setCount] = <i>useState</i>(0);{'\n\n'}
              <b>function</b> <i>increment</i>() {'{'}
              {'\n'} setCount(count + <em>1</em>);{'\n'}
              {'}'}
            </pre>
          </div>
          <div className="counter">
            <button aria-label="Decrease count" onClick={() => setCount((n) => n - 1)}>
              <Minus size={17} />
            </button>
            <output aria-label="Counter value">{count}</output>
            <button className="primary" aria-label="Increase count" onClick={() => setCount((n) => n + 1)}>
              <Plus size={17} />
            </button>
            <button aria-label="Reset counter" onClick={() => setCount(0)}>
              <RotateCcw size={15} />
            </button>
          </div>
        </div>
      </section>
      <section className="paths">
        <h2>Choose a starting point</h2>
        <div>
          {(
            [
              [Atom, 'React basics', 'React Starter Workshop', 'React Starter'],
              [Layers, 'HTML & CSS', 'Portfolio · 5 tasks', 'Portfolio'],
              [MessagesSquare, 'State & events', 'Todo App', 'Todo'],
            ] as const
          ).map(([Icon, title, project, term]) => (
            <button key={term} onClick={() => browse(term)}>
              <Icon size={28} />
              <span>
                {title}
                <small>{project}</small>
              </span>
              <ArrowUpRight size={17} />
            </button>
          ))}
        </div>
      </section>
    </>
  );
}
