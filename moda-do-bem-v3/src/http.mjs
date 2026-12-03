import { readFile, readdir } from 'node:fs/promises';
import { extname } from 'node:path';
import { Readable } from 'node:stream';
import { timingSafeEqual } from 'node:crypto';
import { AppError, assert, admin, staff, stages, roles, documents, text, uid, token, digest, identifier, emailField, passwordField, nameField, donationInput, adminInput, imageFile, today } from './domain.mjs';
import * as v from './views.mjs';
import { qrSvg } from './qr.mjs';
import { calculateAchievements } from './achievements.mjs';
import { authFlow, matchingPassword } from './auth-flow.mjs';
import { authPage, codePage } from './auth-views.mjs';

import * as pilot from './v4/donation-views.mjs';
import * as logisticsView from './v4/logistics-views.mjs';
import * as commercial from './v4/commerce-views.mjs';
import { codeInput, parseGroups, parseReview } from './v4/donation-rules.mjs';

const DAY = 86400;
const maxImage = 1048576;
const staticRoot = new URL('../public/',import.meta.url);
const assetNames = readdir(staticRoot,{withFileTypes:true}).then(items=>new Set(items.filter(x=>x.isFile()).map(x=>x.name)));
const common = { 
  'X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'same-origin',
  'Permissions-Policy':'camera=(), microphone=(), geolocation=()',
  'Content-Security-Policy':"default-src 'none'; img-src 'self' blob:; style-src 'self'; script-src 'self'; connect-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
  'Cache-Control':'no-store'
};
const types={ '.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml',
  '.jpg':'image/jpeg','.jpeg':'image/jpeg','.png':'image/png','.webp':'image/webp' };
