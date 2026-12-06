import React, { useState, useEffect, useRef, useCallback, createContext, useContext } from 'react';
import { View, Text, TextInput, TouchableOpacity, ScrollView, Animated, PanResponder, Modal, Linking, ActivityIndicator, useColorScheme, useWindowDimensions, SafeAreaView, StatusBar, Alert, KeyboardAvoidingView, Platform, BackHandler } from 'react-native';
let WebViewC = null; try { WebViewC = require('react-native-webview').WebView; } catch { } // optional: install with  npx expo install react-native-webview
const EVAL_URL = 'https://sankalp-ai-jade.vercel.app/'; // SANKALP AI: answer and essay evaluator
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

const DAWN_LIGHT = {
  bg: '#FAF5EE',
  card: '#FFFDF9',
  cardA: '#FFFDF9',
  inp: '#FCF9F3',
  track: '#EFE5D3',
  text: '#231F1B',
  sub: '#6A6156',
  pri: '#D9822B',
  soft: '#B86419',
  line: '#E8DEC9',
  onpri: '#FFFFFF',
};

const DAWN_DARK = {
  bg: '#161310',
  card: '#221D18',
  cardA: '#221D18',
  inp: '#2C2620',
  track: '#3B332B',
  text: '#FAF5EE',
  sub: '#B8ACA0',
  pri: '#E39236',
  soft: '#F2B05E',
  line: '#3A3128',
  onpri: '#FFFFFF',
};

const ThemeCtx = createContext({ mode: 'light', setMode: () => { }, dark: false });
const useDark = () => useContext(ThemeCtx).dark;
const useC = () => (useDark() ? DAWN_DARK : DAWN_LIGHT);
const PAL = ['#C97A2B', '#B5651D', '#3E8E6E', '#D49A2A', '#5C6F9E', '#9C5B7B', '#4A8B8C', '#A8643A'];
const subjColor = s => { let h = 0; for (const ch of String(s || '')) h = (h * 31 + ch.charCodeAt(0)) % 997; return PAL[h % PAL.length]; }; // any subject you type gets its own colour
const PYQ_NOW = 'https://www.upsc.gov.in/examinations/previous-question-papers', PYQ_ARCH = PYQ_NOW + '/archives', PYQ_OLD = 'https://www.upsc.gov.in/examinations/question-papers';
const PYQ_YEARS = [[2025, PYQ_NOW, 'current page'], [2024, PYQ_NOW, 'current page'], [2023, PYQ_ARCH, 'archives'], [2022, PYQ_ARCH, 'archives'], [2021, PYQ_ARCH, 'archives'], [2020, PYQ_ARCH, 'archives'], [2019, PYQ_ARCH, 'archives'], [2018, PYQ_ARCH, 'archives'], [2017, PYQ_OLD, 'older years'], [2016, PYQ_OLD, 'older years']];
const PYQ_PAGES = [['Previous question papers (current)', PYQ_NOW], ['Previous question papers archives', PYQ_ARCH], ['Question papers (older years)', PYQ_OLD]]; // official UPSC pages
const Glow = ({ color, size, a, style }) => <View pointerEvents="none" style={[{ position: 'absolute', width: size, height: size }, style]}>{Array.from({ length: 10 }, (_, i) => 1 - i * 0.085).map((k, i) => <View key={i} style={{ position: 'absolute', left: size * (1 - k) / 2, top: size * (1 - k) / 2, width: size * k, height: size * k, borderRadius: size, backgroundColor: color, opacity: a * 0.45 }} />)}</View>;
const hex2 = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const mix = (stops, t) => { for (let i = 1; i < stops.length; i++) if (t <= stops[i][0]) { const [t0, c0] = stops[i - 1], [t1, c1] = stops[i], k = (t - t0) / (t1 - t0 || 1), p = hex2(c0), q = hex2(c1); return `rgb(${p.map((v, j) => Math.round(v + (q[j] - v) * k)).join(',')})`; } return stops[stops.length - 1][1]; };
const Tri = ({ x, w, h, color }) => <View style={{ position: 'absolute', left: x, bottom: 0, width: 0, height: 0, borderLeftWidth: w / 2, borderRightWidth: w / 2, borderBottomWidth: h, borderLeftColor: 'transparent', borderRightColor: 'transparent', borderBottomColor: color }} />;

const Backdrop = () => {
  const dark = useDark(), { width: W, height: Hh } = useWindowDimensions(), N = 24;
  const stops = dark
    ? [[0, '#2B2118'], [0.35, '#1D1814'], [1, '#14110E']]
    : [[0, '#EAD8C3'], [0.28, '#F6ECE0'], [0.65, '#FAF5EE'], [1, '#F7F1E7']];
  const m1 = dark ? '#2A231D' : '#E7D8C6', m2 = dark ? '#211B16' : '#EFE3D5', m3 = dark ? '#1A1512' : '#F6EFE4';
  return <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, overflow: 'hidden' }}>
    {Array.from({ length: N }, (_, i) => <View key={i} style={{ height: Hh / N + 1, backgroundColor: mix(stops, (i + 0.5) / N) }} />)}
    <Glow color={dark ? '#E39236' : '#F2B866'} size={420} a={dark ? 0.08 : 0.14} style={{ top: -140, right: -90 }} />
    <Glow color={dark ? '#9C82A8' : '#C9B8D8'} size={360} a={dark ? 0.06 : 0.11} style={{ top: -110, left: -110 }} />
    <Tri x={-W * 0.12} w={W * 0.9} h={Hh * 0.12} color={m1} /><Tri x={W * 0.28} w={W * 0.95} h={Hh * 0.14} color={m1} />
    <Tri x={-W * 0.2} w={W * 0.85} h={Hh * 0.08} color={m2} /><Tri x={W * 0.35} w={W} h={Hh * 0.09} color={m2} />
    <Tri x={0} w={W * 0.8} h={Hh * 0.05} color={m3} /><Tri x={W * 0.5} w={W * 0.8} h={Hh * 0.06} color={m3} />
  </View>;
};

let Ion = null; try { Ion = require('@expo/vector-icons').Ionicons; } catch { } // icons ship with Expo; emoji are the fallback
const Icon = ({ n, size = 18, color, fb }) => Ion ? <Ion name={n} size={size} color={color} /> : <Text style={{ fontSize: size, color }}>{fb || '•'}</Text>;
const SERIF = Platform.OS === 'ios' ? 'Georgia' : 'serif';
const NUM = Platform.OS === 'ios' ? { fontVariant: ['tabular-nums'] } : { fontVariant: ['tabular-nums'] };
const Btn = ({ t, onPress, kind, small }) => {
  const c = useC(), ghost = kind === 'ghost';
  return <TouchableOpacity activeOpacity={0.82} onPress={onPress} accessibilityRole="button" accessibilityLabel={t} style={{ minHeight: 44, justifyContent: 'center', backgroundColor: ghost ? '#FDF8F0' : c.pri, borderColor: ghost ? '#DFCEB6' : c.pri, borderWidth: 1, borderRadius: small ? 999 : 14, paddingVertical: small ? 7 : 12, paddingHorizontal: small ? 14 : 18, margin: 3, alignItems: 'center', ...(ghost ? { shadowColor: '#5C462A', shadowOpacity: 0.05, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 1 } : { shadowColor: c.pri, shadowOpacity: 0.28, shadowRadius: 10, shadowOffset: { width: 0, height: 3 }, elevation: 3 }) }}><Text style={{ color: ghost ? c.soft : c.onpri, fontWeight: '700', fontSize: small ? 13 : 15, letterSpacing: 0.2 }}>{t}</Text></TouchableOpacity>;
};
const Card = ({ children, accent }) => {
  const c = useC();
  return <View style={{ backgroundColor: c.cardA, borderRadius: 16, padding: 14, marginBottom: 12, borderWidth: 1, borderColor: c.line, shadowColor: '#5A4428', shadowOpacity: 0.07, shadowRadius: 10, shadowOffset: { width: 0, height: 3 }, elevation: 2, ...(accent ? { borderLeftWidth: 4, borderLeftColor: accent } : {}) }}>{children}</View>;
};
const H = ({ t }) => { const c = useC(); return <Text accessibilityRole="header" style={{ flexShrink: 1, color: c.text, fontSize: 16, fontFamily: SERIF, fontWeight: '700', letterSpacing: 0.2, marginTop: 4, marginBottom: 8 }}>{t}</Text>; };
const P = ({ t, dim }) => { const c = useC(); return <Text style={{ color: dim ? c.sub : c.text, marginVertical: 2, fontSize: 14, lineHeight: 20, ...NUM }}>{t}</Text>; };
const In = (p) => { const c = useC(); return <TextInput placeholderTextColor={c.sub} accessibilityLabel={p.placeholder} {...p} style={[{ color: c.text, backgroundColor: c.inp, borderWidth: 1, borderColor: c.line, borderRadius: 12, padding: 12, marginVertical: 5, ...NUM }, p.style]} />; };
const PwField = ({ show, onToggle, ...p }) => { const c = useC(); return <View><In {...p} secureTextEntry={!show} autoCapitalize="none" autoCorrect={false} style={{ paddingRight: 64 }} /><TouchableOpacity onPress={onToggle} accessibilityRole="button" accessibilityLabel={show ? 'Hide password' : 'Show password'} style={{ position: 'absolute', right: 14, top: 0, bottom: 0, justifyContent: 'center', minWidth: 44, alignItems: 'flex-end' }}><Text style={{ color: c.pri, fontWeight: '700' }}>{show ? 'Hide' : 'Show'}</Text></TouchableOpacity></View>; };
const Err = ({ e }) => e ? <Text style={{ color: '#C0392B', marginVertical: 4, fontWeight: '600' }}>{e}</Text> : null;
const Bar = ({ pct, color }) => { const c = useC(); return <View style={{ height: 8, borderRadius: 999, backgroundColor: c.track, marginVertical: 6, overflow: 'hidden' }}><View style={{ width: `${Math.max(3, Math.min(100, pct || 0))}%`, height: 8, backgroundColor: color || c.pri, borderRadius: 999 }} /></View>; };
const Mark = ({ size = 32 }) => { const c = useC(), s = size; return <View style={{ width: s, height: s, borderRadius: s * 0.28, backgroundColor: c.card, borderWidth: 1, borderColor: c.line, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}><View style={{ width: 0, height: 0, borderLeftWidth: s * 0.27, borderRightWidth: s * 0.27, borderBottomWidth: s * 0.44, borderLeftColor: 'transparent', borderRightColor: 'transparent', borderBottomColor: c.pri }} /></View>; };
const Title = () => { const c = useC(); return <View style={{ alignItems: 'center', marginBottom: 18 }}><Mark size={60} /><Text style={{ fontSize: 28, fontWeight: '700', fontFamily: SERIF, color: c.text, letterSpacing: 4, marginTop: 14 }}>SANKALP</Text><Text style={{ color: c.sub, fontSize: 10, letterSpacing: 2.6, marginTop: 3 }}>YOUR UPSC COMPANION</Text></View>; };

function Auth({ onDone }) {
  const [mode, setMode] = useState('login'), [email, setEmail] = useState(''), [pw, setPw] = useState(''), [name, setName] = useState(''), [pass, setPass] = useState(''), [show, setShow] = useState(false), [e, setE] = useState(''), [ok, setOk] = useState(''), [busy, setBusy] = useState(false);
  const sw = m => { setMode(m); setE(''); setOk(''); setPw(''); setPass(''); };
  const go = async () => {
    setBusy(true); setE(''); setOk('');
    try {
      if (mode === 'forgot') { await api('/auth/forgot', 'POST', { email, passkey: pass, new_password: pw }); sw('login'); setOk('Password changed. Log in with your new password.'); }
      else { const j = await api(mode === 'register' ? '/auth/register' : '/auth/login', 'POST', { email, password: pw, name, passkey: pass }); token = j.token; await AsyncStorage.setItem('tok', token); onDone(); }
    } catch (x) { setE(x.message); }
    setBusy(false);
  };
  const reg = mode === 'register', forgot = mode === 'forgot';
  return <ScrollView contentContainerStyle={{ padding: 24, paddingTop: 72, paddingBottom: 48 }} keyboardShouldPersistTaps="handled">
    <Title />
    {forgot && <><H t="Reset your password" /><P dim t="Enter your email, your recovery passkey and a new password." /></>}
    {reg && <In placeholder="Name" value={name} onChangeText={setName} />}
    <In placeholder="Email" autoCapitalize="none" keyboardType="email-address" value={email} onChangeText={setEmail} />
    {(reg || forgot) && <PwField placeholder="Recovery passkey (6+ characters)" value={pass} onChangeText={setPass} show={show} onToggle={() => setShow(!show)} />}
    {reg && <P dim t="Choose a passkey only you know. If you forget your password, this is how you get back in." />}
    <PwField placeholder={forgot ? 'New password (8+ characters)' : 'Password (8+ characters)'} value={pw} onChangeText={setPw} show={show} onToggle={() => setShow(!show)} />
    {ok ? <Text style={{ color: '#2F7D5B', marginVertical: 4, fontWeight: '600' }}>{ok}</Text> : null}
    <Err e={e} />{busy ? <ActivityIndicator /> : <Btn t={reg ? 'Create account' : forgot ? 'Reset password' : 'Log in'} onPress={go} />}
    {mode === 'login' && <Btn kind="ghost" t="Forgot password?" onPress={() => sw('forgot')} />}
    <Btn kind="ghost" t={mode === 'login' ? 'Create a new account' : 'Back to log in'} onPress={() => sw(mode === 'login' ? 'register' : 'login')} /></ScrollView>;
}

function MyTopics({ topics, f, tog, reload }) {
  const [sub, setSub] = useState(''), [top, setTop] = useState(''), [e, setE] = useState('');
  const add = async () => { try { setE(''); await api('/topics', 'POST', { subject: sub, name: top }); setSub(''); setTop(''); reload(); } catch (x) { setE(x.message); } };
  const del = t => Alert.alert('Remove ' + t.label + '?', 'Your past study history is kept.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Remove', style: 'destructive', onPress: async () => { try { await api('/topics/' + t.id, 'DELETE'); reload(); } catch (x) { setE(x.message); } } }]);
  const clearAll = () => Alert.alert('Remove all subjects?', 'This clears your whole list, including old ones like History. Past study history is kept.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Remove all', style: 'destructive', onPress: async () => { try { await api('/topics/clear', 'POST', {}); tog('completed_topics', null, true); reload(); } catch (x) { setE(x.message); } } }]);
  const subs = [...new Set(topics.map(t => t.subject))];
  return <View><H t="My subjects and topics" /><P dim t="Type your own. A topic is optional: you can add just a subject." />
    <In placeholder="Type a subject name" value={sub} onChangeText={setSub} /><In placeholder="Topic (optional)" value={top} onChangeText={setTop} /><Err e={e} /><Btn small t="Add" onPress={add} />
    {topics.length > 0 && <Btn small kind="ghost" t="Remove all my subjects" onPress={clearAll} />}
    {subs.length === 0 ? <P dim t="Nothing added yet." /> : subs.map(s => <Card key={s} accent={subjColor(s)}><P t={s} />{topics.filter(t => t.subject === s).map(t => <View key={t.id} style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' }}>
      <View style={{ flex: 1, minWidth: 90 }}><P dim t={t.name || 'Whole subject'} /></View>
      <Btn small kind={f.completed_topics.includes(t.label) ? undefined : 'ghost'} t="Done" onPress={() => tog('completed_topics', t.label)} />
      <Btn small kind={f.weak_topics.includes(t.label) ? undefined : 'ghost'} t="Weak" onPress={() => tog('weak_topics', t.label)} />
      <Btn small kind="ghost" t="✕" onPress={() => del(t)} /></View>)}</Card>)}
    <P dim t="Done and Weak marks are saved when you tap Save." /></View>;
}

