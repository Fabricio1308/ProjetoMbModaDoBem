import test from 'node:test';
import { crc32, deflateSync } from 'node:zlib';
import assert from 'node:assert/strict';
import { createLocal } from '../src/local.mjs';
import { createHandler } from '../src/http.mjs';
import { categorySeed, estimate, uid, imageFile } from '../src/domain.mjs';
import { qrMatrix } from '../src/qr.mjs';
const password='Testing-Password-2026';
function client(handle) {
  const cookies={};
  const send=async (path,options={})=>{
    const headers=new Headers(options.headers);
    headers.set('cookie',Object.entries(cookies).map(([key,value])=>key+'='+value).join('; '));
    const response=await handle(new Request('http://localhost:3000'+path,{...options,headers}));
    for (const value of response.headers.getSetCookie()) {
      const key=value.split('=',1)[0];
      cookies[key]=value.slice(key.length+1).split(';',1)[0];
    }
    return response;
  };
  const post=(path,data)=>send(path,{ method:'POST',body:new URLSearchParams({ csrf:cookies.mb_csrf??'',...data }) });
  return { send,post,cookies };
}
async function fixture() {
  const repo=createLocal(':memory:');
  await repo.bootstrap('Equipe','equipe@example.test',password);
  const leader=repo.session(await repo.signin({email:'equipe@example.test',password}));
  repo.saveAdmin(leader,'points',{id:'p1',name:'Ponto de teste',city:'Barueri',state:'SP',active:true});
  repo.saveAdmin(leader,'partners',{id:'issuer',name:'Emissor fictício',active:true});
  repo.saveAdmin(leader,'rewards',{id:'vale-50',name:'Vale fictício',amount:50,cost:500,stock:2,active:true,partner_id:'issuer'});
  return { repo,leader };
}
const donation=()=>({ id:uid(),category:'Camisetas',condition:'Bom',quantity:30,point:'p1',campaign:null });

