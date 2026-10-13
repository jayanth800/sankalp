import React, { useState, useEffect, useRef, useCallback } from 'react';
import { View, Text, TextInput, TouchableOpacity, ScrollView, Animated, PanResponder, Modal, Linking, ActivityIndicator, useColorScheme, SafeAreaView, StatusBar, Alert, KeyboardAvoidingView, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import API from './config';
import { UPSC_SITE, PYQ_LINKS, NCERT_URL, SYLLABUS, MARKS, NCERT_BOOKS, BOOK_URL, CLASS_URL } from './data';

let token = null, chatLog = [], convId = null;
const api = async (path, method = 'GET', body) => {
  let r;
  try {
    r = await fetch(API + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined });
  } catch { throw new Error('No internet connection. Some real-time features require an internet connection.'); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'Request failed');
  return j;
};

const useC = () => { const d = useColorScheme() === 'dark'; return d
  ? { bg: '#1B1714', card: '#262019', text: '#F4ECE3', sub: '#B3A599', pri: '#E58A52', line: '#3A322C', onpri: '#1B1714' }
  : { bg: '#FBF6EE', card: '#FFFFFF', text: '#2B2622', sub: '#7A6F66', pri: '#C4602B', line: '#EFE3D3', onpri: '#FFFFFF' }; };
const SUBJ = { Polity: '#5B7BD5', History: '#B5651D', Geography: '#3E9B6E', Economy: '#D4A017', 'Environment and Ecology': '#2E8B57', 'General Science': '#8E5BD5' };
const ICON = { Home: '🏠', Plan: '📅', Syllabus: '📖', Notes: '📚', Insights: '📊', News: '📰' };
const Btn = ({ t, onPress, kind, small }) => { const c = useC(), ghost = kind === 'ghost'; return <TouchableOpacity activeOpacity={0.8} onPress={onPress} style={{ backgroundColor: ghost ? 'transparent' : c.pri, borderColor: c.pri, borderWidth: 1, borderRadius: small ? 999 : 14, paddingVertical: small ? 7 : 13, paddingHorizontal: small ? 14 : 18, margin: 3, alignItems: 'center' }}><Text style={{ color: ghost ? c.pri : c.onpri, fontWeight: '600', fontSize: small ? 13 : 15 }}>{t}</Text></TouchableOpacity>; };
const Card = ({ children, accent }) => { const c = useC(); return <View style={{ backgroundColor: c.card, borderRadius: 18, padding: 16, marginBottom: 12, borderWidth: 1, borderColor: c.line, ...(accent ? { borderLeftWidth: 5, borderLeftColor: accent } : {}) }}>{children}</View>; };
const H = ({ t }) => { const c = useC(); return <Text style={{ color: c.text, fontSize: 19, fontWeight: '700', marginTop: 4, marginBottom: 8 }}>{t}</Text>; };
const P = ({ t, dim }) => { const c = useC(); return <Text style={{ color: dim ? c.sub : c.text, marginVertical: 2, fontSize: 15, lineHeight: 21 }}>{t}</Text>; };
const In = (p) => { const c = useC(); return <TextInput placeholderTextColor={c.sub} {...p} style={{ color: c.text, backgroundColor: c.card, borderWidth: 1, borderColor: c.line, borderRadius: 12, padding: 12, marginVertical: 5 }} />; };
const Err = ({ e }) => e ? <Text style={{ color: '#C0392B', marginVertical: 4 }}>{e}</Text> : null;
const Bar = ({ pct, color }) => { const c = useC(); return <View style={{ height: 8, borderRadius: 4, backgroundColor: c.line, marginVertical: 5, overflow: 'hidden' }}><View style={{ width: `${Math.max(2, Math.min(100, pct || 0))}%`, height: 8, backgroundColor: color || c.pri, borderRadius: 4 }} /></View>; };
const Title = () => { const c = useC(); return <><Text style={{ fontSize: 36, fontWeight: '800', color: c.pri }}>SANKALP</Text><P dim t="Your daily promise to yourself 🌱" /></>; };

