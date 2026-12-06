require('dotenv').config({ path: require('path').join(__dirname, '.env') });
const express=require('express'),cors=require('cors'),rate=require('express-rate-limit'),bcrypt=require('bcryptjs'),jwt=require('jsonwebtoken'),{DatabaseSync}=require('node:sqlite');
const SECRET=process.env.AUTH_SECRET;
if(!SECRET){console.error('Set AUTH_SECRET in backend/.env');process.exit(1)}
const db=new DatabaseSync(process.env.DB_FILE||'sankalp.db');
db.exec(`
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY,email TEXT UNIQUE,pass TEXT,name TEXT);
CREATE TABLE IF NOT EXISTS profiles(user_id INTEGER PRIMARY KEY,exam TEXT,target_year INT,exam_date TEXT,level TEXT,hours REAL,preferred_time TEXT,subjects TEXT,weak_topics TEXT,completed_topics TEXT);
CREATE TABLE IF NOT EXISTS topics(id INTEGER PRIMARY KEY,user_id INT,subject TEXT,name TEXT DEFAULT '',UNIQUE(user_id,subject,name));
CREATE TABLE IF NOT EXISTS tasks(id INTEGER PRIMARY KEY,user_id INT,date TEXT,topic_id INT,kind TEXT,minutes INT,priority TEXT,status TEXT DEFAULT 'not_started',started_at TEXT,completed_at TEXT,actual_minutes INT,reason TEXT,target_minutes INT,elapsed_sec INT DEFAULT 0,run_started TEXT);
CREATE TABLE IF NOT EXISTS attempts(id INTEGER PRIMARY KEY,user_id INT,topic_id INT,correct INT,total INT,source TEXT,at TEXT);
CREATE INDEX IF NOT EXISTS i_tasks ON tasks(user_id,date);CREATE INDEX IF NOT EXISTS i_att ON attempts(user_id,topic_id);`);
// ---- Migrations for databases made by older versions (all progress and history are kept) ----
const J=v=>{try{return JSON.parse(v)||[]}catch{return[]}};
const cols=t=>db.prepare('PRAGMA table_info('+t+')').all().map(c=>c.name);
if(!cols('topics').includes('user_id')){ // old shared topic list -> per-user topics. Only topics the student really used are kept; the rest of the built-in list is dropped.
 db.exec('BEGIN');
 db.exec("CREATE TABLE topics_new(id INTEGER PRIMARY KEY,user_id INT,subject TEXT,name TEXT DEFAULT '',UNIQUE(user_id,subject,name))");
 const old=db.prepare('SELECT * FROM topics').all(),byId=new Map(old.map(t=>[t.id,t])),used=new Map();
 const mark=(u,t)=>{if(byId.has(t))used.set(u+':'+t,{user_id:u,topic_id:t})};
 for(const r of db.prepare("SELECT user_id,topic_id FROM tasks WHERE topic_id IS NOT NULL AND status IN('completed','in_progress','paused','skipped') UNION SELECT user_id,topic_id FROM attempts").all())mark(r.user_id,r.topic_id);
 for(const p of db.prepare('SELECT user_id,weak_topics,completed_topics FROM profiles').all()){const names=new Set([...J(p.weak_topics),...J(p.completed_topics)]);for(const t of old)if(names.has(t.name))mark(p.user_id,t.id)}
 const mk=db.prepare('INSERT INTO topics_new(user_id,subject,name) VALUES(?,?,?)');
 for(const u of used.values()){const t=byId.get(u.topic_id),nid=mk.run(u.user_id,t.subject,t.name).lastInsertRowid;
  db.prepare('UPDATE tasks SET topic_id=? WHERE user_id=? AND topic_id=?').run(-nid,u.user_id,u.topic_id);
  db.prepare('UPDATE attempts SET topic_id=? WHERE user_id=? AND topic_id=?').run(-nid,u.user_id,u.topic_id)}
 if(!cols('tasks').includes('subject'))db.exec('ALTER TABLE tasks ADD COLUMN subject TEXT');
 db.exec('UPDATE tasks SET subject=(SELECT subject FROM topics WHERE topics.id=tasks.topic_id),topic_id=NULL WHERE topic_id>0'); // unused old topics: keep only the subject name on old plan rows
 db.exec('UPDATE tasks SET topic_id=-topic_id WHERE topic_id<0;UPDATE attempts SET topic_id=-topic_id WHERE topic_id<0');
 db.exec('DROP TABLE topics;ALTER TABLE topics_new RENAME TO topics;COMMIT')}
for(const[c,def]of[['target_minutes','INT'],['elapsed_sec','INT DEFAULT 0'],['run_started','TEXT']])if(!cols('tasks').includes(c))db.exec('ALTER TABLE tasks ADD COLUMN '+c+' '+def);
if(!cols('users').includes('token_ver'))db.exec('ALTER TABLE users ADD COLUMN token_ver INT DEFAULT 0');
db.exec('CREATE TABLE IF NOT EXISTS events(day TEXT,name TEXT,n INT DEFAULT 0,PRIMARY KEY(day,name))'); // anonymous daily counters only: no user ids, no content
if(!cols('users').includes('passkey'))db.exec('ALTER TABLE users ADD COLUMN passkey TEXT');
if(!cols('users').includes('reset_fails'))db.exec('ALTER TABLE users ADD COLUMN reset_fails INT DEFAULT 0');
if(!cols('users').includes('reset_lock'))db.exec('ALTER TABLE users ADD COLUMN reset_lock TEXT');
// Tasks without a topic row (kind study + subject typed by the student)
if(!cols('tasks').includes('subject'))db.exec('ALTER TABLE tasks ADD COLUMN subject TEXT');

const crypto=require('crypto');
const REDACT=/pass|token|secret|authorization|key|email|cookie/i;
const scrub=v=>typeof v==='string'?v.replace(/[^\s@]+@[^\s@]+\.[^\s@]+/g,'[email]').slice(0,300):v;
const log=(lvl,msg,meta={})=>(lvl==='error'?console.error:console.log)(JSON.stringify({t:new Date().toISOString(),lvl,msg,...Object.fromEntries(Object.entries(meta).map(([k,v])=>[k,REDACT.test(k)?'[redacted]':scrub(v)]))}));
const lim=(ms,max,msg)=>rate({windowMs:ms,max,standardHeaders:true,legacyHeaders:false,message:{error:msg||'Too many requests. Please wait a moment and try again.'}});
const authLim=lim(15*60*1000,40,'Too many sign-in attempts. Please try again in a few minutes.');
const chatLim=lim(60000,20,'You are sending messages very quickly. Please wait a moment.');
const newsLim=lim(60000,30);
const track=n=>{try{db.prepare('INSERT INTO events(day,name,n) VALUES(?,?,1) ON CONFLICT(day,name) DO UPDATE SET n=n+1').run(new Date().toISOString().slice(0,10),n)}catch{}};
const app=express();app.set('trust proxy',1);app.use(cors({origin:process.env.CORS_ORIGIN||true}));app.use(express.json({limit:'100kb'}));
app.use((q,s,n)=>{q.rid=crypto.randomUUID().slice(0,8);s.setHeader('X-Request-Id',q.rid);n()});
app.use(lim(60000,120));
// Tokens carry a version number. Resetting a password, logging out everywhere or deleting the account makes older tokens invalid at once.
const auth=(q,s,n)=>{try{const p=jwt.verify((q.headers.authorization||'').slice(7),SECRET),u=db.prepare('SELECT token_ver FROM users WHERE id=?').get(p.uid);if(!u||(u.token_ver||0)!==(p.v||0))throw new Error('revoked');q.uid=p.uid;n()}catch{s.status(401).json({error:'Please log in again'})}};
const sign=id=>{const u=db.prepare('SELECT token_ver FROM users WHERE id=?').get(id);return jwt.sign({uid:id,v:(u&&u.token_ver)||0},SECRET,{expiresIn:'30d'})};
const revoke=id=>db.prepare('UPDATE users SET token_ver=COALESCE(token_ver,0)+1 WHERE id=?').run(id);
const today=()=>new Date().toISOString().slice(0,10);

