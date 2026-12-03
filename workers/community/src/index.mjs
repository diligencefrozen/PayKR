import { createTurso } from '../../../scripts/community/turso.mjs';
const ID = /^[A-Za-z0-9_-]{1,40}$/;
const KAKAO_ID = /^kakao:[1-9][0-9]{0,19}$/;
const TOKEN = /^[a-f0-9]{64}$/;
const val = row => row.map(v => v.value ?? null);
const rows = result => (result.rows || []).map(val);
const encoder = new TextEncoder();
async function actorId(secret, token) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), {name:'HMAC',hash:'SHA-256'}, false, ['sign']);
  return Array.from(new Uint8Array(await crypto.subtle.sign('HMAC',key,encoder.encode(token))), b => b.toString(16).padStart(2,'0')).join('');
}
const REVIEW_ID = /^[a-f0-9-]{36}$/i;
const passwordOK = p => typeof p==='string' && p.length>=6 && p.length<=64;
const hex = bytes => Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
async function passwordHash(password,salt,secret){
  const peppered=await actorId(secret,'review-password:'+password);
  const key=await crypto.subtle.importKey('raw',encoder.encode(peppered),'PBKDF2',false,['deriveBits']);
  return hex(new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:encoder.encode(salt),iterations:100000},key,256)));
}
function sameHash(a,b){if(typeof a!=='string'||a.length!==b.length)return false;let diff=0;for(let i=0;i<a.length;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);return diff===0;}
const normalized = text => text.normalize('NFKC').replace(/\s+/g,' ').trim().toLowerCase();
function publicIpPrefix(ip){
  let value=String(ip||'').trim().toLowerCase();
  if(value.includes('.')){
    const colon=value.lastIndexOf(':');
    const tail=value.slice(colon+1);
    if(!/^\d{1,3}(?:\.\d{1,3}){3}$/.test(tail))return '';
    const [a,b,c,d]=tail.split('.').map(Number);
    if([a,b,c,d].some(part=>part>255))return '';
    if(colon===-1)return `${a}.${b}`;
    value=value.slice(0,colon+1)+((a<<8)|b).toString(16)+':'+((c<<8)|d).toString(16);
  }
  if(!value.includes(':'))return '';
  const halves=value.split('::');
  if(halves.length>2)return '';
  const left=halves[0]?halves[0].split(':'):[];
  const right=halves.length===2&&halves[1]?halves[1].split(':'):[];
  const missing=8-left.length-right.length;
  if((halves.length===1&&missing!==0)||(halves.length===2&&missing<1))return '';
  const groups=[...left,...Array(Math.max(0,missing)).fill('0'),...right];
  if(groups.length!==8||groups.some(group=>!/^[0-9a-f]{1,4}$/.test(group)))return '';
  const segments=groups.map(group=>parseInt(group,16));
  if(segments.slice(0,5).every(group=>group===0)&&segments[5]===0xffff)
    return `${segments[6]>>8}.${segments[6]&255}`;
  const prefix=segments.slice(0,3).map(group=>group.toString(16));
  return prefix.every(group=>group==='0')?'::':prefix.join(':');
}
async function exists(env,id,fetcher) {
  const url = new URL('/rest/v1/paykr_merchants',env.SUPABASE_URL);
  url.search = new URLSearchParams({select:'id',id:'eq.'+id,active:'eq.true',limit:'1'});
  const res = await fetcher(url,{headers:{apikey:env.SUPABASE_SERVICE_ROLE_KEY,Authorization:'Bearer '+env.SUPABASE_SERVICE_ROLE_KEY},signal:AbortSignal.timeout(8000),redirect:'manual'});
  if (!res.ok) throw Error('merchant validation failed');
  return (await res.json()).some(row=>row.id===id);
}
async function bodyOf(req) {
  const reader=req.body?.getReader(); if(!reader) throw Error('body missing');
  let size=0, parts=[];
  while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>8192){await reader.cancel();throw Error('body too large');}parts.push(value);}
  const bytes=new Uint8Array(size); let pos=0; for(const p of parts){bytes.set(p,pos);pos+=p.length;}
  return JSON.parse(new TextDecoder().decode(bytes));
}
export function handler(fetcher=(...args)=>fetch(...args)) {return async (req,env)=>{
  const origin=req.headers.get('Origin');
  const headers={'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','Vary':'Origin'};
  if(origin===env.ALLOWED_ORIGIN && origin)Object.assign(headers,{'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'Content-Type, Authorization','Access-Control-Allow-Methods':'GET, POST, OPTIONS'});
  const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers});
  if(!origin||origin!==env.ALLOWED_ORIGIN)return json({code:'ORIGIN'},403);
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
  const url=new URL(req.url), match=url.pathname.match(/^\/api\/community\/([^/]+)$/);
  let id;try{id=match&&decodeURIComponent(match[1]);}catch{return json({code:'INVALID_ID'},400);}
  if(!id||(!ID.test(id)&&!KAKAO_ID.test(id)))return json({code:'INVALID_ID'},400);
  const isKakao=KAKAO_ID.test(id);
  if(!['GET','POST'].includes(req.method))return json({code:'METHOD'},405);
  try{
    if(!env.ACTOR_SECRET||env.ACTOR_SECRET.length<32||(!isKakao&&!env.SUPABASE_SERVICE_ROLE_KEY)||!env.READ_LIMIT||!env.WRITE_LIMIT)throw Error('missing settings');
    const ip=req.headers.get('CF-Connecting-IP'); if(!ip)return json({code:'RATE_LIMIT'},429);
    const limiter=req.method==='GET'?env.READ_LIMIT:env.WRITE_LIMIT;
    if(!(await limiter.limit({key:'ip:'+await actorId(env.ACTOR_SECRET,'limit-ip:'+ip)})).success)return json({code:'RATE_LIMIT'},429);
    const raw=(req.headers.get('Authorization')||'').replace(/^Bearer /,'');
    const actor=TOKEN.test(raw)?await actorId(env.ACTOR_SECRET,raw):null;
    if(req.method==='POST'&&!actor)return json({code:'AUTH_REQUIRED'},401);
    if(req.method==='POST'&&!(await limiter.limit({key:'actor:'+actor})).success)return json({code:'RATE_LIMIT'},429);
    if(!isKakao&&!await exists(env,id,fetcher))return json({code:'NOT_FOUND'},404);
    // Store only a stable, domain-separated opaque key for Kakao places.
    if(isKakao)id='kakao:'+await actorId(env.ACTOR_SECRET,'place:'+id);
    const sql=createTurso({url:env.TURSO_DATABASE_URL,token:env.TURSO_AUTH_TOKEN,fetcher});
    if(req.method==='GET'){
      const counts=rows(await sql("SELECT outcome, count(*) FROM payment_reports WHERE merchant_id=? AND status='published' GROUP BY outcome",[id]));
      const comments=rows(await sql(`WITH RECURSIVE roots(id) AS (
          SELECT id FROM comments WHERE merchant_id=? AND parent_id IS NULL AND status='published' ORDER BY created_at DESC LIMIT 50
        ), thread(id) AS (
          SELECT id FROM roots
          UNION ALL
          SELECT c.id FROM comments c JOIN thread t ON c.parent_id=t.id WHERE c.status='published'
        )
        SELECT c.id,COALESCE(c.parent_id,''),c.depth,c.nickname,c.ip_prefix,c.body,c.created_at,c.status,c.actor_id,
          CASE WHEN c.password_hash IS NOT NULL THEN 1 ELSE 0 END,c.updated_at,c.deleted_at,
          (SELECT count(*) FROM comment_likes l WHERE l.comment_id=c.id),
          (SELECT count(*) FROM comment_likes l WHERE l.comment_id=c.id AND l.actor_id=?)
        FROM comments c JOIN thread t ON t.id=c.id ORDER BY c.created_at DESC,c.id DESC`,[id,actor||'']));
      const commentCount=Number(rows(await sql("SELECT count(*) FROM comments WHERE merchant_id=? AND status='published' AND deleted_at IS NULL",[id]))[0]?.[0]||0);
      const mine=actor?rows(await sql("SELECT outcome,status FROM payment_reports WHERE merchant_id=? AND actor_id=? AND status!='hidden'",[id,actor]))[0]:null;
      const publicComments=await Promise.all(comments.map(async ([commentId,parentId,depth,nickname,ipPrefix,body,createdAt,status,owner,hasPassword,updatedAt,deletedAt,likes,likedByMe])=>({
        id:commentId,parentId:parentId||null,depth:Number(depth)||1,nickname:deletedAt?'':nickname,ipPrefix:deletedAt?'':(ipPrefix||''),body:deletedAt?'':body,
        createdAt,updatedAt,deleted:Boolean(deletedAt),likes:Number(likes)||0,likedByMe:Number(likedByMe)>0,
        editable:!deletedAt&&(Number(hasPassword)===1||owner===actor),legacy:Number(hasPassword)!==1&&!deletedAt,own:owner===actor&&!deletedAt
      })));
      return json({success:Number(counts.find(r=>r[0]==='success')?.[1]||0),failure:Number(counts.find(r=>r[0]==='failure')?.[1]||0),commentCount,comments:publicComments,mine:mine?{outcome:mine[0],status:mine[1]}:null});
    }

    let b;try{b=await bodyOf(req);}catch{return json({code:'INVALID_BODY'},400);}
    if(!b||typeof b!=='object')return json({code:'INVALID_BODY'},400);
    const text=typeof b.body==='string'?b.body.trim():'';

    if(b.type==='payment'&&['success','failure'].includes(b.outcome)){
      const saved=await sql("INSERT INTO payment_reports(id,merchant_id,actor_id,outcome,observed_at,status) VALUES(?,?,?,?,?,'published') ON CONFLICT(merchant_id,actor_id) DO UPDATE SET outcome=excluded.outcome,observed_at=excluded.observed_at,status='published' WHERE payment_reports.status!='hidden'",[crypto.randomUUID(),id,actor,b.outcome,new Date().toISOString()]);
      if(saved.affected_row_count===0)return json({code:'FORBIDDEN'},403);
    }else if(['comment','reply'].includes(b.type)&&text.length>=1&&text.length<=1000){
      const nickname=typeof b.nickname==='string'?b.nickname.trim():'';
      const password=b.password;
      if(nickname.length<1||nickname.length>40||!passwordOK(password))return json({code:'INVALID_PASSWORD'},400);
      let parentId='',depth=1;
      if(b.type==='reply'){
        if(!REVIEW_ID.test(b.parentId||''))return json({code:'PARENT_NOT_FOUND'},404);
        const parent=rows(await sql("SELECT depth FROM comments WHERE id=? AND merchant_id=? AND status='published' AND deleted_at IS NULL",[b.parentId,id]))[0];
        if(!parent)return json({code:'PARENT_NOT_FOUND'},404);
        depth=Number(parent[0])+1;
        if(depth>3)return json({code:'INVALID_REPLY_DEPTH'},400);
        parentId=b.parentId;
      }
      const salt=hex(crypto.getRandomValues(new Uint8Array(16)));
      const hash=await passwordHash(password,salt,env.ACTOR_SECRET);
      const ipKey=await actorId(env.ACTOR_SECRET,'review-ip:'+ip);
      const ipPrefix=publicIpPrefix(ip);
      const bodyKey=await actorId(env.ACTOR_SECRET,'review-body:'+normalized(text));
      const saved=await sql(`INSERT INTO comments(id,merchant_id,actor_id,nickname,body,parent_id,depth,status,password_salt,password_hash,ip_key,ip_prefix,body_key)
        SELECT ?,?,?,?,?,NULLIF(?,''),?,'published',?,?,?,?,?
        WHERE NOT EXISTS(SELECT 1 FROM comments WHERE merchant_id=? AND ip_key=? AND body_key=? AND COALESCE(parent_id,'')=? AND status='published' AND deleted_at IS NULL AND created_at>datetime('now','-1 day'))
        AND NOT EXISTS(SELECT 1 FROM comments WHERE actor_id=? AND created_at>datetime('now','-5 seconds'))
        AND (SELECT count(*) FROM comments WHERE actor_id=? AND created_at>datetime('now','-1 hour'))<20
        AND (SELECT count(*) FROM comments WHERE actor_id=? AND created_at>datetime('now','-1 day'))<50
        AND (SELECT count(*) FROM comments WHERE ip_key=? AND created_at>datetime('now','-1 hour'))<60
        AND (SELECT count(*) FROM comments WHERE ip_key=? AND created_at>datetime('now','-1 day'))<200
        ON CONFLICT DO NOTHING`,[crypto.randomUUID(),id,actor,nickname,text,parentId,depth,salt,hash,ipKey,ipPrefix,bodyKey,id,ipKey,bodyKey,parentId,actor,actor,actor,ipKey,ipKey]);
      if(saved.affected_row_count===0)return json({code:'DUPLICATE_OR_LIMIT'},409);
      return json({status:'published',depth},201);
    }else if(b.type==='like'&&REVIEW_ID.test(b.commentId||'')&&typeof b.liked==='boolean'){
      const target=rows(await sql("SELECT id FROM comments WHERE id=? AND merchant_id=? AND status='published' AND deleted_at IS NULL",[b.commentId,id]))[0];
      if(!target)return json({code:'NOT_FOUND'},404);
      if(b.liked)await sql('INSERT INTO comment_likes(comment_id,actor_id) VALUES(?,?) ON CONFLICT(comment_id,actor_id) DO NOTHING',[b.commentId,actor]);
      else await sql('DELETE FROM comment_likes WHERE comment_id=? AND actor_id=?',[b.commentId,actor]);
      const likes=Number(rows(await sql('SELECT count(*) FROM comment_likes WHERE comment_id=?',[b.commentId]))[0]?.[0]||0);
      return json({status:b.liked?'liked':'unliked',likes});
    }else if(['edit','delete'].includes(b.type)&&REVIEW_ID.test(b.commentId||'')){
      if(!(await limiter.limit({key:'review-auth:'+b.commentId})).success)return json({code:'RATE_LIMIT'},429);
      const target=rows(await sql("SELECT actor_id,password_salt,password_hash,updated_at FROM comments WHERE id=? AND merchant_id=? AND status='published' AND deleted_at IS NULL",[b.commentId,id]))[0];
      if(!target)return json({code:'NOT_FOUND'},404);
      const [owner,salt,hash]=target;
      const password=b.password==null?'':b.password;
      if(hash){
        if(!passwordOK(password))return json({code:'BAD_PASSWORD'},403);
        const attemptKey=await actorId(env.ACTOR_SECRET,'review-auth:'+b.commentId+':'+ip);
        const attempt=await sql("INSERT INTO comment_auth_attempts(id,attempt_key) SELECT ?,? WHERE (SELECT count(*) FROM comment_auth_attempts WHERE attempt_key=? AND created_at>datetime('now','-10 minutes'))<5",[crypto.randomUUID(),attemptKey,attemptKey]);
        if(attempt.affected_row_count===0)return json({code:'RATE_LIMIT'},429);
        if(!sameHash(hash,await passwordHash(password,salt,env.ACTOR_SECRET)))return json({code:'BAD_PASSWORD'},403);
        await sql('DELETE FROM comment_auth_attempts WHERE attempt_key=?',[attemptKey]);
      }else if(owner!==actor)return json({code:'LEGACY_COMMENT'},403);

      const guard=" WHERE id=? AND merchant_id=? AND status='published' AND deleted_at IS NULL AND COALESCE(password_hash,'')=?";
      let saved;
      if(b.type==='delete'){
        saved=await sql("UPDATE comments SET deleted_at=CURRENT_TIMESTAMP,nickname='삭제된 댓글',body='[deleted]',password_hash=NULL,password_salt=NULL,updated_at=CURRENT_TIMESTAMP"+guard,[b.commentId,id,hash||'']);
        await sql('DELETE FROM comment_likes WHERE comment_id=?',[b.commentId]);
      }else{
        const nickname=typeof b.nickname==='string'?b.nickname.trim():'';
        if(!text||text.length>1000||nickname.length<1||nickname.length>40)return json({code:'INVALID_PASSWORD'},400);
        let nextSalt=salt||'',nextHash=hash||'';
        if(!hash){
          if(!passwordOK(password))return json({code:'INVALID_PASSWORD'},400);
          nextSalt=hex(crypto.getRandomValues(new Uint8Array(16)));
          nextHash=await passwordHash(password,nextSalt,env.ACTOR_SECRET);
        }
        const bodyKey=await actorId(env.ACTOR_SECRET,'review-body:'+normalized(text));
        saved=await sql("UPDATE comments SET nickname=?,body=?,password_salt=?,password_hash=?,body_key=?,updated_at=CURRENT_TIMESTAMP"+guard,[nickname,text,nextSalt,nextHash,bodyKey,b.commentId,id,hash||'']);
      }
      if(saved.affected_row_count===0)return json({code:'DUPLICATE_OR_LIMIT'},409);
      return json({status:b.type==='delete'?'deleted':'published'});
    }else if(b.type==='report'&&REVIEW_ID.test(b.commentId||'')){
      const saved=await sql("INSERT INTO comment_reports(comment_id,actor_id) SELECT id,? FROM comments WHERE id=? AND merchant_id=? AND status='published' AND deleted_at IS NULL ON CONFLICT DO NOTHING",[actor,b.commentId,id]);
      if(saved.affected_row_count===0)return json({code:'DUPLICATE_OR_LIMIT'},409);
      return json({status:'reported'},201);
    }else if(!isKakao&&b.type==='merchant'&&['closed','moved','incorrect','other'].includes(b.kind)&&text.length>=1&&text.length<=1000){
      await sql('INSERT INTO merchant_reports(id,merchant_id,actor_id,kind,body) VALUES(?,?,?,?,?)',[crypto.randomUUID(),id,actor,b.kind,text]);
      return json({status:'pending'},201);
    }else return json({code:'INVALID_BODY'},400);
    return json({status:'published'},201);
  }catch(e){console.error(e.name, String(e.stack).split(String.fromCharCode(10)).slice(1,5).join(String.fromCharCode(10)));const m=String(e.message);console.error('Community error:', /^(Turso HTTP [0-9]+|Turso SQL execution failed|Invalid Turso database URL|missing settings|Set TURSO_DATABASE_URL and TURSO_AUTH_TOKEN)$/.test(m)?m:/illegal invocation/i.test(m)?'Illegal invocation':e.name);return json({code:'UNAVAILABLE'},503);}
};}
export default {fetch:handler()};
