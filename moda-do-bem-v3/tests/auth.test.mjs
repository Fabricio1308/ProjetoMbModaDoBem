
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHandler } from '../src/http.mjs';
import { createSupabase } from '../src/supabase.mjs';
import { authFlow } from '../src/auth-flow.mjs';
import { AppError } from '../src/domain.mjs';

const email='teste@example.test';
const password='Testing-Password-2026';
const secret=Buffer.alloc(32,31).toString('base64url');
const session={access:'authenticated',refresh:'refresh-token',age:3600};

function fixture() {
  let current=155_000_000, confirmed=false, remaining='012345';
  const calls=[];
  const repo={
    mode:'supabase',rate:async()=>{},
    signup:async data=>{calls.push(['signup',data.email]);return null;},
    sendSignupCode:async address=>{calls.push(['resend',address]);remaining='076543';},
    async verifyCode(address,code,kind) {
      calls.push(['verify',address,kind]);
      if(code!==remaining) throw new AppError('Código inválido ou expirado.',400);
      remaining=null;
      confirmed=true;
      return session;
    },
    async recover(address){calls.push(['recover',address]);remaining='012345';},
    async signout(){},
    async session(credentials){return confirmed&&credentials.access?{id:'donor',name:'Doador teste',email,role:'donor'}:null;},
    async resetPassword(_user,newPassword){calls.push(['reset',newPassword===password]);}
  };
  const handler=createHandler(repo,{authSecret:secret,clock:()=>current});
  const cookies={};
  async function request(path,data) {
    const options={headers:{Cookie:Object.entries(cookies).map(([k,v])=>k+'='+v).join('; ')}};
    if (data!==undefined) {
      options.method='POST';
      options.body=new URLSearchParams({csrf:cookies.mb_csrf??'',...data});
    }
    const response=await handler(new Request('https://example.test'+path,options));
    for (const header of response.headers.getSetCookie()) {
      const [key,value]=header.split(';',1)[0].split('=');
      cookies[key]=value;
    }
    return response;
  }
  return {request,calls,cookies,advance:seconds=>{current+=seconds*1000;}};
}
const signup={email,name:'Doador teste',password,password_confirmation:password,terms:'1',privacy:'1'};

test('estado temporário fica criptografado, vinculado ao navegador e expira',()=>{
  let clock=1000;
  const flow=authFlow(secret,6,()=>clock);
  const pending=flow.seal(flow.begin('signup',email,true),'csrf-value');
  assert.equal(pending.includes(email),false);
  assert.equal(flow.open(pending,'different'),null);
  assert.equal(flow.open(pending,'csrf-value').email,email);
  clock+=1_201_000;
  assert.equal(flow.open(pending,'csrf-value'),null);
});

test('cadastro valida consentimentos e confirmação, preserva o destino e exige o código',async()=>{
  const {request,calls,cookies}=fixture();
  const page=await request('/cadastro?destino=doar');
  assert.match(await page.text(),/Confirme a senha/);
  assert.equal((await request('/cadastro',{...signup,privacy:'0'})).status,400);
  const invalid=await request('/cadastro',{...signup,password_confirmation:'outra senha'});
  assert.equal(invalid.status,400);
  assert.match(await invalid.text(),/As senhas precisam ser iguais/);
  assert.equal(calls.length,0);
  const pending=await request('/cadastro?destino=doar',signup);
  assert.equal(pending.headers.get('location'),'/verificar-email');
  assert.match(pending.headers.getSetCookie().find(x=>x.startsWith('mb_pending=')),/HttpOnly; SameSite=Lax.*Secure/);
  assert.equal(cookies.mb_access,undefined);
  const content=await (await request('/verificar-email')).text();
  assert.match(content,/one-time-code/);
  assert.match(content,/t•••@example.test/);
  assert.doesNotMatch(content,/teste@example.test/);
  assert.equal((await request('/conta')).headers.get('location'),'/entrar');
  assert.equal((await request('/verificar-email',{code:'099999'})).status,400);
  assert.equal((await request('/verificar-email',{code:'012345',email:'outra@example.test'})).headers.get('location'),'/doar');
  assert.equal(cookies.mb_access,'authenticated');
  assert.deepEqual(calls.at(-1),['verify',email,'signup']);
  assert.equal((await request('/verificar-email',{code:'012345'})).headers.get('location'),'/reenviar-confirmacao');
});

test('reenvio respeita cooldown e um código anterior é recusado pelo provedor',async()=>{
  const {request,calls,advance}=fixture();
  await request('/cadastro');
  await request('/cadastro',signup);
  const limited=await request('/verificar-email/reenviar',{});
  assert.equal(limited.status,429);
  assert.equal(limited.headers.get('retry-after'),'60');
  assert.equal(calls.length,1);
  advance(61);
  assert.equal((await request('/verificar-email/reenviar',{})).headers.get('location'),'/verificar-email');
  assert.equal((await request('/verificar-email',{code:'012345'})).status,400);
  assert.equal((await request('/verificar-email',{code:'076543'})).headers.get('location'),'/boas-vindas');
});

test('código de recuperação tem rota separada e sessão temporária sem refresh',async()=>{
  const {request,calls,cookies}=fixture();
  await request('/recuperar');
  assert.equal((await request('/recuperar',{email})).headers.get('location'),'/recuperar/codigo');
  assert.equal((await request('/verificar-email',{code:'012345'})).headers.get('location'),'/reenviar-confirmacao');
  assert.equal((await request('/recuperar/codigo',{code:'012345'})).headers.get('location'),'/redefinir');
  assert.equal(cookies.mb_refresh,'');
  assert.equal((await request('/conta')).headers.get('location'),'/redefinir');
  assert.equal((await request('/redefinir',{password,password_confirmation:'different-password'})).status,400);
  assert.equal((await request('/redefinir',{password,password_confirmation:password})).headers.get('location'),'/entrar?status=redefinida');
  assert.deepEqual(calls.at(-1),['reset',true]);
  assert.equal(cookies.mb_access,'');
});

test('adaptador envia tipos específicos e rejeita usuário com e-mail sem confirmação',async()=>{
  const observations=[];
  const repo=createSupabase({MB_SUPABASE_URL:'https://provider.example.test',MB_SUPABASE_PUBLISHABLE_KEY:'fake-publishable'},async (url,options)=>{
    const pathname=new URL(url).pathname;
    observations.push([pathname,options.body?JSON.parse(options.body):null]);
    if(pathname.endsWith('/resend')) return Response.json({});
    if(pathname.endsWith('/verify')) return Response.json({access_token:'access',user:{email,email_confirmed_at:'2026-12-02'}});
    if(pathname.endsWith('/user')) return Response.json({id:'donor',email});
    return Response.json({id:'donor'});
  });
  await repo.sendSignupCode(email,'https://example.test/auth/confirmar');
  assert.equal((await repo.verifyCode(email,'012345','signup')).access,'access');
  assert.equal((await repo.verifyCode(email,'012345','recovery')).access,'access');
  assert.deepEqual(observations.slice(0,3).map(x=>x[1].type),['signup','signup','recovery']);
  assert.equal(await repo.session({access:'access'}),null);
});
