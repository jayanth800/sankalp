// End-to-end test of the real workflow. Run: npm test
const http=require('http');let lastBody;
const mock=http.createServer((q,s)=>{let d='';q.on('data',c=>d+=c);q.on('end',()=>{lastBody=JSON.parse(d);s.setHeader('Content-Type','application/json');s.end(JSON.stringify({conversation_id:'c1',success:true,isError:false,requiresRetrieval:true,answer:'ok answer',sources:[{name:'x.com',title:'X',url:'https://x.com'}],retrievedAt:'now',disagreement:null}))})}).listen(0,()=>{process.env.CHATBOT_URL='http://localhost:'+mock.address().port;start()});
function start(){process.env.DB_FILE=':memory:';process.env.AUTH_SECRET='test-secret';
const app=require('./server');const srv=app.listen(0,async()=>{const B='http://localhost:'+srv.address().port+'/api';let tok;
const call=async(p,m='GET',b)=>{const r=await fetch(B+p,{method:m,headers:{'Content-Type':'application/json',Authorization:'Bearer '+tok},body:b&&JSON.stringify(b)});return{s:r.status,j:await r.json()}};
const ok=(n,c)=>{console.log((c?'PASS ':'FAIL ')+n);if(!c)process.exitCode=1};
tok=(await call('/auth/register','POST',{email:'a@b.com',password:'password1',name:'T'})).j.token;
ok('unauthorized blocked',(await fetch(B+'/progress')).status===401);
ok('no fake progress',(await call('/progress')).j.overall===null);
await call('/profile','PUT',{hours:3,level:'Beginner',subjects:['Polity']});
const plan=(await call('/study-plan','POST',{})).j.tasks;ok('plan generated',plan.length>=3);
const t=plan.find(x=>x.topic);await call('/study-task/'+t.id,'PUT',{status:'in_progress'});
await call('/study-task/'+t.id,'PUT',{status:'completed'});
ok('progress computed',(await call('/progress')).j.overall>0);
await call('/practice','POST',{topic_id:t.topic_id,correct:2,total:10});
ok('weak topic detected',(await call('/weak-topics')).j.weak.some(w=>w.id===t.topic_id));
ok('recommendation made',(await call('/recommendations')).j.items.some(x=>x.includes(t.topic)));
const p2=(await call('/study-plan','POST',{date:new Date(Date.now()+864e5).toISOString().slice(0,10)})).j.tasks;
ok('weak topic re-planned as revision',p2.some(x=>x.topic_id===t.topic_id&&x.kind==='revision'));
ok('summary has streak',(await call('/summary')).j.streak===1);const c1=(await call('/chat','POST',{message:'hello'})).j;
ok('chat maps answer, sources, conversation id',c1.reply==='ok answer'&&c1.sources[0].url==='https://x.com'&&c1.conversation_id==='c1');
ok('general question sent clean (no user data)',lastBody.message==='hello');
await call('/chat','POST',{message:'What should I study today?',conversation_id:'c1'});
ok('personal question gets real Sankalp data + conversation id',/Sankalp data/.test(lastBody.message)&&lastBody.conversation_id==='c1');
srv.close();mock.close()});}
