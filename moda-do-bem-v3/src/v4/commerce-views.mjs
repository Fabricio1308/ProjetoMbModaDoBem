import * as v from '../views.mjs';
import { businessDay, cash, invoiceStatus } from './commerce-rules.mjs';
import { scanner } from './donation-views.mjs';

const state={pending:'Aguardando emissão',review:'Em análise',approved:'Aprovada',rejected:'Recusada',suspended:'Suspensa',paused:'Pausada',
  superseded:'Substituída',active:'Ativo',used:'Utilizado',expired:'Expirado',cancelled:'Cancelado'};
const card=(name,body,kind='')=>'<section class="card '+kind+'"><h2>'+v.h(name)+'</h2>'+body+'</section>';
const opt=(values)=>Object.entries(values).map(([key,label])=>v.choice(key,label)).join('');
const records=(values,selected='',label='name')=>values.map(item=>v.choice(item.id,item[label],selected)).join('');
const field=(label,name,value='',attrs='required')=>v.field(label,name,'text',value,attrs);
const integer=(label,name,value='',min=1,max=1_000_000)=>v.field(label,name,'number',value,'required min="'+min+'" max="'+max+'"');
const note=(label,name,value='',max=300)=>v.textarea(label,name,value,'required minlength="3" maxlength="'+max+'"');
const details=(label,body)=>'<details class="card"><summary>'+v.h(label)+'</summary>'+body+'</details>';
const work=(route,csrf,kind,fields,label,item='')=>v.form(route,csrf,v.hidden('kind',kind)+v.hidden('id',item)+fields,label);

