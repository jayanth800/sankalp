require('dotenv').config();
const express=require('express'),cors=require('cors'),rate=require('express-rate-limit'),bcrypt=require('bcryptjs'),jwt=require('jsonwebtoken'),{DatabaseSync}=require('node:sqlite');
const SECRET=process.env.AUTH_SECRET;
if(!SECRET){console.error('Set AUTH_SECRET in backend/.env');process.exit(1)}
const db=new DatabaseSync(process.env.DB_FILE||'sankalp.db');
db.exec(`
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY,email TEXT UNIQUE,pass TEXT,name TEXT);
CREATE TABLE IF NOT EXISTS profiles(user_id INTEGER PRIMARY KEY,exam TEXT,target_year INT,exam_date TEXT,level TEXT,hours REAL,preferred_time TEXT,subjects TEXT,weak_topics TEXT,completed_topics TEXT);
CREATE TABLE IF NOT EXISTS topics(id INTEGER PRIMARY KEY,subject TEXT,name TEXT,UNIQUE(subject,name));
CREATE TABLE IF NOT EXISTS tasks(id INTEGER PRIMARY KEY,user_id INT,date TEXT,topic_id INT,kind TEXT,minutes INT,priority TEXT,status TEXT DEFAULT 'not_started',started_at TEXT,completed_at TEXT,actual_minutes INT,reason TEXT,custom INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS attempts(id INTEGER PRIMARY KEY,user_id INT,topic_id INT,correct INT,total INT,source TEXT,at TEXT);
CREATE INDEX IF NOT EXISTS i_tasks ON tasks(user_id,date);CREATE INDEX IF NOT EXISTS i_att ON attempts(user_id,topic_id);`);
try{db.exec('ALTER TABLE tasks ADD COLUMN custom INTEGER DEFAULT 0')}catch{} // older databases
// Older databases: rename subjects so they match the main-subject list (progress and history are kept)
{const RN={'Science & Technology':'General Science','Environment':'Environment and Ecology'};
 for(const[o,n]of Object.entries(RN))db.prepare('UPDATE OR IGNORE topics SET subject=? WHERE subject=?').run(n,o);
 for(const p of db.prepare('SELECT user_id,subjects FROM profiles').all()){let a=[];try{a=JSON.parse(p.subjects)||[]}catch{}
  db.prepare('UPDATE profiles SET subjects=? WHERE user_id=?').run(JSON.stringify(a.map(x=>RN[x]||x)),p.user_id)}}
// The six main subjects
const TAX={Polity:['Fundamental Rights','Parliament','President & Governor','Judiciary','Constitutional Bodies','Federalism'],
History:['Ancient India','Medieval India','Modern India','Art & Culture'],
Geography:['Physical Geography','Indian Geography','Climatology','Agriculture'],
Economy:['Monetary Policy','Fiscal Policy','Banking','External Sector','Inflation'],
'Environment and Ecology':['Ecology','Biodiversity','Climate Change','Environmental Conservation'],
'General Science':['Physics','Chemistry','Biology','Space','Biotechnology','Defence Technology','IT & AI']};
const ins=db.prepare('INSERT OR IGNORE INTO topics(subject,name) VALUES(?,?)');
for(const[s,l]of Object.entries(TAX))for(const n of l)ins.run(s,n);

const app=express();app.set('trust proxy',1);app.use(cors());app.use(express.json({limit:'100kb'}));
app.use(rate({windowMs:60000,max:120}));
const auth=(q,s,n)=>{try{q.uid=jwt.verify((q.headers.authorization||'').slice(7),SECRET).uid;n()}catch{s.status(401).json({error:'Please log in again'})}};
const sign=id=>jwt.sign({uid:id},SECRET,{expiresIn:'30d'});
const today=()=>new Date().toISOString().slice(0,10);
const J=v=>{try{return JSON.parse(v)||[]}catch{return[]}};