function Auth({ onDone }) {
  const [reg, setReg] = useState(false), [email, setEmail] = useState(''), [pw, setPw] = useState(''), [name, setName] = useState(''), [e, setE] = useState(''), [busy, setBusy] = useState(false);
  const go = async () => { setBusy(true); setE(''); try { const j = await api(reg ? '/auth/register' : '/auth/login', 'POST', { email, password: pw, name }); token = j.token; await AsyncStorage.setItem('tok', token); onDone(); } catch (x) { setE(x.message); } setBusy(false); };
  return <ScrollView contentContainerStyle={{ padding: 24, paddingTop: 80 }}>
    <Title />
    {reg && <In placeholder="Name" value={name} onChangeText={setName} />}
    <In placeholder="Email" autoCapitalize="none" keyboardType="email-address" value={email} onChangeText={setEmail} />
    <In placeholder="Password (8+ characters)" secureTextEntry value={pw} onChangeText={setPw} />
    <Err e={e} />{busy ? <ActivityIndicator /> : <Btn t={reg ? 'Create account' : 'Log in'} onPress={go} />}
    <Btn kind="ghost" t={reg ? 'I already have an account' : 'Create a new account'} onPress={() => setReg(!reg)} /></ScrollView>;
}

function Setup({ topics, existing, onDone }) {
  const [f, setF] = useState({ exam: 'UPSC Civil Services', target_year: '2027', exam_date: '', level: 'Beginner', hours: '3', preferred_time: 'Flexible', subjects: [], weak_topics: [], completed_topics: [], ...(existing || {}) });
  const [e, setE] = useState('');
  const set = (k, v) => setF({ ...f, [k]: v });
  const tog = (k, v) => set(k, f[k].includes(v) ? f[k].filter(x => x !== v) : [...f[k], v]);
  const subs = [...new Set(topics.map(t => t.subject))];
  const Chips = ({ list, sel, onTap }) => <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{list.map(x => <Btn key={x} small kind={sel(x) ? undefined : 'ghost'} t={x} onPress={() => onTap(x)} />)}</View>;
  const save = async () => { try { await api('/profile', 'PUT', { ...f, target_year: +f.target_year, hours: +f.hours }); onDone(); } catch (x) { setE(x.message); } };
  return <ScrollView contentContainerStyle={{ padding: 16, paddingTop: 50 }}>
    <H t="Sankalp setup" />
    <P dim t="Target year" /><In keyboardType="numeric" value={String(f.target_year)} onChangeText={v => set('target_year', v)} />
    <P dim t="Exam date (YYYY-MM-DD, optional)" /><In value={f.exam_date || ''} onChangeText={v => set('exam_date', v)} />
    <P dim t="Level" /><Chips list={['Beginner', 'Intermediate', 'Advanced']} sel={x => f.level === x} onTap={v => set('level', v)} />
    <P dim t="Study hours per day" /><Chips list={['2', '3', '5', '6']} sel={x => String(f.hours) === x} onTap={v => set('hours', v)} />
    <P dim t="Preferred time" /><Chips list={['Morning', 'Afternoon', 'Evening', 'Night', 'Flexible']} sel={x => f.preferred_time === x} onTap={v => set('preferred_time', v)} />
    <P dim t="Preferred subjects" /><Chips list={subs} sel={x => f.subjects.includes(x)} onTap={v => tog('subjects', v)} />
    <P dim t="Topics already completed" /><Chips list={topics.map(t => t.name)} sel={x => f.completed_topics.includes(x)} onTap={v => tog('completed_topics', v)} />
    <P dim t="Topics you find weak" /><Chips list={topics.map(t => t.name)} sel={x => f.weak_topics.includes(x)} onTap={v => tog('weak_topics', v)} />
    <Err e={e} /><Btn t="Save" onPress={save} />
  </ScrollView>;
}