const CONTACT = '[add your contact email here]'; // shown in the Privacy Policy and Terms: set this before sharing the app
const LEGAL = {
  privacy: ['Privacy Policy', [
    ['Who runs SANKALP', 'SANKALP is a student project run by its developer. Questions or requests: ' + CONTACT + '.'],
    ['What we store', 'Your email, your name (optional), your password and recovery passkey (stored only as one-way hashes, never as plain text), your exam details, the subjects and topics you type, your study tasks and the time you read, your practice results, and the mock-test questions you save and your mock-test results.'],
    ['Why we store it', 'To log you in, build your study plan, track your progress and let you reset a forgotten password.'],
    ['AI chat', 'Messages you send in the chat go to a separate chatbot service (the Dispatch chatbot, hosted on Render), which searches the web and may keep conversation history on its side. If you ask about your own plan, weak topics or progress, those details are sent with your message. Other questions are sent without your study data. SANKALP does not control how long that service keeps conversations.'],
    ['Current affairs', 'News is fetched from Google News using general topic searches. Your account details are not sent.'],
    ['Answer Evaluator', 'The Answer Evaluator is a separate service (SANKALP AI) that opens inside the app. It has its own account and settings. Answers and essays you submit there are processed by that service and its AI providers, not stored in the SANKALP study database. Its own privacy practices apply: [operator to add details].'],
    ['Where data is kept', 'On the computer or server that runs the SANKALP backend. At the moment this may be a personal computer reached through a tunnel service (ngrok), which relays your traffic. This will change if the app moves to another host.'],
    ['Analytics', 'Only anonymous daily totals are counted, such as how many accounts were created or study sessions completed. They contain no names, emails or chat text.'],
    ['Backups', 'The operator may keep private backup copies of the database for a limited time (14 days by default). A deleted account can remain in older backups until they expire.'],
    ['Deleting your data', 'Tap the profile circle at the top left, then Delete my account. This removes your login, profile, subjects, tasks, time records, practice results, mock-test questions and mock-test results from the live database. Chat history held by the chatbot service is separate: contact us to ask about it.'],
    ['Changes', 'This policy describes how the app works today and may change. It has not been reviewed by a lawyer.'],
  ]],
  terms: ['Terms and Conditions', [
    ['Using SANKALP', 'SANKALP helps you plan and track your own exam preparation. You may use it for personal, lawful study.'],
    ['Your account', 'Keep your password and recovery passkey private and give correct information. You are responsible for activity on your account.'],
    ['Acceptable use', 'Do not attack, overload or try to break into the service, use it to harm others, or copy data that belongs to other students.'],
    ['AI answers can be wrong', 'The chatbot and current-affairs feed may contain mistakes or out-of-date information. Always check important facts against reliable sources such as the official UPSC, NCERT and PIB websites before relying on them.'],
    ['Service limits', 'SANKALP is a student project. It may be unavailable, change or lose data without warning. Keep your own copy of anything important.'],
    ['Third-party services', 'The app uses and links to other services (a chatbot service, Google News, NCERT books on Philoid, UPSC pages). They have their own terms and privacy practices, and SANKALP is not affiliated with UPSC, NCERT or Philoid.'],
    ['Content', 'The subjects, topics and notes you enter belong to you. Syllabus and book links belong to their owners.'],
    ['Ending your use', 'You can delete your account at any time: tap the profile circle at the top left, then Delete my account. We may suspend accounts that break these terms.'],
    ['Legal review', 'These terms are a plain-language template and have not been reviewed by a lawyer.'],
  ]],
};
function LegalBox({ kind, onClose }) {
  const c = useC(), [title, items] = LEGAL[kind];
  return <Modal animationType="slide" onRequestClose={onClose}><SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}><Backdrop />
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 14 }}><H t={title} /><Btn small kind="ghost" t="Close" onPress={onClose} /></View>
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 48 }}>{items.map(([h, b]) => <View key={h} style={{ marginBottom: 14 }}><Text accessibilityRole="header" style={{ color: c.text, fontWeight: '700', fontFamily: SERIF, fontSize: 16, marginBottom: 4 }}>{h}</Text><Text style={{ color: c.sub, lineHeight: 21 }}>{b}</Text></View>)}</ScrollView></SafeAreaView></Modal>;
}

function DeleteBox({ onClose, onDeleted }) {
  const c = useC(), [pw, setPw] = useState(''), [cf, setCf] = useState(''), [show, setShow] = useState(false), [e, setE] = useState(''), [busy, setBusy] = useState(false);
  const go = async () => { if (busy) return; setBusy(true); setE(''); try { await api('/account/delete', 'POST', { password: pw, confirm: cf.trim() }); onDeleted(); } catch (x) { setE(x.message); } setBusy(false); };
  return <Modal transparent animationType="fade" onRequestClose={onClose}><View style={{ flex: 1, backgroundColor: '#1E160E99', justifyContent: 'center', padding: 24 }}><View style={{ backgroundColor: c.card, borderRadius: 18, padding: 18, borderWidth: 1, borderColor: c.line }}>
    <H t="Delete my account" /><P dim t="This permanently removes your login, profile, subjects, tasks and study records. It cannot be undone." />
    <PwField placeholder="Your password" value={pw} onChangeText={setPw} show={show} onToggle={() => setShow(!show)} />
    <In placeholder="Type DELETE to confirm" autoCapitalize="characters" value={cf} onChangeText={setCf} />
    <Err e={e} />{busy ? <ActivityIndicator /> : <Btn t="Delete everything" onPress={go} />}<Btn kind="ghost" t="Cancel" onPress={onClose} /></View></View></Modal>;
}

function PasskeyBox({ onClose, onSaved }) {
  const c = useC(), [cur, setCur] = useState(''), [pk, setPk] = useState(''), [show, setShow] = useState(false), [e, setE] = useState(''), [busy, setBusy] = useState(false);
  const save = async () => { setBusy(true); setE(''); try { await api('/auth/passkey', 'POST', { current_password: cur, passkey: pk }); onSaved(); } catch (x) { setE(x.message); } setBusy(false); };
  return <Modal transparent animationType="fade" onRequestClose={onClose}><View style={{ flex: 1, backgroundColor: '#1E160E99', justifyContent: 'center', padding: 24 }}><View style={{ backgroundColor: c.card, borderRadius: 18, padding: 18, borderWidth: 1, borderColor: c.line }}>
    <H t="Recovery passkey" /><P dim t="If you forget your password, this passkey lets you set a new one. Choose something only you know (6+ characters)." />
    <PwField placeholder="Your current password" value={cur} onChangeText={setCur} show={show} onToggle={() => setShow(!show)} />
    <PwField placeholder="New recovery passkey" value={pk} onChangeText={setPk} show={show} onToggle={() => setShow(!show)} />
    <Err e={e} />{busy ? <ActivityIndicator /> : <Btn t="Save passkey" onPress={save} />}<Btn kind="ghost" t="Cancel" onPress={onClose} /></View></View></Modal>;
}

function Setup({ topics, existing, onDone, reloadTopics }) {
  const [f, setF] = useState({ exam: 'UPSC Civil Services', target_year: '2027', exam_date: '', level: 'Beginner', hours: '3', preferred_time: 'Flexible', subjects: [], weak_topics: [], completed_topics: [], ...(existing || {}) });
  const [e, setE] = useState('');
  const set = (k, v) => setF({ ...f, [k]: v });
  const tog = (k, v, clear) => clear ? setF({ ...f, completed_topics: [], weak_topics: [] }) : set(k, f[k].includes(v) ? f[k].filter(x => x !== v) : [...f[k], v]);
  const Chips = ({ list, sel, onTap }) => <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{list.map(x => <Btn key={x} small kind={sel(x) ? undefined : 'ghost'} t={x} onPress={() => onTap(x)} />)}</View>;
  const save = async () => { try { await api('/profile', 'PUT', { ...f, target_year: +f.target_year, hours: +f.hours }); onDone(); } catch (x) { setE(x.message); } };
  return <ScrollView contentContainerStyle={{ padding: 16, paddingTop: 48, paddingBottom: 48 }}>
    <H t="Sankalp setup" />
    <P dim t="Target year" /><In keyboardType="numeric" value={String(f.target_year)} onChangeText={v => set('target_year', v)} />
    <P dim t="Exam date (YYYY-MM-DD, optional)" /><In value={f.exam_date || ''} onChangeText={v => set('exam_date', v)} />
    <P dim t="Level" /><Chips list={['Beginner', 'Intermediate', 'Advanced']} sel={x => f.level === x} onTap={v => set('level', v)} />
    <P dim t="Study hours per day" /><Chips list={['2', '3', '5', '6']} sel={x => String(f.hours) === x} onTap={v => set('hours', v)} />
    <P dim t="Preferred time" /><Chips list={['Morning', 'Afternoon', 'Evening', 'Night', 'Flexible']} sel={x => f.preferred_time === x} onTap={v => set('preferred_time', v)} />
    <MyTopics topics={topics} f={f} tog={tog} reload={reloadTopics} />
    <Err e={e} /><Btn t="Save" onPress={save} />
  </ScrollView>;
}

