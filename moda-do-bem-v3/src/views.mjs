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
  const { user,csrf,path,message,error,origin,achievements,v4,portals=[],logistics,commerce } = context;
  const priv = !['/','/sobre','/novidades','/pontos-de-coleta','/pontuacao','/campanhas','/ajuda','/privacidade','/termos'].includes(path);
  const nav = (label,href) => '<a href="'+href+'"'+(path===href?' aria-current="page"':'')+'>'+label+'</a>';
  const absolute=origin ? h(origin+path) : '';
  const homePage=path==='/';
  const menu=homePage ? nav('Como funciona','#como-funciona')+nav('Destinos','#destinos')+nav('Recompensas','#recompensas')+nav('Pontos de coleta','#coleta') : nav('Como funciona','/#como-funciona')+nav('Pontos de coleta','/pontos-de-coleta')+nav('Pontuação','/pontuacao')+nav('Recompensas','/recompensas')+nav('Campanhas','/campanhas');
  const operations=v4&&(portals.some(row=>['inspector','school_manager'].includes(row.role)))?nav('Fiscal','/fiscal'):'';
  const opsAdmin=v4&&admin(user?.role)?nav('Operação','/admin/operacao'):'';
  const logisticsNav=logistics&&(admin(user?.role)||portals.some(row=>['logistics','inspector'].includes(row.role)))?nav('Logística','/logistica'):'';
  const partnerNav=commerce&&(admin(user?.role)||portals.some(row=>['merchant','store_staff','finance'].includes(row.role)))?nav('Parceiros','/partners'):'';
  const privLinks=operations+opsAdmin+logisticsNav+partnerNav+(staff(user?.role)?nav('Administração','/admin'):'');
  const accountHome=nav('Minha conta','/conta');
  const logout=user?form('/sair',csrf,'','Sair'):'';
  const account=user?privLinks+accountHome+logout:nav('Entrar','/entrar')+btn('Criar conta','/cadastro','secondary');
  const desktopAccount=user?accountHome+(privLinks?'<details class="workspace-menu"><summary>Áreas</summary><nav aria-label="Áreas da conta">'+privLinks+'</nav></details>':'')+logout:account;
  const workspace=user&&['/conta','/doar','/perfil','/recompensas','/notificacoes','/conquistas','/beneficios','/carteira'].includes(path);
  if(workspace) {
    const links=[['Visão geral','/conta'],['Nova doação','/doar'],['Minhas doações','/conta#minhas-doacoes'],
      ['Extrato de pontos','/conta#extrato'],['Recompensas','/recompensas'],['Carteira','/carteira'],...(commerce?[['Seja parceiro','/partners']]:[]),...(achievements?[['Conquistas','/conquistas']]:[]),['Notificações','/notificacoes'],['Meu perfil','/perfil']];
    const items=links.map(([label,url])=>nav(label,url)).join('');
    body='<div class="container workspace"><aside><nav class="account-nav" aria-label="Área do doador">'+items+'</nav>'+
      '<details class="account-mobile"><summary>Área do doador</summary><nav aria-label="Área do doador">'+items+'</nav></details>'+
      '</aside><div class="workspace-content">'+body+'</div></div>';
  }
  return '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">'+
    '<title>'+h(title)+' | Moda do Bem</title><meta name="description" content="'+siteDescription+'">'+
    (priv?'<meta name="robots" content="noindex,nofollow">':'<meta property="og:title" content="'+h(title)+' | Moda do Bem"><meta property="og:description" content="'+siteDescription+'">'+
    (absolute?'<link rel="canonical" href="'+absolute+'"><meta property="og:image" content="'+h(origin)+'/static/roupas.jpg">':''))+
    '<link rel="icon" href="/static/logo-moda-do-bem.svg"><link rel="stylesheet" href="/static/site.css"><script src="/static/site.js" defer></script>'+(v4?'<link rel="stylesheet" href="/static/v4.css"><script src="/static/v4.js" defer></script>':'')+(v4&&['/fiscal','/partners/validar'].includes(path)?'<script src="/static/qr-decoder.js" defer></script>':'')+'<link rel="stylesheet" href="/static/design.css">'+
    (homePage?'<link rel="stylesheet" href="/static/community.css">':'')+'</head><body'+(homePage?' class="community"':'')+'><a class="skip" href="#conteudo">Ir para o conteúdo</a><header class="site-header"><div class="container header">'+(homePage?brand.replace('</a>','<b>ModaDoBem</b></a>'):brand)+
    '<nav class="desktop-nav" aria-label="Navegação principal">'+menu+'</nav><div class="header-actions">'+desktopAccount+(homePage?btn('Quero doar','/doar'):'')+'</div>'+
    '<details class="mobile-nav"><summary><span aria-hidden="true">☰</span> Menu</summary><nav aria-label="Menu principal mobile">'+menu+account+(homePage?btn('Quero doar','/doar'):'')+'</nav></details>'+
    '</div></header>'+
    '<main id="conteudo" tabindex="-1">'+(message?'<div class="container"><p class="notice'+(error?' error':'')+'" role="'+(error?'alert':'status')+'">'+h(message)+'</p></div>':'')+
    body+'</main>'+(homePage?communityFooter(brand,nav):'<footer><div class="container footer">'+brand+'<div><strong>Moda do Bem</strong><p>Doação de roupas em Barueri, SP</p></div>'+
    '<nav aria-label="Informações e redes">'+nav('Sobre nós','/sobre')+nav('Ajuda','/ajuda')+nav('Novidades','/novidades')+nav('Privacidade','/privacidade')+nav('Termos','/termos')+
    '<a href="https://www.instagram.com/mb.modadobem/">Instagram</a></nav></div></footer>')+'</body></html>';
}
function communityFooter(mark, nav) {
  return `<footer class="community-end"><div class="container"><div>${mark}<strong>ModaDoBem</strong><p>Doação de roupas em Barueri, SP.</p></div>
    <nav aria-label="Explore"><h2>Explore</h2>${nav('Doar roupas','/doar')}${nav('Pontuação','/pontuacao')}${nav('Recompensas','/recompensas')}${nav('Campanhas','/campanhas')}</nav>
    <nav aria-label="Institucional"><h2>ModaDoBem</h2>${nav('Sobre nós','/sobre')}${nav('Novidades','/novidades')}${nav('Ajuda','/ajuda')}${nav('Instagram','https://www.instagram.com/mb.modadobem/')}</nav>
    <nav aria-label="Informações legais"><h2>Informações</h2>${nav('Privacidade','/privacidade')}${nav('Termos de uso','/termos')}${nav('Pontos de coleta','/pontos-de-coleta')}</nav></div></footer>`;
}

