import { useEffect, useState } from 'react';
import { bName, iName, BUILDINGS, ITEMS, TECHS } from '../../engine/constants';
import type { DecisionRecord, Inventory, ItemId, TimelineEntry } from '../../engine/types';
import type { Detail } from '../../engine/protocol';
import { game, useGame } from '../game';
import { ago, Bar, Btn, cap, Face, Icon, Mind, when, Who } from './bits';

const NEED: Record<string, string> = { food: 'Food', water: 'Water', rest: 'Rest', warmth: 'Warmth', safety: 'Safety', shelter: 'Shelter', social: 'Company', status: 'Standing', purpose: 'Purpose', belonging: 'Belonging' };
export const Things = ({ inv, none = 'Nothing' }: { inv: Inventory; none?: string }) => { const e = Object.entries(inv).filter(([, n]) => (n ?? 0) >= 0.5); return e.length ? <ul className="things">{e.sort((a, b) => b[1]! - a[1]!).map(([k, n]) => <li key={k}><b>{Math.round(n!)}</b> {iName(k as ItemId, game.soc?.age)}</li>)}</ul> : <p className="quiet">{none}</p>; };
const TABS = [['now', 'Now'], ['mind', 'Mind'], ['people', 'Ties'], ['memory', 'Memory'], ['life', 'Life']] as const;

export function Inspect() {
  const g = useGame(), s = g.select; if (!s) return <div className="empty"><Icon n="eye" s={34} /><h3>No one is being watched</h3><p>Click a person or a building on the map, or pick someone from the People tab.</p></div>;
  if (s.kind === 'building') return <BuildingPanel id={s.id} />; if (s.kind !== 'agent') return <GroupPanel kind={s.kind} id={s.id} />; const d = g.detail; if (!d || d.id !== s.id) return <div className="empty"><p>Finding {g.name(s.id)}…</p></div>; if (d.dead) return <Dead d={d} />; return <PersonPanel d={d} />;
}
function Dead({ d }: { d: Detail }) { const t = d.dead!; return <><header className="head"><div><h2>{t.name}</h2><p>Died at {Math.floor(t.age)}. The cause was {t.cause.replace(/\.$/, '')}.</p></div></header><Life items={t.timeline} /></>; }