const QUOTES = [
  'Small steps, taken every day, become a rank.',
  'Today\'s study hours are tomorrow\'s confidence.',
  'Consistency beats intensity. Show up again today.',
  'You are not behind. You are building.',
  'One chapter, one revision, one day at a time.',
  'Discipline now, pride later.',
  'Your sankalp is stronger than your doubts.',
  'The syllabus is vast. Your resolve is vaster.',
  'Every page you master is a step toward the service you dream of.',
  'Take a break when you need one, then return stronger.',
  'Make today count. Your future self is watching.',
  'Aim for steady progress, not perfect days.',
];
const Tile = ({ icon, fb, label, sub, onPress }) => {
  const c = useC();
  return <TouchableOpacity activeOpacity={0.85} onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={{ width: '48.5%', minHeight: 92, backgroundColor: c.cardA, borderRadius: 16, padding: 12, marginBottom: 10, borderWidth: 1, borderColor: c.line, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', shadowColor: '#5A4428', shadowOpacity: 0.06, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, elevation: 2 }}>
    <View style={{ flex: 1, paddingRight: 8 }}><Text style={{ color: c.text, fontWeight: '700', fontSize: 13.5 }}>{label}</Text><Text style={{ color: c.sub, fontSize: 11, marginTop: 2 }}>{sub}</Text></View>
    <View style={{ width: 34, height: 34, borderRadius: 11, backgroundColor: '#FDF4E6', borderWidth: 1, borderColor: '#EAD7BA', alignItems: 'center', justifyContent: 'center' }}><Icon n={icon} fb={fb} size={17} color={c.pri} /></View></TouchableOpacity>;
};
const Stat = ({ icon, fb, value, label }) => {
  const c = useC();
  return <View style={{ flex: 1, backgroundColor: c.cardA, borderRadius: 14, paddingVertical: 11, paddingHorizontal: 6, marginHorizontal: 4, alignItems: 'center', borderWidth: 1, borderColor: c.line, shadowColor: '#5A4428', shadowOpacity: 0.06, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, elevation: 2 }}>
    <View style={{ flexDirection: 'row', alignItems: 'center' }}><Text style={{ color: c.text, fontSize: 14.5, fontWeight: '700', marginRight: 5, ...NUM }}>{value}</Text><Icon n={icon} fb={fb} size={14} color={c.pri} /></View><Text style={{ color: c.sub, fontSize: 10.5, marginTop: 3 }}>{label}</Text></View>;
};

const DAYS = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'], MONTHS = ['JANUARY', 'FEBRUARY', 'MARCH', 'APRIL', 'MAY', 'JUNE', 'JULY', 'AUGUST', 'SEPTEMBER', 'OCTOBER', 'NOVEMBER', 'DECEMBER'];
function Home({ go, profile, noPk, onPk, onChat, onEval }) {
  const c = useC(), { width: W } = useWindowDimensions(), [d, setD] = useState(null), [rec, setRec] = useState([]), [e, setE] = useState(''), [tries, setTries] = useState(0);
  useEffect(() => { api('/summary').then(setD).catch(x => setE(x.message)); api('/recommendations').then(j => setRec(j.items)).catch(() => { }); }, [tries]);
  if (e) return <View><Err e={e} /><Btn t="Try again" onPress={() => { setE(''); setTries(tries + 1); }} /></View>; if (!d) return <ActivityIndicator color={c.pri} />;
  const now = new Date(), hr = now.getHours(), greet = hr < 12 ? 'Good morning' : hr < 17 ? 'Good afternoon' : 'Good evening';
  const left = profile && profile.exam_date ? Math.ceil((new Date(profile.exam_date) - Date.now()) / 864e5) : null;
  const quote = QUOTES[Math.floor(Date.now() / 864e5) % QUOTES.length]; // a new line each day
  const first = (d.name || 'Aspirant').split(' ')[0], mw = W - 34, ov = d.progress.overall;
  const note = ov === null ? 'No preparation data yet. Finish your first task and it will show up here.' : ov < 40 ? 'Every session counts. Keep building.' : ov < 70 ? 'A steady start. Keep building on it.' : 'A strong foundation. Keep building on it.';
  return <View>
    <Text style={{ color: c.sub, fontSize: 10, fontWeight: '600', letterSpacing: 2.2, marginTop: 2, ...NUM }}>{DAYS[now.getDay()]}, {now.getDate()} {MONTHS[now.getMonth()]}</Text>
    <Text style={{ color: c.text, fontSize: 28, fontFamily: SERIF, lineHeight: 35, marginTop: 4, marginBottom: 4 }}>{greet}, {first}. 🏔</Text>
    {left > 0 && <Text style={{ color: c.soft, fontSize: 12, fontWeight: '600', marginBottom: 8, ...NUM }}>📅 {left} days to your exam</Text>}
    <View style={{ borderRadius: 16, overflow: 'hidden', marginTop: 8, marginBottom: 14, backgroundColor: '#FBF6EE', borderWidth: 1, borderColor: '#E5D7C1', shadowColor: '#5A4428', shadowOpacity: 0.08, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 2 }}>
      <View style={{ padding: 16, paddingRight: 88, paddingBottom: 34 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 7 }}><Text style={{ color: c.soft, fontSize: 10, fontWeight: '700', letterSpacing: 1.8 }}>• YOUR DAILY REMINDER •</Text></View>
        <Text style={{ color: c.text, fontSize: 18, fontFamily: SERIF, fontWeight: '700', lineHeight: 25 }}>{quote}</Text>
      </View>
      <View pointerEvents="none" style={{ position: 'absolute', right: 16, top: '50%', marginTop: -22, width: 48, height: 44, alignItems: 'center', justifyContent: 'center' }}>
        <View style={{ position: 'absolute', top: 0, right: 2, width: 22, height: 22, borderRadius: 11, backgroundColor: '#F6C46B' }} />
        <Tri x={4} w={30} h={18} color="#D8A979" /><Tri x={16} w={30} h={14} color="#C48F5E" />
      </View>
      <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 22, overflow: 'hidden', opacity: 0.45 }}>
        <Tri x={-mw * 0.05} w={mw * 0.55} h={18} color="#EADAC5" /><Tri x={mw * 0.45} w={mw * 0.6} h={15} color="#E3D0B8" />
      </View>
    </View>
    <View style={{ flexDirection: 'row', marginHorizontal: -4, marginBottom: 14 }}>
      <Stat icon="list-outline" fb="📋" value={String(d.today_tasks)} label="Tasks planned" />
      <Stat icon="time-outline" fb="⏱" value={`${d.today_minutes} min`} label="Studied today" />
      <Stat icon="flame-outline" fb="🔥" value={`${d.streak} days`} label="Current streak" />
    </View>
    <Card><View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
      <View style={{ flex: 1, paddingRight: 10 }}><Text style={{ color: c.text, fontSize: 15, fontFamily: SERIF, fontWeight: '700' }}>Answer Evaluator</Text><Text style={{ color: c.sub, fontSize: 12, marginTop: 2 }}>Turn your practice into better answers.</Text></View>
      <TouchableOpacity activeOpacity={0.85} onPress={onEval} accessibilityRole="button" accessibilityLabel="Evaluate an answer" style={{ backgroundColor: c.pri, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8, shadowColor: c.pri, shadowOpacity: 0.25, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, elevation: 2 }}><Text style={{ color: c.onpri, fontSize: 12.5, fontWeight: '700' }}>Evaluate ↗</Text></TouchableOpacity></View></Card>
    {noPk && <Card accent="#E0A030"><P t="🔑 Set a recovery passkey" /><P dim t="Without it, a forgotten password cannot be reset." /><Btn small t="Set passkey" onPress={onPk} /></Card>}
    <H t="Your study desk" />
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' }}>
      <Tile icon="calendar-outline" fb="📅" label="Study plan" sub="Daily roadmap" onPress={() => go('Plan')} />
      <Tile icon="newspaper-outline" fb="📰" label="Current affairs" sub="Stay informed" onPress={() => go('News')} />
      <Tile icon="list-outline" fb="📖" label="Syllabus" sub="Prelims & Mains" onPress={() => go('Syllabus')} />
      <Tile icon="book-outline" fb="📚" label="NCERT books" sub="The essentials" onPress={() => go('Notes')} />
      <Tile icon="refresh-outline" fb="🔁" label="Revision" sub="Recall & retain" onPress={() => go('Insights')} />
      <Tile icon="trending-up-outline" fb="📈" label="Progress" sub="See your growth" onPress={() => go('Insights')} />
    </View>
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}><H t="Your preparation" /><TouchableOpacity accessibilityRole="button" accessibilityLabel="View progress" onPress={() => go('Insights')}><Text style={{ color: c.soft, fontSize: 12, fontWeight: '700' }}>View progress</Text></TouchableOpacity></View>
    <Card><View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}><Text style={{ color: c.sub, fontSize: 12 }}>Overall preparation</Text><Text style={{ color: c.text, fontSize: 15, fontWeight: '700', ...NUM }}>{ov === null ? '—' : ov + '%'}</Text></View>
      <Bar pct={ov === null ? 0 : ov} /><Text style={{ color: c.sub, fontSize: 11.5, ...NUM }}>{note}</Text>
      <P dim t={`Today: ${d.today_done} of ${d.today_tasks} tasks · ${d.today_minutes} min studied`} />{d.today_tasks > 0 && <Bar pct={100 * d.today_done / d.today_tasks} color="#3E8E6E" />}</Card>
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}><H t="A little direction" /><View style={{ backgroundColor: '#FDF4E6', borderWidth: 1, borderColor: '#E5D5BE', borderRadius: 999, paddingHorizontal: 9, paddingVertical: 2 }}><Text style={{ color: c.soft, fontSize: 10, fontWeight: '700' }}>For you</Text></View></View>
    {rec.slice(0, 3).map((r, i) => <TouchableOpacity key={i} activeOpacity={0.85} accessibilityRole="button" accessibilityLabel={r} onPress={() => go('Insights')}><Card><View style={{ flexDirection: 'row', alignItems: 'center' }}><View style={{ width: 32, height: 32, borderRadius: 10, backgroundColor: '#FDF4E6', borderWidth: 1, borderColor: '#EAD7BA', alignItems: 'center', justifyContent: 'center', marginRight: 10 }}><Icon n="bulb-outline" fb="💡" size={15} color={c.pri} /></View><Text style={{ flex: 1, color: c.text, fontSize: 12.5, fontWeight: '600', ...NUM }}>{r}</Text><Text style={{ color: c.soft, fontWeight: '700' }}>↗</Text></View></Card></TouchableOpacity>)}
    {d.today_tasks === 0 && <TouchableOpacity activeOpacity={0.85} accessibilityRole="button" accessibilityLabel="Generate today's plan" onPress={() => go('Plan')}><Card><Text style={{ color: c.text, fontSize: 13, fontWeight: '700' }}>Make today count</Text><Text style={{ color: c.sub, fontSize: 11.5, marginVertical: 4 }}>No tasks planned. Start with a little structure.</Text><Text style={{ color: c.soft, fontSize: 12, fontWeight: '700' }}>Generate today's plan →</Text></Card></TouchableOpacity>}
    {rec.length === 0 && d.today_tasks > 0 && <Card><P dim t="Suggestions appear as you study." /></Card>}
  </View>;
}