app.get('/api/health',(q,s)=>s.json({ok:true,time:new Date().toISOString()}));
app.post('/api/auth/register',(q,s)=>{const{email,password,name}=q.body||{};
 if(!/^\S+@\S+\.\S+$/.test(email||'')||String(password||'').length<8)return s.status(400).json({error:'Valid email and 8+ character password required'});
 if(db.prepare('SELECT 1 FROM users WHERE email=?').get(email))return s.status(409).json({error:'Email already registered'});
 const id=db.prepare('INSERT INTO users(email,pass,name) VALUES(?,?,?)').run(email,bcrypt.hashSync(password,10),String(name||'').slice(0,60)).lastInsertRowid;
 s.json({token:sign(id)})});
app.post('/api/auth/login',(q,s)=>{const{email,password}=q.body||{};const u=db.prepare('SELECT * FROM users WHERE email=?').get(email||'');
 if(!u||!bcrypt.compareSync(String(password||''),u.pass))return s.status(401).json({error:'Wrong email or password'});s.json({token:sign(u.id)})});

const getProfile=uid=>{const p=db.prepare('SELECT * FROM profiles WHERE user_id=?').get(uid);
 return p&&{...p,subjects:J(p.subjects),weak_topics:J(p.weak_topics),completed_topics:J(p.completed_topics)}};
app.get('/api/profile',auth,(q,s)=>s.json({profile:getProfile(q.uid)||null}));
app.put('/api/profile',auth,(q,s)=>{const b=q.body||{},h=Number(b.hours);
 if(!(h>0&&h<=16))return s.status(400).json({error:'Study hours must be between 1 and 16'});
 db.prepare(`INSERT INTO profiles VALUES(?,?,?,?,?,?,?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET exam=excluded.exam,target_year=excluded.target_year,exam_date=excluded.exam_date,level=excluded.level,hours=excluded.hours,preferred_time=excluded.preferred_time,subjects=excluded.subjects,weak_topics=excluded.weak_topics,completed_topics=excluded.completed_topics`)
 .run(q.uid,b.exam||'UPSC Civil Services',Number(b.target_year)||null,b.exam_date||null,b.level||'Beginner',h,b.preferred_time||'Flexible',JSON.stringify(b.subjects||[]),JSON.stringify(b.weak_topics||[]),JSON.stringify(b.completed_topics||[]));
 s.json({profile:getProfile(q.uid)})});
app.get('/api/topics',auth,(q,s)=>s.json({topics:db.prepare('SELECT * FROM topics ORDER BY subject,name').all()}));

function stats(uid){return db.prepare(`SELECT t.id,t.subject,t.name,
 (SELECT MAX(completed_at) FROM tasks k WHERE k.user_id=? AND k.topic_id=t.id AND k.status='completed') last_studied,
 (SELECT COUNT(*) FROM tasks k WHERE k.user_id=? AND k.topic_id=t.id AND k.status='completed') done,
 (SELECT SUM(correct) FROM attempts a WHERE a.user_id=? AND a.topic_id=t.id) c,
 (SELECT SUM(total) FROM attempts a WHERE a.user_id=? AND a.topic_id=t.id) n FROM topics t`).all(uid,uid,uid,uid)
 .map(r=>({...r,accuracy:r.n?Math.round(100*r.c/r.n):null,days:r.last_studied?Math.floor((Date.now()-new Date(r.last_studied))/864e5):null}))}