function PersonPanel({ d }: { d: Detail }) {
  const g = useGame(), p = g.people.get(d.id), me = g.me, [sure, setSure] = useState(false); useEffect(() => setSure(false), [d.id]); const [tab, setTab] = useState<(typeof TABS)[number][0]>('now'); const following = g.follow?.kind === 'agent' && g.follow.id === d.id; if (!p) return <div className="empty"><p>{d.name} is no longer here.</p></div>; const role = [p.id === g.soc?.leader ? 'leader' : '', p.job && p.job !== 'idle' && p.job !== 'leader' ? p.job : ''].filter(Boolean).join(' and ') || 'no fixed work';
  return <>
    <header className="head"><Face id={d.id} s={62} /><div><h2>{d.name}</h2><p>{Math.floor(d.age)} years old, {role}. {cap(d.temperament)}.</p><p className="doing">{cap(d.pondering ? 'thinking about what to do' : d.doing)}</p></div></header>
    <div className="row"><Btn icon="target" label={following ? 'Stop following' : `Follow ${d.name}`} on={following} text={following ? 'Following' : 'Follow'} onClick={() => g.set({ follow: following ? null : { kind: 'agent', id: d.id }, director: false })} /><Btn label={`Leave water beside ${d.name}`} text="Give water" onClick={() => g.send({ op: 'influence', i: { kind: 'water', agent: d.id } })} /><Btn label={`Heal ${d.name}'s wounds and sickness`} text="Heal" onClick={() => g.send({ op: 'influence', i: { kind: 'heal', agent: d.id } })} />{p.household != null && <Btn label="Follow the whole household" text="Household" on={g.follow?.kind === 'household'} onClick={() => g.set({ follow: { kind: 'household', id: p.household! }, director: false })} />}{p.clan != null && <Btn label="Follow the clan" text="Clan" on={g.follow?.kind === 'clan'} onClick={() => g.set({ follow: { kind: 'clan', id: p.clan! }, director: false })} />}</div>
    <div className="row">{me?.id === d.id ? <Btn label="Open your own panel" text="This is you" className="main" onClick={() => g.openYou()} /> : <>{p.age >= 14 && <Btn icon="you" label={`Live as ${d.name}`} text={`Play as ${d.name}`} className={me ? '' : 'main'} onClick={() => { g.play({ do: 'take', id: d.id }); g.openYou(); }} />}{me && !me.auto && <Btn label={`Talk to ${d.name}, or do something about them`} text="Go to them" className="main" onClick={() => g.openYou(d.id)} />}</>}{p.age >= 18 && !sure && <Btn label={`End ${d.name}'s life`} text="Kill" onClick={() => setSure(true)} />}</div>
    {sure && <div className="sure"><p>End {d.name}’s life? This cannot be undone. Those who care about {d.name} will grieve.</p><div className="row"><Btn label={`Yes, end ${d.name}'s life`} text={`Kill ${d.name}`} className="main" onClick={() => { g.send({ op: 'influence', i: { kind: 'kill', agent: d.id } }); setSure(false); }} /><Btn label="Keep them alive" text="Keep them alive" onClick={() => setSure(false)} /></div></div>}
    <div className="last-mind">Last decision by {d.mind ? <Mind s={d.mind.source} model={d.mind.model} /> : <span className="quiet">no mind yet</span>}{d.brain && Math.max(g.minds?.local.minds.length ?? 0, g.minds?.claude.minds.length ?? 0) > 1 && <p>Usual model for {d.name}: <b>{d.brain}</b></p>}</div>
    <nav className="tabs" role="tablist">{TABS.map(([k, n]) => <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{n}</button>)}</nav>
    {tab === 'now' && <Now d={d} />}{tab === 'mind' && <MindTab d={d} />}{tab === 'people' && <Ties d={d} />}{tab === 'memory' && <Memory d={d} />}{tab === 'life' && <><p className="lede">{d.name} {d.backstory}.</p><Life items={d.timeline} /></>}
  </>;
}
function Now({ d }: { d: Detail }) {
  const home = game.people.get(d.id)?.home, b = game.building(home); const goals = d.goals.filter(x => x.status === 'active').sort((a, b) => b.priority - a.priority);
  return <>
    <section><h3>Plan</h3>{d.plan.length ? <ol className="steps">{d.plan.slice(0, 5).map((s, i) => <li key={i}>{cap(s)}</li>)}</ol> : <p className="quiet">Nothing decided yet.</p>}{d.planned.length > 0 && <><h4>Meaning to do later</h4><ul className="plain">{d.planned.map((x, i) => <li key={i}>{cap(x.text)}{x.why && <small>{x.why}</small>}</li>)}</ul></>}</section>
    <section><h3>Goals</h3>{goals.length ? <ul className="plain">{goals.map(x => <li key={x.id}>To {x.text}</li>)}</ul> : <p className="quiet">No particular goal.</p>}</section>
    <section><h3>Needs</h3><Bar label="Health" v={d.health} />{Object.entries(d.needs).map(([k, v]) => <Bar key={k} label={NEED[k]} v={v} />)}</section>
    <section><h3>Carrying</h3><Things inv={d.inv} /><p>{b ? <>Lives in <button type="button" className="who" onClick={() => game.open({ kind: 'building', id: b.id })}>a {bName(b.kind, game.soc?.age)}</button>.</> : 'Sleeps in the cave.'} {d.contract && cap(d.contract) + '.'}</p></section>
    <section><h3>Skills</h3>{Object.entries(d.skills).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, v]) => <Bar key={k} label={cap(k)} v={v} tone="var(--slate)" />)}<h4>Crafts known</h4><p>{d.knows.length ? d.knows.map(t => TECHS[t].name).join(', ') : 'None yet, only hands and teeth'}</p></section>
    <Recent d={d} />
  </>;
}
const Recent = ({ d }: { d: Detail }) => <section><h3>Recent decisions</h3>{d.recent.length ? <ul className="decisions">{d.recent.slice(0, 8).map((r, i) => <li key={`${r.t}${i}`}><div><b>{cap(r.intention)}</b><Mind s={r.source} model={r.model} /></div><small>{ago(r.t)}{r.outcome ? `. ${r.outcome}` : ''}</small></li>)}</ul> : <p className="quiet">None yet.</p>}</section>;

