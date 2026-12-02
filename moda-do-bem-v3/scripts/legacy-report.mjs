import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
const path=process.argv[2];
if (!path) throw new Error('Informe o caminho de uma cópia consistente do banco SQLite da V2.');
const db=new DatabaseSync(path,{readOnly:true});
try {
  const tables=new Set(db.prepare('SELECT name FROM sqlite_schema WHERE type=?').all('table').map(row=>row.name));
  if (!['users','donations','redemptions','sessions'].every(name=>tables.has(name))) throw new Error('O arquivo não corresponde ao esquema da V2.');
  const report={
    sha256:createHash('sha256').update(readFileSync(path)).digest('hex'),
    contas:db.prepare('SELECT count(*) AS total,count(avatar) AS fotos FROM users').get(),
    doacoes:db.prepare('SELECT status,count(*) AS total,coalesce(sum(quantity),0) AS pecas FROM donations GROUP BY status').all(),
    resgates:db.prepare('SELECT count(*) AS total,count(voucher) AS emitidos FROM redemptions').get(),
    divergencias:db.prepare("SELECT count(*) AS total FROM users u WHERE u.points<>coalesce((SELECT sum(points) FROM donations WHERE user_id=u.id AND status='approved'),0)+0-coalesce((SELECT sum(cost) FROM redemptions WHERE user_id=u.id),0)").get().total
  };
  console.log(JSON.stringify(report,null,2));
} finally {
  db.close();
}

