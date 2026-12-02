export const h = (value = '') => String(value ?? '').replace(/[&<>"']/g, char =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
export const heading = (title, intro = '') => `<div class="heading"><h1>${title}</h1>${intro ? `<p>${intro}</p>` : ''}</div>`;
import { conditions } from '../rules.mjs';
import { stages, roles, staff, admin, documents, progress, today } from './domain.mjs';

export const number = value => new Intl.NumberFormat('pt-BR').format(value ?? 0);
export const date = value => value ? String(value).slice(0,10).split('-').reverse().join('/') : '';
export const btn = (label,href,style='') => '<a class="button '+style+'" href="'+h(href)+'">'+h(label)+'</a>';
export const link = (label,href) => '<a href="'+h(href)+'">'+h(label)+'</a>';
export const hidden = (name,value) => '<input type="hidden" name="'+name+'" value="'+h(value)+'">';
export const field = (label,name,type='text',value='',attrs='required') => '<label>'+h(label)+'<input type="'+type+'" name="'+name+'" value="'+h(value)+'" '+attrs+'></label>';
export const textarea = (label,name,value='',attrs='') => '<label>'+h(label)+'<textarea name="'+name+'" '+attrs+'>'+h(value)+'</textarea></label>';
export const check = (label,name,value,required=false) => '<label class="check"><input type="checkbox" name="'+name+'" value="1"'+(value?' checked':'')+(required?' required':'')+'><span>'+label+'</span></label>';
export const choice = (value,label,selected='') => '<option value="'+h(value)+'"'+(value===selected?' selected':'')+'>'+h(label)+'</option>';
export const select = (label,name,options,attrs='') => '<label>'+h(label)+'<select name="'+name+'" '+attrs+'>'+options+'</select></label>';
export const submit = (label,style='') => '<button class="button '+style+'" type="submit">'+h(label)+'</button>';
export const form = (action,csrf,body,label,options={}) => '<form method="post" action="'+h(action)+'"'+
  (options.upload?' enctype="multipart/form-data"':'')+(options.attrs?' '+options.attrs:'')+'>'+hidden('csrf',csrf)+body+(label?submit(label,options.style):'')+'</form>';
export const page = (title,inner,description='',narrow=false) => '<div class="container page'+(narrow?' narrow':'')+'">'+heading(h(title),h(description))+inner+'</div>';
const brand = '<a class="brand" href="/" aria-label="Moda do Bem, início"><img width="122" height="70" src="/static/logo-moda-do-bem.svg" alt="Moda do Bem"></a>';
const empty = (title,desc,action='') => '<div class="card empty"><h3>'+h(title)+'</h3><p>'+h(desc)+'</p>'+action+'</div>';
const list = rows => rows.join('');
const labelFor = (rows,id,fallback='') => rows.find(row=>row.id===id)?.label || rows.find(row=>row.id===id)?.name || fallback || id || '';
const section = (name,body,id='') => '<section class="section"'+(id?' id="'+id+'"':'')+'><h2>'+name+'</h2>'+body+'</section>';
const status = key => '<span class="status '+h(key)+'">'+h(stages[key] ?? key)+'</span>';
const siteDescription = 'Doe roupas, acompanhe a entrega e participe das iniciativas de solidariedade em Barueri.';
export function layout(title,body,context) {
  const { user,csrf,path,message,error,origin } = context;
  const priv = !['/','/sobre','/novidades','/pontos-de-coleta','/pontuacao','/campanhas','/privacidade','/termos'].includes(path);
  const nav = (label,href) => '<a href="'+href+'"'+(path===href?' aria-current="page"':'')+'>'+label+'</a>';
  const absolute=origin ? h(origin+path) : '';
  return '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">'+
    '<title>'+h(title)+' | Moda do Bem</title><meta name="description" content="'+siteDescription+'">'+
    (priv?'<meta name="robots" content="noindex,nofollow">':'<meta property="og:title" content="'+h(title)+' | Moda do Bem"><meta property="og:description" content="'+siteDescription+'">'+
    (absolute?'<link rel="canonical" href="'+absolute+'"><meta property="og:image" content="'+h(origin)+'/static/roupas.jpg">':''))+
    '<link rel="icon" href="/static/logo-moda-do-bem.svg"><link rel="stylesheet" href="/static/site.css"><link rel="stylesheet" href="/static/v3.css"><script src="/static/site.js" defer></script></head>'+
    '<body><a class="skip" href="#conteudo">Ir para o conteúdo</a><header class="site-header"><div class="container header">'+brand+
    '<nav aria-label="Navegação principal">'+nav('Como funciona','/#como-funciona')+nav('Campanhas','/campanhas')+nav('Pontos de coleta','/pontos-de-coleta')+
    (user?nav('Minha conta','/conta'):'')+(staff(user?.role)?nav('Administração','/admin'):'')+'</nav><div class="header-actions">'+
    (user?form('/sair',csrf,'','Sair'):nav('Entrar','/entrar'))+btn('Quero doar','/doar')+'</div></div></header>'+
    '<main id="conteudo" tabindex="-1">'+(message?'<div class="container"><p class="notice'+(error?' error':'')+'" role="'+(error?'alert':'status')+'">'+h(message)+'</p></div>':'')+
    body+'</main><footer><div class="container footer">'+brand+'<div><strong>Moda do Bem</strong><p>Doação de roupas em Barueri, SP</p></div>'+
    '<nav aria-label="Informações e redes">'+nav('Sobre nós','/sobre')+nav('Novidades','/novidades')+nav('Privacidade','/privacidade')+nav('Termos','/termos')+
    '<a href="https://www.instagram.com/mb.modadobem/">Instagram</a></nav></div></footer></body></html>';
}
export function home(catalog) {
  const categories = list(catalog.categories.map(item => '<a class="card category" href="/doar">'+
    (item.image?'<img src="/static/'+h(item.image)+'" alt="" width="62" height="62" loading="lazy">':'')+'<strong>'+h(item.label)+'</strong></a>'));
  const pointCount = catalog.points.filter(row=>row.active).length;
  const activeCampaigns = catalog.campaigns.filter(row=>row.starts_at<=today() && row.ends_at>=today()).slice(0,3);
  return '<div class="container"><section class="hero"><div class="hero-copy"><p class="eyebrow">Doação de roupas em Barueri</p>'+
    '<h1>Roupas paradas.<br><em>Novas histórias.</em></h1><p>Doe as peças que você já não usa. Acompanhe a entrega e veja o que sua contribuição ajuda a construir.</p>'+
    '<div class="actions">'+btn('Quero doar','/doar')+btn('Ver pontuação','/pontuacao','secondary')+'</div></div>'+
    '<figure><img src="/static/roupas.jpg" alt="Roupas coloridas separadas para doação" width="1200" height="800" fetchpriority="high">'+
    '<figcaption><span>Pontos de coleta</span>'+link(pointCount?'Consultar pontos disponíveis':'Consultar disponibilidade em Barueri','/pontos-de-coleta')+'</figcaption></figure></section>'+
    section('Como funciona','<div class="grid three">'+list([
      ['Cadastre suas peças','Informe a categoria, o estado e a quantidade de roupas que você quer doar.'],
      ['Combine a entrega','Selecione um ponto disponível e apresente o protocolo na entrega.'],
      ['Acompanhe seus pontos','A equipe confere a doação. Após a aprovação, os pontos entram no seu extrato.']
    ].map(([title,copy],i)=>'<article class="card step"><span aria-hidden="true">'+(i+1)+'</span><h3>'+title+'</h3><p>'+copy+'</p></article>'))+'</div>','como-funciona')+
    section('O que você pode doar','<div class="grid four">'+categories+'</div>')+
    section('Impacto do projeto','<div class="impact card"><div><h3>Mais tempo de uso para cada peça</h3><p>Roupas em condições de uso podem atender outras pessoas e permanecer em circulação.</p></div>'+
    stat('Peças aprovadas',catalog.impact.pieces)+stat('Doações aprovadas',catalog.impact.donations)+'</div>')+
    section('Campanhas em destaque',activeCampaigns.length?'<div class="grid three">'+list(activeCampaigns.map(campaignCard))+'</div>':
      empty('Próximas campanhas','As campanhas aparecem aqui quando a equipe publicar o calendário.',btn('Ver campanhas','/campanhas','secondary')))+
    section('Recompensas','<div class="grid two">'+list(catalog.rewards.slice(0,2).map(row=>'<div class="card"><h3>'+h(row.name)+'</h3><p>'+number(row.cost)+' pontos</p><p>'+h(row.active?'Consulte a disponibilidade na sua conta.':row.description)+'</p></div>'))+'</div>')+
    (catalog.partners.length?section('Organizações parceiras','<div class="grid three">'+list(catalog.partners.map(p=>'<div class="card"><h3>'+h(p.name)+'</h3><p>'+h(p.description)+'</p>'+(p.website?link('Visitar site',p.website):'')+'</div>'))+'</div>'):'')+
    section('Perguntas frequentes','<div class="faq">'+list([
      ['Quais peças posso doar?','Consulte as categorias aceitas. As peças precisam estar limpas e em condições de uso.'],
      ['Quando os pontos entram na conta?','O crédito ocorre quando a equipe aprova a doação. Consulte o extrato na área do doador.'],
      ['Como encontro o ponto de coleta?','Na página Pontos de coleta, busque pela cidade ou pelo CEP e confira o status do local.'],
      ['Como funciona o resgate?','Os pontos são descontados ao solicitar uma recompensa disponível. O voucher aparece quando a equipe registra a emissão autorizada.']
    ].map(([q,a])=>'<details class="card"><summary>'+q+'</summary><p>'+a+'</p></details>'))+'</div>')+
    '<section class="card final-cta"><div><h2>Tem roupas para doar?</h2><p>Crie sua conta para acompanhar cada entrega.</p></div>'+btn('Criar conta','/cadastro','light')+'</section></div>';
}
export function campaignCard(row) {
  const tag = row.starts_at>today()?'Em breve':row.ends_at<today()?'Encerrada':'Em andamento';
  return '<article class="card campaign"><span class="status">'+tag+'</span><h3>'+h(row.name)+'</h3><p>'+h(row.description)+'</p>'+
    '<p>'+date(row.starts_at)+' a '+date(row.ends_at)+'</p><label>Peças aprovadas <progress max="'+h(row.target)+'" value="'+h(row.pieces)+'"></progress></label>'+
    '<p>'+number(row.pieces)+' de '+number(row.target)+' peças</p>'+
    (tag==='Em andamento'?btn('Participar','/doar?campanha='+encodeURIComponent(row.id),'secondary'):'')+'</article>';
}
export function publicPage(path,catalog,query='') {
  if (path==='/campanhas') return page('Campanhas',catalog.campaigns.length?'<div class="grid three">'+list(catalog.campaigns.map(campaignCard))+'</div>':
    empty('Nenhuma campanha publicada','O calendário será atualizado pela equipe.'),'Acompanhe as iniciativas de arrecadação da comunidade.');
  if (path==='/pontos-de-coleta') {
    const value = query.toLocaleLowerCase('pt-BR');
    const clean = value.replace(/\D/g,'');
    const rows = catalog.points.filter(row=>!value || (row.city+' '+row.name).toLocaleLowerCase('pt-BR').includes(value) || (clean && row.cep?.replace(/\D/g,'').includes(clean)));
    const search = '<form method="get" class="search" action="/pontos-de-coleta">'+field('Cidade ou CEP','q','search',query,'maxlength="80"')+submit('Buscar')+'</form>';
    return page('Pontos de coleta',search+(rows.length?'<div class="grid two">'+list(rows.map(row=>{
      const address=[row.address,row.city,row.state,row.cep].filter(Boolean).join(', ');
      return '<article class="card"><span class="status '+(row.active?'approved':'pending')+'">'+(row.active?'Disponível':'Não confirmado')+'</span>'+
        '<h2>'+h(row.name)+'</h2><p>'+h(address)+'</p><p>'+h(row.instructions)+'</p>'+
        (row.hours?'<p><strong>Horário</strong> '+h(row.hours)+'</p>':'')+(row.contact?'<p><strong>Contato</strong> '+h(row.contact)+'</p>':'')+
        (row.active && row.address?link('Ver no mapa','https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(address)):'')+'</article>';
    }))+'</div>':empty('Nenhum local encontrado','Tente buscar por outra cidade ou CEP.')),'Confira onde a equipe está aceitando doações.');
  }
  if (path==='/pontuacao') return page('Tabela de pontuação','<div class="card table-wrap"><table><thead><tr><th scope="col">Categoria</th>'+
    list(conditions.map(key=>'<th scope="col">'+key+'</th>'))+'</tr></thead><tbody>'+list(catalog.categories.map(row=>'<tr><th scope="row">'+h(row.label)+'</th>'+
    list(conditions.map(key=>'<td>'+number(row.rates[key])+'</td>'))+'</tr>'))+'</tbody></table></div>','Valores por peça. O crédito acontece após a aprovação da doação.');
  if (path==='/sobre') return page('Sobre nós','<article class="card prose"><h2>Da Etec para a comunidade</h2><p>O Moda do Bem nasceu em 2023 como trabalho de conclusão de curso na Etec Antônio Furlan, em Barueri. O projeto aproxima quem tem roupas para doar de iniciativas que podem dar novo uso às peças.</p>'+btn('Conhecer as campanhas','/campanhas')+'</article>');
  if (path==='/novidades') return page('Novidades','<div class="grid two"><article class="card story"><h2>Roupas infantis também contam</h2><p>Peças que já ficaram pequenas podem atender outras famílias.</p></article>'+
    '<article class="card story"><img src="/static/roupas.jpg" alt="" loading="lazy"><h2>Cuide das peças antes de doar</h2><p>Separe roupas limpas e confira o estado de cada peça antes de cadastrar a entrega.</p></article></div>');
  if (path==='/privacidade') return page('Privacidade','<article class="card prose"><h2>Dados da sua conta</h2><p>Usamos nome e e-mail para administrar a conta e registrar doações e resgates. Fotos de perfil e da entrega são opcionais. O sistema restringe o acesso à sua conta e aos membros autorizados da equipe.</p>'+
    '<h2>Controle e exclusão</h2><p>Em Meu perfil, você pode atualizar os dados e solicitar a exclusão da conta. Registros operacionais podem ser mantidos de forma desvinculada da sua identidade para integridade do histórico.</p></article>');
  return page('Termos de uso','<article class="card prose"><h2>Doações</h2><p>Registre somente peças que você pode entregar e confira as instruções do ponto de coleta. A equipe avalia as peças antes de creditar os pontos.</p>'+
    '<h2>Resgates</h2><p>As recompensas dependem do estoque e da autorização do parceiro emissor. O protocolo permite acompanhar a solicitação. O voucher válido é registrado separadamente pela equipe.</p></article>');
}
export function authPage(path,csrf,values={},options={}) {
  const register=path==='/cadastro';
  const recover=path==='/recuperar';
  const reset=path==='/redefinir';
  const email=field('E-mail','email','email',values.email,'autocomplete="email" maxlength="254" required');
  const password=field(register||reset?'Nova senha':'Senha','password','password','',register||reset?
    'autocomplete="new-password" minlength="10" maxlength="128" required':'autocomplete="current-password" maxlength="128" required');
  let fields;
  let title;
  let action=path+(options.destination?'?destino=doar':'');
  if (register) {
    title='Crie sua conta';
    fields=field('Nome completo','name','text',values.name,'autocomplete="name" maxlength="100" required')+email+password+
      check('Li os <a href="/termos">termos de uso</a> e a <a href="/privacidade">política de privacidade</a>.','terms',values.terms==='1',true);
  } else if (recover) {
    title='Recupere sua senha';
    fields=email;
  } else if (reset) {
    title='Defina uma nova senha';
    fields=password;
  } else {
    title='Entre na sua conta';
    fields=email+password;
  }
  const alternate=register?'<p>Já tem conta? '+link('Entrar','/entrar')+'</p>':recover?'<p>'+link('Voltar para o login','/entrar')+'</p>':
    reset?'':'<p>Primeira vez por aqui? '+link('Criar conta','/cadastro')+'</p>'+(options.cloud?'<p>'+link('Esqueci minha senha','/recuperar')+'</p>':'');
  return page(title,'<div class="card">'+form(action,csrf,fields,register?'Criar conta':recover?'Enviar link':reset?'Salvar nova senha':'Entrar')+alternate+'</div>',
    recover?'Informe o e-mail cadastrado para receber o link de redefinição.':'Acompanhe suas doações e recompensas.',true);
}
export function stat(label,value) {
  return '<div class="metric"><span>'+h(label)+'</span><strong>'+number(value)+'</strong></div>';
}
export function chart(rows,label) {
  const max=Math.max(1,...rows.map(row=>row.pieces));
  return rows.length?'<div class="chart" aria-label="'+h(label)+'">'+list(rows.map(row=>'<div><span>'+h(row.month)+'</span><meter min="0" max="'+max+'" value="'+h(row.pieces)+'"></meter><strong>'+number(row.pieces)+'</strong></div>'))+'</div>':'<p>O gráfico aparece após a primeira doação aprovada.</p>';
}
export function donationFields(catalog,values={},options={}) {
  const cats=catalog.categories.filter(row=>row.active || row.id===values.category);
  const category = select('Categoria','category',choice('','Selecione a categoria',values.category??'')+
    list(cats.map(row=>choice(row.id,row.label,values.category))),'required'+(options.preview?' data-rates="'+h(JSON.stringify(Object.fromEntries(cats.map(x=>[x.id,x.rates]))))+'"':''));
  return category+select('Estado das peças','condition',list(conditions.map(key=>choice(key,key,values.condition||'Bom'))))+
    field('Quantidade','quantity','number',values.quantity??1,'min="1" max="30" step="1" required');
}
export function donationPage(catalog,csrf,id,values={}) {
  const places=catalog.points.filter(row=>row.active);
  const campaigns=catalog.campaigns.filter(row=>row.starts_at<=today() && row.ends_at>=today());
  if (!places.length) return page('Cadastrar uma doação',empty('Nenhum ponto ativo','A equipe ainda não confirmou um local para novas entregas.',btn('Consultar pontos de coleta','/pontos-de-coleta','secondary')),'');
  const fields = donationFields(catalog,values,{ preview:true });
  const point = select('Ponto de coleta','point',choice('','Selecione o local',values.point??'')+list(places.map(row=>choice(row.id,row.name+' · '+row.city,values.point))),'required');
  const upload=field('Foto opcional das peças','photo','file','','accept="image/png,image/jpeg" aria-describedby="file-help"')+'<small id="file-help">JPEG ou PNG de até 1 MB.</small>';
  const options=select('Campanha opcional','campaign',choice('','Sem campanha',values.campaign??'')+list(campaigns.map(row=>choice(row.id,row.name,values.campaign))));
  return page('Cadastrar uma doação','<div class="card">'+form('/doar',csrf,hidden('id',id)+
    '<fieldset data-step><legend>1. Informe as peças</legend>'+fields+'<output data-estimate aria-live="polite">Selecione a categoria para estimar os pontos.</output></fieldset>'+
    '<fieldset data-step><legend>2. Organize a entrega</legend>'+point+options+upload+'</fieldset>'+
    '<fieldset data-step><legend>3. Revise e confirme</legend><p>Confirme a categoria, a quantidade e o ponto de coleta.</p><div data-review></div></fieldset>'+
    '<div class="actions" data-wizard-actions hidden><button type="button" class="button secondary" data-back>Voltar</button><button type="button" class="button" data-next>Continuar</button></div>',
    'Registrar doação',{ upload:true,attrs:'data-wizard' })+'</div>','Depois da confirmação, use o protocolo para identificar a entrega.',true);
}
export function donationDetail(row,catalog,csrf,user) {
  return page('Acompanhar doação','<div class="grid two"><section class="card"><h2>Comprovante de registro</h2><p class="protocol">'+h(row.protocol)+'</p>'+
    '<p>'+h(labelFor(catalog.categories,row.category))+' · '+number(row.quantity)+' peça(s) · '+h(row.condition)+'</p>'+
    '<p>'+h(labelFor(catalog.points,row.point))+' · '+date(row.created_at)+'</p><p>'+status(row.status)+'</p>'+
    '<p>'+number(row.estimated)+' pontos estimados'+(row.status==='approved'?' · '+number(row.awarded)+' creditados':'')+'</p>'+
    '<img class="qr" src="/doacoes/'+h(row.id)+'/qr" width="145" height="145" alt="Código QR do protocolo '+h(row.protocol)+'">'+
    (row.image_key?link('Ver foto enviada','/doacoes/'+row.id+'/imagem'):'')+
    (row.status==='pending' && row.user_id===user.id?'<details><summary>Cancelar esta doação</summary>'+form('/doacoes/'+row.id+'/cancelar',csrf,'','Confirmar cancelamento',{ style:'secondary' })+'</details>':'')+
    '</section><section class="card"><h2>Linha do tempo</h2><ol class="timeline">'+list(row.history.map(entry=>'<li><strong>'+h(stages[entry.status])+'</strong><p>'+
    date(entry.created_at)+(entry.note?' · '+h(entry.note):'')+'</p></li>'))+'</ol></section></div>',row.protocol);
}
export function statusFilter(selected) {
  return select('Status','status',choice('','Todos os status',selected)+list(Object.entries(stages).map(([key,label])=>choice(key,label,selected))));
}
export function pagination(path,pageNumber,filters,more) {
  const base=new URLSearchParams(filters);
  const at=n => { base.set('pagina',n); return path+'?'+base.toString(); };
  return '<nav class="pagination" aria-label="Paginação">'+(pageNumber>1?link('Página anterior',at(pageNumber-1)):'')+
    (more?link('Próxima página',at(pageNumber+1)):'')+'</nav>';
}
export function dashboard(user,data,catalog,csrf,filters) {
  const o=data.overview;
  const level=progress(o.earned);
  return page('Minha conta','<div class="dashboard-tools"><div class="actions">'+btn('Nova doação','/doar')+btn('Recompensas','/recompensas','secondary')+
    btn('Notificações'+(data.unread?' ('+number(data.unread)+')':''),'/notificacoes','secondary')+'</div>'+
    '<a class="profile" href="/perfil">'+(user.avatar_key?'<img class="avatar" width="44" height="44" src="/avatar" alt="">':'')+'Meu perfil</a></div>'+
    '<div class="metrics">'+stat('Saldo em pontos',o.balance)+stat('Doações registradas',o.total)+stat('Peças doadas',o.pieces)+stat('Pendentes',o.pending)+
    stat('Aprovadas',o.approved)+stat('Resgates',o.redemptions)+'</div><div class="grid two spaced"><section class="card"><h2>Minha contribuição</h2>'+chart(o.months,'Peças aprovadas por mês')+
    '</section><section class="card"><h2>'+h(level.label)+'</h2><p>'+number(level.total)+' pontos recebidos em doações aprovadas</p>'+
    (level.next?'<label>Próximo nível '+h(level.next)+'<progress max="'+level.target+'" value="'+level.total+'"></progress></label>':'<p>Nível máximo alcançado.</p>')+
    (o.approved?'<p><span class="status approved">Primeira doação aprovada</span></p>':'')+'</section></div>'+
    section('Minhas doações','<form method="get" action="/conta#minhas-doacoes" class="search">'+statusFilter(filters.status)+
    field('A partir de','desde','date',filters.since,'')+submit('Aplicar filtros','secondary')+'</form><div class="history">'+
    (data.donations.length?list(data.donations.map(row=>'<article class="card record"><div><h3>'+link(labelFor(catalog.categories,row.category),'/doacoes/'+row.id)+'</h3><p>'+
      h(row.protocol)+' · '+number(row.quantity)+' peça(s) · '+date(row.created_at)+'</p></div>'+status(row.status)+'</article>')):empty('Nenhuma doação para exibir','Se você aplicou filtros, tente outro período ou status.'))+
    '</div>'+pagination('/conta',filters.page,{ status:filters.status,desde:filters.since },data.donations.length===25),'minhas-doacoes')+
    section('Extrato de pontos',data.ledger.length?'<div class="card table-wrap"><table><thead><tr><th scope="col">Data</th><th scope="col">Origem</th><th scope="col">Pontos</th></tr></thead><tbody>'+
    list(data.ledger.map(row=>'<tr><td>'+date(row.created_at)+'</td><td>'+h({ donation:'Aprovação de doação',redemption:'Resgate',migration:'Saldo migrado' }[row.source])+
    '</td><td>'+(row.amount>0?'+':'')+number(row.amount)+'</td></tr>'))+'</tbody></table></div>':empty('Extrato vazio','Os créditos e débitos vão aparecer aqui.'),'extrato')+
    section('Meus resgates','<div class="history">'+(data.redemptions.length?list(data.redemptions.map(redemptionCard)):empty('Nenhum resgate','As recompensas solicitadas vão aparecer aqui.'))+'</div>','resgates')+
    section('Campanhas','<div class="grid three">'+(catalog.campaigns.length?list(catalog.campaigns.slice(0,3).map(campaignCard)):empty('Nenhuma campanha publicada','Veja as próximas iniciativas na página de campanhas.',link('Abrir campanhas','/campanhas')))+'</div>'),
    'Olá, '+user.name+'.');
}
function redemptionCard(row) {
  return '<article class="card record"><div><h3>'+h(row.label)+'</h3><p>'+number(row.cost)+' pontos · '+date(row.created_at)+' · '+h(row.protocol)+'</p>'+
    (row.voucher?'<p><strong>Voucher</strong> '+h(row.voucher)+(row.expires_at?' · Válido até '+date(row.expires_at):'')+'</p>':'')+
    '</div><span class="status '+(row.voucher?'approved':'pending')+'">'+(row.used_at?'Utilizado':row.voucher?'Emitido':'Aguardando emissão')+'</span></article>';
}
export function rewardsPage(catalog,csrf,balance,requestId) {
  const rows=catalog.rewards;
  return page('Recompensas','<div class="grid two">'+list(rows.map(row=>{
    const enabled=row.active && row.stock>0 && (!row.expires_at || row.expires_at>=today()) && catalog.partners.some(p=>p.id===row.partner_id);
    const content=enabled && balance>=row.cost?'<details><summary>Solicitar resgate</summary>'+form('/recompensas',csrf,
      hidden('reward',row.id)+hidden('request',requestId())+'<p>Confirme o débito de '+number(row.cost)+' pontos.</p>','Confirmar resgate',{ style:'light' })+'</details>':
      '<p><span class="status">'+(enabled?'Faltam '+number(row.cost-balance)+' pontos':'Indisponível no momento')+'</span></p>';
    return '<article class="card reward"><h2>'+h(row.name)+'</h2><p>'+number(row.cost)+' pontos</p><p>'+h(row.description)+'</p>'+content+'</article>';
  }))+'</div><p>Veja protocolos e vouchers emitidos em '+link('Meus resgates','/conta#resgates')+'.</p>','Saldo disponível de '+number(balance)+' pontos.');
}
export function profilePage(user,csrf,cloud,canDelete) {
  return page('Meu perfil','<div class="history"><section class="card"><h2>Dados da conta</h2>'+
    form('/perfil',csrf,field('Nome','name','text',user.name,'autocomplete="name" maxlength="100" required')+
      field('E-mail','email','email',user.email,'autocomplete="email" maxlength="254" required')+
      field('Senha atual, para alterar o e-mail','current','password','','autocomplete="current-password" maxlength="128"')+
      check('Receber notificações internas','notifications',user.preferences),'Salvar dados')+'</section>'+
    '<section class="card"><h2>Foto de perfil</h2>'+(user.avatar_key?'<img class="avatar" width="60" height="60" src="/avatar" alt="Foto de perfil">':'')+
    form('/avatar',csrf,field('Imagem JPEG ou PNG de até 1 MB','photo','file','','accept="image/png,image/jpeg" required'),'Salvar foto',{upload:true})+'</section>'+
    '<section class="card"><h2>Segurança</h2>'+form('/perfil/senha',csrf,
      field('Senha atual','current','password','','autocomplete="current-password" maxlength="128" required')+
      field('Nova senha','password','password','','autocomplete="new-password" minlength="10" maxlength="128" required'),'Alterar senha')+'</section>'+
    (user.role==='donor' && canDelete?'<section class="card"><h2>Excluir conta</h2><details><summary>Solicitar exclusão</summary>'+
    form('/perfil/excluir',csrf,'<p>A exclusão remove o acesso à conta e desvincula sua identidade do histórico operacional.</p>'+
      field('Senha atual','password','password','','autocomplete="current-password" maxlength="128" required')+check('Confirmo a exclusão da minha conta.','confirm',false,true),
      'Excluir minha conta',{style:'danger'})+'</details></section>':'')+'</div>',cloud?'Configurações da sua conta Moda do Bem.':'Configurações da conta local.',true);
}
export function notificationsPage(rows,csrf) {
  return page('Notificações',(rows.some(row=>!row.read_at)?form('/notificacoes',csrf,'','Marcar todas como lidas',{style:'secondary'}):'')+
    '<div class="history spaced">'+(rows.length?list(rows.map(row=>'<article class="card record"><div><h3>'+link(row.title,row.link)+'</h3><p>'+h(row.body)+'</p><p>'+date(row.created_at)+'</p></div>'+
      (row.read_at?'<span class="status">Lida</span>':form('/notificacoes',csrf,hidden('id',row.id),'Marcar como lida',{style:'secondary'}))+'</article>')):empty('Nenhuma notificação','Atualizações sobre suas doações e recompensas aparecem aqui.'))+'</div>');
}
export function adminPage(user,data,csrf,filters,sectionName) {
  const tabs=[['Doações','/admin'],...(admin(user.role)?Object.entries(documents).map(([key,d])=>[d.title,'/admin?secao='+key]):[]),
    ...(admin(user.role)?[['Vouchers','/admin?secao=vouchers'],['Auditoria','/admin?secao=auditoria']]:[]),
    ...(user.role==='superadmin'?[['Usuários','/admin?secao=usuarios']]:[])];
  const sidebar='<nav class="admin-nav" aria-label="Módulos administrativos">'+list(tabs.map(([label,href])=>link(label,href)))+'</nav>';
  const o=data.overview;
  let content='';
  if (sectionName==='doacoes') {
    content='<div class="metrics">'+stat('Usuários',o.users)+stat('Doações',o.total)+stat('Peças aprovadas',o.pieces)+stat('Pendentes',o.pending)+
      stat('Aprovadas',o.approved)+stat('Recusadas',o.rejected)+stat('Pontos creditados',o.credits)+stat('Pontos resgatados',o.spent)+stat('Vouchers emitidos',o.issued)+'</div>'+
      '<section class="card spaced"><h2>Entregas aprovadas por mês</h2>'+chart(o.months,'Entregas aprovadas por mês')+'</section>'+
      section('Doações','<div class="actions">'+link('Exportar página em CSV','/admin/relatorio?'+new URLSearchParams({ protocol:filters.protocol,status:filters.status,pagina:filters.page }))+'</div>'+
      '<form method="get" action="/admin" class="search">'+field('Protocolo','protocol','search',filters.protocol,'maxlength="25"')+statusFilter(filters.status)+submit('Buscar e filtrar')+'</form>'+
      '<div class="history">'+(data.donations.length?list(data.donations.map(row=>adminDonation(row,data.catalog??filters.catalog,csrf))):empty('Nenhuma doação','Ajuste os filtros ou aguarde novos registros.'))+'</div>'+
      pagination('/admin',filters.page,{ status:filters.status,protocol:filters.protocol },data.donations.length===25));
  } else if (documents[sectionName]) {
    const definition=documents[sectionName];
    const rows=data.catalog[definition.collection];
    content='<h2>'+h(definition.title)+'</h2><div class="history">'+adminEditor(sectionName,definition,data.catalog,csrf,{})+
      list(rows.map(row=>adminEditor(sectionName,definition,data.catalog,csrf,row)))+'</div>';
  } else if (sectionName==='vouchers') {
    content='<h2>Vouchers</h2><div class="history">'+(data.redemptions.length?list(data.redemptions.map(row=>'<section class="card">'+redemptionCard(row)+
    (row.used_at?'':row.voucher?form('/admin/vale',csrf,hidden('id',row.id)+hidden('use','1'),'Marcar como utilizado',{style:'secondary'}):
      form('/admin/vale',csrf,hidden('id',row.id)+field('Código emitido pelo parceiro','code','text','','maxlength="100" required')+
      field('Vencimento do voucher','expires','date','',''),'Registrar emissão'))+'</section>')):empty('Sem resgates','As solicitações de vale aparecem aqui.'))+'</div>';
  } else if (sectionName==='auditoria') {
    content='<h2>Auditoria</h2><div class="card table-wrap"><table><thead><tr><th scope="col">Data</th><th scope="col">Operação</th><th scope="col">Registro</th></tr></thead><tbody>'+
    list(data.audit.map(row=>'<tr><td>'+date(row.created_at)+'</td><td>'+h(({ saved:'Cadastro atualizado',issued:'Voucher emitido',used:'Voucher utilizado',role:'Permissão alterada' })[row.action]??stages[row.action]??row.action)+'</td><td>'+h(({ categories:'Categoria',points:'Ponto de coleta',campaigns:'Campanha',rewards:'Recompensa',partners:'Parceiro',donation:'Doação',redemption:'Resgate',profile:'Perfil' })[row.entity]??row.entity)+' · '+h(row.entity_id)+'</td></tr>'))+
    '</tbody></table></div>';
  } else {
    content='<h2>Usuários e permissões</h2><div class="history">'+list(data.users.map(row=>'<section class="card"><h3>'+h(row.name)+'</h3><p>'+h(row.email)+'</p>'+
      (row.id===user.id?'<p>'+h(roles[row.role])+'</p>':form('/admin/permissao',csrf,hidden('id',row.id)+select('Perfil','role',list(Object.entries(roles).map(([key,label])=>choice(key,label,row.role)))),'Salvar permissão'))+'</section>'))+'</div>';
  }
  return page('Administração','<div class="admin-layout">'+sidebar+'<div class="admin-content">'+content+'</div></div>');
}
function adminDonation(row,catalog,csrf) {
  const route='/admin/doacao';
  const id=hidden('id',row.id);
  return '<article class="card"><div class="record"><div><h3>'+link(row.protocol,'/doacoes/'+row.id)+'</h3><p>'+h(row.donor||'Conta desvinculada')+
    ' · '+h(labelFor(catalog.points,row.point))+' · '+number(row.quantity)+' peça(s) · '+h(row.condition)+'</p></div>'+status(row.status)+'</div>'+
    (row.status==='pending'?form(route,csrf,id+hidden('target','received'),'Registrar recebimento'):'')+
    (row.status==='received'?form(route,csrf,id+hidden('target','reviewing'),'Iniciar análise',{style:'secondary'}):'')+
    (['received','reviewing'].includes(row.status)?'<details><summary>Aprovar ou corrigir itens</summary>'+
      form(route,csrf,id+hidden('target','approved')+'<div class="grid three">'+donationFields(catalog,row)+'</div>','Aprovar e creditar pontos')+'</details>'+
      '<details><summary>Recusar doação</summary>'+form(route,csrf,id+hidden('target','rejected')+
      textarea('Motivo da recusa','reason','','required minlength="3" maxlength="300"'),'Confirmar recusa',{style:'danger'})+'</details>':'')+'</article>';
}
function adminEditor(kind,definition,catalog,csrf,row) {
  const entries=[['point',catalog.points],['category',catalog.categories],['partner',catalog.partners]];
  const refs=new Map(entries);
  const fields=list(definition.fields.map(([key,label,type])=>{
    const value=row.rates?.[key] ?? row[key];
    if (type==='checkbox') return check(h(label),key,value);
    if (type==='textarea') return textarea(label,key,value,'maxlength="1200"');
    if (refs.has(type)) return select(label,key,choice('','Selecione',value??'')+list(refs.get(type).map(item=>choice(item.id,item.name??item.label,value))));
    const attrs=type==='number'?'min="0" max="1000000" step="1" required':'maxlength="254"';
    return field(label,key,type,value??(type==='number'?0:''),attrs);
  }));
  return '<details class="card"><summary>'+h(row.name??row.label??'Novo registro')+'</summary>'+
    form('/admin/catalogo',csrf,hidden('kind',kind)+hidden('id',row.id)+fields,'Salvar')+'</details>';
}