export function marketplacePage(data,csrf,uid,filters) {
  const pageUrl=number=>'/recompensas?'+new URLSearchParams(Object.fromEntries(Object.entries({cidade:filters.city,categoria:filters.category,cep:filters.cep,unidade:filters.store,busca:filters.query,pagina:number}).filter(([,value])=>value)));
  const paging=(filters.page>1?v.btn('Anterior',pageUrl(filters.page-1),'secondary'):'')+(data.items.length>24?v.btn('Próxima',pageUrl(filters.page+1),'secondary'):'');
  const items=data.items.slice(0,24).map(item=>card(item.name,
    '<p class="offer-meta"><span>'+v.h(item.category)+'</span> '+v.h(item.merchant_name||item.store_name)+' · '+v.h(item.city)+'</p><p>'+v.h(item.description)+'</p>'+
    '<p><strong>'+v.number(item.cost)+' pontos</strong> · Disponível até '+v.date(item.expires_on)+'</p>'+
    details('Ver condições', '<p>'+v.h(item.terms)+'</p>')+
    (item.stock>0&&data.balance>=item.cost?v.form('/beneficios',csrf,v.hidden('version',item.id)+v.hidden('request',uid()),'Resgatar benefício'):
      '<p>'+(!item.stock?'Oferta esgotada.':'Saldo insuficiente.')+'</p>'),'offer-card')).join('');
  const search='<form action="/recompensas" method="get" class="grid two">'+field('Buscar oferta ou loja','busca',filters.query,'maxlength="100"')+field('Priorizar cidade','cidade',filters.city,'maxlength="80"')+
    field('Categoria','categoria',filters.category,'maxlength="80"')+field('CEP ou prefixo','cep',filters.cep,'inputmode="numeric" maxlength="9"')+
    v.submit('Buscar benefícios','secondary')+'</form>';
  return '<div class="v4-portal v4-stack">'+card('Encontre benefícios','<p>Saldo de '+v.number(data.balance)+' pontos.</p>'+search)+
    '<div class="actions">'+v.btn('Abrir carteira','/carteira','secondary')+v.btn('Histórico de resgates','/conta#resgates','secondary')+'</div>'+
    '<div class="grid two">'+(items||'<p>Nenhuma oferta publicada corresponde à busca.</p>')+'</div>'+paging+'</div>';
}
export function walletPage(rows,csrf) {
  const items=rows.map(row=>card(row.label,'<p class="voucher-state"><span class="status '+(row.status==='active'?'approved':row.status==='used'?'received':'cancelled')+'">'+v.h(state[row.status])+'</span> '+v.number(row.points)+' pontos</p>'+
    '<p>'+[row.location,row.city,row.address].filter(Boolean).map(v.h).join(' · ')+'</p><p>'+v.h(row.conditions)+'</p><p>'+(row.expires_on?'Validade até '+v.date(row.expires_on):'Sem data de vencimento informada')+'</p>'+
    (row.status==='active'?'<p class="protocol" data-voucher-code>'+v.h(row.code)+'</p><div class="voucher-copy"><button type="button" class="button secondary" data-copy-voucher hidden>Copiar código</button><span role="status" data-copy-result></span></div>'+
      (/^VCH-[A-F0-9]{20}$/.test(row.code)?'<img class="qr" width="176" height="176" alt="QR Code do voucher" src="/carteira/'+(row.legacy?'legado/':'')+v.h(row.id)+'/qr">':''):'')+
    (row.legacy&&row.status==='active'?'<p>Recompensa do programa. Apresente o código à equipe Moda do Bem.</p>':'')+
    (row.status==='active'&&row.refundable?v.form('/carteira/cancelar',csrf,v.hidden('id',row.id),'Cancelar voucher',{style:'secondary'}):'')+
    (row.restored?'<p>Pontos devolvidos ao extrato.</p>':'')+(row.used_at?'<p>Utilizado em '+v.date(row.used_at)+'</p>':''),'voucher-card')).join('');
  return v.page('Carteira de vouchers','<div class="actions">'+v.btn('Explorar benefícios','/recompensas','secondary')+v.btn('Resgates anteriores','/conta#resgates','secondary')+
    '</div><div class="grid two">'+(items||'<p>Seus vouchers aparecerão aqui após o resgate.</p>')+'</div>');
}
export function validationPage(csrf,outcome,code='') {
  if(!outcome)return v.page('Validar voucher',scanner('/partners/validar',csrf,'Código do voucher','[Vv][Cc][Hh]-[a-fA-F0-9]{20}'),
    'Consulte a situação e confirme somente após conceder o benefício.');
  const label=outcome.status==='active'?'Voucher válido':outcome.status==='used'?'Voucher utilizado':
    outcome.status==='expired'?'Voucher expirado':'Voucher cancelado';
  return v.page('Resultado da validação',card(label,'<p><strong>'+v.h(outcome.label)+'</strong></p><p>'+v.h(outcome.conditions)+'</p>'+
    '<p>Validade até '+v.date(outcome.expires_on)+'</p>'+(outcome.used_at?'<p>Utilizado em '+v.date(outcome.used_at)+'</p>':'')+
    (outcome.status==='active'?v.form('/partners/utilizar',csrf,v.hidden('code',code),'Confirmar utilização'):'')+
    v.btn('Consultar outro voucher','/partners/validar','secondary')),'Os dados exibidos se referem apenas ao benefício.');
}
function storeForm(csrf,shops,store) {
  return work('/partners',csrf,'store',v.select('Organização','merchant',records(shops,store?.merchant),'required')+
    field('Nome da unidade','name',store?.name)+field('Endereço','address',store?.address)+field('Cidade','city',store?.city)+
    field('UF','region',store?.region,'required maxlength="2"')+field('CEP','cep',store?.cep,'required inputmode="numeric" maxlength="9"')+
    v.check('Unidade ativa','active',store?.active??true),'Salvar unidade',store?.id);
}
function offerForm(csrf,stores,offer) {
  return work('/partners',csrf,'offer',v.select('Unidade','store',records(stores,offer?.store),'required')+
    field('Nome','name',offer?.name)+note('Descrição','description',offer?.description,500)+field('Categoria','category',offer?.category)+
    note('Condições de uso','terms',offer?.terms,700)+integer('Custo em pontos','cost',offer?.cost)+integer('Estoque desta revisão','stock',offer?.stock)+
    v.field('Início da vigência','starts','date',offer?.starts_on??businessDay())+v.field('Fim da vigência','expires','date',offer?.expires_on??'')+
    integer('Dias de validade após resgate','validity',offer?.validity_days??7,1,365)+integer('Limite por pessoa','per_user',offer?.per_user??1,1,100)+
    v.check('Devolver pontos no cancelamento ou expiração','refundable',offer?.refundable??true),'Enviar para moderação',offer?.offer_id);
}
export function partnersPage(data,csrf) {
  const own=new Set(data.shops.map(row=>row.id));
  const itsStores=data.stores.filter(row=>own.has(row.merchant));
  const approved=data.shops.filter(row=>row.status==='approved');
  const entry=details('Solicitar cadastro comercial',work('/partners',csrf,'merchant',field('Nome comercial','name')+
    field('Razão social','legal_name')+field('CNPJ','document','', 'required inputmode="numeric" maxlength="18"')+
    field('Contato autorizado','contact')+field('Cidade','city')+field('UF','region','','required maxlength="2"')+
    note('Referência do acordo comercial','terms','',500),'Enviar para análise'));
  const list=data.merchants.map(item=>card(item.name,'<p>'+v.h(state[item.status])+' · '+v.h(item.city)+'</p>'+
    (item.reason?'<p>'+v.h(item.reason)+'</p>':'')+(data.admin?'<p>'+v.h(item.legal_name)+' · '+v.h(item.document)+
      '</p><p>'+v.h(item.contact)+' · '+v.h(item.terms)+'</p>'+work('/partners',csrf,'merchant_status',
        v.select('Decisão','state',opt({approved:'Aprovar',rejected:'Recusar',suspended:'Suspender'}))+note('Justificativa','reason'),'Salvar decisão',item.id):''))).join('');
  const storeCards=itsStores.map(item=>details('Editar '+item.name,storeForm(csrf,approved,item))).join('');
  const roleForm=itsStores.length?details('Gerenciar funcionários',work('/partners',csrf,'store_member',
    v.select('Unidade','store',records(itsStores),'required')+field('ID da conta autorizada','user_id','','required maxlength="36"')+
    v.check('Vínculo ativo','active',true),'Salvar vínculo')+
    '<ul>'+data.members.filter(row=>itsStores.some(item=>item.id===row.store)).map(row=>'<li>'+v.h(row.name)+' · '+v.h(row.user_id)+' · '+(row.active?'Ativo':'Inativo')+'</li>').join('')+'</ul>'):'';
  const offers=data.offers.map(item=>{
    const moderate=data.admin&&item.status==='review'?work('/partners',csrf,'offer_status',
      v.select('Decisão','state',opt({approved:'Aprovar',rejected:'Recusar'}))+note('Justificativa','reason'),'Moderar revisão',item.id):'';
    const owned=itsStores.some(store=>store.id===item.store);
    const edit=owned?details('Propor nova revisão',offerForm(csrf,itsStores,item)):'';
    const pause=(owned||data.admin)&&item.status==='approved'?details('Pausar oferta',work('/partners',csrf,'offer_status',
      v.hidden('state','paused')+note('Justificativa','reason'),'Pausar',item.id)):'';
    return card(item.name,'<p>'+v.h(item.store_name)+' · '+v.h(state[item.status])+'</p><p>'+v.h(item.description)+'</p>'+
      '<p>'+v.number(item.cost)+' pontos · Estoque '+v.number(item.stock)+'</p><p>'+v.h(item.terms)+'</p>'+
      (item.note?'<p>'+v.h(item.note)+'</p>':'')+moderate+edit+pause);
  }).join('');
  const fees=data.fees.map(fee=>card('Condição comercial · '+cash(fee.cents),'<p>'+v.h(fee.terms)+'</p><p>A partir de '+v.date(fee.start_on)+
    (fee.end_on?' até '+v.date(fee.end_on):'')+'</p>'+(fee.accepted?'<p>Condição aceita.</p>':work('/partners',csrf,'fee_accept',
      v.hidden('merchant',fee.merchant),'Aceitar condição',fee.id)))).join('');
  return v.page('Moda do Bem Partners','<div class="v4-stack v4-portal"><div class="actions">'+
    (data.units.length?v.btn('Validar voucher','/partners/validar'):'')+(data.shops.length||data.finance?v.btn('Financeiro','/financeiro','secondary'):'')+
    '</div>'+entry+(list?'<div class="grid two">'+list+'</div>':'')+
    (approved.length?details('Cadastrar unidade',storeForm(csrf,approved)):'' )+storeCards+roleForm+
    (itsStores.some(row=>row.active)?details('Cadastrar nova oferta',offerForm(csrf,itsStores.filter(row=>row.active))):'')+
    '<h2>Ofertas e revisões</h2><div class="grid two">'+(offers||'<p>Nenhuma oferta registrada.</p>')+'</div>'+
    (fees?'<h2>Condições comerciais</h2><div class="grid two">'+fees+'</div>':'')+'</div>',
    'Acompanhe suas unidades, a moderação de ofertas e as utilizações de vouchers.');
}
export function financePage(data,csrf) {
  const {charges,invoices,payments,merchants,privileged,fees,superadmin}=data;
  const amount=(label)=>field(label,'amount','','required inputmode="decimal" pattern="[0-9]+([,.][0-9]{1,2})?"');
  const gross=charges.filter(row=>row.kind==='usage'&&!row.demonstration).reduce((sum,row)=>sum+row.cents,0);
  const credit=charges.filter(row=>row.kind==='credit').reduce((sum,row)=>sum-row.cents,0);
  const net=invoices.reduce((sum,row)=>sum+row.net_cents-row.paid_cents,0);
  const paid=invoices.reduce((sum,row)=>sum+row.paid_cents,0);
  const summary='<div class="v4-metrics"><div><strong>'+cash(gross)+'</strong>Taxas dos lançamentos exibidos</div><div><strong>'+cash(net)+
    '</strong>A receber nas cobranças exibidas</div><div><strong>'+cash(paid)+'</strong>Recebido nas cobranças exibidas</div></div><p>Estornos nos lançamentos exibidos '+cash(credit)+'.</p>';
  const setup=privileged?details('Nova condição comercial',work('/financeiro',csrf,'fee',
    v.select('Escopo','scope',opt({platform:'Padrão da plataforma',merchant:'Organização',store:'Unidade',offer:'Oferta'}))+
    field('ID do escopo','target','','maxlength="80"')+amount('Taxa por voucher utilizado (R$)')+
    v.field('Início','starts','date',businessDay())+v.field('Fim opcional','expires','date','','')+
    note('Condições do acordo aprovado','terms','',700),'Salvar condição'))+
    (merchants.length?details('Fechamento mensal',work('/financeiro',csrf,'close',v.select('Organização','merchant',records(merchants),'required')+
      v.field('Competência','month','month')+v.field('Vencimento','due','date',businessDay()),'Gerar demonstrativo')):'')+
    fees.map(row=>details('Taxa '+cash(row.cents)+' · '+row.scope,'<p>'+v.h(row.id)+' · '+v.h(row.terms)+'</p>'+
      (row.active?work('/financeiro',csrf,'deactivate_fee','','Encerrar a regra vigente',row.id):'<p>Regra encerrada.</p>'))).join(''):'';
  const roles=superadmin?details('Vínculo financeiro',work('/financeiro',csrf,'finance_member',field('ID da conta','user_id','','required maxlength="36"')+
    v.check('Vínculo ativo','active',true),'Salvar vínculo')):'';
  const billing=invoices.map(row=>{
    const related=payments.filter(p=>p.invoice===row.id);
    const refs=related.map(p=>'<li>'+v.date(p.received_on)+' · '+cash(p.cents)+' · '+v.h(p.reference)+'</li>').join('');
    return card(row.organization+' · '+row.month,'<p>'+v.h(invoiceStatus(row))+' · Vence em '+v.date(row.due_on)+'</p><p>Total '+
      cash(row.net_cents)+' · Recebido '+cash(row.paid_cents)+'</p>'+
      (refs?'<ul>'+refs+'</ul>':'')+(privileged&&row.paid_cents<row.net_cents?details('Conciliar Pix recebido',work('/financeiro',csrf,'payment',
        amount('Valor recebido (R$)')+field('Referência de conciliação','reference')+v.field('Recebido em','received','date',businessDay()),
        'Registrar pagamento',row.id)):''));
  }).join('');
  const demoTotal=charges.filter(row=>row.demonstration).reduce((sum,row)=>sum+row.cents,0);
  const chargeList=charges.map(row=>'<tr><td>'+v.date(row.business_on)+'</td><td>'+v.h(row.label??'Ajuste')+'</td><td>'+v.h(row.location??'')+
    '</td><td>'+cash(row.cents)+'</td><td>'+v.h(row.demonstration?'Demonstração · sem cobrança':row.kind==='credit'?'Estorno':row.invoice?'Faturado':'A faturar')+
    (privileged&&row.kind==='usage'?'<details><summary>Estornar</summary>'+work('/financeiro',csrf,'reverse',note('Justificativa','reason'),'Registrar estorno',row.id)+'</details>':'')+
    '</td></tr>').join('');
  return v.page('Financeiro','<div class="v4-portal v4-stack">'+summary+(demoTotal?'<p>Total demonstrativo, sem cobrança: '+cash(demoTotal)+'</p>':'')+roles+setup+'<h2>Cobranças</h2><div class="grid two">'+
    (billing||'<p>Nenhuma cobrança fechada.</p>')+'</div><h2>Lançamentos</h2>'+v.btn('Exportar CSV','/financeiro/exportar','secondary')+
    (chargeList?'<div class="v4-table" tabindex="0" role="region" aria-label="Tabela de lançamentos"><table><thead><tr><th>Data</th><th>Oferta</th><th>Unidade</th><th>Valor</th><th>Situação</th></tr></thead><tbody>'+
      chargeList+'</tbody></table></div>':'<p>Nenhum lançamento disponível.</p>')+'</div>','As taxas são geradas após a utilização. Pagamentos são conciliados após recebimento.');
}
