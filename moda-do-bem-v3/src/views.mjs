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
const brand = '<a class="brand" href="/" aria-label="Moda do Bem, in�cio"><img width="122" height="70" src="/static/logo-moda-do-bem.svg" alt="Moda do Bem"></a>';
const empty = (title,desc,action='') => '<div class="card empty"><h3>'+h(title)+'</h3><p>'+h(desc)+'</p>'+action+'</div>';
const list = rows => rows.join('');
const labelFor = (rows,id,fallback='') => rows.find(row=>row.id===id)?.label || rows.find(row=>row.id===id)?.name || fallback || id || '';
const section = (name,body,id='') => '<section class="section"'+(id?' id="'+id+'"':'')+'><h2>'+name+'</h2>'+body+'</section>';
const status = key => '<span class="status '+h(key)+'">'+h(stages[key] ?? key)+'</span>';
const siteDescription = 'Doe roupas, acompanhe a entrega e participe das iniciativas de solidariedade em Barueri.';
export function layout(title,body,context) {
  const { user,csrf,path,message,error,origin,achievements,v4,portals=[],logistics,commerce } = context;
  const priv = !['/','/sobre','/novidades','/pontos-de-coleta','/pontuacao','/campanhas','/ajuda','/privacidade','/termos'].includes(path);
  const nav = (label,href) => '<a href="'+href+'"'+(path===href?' aria-current="page"':'')+'>'+label+'</a>';
  const absolute=origin ? h(origin+path) : '';
  const menu=nav('Como funciona','/#como-funciona')+nav('Campanhas','/campanhas')+nav('Pontos de coleta','/pontos-de-coleta')+nav('Recompensas','/recompensas')+nav('Ajuda','/ajuda');
  const operations=v4&&(portals.some(row=>['inspector','school_manager'].includes(row.role)))?nav('Fiscal','/fiscal'):'';
  const opsAdmin=v4&&admin(user?.role)?nav('Opera��o','/admin/operacao'):'';
  const logisticsNav=logistics&&(admin(user?.role)||portals.some(row=>['logistics','inspector'].includes(row.role)))?nav('Log�stica','/logistica'):'';
  const partnerNav=commerce&&(admin(user?.role)||portals.some(row=>['merchant','store_staff','finance'].includes(row.role)))?nav('Partners','/partners'):'';
  const account=user?operations+opsAdmin+logisticsNav+partnerNav+nav('Minha conta','/conta')+(staff(user.role)?nav('Administra��o','/admin'):'')+form('/sair',csrf,'','Sair'):
    nav('Entrar','/entrar')+btn('Criar conta','/cadastro','secondary');
  const workspace=user&&['/conta','/doar','/perfil','/recompensas','/notificacoes','/conquistas','/beneficios','/carteira'].includes(path);
  if(workspace) {
    const links=[['Vis�o geral','/conta'],['Nova doa��o','/doar'],['Minhas doa��es','/conta#minhas-doacoes'],
      ['Extrato de pontos','/conta#extrato'],['Recompensas','/recompensas'],...(commerce?[['Carteira','/carteira'],['Seja parceiro','/partners']]:[]),...(achievements?[['Conquistas','/conquistas']]:[]),['Notifica��es','/notificacoes'],['Meu perfil','/perfil']];
    const items=links.map(([label,url])=>nav(label,url)).join('');
    body='<div class="container workspace"><aside><nav class="account-nav" aria-label="�rea do doador">'+items+'</nav>'+
      '<details class="account-mobile"><summary>�rea do doador</summary><nav aria-label="�rea do doador">'+items+'</nav></details>'+
      '</aside><div class="workspace-content">'+body+'</div></div>';
  }
  return '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">'+
    '<title>'+h(title)+' | Moda do Bem</title><meta name="description" content="'+siteDescription+'">'+
    (priv?'<meta name="robots" content="noindex,nofollow">':'<meta property="og:title" content="'+h(title)+' | Moda do Bem"><meta property="og:description" content="'+siteDescription+'">'+
    (absolute?'<link rel="canonical" href="'+absolute+'"><meta property="og:image" content="'+h(origin)+'/static/roupas.jpg">':''))+
    '<link rel="icon" href="/static/logo-moda-do-bem.svg"><link rel="stylesheet" href="/static/site.css"><script src="/static/site.js" defer></script>'+(v4?'<link rel="stylesheet" href="/static/v4.css"><script src="/static/v4.js" defer></script>':'')+(v4&&['/fiscal','/partners/validar'].includes(path)?'<script src="/static/qr-decoder.js" defer></script>':'')+'</head>'+
    '<body><a class="skip" href="#conteudo">Ir para o conte�do</a><header class="site-header"><div class="container header">'+brand+
    '<nav class="desktop-nav" aria-label="Navega��o principal">'+menu+'</nav><div class="header-actions">'+account+'</div>'+
    '<details class="mobile-nav"><summary><span aria-hidden="true">?</span> Menu</summary><nav aria-label="Menu principal mobile">'+menu+account+'</nav></details>'+
    '</div></header>'+
    '<main id="conteudo" tabindex="-1">'+(message?'<div class="container"><p class="notice'+(error?' error':'')+'" role="'+(error?'alert':'status')+'">'+h(message)+'</p></div>':'')+
    body+'</main><footer><div class="container footer">'+brand+'<div><strong>Moda do Bem</strong><p>Doa��o de roupas em Barueri, SP</p></div>'+
    '<nav aria-label="Informa��es e redes">'+nav('Sobre n�s','/sobre')+nav('Ajuda','/ajuda')+nav('Novidades','/novidades')+nav('Privacidade','/privacidade')+nav('Termos','/termos')+
    '<a href="https://www.instagram.com/mb.modadobem/">Instagram</a></nav></div></footer></body></html>';
}
export function home(catalog) {
  const categories = list(catalog.categories.map(item => '<a class="card category" href="/doar">'+
    (item.image?'<img src="/static/'+h(item.image)+'" alt="" width="62" height="62" loading="lazy">':'')+'<strong>'+h(item.label)+'</strong></a>'));
  const pointCount = catalog.points.filter(row=>row.active).length;
  const activeCampaigns = catalog.campaigns.filter(row=>row.starts_at<=today() && row.ends_at>=today()).slice(0,3);
  return '<div class="home"><section class="hero"><div class="container hero-inner"><div class="hero-copy"><p class="eyebrow">Doa��o de roupas em Barueri</p>'+
    '<h1>Roupas paradas.<br><em>Novas hist�rias.</em></h1><p>Doe as pe�as que voc� j� n�o usa. Acompanhe a entrega e veja o que sua contribui��o ajuda a construir.</p>'+
    '<div class="actions">'+btn('Quero doar','/doar')+btn('Ver pontos de coleta','/pontos-de-coleta','hero-link')+'</div></div>'+
    '<figure><img src="/static/roupas.jpg" alt="Roupas coloridas separadas para doa��o" width="1200" height="800" fetchpriority="high">'+
    '<figcaption><span>Pontos de coleta</span>'+link(pointCount?'Consultar pontos dispon�veis':'Consultar disponibilidade em Barueri','/pontos-de-coleta')+'</figcaption></figure></div></section><div class="container home-content">'+
    section('Como funciona','<div class="grid three">'+list([
      ['Cadastre suas pe�as','Informe a categoria, o estado e a quantidade de roupas que voc� quer doar.'],
      ['Combine a entrega','Selecione um ponto dispon�vel e apresente o protocolo na entrega.'],
      ['Acompanhe seus pontos','A equipe confere a doa��o. Ap�s a aprova��o, os pontos entram no seu extrato.']
    ].map(([title,copy],i)=>'<article class="card step"><span aria-hidden="true">'+(i+1)+'</span><h3>'+title+'</h3><p>'+copy+'</p></article>'))+'</div>','como-funciona')+
    section('O que voc� pode doar','<div class="grid four">'+categories+'</div>')+
    section('Impacto do projeto','<div class="impact card"><div><h3>Mais tempo de uso para cada pe�a</h3><p>Roupas em condi��es de uso podem atender outras pessoas e permanecer em circula��o.</p></div>'+
    stat('Pe�as aprovadas',catalog.impact.pieces)+stat('Doa��es aprovadas',catalog.impact.donations)+'</div>')+
    section('Campanhas em destaque',activeCampaigns.length?'<div class="grid three">'+list(activeCampaigns.map(campaignCard))+'</div>':
      empty('Pr�ximas campanhas','As campanhas aparecem aqui quando a equipe publicar o calend�rio.',btn('Ver campanhas','/campanhas','secondary')))+
    section('Recompensas','<div class="grid two">'+list(catalog.rewards.slice(0,2).map(row=>'<div class="card"><h3>'+h(row.name)+'</h3><p>'+number(row.cost)+' pontos</p><p>'+h(row.active?'Consulte a disponibilidade na sua conta.':row.description)+'</p></div>'))+'</div>')+
    (catalog.partners.length?section('Organiza��es parceiras','<div class="grid three">'+list(catalog.partners.map(p=>'<div class="card"><h3>'+h(p.name)+'</h3><p>'+h(p.description)+'</p>'+(p.website?link('Visitar site',p.website):'')+'</div>'))+'</div>'):'')+
    section('Perguntas frequentes','<div class="faq">'+list([
      ['Quais pe�as posso doar?','Consulte as categorias aceitas. As pe�as precisam estar limpas e em condi��es de uso.'],
      ['Quando os pontos entram na conta?','O cr�dito ocorre quando a equipe aprova a doa��o. Consulte o extrato na �rea do doador.'],
      ['Como encontro o ponto de coleta?','Na p�gina Pontos de coleta, busque pela cidade ou pelo CEP e confira o status do local.'],
      ['Como funciona o resgate?','Os pontos s�o descontados ao solicitar uma recompensa dispon�vel. O voucher aparece quando a equipe registra a emiss�o autorizada.']
    ].map(([q,a])=>'<details class="card"><summary>'+q+'</summary><p>'+a+'</p></details>'))+'</div>')+
    '<section class="card final-cta"><div><h2>Tem roupas para doar?</h2><p>Crie sua conta para acompanhar cada entrega.</p></div>'+btn('Criar conta','/cadastro','light')+'</section></div></div>';
}
export function campaignCard(row) {
  const tag = row.starts_at>today()?'Em breve':row.ends_at<today()?'Encerrada':'Em andamento';
  return '<article class="card campaign"><span class="status">'+tag+'</span><h3>'+h(row.name)+'</h3><p>'+h(row.description)+'</p>'+
    '<p>'+date(row.starts_at)+' a '+date(row.ends_at)+'</p><label>Pe�as aprovadas <progress max="'+h(row.target)+'" value="'+h(row.pieces)+'"></progress></label>'+
    '<p>'+number(row.pieces)+' de '+number(row.target)+' pe�as</p>'+
    (tag==='Em andamento'?btn('Participar','/doar?campanha='+encodeURIComponent(row.id),'secondary'):'')+'</article>';
}
export function publicPage(path,catalog,query='') {
  if (path==='/ajuda') return page('Central de ajuda','<div class="help-index">'+
    btn('Pontos de coleta','/pontos-de-coleta','secondary')+btn('Pontua��o','/pontuacao','secondary')+
    btn('Minhas doa��es','/conta#minhas-doacoes','secondary')+'</div><div class="faq">'+
    [['codigo','O c�digo n�o chegou','Confira o endere�o, o spam e o lixo eletr�nico. Volte � tela do c�digo e aguarde a contagem para reenviar.'],
    ['doar','Como fa�o uma doa��o?','Escolha a categoria, informe o estado das roupas e selecione um ponto ativo. Guarde o protocolo e apresente-o na entrega.'],
    ['pontos','Quando recebo pontos?','O saldo muda ap�s a equipe aprovar a doa��o. Acompanhe os cr�ditos no seu extrato.'],
    ['recompensa','Como resgato uma recompensa?','Entre na conta, confira os pontos, a validade e a disponibilidade e confirme o resgate.'],
    ['cancelar','Como cancelo uma doa��o?','Abra suas doa��es e use Cancelar enquanto a entrega ainda estiver pendente.'],
    ['dados','Como excluo minha conta?','Abra Meu perfil e siga as instru��es na se��o Excluir conta quando dispon�vel.']].map(([id,title,copy])=>
      '<details class="card" id="'+id+'"'+(id==='codigo'?' open':'')+'><summary>'+title+'</summary><p>'+copy+'</p></details>').join('')+'</div>',
    'Encontre orienta��es para usar sua conta e acompanhar suas doa��es.');
  if (path==='/campanhas') return page('Campanhas',catalog.campaigns.length?'<div class="grid three">'+list(catalog.campaigns.map(campaignCard))+'</div>':
    empty('Nenhuma campanha publicada','O calend�rio ser� atualizado pela equipe.'),'Acompanhe as iniciativas de arrecada��o da comunidade.');
  if (path==='/pontos-de-coleta') {
    const value = query.toLocaleLowerCase('pt-BR');
    const clean = value.replace(/\D/g,'');
    const rows = catalog.points.filter(row=>!value || (row.city+' '+row.name).toLocaleLowerCase('pt-BR').includes(value) || (clean && row.cep?.replace(/\D/g,'').includes(clean)));
    const search = '<form method="get" class="search" action="/pontos-de-coleta">'+field('Cidade ou CEP','q','search',query,'maxlength="80"')+submit('Buscar')+'</form>';
    return page('Pontos de coleta',search+(rows.length?'<div class="grid two">'+list(rows.map(row=>{
      const address=[row.address,row.city,row.state,row.cep].filter(Boolean).join(', ');
      return '<article class="card"><span class="status '+(row.active?'approved':'pending')+'">'+(row.active?'Dispon�vel':'N�o confirmado')+'</span>'+
        '<h2>'+h(row.name)+'</h2><p>'+h(address)+'</p><p>'+h(row.instructions)+'</p>'+
        (row.hours?'<p><strong>Hor�rio</strong> '+h(row.hours)+'</p>':'')+(row.contact?'<p><strong>Contato</strong> '+h(row.contact)+'</p>':'')+
        (row.active && row.address?link('Ver no mapa','https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(address)):'')+'</article>';
    }))+'</div>':empty('Nenhum local encontrado','Tente buscar por outra cidade ou CEP.')),'Confira onde a equipe est� aceitando doa��es.');
  }
  if (path==='/pontuacao') return page('Tabela de pontua��o','<div class="card table-wrap"><table><thead><tr><th scope="col">Categoria</th>'+
    list(conditions.map(key=>'<th scope="col">'+key+'</th>'))+'</tr></thead><tbody>'+list(catalog.categories.map(row=>'<tr><th scope="row">'+h(row.label)+'</th>'+
    list(conditions.map(key=>'<td>'+number(row.rates[key])+'</td>'))+'</tr>'))+'</tbody></table></div>','Valores por pe�a. O cr�dito acontece ap�s a aprova��o da doa��o.');
  if (path==='/sobre') return page('Sobre n�s','<article class="card prose"><h2>Da Etec para a comunidade</h2><p>O Moda do Bem nasceu em 2023 como trabalho de conclus�o de curso na Etec Ant�nio Furlan, em Barueri. O projeto aproxima quem tem roupas para doar de iniciativas que podem dar novo uso �s pe�as.</p>'+btn('Conhecer as campanhas','/campanhas')+'</article>');
  if (path==='/novidades') return page('Novidades','<div class="grid two"><article class="card story"><h2>Roupas infantis tamb�m contam</h2><p>Pe�as que j� ficaram pequenas podem atender outras fam�lias.</p></article>'+
    '<article class="card story"><img src="/static/roupas.jpg" alt="" loading="lazy"><h2>Cuide das pe�as antes de doar</h2><p>Separe roupas limpas e confira o estado de cada pe�a antes de cadastrar a entrega.</p></article></div>');
  if (path==='/privacidade') return page('Privacidade','<article class="card prose"><h2>Dados da sua conta</h2><p>Usamos nome e e-mail para administrar a conta e registrar doa��es e resgates. Fotos de perfil e da entrega s�o opcionais. O sistema restringe o acesso � sua conta e aos membros autorizados da equipe.</p>'+
    '<h2>Controle e exclus�o</h2><p>Em Meu perfil, voc� pode atualizar os dados e solicitar a exclus�o da conta. Registros operacionais podem ser mantidos de forma desvinculada da sua identidade para integridade do hist�rico.</p></article>');
  return page('Termos de uso','<article class="card prose"><h2>Doa��es</h2><p>Registre somente pe�as que voc� pode entregar e confira as instru��es do ponto de coleta. A equipe avalia as pe�as antes de creditar os pontos.</p>'+
    '<h2>Resgates</h2><p>As recompensas dependem do estoque e da autoriza��o do parceiro emissor. O protocolo permite acompanhar a solicita��o. O voucher v�lido � registrado separadamente pela equipe.</p></article>');
}
export function stat(label,value) {
  return '<div class="metric"><span>'+h(label)+'</span><strong>'+number(value)+'</strong></div>';
}
export function chart(rows,label) {
  const max=Math.max(1,...rows.map(row=>row.pieces));
  return rows.length?'<div class="chart" aria-label="'+h(label)+'">'+list(rows.map(row=>'<div><span>'+h(row.month)+'</span><meter min="0" max="'+max+'" value="'+h(row.pieces)+'"></meter><strong>'+number(row.pieces)+'</strong></div>'))+'</div>':'<p>O gr�fico aparece ap�s a primeira doa��o aprovada.</p>';
}
export function donationFields(catalog,values={},options={}) {
  const cats=catalog.categories.filter(row=>row.active || row.id===values.category);
  const category = select('Categoria','category',choice('','Selecione a categoria',values.category??'')+
    list(cats.map(row=>choice(row.id,row.label,values.category))),'required'+(options.preview?' data-rates="'+h(JSON.stringify(Object.fromEntries(cats.map(x=>[x.id,x.rates]))))+'"':''));
  return category+select('Estado das pe�as','condition',list(conditions.map(key=>choice(key,key,values.condition||'Bom'))))+
    field('Quantidade','quantity','number',values.quantity??1,'min="1" max="30" step="1" required');
}
export function donationPage(catalog,csrf,id,values={}) {
  const places=catalog.points.filter(row=>row.active);
  const campaigns=catalog.campaigns.filter(row=>row.starts_at<=today() && row.ends_at>=today());
  if (!places.length) return page('Cadastrar uma doa��o',empty('Nenhum ponto ativo','A equipe ainda n�o confirmou um local para novas entregas.',btn('Consultar pontos de coleta','/pontos-de-coleta','secondary')));
  const cats=catalog.categories.filter(row=>row.active);
  const rates=h(JSON.stringify(Object.fromEntries(cats.map(row=>[row.id,row.rates]))));
  const fields='<div class="category-picker" role="group" aria-label="Categoria">'+list(cats.map(row=>
    '<label class="category-option"><input type="radio" name="category" value="'+h(row.id)+'" required'+(values.category===row.id?' checked':'')+'>'+
    (row.image?'<span class="category-image"><img src="/static/'+h(row.image)+'" alt="" width="40" height="40"></span>':'')+'<span>'+h(row.label)+'</span></label>'))+'</div>';
  const condition=select('Estado das pe�as','condition',list(conditions.map(key=>choice(key,key,values.condition||'Bom'))));
  const quantity='<div class="quantity-control"><button type="button" aria-label="Diminuir quantidade" data-quantity="-1" hidden>-</button>'+
    field('Quantidade','quantity','number',values.quantity??1,'min="1" max="30" step="1" required')+
    '<button type="button" aria-label="Aumentar quantidade" data-quantity="1" hidden>+</button></div>';
  const point=select('Ponto de coleta','point',choice('','Selecione o local',values.point??'')+
    list(places.map(row=>choice(row.id,row.name+' � '+row.city,values.point))),'required');
  const upload=field('Foto opcional das pe�as','photo','file','','accept="image/png,image/jpeg" aria-describedby="file-help"')+
    '<small id="file-help">JPEG ou PNG de at� 1 MB. Em navegadores compat�veis, imagens maiores s�o compactadas antes do envio.</small>'+
    '<div class="photo-preview" data-photo-preview hidden><img alt="Pr�via da foto escolhida"><button type="button" class="text-button" data-remove-photo>Remover foto</button></div>';
  const options=select('Campanha opcional','campaign',choice('','Sem campanha',values.campaign??'')+list(campaigns.map(row=>choice(row.id,row.name,values.campaign))));
  const steps=['Categoria','Estado e quantidade','Entrega','Revis�o'];
  return page('Cadastrar uma doa��o','<ol class="stepper" data-stepper hidden>'+steps.map(label=>'<li>'+label+'</li>').join('')+'</ol>'+
    '<div class="card wizard-card">'+form('/doar',csrf,hidden('id',id)+
    '<fieldset data-step><legend>Selecione a categoria</legend>'+fields+'</fieldset>'+
    '<fieldset data-step><legend>Informe o estado e a quantidade</legend>'+condition+quantity+
    '<output data-estimate aria-live="polite">Selecione as pe�as para estimar os pontos.</output></fieldset>'+
    '<fieldset data-step><legend>Organize a entrega</legend>'+point+options+upload+'</fieldset>'+
    '<fieldset data-step><legend>Revise antes de enviar</legend><p>Confira a categoria, a quantidade e o ponto de coleta.</p><div data-review></div></fieldset>'+
    '<div class="actions" data-wizard-actions hidden><button type="button" class="button secondary" data-back>Voltar</button><button type="button" class="button" data-next>Continuar</button></div>',
    'Registrar doa��o',{upload:true,attrs:'data-wizard data-rates="'+rates+'" data-auth-form'})+'</div>',
    'O protocolo ser� gerado ap�s o registro.');
}
export function welcome(user,csrf,done=false) {
  return page('Boas-vindas, '+user.name,'<section class="card"><h2>Comece por aqui</h2><ul class="welcome-list">'+
    '<li>'+link('Consulte a tabela de pontos','/pontuacao')+'</li><li>'+link('Encontre um ponto de coleta','/pontos-de-coleta')+'</li>'+
    '<li>'+link('Fa�a sua primeira doa��o','/doar')+'</li></ul>'+
    (done?btn('Ir para minha conta','/conta'):form('/boas-vindas',csrf,'','Ir para minha conta'))+'</section>',
    'Veja os primeiros passos para doar e acompanhar suas entregas.',true);
}
export function donationDetail(row,catalog,csrf,user) {
  return page('Acompanhar doa��o','<div class="grid two"><section class="card"><h2>Comprovante de registro</h2><p class="protocol">'+h(row.protocol)+'</p>'+
    '<button type="button" class="button secondary" data-copy="'+h(row.protocol)+'" hidden>Copiar protocolo</button><span aria-live="polite" data-copy-status></span>'+
    '<p>'+h(labelFor(catalog.categories,row.category))+' � '+number(row.quantity)+' pe�a(s) � '+h(row.condition)+'</p>'+
    '<p>'+h(labelFor(catalog.points,row.point))+' � '+date(row.created_at)+'</p><p>'+status(row.status)+'</p>'+
    '<p>'+number(row.estimated)+' pontos estimados'+(row.status==='approved'?' � '+number(row.awarded)+' creditados':'')+'</p>'+
    '<img class="qr" src="/doacoes/'+h(row.id)+'/qr" width="145" height="145" alt="C�digo QR do protocolo '+h(row.protocol)+'">'+
    (row.image_key?link('Ver foto enviada','/doacoes/'+row.id+'/imagem'):'')+
    (row.status==='pending' && row.user_id===user.id?'<details><summary>Cancelar esta doa��o</summary>'+form('/doacoes/'+row.id+'/cancelar',csrf,'','Confirmar cancelamento',{ style:'secondary' })+'</details>':'')+
    '</section><section class="card"><h2>Linha do tempo</h2><ol class="timeline">'+list(row.history.map(entry=>'<li><strong>'+h(stages[entry.status])+'</strong><p>'+
    date(entry.created_at)+(entry.note?' � '+h(entry.note):'')+'</p></li>'))+'</ol></section></div>',row.protocol);
}
export function statusFilter(selected) {
  return select('Status','status',choice('','Todos os status',selected)+list(Object.entries(stages).map(([key,label])=>choice(key,label,selected))));
}
export function pagination(path,pageNumber,filters,more) {
  const base=new URLSearchParams(filters);
  const at=n => { base.set('pagina',n); return path+'?'+base.toString(); };
  return '<nav class="pagination" aria-label="Pagina��o">'+(pageNumber>1?link('P�gina anterior',at(pageNumber-1)):'')+
    (more?link('Pr�xima p�gina',at(pageNumber+1)):'')+'</nav>';
}
export function dashboard(user,data,catalog,csrf,filters) {
  const o=data.overview;
  const level=progress(o.earned);
  return page('Minha conta','<div class="dashboard-tools"><div class="actions">'+btn('Nova doa��o','/doar')+btn('Recompensas','/recompensas','secondary')+
    btn('Notifica��es'+(data.unread?' ('+number(data.unread)+')':''),'/notificacoes','secondary')+'</div>'+
    '<a class="profile" href="/perfil">'+(user.avatar_key?'<img class="avatar" width="44" height="44" src="/avatar" alt="">':'')+'Meu perfil</a></div>'+
    '<div class="metrics account-metrics">'+stat('Saldo em pontos',o.balance)+stat('Doa��es registradas',o.total)+stat('Pe�as doadas',o.pieces)+stat('Pendentes',o.pending)+
    stat('Aprovadas',o.approved)+stat('Resgates',o.redemptions)+'</div><div class="grid two spaced"><section class="card"><h2>Minha contribui��o</h2>'+chart(o.months,'Pe�as aprovadas por m�s')+
    '</section><section class="card"><h2>'+h(level.label)+'</h2><p>'+number(level.total)+' pontos recebidos em doa��es aprovadas</p>'+
    (level.next?'<label>Pr�ximo n�vel '+h(level.next)+'<progress max="'+level.target+'" value="'+level.total+'"></progress></label>':'<p>N�vel m�ximo alcan�ado.</p>')+
    (o.approved?'<p><span class="status approved">Primeira doa��o aprovada</span></p>':'')+'</section></div>'+
    section('Minhas doa��es','<form method="get" action="/conta#minhas-doacoes" class="search">'+statusFilter(filters.status)+
    field('A partir de','desde','date',filters.since,'')+submit('Aplicar filtros','secondary')+'</form><div class="history">'+
    (data.donations.length?list(data.donations.map(row=>'<article class="card record"><div><h3>'+link(labelFor(catalog.categories,row.category),'/doacoes/'+row.id)+'</h3><p>'+
      h(row.protocol)+' � '+number(row.quantity)+' pe�a(s) � '+date(row.created_at)+'</p></div>'+status(row.status)+'</article>')):empty('Nenhuma doa��o para exibir','Se voc� aplicou filtros, tente outro per�odo ou status.'))+
    '</div>'+pagination('/conta',filters.page,{ status:filters.status,desde:filters.since },data.donations.length===25),'minhas-doacoes')+
    section('Extrato de pontos',data.ledger.length?'<div class="card table-wrap"><table><thead><tr><th scope="col">Data</th><th scope="col">Origem</th><th scope="col">Pontos</th></tr></thead><tbody>'+
    list(data.ledger.map(row=>'<tr><td>'+date(row.created_at)+'</td><td>'+h({ donation:'Aprova��o de doa��o',redemption:'Resgate',migration:'Saldo migrado',voucher_refund:'Devolu��o de voucher' }[row.source])+
    '</td><td>'+(row.amount>0?'+':'')+number(row.amount)+'</td></tr>'))+'</tbody></table></div>':empty('Extrato vazio','Os cr�ditos e d�bitos v�o aparecer aqui.'),'extrato')+
    section('Meus resgates','<div class="history">'+(data.redemptions.length?list(data.redemptions.map(redemptionCard)):empty('Nenhum resgate','As recompensas solicitadas v�o aparecer aqui.'))+'</div>','resgates')+
    section('Campanhas','<div class="grid three">'+(catalog.campaigns.length?list(catalog.campaigns.slice(0,3).map(campaignCard)):empty('Nenhuma campanha publicada','Veja as pr�ximas iniciativas na p�gina de campanhas.',link('Abrir campanhas','/campanhas')))+'</div>'),
    'Ol�, '+user.name+'.');
}
function redemptionCard(row) {
  return '<article class="card record"><div><h3>'+h(row.label)+'</h3><p>'+number(row.cost)+' pontos � '+date(row.created_at)+' � '+h(row.protocol)+'</p>'+
    (row.voucher?'<p><strong>Voucher</strong> '+h(row.voucher)+(row.expires_at?' � V�lido at� '+date(row.expires_at):'')+'</p>':'')+
    '</div><span class="status '+(row.voucher?'approved':'pending')+'">'+(row.used_at?'Utilizado':row.voucher?'Emitido':'Aguardando emiss�o')+'</span></article>';
}
export function rewardsPage(catalog,csrf,balance,requestId,filter,market='') {
  const offerings=catalog.rewards.map(row=>{
    const expired=Boolean(row.expires_at && row.expires_at<today());
    const enabled=row.active && row.stock>0 && !expired && catalog.partners.some(p=>p.id===row.partner_id);
    return {...row,enabled,expired};
  });
  const rows=offerings.filter(row=>filter==='disponiveis'?row.enabled:filter==='saldo'?row.enabled&&balance>=row.cost:true);
  const tabs='<nav class="filters" aria-label="Filtrar recompensas">'+link('Todas','/recompensas')+
    link('Dispon�veis','/recompensas?filtro=disponiveis')+link('Com meu saldo','/recompensas?filtro=saldo')+'</nav>';
  return page('Recompensas',market+(market?'<h2>Recompensas do programa</h2>':'')+tabs+(rows.length?'<div class="grid two">'+list(rows.map(row=>{
    const content=row.enabled&&balance>=row.cost?'<details><summary>Solicitar resgate</summary>'+form('/recompensas',csrf,
      hidden('reward',row.id)+hidden('request',requestId())+'<p>Confirme o d�bito de '+number(row.cost)+' pontos.</p>','Confirmar resgate',{style:'light'})+'</details>':
      '<p><span class="status">'+(row.expired?'Oferta encerrada':row.enabled?'Faltam '+number(row.cost-balance)+' pontos':'Indispon�vel no momento')+'</span></p>';
    const meter=row.enabled&&row.cost>0?'<label>Progresso para resgate <progress max="'+h(row.cost)+'" value="'+h(Math.min(balance,row.cost))+'"></progress></label>':'';
    return '<article class="card reward"><h2>'+h(row.name)+'</h2><p>'+number(row.cost)+' pontos</p><p>'+h(row.description)+'</p>'+
      (row.expires_at?'<p>Dispon�vel at� '+date(row.expires_at)+'</p>':'')+meter+content+'</article>';
  }))+'</div>':empty('Nenhuma recompensa neste filtro','Consulte todas as recompensas para ver as op��es.'))+
    '<p>Veja protocolos e vouchers emitidos em '+link('Meus resgates','/conta#resgates')+'.</p>','Saldo dispon�vel de '+number(balance)+' pontos.');
}
export function achievementPage(rows) {
  const hasDonation=rows.some(row=>row.id==='first'&&row.unlockedAt);
  return page('Conquistas',(hasDonation?btn('Certificado de participa��o','/conquistas/certificado','secondary'):'')+
    '<div class="grid three spaced">'+list(rows.map(badge=>'<article class="card achievement"><p><span class="status '+(badge.unlockedAt?'approved':'')+'">'+
      (badge.unlockedAt?'Desbloqueada em '+date(badge.unlockedAt):'Em andamento')+'</span></p><h2>'+h(badge.title)+'</h2><p>'+h(badge.hint)+'</p>'+
      '<label>Progresso <progress max="'+badge.target+'" value="'+badge.progress+'"></progress></label><p>'+badge.progress+' de '+badge.target+'</p></article>'))+'</div>');
}
export function certificate(user,approvedAt) {
  return page('Certificado de participa��o','<section class="card certificate"><img src="/static/logo-moda-do-bem.svg" width="118" height="70" alt="Moda do Bem">'+
    '<h2>'+h(user.name)+'</h2><p>Participou da iniciativa Moda do Bem e teve a primeira doa��o aprovada em '+date(approvedAt)+'.</p>'+
    '<button type="button" class="button secondary" data-print>Imprimir certificado</button></section>');
}
export function profilePage(user,csrf,cloud,canDelete) {
  return page('Meu perfil','<div class="history"><section class="card"><h2>Dados da conta</h2>'+
    form('/perfil',csrf,field('Nome','name','text',user.name,'autocomplete="name" maxlength="100" required')+
      field('E-mail','email','email',user.email,'autocomplete="email" maxlength="254" required')+
      field('Senha atual, para alterar o e-mail','current','password','','autocomplete="current-password" maxlength="128"')+
      check('Receber notifica��es internas','notifications',user.preferences),'Salvar dados')+'</section>'+
    '<section class="card"><h2>Foto de perfil</h2>'+(user.avatar_key?'<img class="avatar" width="60" height="60" src="/avatar" alt="Foto de perfil">':'')+
    form('/avatar',csrf,field('Imagem JPEG ou PNG de at� 1 MB','photo','file','','accept="image/png,image/jpeg" required'),'Salvar foto',{upload:true})+'</section>'+
    '<section class="card"><h2>Seguran�a</h2>'+form('/perfil/senha',csrf,
      field('Senha atual','current','password','','autocomplete="current-password" maxlength="128" required')+
      field('Nova senha','password','password','','autocomplete="new-password" minlength="10" maxlength="128" required'),'Alterar senha')+'</section>'+
    (user.role==='donor' && canDelete?'<section class="card"><h2>Excluir conta</h2><details><summary>Solicitar exclus�o</summary>'+
    form('/perfil/excluir',csrf,'<p>A exclus�o remove o acesso � conta e desvincula sua identidade do hist�rico operacional.</p>'+
      field('Senha atual','password','password','','autocomplete="current-password" maxlength="128" required')+check('Confirmo a exclus�o da minha conta.','confirm',false,true),
      'Excluir minha conta',{style:'danger'})+'</details></section>':'')+'</div>',cloud?'Configura��es da sua conta Moda do Bem.':'Configura��es da conta local.',true);
}
export function notificationsPage(rows,csrf,filter) {
  const filtered=rows.filter(row=>filter==='nao-lidas'?!row.read_at:filter==='lidas'?Boolean(row.read_at):true);
  const tabs='<nav class="filters" aria-label="Filtrar notifica��es">'+link('Todas','/notificacoes')+
    link('N�o lidas','/notificacoes?filtro=nao-lidas')+link('Lidas','/notificacoes?filtro=lidas')+'</nav>';
  return page('Notifica��es',tabs+(rows.some(row=>!row.read_at)?form('/notificacoes',csrf,'','Marcar todas como lidas',{style:'secondary'}):'')+
    '<div class="history spaced">'+(filtered.length?list(filtered.map(row=>'<article class="card record"><div><h3>'+link(row.title,row.link)+'</h3><p>'+h(row.body)+'</p><p>'+date(row.created_at)+'</p></div>'+
      (row.read_at?'<span class="status">Lida</span>':form('/notificacoes',csrf,hidden('id',row.id),'Marcar como lida',{style:'secondary'}))+'</article>')):empty('Nenhuma notifica��o','Atualiza��es sobre suas doa��es e recompensas aparecem aqui.'))+'</div>');
}
export function adminPage(user,data,csrf,filters,sectionName) {
  const tabs=[['Vis�o geral','/admin'],['Doa��es','/admin?secao=doacoes'],...(admin(user.role)?Object.entries(documents).map(([key,d])=>[d.title,'/admin?secao='+key]):[]),
    ...(admin(user.role)?[['Vouchers','/admin?secao=vouchers'],['Auditoria','/admin?secao=auditoria']]:[]),
    ...(user.role==='superadmin'?[['Usu�rios','/admin?secao=usuarios']]:[])];
  const items=list(tabs.map(([label,href])=>link(label,href)));
  const sidebar='<aside><nav class="admin-nav" aria-label="M�dulos administrativos">'+items+'</nav><details class="account-mobile"><summary>M�dulos administrativos</summary><nav aria-label="M�dulos administrativos">'+items+'</nav></details></aside>';
  const o=data.overview;
  let content='';
  if (sectionName==='visao') {
    content='<div class="metrics account-metrics">'+stat('Usu�rios',o.users)+stat('Doa��es',o.total)+stat('Pe�as aprovadas',o.pieces)+stat('Pendentes',o.pending)+
      stat('Aprovadas',o.approved)+stat('Recusadas',o.rejected)+stat('Pontos creditados',o.credits)+stat('Pontos resgatados',o.spent)+stat('Vouchers emitidos',o.issued)+'</div>'+
      '<section class="card spaced"><h2>Entregas aprovadas por m�s</h2>'+chart(o.months,'Entregas aprovadas por m�s')+'</section>'+btn('Gerenciar doa��es','/admin?secao=doacoes');
  } else if (sectionName==='doacoes') {
    content=
      section('Doa��es','<div class="actions">'+link('Exportar p�gina em CSV','/admin/relatorio?'+new URLSearchParams({ protocol:filters.protocol,status:filters.status,pagina:filters.page }))+'</div>'+
      '<form method="get" action="/admin" class="search">'+hidden('secao','doacoes')+field('Protocolo','protocol','search',filters.protocol,'maxlength="25"')+statusFilter(filters.status)+submit('Buscar e filtrar')+'</form>'+
      '<div class="history">'+(data.donations.length?list(data.donations.map(row=>adminDonation(row,data.catalog??filters.catalog,csrf))):empty('Nenhuma doa��o','Ajuste os filtros ou aguarde novos registros.'))+'</div>'+
      pagination('/admin',filters.page,{ secao:'doacoes',status:filters.status,protocol:filters.protocol },data.donations.length===25));
  } else if (documents[sectionName]) {
    const definition=documents[sectionName];
    const rows=data.catalog[definition.collection];
    content='<h2>'+h(definition.title)+'</h2><div class="history">'+adminEditor(sectionName,definition,data.catalog,csrf,{})+
      list(rows.map(row=>adminEditor(sectionName,definition,data.catalog,csrf,row)))+'</div>';
  } else if (sectionName==='vouchers') {
    content='<h2>Vouchers</h2><div class="history">'+(data.redemptions.length?list(data.redemptions.map(row=>'<section class="card">'+redemptionCard(row)+
    (row.used_at?'':row.voucher?form('/admin/vale',csrf,hidden('id',row.id)+hidden('use','1'),'Marcar como utilizado',{style:'secondary'}):
      form('/admin/vale',csrf,hidden('id',row.id)+field('C�digo emitido pelo parceiro','code','text','','maxlength="100" required')+
      field('Vencimento do voucher','expires','date','',''),'Registrar emiss�o'))+'</section>')):empty('Sem resgates','As solicita��es de vale aparecem aqui.'))+'</div>';
  } else if (sectionName==='auditoria') {
    content='<h2>Auditoria</h2><div class="card table-wrap"><table><thead><tr><th scope="col">Data</th><th scope="col">Opera��o</th><th scope="col">Registro</th></tr></thead><tbody>'+
    list(data.audit.map(row=>'<tr><td>'+date(row.created_at)+'</td><td>'+h(({ saved:'Cadastro atualizado',issued:'Voucher emitido',used:'Voucher utilizado',role:'Permiss�o alterada' })[row.action]??stages[row.action]??row.action)+'</td><td>'+h(({ categories:'Categoria',points:'Ponto de coleta',campaigns:'Campanha',rewards:'Recompensa',partners:'Parceiro',donation:'Doa��o',redemption:'Resgate',profile:'Perfil' })[row.entity]??row.entity)+' � '+h(row.entity_id)+'</td></tr>'))+
    '</tbody></table></div>';
  } else {
    content='<h2>Usu�rios e permiss�es</h2><div class="history">'+list(data.users.map(row=>'<section class="card"><h3>'+h(row.name)+'</h3><p>'+h(row.email)+'</p>'+
      (row.id===user.id?'<p>'+h(roles[row.role])+'</p>':form('/admin/permissao',csrf,hidden('id',row.id)+select('Perfil','role',list(Object.entries(roles).map(([key,label])=>choice(key,label,row.role)))),'Salvar permiss�o'))+'</section>'))+'</div>';
  }
  return page('Administra��o','<div class="admin-layout">'+sidebar+'<div class="admin-content">'+content+'</div></div>');
}
function adminDonation(row,catalog,csrf) {
  const route='/admin/doacao';
  const id=hidden('id',row.id);
  return '<article class="card"><div class="record"><div><h3>'+link(row.protocol,'/doacoes/'+row.id)+'</h3><p>'+h(row.donor||'Conta desvinculada')+
    ' � '+h(labelFor(catalog.points,row.point))+' � '+number(row.quantity)+' pe�a(s) � '+h(row.condition)+'</p></div>'+status(row.status)+'</div>'+
    (row.status==='pending'?form(route,csrf,id+hidden('target','received'),'Registrar recebimento'):'')+
    (row.status==='received'?form(route,csrf,id+hidden('target','reviewing'),'Iniciar an�lise',{style:'secondary'}):'')+
    (['received','reviewing'].includes(row.status)?'<details><summary>Aprovar ou corrigir itens</summary>'+
      form(route,csrf,id+hidden('target','approved')+'<div class="grid three">'+donationFields(catalog,row)+'</div>','Aprovar e creditar pontos')+'</details>'+
      '<details><summary>Recusar doa��o</summary>'+form(route,csrf,id+hidden('target','rejected')+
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