export function home(catalog) {
  const points=catalog.points.filter(row=>row.active);
  const campaigns=catalog.campaigns.filter(row=>row.starts_at<=today() && row.ends_at>=today()).slice(0,3);
  const instructions=[
    ['Separe e escolha o destino','Separe por tipo e quantidade. Cadastre cada grupo para doação social ou reciclagem.'],
    ['Entregue no ponto de coleta','Escolha um ponto ativo e apresente o QR Code ou protocolo na entrega.'],
    ['Receba pontos e troque por recompensas','Após a conferência das peças, acompanhe os pontos na sua conta e escolha um benefício.']
  ];
  const photo=(name,alt)=>`<img loading="lazy" src="/static/community-${name}.jpg" alt="${alt}">`;
  const destinations=[
    ['social','Doação social','Roupas limpas e prontas para vestir podem atender outra pessoa da comunidade.','Uma mãe e uma criança com roupas dobradas'],
    ['recycle','Reciclagem','Peças desgastadas podem ganhar outro uso. Confira os materiais aceitos no ponto de coleta.','Separação de jeans para reciclagem']
  ];
  const rewards=catalog.rewards.filter(row=>row.active).slice(0,2);
  return `<div class="community-home">
    <section class="handoff"><div class="handoff-image"><img src="/static/community-hero.jpg" alt="Duas mulheres compartilham uma pilha de roupas em um ponto de coleta" fetchpriority="high" width="1080" height="720"></div>
    <div class="container"><div class="handoff-copy"><p class="locality">Barueri, SP</p><h1>O cuidado passa<br>de mão em mão<span>.</span></h1><p>Doe roupas para quem precisa ou encaminhe peças para reciclagem. Cada entrega aproxima pessoas e dá um novo destino ao que você já vestiu.</p><div class="actions">${btn('Quero doar →','/doar')}${link('Como funciona ↓','#como-funciona')}</div></div></div></section>
    <div class="container community-body">
    <section id="como-funciona" class="journey"><div><h2>Como funciona</h2><p>Do seu armário ao ponto de coleta, você acompanha cada etapa.</p></div><ol>${instructions.map(([title,desc],i)=>`<li><span aria-hidden="true">0${i+1}</span><div><h3>${title}</h3><p>${desc}</p></div></li>`).join('')}</ol></section>
    <section id="destinos"><h2>Escolha o destino das suas roupas</h2><div class="destination-pair">${destinations.map(([key,title,desc,alt])=>`<a class="destination-story" href="/doar">${photo(key,alt)}<div><h3>${title}</h3><p>${desc}</p><strong>Doar roupas →</strong></div></a>`).join('')}</div>
    <details class="community-detail"><summary>Quais tipos de roupa posso doar?</summary><div class="category-links">${catalog.categories.map(row=>link(row.label,'/doar')).join('')}</div></details></section>
    <section class="reward-strip" id="recompensas"><div><h2>Pontos e recompensas</h2><p>Transforme os pontos das peças aprovadas em benefícios. O voucher fica na sua carteira para usar no parceiro.</p><div class="actions">${btn('Explorar recompensas','/recompensas','light')}${link('Consultar pontuação','/pontuacao')}</div></div>
    <div class="ticket"><small>ModaDoBem</small><strong>Voucher</strong><span>${rewards.length?h(rewards[0].name)+' · '+number(rewards[0].cost)+' pontos':'Recompensas dos parceiros'}</span></div></section>
    <section class="community-impact"><div><h2>Impacto social e ambiental</h2><p>A doação prolonga a vida das roupas e ajuda outras pessoas a se vestir. A reciclagem dá destino aos tecidos que perderam as condições de uso.</p><dl><div><dt>Peças aprovadas</dt><dd>${number(catalog.impact.pieces)}</dd></div><div><dt>Doações aprovadas</dt><dd>${number(catalog.impact.donations)}</dd></div></dl></div>${photo('impact','Voluntária em um espaço de triagem de roupas')}</section>
    <section id="coleta" class="collection-story">${photo('collection','Ilustração de um coletor azul de roupas')}<div><h2>Parceiros e pontos de coleta</h2><p>Encontre onde entregar suas peças e consulte o endereço antes de sair.</p>${points.length?'<ul>'+points.slice(0,3).map(row=>'<li>'+h(row.name)+(row.city?' · '+h(row.city):'')+'</li>').join('')+'</ul>':'<p>Consulte o diretório para acompanhar a disponibilidade.</p>'}${btn('Ver pontos de coleta →','/pontos-de-coleta')}${catalog.partners.length?'<details class="community-detail"><summary>Organizações parceiras</summary>'+catalog.partners.map(row=>'<p><b>'+h(row.name)+'</b> '+h(row.description)+' '+(row.website?link('Visitar site',row.website):'')+'</p>').join('')+'</details>':''}</div></section>
    <section class="community-campaign"><h2>Campanhas</h2>${campaigns.length?'<div class="grid three">'+campaigns.map(campaignCard).join('')+'</div>':'<p>Consulte o calendário das próximas ações de coleta.</p>'}${link('Ver todas as campanhas →','/campanhas')}</section>
    ${section('Perguntas frequentes','<div class="faq">'+list([
      ['Quais peças posso doar?','Para doação social, separe roupas limpas em condições de uso. Para reciclagem, confira quais peças o seu ponto aceita.'],
      ['Quando os pontos entram na conta?','O crédito ocorre quando a equipe aprova a doação. Consulte o extrato na área do doador.'],
      ['Como encontro o ponto de coleta?','Na página Pontos de coleta, busque pela cidade ou pelo CEP e confira o status do local.'],
      ['Como funciona o resgate?','Ao resgatar uma recompensa disponível, você troca pontos por um voucher. Abra a carteira para consultar o código.']
    ].map(([q,a])=>'<details class="card"><summary>'+q+'</summary><p>'+a+'</p></details>'))+'</div>')}</div></div>`;
}
export function campaignCard(row) {
  const tag = row.starts_at>today()?'Em breve':row.ends_at<today()?'Encerrada':'Em andamento';
  return '<article class="card campaign"><span class="status">'+tag+'</span><h3>'+h(row.name)+'</h3><p>'+h(row.description)+'</p>'+
    '<p>'+date(row.starts_at)+' a '+date(row.ends_at)+'</p><label>Peças aprovadas <progress max="'+h(row.target)+'" value="'+h(row.pieces)+'"></progress></label>'+
    '<p>'+number(row.pieces)+' de '+number(row.target)+' peças</p>'+
    (tag==='Em andamento'?btn('Participar','/doar?campanha='+encodeURIComponent(row.id),'secondary'):'')+'</article>';
}
export function publicPage(path,catalog,query='') {
  if (path==='/ajuda') return page('Central de ajuda','<div class="help-index">'+
    btn('Pontos de coleta','/pontos-de-coleta','secondary')+btn('Pontuação','/pontuacao','secondary')+
    btn('Minhas doações','/conta#minhas-doacoes','secondary')+'</div><div class="faq">'+
    [['codigo','O código não chegou','Confira o endereço, o spam e o lixo eletrônico. Volte à tela do código e aguarde a contagem para reenviar.'],
    ['doar','Como faço uma doação?','Escolha os tipos de roupa, a destinação e um ponto ativo. Guarde o protocolo e apresente-o na entrega.'],
    ['pontos','Quando recebo pontos?','O saldo muda após a equipe aprovar a doação. Acompanhe os créditos no seu extrato.'],
    ['recompensa','Como resgato uma recompensa?','Entre na conta, confira os pontos, a validade e a disponibilidade e confirme o resgate.'],
    ['cancelar','Como cancelo uma doação?','Abra suas doações e use Cancelar enquanto a entrega ainda estiver pendente.'],
    ['dados','Como excluo minha conta?','Abra Meu perfil e siga as instruções na seção Excluir conta quando disponível.']].map(([id,title,copy])=>
      '<details class="card" id="'+id+'"'+(id==='codigo'?' open':'')+'><summary>'+title+'</summary><p>'+copy+'</p></details>').join('')+'</div>',
    'Encontre orientações para usar sua conta e acompanhar suas doações.');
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
    '<h2>Resgates</h2><p>As recompensas dependem do estoque e da autorização do parceiro emissor. O voucher é emitido no resgate e fica disponível na carteira.</p></article>');
}
export function stat(label,value) {
  return '<div class="metric"><span>'+h(label)+'</span><strong>'+number(value)+'</strong></div>';
}
export function chart(rows,label) {
  const max=Math.max(1,...rows.map(row=>row.pieces));
  return rows.length?'<div class="chart" aria-label="'+h(label)+'">'+list(rows.map(row=>'<div class="chart-row" tabindex="0" aria-label="'+h(row.month)+': '+number(row.pieces)+' peças aprovadas"><span>'+h(row.month)+'</span><meter aria-label="Peças aprovadas em '+h(row.month)+'" min="0" max="'+max+'" value="'+h(row.pieces)+'"></meter><strong>'+number(row.pieces)+'</strong></div>'))+'</div>':'<p>O gráfico aparece após a primeira doação aprovada.</p>';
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
  if (!places.length) return page('Cadastrar uma doação',empty('Nenhum ponto ativo','A equipe ainda não confirmou um local para novas entregas.',btn('Consultar pontos de coleta','/pontos-de-coleta','secondary')));
  const cats=catalog.categories.filter(row=>row.active);
  const rates=h(JSON.stringify(Object.fromEntries(cats.map(row=>[row.id,row.rates]))));
  const fields='<div class="category-picker" role="group" aria-label="Categoria">'+list(cats.map(row=>
    '<label class="category-option"><input type="radio" name="category" value="'+h(row.id)+'" required'+(values.category===row.id?' checked':'')+'>'+
    (row.image?'<span class="category-image"><img src="/static/'+h(row.image)+'" alt="" width="40" height="40"></span>':'')+'<span>'+h(row.label)+'</span></label>'))+'</div>';
  const condition=select('Estado das peças','condition',list(conditions.map(key=>choice(key,key,values.condition||'Bom'))));
  const quantity='<div class="quantity-control"><button type="button" aria-label="Diminuir quantidade" data-quantity="-1" hidden>−</button>'+
    field('Quantidade','quantity','number',values.quantity??1,'min="1" max="30" step="1" required')+
    '<button type="button" aria-label="Aumentar quantidade" data-quantity="1" hidden>+</button></div>';
  const point=select('Ponto de coleta','point',choice('','Selecione o local',values.point??'')+
    list(places.map(row=>choice(row.id,row.name+' · '+row.city,values.point))),'required');
  const upload=field('Foto opcional das peças','photo','file','','accept="image/png,image/jpeg" aria-describedby="file-help"')+
    '<small id="file-help">JPEG ou PNG de até 1 MB. Em navegadores compatíveis, imagens maiores são compactadas antes do envio.</small>'+
    '<div class="photo-preview" data-photo-preview hidden><img alt="Prévia da foto escolhida"><button type="button" class="text-button" data-remove-photo>Remover foto</button></div>';
  const options=select('Campanha opcional','campaign',choice('','Sem campanha',values.campaign??'')+list(campaigns.map(row=>choice(row.id,row.name,values.campaign))));
  const steps=['Categoria','Estado e quantidade','Entrega','Revisão'];
  return page('Cadastrar uma doação','<ol class="stepper" data-stepper hidden>'+steps.map(label=>'<li>'+label+'</li>').join('')+'</ol>'+
    '<div class="card wizard-card">'+form('/doar',csrf,hidden('id',id)+
    '<fieldset data-step><legend>Selecione a categoria</legend>'+fields+'</fieldset>'+
    '<fieldset data-step><legend>Informe o estado e a quantidade</legend>'+condition+quantity+
    '<output data-estimate aria-live="polite">Selecione as peças para estimar os pontos.</output></fieldset>'+
    '<fieldset data-step><legend>Organize a entrega</legend>'+point+options+upload+'</fieldset>'+
    '<fieldset data-step><legend>Revise antes de enviar</legend><p>Confira a categoria, a quantidade e o ponto de coleta.</p><div data-review></div></fieldset>'+
    '<div class="actions" data-wizard-actions hidden><button type="button" class="button secondary" data-back>Voltar</button><button type="button" class="button" data-next>Continuar</button></div>',
    'Registrar doação',{upload:true,attrs:'data-wizard data-rates="'+rates+'" data-auth-form'})+'</div>',
    'O protocolo será gerado após o registro.');
}
export function welcome(user,csrf,done=false) {
  return page('Boas-vindas, '+user.name,'<section class="card"><h2>Comece por aqui</h2><ul class="welcome-list">'+
    '<li>'+link('Consulte a tabela de pontos','/pontuacao')+'</li><li>'+link('Encontre um ponto de coleta','/pontos-de-coleta')+'</li>'+
    '<li>'+link('Faça sua primeira doação','/doar')+'</li></ul>'+
    (done?btn('Ir para minha conta','/conta'):form('/boas-vindas',csrf,'','Ir para minha conta'))+'</section>',
    'Veja os primeiros passos para doar e acompanhar suas entregas.',true);
}
export function donationDetail(row,catalog,csrf,user) {
  return page('Acompanhar doação','<div class="grid two"><section class="card"><h2>Comprovante de registro</h2><p class="protocol">'+h(row.protocol)+'</p>'+
    '<button type="button" class="button secondary" data-copy="'+h(row.protocol)+'" hidden>Copiar protocolo</button><span aria-live="polite" data-copy-status></span>'+
    '<p>'+h(labelFor(catalog.categories,row.category))+' · '+number(row.quantity)+' peça(s)'+(row.condition?h(' · '+row.condition):'')+'</p>'+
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
    '<div class="metrics account-metrics">'+'<article class="metric primary-metric"><span>Saldo em pontos</span><strong>'+number(o.balance)+'</strong></article>'+stat('Doações registradas',o.total)+stat('Peças doadas',o.pieces)+stat('Pendentes',o.pending)+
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
    list(data.ledger.map(row=>'<tr><td>'+date(row.created_at)+'</td><td>'+h({ donation:'Aprovação de doação',redemption:'Resgate',migration:'Saldo migrado',voucher_refund:'Devolução de voucher' }[row.source])+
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
export function rewardsPage(catalog,csrf,balance,requestId,filter,market='') {
  const offerings=catalog.rewards.map(row=>{
    const expired=Boolean(row.expires_at && row.expires_at<today());
    const enabled=row.active && row.stock>0 && !expired && catalog.partners.some(p=>p.id===row.partner_id);
    return {...row,enabled,expired};
  });
  const rows=offerings.filter(row=>filter==='disponiveis'?row.enabled:filter==='saldo'?row.enabled&&balance>=row.cost:true);
  const tabs='<nav class="filters" aria-label="Filtrar recompensas">'+link('Todas','/recompensas')+
    link('Disponíveis','/recompensas?filtro=disponiveis')+link('Com meu saldo','/recompensas?filtro=saldo')+'</nav>';
  return page('Recompensas',market+(market?'<h2>Recompensas do programa</h2>':'')+tabs+(rows.length?'<div class="grid two">'+list(rows.map(row=>{
    const content=row.enabled&&balance>=row.cost?'<details><summary>Solicitar resgate</summary>'+form('/recompensas',csrf,
      hidden('reward',row.id)+hidden('request',requestId())+'<p>Confirme o débito de '+number(row.cost)+' pontos.</p>','Confirmar resgate',{style:'light'})+'</details>':
      '<p><span class="status">'+(row.expired?'Oferta encerrada':row.enabled?'Faltam '+number(row.cost-balance)+' pontos':'Indisponível no momento')+'</span></p>';
    const meter=row.enabled&&row.cost>0?'<label>Progresso para resgate <progress max="'+h(row.cost)+'" value="'+h(Math.min(balance,row.cost))+'"></progress></label>':'';
    return '<article class="card reward"><h2>'+h(row.name)+'</h2><p>'+number(row.cost)+' pontos</p><p>'+h(row.description)+'</p>'+
      (row.expires_at?'<p>Disponível até '+date(row.expires_at)+'</p>':'')+meter+content+'</article>';
  }))+'</div>':empty('Nenhuma recompensa neste filtro','Consulte todas as recompensas para ver as opções.'))+
    '<p>Veja protocolos e vouchers emitidos em '+link('Meus resgates','/conta#resgates')+'.</p>','Saldo disponível de '+number(balance)+' pontos.');
}
export function achievementPage(rows) {
  const hasDonation=rows.some(row=>row.id==='first'&&row.unlockedAt);
  return page('Conquistas',(hasDonation?btn('Certificado de participação','/conquistas/certificado','secondary'):'')+
    '<div class="grid three spaced">'+list(rows.map(badge=>'<article class="card achievement"><p><span class="status '+(badge.unlockedAt?'approved':'')+'">'+
      (badge.unlockedAt?'Desbloqueada em '+date(badge.unlockedAt):'Em andamento')+'</span></p><h2>'+h(badge.title)+'</h2><p>'+h(badge.hint)+'</p>'+
      '<label>Progresso <progress max="'+badge.target+'" value="'+badge.progress+'"></progress></label><p>'+badge.progress+' de '+badge.target+'</p></article>'))+'</div>');
}
export function certificate(user,approvedAt) {
  return page('Certificado de participação','<section class="card certificate"><img src="/static/logo-moda-do-bem.svg" width="118" height="70" alt="Moda do Bem">'+
    '<h2>'+h(user.name)+'</h2><p>Participou da iniciativa Moda do Bem e teve a primeira doação aprovada em '+date(approvedAt)+'.</p>'+
    '<button type="button" class="button secondary" data-print>Imprimir certificado</button></section>');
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
export function notificationsPage(rows,csrf,filter) {
  const filtered=rows.filter(row=>filter==='nao-lidas'?!row.read_at:filter==='lidas'?Boolean(row.read_at):true);
  const tabs='<nav class="filters" aria-label="Filtrar notificações">'+link('Todas','/notificacoes')+
    link('Não lidas','/notificacoes?filtro=nao-lidas')+link('Lidas','/notificacoes?filtro=lidas')+'</nav>';
  return page('Notificações',tabs+(rows.some(row=>!row.read_at)?form('/notificacoes',csrf,'','Marcar todas como lidas',{style:'secondary'}):'')+
    '<div class="history spaced">'+(filtered.length?list(filtered.map(row=>'<article class="card record"><div><h3>'+link(row.title,row.link)+'</h3><p>'+h(row.body)+'</p><p>'+date(row.created_at)+'</p></div>'+
      (row.read_at?'<span class="status">Lida</span>':form('/notificacoes',csrf,hidden('id',row.id),'Marcar como lida',{style:'secondary'}))+'</article>')):empty('Nenhuma notificação','Atualizações sobre suas doações e recompensas aparecem aqui.'))+'</div>');
}
export function adminPage(user,data,csrf,filters,sectionName) {
  const tabs=[['Visão geral','/admin'],['Doações','/admin?secao=doacoes'],...(admin(user.role)?Object.entries(documents).map(([key,d])=>[d.title,'/admin?secao='+key]):[]),
    ...(admin(user.role)?[['Vouchers','/admin?secao=vouchers'],['Auditoria','/admin?secao=auditoria']]:[]),
    ...(user.role==='superadmin'?[['Usuários','/admin?secao=usuarios']]:[])];
  const items=list(tabs.map(([label,href])=>link(label,href)));
  const sidebar='<aside><nav class="admin-nav" aria-label="Módulos administrativos">'+items+'</nav><details class="account-mobile"><summary>Módulos administrativos</summary><nav aria-label="Módulos administrativos">'+items+'</nav></details></aside>';
  const o=data.overview;
  let content='';
  if (sectionName==='visao') {
    content='<div class="metrics account-metrics">'+stat('Usuários',o.users)+stat('Doações',o.total)+stat('Peças aprovadas',o.pieces)+stat('Pendentes',o.pending)+
      stat('Aprovadas',o.approved)+stat('Recusadas',o.rejected)+stat('Pontos creditados',o.credits)+stat('Pontos resgatados',o.spent)+stat('Vouchers emitidos',o.issued)+'</div>'+
      '<section class="card spaced"><h2>Entregas aprovadas por mês</h2>'+chart(o.months,'Entregas aprovadas por mês')+'</section>'+btn('Gerenciar doações','/admin?secao=doacoes');
  } else if (sectionName==='doacoes') {
    content=
      section('Doações','<div class="actions">'+link('Exportar página em CSV','/admin/relatorio?'+new URLSearchParams({ protocol:filters.protocol,status:filters.status,pagina:filters.page }))+'</div>'+
      '<form method="get" action="/admin" class="search">'+hidden('secao','doacoes')+field('Protocolo','protocol','search',filters.protocol,'maxlength="25"')+statusFilter(filters.status)+submit('Buscar e filtrar')+'</form>'+
      '<div class="history">'+(data.donations.length?list(data.donations.map(row=>adminDonation(row,data.catalog??filters.catalog,csrf))):empty('Nenhuma doação','Ajuste os filtros ou aguarde novos registros.'))+'</div>'+
      pagination('/admin',filters.page,{ secao:'doacoes',status:filters.status,protocol:filters.protocol },data.donations.length===25));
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