function Home({ go, profile }) {
  const [d, setD] = useState(null), [rec, setRec] = useState([]), [e, setE] = useState('');
  useEffect(() => { api('/summary').then(setD).catch(x => setE(x.message)); api('/recommendations').then(j => setRec(j.items)).catch(() => { }); }, []);
  if (e) return <Err e={e} />; if (!d) return <ActivityIndicator />;
  const hr = new Date().getHours(), greet = hr < 12 ? 'Good morning' : hr < 17 ? 'Good afternoon' : 'Good evening';
  const left = profile && profile.exam_date ? Math.ceil((new Date(profile.exam_date) - Date.now()) / 864e5) : null;
  return <View><H t={`${greet}${d.name ? ', ' + d.name : ''} 👋`} />
    <P dim t={left > 0 ? `${left} days to your exam · one focused day at a time` : 'One focused day at a time'} />
    <View style={{ height: 10 }} />
    <Card><H t="Your preparation" />
      {d.progress.overall === null ? <P dim t="No preparation data yet. Finish your first task and it will show up here 🌱" /> : <><P t={`Overall progress: ${d.progress.overall}%`} /><Bar pct={d.progress.overall} /></>}
      <P t={`Today: ${d.today_done} of ${d.today_tasks} tasks · ${d.today_minutes} min studied`} />{d.today_tasks > 0 && <Bar pct={100 * d.today_done / d.today_tasks} color="#3E9B6E" />}
      <P t={`🔥 Consistency streak: ${d.streak} day(s)`} /></Card>
    <Card><H t="Recommended for you" />{rec.length ? rec.map((r, i) => <P key={i} t={'• ' + r} />) : <P dim t="Suggestions appear as you study." />}</Card>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}><Btn t="Continue Study Plan" onPress={() => go('Plan')} /><Btn t="Syllabus" onPress={() => go('Syllabus')} /><Btn t="Revision" onPress={() => go('Insights')} /><Btn t="Today's Current Affairs" onPress={() => go('News')} /></View></View>;
}

function Editor({ task, topics, onClose, onSave, onDelete }) {
  const c = useC(), subs = [...new Set(topics.map(t => t.subject))], cur = task && topics.find(t => t.id === task.topic_id);
  const [sub, setSub] = useState(cur ? cur.subject : subs[0]), [tid, setTid] = useState(cur ? cur.id : null), [min, setMin] = useState(task ? task.minutes : 30);
  return <Modal transparent animationType="slide" onRequestClose={onClose}>
    <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' }}>
      <ScrollView style={{ maxHeight: '88%', backgroundColor: c.bg, borderTopLeftRadius: 24, borderTopRightRadius: 24 }} contentContainerStyle={{ padding: 18 }}>
        <H t={task ? 'Edit this study slot' : 'Add to today'} />
        <P dim t="Subject" /><Chips list={subs.map(x => [x, x])} sel={k => sub === k} onTap={k => { setSub(k); setTid(null); }} />
        <P dim t="Topic" /><Chips list={topics.filter(t => t.subject === sub).map(t => [String(t.id), t.name])} sel={k => String(tid) === k} onTap={k => setTid(+k)} />
        <P dim t="Time" />
        <View style={{ flexDirection: 'row', alignItems: 'center' }}><Btn small t="-5" onPress={() => setMin(Math.max(5, min - 5))} /><Text style={{ color: c.text, fontSize: 18, fontWeight: '700', marginHorizontal: 12 }}>{min} min</Text><Btn small t="+5" onPress={() => setMin(Math.min(240, min + 5))} /></View>
        <Chips list={[15, 20, 30, 45, 60, 90].map(x => [String(x), x + ' min'])} sel={k => String(min) === k} onTap={k => setMin(+k)} />
        {!tid && <P dim t="Pick a topic to save." />}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 10 }}><Btn t="Save" onPress={() => tid && onSave({ topic_id: tid, minutes: min })} /><Btn kind="ghost" t="Cancel" onPress={onClose} />{task && <Btn kind="ghost" t="Remove" onPress={onDelete} />}</View>
      </ScrollView></View></Modal>;
}