const mmss = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
function Timer({ base, running, target, at }) {
  const c = useC(), [, tick] = useState(0);
  useEffect(() => { if (!running) return; const i = setInterval(() => tick(x => x + 1), 1000); return () => clearInterval(i); }, [running]);
  const sec = base + (running ? Math.floor((Date.now() - at) / 1000) : 0), tgt = target * 60, hit = sec >= tgt;
  return <View style={{ marginVertical: 6 }}>
    <Text style={{ color: hit ? '#3E8E6E' : c.text, fontSize: 28, fontWeight: '800', ...NUM }}>{mmss(sec)}<Text style={{ fontSize: 15, color: c.sub, fontWeight: '500' }}>  / {mmss(tgt)} target{running ? '' : ' · paused'}</Text></Text>
    <Bar pct={100 * sec / tgt} color={hit ? '#3E8E6E' : undefined} />{hit && <P t="🎯 Target reached! Keep going or tap Complete." />}</View>;
}

function Plan({ go, topics, reloadTopics }) {
  const lock = useRef(false), once = fn => async (...a) => { if (lock.current) return; lock.current = true; try { await fn(...a); } finally { lock.current = false; } }; // stops double taps from sending a request twice
  const c = useC(), [tasks, setTasks] = useState(null), [at, setAt] = useState(Date.now()), [e, setE] = useState(''), [ses, setSes] = useState(null), [ns, setNs] = useState(''), [nt, setNt] = useState(''), [nm, setNm] = useState('');
  const put = (j) => { setTasks(j.tasks); setAt(Date.now()); };
  const load = useCallback(() => api('/study-plan').then(put).catch(x => setE(x.message)), []);
  useEffect(() => { load(); }, [load]);
  const gen = once(async () => { try { setE(''); put(await api('/study-plan', 'POST', {})); } catch (x) { setE(x.message); } });
  const upd = once(async (id, status, extra) => { try { setE(''); await api('/study-task/' + id, 'PUT', { status, ...extra }); load(); } catch (x) { setE(x.message); } });
  const resched = async id => { try { await api(`/task/${id}/reschedule`, 'POST', {}); load(); } catch (x) { setE(x.message); } };
  const remove = async id => { try { await api('/study-task/' + id, 'DELETE'); load(); } catch (x) { setE(x.message); } };
  const addTask = once(async () => { try { setE(''); put(await api('/study-task', 'POST', { subject: ns, topic: nt, minutes: nm || undefined })); setNs(''); setNt(''); setNm(''); reloadTopics(); } catch (x) { setE(x.message); } });
  const startSession = async () => { const m = parseInt(ses.target, 10); if (!(m >= 1 && m <= 600)) { setE('Enter a target between 1 and 600 minutes'); return; } const id = ses.t.id; setSes(null); upd(id, 'in_progress', { target_minutes: m }); };
  const complete = t => (t.status === 'not_started' && !t.live_elapsed)
    ? Alert.alert('Complete without a timer?', 'No reading time will be recorded. Use Start to track how long you read.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Complete anyway', onPress: () => upd(t.id, 'completed') }])
    : upd(t.id, 'completed');
  const icon = { completed: '✅', in_progress: '▶️', paused: '⏸️', skipped: '⏭️', not_started: '⚪', missed: '❗' };
  const groups = [['📚 Main subjects', t => t.kind === 'study'], ['🔁 Revision', t => t.kind === 'revision'], ['📰 Current affairs', t => t.kind === 'current_affairs']];
  const done = tasks ? tasks.filter(t => t.status === 'completed').length : 0;
  const read = tasks ? tasks.reduce((a, t) => a + (t.status === 'completed' ? (t.actual_minutes || 0) : Math.floor(t.live_elapsed / 60)), 0) : 0;
  const subs = [...new Set(topics.map(t => t.subject))];
  return <View><H t="Today's Sankalp" />
    {tasks && tasks.length > 0 && <><P dim t={`${done} of ${tasks.length} done · read ${read} min of ${tasks.reduce((a, t) => a + t.target_minutes, 0)} min target`} /><Bar pct={100 * done / tasks.length} color="#3E8E6E" /></>}
    <Card><H t="Add a subject to today" /><P dim t="Type any subject. A topic is optional." />
      {subs.length > 0 && <Chips list={subs.map(s => [s, s])} sel={k => ns === k} onTap={setNs} />}
      <In placeholder="Type a subject name" value={ns} onChangeText={setNs} /><In placeholder="Topic (optional)" value={nt} onChangeText={setNt} />
      <In keyboardType="numeric" placeholder="Target minutes (default 30)" value={nm} onChangeText={v => setNm(v.replace(/[^0-9]/g, ''))} />
      <Btn t="Add to today's plan" onPress={addTask} /></Card>
    <Btn kind="ghost" t={tasks && tasks.length ? 'Re-plan today (keeps completed work)' : 'Generate today\'s plan'} onPress={gen} /><Err e={e} />
    {!tasks ? <ActivityIndicator /> : tasks.length === 0 ? <P dim t="No plan yet. Add a subject above, or tap generate for a suggested plan 🌱" /> :
      groups.map(([title, f]) => { const list = tasks.filter(f); return list.length ? <View key={title}><H t={title === '📚 Main subjects' ? `${title} · ${list.length}` : title} />{list.map(t => <Card key={t.id} accent={t.kind === 'current_affairs' ? '#E0A030' : (subjColor(t.subject) || c.pri)}>
        <P t={`${icon[t.status] || '⚪'} ${t.topic ? `${t.subject} — ${t.topic}` : (t.subject || 'Current Affairs')}`} />
        <P dim t={`Target ${t.target_minutes} min · ${t.priority} priority · ${t.status.replace('_', ' ')}`} />
        {(t.status === 'in_progress' || t.status === 'paused') && <Timer base={t.live_elapsed} running={t.status === 'in_progress'} target={t.target_minutes} at={at} />}
        {t.status === 'completed' && <P t={t.started_at ? (t.actual_minutes >= t.target_minutes ? `🎯 Read ${t.actual_minutes} of ${t.target_minutes} min · target met` : `⏱ Read ${t.actual_minutes} of ${t.target_minutes} min · below target`) : 'Completed without a timer'} />}
        {t.reason ? <P dim t={t.reason} /> : null}
        {t.status !== 'completed' && t.status !== 'skipped' && <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 6 }}>
          {t.kind === 'current_affairs' && <Btn small t="Read now" onPress={() => go('News')} />}
          {(t.status === 'not_started' || t.status === 'missed') && <Btn small t="Start" onPress={() => setSes({ t, target: String(t.target_minutes) })} />}
          {t.status === 'paused' && <Btn small t="Resume" onPress={() => upd(t.id, 'in_progress')} />}
          {t.status === 'in_progress' && <Btn small t="Pause" onPress={() => upd(t.id, 'paused')} />}
          <Btn small t="Complete" onPress={() => complete(t)} /><Btn small kind="ghost" t="Skip" onPress={() => upd(t.id, 'skipped')} /><Btn small kind="ghost" t="Tomorrow" onPress={() => resched(t.id)} /><Btn small kind="ghost" t="Remove" onPress={() => remove(t.id)} /></View>}
      </Card>)}</View> : null; })}
    <Modal transparent animationType="fade" visible={!!ses} onRequestClose={() => setSes(null)}>{ses && <View style={{ flex: 1, backgroundColor: '#1E160E99', justifyContent: 'center', padding: 24 }}><View style={{ backgroundColor: c.card, borderRadius: 18, padding: 18, borderWidth: 1, borderColor: c.line }}>
      <H t="Start study session" /><P t={ses.t.topic ? `${ses.t.subject} — ${ses.t.topic}` : (ses.t.subject || 'Current Affairs')} /><P dim t="How many minutes do you want to read? The timer starts when you tap Start timer." />
      <Chips list={[15, 25, 30, 45, 60, 90].map(x => [String(x), x + ' min'])} sel={k => ses.target === k} onTap={k => setSes({ ...ses, target: k })} />
      <In keyboardType="numeric" placeholder="Or type your own minutes" value={ses.target} onChangeText={v => setSes({ ...ses, target: v.replace(/[^0-9]/g, '') })} />
      <Btn t="Start timer" onPress={startSession} /><Btn kind="ghost" t="Cancel" onPress={() => setSes(null)} /></View></View>}</Modal></View>;
}

function Insights() {
  const [r, setR] = useState([]), [p, setP] = useState(null), [wk, setWk] = useState(null), [w, setW] = useState(null), [mk, setMk] = useState(null);
  useEffect(() => { api('/revision').then(j => setR(j.items)).catch(() => { }); api('/progress').then(setP).catch(() => { }); api('/week').then(setWk).catch(() => { }); api('/weak-topics').then(setW).catch(() => { }); api('/mock/tests').then(j => setMk(j.items)).catch(() => { }); }, []);
  return <View><H t="Progress" />
    <Card>{!p ? <ActivityIndicator /> : p.overall === null ? <P dim t="Not enough data yet. Complete a few tasks and your progress will grow here 🌱" /> : <><P t={`Overall: ${p.overall}%`} /><Bar pct={p.overall} />{p.subjects.map(s => <View key={s.subject} style={{ marginTop: 6 }}><P t={`${s.subject} — ${s.progress}%`} /><Bar pct={s.progress} color={subjColor(s.subject)} /></View>)}</>}</Card>
    <H t="This week" /><Card>{wk ? <><P t={`Tasks: ${wk.completed || 0}/${wk.planned}`} /><P t={`Hours: ${((wk.actual_min || 0) / 60).toFixed(1)} actual / ${((wk.planned_min || 0) / 60).toFixed(1)} planned`} /><P t={`Reading target met: ${wk.targets_met || 0} of ${wk.completed || 0} finished sessions (target ${((wk.target_min || 0) / 60).toFixed(1)} h)`} /><P t={`Revision sessions: ${wk.revisions || 0} · Current-affairs sessions: ${wk.ca || 0}`} /></> : <ActivityIndicator />}</Card>
    <H t="Mock tests" /><Card>{!mk ? <ActivityIndicator /> : mk.length === 0 ? <P dim t="No mock tests yet. Take one from the Mock tab and your score will show here 📝" /> : <><P t={`Latest: ${mk[0].score} / ${mk[0].max_score} marks (${new Date(mk[0].finished_at).toLocaleDateString()})`} /><P dim t={`${mk.length} test${mk.length === 1 ? '' : 's'} taken`} /></>}</Card>
    <H t="Topics to improve" /><Card>{!w ? <ActivityIndicator /> : w.weak.length ? w.weak.map(t => <P key={t.id} t={`⚠️ ${t.label || t.name}: ${t.accuracy}% (${t.n} questions)`} />) : <P dim t="Nothing flagged yet. A topic is flagged below 60% accuracy after at least 5 answered questions." />}{w && w.strong.length > 0 && <><P dim t="Strong topics" />{w.strong.map(t => <P key={t.id} t={`✅ ${t.label || t.name}: ${t.accuracy}%`} />)}</>}</Card>
    <H t="Recommended revision" /><Card>{r.length ? r.map(t => <P key={t.id} t={`🔁 ${t.label || t.name} — last studied ${t.days} day(s) ago`} />) : <P dim t="Nothing due for revision. Nice and steady 👌" />}</Card></View>;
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
    {sec === 'PYQs' && <Card><H t="Previous year question papers (2016 to 2025)" /><P dim t="Tap a year to open the official UPSC page, then tap each paper title to download it." />
      <P dim t="Prelims: General Studies Paper I and Paper II (CSAT). Mains: Essay, General Studies Papers I to IV, and optional papers if you need them." />
      {PYQ_YEARS.map(([y, u, w]) => <Btn key={y} kind="ghost" t={`${y} question papers · ${w}`} onPress={() => Linking.openURL(u)} />)}
      <H t="All official pages" />{PYQ_PAGES.map(([n, u]) => <Btn key={u} small kind="ghost" t={n} onPress={() => Linking.openURL(u)} />)}</Card>}
  </View>;
}