app.get('/api/health',(q,s)=>s.json({ok:true,time:new Date().toISOString()}));
const pk=x=>String(x||'').trim().toLowerCase(); // passkeys ignore spaces at the ends and upper/lower case
const strict=rate({windowMs:15*60*1000,max:30,message:{error:'Too many attempts. Please try again in a few minutes.'}});
app.post('/api/auth/register',authLim,(q,s)=>{const{email:e0,password,name,passkey}=q.body||{};const email=String(e0||'').trim().toLowerCase();
 if(email.length>254||!/^\S+@\S+\.\S+$/.test(email))return s.status(400).json({error:'Enter a valid email address'});
 if(typeof password!=='string'||password.length<8||password.length>72)return s.status(400).json({error:'Password must be 8 to 72 characters'});
 if(pk(passkey).length<6||pk(passkey).length>72)return s.status(400).json({error:'Recovery passkey must be 6 to 72 characters'});
 if(db.prepare('SELECT 1 FROM users WHERE lower(email)=?').get(email))return s.status(409).json({error:'Email already registered'});
 const id=db.prepare('INSERT INTO users(email,pass,name,passkey) VALUES(?,?,?,?)').run(email,bcrypt.hashSync(password,10),String(name||'').trim().slice(0,60),bcrypt.hashSync(pk(passkey),10)).lastInsertRowid;
 track('register');s.json({token:sign(id)})});
app.post('/api/auth/login',authLim,(q,s)=>{const{email:e0,password}=q.body||{};const email=String(e0||'').trim().toLowerCase();const u=db.prepare('SELECT * FROM users WHERE lower(email)=?').get(email);
 if(!u||!bcrypt.compareSync(String(password||''),u.pass))return s.status(401).json({error:'Wrong email or password'});s.json({token:sign(u.id)})});
// Forgot password: the student proves who they are with the recovery passkey they chose. 5 wrong tries lock the account's reset for 15 minutes.
app.post('/api/auth/forgot',strict,(q,s)=>{const{email:e0,passkey,new_password}=q.body||{};const email=String(e0||'').trim().toLowerCase();
 if(String(new_password||'').length<8||String(new_password).length>72)return s.status(400).json({error:'New password must be 8 to 72 characters'});
 const u=db.prepare('SELECT * FROM users WHERE lower(email)=?').get(email);
 if(u&&u.reset_lock&&new Date(u.reset_lock)>new Date())return s.status(429).json({error:'Too many wrong attempts. Try again in 15 minutes.'});
 if(!u||!u.passkey||!bcrypt.compareSync(pk(passkey),u.passkey)){
  if(u){const f=(u.reset_fails||0)+1;db.prepare('UPDATE users SET reset_fails=?,reset_lock=? WHERE id=?').run(f>=5?0:f,f>=5?new Date(Date.now()+15*60*1000).toISOString():null,u.id)}
  return s.status(400).json({error:'Email or passkey is incorrect (accounts made before passkeys existed must log in and set one first)'})}
 db.prepare('UPDATE users SET pass=?,reset_fails=0,reset_lock=NULL WHERE id=?').run(bcrypt.hashSync(String(new_password),10),u.id);revoke(u.id);s.json({ok:true})});
// Set or change the recovery passkey (needs the current password)
app.post('/api/auth/passkey',auth,strict,(q,s)=>{const{current_password,passkey}=q.body||{};const u=db.prepare('SELECT * FROM users WHERE id=?').get(q.uid);
 if(!u||!bcrypt.compareSync(String(current_password||''),u.pass))return s.status(401).json({error:'Current password is wrong'});
 if(pk(passkey).length<6||pk(passkey).length>72)return s.status(400).json({error:'Recovery passkey must be 6 to 72 characters'});
 db.prepare('UPDATE users SET passkey=? WHERE id=?').run(bcrypt.hashSync(pk(passkey),10),u.id);s.json({ok:true})});
app.post('/api/auth/logout-all',auth,(q,s)=>{revoke(q.uid);s.json({ok:true})}); // signs the account out on every device
// Delete account: needs the password and the word DELETE. Success is only reported after the database transaction has committed.
app.post('/api/account/delete',auth,strict,(q,s)=>{const{password,confirm}=q.body||{};const u=db.prepare('SELECT * FROM users WHERE id=?').get(q.uid);
 if(confirm!=='DELETE')return s.status(400).json({error:'Type DELETE to confirm'});
 if(!u||!bcrypt.compareSync(String(password||''),u.pass))return s.status(401).json({error:'Password is wrong'});
 try{db.exec('BEGIN');for(const t of['attempts','tasks','topics','profiles','mock_questions','mock_tests'])db.prepare('DELETE FROM '+t+' WHERE user_id=?').run(q.uid);db.prepare('DELETE FROM users WHERE id=?').run(q.uid);db.exec('COMMIT')}
 catch(e){try{db.exec('ROLLBACK')}catch{}log('error','account delete failed',{id:q.rid,err:e.message});return s.status(500).json({error:'We could not delete your account. Nothing was removed. Please try again.'})}
 s.json({ok:true})});
app.get('/api/auth/passkey',auth,(q,s)=>s.json({has_passkey:!!(db.prepare('SELECT passkey FROM users WHERE id=?').get(q.uid)||{}).passkey}));

const getProfile=uid=>{const p=db.prepare('SELECT * FROM profiles WHERE user_id=?').get(uid);
 return p&&{...p,subjects:J(p.subjects),weak_topics:J(p.weak_topics),completed_topics:J(p.completed_topics)}};
// Account details for the account screen: name, email and whether a recovery passkey exists. Never returns password or passkey hashes.
app.get('/api/me',auth,(q,s)=>{const u=db.prepare('SELECT name,email,passkey FROM users WHERE id=?').get(q.uid)||{};s.json({name:u.name||'',email:u.email||'',has_passkey:!!u.passkey})});
app.get('/api/profile',auth,(q,s)=>s.json({profile:getProfile(q.uid)||null}));
const strs=(v,n=300)=>(Array.isArray(v)?v:[]).filter(x=>typeof x==='string').map(x=>x.trim().slice(0,60)).filter(Boolean).slice(0,n);
app.put('/api/profile',auth,(q,s)=>{const b=q.body||{},h=Number(b.hours);
 if(!(h>0&&h<=16))return s.status(400).json({error:'Study hours must be between 1 and 16'});
 const yr=b.target_year===undefined||b.target_year===null||b.target_year===''?null:Math.round(Number(b.target_year));
 if(yr!==null&&!(yr>=2024&&yr<=2100))return s.status(400).json({error:'Enter a valid target year'});
 if(b.exam_date&&!(/^\d{4}-\d{2}-\d{2}$/.test(b.exam_date)&&!isNaN(new Date(b.exam_date))))return s.status(400).json({error:'Enter the exam date as YYYY-MM-DD'});
 const lvl=['Beginner','Intermediate','Advanced'].includes(b.level)?b.level:'Beginner',exam=String(b.exam||'UPSC Civil Services').trim().slice(0,80),pt=String(b.preferred_time||'Flexible').trim().slice(0,30);
 db.prepare(`INSERT INTO profiles VALUES(?,?,?,?,?,?,?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET exam=excluded.exam,target_year=excluded.target_year,exam_date=excluded.exam_date,level=excluded.level,hours=excluded.hours,preferred_time=excluded.preferred_time,subjects=excluded.subjects,weak_topics=excluded.weak_topics,completed_topics=excluded.completed_topics`)
 .run(q.uid,exam,yr,b.exam_date||null,lvl,h,pt,JSON.stringify(strs(b.subjects)),JSON.stringify(strs(b.weak_topics)),JSON.stringify(strs(b.completed_topics)));
 s.json({profile:getProfile(q.uid)})});
const topicId=(uid,sub,name)=>{const r=db.prepare('SELECT id FROM topics WHERE user_id=? AND lower(subject)=lower(?) AND lower(name)=lower(?)').get(uid,sub,name);if(r)return r.id;
 return db.prepare('INSERT INTO topics(user_id,subject,name) VALUES(?,?,?)').run(uid,sub,name).lastInsertRowid};
const myTopics=uid=>db.prepare('SELECT id,subject,name FROM topics WHERE user_id=? ORDER BY subject,name').all(uid).map(t=>({...t,label:t.name||t.subject}));
app.get('/api/topics',auth,(q,s)=>s.json({topics:myTopics(q.uid)}));
app.post('/api/topics',auth,(q,s)=>{const b=q.body||{},sub=String(b.subject||'').trim().slice(0,60),name=String(b.name||'').trim().slice(0,60);
 if(!sub)return s.status(400).json({error:'Type a subject name'});
 if(db.prepare('SELECT COUNT(*) n FROM topics WHERE user_id=?').get(q.uid).n>=300)return s.status(400).json({error:'You have reached the limit of 300 subjects and topics'});
 topicId(q.uid,sub,name);s.json({topics:myTopics(q.uid)})});