function Plan({ go, topics }) {
  const c = useC(), subjects = [...new Set(topics.map(t => t.subject))];
  const [tasks, setTasks] = useState(null), [e, setE] = useState(''), [pick, setPick] = useState(subjects), [ed, setEd] = useState(null);
  const load = useCallback(() => api('/study-plan').then(j => setTasks(j.tasks)).catch(x => setE(x.message)), []);
  useEffect(() => { load(); }, [load]);
  const gen = async () => { if (!pick.length) { setE('Pick at least one subject for today'); return; } try { setE(''); const j = await api('/study-plan', 'POST', { subjects: pick }); setTasks(j.tasks); } catch (x) { setE(x.message); } };
  const upd = async (id, status) => { try { await api('/study-task/' + id, 'PUT', { status }); load(); } catch (x) { setE(x.message); } };
  const resched = async id => { try { await api(`/task/${id}/reschedule`, 'POST', {}); load(); } catch (x) { setE(x.message); } };
  const saveEd = async p => { try { setE(''); if (ed.task) await api('/task/' + ed.task.id, 'PUT', p); else await api('/task', 'POST', p); setEd(null); load(); } catch (x) { setE(x.message); } };
  const delEd = async () => { try { await api('/task/' + ed.task.id, 'DELETE'); setEd(null); load(); } catch (x) { setE(x.message); } };
  const icon = { completed: '✅', in_progress: '▶️', skipped: '⏭️', not_started: '⚪', missed: '❗' };
  const groups = [['📚 Main subjects', t => t.kind === 'study'], ['🔁 Revision', t => t.kind === 'revision'], ['📰 Current affairs', t => t.kind === 'current_affairs']];
  const done = tasks ? tasks.filter(t => t.status === 'completed').length : 0;
  return <View><H t="Today's Sankalp" />
    {tasks && tasks.length > 0 && <><P dim t={`${done} of ${tasks.length} done · ${tasks.reduce((a, t) => a + t.minutes, 0)} min planned`} /><Bar pct={100 * done / tasks.length} color="#3E9B6E" /></>}
    <P dim t="Subjects for today: tap to choose, then plan" />
    <Chips list={subjects.map(x => [x, x])} sel={k => pick.includes(k)} onTap={k => setPick(pick.includes(k) ? pick.filter(x => x !== k) : [...pick, k])} />
    <Btn t={tasks && tasks.length ? 'Re-plan today (keeps completed and edited slots)' : 'Generate today\'s plan'} onPress={gen} />
    <Btn small kind="ghost" t="+ Add a subject or topic" onPress={() => setEd({ task: null })} /><Err e={e} />
    {!tasks ? <ActivityIndicator /> : tasks.length === 0 ? <P dim t="No plan yet. Tap generate and I will build today's plan around your goals 🌱" /> :
      groups.map(([title, f]) => { const list = tasks.filter(f); return list.length ? <View key={title}><H t={title} />{list.map(t => <Card key={t.id} accent={t.kind === 'current_affairs' ? '#E0A030' : (SUBJ[t.subject] || c.pri)}>
        <P t={`${icon[t.status] || '⚪'} ${t.topic ? `${t.subject} — ${t.topic}` : 'Current Affairs'}`} />
        <P dim t={`${t.minutes} min · ${t.priority} priority · ${t.status.replace('_', ' ')}${t.actual_minutes ? ` · ${t.actual_minutes} min actual` : ''}`} />
        {t.reason ? <P dim t={t.reason} /> : null}
        {t.status !== 'completed' && t.status !== 'skipped' && <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 6 }}>
          {t.kind === 'current_affairs' && <Btn small t="Read now" onPress={() => go('News')} />}
          {t.status === 'not_started' && <Btn small t="Start" onPress={() => upd(t.id, 'in_progress')} />}
          {t.status === 'in_progress' && <Btn small t="Pause" onPress={() => upd(t.id, 'not_started')} />}
          <Btn small t="Complete" onPress={() => upd(t.id, 'completed')} />
          {t.kind !== 'current_affairs' && <Btn small kind="ghost" t="Edit" onPress={() => setEd({ task: t })} />}
          <Btn small kind="ghost" t="Skip" onPress={() => upd(t.id, 'skipped')} /><Btn small kind="ghost" t="Tomorrow" onPress={() => resched(t.id)} /></View>}
      </Card>)}</View> : null; })}
    {ed && <Editor task={ed.task} topics={topics} onClose={() => setEd(null)} onSave={saveEd} onDelete={delEd} />}</View>;
}