function Notes() {
  const [cls, setCls] = useState('6');
  const books = NCERT_BOOKS[cls], subjects = [...new Set(books.map(b => b.subject))];
  return <View><H t="NCERT textbooks" />
    <P dim t="Social Science: Classes 6-12 · Science: Classes 8-10 · Mathematics: Classes 9-10" />
    <Chips list={Object.keys(NCERT_BOOKS).map(k => [k, 'Class ' + k])} sel={k => cls === k} onTap={setCls} />
    {subjects.map(sub => <Card key={sub} accent={subjColor(sub)}><H t={sub} />
      {books.filter(b => b.subject === sub).map(b => <View key={b.code} style={{ marginBottom: 8 }}><P t={b.title} /><P dim t={BOOK_URL(b.code)} />
        <Btn small t="Open book" onPress={() => Linking.openURL(BOOK_URL(b.code))} /></View>)}</Card>)}
    <Card><P dim t="Books open on Philoid, a third-party reader. It is not the official NCERT website." />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}><Btn small kind="ghost" t={`All Class ${cls} books`} onPress={() => Linking.openURL(CLASS_URL(cls))} /><Btn small kind="ghost" t="Official NCERT site" onPress={() => Linking.openURL(NCERT_URL)} /></View></Card>
  </View>;
}

const CATS = { india: [['all', 'All'], ['polity', 'Polity'], ['economy', 'Economy'], ['science', 'Sci & Tech'], ['environment', 'Environment'], ['defence', 'Defence'], ['schemes', 'Schemes'], ['sports', 'Sports'], ['health', 'Health'], ['education', 'Education'], ['agriculture', 'Agriculture'], ['pib', 'PIB (official)']],
  international: [['all', 'All'], ['economy', 'Economy'], ['environment', 'Environment'], ['science', 'Sci & Tech'], ['conflict', 'Geopolitics'], ['sports', 'Sports'], ['health', 'Health'], ['education', 'Education']] };
function News() {
  const [scope, setScope] = useState('india'), [cat, setCat] = useState('all'), [win, setWin] = useState('7d'), [d, setD] = useState(null), [e, setE] = useState(''), [busy, setBusy] = useState(false);
  const load = useCallback(() => { setBusy(true); setE(''); api(`/current-affairs?scope=${scope}&category=${cat}&window=${win}`).then(setD).catch(x => { setE(x.message); setD(null); }).finally(() => setBusy(false)); }, [scope, cat, win]);
  useEffect(() => { load(); }, [load]);
  return <View><H t="Current Affairs" />
    <Chips list={[['india', 'India'], ['international', 'International']]} sel={k => scope === k} onTap={k => { setScope(k); setCat('all'); }} />
    <Chips list={CATS[scope]} sel={k => cat === k} onTap={setCat} />
    <Chips list={[['1d', 'Today'], ['7d', 'This week'], ['30d', 'This month']]} sel={k => win === k} onTap={setWin} />
    <Err e={e} />{busy && <ActivityIndicator />}
    {d && <P dim t={`Retrieved ${new Date(d.retrieved_at).toLocaleString()} · ${d.articles.length} articles`} />}
    {d && !busy && d.articles.length === 0 && <P dim t="No articles found for this filter. Try This week or This month." />}
    {d && d.articles.map((a, i) => <Card key={i}><P t={a.headline} />{a.summary ? <P dim t={a.summary} /> : null}<P dim t={`${a.source}${a.published_at ? ' · ' + new Date(a.published_at).toLocaleDateString() : ''}`} /><Btn small kind="ghost" t="Open source" onPress={() => Linking.openURL(a.url)} /></Card>)}</View>;
}

function Chat({ onClose }) {
  const c = useC(), [msgs, setMsgs] = useState(chatLog), [txt, setTxt] = useState(''), [busy, setBusy] = useState(false);
  const send = async () => { const m = txt.trim(); if (!m || busy) return; const add = x => { chatLog = [...chatLog, x]; setMsgs(chatLog); }; add({ r: 'u', t: m }); setTxt(''); setBusy(true);
    try { const j = await api('/chat', 'POST', { message: m, conversation_id: convId }); convId = j.conversation_id || convId; add({ r: 'a', t: j.reply, s: j.sources, at: j.retrieved_at, dis: j.disagreement, live: j.live }); } catch (x) { add({ r: 'a', t: x.message }); } setBusy(false); };
  return <Modal animationType="slide" onRequestClose={onClose}><SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}><Backdrop />
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', padding: 14 }}><H t="Ask SANKALP AI" /><Btn small kind="ghost" t="Close" onPress={onClose} /></View>
      <ScrollView style={{ flex: 1, paddingHorizontal: 14 }}>{msgs.length === 0 && <Card><H t="Start a conversation" /><P dim t="Ask me anything. Answers show their sources and when they were retrieved. Check important facts on official websites too." /></Card>}{msgs.map((m, i) => <View key={i} style={{ alignSelf: m.r === 'u' ? 'flex-end' : 'flex-start', backgroundColor: m.r === 'u' ? c.pri : c.card, borderWidth: m.r === 'u' ? 0 : 1, borderColor: c.line, padding: 10, borderRadius: 12, marginVertical: 4, maxWidth: '85%' }}>
        <Text style={{ color: m.r === 'u' ? c.onpri : c.text }}>{m.t}</Text>{m.dis ? <Text style={{ color: '#B86419', marginTop: 4 }}>Sources disagree on this point.{typeof m.dis === 'string' ? ' ' + m.dis : ''}</Text> : null}{m.live && m.at ? <Text style={{ color: c.sub, fontSize: 12, marginTop: 4, ...NUM }}>Retrieved {m.at}</Text> : null}{(m.s || []).map((s, k) => <Text key={k} style={{ color: m.r === 'u' ? c.onpri : c.soft, textDecorationLine: 'underline', marginTop: 2 }} onPress={() => Linking.openURL(s.url || s)}>{s.title || s.url || s}</Text>)}</View>)}{busy && <ActivityIndicator />}</ScrollView>
      <View style={{ flexDirection: 'row', padding: 10 }}><View style={{ flex: 1 }}><In placeholder="Ask anything…" value={txt} onChangeText={setTxt} onSubmitEditing={send} /></View><Btn t="Send" onPress={send} /></View>
    </KeyboardAvoidingView></SafeAreaView></Modal>;
}

function Bubble({ onPress }) {
  const c = useC(), pos = useRef(new Animated.ValueXY({ x: 0, y: 0 })).current, moved = useRef(false);
  const pan = useRef(PanResponder.create({ onStartShouldSetPanResponder: () => true,
    onPanResponderGrant: () => { moved.current = false; pos.extractOffset(); },
    onPanResponderMove: (e, g) => { if (Math.abs(g.dx) + Math.abs(g.dy) > 6) moved.current = true; pos.setValue({ x: g.dx, y: g.dy }); },
    onPanResponderRelease: () => { pos.flattenOffset(); if (!moved.current) onPress(); } })).current;
  return <Animated.View {...pan.panHandlers} accessible accessibilityRole="button" accessibilityLabel="Open the SANKALP AI chat" style={{ position: 'absolute', right: 16, bottom: 82, transform: pos.getTranslateTransform(), width: 48, height: 48, borderRadius: 24, backgroundColor: c.card, borderWidth: 1, borderColor: '#E5D5BE', alignItems: 'center', justifyContent: 'center', elevation: 5, shadowColor: '#5A4428', shadowOpacity: 0.16, shadowRadius: 10, shadowOffset: { width: 0, height: 4 } }}><Icon n="sparkles" fb="✦" size={20} color={c.pri} /></Animated.View>;
}

// ---------------- MOCK TESTS ----------------
// The running test is kept here, so switching tabs or leaving the test screen never loses it: { test, questions, answers, marked, idx, endAt }
let mockRun = null;
const LET = ['A', 'B', 'C', 'D'];
const clock = x => { x = Math.max(0, Math.round(x)); const h = Math.floor(x / 3600), m = Math.floor((x % 3600) / 60), z = x % 60; return (h ? h + ':' + String(m).padStart(2, '0') : String(m)) + ':' + String(z).padStart(2, '0'); };
const okColor = pct => pct === null || pct === undefined ? '#8A8A8A' : pct >= 60 ? '#3E8E6E' : '#C0392B';
const ask = (title, msg, label, onOk) => { if (Platform.OS === 'web') { if (window.confirm(title + '\n\n' + msg)) onOk(); } else Alert.alert(title, msg, [{ text: 'Cancel', style: 'cancel' }, { text: label, onPress: onOk }]); };
const notify = (title, msg) => { if (Platform.OS === 'web') window.alert(title + '\n\n' + msg); else Alert.alert(title, msg); };

function Runner({ run, onFinish, onLeave }) {
  const c = useC(), [, bump] = useState(0), [idx, setIdx] = useState(run.idx || 0), [pal, setPal] = useState(false), [busy, setBusy] = useState(false), [left, setLeft] = useState(Math.round((run.endAt - Date.now()) / 1000)), auto = useRef(false);
  const n = run.questions.length, q = run.questions[idx], ans = run.answers[q.id], marked = !!run.marked[q.id];
  const answered = Object.keys(run.answers).length, markedN = Object.keys(run.marked).filter(k => run.marked[k]).length;
  const submit = async () => { setBusy(true); const ok = await onFinish(); if (!ok) setBusy(false); };
  useEffect(() => { const t = setInterval(() => setLeft(Math.round((run.endAt - Date.now()) / 1000)), 1000); return () => clearInterval(t); }, [run]);
  useEffect(() => { if (left <= 0 && !auto.current) { auto.current = true; submit(); } }, [left]);
  const pick = L => { if (run.answers[q.id] === L) delete run.answers[q.id]; else run.answers[q.id] = L; bump(x => x + 1); };
  const go = i => { run.idx = i; setIdx(i); setPal(false); };
  const confirm = () => ask('Submit the test?', `Answered ${answered} of ${n}. Unanswered ${n - answered}. Marked for review ${markedN}. You cannot change answers after submitting.`, 'Submit', submit);
  const leave = () => ask('Leave the test screen?', 'The clock keeps running. You can come back from the Mock tab.', 'Leave', onLeave);
  return <Modal animationType="slide" onRequestClose={leave}><SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 12 }}>
      <Btn small kind="ghost" t="‹ Leave" onPress={leave} />
      <Text style={{ color: c.text, fontWeight: '800', fontSize: 15, ...NUM }}>Question {idx + 1} of {n}</Text>
      <View style={{ backgroundColor: left < 300 ? '#C0392B' : c.pri, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 }}><Text accessibilityLabel={`Time left ${clock(left)}`} style={{ color: '#fff', fontWeight: '800', ...NUM }}>⏱ {clock(left)}</Text></View>
    </View>
    <ScrollView contentContainerStyle={{ padding: 14, paddingBottom: 32 }}>
      <Bar pct={100 * answered / n} color="#3E8E6E" /><P dim t={`${answered} answered · ${markedN} marked for review`} />
      <Card><Text style={{ color: c.text, fontSize: 16, lineHeight: 24 }}>{q.text}</Text></Card>
      {q.opts.map((o, i) => { const L = LET[i], on = ans === L; return <TouchableOpacity key={L} activeOpacity={0.85} onPress={() => pick(L)} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`Option ${L}: ${o}`} style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: on ? '#FDF1DF' : c.cardA, borderWidth: on ? 2 : 1, borderColor: on ? c.pri : c.line, borderRadius: 16, padding: 12, marginBottom: 8, minHeight: 52 }}>
        <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: on ? c.pri : 'transparent', borderWidth: 1, borderColor: c.pri, alignItems: 'center', justifyContent: 'center', marginRight: 10 }}><Text style={{ color: on ? c.onpri : c.pri, fontWeight: '800' }}>{L}</Text></View>
        <Text style={{ color: c.text, flex: 1, fontSize: 15, lineHeight: 21 }}>{o}</Text></TouchableOpacity>; })}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 4 }}>
        <Btn small kind="ghost" t="‹ Previous" onPress={() => idx > 0 && go(idx - 1)} />
        <Btn small kind="ghost" t={marked ? '★ Marked' : '☆ Mark for review'} onPress={() => { run.marked[q.id] = !marked; bump(x => x + 1); }} />
        <Btn small kind="ghost" t="Clear answer" onPress={() => { delete run.answers[q.id]; bump(x => x + 1); }} />
        <Btn small t="Next ›" onPress={() => idx < n - 1 && go(idx + 1)} /></View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 8 }}><Btn small kind="ghost" t={pal ? 'Hide question list' : 'Question list'} onPress={() => setPal(!pal)} /><Btn t={busy ? 'Submitting…' : 'Submit test'} onPress={busy ? undefined : confirm} /></View>
      {pal && <Card><P dim t="Filled = answered · Amber = marked for review · Outline = not answered" /><View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{run.questions.map((x, i) => { const a = run.answers[x.id], m = run.marked[x.id]; return <TouchableOpacity key={x.id} onPress={() => go(i)} accessibilityRole="button" accessibilityLabel={`Question ${i + 1}${a ? ', answered' : ''}${m ? ', marked' : ''}`} style={{ width: 42, height: 42, borderRadius: 12, margin: 3, alignItems: 'center', justifyContent: 'center', backgroundColor: m ? '#F2B05E' : a ? c.pri : 'transparent', borderWidth: i === idx ? 3 : 1, borderColor: i === idx ? c.text : c.line }}><Text style={{ color: m ? '#231F1B' : a ? c.onpri : c.text, fontWeight: '700', ...NUM }}>{i + 1}</Text></TouchableOpacity>; })}</View></Card>}
    </ScrollView></SafeAreaView></Modal>;
}