// Adaptive plan: missed tasks are marked 'missed' (history kept); topics are re-ranked by weakness + time since studied.
function generate(uid,date,subjects){const p=getProfile(uid);if(!p)throw new Error('Set up your profile first');
 db.prepare("UPDATE tasks SET status='missed' WHERE user_id=? AND date<? AND status IN('not_started','in_progress')").run(uid,today());
 db.prepare("DELETE FROM tasks WHERE user_id=? AND date=? AND status='not_started' AND COALESCE(custom,0)=0").run(uid,date);
 const kept=db.prepare('SELECT * FROM tasks WHERE user_id=? AND date=?').all(uid,date);
 let left=Math.round(p.hours*60)-kept.reduce((a,t)=>a+t.minutes,0);const add=db.prepare('INSERT INTO tasks(user_id,date,topic_id,kind,minutes,priority,reason) VALUES(?,?,?,?,?,?,?)');
 if(!kept.some(t=>t.kind==='current_affairs')&&left>=30){add.run(uid,date,null,'current_affairs',30,'Medium','Daily current-affairs reading');left-=30}
 const inPlan=new Set(kept.map(t=>t.topic_id)),want=Array.isArray(subjects)&&subjects.length?new Set(subjects):null;
 const ranked=stats(uid).filter(t=>!inPlan.has(t.id)&&(!want||want.has(t.subject))).map(t=>{const studied=t.done>0||p.completed_topics.includes(t.name);
  let sc=(t.accuracy!==null&&t.n>=5)?(1-t.accuracy/100)*2:0.5;
  sc+=t.days===null?(studied?0.2:1):Math.min(t.days/7,2);
  if(p.weak_topics.includes(t.name))sc+=0.5;if(p.subjects.includes(t.subject))sc+=0.3;if(t.days===0&&date===today())sc-=1;
  const rev=studied&&((t.accuracy!==null&&t.n>=5&&t.accuracy<60)||(t.days!==null&&t.days>=7));
  const why=rev?(t.accuracy!==null&&t.accuracy<60?`Recent accuracy ${t.accuracy}% - needs revision`:`Last studied ${t.days} days ago`):(studied?'Reinforce':'New topic');
  return{t,sc,rev,why}}).sort((a,b)=>b.sc-a.sc);
 // every main subject gets a slot today (best topic per subject, highest priority first); subjects already in today's plan are skipped
 const subOf=db.prepare('SELECT subject FROM topics WHERE id=?'),seenSub=new Set(kept.filter(t=>t.topic_id).map(t=>(subOf.get(t.topic_id)||{}).subject)),firsts=[];
 for(const r of ranked)if(!seenSub.has(r.t.subject)){seenSub.add(r.t.subject);firsts.push(r)}
 const n=Math.min(firsts.length,Math.floor(left/20));
 if(n>0){const slot=Math.min(60,Math.floor(left/n/5)*5),extra=Math.max(0,Math.min(left-slot*n,60-slot));
  firsts.slice(0,n).forEach((r,i)=>add.run(uid,date,r.t.id,r.rev?'revision':'study',slot+(i===0?extra:0),r.sc>2?'High':r.sc>1?'Medium':'Low',r.why))}}
const tasksFor=(uid,date)=>db.prepare("SELECT k.*,t.subject,t.name topic FROM tasks k LEFT JOIN topics t ON t.id=k.topic_id WHERE k.user_id=? AND k.date=? ORDER BY k.id").all(uid,date);
app.post('/api/study-plan',auth,(q,s)=>{const d=(q.body&&q.body.date)||today();try{generate(q.uid,d,(q.body||{}).subjects);s.json({tasks:tasksFor(q.uid,d)})}catch(e){s.status(400).json({error:e.message})}});
app.get('/api/study-plan',auth,(q,s)=>{const d=q.query.date||today();s.json({date:d,tasks:tasksFor(q.uid,d)})});
app.get('/api/week',auth,(q,s)=>{const from=new Date(Date.now()-6*864e5).toISOString().slice(0,10);
 const r=db.prepare("SELECT COUNT(*) planned,SUM(status='completed') completed,SUM(minutes) planned_min,SUM(COALESCE(actual_minutes,0)) actual_min,SUM(kind='revision' AND status='completed') revisions,SUM(kind='current_affairs' AND status='completed') ca FROM tasks WHERE user_id=? AND date>=?").get(q.uid,from);s.json(r)});
app.put('/api/study-task/:id',auth,(q,s)=>{const t=db.prepare('SELECT * FROM tasks WHERE id=? AND user_id=?').get(q.params.id,q.uid);
 if(!t)return s.status(404).json({error:'Task not found'});const st=q.body.status,now=new Date().toISOString();
 if(!['not_started','in_progress','completed','skipped'].includes(st))return s.status(400).json({error:'Invalid status'});
 if(st==='in_progress')db.prepare('UPDATE tasks SET status=?,started_at=? WHERE id=?').run(st,now,t.id);
 else if(st==='completed'){const a=t.started_at?Math.max(1,Math.round((Date.now()-new Date(t.started_at))/60000)):t.minutes;db.prepare('UPDATE tasks SET status=?,completed_at=?,actual_minutes=? WHERE id=?').run(st,now,Number(q.body.actual_minutes)||a,t.id)}
 else db.prepare('UPDATE tasks SET status=? WHERE id=?').run(st,t.id);
 s.json({task:db.prepare('SELECT * FROM tasks WHERE id=?').get(t.id)})});