function Insights() {
  const [r, setR] = useState([]), [p, setP] = useState(null), [wk, setWk] = useState(null);
  useEffect(() => { api('/revision').then(j => setR(j.items)).catch(() => { }); api('/progress').then(setP).catch(() => { }); api('/week').then(setWk).catch(() => { }); }, []);
  return <View><H t="Progress" />
    <Card>{!p ? <ActivityIndicator /> : p.overall === null ? <P dim t="Not enough data yet. Complete a few tasks and your progress will grow here 🌱" /> : <><P t={`Overall: ${p.overall}%`} /><Bar pct={p.overall} />{p.subjects.map(s => <View key={s.subject} style={{ marginTop: 6 }}><P t={`${s.subject} — ${s.progress}%`} /><Bar pct={s.progress} color={SUBJ[s.subject]} /></View>)}</>}</Card>
    <H t="This week" /><Card>{wk ? <><P t={`Tasks: ${wk.completed || 0}/${wk.planned}`} /><P t={`Hours: ${((wk.actual_min || 0) / 60).toFixed(1)} actual / ${((wk.planned_min || 0) / 60).toFixed(1)} planned`} /><P t={`Revision sessions: ${wk.revisions || 0} · Current-affairs sessions: ${wk.ca || 0}`} /></> : <ActivityIndicator />}</Card>
    <H t="Recommended revision" /><Card>{r.length ? r.map(t => <P key={t.id} t={`🔁 ${t.name} — last studied ${t.days} day(s) ago`} />) : <P dim t="Nothing due for revision. Nice and steady 👌" />}</Card></View>;
}

const Chips = ({ list, sel, onTap }) => <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{list.map(([k, l]) => <Btn key={k} small kind={sel(k) ? undefined : 'ghost'} t={l} onPress={() => onTap(k)} />)}</View>;

function Syllabus() {
  const [sec, setSec] = useState('Prelims'), [q, setQ] = useState('');
  const m = x => x.toLowerCase().includes(q.trim().toLowerCase());
  const papers = (SYLLABUS[sec] || []).map(p => ({ ...p, items: q ? p.items.filter(m) : p.items })).filter(p => !q || p.items.length);
  return <View><H t="UPSC Syllabus" />
    <Chips list={[['Prelims', 'Prelims'], ['Mains', 'Mains'], ['Marks', 'Marks'], ['PYQs', 'PYQs']]} sel={k => sec === k} onTap={k => { setSec(k); setQ(''); }} />
    {(sec === 'Prelims' || sec === 'Mains') && <><In placeholder="Search syllabus topics" value={q} onChangeText={setQ} />
      {papers.length ? papers.map(p => <Card key={p.title}><H t={p.title} /><P dim t={p.meta} />{p.items.map((x, i) => <P key={i} t={'• ' + x} />)}</Card>) : <P dim t="No matching topics" />}
      <Card><P dim t="This is a summary. The exact wording is in the official UPSC notification." /><Btn small kind="ghost" t="Open UPSC website" onPress={() => Linking.openURL(UPSC_SITE)} /></Card></>}
    {sec === 'Marks' && <>
      {['Prelims', 'Mains'].map(k => <Card key={k}><H t={k === 'Prelims' ? 'Preliminary Examination' : 'Main Examination'} />{MARKS[k].map(([n, mk, t]) => <P key={n} t={`${n} — ${mk} marks · ${t}`} />)}</Card>)}
      <Card><H t="Interview and total" />{MARKS.notes.map((n, i) => <P key={i} t={'• ' + n} />)}</Card></>}
    {sec === 'PYQs' && <Card><H t="Previous year question papers" /><P dim t="Official papers from UPSC. Choose the Civil Services (Preliminary or Main) exam and the year." />
      {PYQ_LINKS.map(([n, u]) => <Btn key={u} kind="ghost" t={n} onPress={() => Linking.openURL(u)} />)}</Card>}
  </View>;
}

function Notes() {
  const [cls, setCls] = useState('6');
  const books = NCERT_BOOKS[cls], subjects = [...new Set(books.map(b => b.subject))];
  return <View><H t="NCERT textbooks" />
    <P dim t="Social Science: Classes 6-12 · Mathematics and Science: Classes 8-10" />
    <Chips list={Object.keys(NCERT_BOOKS).map(k => [k, 'Class ' + k])} sel={k => cls === k} onTap={setCls} />
    {subjects.map(sub => <Card key={sub} accent={SUBJ[sub]}><H t={sub} />
      {books.filter(b => b.subject === sub).map(b => <View key={b.code} style={{ marginBottom: 8 }}><P t={b.title} /><P dim t={b.old ? '2015 edition (older books)' : 'Latest edition'} />
        <Btn small t="Open book" onPress={() => Linking.openURL(BOOK_URL(b.code))} /></View>)}</Card>)}
    <Card><P dim t="Books open on Philoid, a third-party reader. It is not the official NCERT website." />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}><Btn small kind="ghost" t={`All Class ${cls} books`} onPress={() => Linking.openURL(CLASS_URL(cls))} /><Btn small kind="ghost" t="Official NCERT site" onPress={() => Linking.openURL(NCERT_URL)} /></View></Card>
  </View>;
}