function QForm({ init, onSave, onCancel, busy }) {
  const [f, setF] = useState({ text: '', opts: ['', '', '', ''], answer: '', subject: '', topic: '', source: '', explanation: '', ...(init || {}) });
  const set = (k, v) => setF({ ...f, [k]: v }), setO = (i, v) => setF({ ...f, opts: f.opts.map((o, j) => j === i ? v : o) });
  return <Card><H t={init && init.id ? 'Edit question' : 'Add a question'} />
    <In placeholder="Question" multiline value={f.text} onChangeText={v => set('text', v)} style={{ minHeight: 90, textAlignVertical: 'top' }} />
    {LET.map((L, i) => <In key={L} placeholder={`Option ${L}`} value={f.opts[i]} onChangeText={v => setO(i, v)} />)}
    <P dim t="Correct answer" /><Chips list={LET.map(L => [L, L])} sel={k => f.answer === k} onTap={k => set('answer', k)} />
    <In placeholder="Subject (for example Polity)" value={f.subject} onChangeText={v => set('subject', v)} />
    <In placeholder="Topic (optional)" value={f.topic} onChangeText={v => set('topic', v)} />
    <In placeholder="Source (for example UPSC Prelims 2022)" value={f.source} onChangeText={v => set('source', v)} />
    <In placeholder="Explanation (optional)" multiline value={f.explanation} onChangeText={v => set('explanation', v)} style={{ minHeight: 60, textAlignVertical: 'top' }} />
    <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}><Btn t={busy ? 'Saving…' : 'Save'} onPress={busy ? undefined : () => onSave(f)} /><Btn kind="ghost" t="Cancel" onPress={onCancel} /></View></Card>;
}

function EvaluatorBox({ onClose }) {
  const c = useC(), ref = useRef(null), [loading, setLoading] = useState(true), [err, setErr] = useState(false), [canBack, setCanBack] = useState(false), [k, setK] = useState(0);
  useEffect(() => { // the phone's Back button goes back inside the site first, then closes the evaluator
    const h = BackHandler.addEventListener('hardwareBackPress', () => { if (canBack && ref.current) ref.current.goBack(); else onClose(); return true; });
    return () => h.remove();
  }, [canBack]);
  const reload = () => { setErr(false); setLoading(true); setK(k + 1); };
  return <Modal animationType="slide" onRequestClose={onClose}><SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', padding: 10 }}>
      <Btn small kind="ghost" t="✕ Close" onPress={onClose} /><Text accessibilityRole="header" style={{ flex: 1, textAlign: 'center', color: c.soft, fontFamily: SERIF, fontWeight: '800', letterSpacing: 1 }}>SANKALP AI</Text>
      <Btn small kind="ghost" t="↻" onPress={reload} /><Btn small kind="ghost" t="Browser" onPress={() => Linking.openURL(EVAL_URL)} /></View>
    {!WebViewC ? <ScrollView contentContainerStyle={{ padding: 16 }}><Card><H t="Open in your browser" /><P dim t="To use the evaluator inside the app, install one extra package: run  npx expo install react-native-webview  in the mobile folder, then restart the app. Until then you can open it in your browser." /><Btn t="Open SANKALP AI" onPress={() => Linking.openURL(EVAL_URL)} /></Card></ScrollView>
      : err ? <ScrollView contentContainerStyle={{ padding: 16 }}><Card accent="#C0392B"><H t="Could not load SANKALP AI" /><P dim t="Check your internet connection and try again." /><Btn t="Try again" onPress={reload} /><Btn kind="ghost" t="Open in browser" onPress={() => Linking.openURL(EVAL_URL)} /></Card></ScrollView>
      : <View style={{ flex: 1 }}><WebViewC key={k} ref={ref} source={{ uri: EVAL_URL }} javaScriptEnabled domStorageEnabled sharedCookiesEnabled thirdPartyCookiesEnabled allowFileAccess setSupportMultipleWindows={false}
        onLoadStart={() => setLoading(true)} onLoadEnd={() => setLoading(false)} onError={() => setErr(true)} onHttpError={e => { if (e.nativeEvent.statusCode >= 500) setErr(true); }}
        onNavigationStateChange={st => setCanBack(st.canGoBack)}
        onShouldStartLoadWithRequest={r => { if (/^(https?:|about:|blob:|data:)/i.test(r.url)) return true; Linking.openURL(r.url).catch(() => { }); return false; }} />
        {loading && <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' }}><ActivityIndicator size="large" color={c.pri} /></View>}</View>}
  </SafeAreaView></Modal>;
}

function MockBank({ bank, onBack, onImport }) {
  const [items, setItems] = useState(null), [total, setTotal] = useState(0), [src, setSrc] = useState(''), [e, setE] = useState(''), [form, setForm] = useState(null), [busy, setBusy] = useState(false), [b, setB] = useState(bank);
  const page = async (reset, s2) => { try { const off = reset ? 0 : (items || []).length; const j = await api(`/mock/questions?limit=20&offset=${off}&source=${encodeURIComponent(s2)}`); setTotal(j.total); setItems(reset ? j.items : [...(items || []), ...j.items]); } catch (x) { setE(x.message); } };
  const refresh = () => api('/mock/bank').then(setB).catch(() => { });
  useEffect(() => { setItems(null); page(true, src); }, [src]);
  const save = async f => { setBusy(true); setE(''); try { if (form.id) await api('/mock/questions/' + form.id, 'PUT', f); else await api('/mock/questions', 'POST', f); setForm(null); page(true, src); refresh(); } catch (x) { setE(x.message); } setBusy(false); };
  const del = x => ask('Delete this question?', x.text.slice(0, 120), 'Delete', async () => { try { await api('/mock/questions/' + x.id, 'DELETE'); page(true, src); refresh(); } catch (y) { setE(y.message); } });
  const delSrc = () => ask('Remove every question from this source?', `All questions from "${src}" will be removed from your bank. Your past results stay.`, 'Remove', async () => { try { await api('/mock/questions/remove-source', 'POST', { source: src }); setSrc(''); refresh(); } catch (y) { setE(y.message); } });
  return <View><Btn small kind="ghost" t="‹ Back to Mock tests" onPress={onBack} /><H t="Your question bank" />
    <P dim t={b ? `${b.total} of ${b.limit} questions${b.untagged ? ` · ${b.untagged} without a subject (they are not counted in weak-topic tracking)` : ''}` : ''} />
    <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}><Btn small t="Import from a PYQ paper" onPress={onImport} /><Btn small kind="ghost" t="+ Add one question" onPress={() => setForm({})} /></View>
    {b && b.by_source.length > 0 && <><P dim t="Show only" /><Chips list={[['', 'All'], ...b.by_source.map(x => [x.name, `${x.name} (${x.n})`])]} sel={k => src === k} onTap={setSrc} />{src ? <Btn small kind="ghost" t="Remove this source's questions" onPress={delSrc} /> : null}</>}
    <Err e={e} />
    {form && <QForm init={form} busy={busy} onSave={save} onCancel={() => setForm(null)} />}
    {!items ? <ActivityIndicator /> : items.length === 0 ? <Card><P dim t="No questions yet. Import a PYQ paper, or add questions one by one." /></Card> : items.map(x => <Card key={x.id}>
      <P t={x.text.length > 180 ? x.text.slice(0, 177) + '…' : x.text} />
      <P dim t={['Answer ' + x.answer, x.subject, x.topic, x.source].filter(Boolean).join(' · ')} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}><Btn small kind="ghost" t="Edit" onPress={() => setForm(x)} /><Btn small kind="ghost" t="Delete" onPress={() => del(x)} /></View></Card>)}
    {items && items.length < total && <Btn kind="ghost" t={`Show more (${total - items.length} left)`} onPress={() => page(false, src)} />}</View>;
}