app.post('/api/topics/clear',auth,(q,s)=>{ // wipe the student's whole subject list (old plans keep the subject name as history)
 db.prepare('UPDATE tasks SET subject=(SELECT subject FROM topics WHERE topics.id=tasks.topic_id),topic_id=NULL WHERE user_id=? AND topic_id IN(SELECT id FROM topics WHERE user_id=?)').run(q.uid,q.uid);
 db.prepare('DELETE FROM attempts WHERE user_id=?').run(q.uid);db.prepare('DELETE FROM topics WHERE user_id=?').run(q.uid);
 db.prepare('UPDATE profiles SET weak_topics=?,completed_topics=? WHERE user_id=?').run('[]','[]',q.uid);s.json({topics:[]})});
app.delete('/api/topics/:id',auth,(q,s)=>{const t=db.prepare('SELECT * FROM topics WHERE id=? AND user_id=?').get(q.params.id,q.uid);
 if(!t)return s.status(404).json({error:'Not found'});
 db.prepare('UPDATE tasks SET subject=?,topic_id=NULL WHERE user_id=? AND topic_id=?').run(t.subject,q.uid,t.id); // past sessions stay in history
 db.prepare('DELETE FROM attempts WHERE user_id=? AND topic_id=?').run(q.uid,t.id);db.prepare('DELETE FROM topics WHERE id=?').run(t.id);s.json({topics:myTopics(q.uid)})});

function stats(uid){return db.prepare(`SELECT t.id,t.subject,t.name,
 (SELECT MAX(completed_at) FROM tasks k WHERE k.user_id=? AND k.topic_id=t.id AND k.status='completed') last_studied,
 (SELECT COUNT(*) FROM tasks k WHERE k.user_id=? AND k.topic_id=t.id AND k.status='completed') done,
 (SELECT SUM(correct) FROM attempts a WHERE a.user_id=? AND a.topic_id=t.id) c,
 (SELECT SUM(total) FROM attempts a WHERE a.user_id=? AND a.topic_id=t.id) n FROM topics t WHERE t.user_id=?`).all(uid,uid,uid,uid,uid)
 .map(r=>({...r,label:r.name||r.subject,accuracy:r.n?Math.round(100*r.c/r.n):null,days:r.last_studied?Math.floor((Date.now()-new Date(r.last_studied))/864e5):null}))}

// Adaptive plan: missed tasks are marked 'missed' (history kept); topics are re-ranked by weakness + time since studied.
function generate(uid,date){const p=getProfile(uid);if(!p)throw new Error('Set up your profile first');
 db.prepare("UPDATE tasks SET status='missed',run_started=NULL WHERE user_id=? AND date<? AND status IN('not_started','in_progress','paused')").run(uid,today());
 db.prepare("DELETE FROM tasks WHERE user_id=? AND date=? AND status='not_started'").run(uid,date);
 const kept=db.prepare('SELECT * FROM tasks WHERE user_id=? AND date=?').all(uid,date);
 let left=Math.round(p.hours*60)-kept.reduce((a,t)=>a+t.minutes,0);const add=db.prepare('INSERT INTO tasks(user_id,date,topic_id,kind,minutes,priority,reason) VALUES(?,?,?,?,?,?,?)');
 if(!kept.some(t=>t.kind==='current_affairs')&&left>=30){add.run(uid,date,null,'current_affairs',30,'Medium','Daily current-affairs reading');left-=30}
 const inPlan=new Set(kept.map(t=>t.topic_id));
 const ranked=stats(uid).filter(t=>!inPlan.has(t.id)).map(t=>{const lb=t.name||t.subject,studied=t.done>0||p.completed_topics.includes(lb);
  let sc=(t.accuracy!==null&&t.n>=5)?(1-t.accuracy/100)*2:0.5;
  sc+=t.days===null?(studied?0.2:1):Math.min(t.days/7,2);
  if(p.weak_topics.includes(lb))sc+=0.5;if(p.subjects.includes(t.subject))sc+=0.3;if(t.days===0&&date===today())sc-=1;
  const rev=studied&&((t.accuracy!==null&&t.n>=5&&t.accuracy<60)||(t.days!==null&&t.days>=7));
  const why=rev?(t.accuracy!==null&&t.accuracy<60?`Recent accuracy ${t.accuracy}% - needs revision`:`Last studied ${t.days} days ago`):(studied?'Reinforce':'New topic');
  return{t,sc,rev,why}}).sort((a,b)=>b.sc-a.sc);
 // every main subject gets a slot today (best topic per subject, highest priority first); subjects already in today's plan are skipped
 const subOf=db.prepare('SELECT subject FROM topics WHERE id=?'),seenSub=new Set(kept.filter(t=>t.topic_id).map(t=>(subOf.get(t.topic_id)||{}).subject)),firsts=[];
 for(const r of ranked)if(!seenSub.has(r.t.subject)){seenSub.add(r.t.subject);firsts.push(r)}
 const n=Math.min(firsts.length,Math.floor(left/20));
 if(n>0){const slot=Math.min(60,Math.floor(left/n/5)*5),extra=Math.max(0,Math.min(left-slot*n,60-slot));
  firsts.slice(0,n).forEach((r,i)=>add.run(uid,date,r.t.id,r.rev?'revision':'study',slot+(i===0?extra:0),r.sc>2?'High':r.sc>1?'Medium':'Low',r.why))}}
// Time actually read = saved seconds + the running part. A single running stretch counts at most 8 hours (in case a timer is left on).
const fold=t=>(t.elapsed_sec||0)+(t.run_started?Math.max(0,Math.min(Math.floor((Date.now()-new Date(t.run_started))/1000),28800)):0);
const live=({tsub,...r})=>({...r,subject:tsub||r.subject,target_minutes:r.target_minutes||r.minutes,live_elapsed:fold(r)});
const TSQL="SELECT k.*,t.subject tsub,t.name topic FROM tasks k LEFT JOIN topics t ON t.id=k.topic_id WHERE k.user_id=?";
const tasksFor=(uid,date)=>db.prepare(TSQL+" AND k.date=? ORDER BY k.id").all(uid,date).map(live);
const taskOne=(uid,id)=>live(db.prepare(TSQL+" AND k.id=?").get(uid,id));
app.post('/api/study-plan',auth,(q,s)=>{const d=(q.body&&q.body.date)||today();try{generate(q.uid,d);track('plan_created');s.json({tasks:tasksFor(q.uid,d)})}catch(e){s.status(400).json({error:e.message})}});
app.get('/api/study-plan',auth,(q,s)=>{const d=q.query.date||today();s.json({date:d,tasks:tasksFor(q.uid,d)})});
app.get('/api/week',auth,(q,s)=>{const from=new Date(Date.now()-6*864e5).toISOString().slice(0,10);
 const r=db.prepare("SELECT COUNT(*) planned,SUM(status='completed') completed,SUM(minutes) planned_min,SUM(COALESCE(actual_minutes,0)) actual_min,SUM(COALESCE(target_minutes,minutes)) target_min,SUM(status='completed' AND actual_minutes>=COALESCE(target_minutes,minutes)) targets_met,SUM(kind='revision' AND status='completed') revisions,SUM(kind='current_affairs' AND status='completed') ca FROM tasks WHERE user_id=? AND date>=?").get(q.uid,from);s.json(r)});
app.post('/api/study-task',auth,(q,s)=>{const b=q.body||{},sub=String(b.subject||'').trim().slice(0,60),top=String(b.topic||'').trim().slice(0,60),d=/^\d{4}-\d{2}-\d{2}$/.test(b.date||'')?b.date:today();
 if(!sub)return s.status(400).json({error:'Type a subject name'});
 const m=b.minutes===undefined||b.minutes===''?30:Math.round(Number(b.minutes));if(!(m>=1&&m<=600))return s.status(400).json({error:'Target must be between 1 and 600 minutes'});
 const tid=topicId(q.uid,sub,top);
 db.prepare('INSERT INTO tasks(user_id,date,topic_id,kind,minutes,priority,reason,target_minutes) VALUES(?,?,?,?,?,?,?,?)').run(q.uid,d,tid,'study',m,'Medium','Added by you',m);
 track('plan_created');s.json({tasks:tasksFor(q.uid,d)})});