const CATS = { india: [['all', 'All'], ['polity', 'Polity'], ['economy', 'Economy'], ['science', 'Sci & Tech'], ['environment', 'Environment'], ['defence', 'Defence'], ['schemes', 'Schemes'], ['pib', 'PIB (official)']],
  international: [['all', 'All'], ['economy', 'Economy'], ['environment', 'Environment'], ['science', 'Sci & Tech'], ['conflict', 'Geopolitics']] };
function News() {
  const [scope, setScope] = useState('india'), [cat, setCat] = useState('all'), [win, setWin] = useState('7d'), [d, setD] = useState(null), [e, setE] = useState(''), [busy, setBusy] = useState(false);
  const load = useCallback(() => { setBusy(true); setE(''); api(`/current-affairs?scope=${scope}&category=${cat}&window=${win}`).then(setD).catch(x => { setE(x.message); setD(null); }).finally(() => setBusy(false)); }, [scope, cat, win]);
  useEffect(() => { load(); }, [load]);
  return <View><H t="Current Affairs" />
    <Chips list={[['india', 'India'], ['international', 'International']]} sel={k => scope === k} onTap={k => { setScope(k); setCat('all'); }} />
    <Chips list={CATS[scope]} sel={k => cat === k} onTap={setCat} />
    <Chips list={[['1d', 'Today'], ['7d', 'This week'], ['30d', 'This month']]} sel={k => win === k} onTap={setWin} />
    <Err e={e} />{busy && <ActivityIndicator />}
    {d && <P dim t={`Retrieved ${new Date(d.retrieved_at).toLocaleString()}`} />}
    {d && !busy && d.articles.length === 0 && <P dim t="No articles found for this filter. Try This week or This month." />}
    {d && d.articles.map((a, i) => <Card key={i}><P t={a.headline} />{a.summary ? <P dim t={a.summary} /> : null}<P dim t={`${a.source}${a.published_at ? ' · ' + new Date(a.published_at).toLocaleDateString() : ''}`} /><Btn small kind="ghost" t="Open source" onPress={() => Linking.openURL(a.url)} /></Card>)}</View>;
}

function Chat({ onClose }) {
  const c = useC(), [msgs, setMsgs] = useState(chatLog), [txt, setTxt] = useState(''), [busy, setBusy] = useState(false);
  const send = async () => { const m = txt.trim(); if (!m || busy) return; const add = x => { chatLog = [...chatLog, x]; setMsgs(chatLog); }; add({ r: 'u', t: m }); setTxt(''); setBusy(true);
    try { const j = await api('/chat', 'POST', { message: m, conversation_id: convId }); convId = j.conversation_id || convId; add({ r: 'a', t: j.reply, s: j.sources, at: j.retrieved_at, dis: j.disagreement, live: j.live }); } catch (x) { add({ r: 'a', t: x.message }); } setBusy(false); };
  return <Modal animationType="slide" onRequestClose={onClose}><SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', padding: 14 }}><H t="Ask SANKALP AI" /><Btn small kind="ghost" t="Close" onPress={onClose} /></View>
      <ScrollView style={{ flex: 1, paddingHorizontal: 14 }}>{msgs.map((m, i) => <View key={i} style={{ alignSelf: m.r === 'u' ? 'flex-end' : 'flex-start', backgroundColor: m.r === 'u' ? c.pri : c.card, padding: 10, borderRadius: 12, marginVertical: 4, maxWidth: '85%' }}>
        <Text style={{ color: m.r === 'u' ? c.onpri : c.text }}>{m.t}</Text>{m.dis ? <Text style={{ color: '#C60', marginTop: 4 }}>Sources disagree on this point.{typeof m.dis === 'string' ? ' ' + m.dis : ''}</Text> : null}{m.live && m.at ? <Text style={{ color: c.sub, fontSize: 12, marginTop: 4 }}>Retrieved {m.at}</Text> : null}{(m.s || []).map((s, k) => <Text key={k} style={{ color: c.pri }} onPress={() => Linking.openURL(s.url || s)}>{s.title || s.url || s}</Text>)}</View>)}{busy && <ActivityIndicator />}</ScrollView>
      <View style={{ flexDirection: 'row', padding: 10 }}><View style={{ flex: 1 }}><In placeholder="Ask anything…" value={txt} onChangeText={setTxt} onSubmitEditing={send} /></View><Btn t="Send" onPress={send} /></View>
    </KeyboardAvoidingView></SafeAreaView></Modal>;
}

