import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createLocal } from '../src/local.mjs';
import { businessDay, plusDays } from '../src/v4/commerce-rules.mjs';
import { randomBytes } from 'node:crypto';
import { uid } from '../src/domain.mjs';

if(process.env.VERCEL||process.env.MB_SUPABASE_URL||process.env.MB_SUPABASE_PUBLISHABLE_KEY)
  throw new Error('A demonstração V4 usa somente um SQLite temporário.');
const directory=mkdtempSync(join(tmpdir(),'moda-v4-demo-'));
const password=process.env.MB_DEMO_PASSWORD||randomBytes(18).toString('base64url');
process.env.MB_DB=join(directory,'demo.sqlite');
process.env.MB_FEATURE_V4='1';
process.env.MB_FEATURE_V4_LOGISTICS='1';
process.env.MB_FEATURE_V4_COMMERCE='1';
process.env.HOST='127.0.0.1';
const repo=createLocal();
const {v4}=repo;
const logistics=v4.logisticsModule, commerce=v4.commerceModule;
const rootEmail='equipe@example.test';
await repo.bootstrap('Equipe de demonstração',rootEmail,password);
const root=repo.session(await repo.signin({email:rootEmail,password}));
const account=async (name,email)=>repo.session(await repo.signup({name,email,password}));
const donor=await account('Doador de demonstração','doador@example.test');
const inspector=await account('Fiscal de demonstração','fiscal@example.test');
const operator=await account('Operação de demonstração','logistica@example.test');
const partner=await account('Parceiro de demonstração','lojista@example.test');
const attendant=await account('Atendimento de demonstração','atendimento@example.test');
const point='demonstracao-v4';
repo.saveAdmin(root,'points',{id:point,name:'Ponto fictício de demonstração',city:'Barueri',state:'SP',active:true,
  hours:'8h às 17h · horário ilustrativo',instructions:'Ambiente demonstrativo. Nenhuma entrega real.'});
const school=uid();
v4.saveOperations(root,'school',{id:school,name:'Escola fictícia',active:'1'});
v4.saveOperations(root,'policy',{point,school,max_pieces:'30',social:'1',recycling:'1',instructions:'Têxteis secos e limpos, apenas para simulação.'});
for(const [user,role] of [[inspector,'inspector'],[operator,'logistics']])v4.saveOperations(root,'member',{user_id:user.id,point,role,active:'1'});
const social={category:'Camisetas',condition:'Bom',destination:'social',quantity:25};
const grant=v4.createDonation(donor,{id:uid(),point,campaign:null,items:[social]});
v4.finalizeInspection(inspector,repo.donation(grant,donor).protocol,{items:[social]});
for(const [mode,name] of [['social','Coletor de doação social'],['recycling','Coletor para reciclagem']]) {
  const collector=logistics.saveLogistics(root,'collector',{point,name,modality:mode,capacity:'80',unit:'l',threshold:'75',state:'active'});
  logistics.saveLogistics(inspector,'occupancy',{id:collector,percent:mode==='social'?'50':'25',note:'Amostra fictícia.'});
}
const merchant=commerce.saveCommerce(partner,'merchant',{name:'Loja fictícia de demonstração',legal_name:'Loja de teste',
  document:'12345678000100',contact:'lojista@example.test',city:'Barueri',region:'SP',terms:'Simulação sem validade comercial.'});
commerce.saveCommerce(root,'merchant_status',{id:merchant,state:'approved',reason:'Organização fictícia.'});
const store=commerce.saveCommerce(partner,'store',{merchant,name:'Unidade fictícia',city:'Barueri',region:'SP',address:'Endereço de exemplo',cep:'06400000',active:'1'});
commerce.saveCommerce(partner,'store_member',{store,user_id:attendant.id,active:'1'});
commerce.saveCommerce(partner,'offer',{store,name:'Benefício demonstrativo',description:'Exemplo sem validade comercial.',category:'Vestuário',
  terms:'Apenas para testar a carteira e a validação.',starts:businessDay(),expires:plusDays(businessDay(),30),cost:'50',stock:'5',validity:'7',per_user:'4',refundable:'1'});
const [version]=commerce.partners(root).offers;
commerce.saveCommerce(root,'offer_status',{id:version.id,state:'approved',reason:'Benefício fictício aprovado para demonstração.'});
commerce.saveFinance(root,'fee',{scope:'merchant',target:merchant,amount:'2,00',starts:businessDay(),terms:'Condição fictícia da demonstração local'});
commerce.saveCommerce(partner,'fee_accept',{merchant,id:commerce.partners(partner).fees[0].id});
repo.close();
if(!process.env.MB_DEMO_PASSWORD)console.log('Demonstração V4 · SQLite temporário. Senha fictícia para todas as contas: '+password);
console.log([rootEmail,donor.email,inspector.email,operator.email,partner.email,attendant.email].join(' · '));
process.on('exit',()=>{try{rmSync(directory,{recursive:true,force:true});}catch{}});
await import('../server.mjs');