const publicTitles={
  '/':'Início','/sobre':'Sobre nós','/novidades':'Novidades','/pontuacao':'Pontuação',
  '/campanhas':'Campanhas','/ajuda':'Central de ajuda','/pontos-de-coleta':'Pontos de coleta','/termos':'Termos de uso','/privacidade':'Privacidade'
};
const alias={
  '/index.html':'/','/indexLogin.php':'/','/doar.php':'/doar','/login.html':'/entrar','/registro.html':'/cadastro',
  '/telaDePerfil.php':'/conta','/edit.php':'/perfil','/tabelaPontuacao.php':'/pontuacao',
  '/resgatarRecompensa.php':'/recompensas','/admin.php':'/admin',
  '/novidades.html':'/novidades','/novidades.php':'/novidades','/sobre-nos.html':'/sobre','/sobre-nos.php':'/sobre'
};
const titles={
  ...publicTitles,'/cadastro':'Cadastro','/entrar':'Entrar','/recuperar':'Recuperar senha','/redefinir':'Redefinir senha',
  '/auth/confirmar':'Confirmar e-mail','/conta':'Minha conta','/doar':'Cadastrar doação','/perfil':'Meu perfil',
  '/recompensas':'Recompensas','/conquistas':'Conquistas','/conquistas/certificado':'Certificado de participação','/notificacoes':'Notificações','/admin':'Administração'
};
const authPaths=new Set(['/entrar','/cadastro','/recuperar','/reenviar-confirmacao','/auth/confirmar']);
const codeRoutes=new Map([['/verificar-email','signup'],['/recuperar/codigo','recovery']]);
const notices={
  criada:'Sua conta foi criada.',confirme:'Se o e-mail puder ser cadastrado, você receberá as instruções de confirmação.',
  conta:'E-mail confirmado. Sua conta está pronta.',recuperacao:'Se houver uma conta elegível, enviaremos as instruções para o e-mail informado.',
  redefinida:'Senha redefinida. Entre novamente.',cancelada:'Doação cancelada.',registrada:'Doação registrada.',
  perfil:'Perfil atualizado. Alterações de e-mail podem exigir confirmação.',foto:'Foto salva.',senha:'Senha alterada.',
  resgate:'Resgate solicitado. Acompanhe a emissão na sua conta.',analise:'Doação atualizada.',catalogo:'Registro salvo.',
  vale:'Voucher atualizado.',permissao:'Permissão atualizada.',excluida:'Sua conta foi excluída.'
};
const parseCookies=header=>{
  const values={};
  for (const segment of (header??'').split(';')) {
    const [name,value]=segment.trim().split('=');
    if (['mb_access','mb_refresh','mb_csrf','mb_recovery','mb_pending'].includes(name) && /^[a-z0-9._~-]{1,4096}$/i.test(value??'')) values[name]=value;
  }
  return values;
};
const constant=(a,b)=>typeof a==='string' && typeof b==='string' && a.length===b.length && timingSafeEqual(Buffer.from(a),Buffer.from(b));
const publicId=value=>{
  assert(identifier(value),'Registro não encontrado.',404);
  return value.toLowerCase();
};
async function payload(request, upload) {
  const type=request.headers.get('content-type')??'';
  const multipart=type.startsWith('multipart/form-data;');
  assert(multipart&&upload || type.startsWith('application/x-www-form-urlencoded'), 'Formato de formulário inválido.',415);
  const limit=multipart?maxImage+16384:16384;
  if (Number(request.headers.get('content-length'))>limit) {
    request.body?.cancel().catch(()=>{});
    throw new AppError('O arquivo ou formulário excede o limite.',413);
  }
  const parts=[];
  let total=0;
  if (request.body) {
    const reader=request.body.getReader();
    try {
      while (true) {
        const {done,value}=await reader.read();
        if (done) break;
        total+=value.length;
        assert(total<=limit,'O arquivo ou formulário excede o limite.',413);
        parts.push(value);
      }
    } catch (error) {
      reader.cancel().catch(()=>{});
      throw error;
    } finally {
      reader.releaseLock();
    }
  }
  try {
    return Object.fromEntries(await new Request('http://localhost/',{ method:'POST',headers:{'content-type':type},body:Buffer.concat(parts) }).formData());
  } catch {
    throw new AppError('Formulário inválido.');
  }
}
async function photo(data,required=false) {
  if (!(data.photo instanceof File) || !data.photo.size) {
    assert(!required,'Selecione uma imagem JPEG ou PNG.');
    return null;
  }
  assert(data.photo.size<=maxImage,'Selecione uma imagem de até 1 MB.',413);
  return imageFile(Buffer.from(await data.photo.arrayBuffer()));
}
function searchFilters(url) {
  const n=Number(url.searchParams.get('pagina'));
  const page=Number.isSafeInteger(n)&&n>=1&&n<=101?n:1;
  const requested=url.searchParams.get('status');
  const status=Object.hasOwn(stages,requested)?requested:'';
  const date=url.searchParams.get('desde')||'';
  const since=/^\d{4}-\d{2}-\d{2}$/.test(date)&&new Date(date).toJSON()?.slice(0,10)===date?date:'';
  return { page, offset:(page-1)*25,status,since,protocol:text(url.searchParams.get('protocol'),25).toUpperCase() };
}
const pdfNote='Confira as informações antes de levar as peças até o local de entrega.';
function csv(data) {
  const cell=value=>{
    let s=String(value??'');
    if (/^[=+\-@\t\r\n]/.test(s)) s="'"+s;
    return '"'+s.replaceAll('"','""')+'"';
  };
  const rows=[['Protocolo','Categoria','Conservação histórica','Quantidade','Doação social','Reciclagem','Status','Pontos creditados','Data'],
    ...data.map(row=>[row.protocol,row.category,row.condition,row.quantity,row.destination_pieces?.social,row.destination_pieces?.recycling,stages[row.status],row.awarded,v.date(row.created_at)])];
  return '\uFEFF'+rows.map(row=>row.map(cell).join(';')).join('\r\n');
}
export function createHandler(repo,{ siteOrigin='',secure=false,allowIndex=false,authSecret,otpDigits,clock }={}) {
  const cloud=repo.mode==='supabase';
  const flow=cloud?authFlow(authSecret,otpDigits,clock):null;
  const csrfPattern=/^[\da-f]{64}$/;
  return async function handle(request,remote='local') {
    const url=new URL(request.url);
    const path=url.pathname;
    const method=request.method;
    const cookies=parseCookies(request.headers.get('cookie'));
    const https=secure||url.protocol==='https:';
    const origin=siteOrigin||url.origin;
    const headers=new Headers(common);
    if (https) headers.set('Strict-Transport-Security','max-age=31536000');
    if (!allowIndex || !Object.hasOwn(publicTitles,path)) headers.set('X-Robots-Tag','noindex, nofollow');
    const pushCookie=(name,value,age)=>headers.append('Set-Cookie',name+'='+value+'; Path=/; HttpOnly; SameSite=Lax; Max-Age='+age+(https?'; Secure':''));
    const saveSession=session=>{
      pushCookie('mb_access',session.access,session.age);
      pushCookie('mb_refresh',session.refresh??'',session.refresh?7*DAY:0);
    };
    const clearSession=()=>{
      for (const name of ['mb_access','mb_refresh','mb_recovery']) pushCookie(name,'',0);
    };
    const response=(body,type,status=200)=>{
      if (type) headers.set('Content-Type',type);
      return new Response(method==='HEAD'?null:body,{ headers,status });
    };
    const redirect=(destination,status=303)=>{
      headers.set('Location',destination);
      return response(null,null,status);
    };
    const csrf=csrfPattern.test(cookies.mb_csrf??'')?cookies.mb_csrf:token();
    let user=null;
    let form={};
    const session={ access:cookies.mb_access,refresh:cookies.mb_refresh };
    const cloudOptions={ cloud,otp:Boolean(flow),destination:url.searchParams.get('destino')==='doar' };
    let pending=flow?.open(cookies.mb_pending,csrf);
    const savePending=state=>{ pending=state; pushCookie('mb_pending',flow.seal(state,csrf),1200); };
    const callback=origin+'/auth/confirmar';
    const destination=cloudOptions.destination?'/doar':'/conta';
    const v4=repo.v4;
    const logistics=v4?.logisticsModule;
    const commerce=v4?.commerceModule;
    let portals=[];
    const render=(body,status=200,message='',error=false,title=titles[path]??'Moda do Bem')=>
      response(v.layout(title,body,{ path,user,csrf,origin:siteOrigin,message,error,achievements:repo.supportsAchievements,v4:Boolean(v4),portals,logistics:Boolean(logistics),commerce:Boolean(commerce) }),'text/html; charset=utf-8',status);
    const timeout=()=>repo.rate(digest(path+'\0'+remote),15);
    const needLogin=()=>assert(user,'Entre na sua conta para continuar.',401);
    const needTeam=()=>assert(staff(user?.role),'Esta página é reservada à equipe.',403);
    const needManager=()=>assert(admin(user?.role),'Permissão administrativa necessária.',403);
    const recoveryMarker=flow?.open(cookies.mb_recovery,csrf);
    const verifiedRecovery=()=>session.access && constant(flow
      ? (recoveryMarker?.kind==='reset'?recoveryMarker.proof:null)
      : cookies.mb_recovery,digest(session.access));
    const startReset=result=>{
      const proof=digest(result.access);
      saveSession({access:result.access,age:Math.min(result.age,600)});
      pushCookie('mb_pending','',0);
      pushCookie('mb_recovery',flow?flow.seal(flow.reset(proof),csrf):proof,600);
      return redirect('/redefinir');
    };
    const donationPath=/^\/doacoes\/([0-9a-f-]+)(?:\/(qr|imagem|cancelar|contestar))?$/i.exec(path);

    try {
      assert(['GET','POST','HEAD'].includes(method),'Método não permitido.',405);
      if (method!=='POST') {
        if (Object.hasOwn(alias,path)) return redirect(alias[path],308);
        if (path==='/healthz') return response(JSON.stringify({status:'ok'}),'application/json');
        if (path==='/robots.txt') {
          const body=allowIndex?'User-agent: *\nDisallow: /admin\nDisallow: /conta\nDisallow: /doacoes\nDisallow: /perfil\nDisallow: /auth\nSitemap: '+origin+'/sitemap.xml\n':'User-agent: *\nDisallow: /\n';
          return response(body,'text/plain; charset=utf-8');
        }
        if (path==='/sitemap.xml') return response('<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+
          Object.keys(publicTitles).map(p=>'<url><loc>'+v.h(origin+p)+'</loc></url>').join('')+'</urlset>','application/xml; charset=utf-8');
        if (path.startsWith('/static/')) {
          const name=path.slice(8);
          assert((await assetNames).has(name)&&Object.hasOwn(types,extname(name)),'Arquivo não encontrado.',404);
          headers.set('Cache-Control','public, max-age=3600');
          return response(await readFile(new URL(name,staticRoot)),types[extname(name)]);
        }
      }

      if (csrf!==cookies.mb_csrf) pushCookie('mb_csrf',csrf,7*DAY);
      if (method==='POST') {
        const refer=request.headers.get('origin');
        assert((!refer || refer===origin || refer===url.origin)&&request.headers.get('sec-fetch-site')!=='cross-site','Origem do formulário inválida.',403);
        form=await payload(request,path==='/doar'||path==='/avatar');
        assert(csrfPattern.test(cookies.mb_csrf??'')&&csrfPattern.test(form.csrf??'')&&constant(cookies.mb_csrf,form.csrf),
          'Formulário expirado. Atualize a página e tente novamente.',403);
      }
      if (session.access) user=await repo.session(session);
      if (!user && session.refresh && repo.refresh) {
        const fresh=await repo.refresh(session.refresh);
        if (fresh) { Object.assign(session,fresh); saveSession(fresh); user=await repo.session(session); }
      }
      if (verifiedRecovery() && !['/redefinir','/sair'].includes(path)) {
        return redirect('/redefinir');
      }
      if (v4&&user) {
        portals=await v4.pointRoles(user);
        if(commerce)portals.push(...await commerce.commercialRoles(user));
        const camera=path==='/fiscal'&&portals.some(row=>row.role==='inspector')||
          path==='/partners/validar'&&portals.some(row=>['merchant','store_staff'].includes(row.role));
        if(camera) headers.set('Permissions-Policy','camera=(self), microphone=(), geolocation=()');
      }
      if (/^\/(?:fiscal|logistica|partners|beneficios|carteira|financeiro)(?:\/|$)/.test(path)&&!user&&method!=='POST') return redirect('/entrar');
      if (path.startsWith('/admin')) {
        if (!user && method!=='POST') return redirect('/entrar');
        needTeam();
      }
      if (!user && method!=='POST' && (['/doar','/conta','/perfil','/avatar','/recompensas','/notificacoes','/boas-vindas','/conquistas','/conquistas/certificado'].includes(path)||donationPath)) {
        return redirect(path==='/doar'?'/entrar?destino=doar':'/entrar');
      }

      if (method==='POST') {
        if (path==='/cadastro') {
          await timeout();
          assert(form.terms==='1' && form.privacy==='1','Confirme os termos e a política de privacidade.');
          const email=emailField(form.email);
          const data={name:nameField(form.name),email,password:matchingPassword(form),callback};
          let result;
          try {
            result=await repo.signup(data);
          } catch (error) {
            if (!flow || !['user_already_exists','email_exists','identity_already_exists'].includes(error.providerCode)) throw error;
          }
          if (flow && !result?.access) {
            savePending(flow.begin('signup',email,cloudOptions.destination));
            return redirect('/verificar-email');
          }
          if (!result) return redirect('/entrar?status=confirme');
          if (session.access) await repo.signout(session);
          saveSession(result);
          return redirect(cloudOptions.destination?destination:'/conta?status=criada');
        }
        if (path==='/entrar') {
          await timeout();
          assert(typeof form.password==='string'&&form.password.length<=128,'E-mail ou senha inválidos.',401);
          const result=await repo.signin({ email:emailField(form.email),password:form.password });
          if (session.access) await repo.signout(session);
          saveSession(result);
          pushCookie('mb_recovery','',0);
          return redirect(destination);
        }
        if (path==='/recuperar' || path==='/reenviar-confirmacao') {
          await timeout();
          const email=emailField(form.email);
          const recovery=path==='/recuperar';
          assert(recovery?cloud:flow,'Esta opção está indisponível.',404);
          if (recovery) await repo.recover(email,callback);
          else await repo.sendSignupCode(email,callback);
          if (!flow) return redirect('/entrar?status=recuperacao');
          savePending(flow.begin(recovery?'recovery':'signup',email,cloudOptions.destination));
          return redirect(recovery?'/recuperar/codigo':'/verificar-email');
        }
        const codePath=path.replace(/\/reenviar$/,'');
        const kind=codeRoutes.get(codePath);
        if (kind) {
          const start=kind==='recovery'?'/recuperar':'/reenviar-confirmacao';
          if (!flow || pending?.kind!==kind) return redirect(start);
          await timeout();
          if (path.endsWith('/reenviar')) {
            if (flow.wait(pending)) headers.set('Retry-After',String(flow.wait(pending)));
            const next=flow.next(pending);
            if (kind==='recovery') await repo.recover(pending.email,callback);
            else await repo.sendSignupCode(pending.email,callback);
            savePending(next);
            return redirect(codePath);
          }
          const result=await repo.verifyCode(pending.email,flow.code(form.code),kind);
          if (session.access && session.access!==result.access) await repo.signout(session);
          if (kind==='recovery') return startReset(result);
          saveSession(result);
          pushCookie('mb_pending','',0);
          return redirect(pending.donate?'/doar':'/boas-vindas');
        }
        if (path==='/auth/confirmar') {
          await timeout();
          const hash=text(form.token_hash,250);
          const type=text(form.type,30);
          assert(/^[a-z0-9_-]{20,250}$/i.test(hash)&&['email','signup','recovery','email_change'].includes(type),'Link inválido.',400);
          const result=await repo.verify(hash,type);
          if (session.access && session.access!==result.access) await repo.signout(session);
          if (type==='recovery') return startReset(result);
          saveSession(result);
          pushCookie('mb_pending','',0);
          return redirect(pending?.kind==='signup'&&pending.donate?'/doar':'/conta?status=conta');
        }
        if (path==='/redefinir') {
          needLogin();
          assert(cloud&&verifiedRecovery(),'Solicite um link válido para redefinir a senha.',403);
          await repo.resetPassword(user,matchingPassword(form));
          clearSession();
          return redirect('/entrar?status=redefinida');
        }
        needLogin();
        switch (path) {
          case '/boas-vindas':
            await repo.onboarding?.(user,true);
            return redirect('/conta');
          case '/sair':
            await repo.signout(session);
            clearSession();
            pushCookie('mb_csrf','',0);
            return redirect('/');
          case '/perfil':
            await repo.updateProfile(user,{ name:nameField(form.name),email:emailField(form.email),password:text(form.current,128),
              preferences:form.notifications==='1',callback:origin+'/auth/confirmar' });
            return redirect('/perfil?status=perfil');
          case '/perfil/senha':
            await timeout();
            saveSession(await repo.changePassword(user,{ current:form.current,password:passwordField(form.password) }));
            return redirect('/perfil?status=senha');
          case '/perfil/excluir':
            assert(form.confirm==='1','Confirme a exclusão da conta.');
            await timeout();
            await repo.deleteAccount(user,{ password:form.password });
            clearSession();
            return redirect('/?status=excluida');
          case '/avatar':
            await repo.setAvatar(user,await photo(form,true));
            return redirect('/perfil?status=foto');
          case '/doar': {
            if(v4) {
              const data={id:publicId(form.id),point:text(form.point,80),campaign:text(form.campaign,80)||null,items:parseGroups(form)};
              const id=await v4.createDonation(user,data,await photo(form));
              return redirect('/doacoes/'+id+'?status=registrada');
            }
            const item={ ...donationInput(form),id:publicId(form.id) };
            const id=await repo.donate(user,item,await photo(form));
            return redirect('/doacoes/'+id+'?status=registrada');
          }
          case '/doar/favorito':
            assert(v4,'Página não encontrada.',404);
            await v4.favoritePoint(user,text(form.point,80),form.active==='1');
            return redirect('/doar');
          case '/fiscal': {
            assert(v4,'Página não encontrada.',404);
            await timeout();
            const data=await v4.findInspection(user,codeInput(form.code,'MDB'));
            return render(pilot.reviewPage(data,(await repo.catalog()).categories,csrf),200,'',false,'Conferir entrega');
          }
          case '/fiscal/finalizar': {
            assert(v4,'Página não encontrada.',404);
            await timeout();
            const code=codeInput(form.code,'MDB');
            const data=await v4.findInspection(user,code);
            await v4.finalizeInspection(user,code,{items:parseReview(form,data.items.length),reason:form.reason});
            return redirect('/fiscal?status=analise');
          }
          case '/logistica':
            assert(logistics,'Página não encontrada.',404);
            await logistics.saveLogistics(user,text(form.kind,30),form);
            return redirect('/logistica?status=catalogo');
          case '/partners':
            assert(commerce,'Página não encontrada.',404);
            await commerce.saveCommerce(user,text(form.kind,30),form);
            return redirect('/partners?status=catalogo');
          case '/partners/validar': {
            assert(commerce,'Página não encontrada.',404);
            await timeout();
            const code=codeInput(form.code,'VCH');
            return render(commercial.validationPage(csrf,await commerce.checkVoucher(user,code),code),200,'',false,'Resultado da validação');
          }
          case '/partners/utilizar':
            assert(commerce,'Página não encontrada.',404);
            await timeout();
            await commerce.useVoucher(user,codeInput(form.code,'VCH'));
            return redirect('/partners/validar?status=vale');
          case '/beneficios':
            assert(commerce,'Página não encontrada.',404);
            await commerce.redeemOffer(user,publicId(form.version),publicId(form.request));
            return redirect('/carteira?status=vale');
          case '/carteira/cancelar':
            assert(commerce,'Página não encontrada.',404);
            await commerce.cancelVoucher(user,publicId(form.id));
            return redirect('/carteira?status=vale');
          case '/financeiro':
            assert(commerce,'Página não encontrada.',404);
            await commerce.saveFinance(user,text(form.kind,30),form);
            return redirect('/financeiro?status=catalogo');
          case '/admin/operacao':
            assert(v4,'Página não encontrada.',404);
            await v4.saveOperations(user,text(form.kind,30),form);
            return redirect('/admin/operacao?status=catalogo');
          case '/admin/operacao/contestacao':
            assert(v4,'Página não encontrada.',404);
            await v4.resolveDispute(user,publicId(form.id),form.outcome,form.reason);
            return redirect('/admin/operacao?status=analise');
          case '/recompensas':
            await repo.redeem(user,text(form.reward,80),publicId(form.request));
            return redirect('/carteira?status=vale');
          case '/notificacoes':
            await repo.markRead(user,form.id?publicId(form.id):null);
            return redirect('/notificacoes');
          case '/admin/doacao': {
            const target=text(form.target,12);
            assert(['received','reviewing','approved','rejected'].includes(target),'Status inválido.');
            await repo.transition(user,publicId(form.id),target,text(form.reason,300),target==='approved'?donationInput(form):null);
            return redirect('/admin?secao=doacoes&status=analise');
          }
          case '/admin/catalogo': {
            needManager();
            const kind=text(form.kind,30);
            const item=adminInput(kind,form);
            await repo.saveAdmin(user,documents[kind].collection,item);
            return redirect('/admin?secao='+kind+'&status=catalogo');
          }
          case '/admin/vale': {
            needManager();
            const code=text(form.code,100);
            const use=form.use==='1';
            const expires=text(form.expires,12)||null;
            assert(use||code,'Informe o código emitido pelo parceiro.');
            assert(!expires||(/^\d{4}-\d{2}-\d{2}$/.test(expires)&&new Date(expires).toJSON()?.slice(0,10)===expires&&expires>=today()),'Informe um vencimento válido.');
            await repo.voucher(user,publicId(form.id),{ use,code,expires });
            return redirect('/admin?secao=vouchers&status=vale');
          }
          case '/admin/permissao': {
            const role=text(form.role,20);
            assert(Object.hasOwn(roles,role),'Perfil inválido.');
            await repo.setRole(user,publicId(form.id),role);
            return redirect('/admin?secao=usuarios&status=permissao');
          }
          default:
            if (donationPath?.[2]==='contestar'&&v4) {
              const id=publicId(donationPath[1]);
              await v4.openDispute(user,id,form.reason);
              return redirect('/doacoes/'+id);
            }
            if (donationPath?.[2]==='cancelar') {
              const id=publicId(donationPath[1]);
              await repo.transition(user,id,'cancelled','',null);
              return redirect('/doacoes/'+id+'?status=cancelada');
            }
            throw new AppError('Página não encontrada.',404);
        }
      }

      const notice=Object.hasOwn(notices,url.searchParams.get('status'))?notices[url.searchParams.get('status')]:'';
      const show=body=>render(body,200,notice);
      if (path==='/') return show(v.home(await repo.catalog()));
      if (path==='/pontuacao'&&v4) return show(pilot.pointsPage(await v4.destinationRates()));
      if (Object.hasOwn(publicTitles,path)) return show(v.publicPage(path,await repo.catalog(),text(url.searchParams.get('q'),80)));
      if (codeRoutes.has(path)) {
        const kind=codeRoutes.get(path);
        if (!flow || pending?.kind!==kind) return redirect(kind==='recovery'?'/recuperar':'/reenviar-confirmacao');
        return show(codePage(pending,csrf,flow.digits,flow.wait(pending)));
      }
      if (authPaths.has(path) && path!=='/auth/confirmar') {
        if (path==='/reenviar-confirmacao') assert(flow,'Esta opção está indisponível.',404);
        if (path==='/recuperar') assert(cloud,'Recuperação por e-mail indisponível no modo local.',503);
        return user?redirect(destination):show(authPage(path,csrf,{},cloudOptions));
      }
      switch (path) {
        case '/boas-vindas':
          return show(v.welcome(user,csrf,await repo.onboarding?.(user)));
        case '/auth/confirmar': {
          assert(cloud,'Confirmação por e-mail indisponível no modo local.',503);
          headers.set('Referrer-Policy','no-referrer');
          const type=text(url.searchParams.get('type'),30);
          const hash=text(url.searchParams.get('token_hash'),250);
          assert(hash&&['email','signup','recovery','email_change'].includes(type),'Link de confirmação inválido.',400);
          return show(v.page(type==='recovery'?'Recuperar acesso':'Confirmar e-mail','<div class="card">'+
            v.form(path,csrf,v.hidden('token_hash',hash)+v.hidden('type',type),'Confirmar e continuar')+'</div>','',true));
        }
        case '/redefinir':
          assert(cloud&&user&&verifiedRecovery(),'Solicite um link válido para redefinir a senha.',403);
          return show(authPage(path,csrf,{},cloudOptions));
        case '/fiscal':
          assert(v4,'Página não encontrada.',404);
          return render(pilot.fiscalPage(await v4.inspectionQueue(user),csrf,portals),200,notice,false,'Moda do Bem Fiscal');
        case '/logistica': {
          assert(logistics,'Página não encontrada.',404);
          const filters={region:text(url.searchParams.get('regiao'),80),school:text(url.searchParams.get('escola'),80),
            modality:text(url.searchParams.get('modalidade'),15),priority:text(url.searchParams.get('prioridade'),15)};
          return render(logisticsView.logisticsPage(await logistics.logistics(user,filters),portals,user,csrf,filters),200,notice,false,'Moda do Bem Logística');
        }
        case '/partners':
          assert(commerce,'Página não encontrada.',404);
          return render(commercial.partnersPage(await commerce.partners(user),csrf),200,notice,false,'Moda do Bem Partners');
        case '/partners/validar':
          assert(commerce,'Página não encontrada.',404);
          assert(portals.some(row=>['merchant','store_staff'].includes(row.role)),'Vínculo comercial necessário.',403);
          return render(commercial.validationPage(csrf),200,notice,false,'Validar voucher');
        case '/beneficios':
          return redirect('/recompensas'+url.search);
        case '/carteira':
          return render(commercial.walletPage([...(commerce?await commerce.wallet(user):[]),...await repo.legacyWallet(user)].sort((a,b)=>b.redeemed_at.localeCompare(a.redeemed_at)),csrf),200,notice,false,'Carteira de vouchers');
        case '/financeiro':
          assert(commerce,'Página não encontrada.',404);
          return render(commercial.financePage(await commerce.financeView(user),csrf),200,notice,false,'Financeiro');
        case '/financeiro/exportar': {
          assert(commerce,'Página não encontrada.',404);
          const {charges}=await commerce.financeView(user);
          const cell=value=>{
            let field=String(value??'');
            if(/^[=+\-@\t\r\n]/.test(field))field="'"+field;
            return '"'+field.replaceAll('"','""')+'"';
          };
          const rows=[['Data','Voucher','Oferta','Unidade','Centavos','Tipo','Cobrança'],
            ...charges.map(row=>[row.business_on,row.voucher,row.label,row.location,row.cents,row.kind,row.invoice])];
          headers.set('Content-Disposition','attachment; filename="moda-do-bem-financeiro.csv"');
          return response('\uFEFF'+rows.map(row=>row.map(cell).join(';')).join('\r\n'),'text/csv; charset=utf-8');
        }
        case '/admin/operacao':
          assert(v4,'Página não encontrada.',404);
          return render(pilot.opsAdmin(await v4.operationsAdmin(user),(await repo.catalog()).categories,csrf),200,notice,false,'Operação dos pontos');
        case '/doar':
          if(v4) return show(pilot.multiDonation(await v4.donationOptions(user),csrf,uid(),text(url.searchParams.get('campanha'),80)));
          return show(v.donationPage(await repo.catalog(),csrf,uid(),{ campaign:text(url.searchParams.get('campanha'),80) }));
        case '/conta': {
          const filter=searchFilters(url);
          const [data,catalog]=await Promise.all([repo.dashboard(user,filter),repo.catalog()]);
          return show(v.dashboard(user,data,catalog,csrf,filter));
        }
        case '/recompensas': {
          const [data,catalog]=await Promise.all([repo.dashboard(user),repo.catalog()]);
          const filters={city:text(url.searchParams.get('cidade'),80),category:text(url.searchParams.get('categoria'),80),
            cep:text(url.searchParams.get('cep'),9),store:text(url.searchParams.get('unidade'),36),query:text(url.searchParams.get('busca'),100),
            page:Math.min(100000,Math.max(1,parseInt(url.searchParams.get('pagina'),10)||1))};
          const market=commerce?commercial.marketplacePage(await commerce.marketplace(user,filters),csrf,uid,filters):'';
          return show(v.rewardsPage(catalog,csrf,data.overview.balance,uid,url.searchParams.get('filtro'),market));
        }
        case '/perfil':
          return show(v.profilePage(user,csrf,cloud,repo.canDelete!==false));
        case '/avatar': {
          assert(user.avatar_key,'Foto não encontrada.',404);
          const file=await repo.image(user,user.avatar_key);
          return response(file.bytes,file.type);
        }
        case '/notificacoes':
          return show(v.notificationsPage(await repo.notifications(user),csrf,url.searchParams.get('filtro')));
        case '/conquistas':
        case '/conquistas/certificado': {
          assert(repo.supportsAchievements,'As conquistas ainda não estão disponíveis neste ambiente.',404);
          const badges=calculateAchievements(await repo.achievementEvents(user));
          if(path==='/conquistas')return show(v.achievementPage(badges));
          const first=badges.find(badge=>badge.id==='first' && badge.unlockedAt);
          assert(first,'O comprovante fica disponível após a primeira doação aprovada.',404);
          return show(v.certificate(user,first.unlockedAt));
        }
        case '/admin': {
          const sub=text(url.searchParams.get('secao'),25)||'visao';
          if (!['doacoes','visao'].includes(sub)) needManager();
          if (sub==='usuarios') assert(user.role==='superadmin','Permissão necessária.',403);
          assert(Object.hasOwn(documents,sub)||['visao','doacoes','vouchers','auditoria','usuarios'].includes(sub),'Seção não encontrada.',404);
          const filter=searchFilters(url);
          const [data,catalog]=await Promise.all([repo.adminView(user,filter),repo.catalog()]);
          return show(v.adminPage(user,data,csrf,{...filter,catalog},sub));
        }
        case '/admin/relatorio': {
          const data=await repo.adminView(user,searchFilters(url));
          headers.set('Content-Disposition','attachment; filename="moda-do-bem-doacoes.csv"');
          return response(csv(data.donations),'text/csv; charset=utf-8');
        }
        default: {
          const voucherQr=/^\/carteira\/([a-f0-9-]+)\/qr$/i.exec(path);
          const legacyQr=/^\/carteira\/legado\/([a-f0-9-]+)\/qr$/i.exec(path);
          if(legacyQr) return response(qrSvg((await repo.legacyWalletVoucher(user,publicId(legacyQr[1]))).code),'image/svg+xml');
          if(voucherQr&&commerce) return response(qrSvg((await commerce.walletVoucher(user,publicId(voucherQr[1]))).code),'image/svg+xml');
          assert(donationPath&&!['cancelar','contestar'].includes(donationPath[2]),'Página não encontrada.',404);
          const row=await repo.donation(publicId(donationPath[1]),user);
          if (donationPath[2]==='qr') return response(qrSvg(row.protocol),'image/svg+xml');
          if (donationPath[2]==='imagem') {
            assert(row.image_key,'Foto não encontrada.',404);
            const file=await repo.image(user,row.image_key);
            return response(file.bytes,file.type);
          }
          const catalog=await repo.catalog();
          const detail=v4&&(row.user_id===user.id||admin(user.role))?await v4.donationDetail(user,row):null;
          return show(v.donationDetail(row,catalog,csrf,user)+pilot.donationDetail(detail,catalog.categories,csrf,row.id,row.user_id===user.id)+
            '<div class="container"><p class="print-help">'+pdfNote+'</p><button type="button" class="button secondary" data-print>Imprimir comprovante</button></div>');
        }
      }
    } catch (error) {
      const known=error instanceof AppError;
      if (!known) console.error(JSON.stringify({ event:'request_error',kind:error?.name??'Error', code:error?.code??null }));
      const status=known?error.status:500;
      const message=known?error.message:'Ocorreu um erro ao concluir a solicitação. Tente novamente.';
      let content;
      if (flow && pending && codeRoutes.get(path.replace(/\/reenviar$/,''))===pending.kind) {
        content=codePage(pending,csrf,flow.digits,flow.wait(pending),true);
      } else if ((authPaths.has(path)||path==='/redefinir') && path!=='/auth/confirmar' && status<500) {
        content=authPage(path,csrf,form,{...cloudOptions,errorField:error.field});
      } else if (path==='/doar'&&user&&status<500) {
        try {
          const id=identifier(form.id)?form.id:uid();
          content=v4?pilot.multiDonation(await v4.donationOptions(user),csrf,id,text(form.campaign,80),form):v.donationPage(await repo.catalog(),csrf,id,form);
        } catch {}
      } else if (path==='/fiscal/finalizar'&&v4&&user&&status<500) {
        try { content=pilot.reviewPage(await v4.findInspection(user,codeInput(form.code,'MDB')),(await repo.catalog()).categories,csrf,form); } catch {}
      }
      const back=path.startsWith('/admin')&&staff(user?.role)?'/admin':user?'/conta':'/';
      return render(content||v.page(status===404?'Página não encontrada':'Não foi possível concluir',
        '<div class="card">'+v.btn('Voltar',back,'secondary')+'</div>','',true),status,message,true);
    }
  };
}
export function nodeAdapter(handler,env=process.env) {
  return async function run(req,res) {
    try {
      const host=typeof req.headers.host==='string'&&/^[a-z0-9.-]+(?::\d+)?$/i.test(req.headers.host)?req.headers.host:'localhost';
      const protocol=env.VERCEL||env.MB_SECURE_COOKIE==='1'?'https':'http';
      const raw=req.url?.startsWith('/')&&!req.url.startsWith('//')?req.url:'/';
      const method=(req.method??'GET').toUpperCase();
      const hasBody=!['GET','HEAD'].includes(method);
      const request=new Request(protocol+'://'+host+raw,{ method,headers:req.headers,
        ...(hasBody?{ body:Readable.toWeb(req),duplex:'half' }:{}) });
      const result=await handler(request,req.socket?.remoteAddress??'local');
      res.statusCode=result.status;
      for (const [key,value] of result.headers) if (key!=='set-cookie') res.setHeader(key,value);
      const cookies=result.headers.getSetCookie();
      if (cookies.length) res.setHeader('Set-Cookie',cookies);
      res.end(result.body?Buffer.from(await result.arrayBuffer()):null);
    } catch {
      if (!res.headersSent) res.writeHead(500,{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store'});
      res.end('Não foi possível atender à solicitação.');
    }
  };
}