// Study session: Start/Resume runs the timer, Pause saves the time read so far, Complete records the time actually read against the student's own target.
app.put('/api/study-task/:id',auth,(q,s)=>{const t=db.prepare('SELECT * FROM tasks WHERE id=? AND user_id=?').get(q.params.id,q.uid);
 if(!t)return s.status(404).json({error:'Task not found'});const b=q.body||{},st=b.status,now=new Date().toISOString();
 if(st!==undefined&&!['not_started','in_progress','paused','completed','skipped'].includes(st))return s.status(400).json({error:'Invalid status'});
 if(t.status==='completed'&&st!=='completed')return s.status(400).json({error:'This task is already completed'});
 let tm=t.target_minutes||t.minutes;if(b.target_minutes!==undefined){tm=Math.round(Number(b.target_minutes));if(!(tm>=1&&tm<=600))return s.status(400).json({error:'Target must be between 1 and 600 minutes'})}
 const el=fold(t);
 if(st==='in_progress'){if(t.status==='in_progress')db.prepare('UPDATE tasks SET target_minutes=? WHERE id=?').run(tm,t.id);
  else db.prepare('UPDATE tasks SET status=?,started_at=COALESCE(started_at,?),run_started=?,target_minutes=? WHERE id=?').run(st,now,now,tm,t.id)}
 else if(st==='completed'){if(t.status!=='completed')track('session_completed');const a=t.started_at?Math.max(1,Math.round(el/60)):0;db.prepare('UPDATE tasks SET status=?,completed_at=?,actual_minutes=?,elapsed_sec=?,run_started=NULL,target_minutes=? WHERE id=?').run(st,now,a,el,tm,t.id)}
 else if(st)db.prepare('UPDATE tasks SET status=?,elapsed_sec=?,run_started=NULL WHERE id=?').run(st,el,t.id);
 else db.prepare('UPDATE tasks SET target_minutes=? WHERE id=?').run(tm,t.id);
 s.json({task:taskOne(q.uid,t.id)})});
app.delete('/api/study-task/:id',auth,(q,s)=>{const r=db.prepare('DELETE FROM tasks WHERE id=? AND user_id=? AND status!=\'completed\'').run(q.params.id,q.uid);s.json({deleted:r.changes})});
app.post('/api/task/:id/reschedule',auth,(q,s)=>{const d=new Date(Date.now()+864e5).toISOString().slice(0,10);
 const t=db.prepare('SELECT * FROM tasks WHERE id=? AND user_id=? AND status!=\'completed\'').get(q.params.id,q.uid);if(!t)return s.json({moved:0,date:d});
 db.prepare('UPDATE tasks SET date=?,status=?,elapsed_sec=?,run_started=NULL WHERE id=?').run(d,fold(t)>0?'paused':'not_started',fold(t),t.id);s.json({moved:1,date:d})});

app.post('/api/practice',auth,(q,s)=>{const{topic_id,correct,total}=q.body||{},c=+correct,n=+total;
 if(!db.prepare('SELECT 1 FROM topics WHERE id=? AND user_id=?').get(topic_id,q.uid)||!Number.isInteger(c)||!Number.isInteger(n)||n<1||c<0||c>n)return s.status(400).json({error:'Enter a topic and valid correct/total counts'});
 db.prepare('INSERT INTO attempts(user_id,topic_id,correct,total,source,at) VALUES(?,?,?,?,?,?)').run(q.uid,topic_id,c,n,q.body.source||'PYQ',new Date().toISOString());s.json({ok:true})});

function progress(uid){const p=getProfile(uid),st=stats(uid);
 const any=st.some(t=>t.done>0||t.n)||(p&&p.completed_topics.length);
 if(!any)return{overall:null,subjects:[],message:'Not enough data yet'};
 // topic progress: studied = 50%, plus up to 50% from PYQ accuracy (50% credit if no attempts yet)
 const tp=t=>{const studied=t.done>0||(p&&p.completed_topics.includes(t.name||t.subject));if(!studied)return 0;return 50+50*(t.accuracy===null?0.5:t.accuracy/100)};
 const by={};st.forEach(t=>(by[t.subject]=by[t.subject]||[]).push(tp(t)));
 const subjects=Object.entries(by).map(([subject,a])=>({subject,progress:Math.round(a.reduce((x,y)=>x+y,0)/a.length)}));
 return{overall:Math.round(subjects.reduce((x,y)=>x+y.progress,0)/subjects.length),subjects}}
app.get('/api/progress',auth,(q,s)=>s.json(progress(q.uid)));
app.get('/api/weak-topics',auth,(q,s)=>{const st=stats(q.uid).filter(t=>t.n>=5);
 s.json({weak:st.filter(t=>t.accuracy<60).sort((a,b)=>a.accuracy-b.accuracy),strong:st.filter(t=>t.accuracy>=80),message:st.length?null:'Log at least 5 practice questions on a topic to see weak/strong topics'})});
app.get('/api/revision',auth,(q,s)=>s.json({items:stats(q.uid).filter(t=>t.done>0&&((t.n>=5&&t.accuracy<60)||(t.days!==null&&t.days>=7))).sort((a,b)=>(b.days||0)-(a.days||0))}));
app.get('/api/summary',auth,(q,s)=>{const d=today(),t=tasksFor(q.uid,d);
 const days=db.prepare("SELECT DISTINCT substr(completed_at,1,10) d FROM tasks WHERE user_id=? AND status='completed' ORDER BY d DESC").all(q.uid).map(r=>r.d);
 let streak=0,c=new Date();if(days[0]!==d)c=new Date(Date.now()-864e5);for(;;){const k=c.toISOString().slice(0,10);if(days.includes(k)){streak++;c=new Date(c-864e5)}else break}
 const a=db.prepare('SELECT SUM(correct) c,SUM(total) n FROM attempts WHERE user_id=?').get(q.uid);
 s.json({name:(db.prepare('SELECT name FROM users WHERE id=?').get(q.uid)||{}).name||'',progress:progress(q.uid),today_tasks:t.length,today_done:t.filter(x=>x.status==='completed').length,today_minutes:t.reduce((x,y)=>x+(y.actual_minutes||0),0),streak,accuracy:a.n?Math.round(100*a.c/a.n):null,pyq_questions:a.n||0})});
app.get('/api/recommendations',auth,(q,s)=>{const r=[],st=stats(q.uid);
 st.filter(t=>t.n>=5&&t.accuracy<60).forEach(t=>r.push(`Practice ${t.label} - accuracy is ${t.accuracy}%`));
 st.filter(t=>t.done>0&&t.days>=7).forEach(t=>r.push(`Revise ${t.label} - last studied ${t.days} days ago`));
 if(!tasksFor(q.uid,today()).length)r.push('Generate today\'s plan');s.json({items:r.slice(0,6)})});

app.post('/api/chat',auth,chatLim,async(q,s)=>{const b=q.body||{},m=String(b.message||'').trim().slice(0,2000);
 if(!m)return s.status(400).json({error:'Message required'});
 if(!process.env.CHATBOT_URL){log('error','CHATBOT_URL is not set');return s.status(503).json({error:'The assistant is not available right now. Please try again later.'})}
 track('chat_message');
 let msg=m; // real Sankalp data is attached ONLY for personal study questions, so web searches for general questions stay clean
 if(/\b(my (plan|weak|progress|performance|revision)|what should i (study|revise)|weak (areas|topics)|study today)\b/i.test(m)){
  const weak=stats(q.uid).filter(t=>t.n>=5&&t.accuracy<60).map(t=>`${t.name} (${t.accuracy}%)`),plan=tasksFor(q.uid,today()).map(t=>`${t.topic||t.subject||'Current Affairs'} [${t.status}]`);
  msg=`${m}\n\n(Student's actual Sankalp data - weak topics: ${weak.join(', ')||'none recorded yet'}; today's plan: ${plan.join(', ')||'no plan generated yet'})`}
 const call=cid=>fetch(process.env.CHATBOT_URL,{method:'POST',headers:{'Content-Type':'application/json',...(process.env.CHATBOT_API_KEY?{Authorization:'Bearer '+process.env.CHATBOT_API_KEY}:{})},
  body:JSON.stringify(cid?{message:msg,conversation_id:cid}:{message:msg}),signal:AbortSignal.timeout(90000)});
 try{let r=await call(b.conversation_id);if(r.status===422&&b.conversation_id)r=await call();
  const j=await r.json();if(!r.ok||j.success===false||j.isError)throw 0;
  s.json({reply:j.answer,sources:(j.sources||[]).map(x=>({title:x.title||x.name,url:x.url,published:x.publishedDate})),retrieved_at:j.retrievedAt,conversation_id:j.conversation_id,disagreement:j.disagreement,live:!!j.requiresRetrieval})}
 catch(e){log('error','chatbot call failed',{id:q.rid,err:e&&e.message});s.status(502).json({error:'The assistant is unavailable right now. Please try again in a moment.'})}});

