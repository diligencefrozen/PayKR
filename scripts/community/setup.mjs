import {readFile} from 'node:fs/promises';
import {migrateCommunity} from './migrate.mjs';
import {createTurso} from './turso.mjs';
const mode=process.argv[2]??'check';
if(!['init','check','prune'].includes(mode))throw new Error('Use init, check or prune');
const sql=createTurso({url:process.env.TURSO_DATABASE_URL,token:process.env.TURSO_AUTH_TOKEN});
if(mode==='init'){
  const schema=await readFile(new URL('./schema.sql',import.meta.url),'utf8');
  for(const statement of schema.split(';').map(s=>s.trim()).filter(Boolean)) await sql(statement);
  await migrateCommunity(sql);
}
const version=await sql('SELECT value FROM community_meta WHERE key = ?', ['schema_version']);
if(version?.rows?.[0]?.[0]?.value!=='4')throw new Error('Community schema missing or incompatible');
const tables=await sql("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('community_meta','payment_reports','comments','merchant_reports','comment_reports','comment_auth_attempts','comment_likes') ORDER BY name");
if(tables?.rows?.length!==7)throw new Error('Community tables missing');
console.log('Turso community schema 4: connected; 7 tables verified.');

if(mode==='prune'){
  await sql("UPDATE comments SET ip_key=NULL,body_key=NULL WHERE created_at<=datetime('now','-1 day') AND (ip_key IS NOT NULL OR body_key IS NOT NULL)");
  await sql("DELETE FROM comment_auth_attempts WHERE created_at<=datetime('now','-10 minutes')");
  console.log('Expired abuse-control keys removed.');
}