function MockImport({ onBack, onDone }) {
  const [f, setF] = useState({ text: '', key: '', source: '', subject: '', topic: '' }), [pv, setPv] = useState(null), [e, setE] = useState(''), [busy, setBusy] = useState(false);
  const set = (k, v) => { setF({ ...f, [k]: v }); setPv(null); };
  const off = PYQ_PAGES && PYQ_PAGES[0] ? PYQ_PAGES[0][1] : UPSC_SITE;
  const preview = async () => { setBusy(true); setE(''); setPv(null); try { setPv(await api('/mock/questions/preview', 'POST', f)); } catch (x) { setE(x.message); } setBusy(false); };
  const save = async () => { setBusy(true); setE(''); try { const j = await api('/mock/questions/import', 'POST', f); notify('Saved', `${j.added} questions added.${j.duplicates ? ` ${j.duplicates} were already in your bank.` : ''}${j.over_limit ? ` ${j.over_limit} did not fit in your bank.` : ''}`); onDone(); } catch (x) { setE(x.message); } setBusy(false); };
  const mono = { fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace', fontSize: 12 };
  return <View><Btn small kind="ghost" t="‹ Back" onPress={onBack} /><H t="Import from a PYQ paper" />
    <Card><P t="How to bring in real PYQs" />
      <P dim t="1. Open an official UPSC question paper and its answer key (button below)." /><P dim t="2. Copy the questions from the PDF and paste them in the first box. Paste the answer key in the second box (for example: 1 C  2 B  3 A ...)." /><P dim t="3. Tap Preview, check the sample questions against the paper, then save." />
      <Btn small kind="ghost" t="Open the official UPSC question papers" onPress={() => Linking.openURL(off)} />
      <P dim t="Questions can also be written like this, with the answer on its own line:" /><Text style={{ ...mono, color: '#7A6F66' }}>{'Q: Which article ... ?\nA) option\nB) option\nC) option\nD) option\nAns: B\nSubject: Polity\nTopic: Parliament'}</Text></Card>
    <In placeholder="Source label (for example UPSC Prelims 2022 GS-I)" value={f.source} onChangeText={v => set('source', v)} />
    <In placeholder="Subject for all of these (optional)" value={f.subject} onChangeText={v => set('subject', v)} />
    <In placeholder="Topic for all of these (optional)" value={f.topic} onChangeText={v => set('topic', v)} />
    <In placeholder="Paste the questions here" multiline value={f.text} onChangeText={v => set('text', v)} style={{ minHeight: 160, textAlignVertical: 'top' }} />
    <In placeholder="Paste the answer key here (if the answers are not in the text)" multiline value={f.key} onChangeText={v => set('key', v)} style={{ minHeight: 70, textAlignVertical: 'top' }} />
    <Err e={e} />
    <Btn t={busy ? 'Reading…' : 'Preview'} onPress={busy || !f.text.trim() ? undefined : preview} />
    {pv && <Card accent={pv.ready ? '#3E8E6E' : '#C0392B'}><P t={`Found ${pv.found} questions · ${pv.ready} ready to save`} />
      {pv.skipped_total > 0 && <><P dim t={`${pv.skipped_total} skipped:`} />{pv.skipped.map((x, i) => <P key={i} dim t={`• Question ${x.n}: ${x.reason}`} />)}</>}
      {pv.sample.map((x, i) => <View key={i} style={{ marginTop: 8 }}><P t={x.text.length > 160 ? x.text.slice(0, 157) + '…' : x.text} /><P dim t={`A) ${x.opts[0]} · B) ${x.opts[1]} · C) ${x.opts[2]} · D) ${x.opts[3]}`} /><P dim t={`Answer: ${x.answer}${x.subject ? ' · ' + x.subject : ''}`} /></View>)}
      <P dim t="Check these samples against the paper before you save." />{pv.ready > 0 && <Btn t={busy ? 'Saving…' : `Save ${pv.ready} questions`} onPress={busy ? undefined : save} />}</Card>}</View>;
}

function MockResult({ data, onBack }) {
  const c = useC(), r = data.result, [f, setF] = useState('all');
  const pct = r.max_score ? Math.round(100 * Math.max(0, r.score) / r.max_score) : 0;
  const tm = {}; data.review.forEach(x => { if (!x.topic) return; const g = tm[x.topic] = tm[x.topic] || { t: x.topic, n: 0, a: 0, c: 0 }; g.n++; if (x.your) { g.a++; if (x.correct) g.c++; } });
  const topics = Object.values(tm).sort((a, b) => (a.a ? a.c / a.a : 2) - (b.a ? b.c / b.a : 2));
  const list = data.review.filter(x => f === 'all' || (f === 'wrong' && x.correct === false) || (f === 'skipped' && x.your === null) || (f === 'right' && x.correct === true));
  return <View><Btn small kind="ghost" t="‹ Back to Mock tests" onPress={onBack} /><H t="Your result" />
    <Card><P t={r.title} /><Text style={{ color: c.pri, fontSize: 38, fontWeight: '800', ...NUM }}>{r.score}<Text style={{ fontSize: 18, color: c.sub }}> / {r.max_score}</Text></Text><Bar pct={pct} color={okColor(pct)} />
      <P dim t={`${pct}% of the marks · ${r.neg ? `−${Math.round(r.neg * 100) / 100} for each wrong answer` : 'no negative marking'}`} />
      {r.pattern === 'csat' && <P t={pct >= 33 ? '✅ Above the 33% needed to qualify in CSAT' : '⚠️ Below the 33% needed to qualify in CSAT'} />}
      {r.overtime && <P dim t="This test was submitted well after the time was over." />}</Card>
    <View style={{ flexDirection: 'row', marginHorizontal: -4, marginBottom: 10 }}><Stat icon="checkmark-circle-outline" fb="✅" value={`${r.correct}`} label="Right" /><Stat icon="close-circle-outline" fb="❌" value={`${r.wrong}`} label="Wrong" /><Stat icon="play-skip-forward-outline" fb="⏭️" value={`${r.unattempted}`} label="Skipped" /><Stat icon="locate-outline" fb="🎯" value={r.accuracy === null ? '—' : r.accuracy + '%'} label="Accuracy" /></View>
    <P dim t={`Time used: ${clock(r.used_sec)} of ${clock(r.duration_sec)} · You attempted ${r.attempt_rate}% of the questions`} />
    <H t="By subject" /><Card>{r.by_subject.map(s => <View key={s.subject} style={{ marginBottom: 8 }}><P t={`${s.subject}: ${s.correct} right of ${s.attempted} attempted (${s.total} questions)`} /><Bar pct={s.accuracy === null ? 0 : s.accuracy} color={okColor(s.accuracy)} />
      <P dim t={s.accuracy === null ? 'Not attempted' : s.accuracy + '% accuracy' + (s.accuracy < 60 && s.attempted >= 3 ? ' · needs work' : '')} /></View>)}
      {r.logged_to && r.logged_to.length > 0 && <P dim t={`Added to your performance: ${r.logged_to.join(', ')}. Weak and strong topics appear once a topic has at least 5 answered questions.`} />}</Card>
    {topics.length > 1 && <><H t="By topic (weakest first)" /><Card>{topics.map(g => { const p = g.a ? Math.round(100 * g.c / g.a) : null; return <View key={g.t} style={{ marginBottom: 8 }}><P t={`${g.t}: ${g.c} right of ${g.a} attempted (${g.n} questions)`} /><Bar pct={p || 0} color={okColor(p)} /></View>; })}</Card></>}
    <H t="Review your answers" /><Chips list={[['all', 'All'], ['wrong', 'Wrong'], ['skipped', 'Skipped'], ['right', 'Right']]} sel={k => f === k} onTap={setF} />
    {list.length === 0 && <P dim t="Nothing here." />}
    {list.map(x => { const i = data.review.indexOf(x); return <Card key={x.id} accent={x.correct === true ? '#3E8E6E' : x.correct === false ? '#C0392B' : '#8A8A8A'}>
      <P t={`Q${i + 1}. ${x.text}`} />
      {x.opts.map((o, k) => { const L = LET[k], right = x.answer === L, mine = x.your === L; return <Text key={L} style={{ color: right ? '#2F7D5B' : mine ? '#C0392B' : c.text, fontWeight: right || mine ? '700' : '400', marginVertical: 2, lineHeight: 20 }}>{right ? '✅ ' : mine ? '❌ ' : '    '}{L}) {o}</Text>; })}
      <P dim t={x.your ? `You chose ${x.your}. Correct answer: ${x.answer}.` : `Skipped. Correct answer: ${x.answer}.`} />
      {x.explanation ? <P t={'💡 ' + x.explanation} /> : null}
      {(x.subject || x.source) ? <P dim t={[x.subject, x.topic, x.source].filter(Boolean).join(' · ')} /> : null}</Card>; })}</View>;
}

function Mock({ onEval }) {
  const [view, setView] = useState('home'), [bank, setBank] = useState(null), [hist, setHist] = useState(null), [e, setE] = useState(''), [busy, setBusy] = useState(false), [run, setRun] = useState(null), [res, setRes] = useState(null), [sets, setSets] = useState(null);
  const [pat, setPat] = useState('gs'), [sub, setSub] = useState(''), [src, setSrc] = useState(''), [count, setCount] = useState('20'), [mins, setMins] = useState('24'), [neg, setNeg] = useState(true);
  const load = useCallback(() => { api('/mock/bank').then(setBank).catch(x => setE(x.message)); api('/mock/tests').then(j => setHist(j.items)).catch(() => { }); api('/mock/sets').then(j => setSets(j.items)).catch(() => { }); }, []);
  useEffect(() => { load(); }, [load]);
  const startSet = async id => { setBusy(true); setE(''); try { const j = await api('/mock/start', 'POST', { set: id }); mockRun = { test: j.test, questions: j.questions, answers: {}, marked: {}, idx: 0, endAt: Date.now() + j.test.duration_sec * 1000 }; setRun(mockRun); } catch (x) { setE(x.message); } setBusy(false); };
  const start = async () => { setBusy(true); setE(''); try { const j = await api('/mock/start', 'POST', { pattern: pat, subject: sub, source: src, count: +count || 20, minutes: +mins || 0, negative: neg }); mockRun = { test: j.test, questions: j.questions, answers: {}, marked: {}, idx: 0, endAt: Date.now() + j.test.duration_sec * 1000 }; setRun(mockRun); if (j.note) notify('Shorter test', j.note); } catch (x) { setE(x.message); } setBusy(false); };
  const finish = async () => { const r = mockRun; if (!r) return true; try { const j = await api(`/mock/tests/${r.test.id}/submit`, 'POST', { answers: r.answers }); mockRun = null; setRun(null); setRes(j); setView('result'); load(); return true; } catch (x) { notify('Could not submit', x.message + ' Your answers are still here: tap Submit again.'); return false; } };
  const open = async id => { try { setRes(await api('/mock/tests/' + id)); setView('result'); } catch (x) { setE(x.message); } };
  if (view === 'bank') return <MockBank bank={bank} onBack={() => { setView('home'); load(); }} onImport={() => setView('import')} />;
  if (view === 'import') return <MockImport onBack={() => setView('bank')} onDone={() => { load(); setView('bank'); }} />;
  if (view === 'result' && res) return <MockResult data={res} onBack={() => { setView('home'); load(); }} />;
  const total = bank ? bank.total : 0;
  return <View>
    {run && <Runner run={run} onFinish={finish} onLeave={() => setRun(null)} />}
    <H t="Mock tests" /><P dim t="Timed practice that follows the real Prelims marking. Start a ready-made subject set, or add real PYQs from the official papers to your own question bank." />
    {mockRun && !run && <Card accent="#E0A030"><P t="⏱ A test is still running" /><P dim t={`${mockRun.test.title}. The clock did not stop.`} /><Btn small t="Resume test" onPress={() => setRun(mockRun)} /></Card>}
    <Card><H t="Answer writing" /><P dim t="Write a Mains answer or essay and get it rated by SANKALP AI." /><Btn kind="ghost" t="✍️ Open the Answer Evaluator" onPress={onEval} /></Card>
    <Card><H t="Ready-made practice sets" />
      <P dim t="One set for each main subject, written from the UPSC syllabus. These are practice questions, not UPSC previous-year questions. If an answer looks wrong to you, check NCERT or a standard book." />
      <P dim t="Marking: +2 for a right answer, −0.67 for a wrong one, 1.2 minutes per question." />
      {!sets ? <ActivityIndicator /> : sets.length === 0 ? <P dim t="No practice sets are installed on this server yet." /> : sets.map(x => { const last = hist && hist.find(h => h.title === x.title); return <View key={x.id} style={{ marginTop: 10 }}>
        <P t={x.title} /><P dim t={`${x.count} questions · ${x.minutes} minutes${last ? ` · last score ${last.score} / ${last.max_score}` : ''}`} />
        <Btn small t={busy ? 'Starting…' : 'Start this set'} onPress={busy ? undefined : () => startSet(x.id)} /></View>; })}
      <Err e={e} /></Card>
    <Card><H t="Choose a test" />
      <Chips list={[['gs', 'Prelims GS-I'], ['csat', 'CSAT'], ['custom', 'Custom']]} sel={k => pat === k} onTap={setPat} />
      {pat === 'gs' && <P dim t="100 questions · 2 hours · +2 for a right answer, −0.67 for a wrong one. If your bank has fewer questions, the test is shorter and the time is scaled to match." />}
      {pat === 'csat' && <P dim t="80 questions · 2 hours · +2.5 for a right answer, −0.83 for a wrong one. CSAT only qualifies: you need 33% of the marks. With fewer questions in your bank, the test is shorter and the time is scaled to match." />}
      {pat === 'custom' && <><P dim t="You choose the number of questions and the minutes. 1 mark each." /><View style={{ flexDirection: 'row' }}><View style={{ flex: 1, marginRight: 6 }}><P dim t="Questions" /><In keyboardType="numeric" value={count} onChangeText={setCount} /></View><View style={{ flex: 1 }}><P dim t="Minutes" /><In keyboardType="numeric" value={mins} onChangeText={setMins} /></View></View></>}
      <Chips list={[['y', 'Negative marking on'], ['n', 'Negative marking off']]} sel={k => (k === 'y') === neg} onTap={k => setNeg(k === 'y')} />
      {bank && bank.by_subject.length > 0 && <><P dim t="Only these subjects" /><Chips list={[['', 'All'], ...bank.by_subject.map(x => [x.name, `${x.name} (${x.n})`])]} sel={k => sub === k} onTap={setSub} /></>}
      {bank && bank.by_source.length > 0 && <><P dim t="Only this paper or source" /><Chips list={[['', 'All'], ...bank.by_source.map(x => [x.name, `${x.name} (${x.n})`])]} sel={k => src === k} onTap={setSrc} /></>}
      <Err e={e} />{total < 5 ? <P dim t="Add at least 5 questions to start. Use Import to paste questions from an official PYQ paper." /> : null}
      <Btn t={busy ? 'Starting…' : 'Start test'} onPress={busy || total < 5 ? undefined : start} /></Card>
    <Card><H t="Your question bank" /><P t={bank ? `${bank.total} questions${bank.untagged ? ` · ${bank.untagged} without a subject` : ''}` : 'Loading…'} /><P dim t="Questions that have a subject feed your weak-topic tracking after every test." />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}><Btn small t="Import from a PYQ paper" onPress={() => setView('import')} /><Btn small kind="ghost" t="Manage questions" onPress={() => setView('bank')} /></View></Card>
    <H t="Your results" />
    {!hist ? <ActivityIndicator /> : hist.length === 0 ? <Card><P dim t="No mock tests yet. Your scores will appear here after your first test." /></Card> : hist.map(h => { const p = h.max_score ? Math.round(100 * Math.max(0, h.score) / h.max_score) : 0; return <TouchableOpacity key={h.id} activeOpacity={0.85} onPress={() => open(h.id)} accessibilityRole="button" accessibilityLabel={`Open result: ${h.title}`}><Card>
      <P t={h.title} /><P dim t={`${new Date(h.finished_at).toLocaleDateString()} · ${h.score} / ${h.max_score} marks · ${h.correct} right, ${h.wrong} wrong, ${h.unattempted} skipped`} /><Bar pct={p} color={okColor(p)} /></Card></TouchableOpacity>; })}
  </View>;
}