app.post('/api/task/:id/reschedule',auth,(q,s)=>{const d=new Date(Date.now()+864e5).toISOString().slice(0,10);
 const r=db.prepare("UPDATE tasks SET date=?,status='not_started' WHERE id=? AND user_id=? AND status!='completed'").run(d,q.params.id,q.uid);s.json({moved:r.changes,date:d})});

// Edit, add and remove study slots (current affairs stays fixed). Edited/added slots are kept when you re-plan.
const okMin=m=>Number.isInteger(m)&&m>=5&&m<=240,topicOk=id=>Number.isInteger(id)&&!!db.prepare('SELECT 1 FROM topics WHERE id=?').get(id);
const ownTask=(q,s)=>{const t=db.prepare('SELECT * FROM tasks WHERE id=? AND user_id=?').get(q.params.id,q.uid);
 if(!t)s.status(404).json({error:'Task not found'});else if(t.kind==='current_affairs')s.status(400).json({error:'Current affairs stays the same'});
 else if(t.status==='completed')s.status(400).json({error:'Completed tasks are kept in your history'});else return t};
app.put('/api/task/:id',auth,(q,s)=>{const t=ownTask(q,s);if(!t)return;const b=q.body||{},m=b.minutes===undefined?t.minutes:Number(b.minutes),tid=b.topic_id===undefined?t.topic_id:Number(b.topic_id);
 if(!okMin(m)||!topicOk(tid))return s.status(400).json({error:'Choose a topic and 5-240 minutes'});
 db.prepare("UPDATE tasks SET minutes=?,topic_id=?,kind=?,custom=1,reason='Edited by you' WHERE id=?").run(m,tid,tid!==t.topic_id?'study':t.kind,t.id);
 s.json({task:db.prepare('SELECT * FROM tasks WHERE id=?').get(t.id)})});
app.delete('/api/task/:id',auth,(q,s)=>{const t=ownTask(q,s);if(!t)return;db.prepare('DELETE FROM tasks WHERE id=?').run(t.id);s.json({ok:true})});
app.post('/api/task',auth,(q,s)=>{const b=q.body||{},m=Number(b.minutes),tid=Number(b.topic_id),d=/^\d{4}-\d{2}-\d{2}$/.test(b.date||'')?b.date:today();
 if(!okMin(m)||!topicOk(tid))return s.status(400).json({error:'Choose a topic and 5-240 minutes'});
 const id=db.prepare("INSERT INTO tasks(user_id,date,topic_id,kind,minutes,priority,reason,custom) VALUES(?,?,?,'study',?,'Medium','Added by you',1)").run(q.uid,d,tid,m).lastInsertRowid;
 s.json({task:db.prepare('SELECT * FROM tasks WHERE id=?').get(id)})});

app.post('/api/practice',auth,(q,s)=>{const{topic_id,correct,total}=q.body||{},c=+correct,n=+total;
 if(!db.prepare('SELECT 1 FROM topics WHERE id=?').get(topic_id)||!Number.isInteger(c)||!Number.isInteger(n)||n<1||c<0||c>n)return s.status(400).json({error:'Enter a topic and valid correct/total counts'});
 db.prepare('INSERT INTO attempts(user_id,topic_id,correct,total,source,at) VALUES(?,?,?,?,?,?)').run(q.uid,topic_id,c,n,q.body.source||'PYQ',new Date().toISOString());s.json({ok:true})});

function progress(uid){const p=getProfile(uid),st=stats(uid);
 const any=st.some(t=>t.done>0||t.n)||(p&&p.completed_topics.length);
 if(!any)return{overall:null,subjects:[],message:'Not enough data yet'};
 // topic progress: studied = 50%, plus up to 50% from PYQ accuracy (50% credit if no attempts yet)
 const tp=t=>{const studied=t.done>0||(p&&p.completed_topics.includes(t.name));if(!studied)return 0;return 50+50*(t.accuracy===null?0.5:t.accuracy/100)};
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
 st.filter(t=>t.n>=5&&t.accuracy<60).forEach(t=>r.push(`Practice ${t.name} - accuracy is ${t.accuracy}%`));
 st.filter(t=>t.done>0&&t.days>=7).forEach(t=>r.push(`Revise ${t.name} - last studied ${t.days} days ago`));
 if(!tasksFor(q.uid,today()).length)r.push('Generate today\'s plan');s.json({items:r.slice(0,6)})});

