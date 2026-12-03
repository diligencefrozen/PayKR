import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {handler} from '../workers/community/src/index.mjs';
import {communityId} from '../src/services/community.js';
import {migrateCommunity} from '../scripts/community/migrate.mjs';
const origin='https://diligencefrozen.github.io';
const env={ALLOWED_ORIGIN:origin,SUPABASE_URL:'https://example.supabase.co',SUPABASE_SERVICE_ROLE_KEY:'server-key',TURSO_DATABASE_URL:'libsql://example.turso.io',TURSO_AUTH_TOKEN:'token',ACTOR_SECRET:'a'.repeat(40),READ_LIMIT:{limit:async()=>({success:true})},WRITE_LIMIT:{limit:async()=>({success:true})}};
const req=(method='GET',body,auth='b',id='m1',ip='192.0.2.1',site=origin)=>new Request('https://example.workers.dev/api/community/'+encodeURIComponent(id),{method,headers:{Origin:site,'CF-Connecting-IP':ip,...(auth?{Authorization:'Bearer '+auth.repeat(64)}:{}),...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});
function fixture(){
  const db=new DatabaseSync(':memory:');db.exec(readFileSync(new URL('../scripts/community/schema.sql',import.meta.url),'utf8'));
  const sql=async (sql,args=[])=>{const stmt=db.prepare(sql); if(/^\s*(SELECT|PRAGMA|WITH)\b/i.test(sql)){stmt.setReturnArrays(true);return {rows:stmt.all(...args).map(row=>row.map(v=>({value:v==null?null:String(v)}))) };}return {affected_row_count:Number(stmt.run(...args).changes)};};
  const fetcher=async(url,opts)=>{if(String(url).includes('supabase.co'))return Response.json([{id:'m1'}]);const statement=JSON.parse(opts.body).requests[0].stmt;try{return Response.json({results:[{type:'ok',response:{type:'execute',result:await sql(statement.sql,statement.args.map(a=>a.value))}},{type:'ok',response:{type:'close'}}]});}catch(e){return Response.json({results:[{type:'error',error:{message:e.message}}]});}};
  return {db,sql,api:handler(fetcher)};
}
const review=(body='Works!',password='test1234',nickname='Tester')=>({type:'comment',nickname,body,password});
async function call(api,method='GET',body,auth='b',id='m1',ip='192.0.2.1'){const r=await api(req(method,body,auth,id,ip),env);return [r.status,await r.json()];}

test('public and Kakao IDs remain compatible',()=>{assert.equal(communityId({source:'public',id:'public:m1'}),'m1');assert.equal(communityId({source:'kakao',id:'123'}),'kakao:123');assert.equal(communityId({id:'123'}),'kakao:123');assert.equal(communityId({source:'other',id:'123'}),null);});

test('migration upgrades schema 1 to threaded schema 4, preserves content and is idempotent',async()=>{
  const {db,sql}=fixture();
  db.exec("INSERT INTO comments(id,merchant_id,actor_id,nickname,body,created_at) VALUES('a','m1','old','x','one','2020-01-01'),('b','m1','old','x','two','2020-01-02'); INSERT INTO payment_reports(id,merchant_id,actor_id,outcome,observed_at) VALUES('p','m1','old','success','2020-01-01');");
  await migrateCommunity(sql);await migrateCommunity(sql);
  assert.equal(db.prepare("SELECT value FROM community_meta WHERE key='schema_version'").get().value,'4');
  assert.equal(db.prepare('SELECT count(*) n FROM comments').get().n,2);
  assert.equal(db.prepare("SELECT count(*) n FROM comments WHERE status='published'").get().n,1);
  assert.equal(db.prepare("SELECT count(*) n FROM comments WHERE status='hidden'").get().n,1);
  assert.equal(db.prepare('SELECT status FROM payment_reports').get().status,'published');
  assert.equal(db.prepare("SELECT count(*) n FROM sqlite_master WHERE type='index' AND name='comments_one_visible'").get().n,0);
  db.prepare("INSERT INTO comments(id,merchant_id,actor_id,nickname,body,status,password_hash) VALUES('c','m1','old','x','third','published','hash')").run();
  assert.equal(db.prepare('SELECT count(*) n FROM comments').get().n,3);
  assert.equal(db.prepare("SELECT count(*) n FROM sqlite_master WHERE type='table' AND name='comment_likes'").get().n,1);
});

test('schema 2 upgrade adds thread columns after the normal schema init step',async()=>{
  const db=new DatabaseSync(':memory:');
  db.exec(`
    CREATE TABLE community_meta(key TEXT PRIMARY KEY,value TEXT NOT NULL);
    INSERT INTO community_meta(key,value) VALUES('schema_version','2');
    CREATE TABLE payment_reports(id TEXT PRIMARY KEY,merchant_id TEXT NOT NULL,actor_id TEXT NOT NULL,outcome TEXT NOT NULL,observed_at TEXT NOT NULL,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,status TEXT NOT NULL DEFAULT 'pending',UNIQUE(merchant_id,actor_id));
    CREATE TABLE comments(id TEXT PRIMARY KEY,merchant_id TEXT NOT NULL,actor_id TEXT NOT NULL,nickname TEXT NOT NULL,body TEXT NOT NULL,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,status TEXT NOT NULL DEFAULT 'pending',password_salt TEXT,password_hash TEXT,ip_key TEXT,body_key TEXT,updated_at TEXT,deleted_at TEXT);
    CREATE INDEX comments_merchant ON comments(merchant_id,status,created_at DESC,id);
    CREATE UNIQUE INDEX comments_one_visible ON comments(merchant_id,actor_id) WHERE status!='hidden';
    CREATE TABLE merchant_reports(id TEXT PRIMARY KEY,merchant_id TEXT NOT NULL,actor_id TEXT NOT NULL,kind TEXT NOT NULL,body TEXT NOT NULL,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,status TEXT NOT NULL DEFAULT 'pending');
    CREATE TABLE comment_reports(comment_id TEXT NOT NULL,actor_id TEXT NOT NULL,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,PRIMARY KEY(comment_id,actor_id));
    CREATE TABLE comment_auth_attempts(id TEXT PRIMARY KEY,attempt_key TEXT NOT NULL,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
    INSERT INTO comments(id,merchant_id,actor_id,nickname,body,status) VALUES('pending-comment','m1','pending-actor','Pending','old pending','pending');
    INSERT INTO payment_reports(id,merchant_id,actor_id,outcome,observed_at,status) VALUES('pending-payment','m1','pending-actor','success','2026-01-01','pending');
  `);
  const sql=async (statement,args=[])=>{const stmt=db.prepare(statement);if(/^\s*(SELECT|PRAGMA|WITH)\b/i.test(statement)){stmt.setReturnArrays(true);return {rows:stmt.all(...args).map(row=>row.map(value=>({value:value==null?null:String(value)})))};}return {affected_row_count:Number(stmt.run(...args).changes)};};
  // This is the same CREATE IF NOT EXISTS pass performed by setup.mjs before migration.
  const schema=readFileSync(new URL('../scripts/community/schema.sql',import.meta.url),'utf8');
  for(const statement of schema.split(';').map(value=>value.trim()).filter(Boolean))await sql(statement);
  await migrateCommunity(sql);
  assert.equal(db.prepare("SELECT value FROM community_meta WHERE key='schema_version'").get().value,'4');
  assert.equal(db.prepare("SELECT count(*) n FROM sqlite_master WHERE type='table' AND name='comment_likes'").get().n,1);
  assert.equal(db.prepare("SELECT count(*) n FROM sqlite_master WHERE type='index' AND name='comments_one_visible'").get().n,0);
  assert.equal(db.prepare("SELECT status FROM comments WHERE id='pending-comment'").get().status,'published');
  assert.equal(db.prepare("SELECT status FROM payment_reports WHERE id='pending-payment'").get().status,'published');
  assert(db.prepare('PRAGMA table_info(comments)').all().some(column=>column.name==='parent_id'));
  assert(db.prepare('PRAGMA table_info(comments)').all().some(column=>column.name==='depth'));
});

test('schema 3 migration adds only the masked IP prefix column and preserves existing comments',async()=>{
  const db=new DatabaseSync(':memory:');
  db.exec(`
    CREATE TABLE community_meta(key TEXT PRIMARY KEY,value TEXT NOT NULL);
    INSERT INTO community_meta(key,value) VALUES('schema_version','3');
    CREATE TABLE comments(id TEXT PRIMARY KEY,merchant_id TEXT NOT NULL,actor_id TEXT NOT NULL,nickname TEXT NOT NULL,body TEXT NOT NULL,parent_id TEXT,depth INTEGER NOT NULL DEFAULT 1,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,status TEXT NOT NULL DEFAULT 'published',password_salt TEXT,password_hash TEXT,ip_key TEXT,body_key TEXT,updated_at TEXT,deleted_at TEXT);
    INSERT INTO comments(id,merchant_id,actor_id,nickname,body) VALUES('legacy','m1','actor','Legacy','kept');
  `);
  const sql=async(statement,args=[])=>{const stmt=db.prepare(statement);if(/^\s*(SELECT|PRAGMA|WITH)\b/i.test(statement)){stmt.setReturnArrays(true);return {rows:stmt.all(...args).map(row=>row.map(value=>({value:value==null?null:String(value)})))};}return {affected_row_count:Number(stmt.run(...args).changes)};};
  await migrateCommunity(sql);await migrateCommunity(sql);
  assert.equal(db.prepare("SELECT value FROM community_meta WHERE key='schema_version'").get().value,'4');
  assert(db.prepare('PRAGMA table_info(comments)').all().some(column=>column.name==='ip_prefix'));
  assert.equal(db.prepare("SELECT body FROM comments WHERE id='legacy'").get().body,'kept');
  assert.equal(db.prepare("SELECT ip_prefix FROM comments WHERE id='legacy'").get().ip_prefix,null);
});

test('payment reports publish immediately and the same browser can change its result',async()=>{
  const {api,sql,db}=fixture();await migrateCommunity(sql);
  assert.deepEqual(await call(api,'POST',{type:'payment',outcome:'success'},'b','kakao:123'),[201,{status:'published'}]);
  assert.equal((await call(api,'GET',undefined,'c','kakao:123'))[1].success,1);
  await call(api,'POST',{type:'payment',outcome:'failure'},'b','kakao:123');
  const data=(await call(api,'GET',undefined,'c','kakao:123'))[1];
  assert.equal(data.success,0);assert.equal(data.failure,1);
  assert.match(db.prepare('SELECT merchant_id FROM payment_reports').get().merchant_id,/^kakao:[a-f0-9]{64}$/);
});

test('nickname and password are required for new comments',async()=>{
  const {api,sql}=fixture();await migrateCommunity(sql);
  assert.equal((await call(api,'POST',{type:'comment',body:'Missing credentials'}))[0],400);
  assert.equal((await call(api,'POST',{type:'comment',nickname:'',body:'Missing nickname',password:'test1234'}))[0],400);
  assert.equal((await call(api,'POST',review('Short password','12345')))[0],400);
  assert.equal((await call(api,'POST',review('Valid comment')))[0],201);
});

test('threaded replies stop at depth three and can be liked/unliked',async()=>{
  const {api,sql,db}=fixture();await migrateCommunity(sql);
  assert.equal((await call(api,'POST',review('Root comment'),'b','m1','123.111.222.33'))[0],201);
  const root=(await call(api,'GET',undefined,'z'))[1].comments[0];
  assert.equal(root.depth,1);assert.equal(root.parentId,null);assert.equal(root.ipPrefix,'123.111');
  assert.equal(db.prepare('SELECT ip_prefix FROM comments WHERE id=?').get(root.id).ip_prefix,'123.111');
  assert.equal((await call(api,'POST',{...review('First reply'),type:'reply',parentId:root.id},'c','m1','2001:0db8:abcd:0012:0000:0000:0000:0001'))[0],201);
  const firstReply=(await call(api,'GET',undefined,'z'))[1].comments.find(x=>x.body==='First reply');
  assert.equal(firstReply.depth,2);assert.equal(firstReply.parentId,root.id);assert.equal(firstReply.ipPrefix,'2001:db8:abcd');
  assert.equal((await call(api,'POST',{...review('Second-level reply'),type:'reply',parentId:firstReply.id},'d'))[0],201);
  const secondReply=(await call(api,'GET',undefined,'z'))[1].comments.find(x=>x.body==='Second-level reply');
  assert.equal(secondReply.depth,3);assert.equal(secondReply.parentId,firstReply.id);
  assert.deepEqual(await call(api,'POST',{...review('Too deep'),type:'reply',parentId:secondReply.id},'e'),[400,{code:'INVALID_REPLY_DEPTH'}]);

  assert.equal((await call(api,'POST',{type:'like',commentId:root.id,liked:true},'c'))[0],200);
  assert.equal((await call(api,'POST',{type:'like',commentId:root.id,liked:true},'c'))[1].likes,1);
  assert.equal((await call(api,'POST',{type:'like',commentId:root.id,liked:true},'d'))[1].likes,2);
  assert.equal((await call(api,'POST',{type:'like',commentId:root.id,liked:false},'c'))[1].likes,1);
  const after=(await call(api,'GET',undefined,'c'))[1].comments.find(x=>x.id===root.id);
  assert.equal(after.likes,1);assert.equal(after.likedByMe,false);
  assert.equal(db.prepare('SELECT count(*) n FROM comments').get().n,3);
  assert.equal((await call(api,'POST',{type:'delete',commentId:root.id,password:'test1234'},'e'))[0],200);
  const afterDelete=(await call(api,'GET',undefined,'z'))[1];
  assert.equal(afterDelete.comments.find(x=>x.id===root.id).deleted,true);
  assert.equal(afterDelete.comments.find(x=>x.id===root.id).ipPrefix,'');
  assert(afterDelete.comments.some(x=>x.id===firstReply.id));
  assert.equal((await call(api,'POST',{...review('Reply to deleted root'),type:'reply',parentId:root.id},'f'))[0],404);
});

test('mixed IPv6 and equivalent mapped IPv4 forms retain only the public network prefix',async()=>{
  const {api,sql}=fixture();await migrateCommunity(sql);
  const examples=[
    ['::ffff:192.0.2.1','192.0'],
    ['0:0:0:0:0:ffff:192.0.2.1','192.0'],
    ['::ffff:c000:201','192.0'],
    ['2001:db8:abcd::192.0.2.1','2001:db8:abcd'],
    ['2001:db8:abcd::999.0.2.1',''],
  ];
  for(const [index,[ip,prefix]] of examples.entries()){
    const body='Address form '+index;
    assert.equal((await call(api,'POST',review(body),'abcdef'[index],'m1',ip))[0],201);
    const data=(await call(api,'GET',undefined,'f'))[1];
    assert.equal(data.comments.find(comment=>comment.body===body).ipPrefix,prefix);
    assert(!JSON.stringify(data).includes(ip));
  }
});

test('multiple comments per browser are allowed with rate limits; password protects edit/delete',async()=>{
  const {api,sql,db}=fixture();await migrateCommunity(sql);
  assert.equal((await call(api,'POST',review('First review'),'b'))[0],201);
  const first=(await call(api,'GET',undefined,'c'))[1].comments[0];
  assert.equal(first.nickname,'Tester');assert.equal(first.legacy,false);assert.equal(first.editable,true);
  const stored=db.prepare('SELECT * FROM comments').get();
  assert.match(stored.password_hash,/^[a-f0-9]{64}$/);assert.match(stored.password_salt,/^[a-f0-9]{32}$/);
  assert.notEqual(stored.password_hash,'test1234');assert.notEqual(stored.ip_key,'192.0.2.1');assert.equal(stored.ip_prefix,'192.0');
  assert.equal((await call(api,'POST',review('Second review'),'b'))[0],409); // five-second actor posting interval
  assert.equal((await call(api,'POST',review('Second review'),'c'))[0],201);
  assert.equal((await call(api,'POST',{type:'edit',commentId:first.id,password:'wrong123',nickname:'Changed',body:'edited'},'c'))[0],403);
  assert.equal((await call(api,'POST',{type:'edit',commentId:first.id,password:'test1234',nickname:'Changed',body:'edited'},'c'))[0],200);
  assert.equal((await call(api,'GET',undefined,'c'))[1].comments.find(x=>x.id===first.id).body,'edited');
  assert.equal((await call(api,'POST',{type:'report',commentId:first.id},'c'))[0],201);
  assert.equal((await call(api,'POST',{type:'report',commentId:first.id},'c'))[0],409);
  assert.equal((await call(api,'POST',{type:'delete',commentId:first.id,password:'test1234'},'c'))[0],200);
  const deleted=(await call(api,'GET',undefined,'c'))[1].comments.find(x=>x.id===first.id);
  assert.equal(deleted.deleted,true);assert.equal(deleted.body,'');
  db.exec("UPDATE comments SET created_at='2020-01-01'");
  assert.equal((await call(api,'POST',review('First review'),'b'))[0],201);
});

test('legacy passwordless comments can only be claimed from their original browser',async()=>{
  const {api,sql,db}=fixture();await migrateCommunity(sql);
  await call(api,'POST',review('Legacy body'));
  const row=db.prepare('SELECT id FROM comments').get();db.exec('UPDATE comments SET password_hash=NULL,password_salt=NULL');
  assert.equal((await call(api,'POST',{type:'edit',commentId:row.id,password:'newpass1',body:'claimed',nickname:'Legacy'},'c'))[0],403);
  assert.equal((await call(api,'POST',{type:'edit',commentId:row.id,password:'newpass1',body:'claimed',nickname:'Legacy'},'b'))[0],200);
  assert.match(db.prepare('SELECT password_hash FROM comments').get().password_hash,/^[a-f0-9]{64}$/);
  assert.equal((await call(api,'POST',{type:'edit',commentId:row.id,password:'newpass1',body:'updated elsewhere',nickname:'Legacy'},'c'))[0],200);
  assert.equal((await call(api,'POST',{type:'delete',commentId:row.id,password:'newpass1'},'c'))[0],200);
});

test('rate limits, authentication, origin checks and merchant reports remain enforced',async()=>{
  const {api,sql,db}=fixture();await migrateCommunity(sql);
  await call(api,'POST',review());const id=db.prepare('SELECT id FROM comments').get().id;
  for(let i=0;i<5;i++)assert.equal((await call(api,'POST',{type:'edit',commentId:id,password:'wrong123',body:'edited',nickname:'Tester'},'c'))[0],403);
  assert.equal((await call(api,'POST',{type:'edit',commentId:id,password:'test1234',body:'edited',nickname:'Tester'},'c'))[0],429);
  db.exec("UPDATE comment_auth_attempts SET created_at='2020-01-01'");
  assert.equal((await call(api,'POST',{type:'edit',commentId:id,password:'test1234',body:'edited',nickname:'Tester'},'c'))[0],200);
  assert.equal((await call(api,'POST',{type:'merchant',kind:'closed',body:'closed'}))[1].status,'pending');
  assert.equal((await api(req('GET',undefined,null,'m1','192.0.2.1','https://evil.example'),env)).status,403);
  assert.equal((await api(req(),{...env,READ_LIMIT:{limit:async()=>({success:false})}})).status,429);
});

test('parallel posts cannot bypass the actor posting interval',async()=>{
  const {api,sql,db}=fixture();await migrateCommunity(sql);
  const outcomes=await Promise.all([call(api,'POST',review('one')),call(api,'POST',review('two'))]);
  assert.deepEqual(outcomes.map(x=>x[0]).sort(),[201,409]);
  assert.equal(db.prepare("SELECT count(*) n FROM comments WHERE status='published' AND deleted_at IS NULL").get().n,1);
});