const dec=x=>x.replace(/<!\[CDATA\[|\]\]>/g,'').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&nbsp;/g,' ').replace(/&#(\d+);/g,(m,n)=>String.fromCharCode(+n)).replace(/&amp;/g,'&').trim();
const tag=(x,t)=>{const m=x.match(new RegExp('<'+t+'[^>]*>([\\s\\S]*?)</'+t+'>'));return m?dec(m[1]):''};
const strip=x=>x.replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim();
function parseRss(xml,srcName){const seen=new Set();return[...xml.matchAll(/<item[ >][\s\S]*?<\/item>/g)].map(m=>{const x=m[0],src=tag(x,'source')||tag(x,'News:Source')||srcName||'';let title=strip(tag(x,'title'));
 if(src&&title.endsWith(' - '+src))title=title.slice(0,-(src.length+3));const d=new Date(tag(x,'pubDate'));let sum=strip(tag(x,'description'));
 if(sum.length<25||sum.toLowerCase().startsWith(title.toLowerCase().slice(0,40)))sum='';
 return{headline:title,summary:sum.length>240?sum.slice(0,237)+'...':sum,source:src||'News',url:tag(x,'link'),published_at:isNaN(d)?null:d.toISOString()}})
 .filter(a=>a.headline&&a.url&&!seen.has(a.headline)&&seen.add(a.headline)).sort((a,b)=>(b.published_at||'').localeCompare(a.published_at||''))}

// ---- Current affairs: many publisher feeds per field + Google/Bing news searches, all fetched in parallel. If one source is blocked or slow, the others still answer. ----
// Feed addresses were checked against the publishers' own feed lists (The Hindu, BBC); Al Jazeera is its standard public feed.
const TH='https://www.thehindu.com/',BBC='https://feeds.bbci.co.uk/',AJ=['Al Jazeera','https://www.aljazeera.com/xml/rss/all.xml'];
const H=p=>['The Hindu',TH+p+'/feeder/default.rss'],B=p=>['BBC News',BBC+'news/'+p+'/rss.xml'],BS=p=>['BBC Sport',BBC+'sport/'+(p?p+'/':'')+'rss.xml'];
const FEEDS={
 india:{all:[H('news/national'),H('news')],polity:[H('news/national'),H('news')],economy:[H('business'),H('business/Economy'),H('business/Industry'),H('business/markets')],
  science:[H('sci-tech/science'),H('sci-tech/technology')],environment:[H('sci-tech/energy-and-environment')],defence:[H('news/national'),H('news')],schemes:[H('news/national'),H('business/Economy')],
  sports:[H('sport'),H('sport/cricket'),H('sport/football'),H('sport/hockey'),H('sport/tennis'),H('sport/athletics'),H('sport/other-sports'),BS('cricket')],
  health:[H('sci-tech/health'),B('health')],education:[H('education'),B('education')],agriculture:[H('sci-tech/agriculture')]},
 international:{all:[B('world'),AJ,H('news/international')],economy:[B('business'),B('business/economy')],environment:[B('science_and_environment')],
  science:[B('science_and_environment'),B('technology')],conflict:[B('world/middle_east'),B('world/europe'),B('world'),AJ],
  sports:[BS(''),BS('football'),BS('cricket'),H('sport')],health:[B('health')],education:[B('education')]}};
const CA={india:{all:'India government OR policy OR economy OR "Supreme Court" OR Parliament',polity:'India Parliament OR "Supreme Court" OR Constitution OR "Election Commission"',
 economy:'India economy OR RBI OR GDP OR inflation OR budget',science:'ISRO OR DRDO OR "India space" OR "India science technology"',environment:'India environment OR climate OR wildlife OR biodiversity OR pollution',
 defence:'India defence OR army OR navy OR "air force"',schemes:'India "government scheme" OR yojana OR "Union Cabinet approves"',pib:'site:pib.gov.in',
 sports:'India sports OR cricket OR hockey OR Olympics OR "Asian Games" OR kabaddi',health:'India health ministry OR AIIMS OR disease OR vaccine OR hospital',
 education:'India education OR NEET OR JEE OR UGC OR NCERT OR "board exam"',agriculture:'India agriculture OR farmers OR MSP OR monsoon OR crop'},
 international:{all:'India foreign policy OR summit OR "United Nations" OR bilateral OR G20 OR BRICS',economy:'global economy OR IMF OR "World Bank" OR WTO OR trade',
 environment:'climate summit OR COP OR "UN environment" OR biodiversity',science:'space OR NASA OR "artificial intelligence" OR "science breakthrough" world',conflict:'geopolitics OR conflict OR sanctions OR "peace talks"',
 sports:'cricket OR football OR Olympics OR tennis OR "Formula 1" world',health:'WHO OR "global health" OR pandemic OR vaccine',education:'universities OR UNESCO OR "global education"'}};
// general feeds are narrowed by keywords where no dedicated feed exists
const KW={polity:/parliament|supreme court|high court|constitution|election|lok sabha|rajya sabha|governor|bill|amendment|judiciary|minister|cabinet/i,defence:/defen[cs]e|army|navy|air force|military|missile|drdo|border|troops/i,
 schemes:/scheme|yojana|mission|cabinet|subsidy|welfare|programme|launch/i,conflict:/war|conflict|sanction|ceasefire|military|attack|peace|troops|strike|missile/i};
function sourcesFor(scope,cat){const q=CA[scope][cat],loc=scope==='india'?'hl=en-IN&gl=IN&ceid=IN:en':'hl=en-US&gl=US&ceid=US:en',mkt=scope==='india'?'en-IN':'en-US';
 if(process.env.NEWS_RSS_BASE)return[{name:'Google News',url:process.env.NEWS_RSS_BASE+'?q='+encodeURIComponent(q)}]; // test mode: one mock source
 const pub=((FEEDS[scope]||{})[cat]||[]).map(([name,url])=>({name,url,kw:KW[cat]}));
 return[...pub,{name:'Google News',url:'https://news.google.com/rss/search?q='+encodeURIComponent(q+' when:30d')+'&'+loc},{name:'Bing News',url:'https://www.bing.com/news/search?q='+encodeURIComponent(q)+'&format=rss&mkt='+mkt}]}
async function getFeed(src){const r=await fetch(src.url,{headers:{'User-Agent':'Mozilla/5.0 (compatible; SankalpApp/1.0)',Accept:'application/rss+xml, application/xml, text/xml, */*'},signal:AbortSignal.timeout(9000)});
 if(!r.ok)throw new Error('HTTP '+r.status);let items=parseRss(await r.text(),src.name);if(src.kw)items=items.filter(a=>src.kw.test(a.headline+' '+a.summary));return items}
const newsCache=new Map();
async function loadNews(scope,cat){const hit=newsCache.get(scope+cat);if(hit&&Date.now()-hit.t<6e5)return hit.items;
 const srcs=sourcesFor(scope,cat),res=await Promise.allSettled(srcs.map(getFeed));
 res.forEach((r,i)=>{if(r.status==='rejected')log('warn','news source failed',{src:srcs[i].name+' '+srcs[i].url.slice(0,90),err:String((r.reason&&r.reason.message)||r.reason)})});
 if(!res.some(r=>r.status==='fulfilled'))return null;
 const seen=new Set(),items=res.flatMap(r=>r.status==='fulfilled'?r.value:[]).filter(a=>{const k=a.headline.toLowerCase();return!seen.has(k)&&seen.add(k)}).sort((a,b)=>(b.published_at||'').localeCompare(a.published_at||''));
 newsCache.set(scope+cat,{t:Date.now(),items});return items}
// Each article shows headline, summary (when the source gives one), source, date, link and the time it was retrieved.
app.get('/api/current-affairs',auth,newsLim,async(q,s)=>{
 const scope=q.query.scope==='international'?'international':'india',cat=CA[scope][q.query.category]?q.query.category:'all',w={'1d':1,'7d':7,'30d':30}[q.query.window]||7;
 try{const items=await loadNews(scope,cat);if(!items)throw new Error('all news sources failed');const cut=Date.now()-w*864e5,at=new Date().toISOString();
  s.json({retrieved_at:at,articles:items.filter(a=>!a.published_at||new Date(a.published_at)>=cut).slice(0,80).map(a=>({...a,retrieved_at:at}))})}
 catch(e){log('error','current affairs failed',{id:q.rid,err:e&&e.message});s.status(502).json({error:'Current information could not be retrieved right now'})}});
// Optional diagnostic page (off unless NEWS_DEBUG=1 is set): shows which sources answer from this server. Public feed addresses only.
if(process.env.NEWS_DEBUG==='1')app.get('/api/news-debug',newsLim,async(q,s)=>{const out=[];for(const scope of['india','international']){const srcs=sourcesFor(scope,'all'),res=await Promise.allSettled(srcs.map(getFeed));
 srcs.forEach((x,i)=>out.push({scope,source:x.name,url:x.url.slice(0,110),ok:res[i].status==='fulfilled',items:res[i].status==='fulfilled'?res[i].value.length:0,error:res[i].status==='rejected'?String((res[i].reason&&res[i].reason.message)||res[i].reason):undefined}))}
 s.json({checked_at:new Date().toISOString(),results:out})});

// ================= MOCK TESTS =================
// The student's own question bank (typed in, or pasted from the official PYQ papers) plus timed tests that follow the real Prelims marking.
// Nothing is built in: no question appears here unless the student added or imported it, so nothing pretends to be a PYQ.
db.exec(`CREATE TABLE IF NOT EXISTS mock_questions(id INTEGER PRIMARY KEY,user_id INT,text TEXT,opts TEXT,answer TEXT,subject TEXT DEFAULT '',topic TEXT DEFAULT '',source TEXT DEFAULT '',explanation TEXT DEFAULT '',created_at TEXT);
CREATE INDEX IF NOT EXISTS i_mq ON mock_questions(user_id);
CREATE TABLE IF NOT EXISTS mock_tests(id INTEGER PRIMARY KEY,user_id INT,title TEXT,pattern TEXT,status TEXT DEFAULT 'in_progress',started_at TEXT,finished_at TEXT,duration_sec INT,n INT,marks REAL,neg REAL,snapshot TEXT,answers TEXT,score REAL,max_score REAL,correct INT,wrong INT,unattempted INT,used_sec INT,overtime INT DEFAULT 0);
CREATE INDEX IF NOT EXISTS i_mt ON mock_tests(user_id)`);
// Ready-made practice sets (backend/practice/*.json): written for Sankalp from the UPSC syllabus, one set per subject.
// They are NOT previous-year questions and are labelled that way everywhere.
const SETS=(()=>{const fsx=require('fs'),px=require('path'),dir=px.join(__dirname,'practice'),out=new Map();let files=[];try{files=fsx.readdirSync(dir).filter(f=>/\.json$/i.test(f)).sort()}catch{}
 for(const f of files){try{const d=JSON.parse(fsx.readFileSync(px.join(dir,f),'utf8')),qs=(d.questions||[]).filter(q=>q&&typeof q.text==='string'&&Array.isArray(q.opts)&&q.opts.length===4&&/^[ABCD]$/.test(q.answer));
  if(!d.id||!qs.length)throw new Error('empty or invalid set');
  out.set(d.id,{id:d.id,subject:d.subject||'',title:d.title||d.id,description:d.description||'',questions:qs.map((q,i)=>({id:d.id+'-'+(i+1),text:q.text,opts:q.opts,answer:q.answer,subject:d.subject||'',topic:q.topic||'',source:'Sankalp practice set',explanation:q.explanation||'',builtin:true}))})}
 catch(e){log('error','practice set not loaded',{file:f,err:e.message})}}
 return out})();
const mockLim=lim(60000,60);
// Prelims pattern: GS Paper I = 100 questions, 200 marks, 2 hours. CSAT = 80 questions, 200 marks, 2 hours (qualifying, 33%). Wrong answers lose one third of the marks of that question.
const PATTERNS={gs:{title:'Prelims GS Paper I pattern',q:100,min:120,marks:2},csat:{title:'CSAT (Paper II) pattern',q:80,min:120,marks:2.5},custom:{title:'Custom test',q:0,min:0,marks:1}};
const mkR2=x=>Math.round(x*100)/100,mkNorm=x=>String(x==null?'':x).replace(/\s+/g,' ').trim(),mkJ=(t,d)=>{try{return JSON.parse(t)}catch{return d}},MKMAX=3000;
const mkShuffle=a=>{for(let i=a.length-1;i>0;i--){const j=crypto.randomInt(i+1);[a[i],a[j]]=[a[j],a[i]]}return a};

// --- reading pasted question papers ---
function mkKey(t){const m={};for(const x of String(t||'').matchAll(/(\d{1,3})\s*[-\u2013\u2014:.)=]*\s*\(?\s*([a-dA-D])\s*\)?(?![a-zA-Z])/g))if(!(x[1] in m))m[+x[1]]=x[2].toUpperCase();return m}
function mkOpts(joined){ // finds the last complete (a) (b) (c) (d) run; returns the question text and the four options
 for(const re of[/(^|\s)\(\s*([a-dA-D])\s*\)\s*/g,/(^|\n)\s*([a-dA-D])\s*[.)]\s+/g]){
  const ms=[...joined.matchAll(re)].map(m=>({l:m[2].toLowerCase(),start:m.index+m[1].length,end:m.index+m[0].length}));
  for(let i=ms.length-4;i>=0;i--)if(ms[i].l==='a'&&ms[i+1].l==='b'&&ms[i+2].l==='c'&&ms[i+3].l==='d'){
   const o=[0,1,2,3].map(k=>{let t=joined.slice(ms[i+k].end,k<3?ms[i+k+1].start:joined.length);if(k===3){const ln=t.split('\n'),z=ln.findIndex((x,j)=>j>0&&!x.trim());t=ln.slice(0,z>0?Math.min(z,2):2).join(' ')}return mkNorm(t)});
   return{q:mkNorm(joined.slice(0,ms[i].start)),opts:o}}}
 return null}
