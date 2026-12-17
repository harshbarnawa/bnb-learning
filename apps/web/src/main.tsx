import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '@bnb/ui/tokens.css';
import './style.css';

const projects = [
  { name: 'Todo Application', level: 'Basic', access: 'Free', description: 'Build a practical React task manager.', symbol: '01' },
  { name: 'E-commerce Platform', level: 'Advanced', access: 'Premium', description: 'Build a production-style online store.', symbol: '02' },
  { name: 'Streaming Platform', level: 'Advanced', access: 'Premium', description: 'Build an OTT-inspired learning project.', symbol: '03' },
  { name: 'Real-time Chat', level: 'Advanced', access: 'Premium', description: 'Build a real-time messaging application.', symbol: '04' },
] as const;

function initialTheme(): boolean {
  try {
    const saved = localStorage.getItem('bnb-theme');
    if (saved === 'dark' || saved === 'light') return saved === 'dark';
  } catch { /* storage may be unavailable */ }
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

function App() {
  const [dark, setDark] = useState(initialTheme);
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    try { localStorage.setItem('bnb-theme', dark ? 'dark' : 'light'); } catch { /* optional preference */ }
  }, [dark]);
  return <div className="app">
    <header className="header">
      <a className="brand" href="#home" aria-label="BNB Learning home">BNB <span>Learning.</span></a>
      <nav aria-label="Main navigation"><a href="#projects">Projects</a><a href="#method">How it works</a></nav>
      <button type="button" onClick={() => setDark(!dark)} aria-label="Toggle dark mode" aria-pressed={dark}>{dark ? 'Light mode' : 'Dark mode'}</button>
    </header>
    <main id="home">
      <section className="hero" aria-labelledby="hero-title">
        <div className="eyebrow">BUILD YOUR SKILLS · ONE PROJECT AT A TIME</div>
        <h1 id="hero-title">Don't just learn.<br/><span>Build something.</span></h1>
        <p>Learn programming through real projects, guided tasks, verified progress and meaningful rewards.</p>
        <a className="primary" href="#projects">Explore project previews <span aria-hidden="true">↗</span></a>
        <div className="notice" role="note">Development preview — live accounts, catalog, subscriptions and verification are not connected yet.</div>
      </section>
      <section id="projects" aria-labelledby="projects-title">
        <div className="section-heading"><div><div className="eyebrow">LEARNING BY DOING</div><h2 id="projects-title">Build your next project.</h2></div><p>Illustrative MERN learning catalog</p></div>
        <div className="grid">{projects.map(p => <article key={p.name}>
          <div className="project-art" aria-hidden="true"><span>{p.symbol}</span><div>{'{ }'}</div></div>
          <div className="tags"><span>{p.level}</span><span>{p.access === 'Premium' ? '🔒 Premium' : 'Free'}</span></div>
          <h3>{p.name}</h3><p>{p.description}</p>
          <div className="preview-label">{p.access === 'Premium' ? 'Subscribe to unlock' : 'Start project'} <small>· preview</small></div>
        </article>)}</div>
      </section>
      <section id="method" className="method" aria-labelledby="method-title">
        <h2 id="method-title">Learn. Build. Level Up.</h2>
        <div className="steps">{['Choose a project', 'Build guided tasks', 'Verify and earn'].map((step, i) => <div key={step}><span>0{i + 1}</span><strong>{step}</strong></div>)}</div>
      </section>
    </main>
    <footer>Board N Byte · BNB Learning V1 foundation</footer>
  </div>;
}
createRoot(document.getElementById('root')!).render(<App/>);
