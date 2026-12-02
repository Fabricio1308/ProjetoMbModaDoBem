import { createLocal } from '../src/local.mjs';
import { nameField, emailField, passwordField } from '../src/domain.mjs';
if (process.env.MB_SUPABASE_URL || process.env.VERCEL) throw new Error('Este comando vale apenas para SQLite local.');
const [email,...name]=process.argv.slice(2);
const db=createLocal();
try {
  await db.bootstrap(nameField(name.join(' ')),emailField(email),passwordField(process.env.MB_ADMIN_PASSWORD));
  console.log('Conta administrativa local criada.');
} finally {
  db.close();
}