function mkNumbered(text){ // "1. question ... (a) .. (d)"; a new question starts only after the previous one already has option (d), so numbered statements stay inside their question
 const blocks=[];let cur=null,last=0;
 for(const ln of String(text).replace(/\r/g,'').split('\n')){const m=ln.match(/^\s*(\d{1,3})\s*[.)]\s+(.*)$/),hasD=cur&&/(^|\s)\(\s*d\s*\)|(^|\n)\s*d\s*[.)]\s/i.test(cur.lines.join('\n'));
  if(m&&(!cur||(+m[1]===last+1&&hasD))){cur={num:+m[1],lines:[m[2]]};blocks.push(cur);last=+m[1];continue}
  if(cur)cur.lines.push(ln)}
 return blocks}
function mkBlocks(text){ // "Q: ... A) .. B) .. Ans: C"
 return String(text).replace(/\r/g,'').split(/^\s*Q(?:uestion)?\s*\d*\s*[:.)]\s*/im).slice(1).map((blk,i)=>{const meta={},body=[];
  for(const ln of blk.split('\n')){const m=ln.match(/^\s*(Ans(?:wer)?|Key|Exp(?:lanation)?|Subject|Topic|Source)\s*[:=]\s*(.*)$/i);if(m)meta[m[1].slice(0,3).toLowerCase()]=m[2].trim();else body.push(ln)}
  return{n:i+1,so:mkOpts(body.join('\n')),meta}})}
function mkParse(text,keyText,def){
 const t=String(text||'').slice(0,90000).split('\n').filter(l=>!/^\s*[-\u2013\u2014]\s*\d+\s*[-\u2013\u2014]\s*$|^\s*page\s+\d+(\s+of\s+\d+)?\s*$|^\s*test booklet/i.test(l)).join('\n'),key=mkKey(keyText),d=def||{}; // drops page numbers and booklet headers that come with a pasted PDF
 const items=(/^\s*Q(?:uestion)?\s*\d*\s*[:.)]/im.test(t)?mkBlocks(t):mkNumbered(t).map(b=>({n:b.num,so:mkOpts(b.lines.join('\n')),meta:{}}))).slice(0,200);
 const out=[],skipped=[];
 for(const it of items){const so=it.so;
  if(!so){skipped.push({n:it.n,reason:'Could not find the four options (a) to (d)'});continue}
  if(so.q.length<5){skipped.push({n:it.n,reason:'The question text is empty'});continue}
  if(so.opts.some(o=>!o)){skipped.push({n:it.n,reason:'One of the options is empty'});continue}
  const am=String(it.meta.ans||it.meta.key||'').match(/^\(?\s*([a-dA-D])\b/),ans=am?am[1].toUpperCase():key[it.n]||null;
  if(!ans){skipped.push({n:it.n,reason:'No answer found for this question'});continue}
  out.push({text:so.q.slice(0,2000),opts:so.opts.map(o=>o.slice(0,500)),answer:ans,subject:mkNorm(it.meta.sub||d.subject).slice(0,60),topic:mkNorm(it.meta.top||d.topic).slice(0,60),source:mkNorm(it.meta.sou||d.source).slice(0,80),explanation:mkNorm(it.meta.exp).slice(0,1500)})}
 return{questions:out,skipped,found:items.length}}
