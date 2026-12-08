import React, { useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { AdminApp } from '../web-admin/src/main.jsx';
import { MobileApp } from '../mobile/src/app.jsx';
import { useData, useStore, signIn, resetDemo, advanceClock } from '../web-admin/src/store.js';
import { go } from '../web-admin/src/router.js';
import { demoFixtures, screens, sections } from './screens.js';
import adminCss from '../web-admin/src/styles.css';
import mobileCss from '../mobile/src/mobile.css';
import hubCss from './hub.css';
import trace from '../TRACEABILITY_MATRIX.md';

const workflows = [
  ['Register and verify a customer', ['B-08', 'A-13', 'C-39']],
  ['Create a booking and reserve a vehicle', ['C-18', 'C-19', 'C-20', 'C-21', 'C-22', 'A-05']],
  ['Request quotation and view Purchase Order', ['C-22', 'A-21', 'C-28', 'A-26', 'C-49', 'C-50']],
  ['Verify booking and assign Driver', ['A-07', 'A-08', 'D-07']],
  ['Edit or cancel booking', ['C-25', 'C-26', 'C-55', 'C-16']],
  ['Reassign a trip', ['A-06', 'A-09', 'D-07']],
  ['Record trip milestones and proof', ['D-07', 'D-09', 'D-12', 'D-13', 'A-11']],
  ['Issue and view business documents', ['A-24', 'A-25', 'C-33', 'C-34', 'C-35', 'C-49']],
  ['Open notifications', ['A-29', 'C-37', 'D-18']],
];

function Surface({ mobile, children }) {
  const host = useRef(null);
  const [target, setTarget] = useState(null);
  useLayoutEffect(() => {
    const shadow = host.current.shadowRoot || host.current.attachShadow({ mode: 'open' });
    const style = document.createElement('style');
    style.textContent = (mobile ? mobileCss : adminCss).replace(/:root/g, ':host').replace(/\bbody\b(?=\s*[{,])/g, ':host') + '\n:host{display:block;position:relative;isolation:isolate}.overlay{position:absolute}';
    const container = document.createElement('div');
    container.style.height = '100%';
    shadow.replaceChildren(style, container);
    setTarget(container);
  }, [mobile]);
  return <div ref={host} className={'preview-host' + (mobile ? ' preview-phone' : '')}>{target && createPortal(children, target)}</div>;
}

function Hub() {
  const data = useData(), state = useStore();
  const [tab, setTab] = useState('guide'), [section, setSection] = useState('A'), [query, setQuery] = useState('');
  const [selected, setSelected] = useState('A-02'), [sessionId, setSessionId] = useState(null);
  const [revision, setRevision] = useState(0), [workflow, setWorkflow] = useState(0);
  const [launch, setLaunch] = useState(null);
  const fixtures = demoFixtures(data);
  const filtered = screens.filter((s) => s.sec === section && (s.id + ' ' + s.name + ' ' + s.actor + ' ' + s.uc.join(' ')).toLowerCase().includes(query.toLowerCase()));
  const screen = filtered.find((s) => s.id === selected) || filtered[0];
  function open(s, nextTab = 'board') {
    const target = s.mk(fixtures);
    if (s.kind === 'admin') {
      if (s.actor === 'Super Admin' && state.adminId !== 'a1') signIn('a1');
      else if (!state.adminId) signIn('a2');
      go(target.route);
    }
    setQuery('');
    setSection(s.sec);
    setSelected(s.id);
    setLaunch({ target, id: s.id });
    setRevision((r) => r + 1);
    setTab(nextTab);
  }
  const backTo = (target) => {
    const name = target.start?.name;
    if (['account', 'documents', 'document', 'quotations', 'quotation'].includes(name)) return 'profile';
    if (['bookingDetail', 'edit'].includes(name)) return 'bookings';
    if (['dtrip', 'proof', 'dcomplete'].includes(name)) return 'dtrips';
    if (['daccount', 'dlicence', 'dvehicle'].includes(name)) return 'dprofile';
    if (name === 'register') return 'login';
  };
  const preview = (target, mobile, key) => <Surface mobile={mobile} key={key}>{mobile ? <MobileApp session={target.session} start={target.start} screenState={target.state} backTo={backTo(target)} /> : <AdminApp forceLogin={target.login} state={target.state} />}</Surface>;
  const chooseTab = (next) => { setTab(next); setLaunch(null); setSessionId(null); };
  const nav = [['guide','Guide'],['admin','Admin'],['customer','Customer'],['driver','Driver'],['board','Design Board'],['flows','Workflows'],['trace','Traceability'],['handoff','Handoff']];
  const traceRows = trace.split('\n').filter((line) => /^\| UC\d{3} /.test(line)).map((line) => line.split('|').slice(1,-1).map((item) => item.trim()));
  const people = tab === 'driver' ? data.drivers : data.customers;
  const selectedSession = { role: tab === 'driver' ? 'DRIVER' : 'CUSTOMER', id: sessionId || (tab === 'driver' ? 'd3' : fixtures.c.aisyah) };
  return <div className="hub">
    <header className="hubbar"><b>DilaDrive V2</b><span className="muted">Design prototype</span><nav aria-label="Sections">{nav.map(([id,label]) => <button className={tab===id?'on':''} onClick={() => chooseTab(id)} key={id}>{label}</button>)}</nav></header>
    <main className="tabpane">
      <div className="demobar"><span className="tag">Mock data · simulated behavior</span>
        <button className="hb" onClick={() => advanceClock(60)}>+1 hour</button>
        <button className="hb" onClick={() => advanceClock(1440)}>+1 day</button>
        <button className="hb" onClick={() => { resetDemo(); setRevision((r)=>r+1); }}>Reset data</button>
        {['board','admin'].includes(tab) && <label>Admin preview role <select value={state.adminId === 'a1' ? 'a1' : 'a2'} onChange={(e) => signIn(e.target.value)}><option value="a2">Admin</option><option value="a1">Super Admin</option></select></label>}
      </div>
      {tab === 'guide' && <div className="doc"><h1>DilaDrive V2 Design Hub</h1><p>Review the Admin, Customer and Driver designs using a shared mock data store.</p><button className="hb primary" onClick={() => open(screens.find((s) => s.id === 'A-16'))}>Open the Design Board</button></div>}
      {tab === 'board' && <>
        <div className="board-head"><div role="tablist" aria-label="Screen groups">{sections.slice(0,5).map(([id,label]) => <button key={id} role="tab" aria-selected={section===id} className={section===id?'on':''} onClick={() => { setSection(id); setQuery(''); setLaunch(null); }}>{label}</button>)}</div>
          <input type="search" placeholder="Search by screen, actor or use case" aria-label="Search screens" value={query} onChange={(e)=>setQuery(e.target.value)} />
        </div>
        <div className="preview-layout"><div className="screen-picker">{filtered.map((s) => <button key={s.id} className="hb" aria-current={s.id===screen?.id} onClick={() => open(s)}>{s.id} · {s.name}</button>)}</div>
          {screen && <section className="preview-screen"><h2>{screen.id} · {screen.name}</h2><p>{screen.actor} · {screen.rules}</p>
            {launch?.id === screen.id ? preview(launch.target, screen.kind === 'mobile', revision) : <button className="hb primary" onClick={() => open(screen)}>Open interactive preview</button>}
          </section>}
        </div>
      </>}
      {tab === 'admin' && preview({}, false, 'admin'+revision)}
      {['customer','driver'].includes(tab) && <><label>Demo account <select value={selectedSession.id} onChange={(e)=>setSessionId(e.target.value)}>{people.map((p)=><option value={p.id} key={p.id}>{p.company?.name || p.name}</option>)}</select></label>{preview({ session: selectedSession }, true, tab+selectedSession.id+revision)}</>}
      {tab === 'flows' && <><label>Workflow <select value={workflow} onChange={(e)=>{ setWorkflow(Number(e.target.value)); setLaunch(null); }}>{workflows.map(([name],i)=><option value={i} key={name}>{name}</option>)}</select></label><div className="preview-layout"><ol className="screen-picker">{workflows[workflow][1].map((id)=>{ const s=screens.find((item)=>item.id===id); return s && <li key={id}><button className="hb" onClick={()=>open(s,'flows')}>{s.name}</button></li>; })}</ol>{launch && preview(launch.target, !!launch.target.start, revision)}</div></>}
      {tab === 'trace' && <div className="doc tablewrap"><h2>Traceability matrix</h2><table><thead><tr>{['Use case','Name','Actor','Screens','Main flow','Alternative','Exception','Backend contract','Design'].map((h)=><th key={h}>{h}</th>)}</tr></thead><tbody>{traceRows.map((row)=><tr key={row[0]}>{row.map((cell,i)=><td key={i}>{cell}</td>)}</tr>)}</tbody></table></div>}
      {tab === 'handoff' && <div className="doc"><h2>Design handoff</h2><p>See the screen inventory, traceability matrix, implementation guide and design corrections report in the handoff package. Production implementation awaits approval.</p></div>}
    </main>
  </div>;
}

createRoot(document.getElementById('hub')).render(<><style>{hubCss}</style><Hub /></>);