test('todas as categorias preservam os valores da V2',()=>{
  const expected=[[10,15,20,30],[5,10,15,25],[20,30,45,60],[15,25,30,40]];
  for (const [i,row] of categorySeed.entries()) {
    assert.deepEqual(Object.values(row.rates),expected[i]);
    for (const condition of Object.keys(row.rates)) assert.equal(estimate({categories:categorySeed},{category:row.id,condition,quantity:7}),row.rates[condition]*7);
  }
});
test('landing, aliases e não indexação padrão',async t=>{
  const repo=createLocal(':memory:');
  t.after(()=>repo.close());
  const browser=client(createHandler(repo));
  const home=await browser.send('/');
  assert.equal(home.status,200);
  assert.equal(home.headers.get('x-robots-tag'),'noindex, nofollow');
  assert.match(await home.text(),/Novas histórias|logo-moda-do-bem\.svg/);
  const legacy=await browser.send('/doar.php');
  assert.equal(legacy.status,308);
  assert.equal(legacy.headers.get('location'),'/doar');
  assert.deepEqual(await (await browser.send('/healthz')).json(),{status:'ok'});
  assert.equal((await browser.send('/static/site.css')).status,200);
});
test('sessões, formulários, isolamento, imagem e cancelamento',async t=>{
  const { repo }=await fixture();
  t.after(()=>repo.close());
  const handle=createHandler(repo);
  const donor=client(handle), outsider=client(handle);
  assert.equal((await donor.send('/doar')).headers.get('location'),'/entrar?destino=doar');
  assert.equal((await donor.post('/cadastro',{terms:'1',csrf:'invalido'})).status,403);
  await donor.send('/cadastro');
  assert.equal((await donor.post('/cadastro',{name:'Doador Teste',email:'doador@example.test',password})).status,400);
  assert.equal((await donor.post('/cadastro',{name:'Doador Teste',email:'doador@example.test',password,password_confirmation:password,terms:'1',privacy:'1'})).status,303);
  assert.equal((await donor.send('/admin')).status,403);
  assert.equal((await donor.post('/admin/catalogo',{kind:'locais'})).status,403);
  await outsider.send('/cadastro');
  assert.equal((await outsider.post('/cadastro',{name:'Outro Doador',email:'outro@example.test',password,password_confirmation:password,terms:'1',privacy:'1'})).status,303);
  const item=donation();
  assert.equal((await donor.post('/doar',{...item,quantity:31,campaign:''})).status,400);
  const form=new FormData();
  const chunk=(type,payload)=>{
    const size=Buffer.alloc(4);
    size.writeUInt32BE(payload.length);
    const data=Buffer.concat([Buffer.from(type),payload]);
    const crc=Buffer.alloc(4);
    crc.writeUInt32BE(crc32(data));
    return Buffer.concat([size,data,crc]);
  };
  const header=Buffer.from([0,0,0,1,0,0,0,1,8,0,0,0,0]);
  const png=Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',header),chunk('IDAT',deflateSync(Buffer.from([0,0]))),chunk('IEND',Buffer.alloc(0))]);
  for (const [key,value] of Object.entries({...item,campaign:'',csrf:donor.cookies.mb_csrf})) form.set(key,value);
  form.set('photo',new File([png],'foto.png',{type:'image/png'}));
  const saved=await donor.send('/doar',{method:'POST',body:form});
  assert.equal(saved.status,303,await saved.text());
  const path='/doacoes/'+item.id;
  assert.match(await (await donor.send(path)).text(),/600 pontos estimados/);
  const marker=await donor.send(path+'/qr');
  assert.equal(marker.status,200);
  assert.equal(marker.headers.get('content-type'),'image/svg+xml');
  const image=await donor.send(path+'/imagem');
  assert.equal(image.status,200);
  assert.deepEqual(Buffer.from(await image.arrayBuffer()),png);
  assert.equal((await outsider.send(path)).status,404);
  assert.equal((await outsider.send(path+'/imagem')).status,404);
  assert.equal((await outsider.post(path+'/cancelar',{})).status,404);
  assert.equal((await donor.post(path+'/cancelar',{})).status,303);
  assert.match(await (await donor.send(path)).text(),/Cancelada/);
  assert.match(await (await donor.send('/notificacoes')).text(),/Doação registrada/);
  assert.equal((await donor.post('/notificacoes',{})).status,303);
  assert.equal(repo.dashboard(repo.session({access:donor.cookies.mb_access})).unread,0);
  assert.equal((await donor.post('/sair',{})).status,303);
  assert.equal((await donor.send('/conta')).headers.get('location'),'/entrar');
  await donor.send('/entrar');
  assert.equal((await donor.post('/entrar',{email:'doador@example.test',password:'senha incorreta'})).status,401);
  assert.equal((await donor.post('/entrar',{email:'doador@example.test',password})).status,303);
});
test('crédito é único e saldo resiste a resgates simultâneos',async t=>{
  const { repo,leader }=await fixture();
  t.after(()=>repo.close());
  const user=repo.session(await repo.signup({email:'doador@example.test',name:'Doador Teste',password}));
  const first=repo.donate(user,donation());
  const denied=repo.donate(user,donation());
  assert.throws(()=>repo.transition(user,first,'received',''),{status:403});
  assert.throws(()=>repo.transition(leader,first,'approved',''),{status:409});
  repo.transition(leader,first,'received','');
  repo.transition(leader,first,'reviewing','');
  repo.transition(leader,first,'approved','');
  assert.throws(()=>repo.transition(leader,first,'approved',''),{status:409});
  repo.transition(leader,denied,'received','');
  assert.throws(()=>repo.transition(leader,denied,'rejected',''),{status:400});
  repo.transition(leader,denied,'rejected','Conservação incompatível.');
  const browser=client(createHandler(repo));
  browser.cookies.mb_access=(await repo.signin({email:user.email,password})).access;
  await browser.send('/recompensas');
  const attempts=await Promise.all([uid(),uid()].map(request=>browser.post('/recompensas',{reward:'vale-50',request})));
  assert.deepEqual(attempts.map(x=>x.status).sort(),[303,409]);
  const data=repo.dashboard(user);
  assert.deepEqual(data.ledger.map(row=>row.amount),[-500,600]);
  assert.equal(data.overview.balance,100);
  assert.equal(data.overview.approved,1);
  assert.equal(data.redemptions.length,1);
  const redemption=data.redemptions[0];
  assert.equal((await browser.post('/recompensas',{reward:'vale-50',request:redemption.request_id})).status,303);
  assert.equal(repo.catalog().rewards.find(x=>x.id==='vale-50').stock,1);
  assert.match(redemption.voucher,/^VCH-[A-F0-9]{20}$/);
  const wallet=await browser.send('/carteira');
  assert.match(await wallet.text(),new RegExp(redemption.voucher));
  assert.match((await browser.send('/carteira/legado/'+redemption.id+'/qr')).headers.get('content-type'),/svg/);
  assert.match(repo.legacyWalletVoucher(user,redemption.id).code,/^VCH-[A-F0-9]{20}$/);
  repo.voucher(leader,redemption.id,{use:true});
  assert.ok(repo.dashboard(user).redemptions[0].used_at);
  assert.throws(()=>repo.voucher(leader,redemption.id,{use:true}),{status:409});
  assert.throws(()=>repo.legacyWalletVoucher(user,redemption.id),{status:404});
});
test('alteração de senha e exclusão revogam as sessões',async t=>{
  const repo=createLocal(':memory:');
  t.after(()=>repo.close());
  const original=await repo.signup({name:'Doador teste',email:'doador@example.test',password});
  const user=repo.session(original);
  const next='Another-Testing-Password';
  const changed=await repo.changePassword(user,{current:password,password:next});
  assert.equal(repo.session(original),null);
  assert.equal(repo.session(changed).id,user.id);
  await assert.rejects(repo.deleteAccount(user,{password}),{status:401});
  await repo.deleteAccount(user,{password:next});
  assert.equal(repo.session(changed),null);
});
test('QR versão 1 e tipos de arquivo',()=>{
  const matrix=qrMatrix('MDB-ABCDEF123456');
  assert.equal(matrix.length,21);
  assert.ok(matrix.every(row=>row.length===21&&row.every(bit=>bit===1||bit===0)));
  assert.deepEqual(matrix[0].slice(0,7),[1,1,1,1,1,1,1]);
  assert.throws(()=>imageFile(Buffer.from('<svg></svg>')),{status:400});
});