app.post('/api/chat',auth,async(q,s)=>{const b=q.body||{},m=String(b.message||'').trim().slice(0,2000);
 if(!m)return s.status(400).json({error:'Message required'});
 if(!process.env.CHATBOT_URL)return s.status(503).json({error:'Chatbot not configured (set CHATBOT_URL in backend/.env)'});
 let msg=m; // real Sankalp data is attached ONLY for personal study questions, so web searches for general questions stay clean
 if(/\b(my (plan|weak|progress|performance|revision)|what should i (study|revise)|weak (areas|topics)|study today)\b/i.test(m)){
  const weak=stats(q.uid).filter(t=>t.n>=5&&t.accuracy<60).map(t=>`${t.name} (${t.accuracy}%)`),plan=tasksFor(q.uid,today()).map(t=>`${t.topic||'Current Affairs'} [${t.status}]`);
  msg=`${m}\n\n(Student's actual Sankalp data - weak topics: ${weak.join(', ')||'none recorded yet'}; today's plan: ${plan.join(', ')||'no plan generated yet'})`}
 const call=cid=>fetch(process.env.CHATBOT_URL,{method:'POST',headers:{'Content-Type':'application/json',...(process.env.CHATBOT_API_KEY?{Authorization:'Bearer '+process.env.CHATBOT_API_KEY}:{})},
  body:JSON.stringify(cid?{message:msg,conversation_id:cid}:{message:msg}),signal:AbortSignal.timeout(90000)});
 try{let r=await call(b.conversation_id);if(r.status===422&&b.conversation_id)r=await call();
  const j=await r.json();if(!r.ok||j.success===false||j.isError)throw 0;
  s.json({reply:j.answer,sources:(j.sources||[]).map(x=>({title:x.title||x.name,url:x.url,published:x.publishedDate})),retrieved_at:j.retrievedAt,conversation_id:j.conversation_id,disagreement:j.disagreement,live:!!j.requiresRetrieval})}
 catch{s.status(502).json({error:'Chatbot is unavailable right now'})}});

