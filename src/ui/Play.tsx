import { useEffect, useState } from 'react';
import type { PlayChoice, PlayMe } from '../../engine/protocol';
import { game, useGame } from '../game';
import { Bar, Btn, cap, Face } from './bits';
import { iName, ITEMS } from '../../engine/constants';
import type { ItemId } from '../../engine/types';

type Pick = (r: number, then: (x: number, y: number) => void, hint: string) => void;
const NEEDS = [['food', 'Food'], ['water', 'Water'], ['rest', 'Rest'], ['warmth', 'Warmth'], ['social', 'Company']] as const;
const GROUPS: [PlayChoice['group'], string][] = [['danger', 'Danger, right now'], ['body', 'Look after yourself'], ['work', 'Gather, hunt and make'], ['build', 'Build'], ['ideas', 'Try something new'], ['lead', 'Lead and change the rules'], ['other', 'Everything else'], ['dark', 'Steal and fight']];
const ANSWER: Record<string, string> = { accept: 'Yes', refuse: 'No', counter: 'Bargain', evade: 'Dodge it', hostile: 'Get angry', accept_answer: 'Leave it there', press: 'Keep talking', part_coldly: 'Walk off cold', yes: 'For it', no: 'Against it', abstain: 'Keep silent' };

export function Play({ pick }: { pick: Pick }) { const g = useGame(); return g.me ? <Seat m={g.me} pick={pick} /> : <Begin />; }

function Begin() {
  const g = useGame(), [name, setName] = useState(''), [sex, setSex] = useState(''), [q, setQ] = useState(''); const list = (g.soc?.people ?? []).filter(p => p.age >= 14 && p.name.toLowerCase().includes(q.toLowerCase())).sort((a, b) => b.influence - a.influence); const join = () => name.trim() && g.play({ do: 'join', name, ...(sex ? { sex: sex as 'f' } : {}) });
  return <>
    <p>Live as one of them. You can do whatever they can: gather, build, talk, fall in love, steal, and lead if enough people choose to follow you. No one will know it is you.</p>
    <section><h3>Arrive as yourself</h3><div className="row"><input id="my-name" value={name} maxLength={16} onChange={e => setName(e.target.value)} onKeyDown={e => e.key === 'Enter' && join()} placeholder="Your name" aria-label="Your name" /><select id="my-body" value={sex} onChange={e => setSex(e.target.value)} aria-label="Woman or man"><option value="">Either</option><option value="f">Woman</option><option value="m">Man</option></select></div><Btn label="Walk in from the east as someone new" text="Walk in from the east" className="main" disabled={!name.trim()} onClick={join} /></section>
    <section><h3>Or become someone here</h3><div className="row"><input id="find-me" value={q} onChange={e => setQ(e.target.value)} placeholder="Find a name" aria-label="Find a person to play" /></div><ul className="roll">{list.map(p => <li key={p.id}><button type="button" onClick={() => g.play({ do: 'take', id: p.id })}><Face id={p.id} /><div><b>{p.name}</b><span>{Math.floor(p.age)}, {p.id === g.soc?.leader ? 'leader' : p.job === 'idle' || !p.job ? 'no trade' : p.job}</span><small>{cap(p.doing)}</small></div></button></li>)}</ul></section>
  </>;
}