function Account({ me, hasPk, onEdit, onPk, onLegal, onLogout, onLogoutAll, onDelete }) {
  const { mode, setMode } = useContext(ThemeCtx), c = useC(), nm = (me && me.name) || '', em = (me && me.email) || '', ini = (nm || em || '?').trim().charAt(0).toUpperCase();
  return <View><H t="My account" />
    <Card><View style={{ flexDirection: 'row', alignItems: 'center' }}>
      <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: c.pri, alignItems: 'center', justifyContent: 'center', marginRight: 14 }}><Text style={{ color: c.onpri, fontSize: 24, fontWeight: '800' }}>{ini}</Text></View>
      <View style={{ flex: 1 }}><Text style={{ color: c.text, fontSize: 18, fontWeight: '700' }}>{nm || 'Student'}</Text><Text style={{ color: c.sub }}>{em}</Text></View></View></Card>
    <H t="Appearance" /><Card><P dim t="Choose how SANKALP looks. Auto follows your phone." /><View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{[['light', '☀️ Dawn'], ['dark', '🌙 Dusk'], ['system', '📱 Auto']].map(([m, l]) => <Btn key={m} small kind={mode === m ? undefined : 'ghost'} t={l} onPress={() => setMode(m)} />)}</View></Card>
    <H t="Profile" /><Card><Btn kind="ghost" t="Edit profile and subjects" onPress={onEdit} />
      <P dim t={hasPk ? 'Your recovery passkey is set.' : 'No recovery passkey yet. Without it, a forgotten password cannot be reset.'} />
      <Btn kind="ghost" t={hasPk ? 'Change recovery passkey' : 'Set recovery passkey'} onPress={onPk} /></Card>
    <H t="Privacy and terms" /><Card><Btn kind="ghost" t="Privacy Policy" onPress={() => onLegal('privacy')} /><Btn kind="ghost" t="Terms and Conditions" onPress={() => onLegal('terms')} /></Card>
    <H t="Sign out" /><Card><Btn kind="ghost" t="Log out" onPress={onLogout} /><Btn kind="ghost" t="Log out of all devices" onPress={onLogoutAll} /></Card>
    <H t="Danger zone" /><Card accent="#C0392B"><P dim t="Deleting your account removes your login and all your study data. This cannot be undone." /><Btn kind="ghost" t="Delete my account" onPress={onDelete} /></Card>
  </View>;
}

function AppInner() {
  const c = useC(), dark = useDark(), { setMode: setThemeMode } = useContext(ThemeCtx), [ready, setReady] = useState(false), [authed, setAuthed] = useState(false), [topics, setTopics] = useState([]), [profile, setProfile] = useState(undefined), [hasPk, setHasPk] = useState(true), [pkOpen, setPkOpen] = useState(false), [legal, setLegal] = useState(null), [evalOpen, setEvalOpen] = useState(false), [delOpen, setDelOpen] = useState(false), [tab, setTab] = useState('Home'), [from, setFrom] = useState('Home'), [me, setMe] = useState(null), [chat, setChat] = useState(false), [edit, setEdit] = useState(false);
  const reloadTopics = async () => { try { setTopics((await api('/topics')).topics); } catch { } };
  const boot = async () => { try { const j = await api('/topics'); setTopics(j.topics); setProfile((await api('/profile')).profile); setAuthed(true); api('/auth/passkey').then(r => setHasPk(r.has_passkey)).catch(() => { }); api('/me').then(setMe).catch(() => { }); } catch { setAuthed(false); } setReady(true); };
  useEffect(() => { AsyncStorage.getItem('tok').then(t => { token = t; boot(); }); }, []);
  if (!ready) return <View style={{ flex: 1, justifyContent: 'center' }}><ActivityIndicator color={c.pri} /></View>;
  const logout = async () => { token = null; chatLog = []; convId = null; await AsyncStorage.removeItem('tok'); setChat(false); setProfile(undefined); setMe(null); setTab('Home'); setAuthed(false); };
  const logoutAll = () => Alert.alert('Log out of all devices?', 'Every phone signed in to your account will need to log in again.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Log out everywhere', onPress: async () => { try { await api('/auth/logout-all', 'POST', {}); } catch { } logout(); } }]);
  const wrap = ch => <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}><StatusBar barStyle={dark ? 'light-content' : 'dark-content'} /><Backdrop />{ch}</SafeAreaView>;
  if (!authed) return wrap(<Auth onDone={boot} />);
  if (!profile || edit) return wrap(<Setup topics={topics} reloadTopics={reloadTopics} existing={profile} onDone={async () => { setProfile((await api('/profile')).profile); setEdit(false); }} />);
  const NAV = [['Home', 'Home', 'home-outline', 'home', '🏠'], ['Plan', 'Study plan', 'calendar-outline', 'calendar', '📅'], ['News', 'Current affairs', 'newspaper-outline', 'newspaper', '📰'], ['Syllabus', 'Syllabus', 'book-outline', 'book', '📖'], ['Mock', 'Mock tests', 'trending-up-outline', 'trending-up', '📝'], ['Notes', 'Notes', 'library-outline', 'library', '🔖'], ['Insights', 'Progress', 'stats-chart-outline', 'stats-chart', '📊']];
  const SHORT = { Home: 'Home', Plan: 'Plan', News: 'News', Syllabus: 'Syllabus', Mock: 'Mock', Notes: 'Notes', Insights: 'Progress' };
  const isNav = k => NAV.some(n => n[0] === k), TITLES = { Plan: 'Study plan', News: 'Current affairs', Syllabus: 'Syllabus', Account: 'My account' };
  const goTo = t => { if (!isNav(t) && isNav(tab)) setFrom(tab); setTab(t); };
  const Screen = { Home: <Home go={goTo} profile={profile} noPk={!hasPk} onPk={() => setPkOpen(true)} onEval={() => setEvalOpen(true)} onChat={() => setChat(true)} />, Plan: <Plan go={goTo} topics={topics} reloadTopics={reloadTopics} />, News: <News />, Syllabus: <Syllabus />, Mock: <Mock onEval={() => setEvalOpen(true)} />, Notes: <Notes />, Insights: <Insights />, Account: <Account me={me} hasPk={hasPk} onEdit={() => setEdit(true)} onPk={() => setPkOpen(true)} onLegal={setLegal} onLogout={logout} onLogoutAll={logoutAll} onDelete={() => setDelOpen(true)} /> }[tab];
  const ini = ((me && (me.name || me.email)) || '?').trim().charAt(0).toUpperCase();
  return wrap(<View style={{ flex: 1 }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 12, paddingBottom: 6 }}>
      {isNav(tab) ? <View style={{ flexDirection: 'row', alignItems: 'center' }}><Mark size={32} /><View style={{ marginLeft: 10 }}><Text style={{ color: c.text, fontSize: 14, fontFamily: SERIF, fontWeight: '700', letterSpacing: 1.5 }}>Sankalp</Text><Text style={{ color: c.sub, fontSize: 8.5, letterSpacing: 1.6, marginTop: 1 }}>YOUR UPSC COMPANION</Text></View></View>
        : <View style={{ flexDirection: 'row', alignItems: 'center', flexShrink: 1 }}><Btn small kind="ghost" t="‹ Back" onPress={() => setTab(from)} /><Text numberOfLines={1} style={{ color: c.text, fontSize: 15, fontFamily: SERIF, fontWeight: '700', marginLeft: 8 }}>{TITLES[tab] || tab}</Text></View>}
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel={dark ? 'Switch to light theme' : 'Switch to dark theme'} onPress={() => setThemeMode(dark ? 'light' : 'dark')} style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: c.cardA, borderWidth: 1, borderColor: c.line, alignItems: 'center', justifyContent: 'center', marginRight: 8 }}><Icon n={dark ? 'sunny-outline' : 'moon-outline'} fb={dark ? '☀️' : '🌙'} size={15} color={c.pri} /></TouchableOpacity>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel="Open my account" onPress={() => goTo('Account')} style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: '#FDF4E6', borderWidth: 1, borderColor: '#E5D5BE', alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: c.soft, fontSize: 12, fontWeight: '700' }}>{ini}</Text></TouchableOpacity></View></View>
    <ScrollView key={tab} contentContainerStyle={{ padding: 16, paddingTop: 8, paddingBottom: 96 }}>{Screen}</ScrollView>
    <View style={{ flexDirection: 'row', backgroundColor: dark ? 'rgba(34,29,24,0.96)' : 'rgba(255,253,249,0.96)', borderTopWidth: 1, borderColor: c.line, paddingBottom: 6, paddingTop: 2 }}>{NAV.map(([k, label, ic, icOn, fb]) => { const on = tab === k; return <TouchableOpacity key={k} accessibilityRole="tab" accessibilityLabel={label} accessibilityState={{ selected: on }} style={{ flex: 1, alignItems: 'center', paddingVertical: 8, minHeight: 52 }} onPress={() => setTab(k)}><Icon n={on ? icOn : ic} fb={fb} size={19} color={on ? c.pri : c.sub} /><Text numberOfLines={1} style={{ color: on ? c.soft : c.sub, fontSize: 9, fontWeight: on ? '700' : '500', marginTop: 3 }}>{SHORT[k]}</Text></TouchableOpacity>; })}</View>
    <Bubble onPress={() => setChat(true)} />{chat && <Chat onClose={() => setChat(false)} />}{evalOpen && <EvaluatorBox onClose={() => setEvalOpen(false)} />}{legal && <LegalBox kind={legal} onClose={() => setLegal(null)} />}{delOpen && <DeleteBox onClose={() => setDelOpen(false)} onDeleted={async () => { setDelOpen(false); await logout(); Alert.alert('Account deleted', 'Your account and study data were removed.'); }} />}{pkOpen && <PasskeyBox onClose={() => setPkOpen(false)} onSaved={() => { setHasPk(true); setPkOpen(false); Alert.alert('Saved', 'Your recovery passkey is set. Remember it.'); }} />}</View>);
}

export default function App() {
  const sys = useColorScheme(), [mode, setModeS] = useState('light'); // dawn light matches image_607a47; Account > Appearance can switch it
  useEffect(() => { AsyncStorage.getItem('theme').then(m => { if (m === 'light' || m === 'dark' || m === 'system') setModeS(m); }).catch(() => { }); }, []);
  const setMode = m => { setModeS(m); AsyncStorage.setItem('theme', m).catch(() => { }); };
  return <ThemeCtx.Provider value={{ mode, setMode, dark: mode === 'system' ? sys === 'dark' : mode === 'dark' }}><AppInner /></ThemeCtx.Provider>;
}