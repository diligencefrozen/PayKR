// Run via setup init. Migrations preserve existing public content and add threaded comments.
export async function migrateCommunity(sql){
  let version=(await sql("SELECT value FROM community_meta WHERE key='schema_version'")).rows?.[0]?.[0]?.value;
  if(version==='4')return;
  if(!['1','2','3'].includes(version))throw Error('Unknown community schema');

  if(version==='1'){
    let columns=new Set((await sql('PRAGMA table_info(comments)')).rows.map(r=>r[1].value));
    for(const [column,type] of [['password_salt','TEXT'],['password_hash','TEXT'],['ip_key','TEXT'],['body_key','TEXT'],['updated_at','TEXT'],['deleted_at','TEXT'],['parent_id','TEXT'],['depth','INTEGER NOT NULL DEFAULT 1']]){
      if(!columns.has(column))await sql(`ALTER TABLE comments ADD COLUMN ${column} ${type}`);
    }
    await sql(`UPDATE comments SET status='hidden',deleted_at=created_at WHERE status!='hidden' AND id IN (
      SELECT id FROM (SELECT id, row_number() OVER(PARTITION BY merchant_id,actor_id ORDER BY (status='published') DESC,created_at DESC,id DESC) AS rank FROM comments WHERE status!='hidden') WHERE rank>1)`);
    await sql("CREATE UNIQUE INDEX IF NOT EXISTS comments_one_visible ON comments(merchant_id,actor_id) WHERE status!='hidden'");
    await sql('CREATE INDEX IF NOT EXISTS comments_actor_time ON comments(actor_id,created_at)');
    await sql('CREATE INDEX IF NOT EXISTS comments_ip_time ON comments(ip_key,created_at)');
    await sql('CREATE TABLE IF NOT EXISTS comment_reports (comment_id TEXT NOT NULL, actor_id TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY(comment_id,actor_id))');
    await sql('CREATE TABLE IF NOT EXISTS comment_auth_attempts (id TEXT PRIMARY KEY, attempt_key TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)');
    await sql('CREATE INDEX IF NOT EXISTS comment_auth_attempts_key ON comment_auth_attempts(attempt_key,created_at)');
    await sql("UPDATE payment_reports SET status='published' WHERE status='pending'");
    await sql("UPDATE comments SET status='published' WHERE status='pending'");
    await sql("UPDATE community_meta SET value='2' WHERE key='schema_version'");
    version='2';
  }

  if(version==='2'){
    const columns=new Set((await sql('PRAGMA table_info(comments)')).rows.map(r=>r[1].value));
    if(!columns.has('parent_id'))await sql('ALTER TABLE comments ADD COLUMN parent_id TEXT');
    if(!columns.has('depth'))await sql('ALTER TABLE comments ADD COLUMN depth INTEGER NOT NULL DEFAULT 1');
    // A social comment thread must allow multiple posts and replies from one browser.
    await sql('DROP INDEX IF EXISTS comments_one_visible');
    await sql('CREATE INDEX IF NOT EXISTS comments_parent ON comments(merchant_id,parent_id,status,created_at,id)');
    await sql('CREATE TABLE IF NOT EXISTS comment_likes (comment_id TEXT NOT NULL, actor_id TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY(comment_id,actor_id))');
    await sql('CREATE INDEX IF NOT EXISTS comment_likes_comment ON comment_likes(comment_id)');
    // Payment reports and comments are now published immediately; clear legacy pending states.
    await sql("UPDATE payment_reports SET status='published' WHERE status='pending'");
    await sql("UPDATE comments SET status='published' WHERE status='pending'");
    await sql("UPDATE community_meta SET value='3' WHERE key='schema_version'");
    version='3';
  }

  if(version==='3'){
    const columns=new Set((await sql('PRAGMA table_info(comments)')).rows.map(r=>r[1].value));
    if(!columns.has('ip_prefix'))await sql('ALTER TABLE comments ADD COLUMN ip_prefix TEXT');
    await sql("UPDATE community_meta SET value='4' WHERE key='schema_version'");
  }
}