function Seat({ m, pick }: { m: PlayMe; pick: Pick }) {
  const g = useGame(), [wish, setWish] = useState(m.wish), [find, setFind] = useState(''); useEffect(() => setWish(m.wish), [m.id, m.wish]);
  const f = find.trim().toLowerCase(), rest = m.choices.filter(c => !c.who || (f && c.group === 'dark')), shown = f ? rest.filter(c => c.label.toLowerCase().includes(f)) : rest; const grown = [...g.people.values()].filter(p => p.age >= 14 && p.id !== m.id).sort((a, b) => a.name.localeCompare(b.name));
  return <>
    <header className="head"><Face id={m.id} s={62} /><div><h2>{m.name}</h2><p>{m.leads ? 'You lead the people.' : `${m.followers.length} of ${m.needed} followers needed to lead.`}</p><p className="doing">{m.idle ? 'Waiting for you' : cap(m.doing)}</p></div></header>
    <div className="row"><Btn label={m.auto ? 'Choose for yourself again' : `Let ${m.name} think for themself`} on={m.auto} text={m.auto ? 'Autopilot is on' : 'Autopilot'} onClick={() => g.play({ do: 'auto', v: !m.auto })} /><Btn icon="target" label="Follow yourself on the map" text="Find me" onClick={() => g.set({ follow: { kind: 'agent', id: m.id }, director: false })} /><Btn label={`Stop playing ${m.name}`} text="Stop playing" onClick={() => g.play({ do: 'stop' })} /></div>
    {!m.auto && <p className="quiet">{matchMedia('(pointer: coarse)').matches ? 'Drag the round pad to walk. Drag the view to look around. Tap a tree, animal or person to use it.' : 'Walk with W A S D, hold Shift to run, drag to look around. E uses what is in front of you, 1 to 9 are the quick buttons, X stops, V changes the view.'}</p>}{g.settings.paused && <p className="warn">The world is paused. Press play to carry on.</p>}{m.alarm.length > 0 && <p className="warn">You are {m.alarm.join(' and ')}.</p>}
    <section><Bar label="Health" v={m.health} />{NEEDS.map(([k, n]) => <Bar key={k} label={n} v={m.needs[k]} />)}</section>
    {m.last && <p className="quiet">Last: {m.last.text}. {m.last.how}</p>}{m.promises.map(p => <p key={p} className="quiet">{p}.</p>)}
    {m.auto ? <p>{m.name} is choosing for themself. Turn autopilot off to choose again.</p> : m.ask ? <p>Someone is waiting for your answer.</p> : m.busy ? <p>You are talking. Wait for their answer.</p> : <>
      <div className="row"><Btn label="Pick a place on the map to walk to" text="Walk somewhere" onClick={() => pick(0.6, (x, y) => game.play({ do: 'walk', x, y }), 'Click where you want to walk')} />{!m.idle && <Btn label="Stop what you are doing" text="Stop and think" onClick={() => g.play({ do: 'halt' })} />}</div>
      <People m={m} />
      <section><h3>Things to do</h3><input id="find-act" value={find} onChange={e => setFind(e.target.value)} placeholder="Search, for example wood or law" aria-label="Search things to do" /></section>
      {GROUPS.map(([k, title]) => { const l = shown.filter(c => c.group === k); return l.length || (k === 'lead' && !f) ? <section key={k}><h3>{title}</h3>{k === 'lead' && m.gather && <p className="quiet">{m.gather}</p>}<ul className="acts">{l.map(c => <Act key={c.id} c={c} />)}</ul></section> : null; })}{f && !shown.length && <p className="quiet">Nothing like that is possible right now. New things open up as you learn crafts and carry materials.</p>}
    </>}
    <section><h3>What autopilot aims for</h3><div className="row"><input id="wish" value={wish} maxLength={200} onChange={e => setWish(e.target.value)} onKeyDown={e => e.key === 'Enter' && g.play({ do: 'wish', text: wish })} placeholder="Become leader and build a village" aria-label="What autopilot aims for" /><Btn label="Save this aim" text="Save" disabled={wish.trim() === m.wish} onClick={() => g.play({ do: 'wish', text: wish })} /></div><p className="quiet">Claude and local models read this when they choose for you. The simple fallback rules cannot.</p></section>
    <section><h3>Whom you follow</h3><select id="follows" value={m.follows ?? ''} onChange={e => g.play({ do: 'follow', id: e.target.value ? +e.target.value : null })} aria-label="Whom you follow as leader"><option value="">No one</option><option value={m.id}>Yourself</option>{grown.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select>{m.followers.length > 0 && <p>Your followers: {m.followers.map(i => g.name(i)).join(', ')}.</p>}</section>
    <section><h3>Carrying</h3><p className="quiet">{m.load > 0.97 ? 'Your hands are full.' : `${Math.round(m.load * 100)}% of what you can carry.`}</p><ul className="acts">{Object.entries(m.inv).filter(([, n]) => (n ?? 0) >= 0.5).sort((a, b) => b[1]! - a[1]!).map(([k, n]) => <li key={k} className="bag"><span><b>{Math.round(n!)}</b> {iName(k as ItemId, game.soc?.age)}</span><Btn label={`Put down the ${iName(k as ItemId, game.soc?.age)}`} text="Put down" onClick={() => g.play({ do: 'drop', item: k })} /></li>)}</ul></section>
  </>;
}
const Act = ({ c }: { c: PlayChoice }) => <li><button type="button" onClick={() => game.play({ do: 'act', id: c.id })}><span>{c.label}</span>{(c.hint || c.risky) && <small>{[c.hint, c.risky ? 'dangerous' : ''].filter(Boolean).join(', ')}</small>}</button></li>;

function People({ m }: { m: PlayMe }) {
  const g = useGame(), [who, setWho] = useState<number | null>(g.youWho), [words, setWords] = useState(''), [lie, setLie] = useState(false); useEffect(() => { if (g.youWho != null) setWho(g.youWho); }, [g.youAt, g.youWho]);
  const mine = g.frame?.agents.find(a => a.i === m.id), far = (id: number) => { const a = g.frame?.agents.find(x => x.i === id); return a && mine ? Math.hypot(a.x - mine.x, a.y - mine.y) : 999; }; const asleep = (id: number) => g.frame?.agents.find(x => x.i === id)?.a === 'sleep'; const ids = [...new Set(m.choices.filter(c => c.who != null).map(c => c.who!))].sort((a, b) => far(a) - far(b)); const here = who != null && ids.includes(who), all = here ? m.choices.filter(c => c.who === who) : [], talk = all.filter(c => c.talk), acts = all.filter(c => !c.talk);
  const say = (id: string) => { game.play({ do: 'act', id, words, sincere: !lie }); setWords(''); setLie(false); };
  return <section className="inner plain-inner"><h3>Talk to someone</h3><select id="talk-to" value={who ?? ''} onChange={e => { setWho(e.target.value ? +e.target.value : null); g.youWho = null; }} aria-label="Who to go to"><option value="">Choose a person</option>{who != null && !here && <option value={who}>{g.name(who)}</option>}{ids.map(i => <option key={i} value={i}>{g.name(i)}{asleep(i) ? ', asleep' : far(i) < 8 ? ', close by' : ''}</option>)}</select>
    {who != null && !here && <p className="quiet">{g.name(who)} is asleep, talking, or too far away right now.</p>}
    {here && <><p className="quiet">{cap(m.ties[who!] ?? 'nearly a stranger')}.</p>{!talk.length && <p className="quiet">{asleep(who!) ? `${g.name(who)} is asleep. Talk to them in the morning.` : `${g.name(who)} is busy talking. Wait a moment.`}</p>}{talk.length > 0 && <><input id="my-words" value={words} maxLength={220} onChange={e => setWords(e.target.value)} onKeyDown={e => { const c = talk.find(x => x.id.startsWith('chat_')); if (e.key === 'Enter' && words.trim() && c) say(c.id); }} placeholder="Say it in your own words (optional)" aria-label="What you say" /><label className="check"><input type="checkbox" id="my-lie" checked={lie} onChange={e => setLie(e.target.checked)} /><b>I don’t mean it</b></label></>}
      <ul className="acts">{talk.map(c => <li key={c.id}><button type="button" onClick={() => say(c.id)}><span>{c.label}</span>{c.hint && <small>{c.hint}</small>}</button></li>)}</ul>{acts.length > 0 && <ul className="acts harm">{acts.map(c => <Act key={c.id} c={c} />)}</ul>}</>}
  </section>;
}

/** Someone is waiting for the player. It sits over the map, so it is seen whichever panel is open. */
export function AskCard() {
  const g = useGame(), q = g.me?.ask, [words, setWords] = useState(''), [lie, setLie] = useState(false); useEffect(() => { setWords(''); setLie(false); }, [q?.key]); if (!q) return null; const send = (id: string) => g.play({ do: 'answer', key: q.key, id, words, sincere: !lie }); const main = q.kind === 'close' ? 'press' : null;
  return <form className="ask" aria-live="polite" onSubmit={e => { e.preventDefault(); if (main && words.trim()) send(main); }}>
    <h3>{q.title}</h3><div className="said">{q.lines.map((l, i) => <p key={i} className={l.mine ? 'mine' : ''}>{l.text}</p>)}</div>
    <input id="answer-words" value={words} maxLength={220} onChange={e => setWords(e.target.value)} placeholder={q.kind === 'close' ? 'Say more, then press Keep talking' : 'Answer in your own words (optional)'} aria-label="Your words" />
    <div className="row">{q.options.map(o => <Btn key={o.id} label={o.label} text={ANSWER[o.id] ?? o.label} onClick={() => send(o.id)} />)}</div>
    <div className="row foot"><label className="check"><input type="checkbox" id="answer-lie" checked={lie} onChange={e => setLie(e.target.checked)} /><b>I don’t mean it</b></label><i className="left-bar" aria-hidden="true"><b style={{ width: `${q.left * 100}%` }} /></i></div>
  </form>;
}