function mkClean(b){b=b||{};const text=mkNorm(b.text).slice(0,2000),opts=(Array.isArray(b.opts)?b.opts:[]).slice(0,4).map(o=>mkNorm(o).slice(0,500)),ans=String(b.answer||'').toUpperCase();
 if(text.length<5)return{err:'Type the question (at least 5 characters)'};
 if(opts.length!==4||opts.some(o=>!o))return{err:'Fill in all four options A to D'};
 if(!/^[ABCD]$/.test(ans))return{err:'Choose the correct answer (A, B, C or D)'};
 return{q:{text,opts,answer:ans,subject:mkNorm(b.subject).slice(0,60),topic:mkNorm(b.topic).slice(0,60),source:mkNorm(b.source).slice(0,80),explanation:mkNorm(b.explanation).slice(0,1500)}}}
function mkSave(uid,list){const have=new Set(db.prepare('SELECT text FROM mock_questions WHERE user_id=?').all(uid).map(r=>r.text.toLowerCase()));let room=MKMAX-db.prepare('SELECT COUNT(*) n FROM mock_questions WHERE user_id=?').get(uid).n,added=0,dup=0,over=0;
 const ins=db.prepare('INSERT INTO mock_questions(user_id,text,opts,answer,subject,topic,source,explanation,created_at) VALUES(?,?,?,?,?,?,?,?,?)'),now=new Date().toISOString();
 db.exec('BEGIN');try{for(const x of list){const k=x.text.toLowerCase();if(have.has(k)){dup++;continue}if(room<=0){over++;continue}ins.run(uid,x.text,JSON.stringify(x.opts),x.answer,x.subject,x.topic,x.source,x.explanation,now);have.add(k);room--;added++}db.exec('COMMIT')}catch(e){try{db.exec('ROLLBACK')}catch{}throw e}
 return{added,duplicates:dup,over_limit:over}}
const mkOut=r=>({id:r.id,text:r.text,opts:mkJ(r.opts,[]),answer:r.answer,subject:r.subject,topic:r.topic,source:r.source,explanation:r.explanation});
const mkOwn=(id,uid)=>db.prepare('SELECT * FROM mock_questions WHERE id=? AND user_id=?').get(id,uid);

app.get('/api/mock/bank',auth,mockLim,(q,s)=>{const u=q.uid,g=c=>db.prepare("SELECT MIN("+c+") name,COUNT(*) n FROM mock_questions WHERE user_id=? AND "+c+"!='' GROUP BY lower("+c+") ORDER BY n DESC LIMIT 30").all(u);
 s.json({total:db.prepare('SELECT COUNT(*) n FROM mock_questions WHERE user_id=?').get(u).n,untagged:db.prepare("SELECT COUNT(*) n FROM mock_questions WHERE user_id=? AND subject=''").get(u).n,by_source:g('source'),by_subject:g('subject'),limit:MKMAX})});
app.get('/api/mock/questions',auth,mockLim,(q,s)=>{const n=Math.min(50,Math.max(1,parseInt(q.query.limit)||20)),off=Math.max(0,parseInt(q.query.offset)||0);let w='user_id=?';const a=[q.uid];
 if(q.query.source){w+=' AND lower(source)=lower(?)';a.push(mkNorm(q.query.source))}if(q.query.subject){w+=' AND lower(subject)=lower(?)';a.push(mkNorm(q.query.subject))}
 s.json({total:db.prepare('SELECT COUNT(*) n FROM mock_questions WHERE '+w).get(...a).n,items:db.prepare('SELECT * FROM mock_questions WHERE '+w+' ORDER BY id DESC LIMIT ? OFFSET ?').all(...a,n,off).map(mkOut)})});
app.post('/api/mock/questions/preview',auth,mockLim,(q,s)=>{const b=q.body||{},r=mkParse(b.text,b.key,b);s.json({found:r.found,ready:r.questions.length,skipped:r.skipped.slice(0,12),skipped_total:r.skipped.length,sample:r.questions.slice(0,3)})});
app.post('/api/mock/questions/import',auth,mockLim,(q,s)=>{const b=q.body||{},r=mkParse(b.text,b.key,b);
 if(!r.questions.length)return s.status(400).json({error:'No usable questions were found. Check the format and the answer key.'});
 try{const res=mkSave(q.uid,r.questions);track('mock_import');s.json({...res,skipped:r.skipped.length})}catch(e){log('error','mock import failed',{id:q.rid,err:e&&e.message});s.status(500).json({error:'Could not save the questions. Nothing was added.'})}});
app.post('/api/mock/questions',auth,mockLim,(q,s)=>{const c=mkClean(q.body);if(c.err)return s.status(400).json({error:c.err});const r=mkSave(q.uid,[c.q]);
 if(r.duplicates)return s.status(400).json({error:'That question is already in your bank'});if(r.over_limit)return s.status(400).json({error:'Your question bank is full ('+MKMAX+' questions)'});s.json({ok:true})});
app.put('/api/mock/questions/:id',auth,mockLim,(q,s)=>{const r=mkOwn(q.params.id,q.uid);if(!r)return s.status(404).json({error:'Not found'});const c=mkClean({...mkOut(r),...(q.body||{})});if(c.err)return s.status(400).json({error:c.err});
 db.prepare('UPDATE mock_questions SET text=?,opts=?,answer=?,subject=?,topic=?,source=?,explanation=? WHERE id=?').run(c.q.text,JSON.stringify(c.q.opts),c.q.answer,c.q.subject,c.q.topic,c.q.source,c.q.explanation,r.id);s.json({ok:true})});
app.delete('/api/mock/questions/:id',auth,mockLim,(q,s)=>s.json({deleted:db.prepare('DELETE FROM mock_questions WHERE id=? AND user_id=?').run(q.params.id,q.uid).changes}));
app.post('/api/mock/questions/remove-source',auth,mockLim,(q,s)=>{const src=mkNorm((q.body||{}).source);if(!src)return s.status(400).json({error:'Choose a source'});
 s.json({removed:db.prepare('DELETE FROM mock_questions WHERE user_id=? AND lower(source)=lower(?)').run(q.uid,src).changes})});