function MindTab({ d }: { d: Detail }) {
  const g = useGame();
  if (!g.reveal) return <div className="sealed"><Icon n="lock" s={30} /><h3>{d.name}’s thoughts are private</h3><p>No one in the valley can hear them, and this page has not been sent them. You can listen in. The people will never know.</p><Btn icon="eye" label="Reveal private thoughts" text="Listen in" className="main" onClick={() => g.set({ reveal: true })} /></div>;
  return <>
    <div className="row"><Btn icon="lock" label="Hide private thoughts" text="Stop listening" onClick={() => g.set({ reveal: false })} /></div>
    <section className="inner"><h3>Private thought</h3><p>{d.revealed && d.thought ? d.thought : 'Nothing in words.'}</p></section>
    <section><h3>How they decided</h3><ul className="reasons">{d.recent.slice(0, 9).map((r, i) => <Reason key={`${r.t}${i}`} r={r} />)}</ul></section>
    <section><h3>Beliefs</h3>{d.beliefs?.length ? <ul className="plain">{[...d.beliefs].sort((a, b) => b.confidence - a.confidence).slice(0, 10).map((b, i) => <li key={i}>{b.text}<small>{b.confidence > 0.7 ? 'certain' : b.confidence > 0.4 ? 'fairly sure' : 'unsure'}{b.who ? `, about ${b.who}` : ''}</small></li>)}</ul> : <p className="quiet">None strongly held.</p>}</section>
  </>;
}
function Reason({ r }: { r: DecisionRecord }) {
  return <li><div className="who-thought"><Mind s={r.source} model={r.model} /><small>{ago(r.t)}{r.ms ? `, took ${(r.ms / 1000).toFixed(1)} s` : ''}{r.retried ? ', asked twice' : ''}</small></div>
    {r.thought && <p className="thought"><span>Thought</span>{r.thought}</p>}{r.said && <p className="said"><span>Said aloud{r.sincere === false ? ', not sincerely' : ''}</span>“{r.said}”</p>}<p className="did"><span>Did</span>{cap(r.intention)}{r.outcome ? `. ${r.outcome}` : ''}</p>
    {r.options.length > 0 && <details><summary>What they weighed</summary><ul>{r.options.map((o, i) => <li key={i} className={o.chosen ? 'chosen' : ''}>{o.label}{o.why && <small>{o.why}</small>}</li>)}</ul></details>}{r.changes.length > 0 && <p className="changes">{r.changes.join('. ')}</p>}{r.note && <p className="note">{cap(r.note)}</p>}</li>;
}
function Ties({ d }: { d: Detail }) {
  return <>
    <section><h3>Family</h3><p>{[d.partner && `Partner of ${d.partner}`, d.parents.length && `Child of ${d.parents.join(' and ')}`, d.children.length && `Parent of ${d.children.join(', ')}`].filter(Boolean).join('. ') || 'No family here'}.</p></section>
    {d.promises.length > 0 && <section><h3>Promises</h3><ul className="plain">{d.promises.map(p => <li key={p.id}>To {p.who}: {p.text}<small>{{ open: 'still to keep', kept: 'kept', broken: 'broken', released: 'finished without them' }[p.status]}</small></li>)}</ul></section>}
    <section><h3>What {d.name} feels about others</h3>{d.relations.length ? <ul className="ties">{d.relations.map(r => <li key={r.id}>{r.alive ? <Face id={r.id} s={34} /> : <span className="face" />}<div>{r.alive ? <Who id={r.id} /> : <span className="gone">{r.name}, gone</span>}<small>{cap(r.feel)}</small><div className="feel"><Feel n="affection" v={r.affection} /><Feel n="trust" v={r.trust} /><Feel n="respect" v={r.respect} />{r.resentment > 5 && <Feel n="grudge" v={-r.resentment} />}</div></div></li>)}</ul> : <p className="quiet">They hardly know anyone yet.</p>}</section>
  </>;
}
const Feel = ({ n, v }: { n: string; v: number }) => <span className="feel1" title={`${n}: ${Math.round(v)} of 100`}><b><i style={v >= 0 ? { left: '50%', width: `${v / 2}%`, background: 'var(--jade)' } : { right: '50%', width: `${-v / 2}%`, background: 'var(--ember)' }} /></b>{n}</span>;
function Memory({ d }: { d: Detail }) {
  const [by, setBy] = useState<'t' | 'importance'>('t'); const list = [...d.memories].sort((a, b) => b[by] - a[by]).slice(0, 40);
  return <section><div className="row"><Btn label="Newest first" text="Newest" on={by === 't'} onClick={() => setBy('t')} /><Btn label="Strongest first" text="Most important" on={by === 'importance'} onClick={() => setBy('importance')} /></div>{list.length ? <ul className="memories">{list.map(m => <li key={m.id} style={{ opacity: 0.5 + m.fade * 0.5 }} className={m.emotion > 0.25 ? 'good' : m.emotion < -0.25 ? 'bad' : ''}>{m.text}<small>{ago(m.t)}{m.source === 'heard' ? ', heard from someone' : ''}{m.fade < 0.35 ? ', fading' : ''}</small></li>)}</ul> : <p className="quiet">Nothing worth keeping yet.</p>}{!d.revealed && <p className="quiet">Private reflections are left out until you listen in from the Mind tab.</p>}</section>;
}
const Life = ({ items }: { items: TimelineEntry[] }) => <ol className="life">{[...items].reverse().map((e, i) => <li key={i} className={e.big ? 'big' : ''}><small>{when(e.t)}</small>{e.text}</li>)}</ol>;

