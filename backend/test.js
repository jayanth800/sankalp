// End-to-end test of the real workflow. Run: npm test
const http=require('http');let lastBody;
const ago=h=>new Date(Date.now()-h*36e5).toUTCString();
const RSS=`<rss><channel><item><title>RBI holds repo rate - The Hindu</title><link>https://news.google.com/rss/articles/a1</link><pubDate>${ago(1)}</pubDate><source url="https://www.thehindu.com">The Hindu</source><description>&lt;p&gt;RBI kept the repo rate unchanged at its latest policy meeting.&lt;/p&gt;</description></item><item><title>RBI holds repo rate - The Hindu</title><link>https://news.google.com/rss/articles/a1</link><pubDate>${ago(1)}</pubDate><source url="https://www.thehindu.com">The Hindu</source></item><item><title>ISRO &amp; partners launch satellite - PIB</title><link>https://news.google.com/rss/articles/b2</link><pubDate>${ago(2)}</pubDate><source url="https://pib.gov.in">PIB</source></item><item><title>Twenty day old story - X</title><link>https://news.google.com/rss/articles/c3</link><pubDate>${ago(480)}</pubDate><source url="https://x.com">X</source></item></channel></rss>`;
const mock=http.createServer((q,s)=>{let d='';q.on('data',c=>d+=c);q.on('end',()=>{if(q.url.startsWith('/rss')){s.setHeader('Content-Type','application/rss+xml');return s.end(RSS)}lastBody=JSON.parse(d);s.setHeader('Content-Type','application/json');s.end(JSON.stringify({conversation_id:'c1',success:true,isError:false,requiresRetrieval:true,answer:'ok answer',sources:[{name:'x.com',title:'X',url:'https://x.com'}],retrievedAt:'now',disagreement:null}))})}).listen(0,()=>{process.env.CHATBOT_URL='http://localhost:'+mock.address().port;process.env.NEWS_RSS_BASE='http://localhost:'+mock.address().port+'/rss';start()});
function start(){process.env.DB_FILE=':memory:';process.env.AUTH_SECRET='test-secret';
const app=require('./server');const srv=app.listen(0,async()=>{const B='http://localhost:'+srv.address().port+'/api';let tok;
const call=async(p,m='GET',b)=>{const r=await fetch(B+p,{method:m,headers:{'Content-Type':'application/json',Authorization:'Bearer '+tok},body:b&&JSON.stringify(b)});return{s:r.status,j:await r.json()}};
const ok=(n,c)=>{console.log((c?'PASS ':'FAIL ')+n);if(!c)process.exitCode=1};
const mc=async(p,m='GET',b,tk)=>{const r=await fetch(B+p,{method:m,headers:{'Content-Type':'application/json',Authorization:'Bearer '+(tk||tok),'X-Forwarded-For':'10.9.9.9'},body:b&&JSON.stringify(b)});return{s:r.status,j:await r.json()}};
const reg=(email,extra={})=>fetch(B+'/auth/register',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,password:'password1',name:'T',...extra})}).then(async r=>({s:r.status,j:await r.json()}));
ok('register needs a recovery passkey',(await reg('x@y.com')).s===400&&(await reg('x@y.com',{passkey:'abc'})).s===400);
tok=(await reg('a@b.com',{passkey:'My-Secret-Key'})).j.token;
ok('unauthorized blocked',(await fetch(B+'/progress')).status===401);
{const me=(await call('/me')).j;ok('account details: name and email only, no secrets',me.email==='a@b.com'&&me.name==='T'&&me.has_passkey===true&&Object.keys(me).sort().join()==='email,has_passkey,name');ok('account details need login',(await fetch(B+'/me')).status===401)}
ok('no fake progress',(await call('/progress')).j.overall===null);
ok('no built-in topics: list starts empty',(await call('/topics')).j.topics.length===0);
await call('/profile','PUT',{hours:3,level:'Beginner',subjects:[]});
const p0=(await call('/study-plan','POST',{})).j.tasks;ok('empty topic list -> plan has only current affairs',p0.length===1&&p0[0].kind==='current_affairs');
await call('/topics','POST',{subject:'Polity'});await call('/topics','POST',{subject:'History',name:'Ancient India'});await call('/topics','POST',{subject:'polity'});
const tp=(await call('/topics')).j.topics;ok('student adds own subjects/topics, duplicates ignored (case-insensitive)',tp.length===2&&tp.some(x=>x.label==='Ancient India'));
ok('empty subject rejected',(await call('/topics','POST',{subject:'  '})).s===400);
const plan=(await call('/study-plan','POST',{})).j.tasks;ok('plan covers the student\'s subjects + current affairs',new Set(plan.filter(x=>x.subject).map(x=>x.subject)).size===2&&plan.some(x=>x.kind==='current_affairs'));
const added=(await call('/study-task','POST',{subject:'Maths',minutes:20})).j.tasks.find(x=>x.subject==='Maths');
ok('subject typed in Plan becomes a task (no topic needed), target saved',!!added&&added.target_minutes===20&&!added.topic&&added.reason==='Added by you');
ok('added subject joins the student\'s list',(await call('/topics')).j.topics.some(x=>x.subject==='Maths'));
ok('bad target rejected',(await call('/study-task','POST',{subject:'X',minutes:0})).s===400);
// timer: start with own target, pause, resume, complete
const st=(await call('/study-task/'+added.id,'PUT',{status:'in_progress',target_minutes:1})).j.task;ok('start sets target and runs timer',st.status==='in_progress'&&st.target_minutes===1&&typeof st.live_elapsed==='number');
const ps=(await call('/study-task/'+added.id,'PUT',{status:'paused'})).j.task;ok('pause stops timer',ps.status==='paused'&&ps.run_started===null);
await call('/study-task/'+added.id,'PUT',{status:'in_progress'});const dn=(await call('/study-task/'+added.id,'PUT',{status:'completed'})).j.task;
ok('complete records minutes actually read',dn.status==='completed'&&dn.actual_minutes>=1);
ok('completed task cannot be restarted',(await call('/study-task/'+added.id,'PUT',{status:'in_progress'})).s===400);
const wk=(await call('/week')).j;ok('week shows target vs actual',wk.target_min>0&&wk.targets_met===1);
const noTimer=plan.find(x=>x.kind==='study');await call('/study-task/'+noTimer.id,'PUT',{status:'completed'});
ok('completed without timer counts 0 minutes read',(await call('/study-plan')).j.tasks.find(x=>x.id===noTimer.id).actual_minutes===0);
const t=plan.find(x=>x.topic_id&&x.id!==noTimer.id&&x.kind==='study')||noTimer;
ok('progress computed',(await call('/progress')).j.overall>0);
await call('/practice','POST',{topic_id:noTimer.topic_id,correct:2,total:10});
ok('weak topic detected',(await call('/weak-topics')).j.weak.some(w=>w.id===noTimer.topic_id));
ok('recommendation made',(await call('/recommendations')).j.items.some(x=>x.includes(noTimer.topic||noTimer.subject)));
const p2=(await call('/study-plan','POST',{date:new Date(Date.now()+864e5).toISOString().slice(0,10)})).j.tasks;
ok('weak topic re-planned as revision',p2.some(x=>x.topic_id===noTimer.topic_id&&x.kind==='revision'));
// students only see their own topics
const tok1=tok;tok=(await reg('c@d.com',{passkey:'another-key'})).j.token;ok('other students never see my topics',(await call('/topics')).j.topics.length===0);
ok('cannot log practice on someone else\'s topic',(await call('/practice','POST',{topic_id:noTimer.topic_id,correct:1,total:5})).s===400);tok=tok1;
// deleting a topic keeps past sessions
const del=(await call('/topics/'+noTimer.topic_id,'DELETE')).j.topics;ok('topic can be removed, history kept',!del.some(x=>x.id===noTimer.topic_id)&&(await call('/study-plan')).j.tasks.some(x=>x.id===noTimer.id&&x.subject===noTimer.subject));
const cl=(await call('/topics/clear','POST',{})).j;ok('remove-all clears the subject list and keeps history',cl.topics.length===0&&(await call('/topics')).j.topics.length===0&&(await call('/study-plan')).j.tasks.length>0);
// ---- production checks: ownership, revocable sessions, validation, delete account, errors ----
const tokA=tok;const as=async(tk,fn)=>{const keep=tok;tok=tk;try{return await fn()}finally{tok=keep}};
const mine=(await call('/study-task','POST',{subject:'OwnerOnly',minutes:10})).j.tasks.find(x=>x.subject==='OwnerOnly');
const tokC=(await reg('own@c.com',{passkey:'own-pass-key'})).j.token;
ok('another student cannot change my task',(await as(tokC,()=>call('/study-task/'+mine.id,'PUT',{status:'completed'}))).s===404);
ok('another student cannot delete or move my task',(await as(tokC,()=>call('/study-task/'+mine.id,'DELETE'))).j.deleted===0&&(await as(tokC,()=>call('/task/'+mine.id+'/reschedule','POST',{}))).j.moved===0&&(await call('/study-plan')).j.tasks.some(x=>x.id===mine.id));
const tokD=(await reg('d@d.com',{passkey:'d-pass-key'})).j.token;
ok('session works before logout-all',(await as(tokD,()=>call('/progress'))).s===200);
await as(tokD,()=>call('/auth/logout-all','POST',{}));
ok('log out everywhere makes the old token useless',(await as(tokD,()=>call('/progress'))).s===401);
const tokE=(await reg('e@e.com',{passkey:'e-pass-key'})).j.token;
await fetch(B+'/auth/forgot',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:'e@e.com',passkey:'e-pass-key',new_password:'brand-new-pw1'})});
ok('password reset signs out old sessions',(await as(tokE,()=>call('/progress'))).s===401);
ok('password longer than 72 characters refused',(await reg('long@pw.com',{passkey:'long-pass-key',password:'x'.repeat(73)})).s===400);
ok('very long email refused',(await reg('a'.repeat(250)+'@x.com',{passkey:'long-pass-key'})).s===400);
ok('bad profile values refused',(await call('/profile','PUT',{hours:3,target_year:1900})).s===400&&(await call('/profile','PUT',{hours:3,exam_date:'tomorrow'})).s===400);
const pf=(await call('/profile','PUT',{hours:3,level:'Wizard',subjects:['ok',5,{x:1},'  '],weak_topics:'nope'})).j.profile;
ok('profile input is cleaned (unknown level, non-text items dropped)',pf.level==='Beginner'&&JSON.stringify(pf.subjects)==='["ok"]');
const u404=await fetch(B+'/nope');const j404=await u404.json();ok('unknown API address gives a clean 404',u404.status===404&&typeof j404.error==='string'&&!/stack|node_modules|Error:/.test(JSON.stringify(j404)));
// delete account
const tokF=(await reg('f@f.com',{passkey:'f-pass-key'})).j.token;const fid=app.db.prepare("SELECT id FROM users WHERE email='f@f.com'").get().id;
await as(tokF,()=>call('/profile','PUT',{hours:2}));await as(tokF,()=>call('/study-task','POST',{subject:'Gone',minutes:5}));await mc('/mock/questions','POST',{text:'Delete me question?',opts:['a','b','c','d'],answer:'A'},tokF);
const rowsOf=id=>['profiles','topics','tasks','attempts','mock_questions','mock_tests'].reduce((a,tb)=>a+app.db.prepare('SELECT COUNT(*) n FROM '+tb+' WHERE user_id=?').get(id).n,0);
const before=rowsOf(fid),aBefore=(await call('/study-plan')).j.tasks.length;
ok('delete needs the word DELETE',(await as(tokF,()=>call('/account/delete','POST',{password:'password1'}))).s===400&&before>0);
ok('delete needs the right password',(await as(tokF,()=>call('/account/delete','POST',{password:'wrong-pass',confirm:'DELETE'}))).s===401&&rowsOf(fid)===before);
ok('delete account reports success',(await as(tokF,()=>call('/account/delete','POST',{password:'password1',confirm:'DELETE'}))).j.ok===true);
ok('deleted account: data gone, login and old token refused',rowsOf(fid)===0&&!app.db.prepare('SELECT 1 FROM users WHERE id=?').get(fid)&&(await as(tokF,()=>call('/progress'))).s===401&&(await fetch(B+'/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:'f@f.com',password:'password1'})})).status===401);
ok('deleting one account leaves other students untouched',(await call('/study-plan')).j.tasks.length===aBefore);
// anonymous counters
const ev=Object.fromEntries(app.db.prepare('SELECT name,SUM(n) n FROM events GROUP BY name').all().map(r=>[r.name,r.n]));
ok('anonymous counters recorded (and hold no user data)',ev.register>=3&&ev.plan_created>=1&&ev.session_completed>=1&&app.db.prepare('PRAGMA table_info(events)').all().map(c=>c.name).join()==='day,name,n');
// ---- mock tests ----
{const fmtA='Q: Which article of the Constitution guarantees equality before the law?\nA) Article 12\nB) Article 14\nC) Article 19\nD) Article 21\nAns: B\nSubject: Polity\nTopic: Fundamental Rights\nExp: Article 14 guarantees equality before the law.\n\nQ: The Reserve Bank of India was set up in which year?\n(a) 1925 (b) 1935 (c) 1947 (d) 1950\nAns: B\nSubject: Economy\n';
 const fmtB='1. Consider the following statements:\n1. The Preamble is a part of the Constitution.\n2. The Preamble can be amended.\nWhich of the statements given above is/are correct?\n(a) 1 only\n(b) 2 only\n(c) Both 1 and 2\n(d) Neither 1 nor 2\n2. Who is the constitutional head of a State?\n(a) Chief Minister\n(b) Governor\n(c) Speaker\n(d) Chief Justice\n3. Which body conducts the Civil Services Preliminary Examination?\n(a) UPSC\n(b) SSC\n(c) NITI Aayog\n(d) Finance Commission\n';
 const pv=(await mc('/mock/questions/preview','POST',{text:fmtA,source:'Test paper'})).j;
 ok('preview reads the simple Q:/Ans: format',pv.found===2&&pv.ready===2&&pv.sample[0].answer==='B'&&pv.sample[0].subject==='Polity'&&pv.sample[1].opts[1]==='1935');
 const pvB=(await mc('/mock/questions/preview','POST',{text:fmtB,key:'Answer key: 1 C 2 B 3 A'})).j;
 ok('preview reads a numbered UPSC-style paper; numbered statements stay inside their question',pvB.found===3&&pvB.ready===3&&/Preamble/.test(pvB.sample[0].text)&&pvB.sample[0].answer==='C'&&pvB.sample[1].answer==='B'&&pvB.sample[1].opts[1]==='Governor');
 const noKey=(await mc('/mock/questions/preview','POST',{text:fmtB,key:'1 C'})).j;
 ok('questions with no answer in the key are skipped, with a reason',noKey.ready===1&&noKey.skipped_total===2&&/answer/i.test(noKey.skipped[0].reason));
 const pg=(await mc('/mock/questions/preview','POST',{text:'Test Booklet Series A\n1. Which river is the longest in India?\n(a) Ganga (b) Yamuna\n(c) Godavari (d) Indus\n-3-\n2. A question that runs over a page?\n(a) one (b) two (c) three\n(d) four\nPage 4 of 40\n',key:'1 A 2 D'})).j;
 ok('page numbers and booklet headers pasted from a PDF are ignored',pg.ready===2&&pg.sample[0].opts[3]==='Indus'&&pg.sample[1].opts[3]==='four');
 ok('with too few questions a test cannot start',(await mc('/mock/start','POST',{pattern:'custom',count:5})).s===400);
 const im1=(await mc('/mock/questions/import','POST',{text:fmtA,source:'Test paper'})).j,im2=(await mc('/mock/questions/import','POST',{text:fmtB,key:'1 C 2 B 3 A',source:'Test paper',subject:'Polity'})).j;
 ok('import saves the questions',im1.added===2&&im2.added===3);
 ok('importing the same questions again adds no duplicates',(await mc('/mock/questions/import','POST',{text:fmtA,source:'Test paper'})).j.duplicates===2);
 const bank=(await mc('/mock/bank')).j;ok('bank counts by source and subject',bank.total===5&&bank.by_source[0].n===5&&bank.by_subject.some(x=>x.name==='Polity'&&x.n>=1));
 ok('adding one question needs four options and an answer',(await mc('/mock/questions','POST',{text:'Only two options here?',opts:['a','b','',''],answer:'A'})).s===400&&(await mc('/mock/questions','POST',{text:'Valid single question?',opts:['one','two','three','four'],answer:'C',subject:'Geography'})).j.ok===true);
 const st=(await mc('/mock/start','POST',{pattern:'custom',count:5,minutes:10,negative:true})).j;
 ok('test starts with the right size, time and marks; correct answers are NOT sent to the phone',st.test.n===5&&st.test.duration_sec===600&&st.test.marks===1&&Math.abs(st.test.neg-1/3)<0.001&&!/"answer"|"explanation"/.test(JSON.stringify(st.questions)));
 const key=Object.fromEntries((await mc('/mock/questions?limit=50')).j.items.map(x=>[x.id,x.answer])),ids=st.questions.map(x=>x.id),other=l=>l==='A'?'B':'A';
 const given={[ids[0]]:key[ids[0]],[ids[1]]:key[ids[1]],[ids[2]]:key[ids[2]],[ids[3]]:other(key[ids[3]])}; // 3 right, 1 wrong, 1 skipped
 ok('another student cannot submit my test',(await mc('/mock/tests/'+st.test.id+'/submit','POST',{answers:given},tokC)).s===404);
 const sub=(await mc('/mock/tests/'+st.test.id+'/submit','POST',{answers:given})).j,r=sub.result;
 ok('scoring: +1 right, minus one third for wrong, 0 for skipped',r.correct===3&&r.wrong===1&&r.unattempted===1&&r.score===2.67&&r.max_score===5&&r.accuracy===75&&r.attempt_rate===80);
 ok('review lists every question with its right answer',sub.review.length===5&&sub.review.every(x=>/^[ABCD]$/.test(x.answer))&&sub.review.filter(x=>x.correct===false).length===1);
 ok('a test cannot be submitted twice',(await mc('/mock/tests/'+st.test.id+'/submit','POST',{answers:given})).s===400);
 const myId=app.db.prepare("SELECT id FROM users WHERE email='a@b.com'").get().id,logged=app.db.prepare("SELECT COALESCE(SUM(total),0) n FROM attempts WHERE user_id=? AND source LIKE 'Mock:%'").get(myId).n;
 ok('attempted, subject-tagged questions are added to performance (weak topics, revision, progress)',logged===4&&r.logged_to.length>=1);
 ok('result is saved and can be opened again',(await mc('/mock/tests')).j.items[0].id===st.test.id&&(await mc('/mock/tests/'+st.test.id)).j.result.score===2.67);
 ok('another student cannot open my result',(await mc('/mock/tests/'+st.test.id,'GET',undefined,tokC)).s===404);
 ok('another student cannot edit or delete my questions',(await mc('/mock/questions/'+ids[0],'PUT',{subject:'X'},tokC)).s===404&&(await mc('/mock/questions/'+ids[0],'DELETE',undefined,tokC)).j.deleted===0);
 ok('another student starts with an empty bank',(await mc('/mock/bank',undefined,undefined,tokC)).j.total===0);
 ok('a question can be edited (subject) and filtered',(await mc('/mock/questions/'+ids[0],'PUT',{subject:'History'})).j.ok===true&&(await mc('/mock/questions?subject=History')).j.total===1);
 ok('a subject filter with fewer than 5 questions cannot start a test',(await mc('/mock/start','POST',{pattern:'custom',subject:'Economy'})).s===400);
 const sp=(await mc('/mock/start','POST',{pattern:'csat'})).j;
 ok('CSAT pattern: 2.5 marks each, time scaled to a short bank (6 of 80 questions = 9 minutes)',sp.test.n===6&&sp.test.duration_sec===540&&sp.test.marks===2.5&&!!sp.note);
 const sg=(await mc('/mock/start','POST',{pattern:'gs'})).j;
 ok('GS pattern: 2 marks each, 1.2 minutes per question; only one test runs at a time',sg.test.marks===2&&sg.test.duration_sec===420&&app.db.prepare("SELECT COUNT(*) n FROM mock_tests WHERE user_id=? AND status='in_progress'").get(myId).n===1);
 ok('a result can be deleted',(await mc('/mock/tests/'+st.test.id,'DELETE')).j.deleted===1);
 ok('all questions from one source can be removed',(await mc('/mock/questions/remove-source','POST',{source:'test paper'})).j.removed===5&&(await mc('/mock/bank')).j.total===1);}
// ---- ready-made practice sets ----
{const ps=app.practiceSets,byId=Object.fromEntries(ps.map(x=>[x.id,x])),all=ps.flatMap(x=>x.questions);
 ok('six subject sets are built in, each with 30 to 50 questions',ps.length>=6&&ps.every(x=>x.questions.length>=30&&x.questions.length<=50)&&['Polity','History','Geography','Economy','Environment and Ecology','General Science'].every(sb=>ps.some(x=>x.subject===sb)));
 ok('every practice question has 4 different options, one answer A-D, a topic and an explanation',all.every(q=>q.opts.length===4&&new Set(q.opts.map(o=>o.trim().toLowerCase())).size===4&&/^[ABCD]$/.test(q.answer)&&q.topic&&q.explanation));
 ok('no practice question is repeated across the sets',new Set(all.map(q=>q.text.toLowerCase())).size===all.length);
 const dist={A:0,B:0,C:0,D:0};all.forEach(q=>dist[q.answer]++);
 ok('correct answers are spread over A, B, C and D (not always the same letter)',Object.values(dist).every(v=>v/all.length>0.18&&v/all.length<0.34));
 const tokS=(await reg('sets@s.com',{passkey:'sets-pass-key'})).j.token,sl=(await mc('/mock/sets',undefined,undefined,tokS)).j.items;
 ok('the app can list the sets, without any answers',sl.length===ps.length&&!/answer|explanation/.test(JSON.stringify(sl))&&sl.every(x=>x.count>=30&&x.minutes===Math.ceil(x.count*1.2)));
 ok('an unknown set cannot be started',(await mc('/mock/start','POST',{set:'nope'},tokS)).s===400);
 const s1=(await mc('/mock/start','POST',{set:'polity-1'},tokS)).j,n1=byId['polity-1'].questions.length;
 ok('a set test uses every question, 2 marks each, 1.2 minutes each, and sends no answers',s1.test.n===n1&&s1.questions.length===n1&&s1.test.marks===2&&s1.test.duration_sec===Math.ceil(n1*1.2)*60&&!/"answer"|"explanation"/.test(JSON.stringify(s1.questions)));
 const key=Object.fromEntries(byId['polity-1'].questions.map(q=>[q.id,q.answer])),right=Object.fromEntries(s1.questions.map(q=>[q.id,key[q.id]]));
 const r1=(await mc('/mock/tests/'+s1.test.id+'/submit','POST',{answers:right},tokS)).j;
 ok('a perfect set scores 2 marks per question',r1.result.correct===n1&&r1.result.score===n1*2&&r1.result.max_score===n1*2&&r1.result.accuracy===100);
 ok('the review keeps each question\'s topic, explanation and source label',r1.review.every(x=>x.topic&&x.explanation&&x.source==='Sankalp practice set'));
 const sid=app.db.prepare("SELECT id FROM users WHERE email='sets@s.com'").get().id;
 ok('results are logged to the subject only (one entry, not one per topic), so the student\'s topic list stays tidy',app.db.prepare('SELECT COUNT(*) n FROM topics WHERE user_id=?').get(sid).n===1&&app.db.prepare('SELECT COALESCE(SUM(total),0) n FROM attempts WHERE user_id=?').get(sid).n===n1);
 const s2=(await mc('/mock/start','POST',{set:'polity-1',negative:false},tokS)).j,wrong=Object.fromEntries(s2.questions.map(q=>[q.id,key[q.id]==='A'?'B':'A'])),r2=(await mc('/mock/tests/'+s2.test.id+'/submit','POST',{answers:wrong},tokS)).j.result;
 ok('with negative marking off, wrong answers cost nothing',s2.test.neg===0&&r2.wrong===n1&&r2.score===0);
 const s3=(await mc('/mock/start','POST',{set:'science-1'},tokS)).j,r3=(await mc('/mock/tests/'+s3.test.id+'/submit','POST',{answers:{}},tokS)).j.result;
 ok('submitting a set with no answers scores 0 and logs nothing',r3.unattempted===s3.test.n&&r3.score===0);}
// forgot password with passkey
const fg=(b)=>fetch(B+'/auth/forgot',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(b)}).then(async r=>({s:r.status,j:await r.json()}));
const lg=(pw)=>fetch(B+'/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:'A@b.com ',password:pw})}).then(r=>r.status);
ok('wrong passkey is refused',(await fg({email:'a@b.com',passkey:'nope-nope',new_password:'newpass123'})).s===400&&await lg('password1')===200);
ok('right passkey (any case/spaces) resets password',(await fg({email:'a@b.com',passkey:'  my-secret-key ',new_password:'newpass123'})).j.ok===true&&await lg('newpass123')===200&&await lg('password1')===401);
tok=(await (await fetch(B+'/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:'a@b.com',password:'newpass123'})})).json()).token;
ok('short new password refused',(await fg({email:'a@b.com',passkey:'my-secret-key',new_password:'short'})).s===400);
const pc=async(cp,k)=>(await call('/auth/passkey','POST',{current_password:cp,passkey:k})).s;
ok('passkey can be changed only with current password',await pc('wrong-pass','brand-new-key')===401&&await pc('newpass123','brand-new-key')===200&&(await fg({email:'a@b.com',passkey:'brand-new-key',new_password:'again12345'})).j.ok===true);
let last;for(let i=0;i<6;i++)last=await fg({email:'a@b.com',passkey:'wrong-wrong',new_password:'zzzzzzzz1'});
ok('5 wrong passkeys lock reset for 15 minutes (even the right passkey)',last.s===429&&(await fg({email:'a@b.com',passkey:'brand-new-key',new_password:'zzzzzzzz1'})).s===429);
tok=(await (await fetch(B+'/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:'a@b.com',password:'again12345'})})).json()).token; // earlier reset signed the old session out, so log in again
ok('summary has streak',(await call('/summary')).j.streak===1);const c1=(await call('/chat','POST',{message:'hello'})).j;
ok('chat maps answer, sources, conversation id',c1.reply==='ok answer'&&c1.sources[0].url==='https://x.com'&&c1.conversation_id==='c1');
ok('general question sent clean (no user data)',lastBody.message==='hello');
await call('/chat','POST',{message:'What should I study today?',conversation_id:'c1'});
ok('personal question gets real Sankalp data + conversation id',/Sankalp data/.test(lastBody.message)&&lastBody.conversation_id==='c1');
const ca=(await call('/current-affairs?scope=india&category=economy&window=7d')).j;
ok('current affairs parsed, deduped, suffix stripped',ca.articles.length===2&&ca.articles[0].headline==='RBI holds repo rate'&&ca.articles[0].source==='The Hindu'&&ca.articles[1].headline==='ISRO & partners launch satellite'&&!!ca.retrieved_at&&ca.articles[0].summary==='RBI kept the repo rate unchanged at its latest policy meeting.');
ok('time filter: 7 days hides the 20-day-old story, 30 days shows it',(await call('/current-affairs?scope=india&category=all&window=30d')).j.articles.length===3);
for(const [sc,cat] of [['india','sports'],['india','health'],['india','education'],['india','agriculture'],['international','sports'],['international','health']])ok('news category works: '+sc+' '+cat,(await call('/current-affairs?scope='+sc+'&category='+cat+'&window=7d')).j.articles.length>0);
ok('unknown news category falls back instead of failing',(await call('/current-affairs?scope=india&category=nonsense')).j.articles.length>0);
ok('sports has many publisher feeds (more news), international too',app.feedsFor('india','sports').length>=7&&app.feedsFor('international','sports').length>=3&&app.feedsFor('india','economy').length>=3);
let got429=false,tries=0;while(!got429&&tries<80){tries++;const r=await fetch(B+'/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:'spam@x.com',password:'wrong-wrong'})});got429=r.status===429&&typeof (await r.json()).error==='string'}
ok('too many sign-in attempts get a clear 429',got429);
srv.close();mock.close()});}
