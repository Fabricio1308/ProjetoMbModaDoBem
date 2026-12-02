import { createLocal } from '../src/local.mjs';
import { uid } from '../src/domain.mjs';
import { fileURLToPath } from 'node:url';
if (process.env.VERCEL || process.env.MB_SUPABASE_URL || process.env.MB_SUPABASE_PUBLISHABLE_KEY) {
  throw new Error('A demonstração usa apenas o banco SQLite separado.');
}
const path=fileURLToPath(new URL('../data/demo.sqlite',import.meta.url));
const db=createLocal(path);
const admin=await db.signin({email:'equipe@example.test',password:'ModaBem-Demo-2026!'}).catch(async error=>{
  if (error.status!==401) throw error;
  await db.bootstrap('Equipe de demonstração','equipe@example.test','ModaBem-Demo-2026!');
  return db.signin({email:'equipe@example.test',password:'ModaBem-Demo-2026!'});
});
const staff=db.session(admin);
db.saveAdmin(staff,'points',{id:'demonstracao',name:'Ponto fictício de demonstração',city:'Barueri',state:'SP',active:true,instructions:'Registro fictício para testar a interface, sem entregas reais.'});
db.saveAdmin(staff,'partners',{id:'parceiro-demonstracao',name:'Parceiro fictício de demonstração',description:'Registro de teste. Os vouchers não têm validade.',active:true});
db.saveAdmin(staff,'rewards',{id:'vale-50',name:'Vale-presente demonstrativo de R$ 50',description:'Voucher fictício para testar o fluxo.',amount:50,cost:500,stock:3,active:true,partner_id:'parceiro-demonstracao'});
db.saveAdmin(staff,'campaigns',{id:'campanha-demo',name:'Campanha do Agasalho · demonstração',description:'Campanha fictícia para testar doações.',target:100,starts_at:'2025-01-01',ends_at:'2035-01-01',point_id:'demonstracao',active:true});
const donor=await db.signin({email:'doador@example.test',password:'ModaBem-Demo-2026!'}).catch(error=>{
  if (error.status!==401) throw error;
  return db.signup({name:'Doador de demonstração',email:'doador@example.test',password:'ModaBem-Demo-2026!'});
});
const user=db.session(donor);
if (!db.dashboard(user).overview.total) {
  const id=db.donate(user,{id:uid(),category:'Camisetas',condition:'Bom',quantity:30,point:'demonstracao',campaign:'campanha-demo'});
  db.transition(staff,id,'received','');
  db.transition(staff,id,'approved','');
}
db.close();
process.env.MB_DB=path;
process.env.HOST='127.0.0.1';
console.log('Doador: doador@example.test | Equipe: equipe@example.test | Senha de ambos: ModaBem-Demo-2026!');
await import('../server.mjs');