function Bubble({ onPress }) {
  const c = useC(), pos = useRef(new Animated.ValueXY({ x: 0, y: 0 })).current, moved = useRef(false);
  const pan = useRef(PanResponder.create({ onStartShouldSetPanResponder: () => true,
    onPanResponderGrant: () => { moved.current = false; pos.extractOffset(); },
    onPanResponderMove: (e, g) => { if (Math.abs(g.dx) + Math.abs(g.dy) > 6) moved.current = true; pos.setValue({ x: g.dx, y: g.dy }); },
    onPanResponderRelease: () => { pos.flattenOffset(); if (!moved.current) onPress(); } })).current;
  return <Animated.View {...pan.panHandlers} style={{ position: 'absolute', right: 16, bottom: 90, transform: pos.getTranslateTransform(), width: 58, height: 58, borderRadius: 29, backgroundColor: c.pri, alignItems: 'center', justifyContent: 'center', elevation: 6 }}><Text style={{ fontSize: 26 }}>💬</Text></Animated.View>;
}

export default function App() {
  const c = useC(), dark = useColorScheme() === 'dark', [ready, setReady] = useState(false), [authed, setAuthed] = useState(false), [topics, setTopics] = useState([]), [profile, setProfile] = useState(undefined), [tab, setTab] = useState('Home'), [chat, setChat] = useState(false), [edit, setEdit] = useState(false);
  const boot = async () => { try { const j = await api('/topics'); setTopics(j.topics); setProfile((await api('/profile')).profile); setAuthed(true); } catch { setAuthed(false); } setReady(true); };
  useEffect(() => { AsyncStorage.getItem('tok').then(t => { token = t; boot(); }); }, []);
  if (!ready) return <View style={{ flex: 1, justifyContent: 'center' }}><ActivityIndicator /></View>;
  const wrap = ch => <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}><StatusBar barStyle={dark ? 'light-content' : 'dark-content'} />{ch}</SafeAreaView>;
  if (!authed) return wrap(<Auth onDone={boot} />);
  if (!profile || edit) return wrap(<Setup topics={topics} existing={profile} onDone={async () => { setProfile((await api('/profile')).profile); setEdit(false); }} />);
  const tabs = ['Home', 'Plan', 'Syllabus', 'Notes', 'Insights', 'News'];
  const Screen = { Home: <Home go={setTab} profile={profile} />, Plan: <Plan go={setTab} topics={topics} />, Syllabus: <Syllabus />, Notes: <Notes />, Insights: <Insights />, News: <News /> }[tab];
  return wrap(<View style={{ flex: 1 }}>
    <ScrollView key={tab} contentContainerStyle={{ padding: 16, paddingTop: 40 }}>{Screen}
      {tab === 'Home' && <><Btn kind="ghost" t="Edit profile" onPress={() => setEdit(true)} /><Btn kind="ghost" t="Log out" onPress={async () => { token = null; await AsyncStorage.removeItem('tok'); setAuthed(false); }} /></>}</ScrollView>
    <View style={{ flexDirection: 'row', backgroundColor: c.card, borderTopWidth: 1, borderColor: c.line, paddingBottom: 6 }}>{tabs.map(t => <TouchableOpacity key={t} style={{ flex: 1, paddingVertical: 8, alignItems: 'center' }} onPress={() => setTab(t)}><Text style={{ fontSize: 19 }}>{ICON[t]}</Text><Text style={{ color: tab === t ? c.pri : c.sub, fontSize: 11, fontWeight: tab === t ? '700' : '500' }}>{t}</Text></TouchableOpacity>)}</View>
    <Bubble onPress={() => setChat(true)} />{chat && <Chat onClose={() => setChat(false)} />}</View>);
}