const dec=x=>x.replace(/<!\[CDATA\[|\]\]>/g,'').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&nbsp;/g,' ').replace(/&#(\d+);/g,(m,n)=>String.fromCharCode(+n)).replace(/&amp;/g,'&').trim();
const tag=(x,t)=>{const m=x.match(new RegExp('<'+t+'[^>]*>([\\s\\S]*?)</'+t+'>'));return m?dec(m[1]):''};
const strip=x=>x.replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim();
function parseRss(xml,srcName){const seen=new Set();return[...xml.matchAll(/<item[ >][\s\S]*?<\/item>/g)].map(m=>{const x=m[0],src=tag(x,'source')||tag(x,'News:Source')||srcName||'';let title=strip(tag(x,'title'));
 if(src&&title.endsWith(' - '+src))title=title.slice(0,-(src.length+3));const d=new Date(tag(x,'pubDate'));let sum=strip(tag(x,'description'));
 if(sum.length<25||sum.toLowerCase().startsWith(title.toLowerCase().slice(0,40)))sum='';
 return{headline:title,summary:sum.length>240?sum.slice(0,237)+'...':sum,source:src||'News',url:tag(x,'link'),published_at:isNaN(d)?null:d.toISOString()}})
 .filter(a=>a.headline&&a.url&&!seen.has(a.headline)&&seen.add(a.headline)).sort((a,b)=>(b.published_at||'').localeCompare(a.published_at||''))}
const CA={india:{all:'India government OR policy OR economy OR "Supreme Court" OR Parliament',polity:'India Parliament OR "Supreme Court" OR Constitution OR "Election Commission"',
 economy:'India economy OR RBI OR GDP OR inflation OR budget',science:'ISRO OR DRDO OR "India space" OR "India science technology"',environment:'India environment OR climate OR wildlife OR biodiversity OR pollution',
 defence:'India defence OR army OR navy OR "air force"',schemes:'India "government scheme" OR yojana OR "Union Cabinet approves"',pib:'site:pib.gov.in'},
 international:{all:'India foreign policy OR summit OR "United Nations" OR bilateral OR G20 OR BRICS',economy:'global economy OR IMF OR "World Bank" OR WTO OR trade',
 environment:'climate summit OR COP OR "UN environment" OR biodiversity',science:'space OR NASA OR "artificial intelligence" OR "science breakthrough" world',conflict:'geopolitics OR conflict OR sanctions OR "peace talks"'}};
// Publisher RSS feeds (The Hindu feed addresses checked; BBC and Al Jazeera are their standard public feeds) plus Google/Bing News searches.
// If one source blocks the server, the others still answer.
const TH='https://www.thehindu.com/',BBC='https://feeds.bbci.co.uk/news/',AJ='https://www.aljazeera.com/xml/rss/all.xml';
const NAT=[['The Hindu',TH+'news/national/feeder/default.rss']];
const FEEDS={india:{all:NAT,polity:NAT,defence:NAT,schemes:NAT,economy:[['The Hindu',TH+'business/feeder/default.rss'],['The Hindu',TH+'business/Economy/feeder/default.rss']],
 science:[['The Hindu',TH+'sci-tech/science/feeder/default.rss'],['The Hindu',TH+'sci-tech/technology/feeder/default.rss']],environment:[['The Hindu',TH+'sci-tech/energy-and-environment/feeder/default.rss']]},
 international:{all:[['BBC News',BBC+'world/rss.xml'],['Al Jazeera',AJ],['The Hindu',TH+'news/international/feeder/default.rss']],economy:[['BBC News',BBC+'business/rss.xml']],
 environment:[['BBC News',BBC+'science_and_environment/rss.xml']],science:[['BBC News',BBC+'science_and_environment/rss.xml'],['BBC News',BBC+'technology/rss.xml']],conflict:[['BBC News',BBC+'world/rss.xml'],['Al Jazeera',AJ]]}};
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
 res.forEach((r,i)=>{if(r.status==='rejected')console.error('news source failed:',srcs[i].name,srcs[i].url.slice(0,90),String((r.reason&&r.reason.message)||r.reason))});
 if(!res.some(r=>r.status==='fulfilled'))return null;
 const seen=new Set(),items=res.flatMap(r=>r.status==='fulfilled'?r.value:[]).filter(a=>{const k=a.headline.toLowerCase();return!seen.has(k)&&seen.add(k)}).sort((a,b)=>(b.published_at||'').localeCompare(a.published_at||''));
 newsCache.set(scope+cat,{t:Date.now(),items});return items}
app.get('/api/current-affairs',auth,async(q,s)=>{const scope=q.query.scope==='international'?'international':'india',cat=CA[scope][q.query.category]?q.query.category:'all',w={'1d':1,'7d':7,'30d':30}[q.query.window]||7;
 try{const items=await loadNews(scope,cat);if(!items)throw 0;const cut=Date.now()-w*864e5,at=new Date().toISOString();
  s.json({retrieved_at:at,articles:items.filter(a=>!a.published_at||new Date(a.published_at)>=cut).slice(0,25).map(a=>({...a,retrieved_at:at}))})}
 catch{s.status(502).json({error:'Current information could not be retrieved right now'})}});
// Diagnostic page: shows which news sources answer from the server (public feed addresses only, no secrets)
app.get('/api/news-debug',async(q,s)=>{const out=[];for(const scope of['india','international']){const srcs=sourcesFor(scope,'all'),res=await Promise.allSettled(srcs.map(getFeed));
 srcs.forEach((x,i)=>out.push({scope,source:x.name,url:x.url.slice(0,110),ok:res[i].status==='fulfilled',items:res[i].status==='fulfilled'?res[i].value.length:0,error:res[i].status==='rejected'?String((res[i].reason&&res[i].reason.message)||res[i].reason):undefined}))}
 s.json({checked_at:new Date().toISOString(),results:out})});

app.use((e,q,s,n)=>s.status(500).json({error:'Something went wrong'}));
if(require.main===module)app.listen(process.env.PORT||4000,'0.0.0.0',()=>console.log('SANKALP backend on port '+(process.env.PORT||4000)));
app.parseRss=parseRss;module.exports=app;