function BuildingPanel({ id }: { id: number }) {
  const g = useGame(), b = g.building(id); useEffect(() => { if (!b && g.select?.kind === 'building') g.set({ select: null }); }, [b, g]); if (!b) return null; const def = BUILDINGS[b.kind], own = g.householdName(b.household), c = b.crop; const inst = b.institution != null ? g.soc?.institutions.find(i => i.id === b.institution) : null;
  return <><header className="head"><div><h2>{cap(b.name ?? bName(b.kind, g.soc?.age))}</h2><p>{cap(def.blurb)}. {b.public ? 'It belongs to everyone.' : own ? `It belongs to ${own}.` : b.owner != null ? `It belongs to ${g.name(b.owner)}.` : ''}</p></div></header>
    <div className="row"><Btn icon="target" label="Keep the camera here" text="Watch this place" on={g.follow?.kind === 'building' && g.follow.id === id} onClick={() => g.set({ follow: { kind: 'building', id }, director: false })} /></div>
    {!b.done && <section><h3>Being built</h3><Bar label="Built" v={b.progress * 100} tone="var(--gold)" />{Object.entries(def.cost).map(([k, n]) => <Bar key={k} label={cap(ITEMS[k as ItemId].name)} v={((b.delivered[k as ItemId] ?? 0) / n!) * 100} tone="var(--slate)" />)}</section>}
    {c && b.done && <section><h3>Crop</h3><p>{{ cleared: 'The ground is cleared and waiting for seed.', growing: 'Green shoots are coming up.', ripe: 'The grain is ripe and ready to cut.', failed: 'The crop has failed.' }[c.stage]}</p>{c.stage === 'growing' && <Bar label="Grown" v={c.growth * 100} />}{c.stage !== 'cleared' && <Bar label="Health" v={c.health} />}</section>}
    {b.done && !['field', 'campfire', 'well', 'shrine', 'pen'].includes(b.kind) && <section><h3>Stored here</h3><Things inv={b.stock} none="The store is empty." /></section>}{b.kind === 'campfire' && b.done && <section><p>{b.fuel > 0 ? 'The fire is burning.' : 'The fire has gone out.'}</p></section>}
    {inst && <section><h3>{inst.name}</h3><p>{inst.charter}</p></section>}<section><h3>Builders</h3>{Object.keys(b.builders).length ? <ul className="plain">{Object.entries(b.builders).sort((x, y) => y[1] - x[1]).map(([i]) => <li key={i}><Who id={+i} /></li>)}</ul> : <p className="quiet">No one has worked on it yet.</p>}</section></>;
}
function GroupPanel({ kind, id }: { kind: 'household' | 'clan'; id: number }) {
  const g = useGame(), x = kind === 'clan' ? g.soc?.clans.find(c => c.id === id) : g.soc?.households.find(c => c.id === id); if (!x) return <div className="empty"><p>This {kind} is gone.</p></div>;
  return <><header className="head"><div><h2>{cap(x.name)}</h2><p>{'creed' in x ? `“${x.creed}” Founded by ${g.name(x.founder)}.` : `A household of ${x.members.length}.`}</p></div></header><div className="row"><Btn icon="target" label={`Follow this ${kind}`} text="Follow" on={g.follow?.kind === kind && g.follow.id === id} onClick={() => g.set({ follow: { kind, id }, director: false })} /></div>{x.agenda.focus !== 'none' && <section><h3>What they talk about</h3><p>{x.agenda.text}</p></section>}<section><h3>Members</h3><ul className="roll">{x.members.map(i => g.people.get(i) && <li key={i}><Face id={i} /><div><Who id={i} /><small>{cap(g.people.get(i)!.doing)}</small></div></li>)}</ul></section></>;
}