// --- taking a test ---
app.get('/api/mock/sets',auth,mockLim,(q,s)=>s.json({items:[...SETS.values()].map(x=>({id:x.id,subject:x.subject,title:x.title,count:x.questions.length,minutes:Math.ceil(x.questions.length*1.2),topics:[...new Set(x.questions.map(y=>y.topic).filter(Boolean))],note:x.description}))}));
app.post('/api/mock/start',auth,mockLim,(q,s)=>{const b=q.body||{};
 if(b.set!==undefined){const set=SETS.get(String(b.set));if(!set)return s.status(400).json({error:'That practice set was not found'});
  // a ready-made set uses every question in it, in random order, with Prelims GS marking (+2, minus one third) and 1.2 minutes per question
  const picks=mkShuffle(set.questions.slice()),n=picks.length,minutes=Math.ceil(n*1.2),marks=2,neg=b.negative===false?0:mkR2(marks/3*1000)/1000,now=new Date().toISOString();
  db.prepare("DELETE FROM mock_tests WHERE user_id=? AND status='in_progress'").run(q.uid);
  const id=db.prepare('INSERT INTO mock_tests(user_id,title,pattern,started_at,duration_sec,n,marks,neg,snapshot) VALUES(?,?,?,?,?,?,?,?,?)').run(q.uid,set.title,'set',now,minutes*60,n,marks,neg,JSON.stringify(picks)).lastInsertRowid;
  return s.json({test:{id,title:set.title,pattern:'set',n,duration_sec:minutes*60,marks,neg,started_at:now},questions:picks.map(x=>({id:x.id,text:x.text,opts:x.opts})),note:null})}
 const pat=PATTERNS[b.pattern];if(!pat)return s.status(400).json({error:'Choose a test type'});
 let w='user_id=?';const a=[q.uid];if(mkNorm(b.subject)){w+=' AND lower(subject)=lower(?)';a.push(mkNorm(b.subject))}if(mkNorm(b.source)){w+=' AND lower(source)=lower(?)';a.push(mkNorm(b.source))}
 const rows=db.prepare('SELECT * FROM mock_questions WHERE '+w).all(...a);
 if(rows.length<5)return s.status(400).json({error:'Add at least 5 questions to your question bank first (or widen the filter).'});
 const want=pat.q||Math.max(5,Math.min(200,parseInt(b.count)||20)),n=Math.min(want,rows.length),picks=mkShuffle(rows).slice(0,n);
 const minutes=pat.q?Math.max(5,Math.round(n*pat.min/pat.q)):Math.max(5,Math.min(300,parseInt(b.minutes)||Math.ceil(n*1.2))),neg=b.negative===false?0:mkR2(pat.marks/3*1000)/1000;
 const title=pat.title+(pat.q&&n<pat.q?' ('+n+' questions)':pat.q?'':' ('+n+' questions)'),now=new Date().toISOString();
 const snap=picks.map(r=>({id:r.id,text:r.text,opts:mkJ(r.opts,[]),answer:r.answer,subject:r.subject,topic:r.topic,source:r.source,explanation:r.explanation}));
 db.prepare("DELETE FROM mock_tests WHERE user_id=? AND status='in_progress'").run(q.uid); // only one test runs at a time
 const id=db.prepare('INSERT INTO mock_tests(user_id,title,pattern,started_at,duration_sec,n,marks,neg,snapshot) VALUES(?,?,?,?,?,?,?,?,?)').run(q.uid,title,b.pattern,now,minutes*60,n,pat.marks,neg,JSON.stringify(snap)).lastInsertRowid;
 s.json({test:{id,title,pattern:b.pattern,n,duration_sec:minutes*60,marks:pat.marks,neg,started_at:now},questions:snap.map(x=>({id:x.id,text:x.text,opts:x.opts})),
  note:pat.q&&n<pat.q?'Your bank has only '+rows.length+' matching questions, so this is a shorter test and the time is scaled to match.':null})});
function mkScore(t,given){const snap=mkJ(t.snapshot,[]),subj={},grp={},review=[];let correct=0,wrong=0,un=0;
 for(const x of snap){const a=String(given[x.id]||'').toUpperCase(),mine=/^[ABCD]$/.test(a)?a:null,ok=mine?mine===x.answer:null;if(mine){ok?correct++:wrong++}else un++;
  const sj=x.subject||'Not tagged',g=subj[sj]=subj[sj]||{subject:sj,total:0,attempted:0,correct:0,wrong:0};g.total++;if(mine){g.attempted++;ok?g.correct++:g.wrong++}
  if(mine&&x.subject){const tp=x.builtin?'':x.topic,k=x.subject.toLowerCase()+'|'+tp.toLowerCase(),h=grp[k]=grp[k]||{subject:x.subject,topic:tp,attempted:0,correct:0};h.attempted++;if(ok)h.correct++}
  review.push({id:x.id,text:x.text,opts:x.opts,answer:x.answer,your:mine,correct:ok,subject:x.subject,topic:x.topic,source:x.source,explanation:x.explanation})}
 const attempted=correct+wrong;
 return{score:mkR2(correct*t.marks-wrong*t.neg),max_score:mkR2(snap.length*t.marks),correct,wrong,unattempted:un,attempted,accuracy:attempted?Math.round(100*correct/attempted):null,attempt_rate:snap.length?Math.round(100*attempted/snap.length):0,
  by_subject:Object.values(subj).map(g=>({...g,accuracy:g.attempted?Math.round(100*g.correct/g.attempted):null})).sort((a,b)=>b.total-a.total),review,groups:Object.values(grp)}}
const mkHead=t=>({id:t.id,title:t.title,pattern:t.pattern,n:t.n,marks:t.marks,neg:t.neg,duration_sec:t.duration_sec,used_sec:t.used_sec,finished_at:t.finished_at,overtime:!!t.overtime});
const mkTopic=(uid,sub,name)=>{const r=db.prepare('SELECT id FROM topics WHERE user_id=? AND lower(subject)=lower(?) AND lower(name)=lower(?)').get(uid,sub,name||'');if(r)return r.id;
 if(db.prepare('SELECT COUNT(*) n FROM topics WHERE user_id=?').get(uid).n>=300)return null;return db.prepare('INSERT INTO topics(user_id,subject,name) VALUES(?,?,?)').run(uid,sub,name||'').lastInsertRowid};
app.post('/api/mock/tests/:id/submit',auth,mockLim,(q,s)=>{const t=db.prepare('SELECT * FROM mock_tests WHERE id=? AND user_id=?').get(q.params.id,q.uid);
 if(!t)return s.status(404).json({error:'Test not found'});if(t.status!=='in_progress')return s.status(400).json({error:'This test was already submitted'});
 const given=q.body&&q.body.answers&&typeof q.body.answers==='object'?q.body.answers:{},sc=mkScore(t,given),now=new Date(),elapsed=(now-new Date(t.started_at))/1000,used=Math.round(Math.min(elapsed,t.duration_sec)),over=elapsed>t.duration_sec+120?1:0,logged=[];
 try{db.exec('BEGIN');
  db.prepare("UPDATE mock_tests SET status='done',finished_at=?,answers=?,score=?,max_score=?,correct=?,wrong=?,unattempted=?,used_sec=?,overtime=? WHERE id=?").run(now.toISOString(),JSON.stringify(given),sc.score,sc.max_score,sc.correct,sc.wrong,sc.unattempted,used,over,t.id);
  // every attempted, subject-tagged question feeds the student's performance (weak topics, revision, progress)
  for(const g of sc.groups){const tid=mkTopic(q.uid,g.subject,g.topic);if(!tid)continue;db.prepare('INSERT INTO attempts(user_id,topic_id,correct,total,source,at) VALUES(?,?,?,?,?,?)').run(q.uid,tid,g.correct,g.attempted,('Mock: '+t.title).slice(0,60),now.toISOString());logged.push(g.topic||g.subject)}
  db.exec('COMMIT')}catch(e){try{db.exec('ROLLBACK')}catch{}log('error','mock submit failed',{id:q.rid,err:e&&e.message});return s.status(500).json({error:'Could not save your result. Your answers were not lost: try submitting again.'})}
 track('mock_test_done');const {review,groups,...rest}=sc;s.json({result:{...mkHead({...t,used_sec:used,finished_at:now.toISOString(),overtime:over}),...rest,logged_to:[...new Set(logged)]},review})});
app.get('/api/mock/tests',auth,mockLim,(q,s)=>s.json({items:db.prepare("SELECT id,title,pattern,finished_at,score,max_score,correct,wrong,unattempted,used_sec,duration_sec,n FROM mock_tests WHERE user_id=? AND status='done' ORDER BY id DESC LIMIT 50").all(q.uid)}));
app.get('/api/mock/tests/:id',auth,mockLim,(q,s)=>{const t=db.prepare("SELECT * FROM mock_tests WHERE id=? AND user_id=? AND status='done'").get(q.params.id,q.uid);if(!t)return s.status(404).json({error:'Test not found'});
 const {review,groups,...rest}=mkScore(t,mkJ(t.answers,{}));s.json({result:{...mkHead(t),...rest},review})});
app.delete('/api/mock/tests/:id',auth,mockLim,(q,s)=>s.json({deleted:db.prepare('DELETE FROM mock_tests WHERE id=? AND user_id=?').run(q.params.id,q.uid).changes}));

app.use('/api',(q,s)=>s.status(404).json({error:'That page or action does not exist'}));
app.use((e,q,s,n)=>{ // never send stack traces or internal details to the app; log them (redacted) with a reference the user can quote
 if(e&&e.type==='entity.parse.failed')return s.status(400).json({error:'The request could not be read'});
 if(e&&e.type==='entity.too.large')return s.status(413).json({error:'The request is too large'});
 log('error','unhandled error',{id:q.rid,method:q.method,path:q.path,err:e&&e.message});
 s.status(500).json({error:'Something went wrong. Please try again. (reference '+q.rid+')'})});
if(require.main===module)app.listen(process.env.PORT||4000,'0.0.0.0',()=>console.log('SANKALP backend on port '+(process.env.PORT||4000)));
app.parseRss=parseRss;app.practiceSets=[...SETS.values()];app.feedsFor=(scope,cat)=>((FEEDS[scope]||{})[cat]||[]).map(f=>f[1]);app.db=db;module.exports=app;
