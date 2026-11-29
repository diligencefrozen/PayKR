// Run via setup init. Keep every old row; only the newest visible review per author/store is published.
export async function migrateCommunity(sql){
  const version=(await sql("SELECT value FROM community_meta WHERE key='schema_version'")).rows?.[0]?.[0]?.value;
  if(version==='2')return;
  if(version!=='1')throw Error('Unknown community schema');
  const columns=new Set((await sql('PRAGMA table_info(comments)')).rows.map(r=>r[1].value));
  for(const column of ['password_salt','password_hash','ip_key','body_key','updated_at','deleted_at']){
    if(!columns.has(column))await sql(`ALTER TABLE comments ADD COLUMN ${column} TEXT`);
  }
  await sql(`UPDATE comments SET status='hidden',deleted_at=created_at WHERE status!='hidden' AND id IN (
    SELECT id FROM (SELECT id, row_number() OVER(PARTITION BY merchant_id,actor_id ORDER BY (status='published') DESC,created_at DESC,id DESC) AS rank FROM comments WHERE status!='hidden') WHERE rank>1)`);
  // Preserve a uniqueness constraint for concurrent insert requests. Hidden rows remain for moderation/history.
  await sql("CREATE UNIQUE INDEX IF NOT EXISTS comments_one_visible ON comments(merchant_id,actor_id) WHERE status!='hidden'");
  await sql('CREATE INDEX IF NOT EXISTS comments_actor_time ON comments(actor_id,created_at)');
  await sql('CREATE INDEX IF NOT EXISTS comments_ip_time ON comments(ip_key,created_at)');
  await sql('CREATE TABLE IF NOT EXISTS comment_reports (comment_id TEXT NOT NULL, actor_id TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY(comment_id,actor_id))');
  await sql('CREATE TABLE IF NOT EXISTS comment_auth_attempts (id TEXT PRIMARY KEY, attempt_key TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)');
  await sql('CREATE INDEX IF NOT EXISTS comment_auth_attempts_key ON comment_auth_attempts(attempt_key,created_at)');
  await sql("UPDATE payment_reports SET status='published' WHERE status='pending'");
  await sql("UPDATE comments SET status='published' WHERE status='pending'");
  await sql("UPDATE community_meta SET value='2' WHERE key='schema_version'");
}
