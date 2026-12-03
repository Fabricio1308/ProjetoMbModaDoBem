import * as v from '../views.mjs';
import { destinations, conservation, maxGroups } from './donation-rules.mjs';

const descriptions={social:'Roupas limpas e prontas para outra pessoa usar.',recycling:'Roupas desgastadas ou rasgadas, aceitas pelo ponto de coleta.'};
const symbol={social:'♡',recycling:'♻'};
const modality=(key,children='')=>'<div class="destination-card '+key+'"><span class="destination-icon" aria-hidden="true">'+symbol[key]+'</span><strong>'+v.h(destinations[key])+'</strong><span>'+descriptions[key]+'</span>'+children+'</div>';
const destinationCards=(values,name,selected)=>'<div class="destination-options" role="group" aria-label="Destinação">'+Object.keys(values).map(key=>'<label class="destination-choice"><input type="radio" name="'+name+'" value="'+key+'"'+(key===selected?' checked':'')+'>'+modality(key)+'</label>').join('')+'</div>';
const options = (values, selected='') => Object.entries(values).map(([key,label])=>v.choice(key,label,selected)).join('');
const categoryOptions = (catalog, selected='') => catalog.map(row=>v.choice(row.id,row.label,selected)).join('');
const groupFields = (catalog, index, item={}, review=false, recycling=true, legacy=false) => {
  const suffix='_'+index;
  const selected=Object.fromEntries(Object.entries(destinations).filter(([key])=>recycling||key==='social'));
  return v.select('Tipo de roupa','category'+suffix,(review?'':v.choice('','Selecione a categoria'))+categoryOptions(catalog,item.category),review?'required':'')+
    (legacy?v.select('Conservação','condition'+suffix,conservation.map(x=>v.choice(x,x,item.condition??'Bom')).join(''),'required'):'')+
    (review?v.select('Destinação','destination'+suffix,options(selected,item.destination??'social'),'required'):destinationCards(selected,'destination'+suffix,item.destination??'social'))+
    v.field(review?'Quantidade aceita':'Quantidade','quantity'+suffix,'number',item.quantity??'',
      'min="'+(review?0:1)+'" max="30" step="1" inputmode="numeric"'+(review?' required':''))+
    (review&&!legacy?v.field('Peças para a outra destinação','split'+suffix,'number',item.split_quantity??0,'min="0" max="30" step="1" inputmode="numeric"'):'')+
    (review?v.field('Justificativa da alteração','reason'+suffix,'text','','maxlength="300"'):'');
};
const button = (name, data) => '<button type="button" class="button secondary" '+data+'>'+v.h(name)+'</button>';
const pencil = point => (point.last?' · Último utilizado':'')+(point.favorite?' · Favorito':'');
const table=(items,catalog)=>{
  const legacy=items.some(item=>Boolean(item.condition));
  return '<div class="v4-table" tabindex="0" role="region" aria-label="Tabela de conferência"><table><thead><tr><th>Tipo</th>'+
    (legacy?'<th>Conservação declarada</th>':'')+'<th>Destinação</th><th>Peças</th><th>Pontos</th></tr></thead><tbody>'+items.map(item=>
    '<tr><td>'+v.h(catalog.find(c=>c.id===item.category)?.label??item.category)+(item.reason?'<small>'+v.h(item.reason)+'</small>':'')+
    '</td>'+(legacy?'<td>'+v.h(item.condition)+'</td>':'')+'<td>'+v.h(destinations[item.destination])+'</td><td>'+v.number(item.quantity)+
    '</td><td>'+v.number(item.quantity*item.unit_points)+'</td></tr>').join('')+'</tbody></table></div>';
};
export const resultLabel = key => ({approved:'Aprovada',partial:'Aprovada parcialmente',rejected:'Recusada'})[key]??key;
export function multiDonation(data,csrf,id,campaign='',submitted={}) {
  const { points,categories }=data;
  const enabled=points.some(point=>point.recycling);
  const point=points.find(row=>row.id===submitted.point)??points[0];
  if(!point)return v.page('Nova doação','<div class="card"><p>Nenhum ponto está recebendo peças neste momento.</p>'+v.btn('Acompanhar pontos','/pontos-de-coleta','secondary')+'</div>');
  const fieldsets=Array.from({length:maxGroups},(_,i)=>{
    const item={category:submitted['category_'+i],condition:submitted['condition_'+i],destination:submitted['destination_'+i],quantity:submitted['quantity_'+i]};
    return '<fieldset class="v4-group" data-item><legend>Grupo '+(i+1)+'</legend><div class="grid two">'+groupFields(categories,i,item,false,enabled)+'</div>'+
      (i?'<button class="text-button" type="button" data-remove hidden>Remover grupo '+(i+1)+'</button>':'')+'</fieldset>';
  }).join('');
  const rates=JSON.stringify(Object.fromEntries(categories.map(c=>[c.id,c.social])));
  const recycleRates=JSON.stringify(Object.fromEntries(categories.map(c=>[c.id,c.recycling])));
  const pointsInfo=points.map(row=>'<details><summary>'+v.h(row.name+pencil(row))+'</summary><p>'+v.h(
    [row.city+(row.state?' · '+row.state:''),row.hours,row.instructions,row.recycling?'Aceita reciclagem':'Aceita apenas doação social'].filter(Boolean).join(' · ')
  )+'</p></details>').join('');
  const actions=point.favorite?'Remover dos favoritos':'Favoritar ponto';
  const next=(name)=>button(name,'data-page-next hidden');
  return v.page('Nova doação','<div class="card v4-donation">'+v.form('/doar',csrf,v.hidden('id',id)+v.hidden('campaign',campaign)+
    '<section data-phases><h2>Minhas roupas</h2><p>Separe as peças por tipo e destinação.</p>'+
    fieldsets+'<p aria-live="polite" data-live-points></p>'+button('Adicionar grupo','data-add-item hidden')+next('Escolher local')+'</section>'+
    '<section data-phases><h2>Local de entrega</h2>'+v.select('Ponto de coleta','point',points.map(row=>{
      const choice=v.choice(row.id,row.name+pencil(row),point.id);
      return choice.replace('<option','<option data-limit="'+row.max_pieces+'" data-social="'+Number(row.social)+'" data-recycling="'+Number(row.recycling)+'"');
    }).join(''),'required')+'<div class="v4-point-info">'+pointsInfo+'</div>'+
    v.field('Foto opcional JPEG ou PNG','photo','file','','accept="image/jpeg,image/png"')+
    button('Voltar','data-page-back hidden')+next('Revisar doação')+'</section>'+
    '<section data-phases><h2>Confirmação</h2><output aria-live="polite" data-v4-summary>Os pontos são calculados após a conferência.</output>'+
    '<p>Após registrar, apresente o código no ponto de coleta. Roupas para reciclagem seguem os critérios do local.</p>'+
    button('Voltar','data-page-back hidden')+v.submit('Registrar doação')+'</section>',null,
    {upload:true,attrs:'data-v4-donation data-rates="'+v.h(rates)+'" data-recycling="'+v.h(recycleRates)+'"'})+
    '</div><aside class="card">'+v.form('/doar/favorito',csrf,v.hidden('point',point.id)+v.hidden('active',point.favorite?'0':'1'),actions,{style:'secondary'})+'</aside>',
    'Separe as roupas para doação social e, quando o ponto aceitar, para reciclagem.');
}
export function donationDetail(data,catalog,csrf,id,canDispute) {
  if(!data)return '';
  const result=data.inspection;
  const dispute=data.dispute;
  const info=result?'<section class="card"><h2>'+v.h(resultLabel(result.result))+'</h2><p><strong>'+
    v.number(result.awarded)+' pontos concedidos</strong></p>'+(result.reason?'<p>'+v.h(result.reason)+'</p>':'')+
    table(result.items,catalog)+'</section>':'';
  const action=result&&canDispute&&dispute?.status!=='open'?'<details class="card"><summary>Contestar fiscalização</summary>'+
    v.form('/doacoes/'+id+'/contestar',csrf,v.textarea('Motivo','reason','','required minlength="3" maxlength="300"'),'Enviar contestação')+'</details>':'';
  return '<div class="v4-detail"><section class="card"><h2>Peças declaradas</h2>'+table(data.items,catalog)+'</section>'+info+
    (dispute?'<section class="card"><h2>Contestação</h2><p>'+v.h(({open:'Em análise',upheld:'Aceita',dismissed:'Encerrada'})[dispute.status])+'</p>'+
    '<p>'+v.h(dispute.reason)+'</p>'+(dispute.resolution?'<p>'+v.h(dispute.resolution)+'</p>':'')+'</section>':'')+action+'</div>';
}
export function scanner(action,csrf,label,pattern) {
  return '<section class="card scan-panel"><h2>Ler QR Code</h2>'+v.form(action,csrf,v.field(label,'code','text','','required autocomplete="off" maxlength="24" pattern="'+pattern+'"')+
    '<div class="actions">'+button('Abrir câmera','data-camera-start hidden')+button('Fechar câmera','data-camera-stop hidden')+'</div>'+
    '<video class="v4-camera" playsinline muted hidden></video><p role="status" data-camera-status>Você também pode digitar o código.</p>',
    'Consultar',{attrs:'data-qr-form'})+'</section>';
}
export function fiscalPage(queue,csrf,linked) {
  const inspector=linked.some(row=>row.role==='inspector');
  const rows=queue.map(row=>'<tr><td>'+v.h(row.protocol)+'</td><td>'+v.h(row.point_name)+'</td><td>'+
    v.h(row.result?resultLabel(row.result):({pending:'Aguardando entrega',received:'Recebida',reviewing:'Em análise',approved:'Aprovada',rejected:'Recusada',cancelled:'Cancelada'})[row.status])+
    '</td><td>'+v.number(row.quantity)+'</td><td>'+v.date(row.created_at)+'</td></tr>').join('');
  return v.page('Moda do Bem Fiscal',(inspector?scanner('/fiscal',csrf,'Código da solicitação','[Mm][Dd][Bb]-[a-fA-F0-9]{12,20}'):'')+
    '<section class="card"><h2>Solicitações dos seus pontos</h2>'+(rows?'<div class="v4-table" tabindex="0" role="region" aria-label="Tabela de conferência"><table><thead><tr><th>Protocolo</th><th>Local</th><th>Estado</th><th>Peças</th><th>Data</th></tr></thead><tbody>'+
      rows+'</tbody></table></div>':'<p>As solicitações aparecerão aqui quando forem registradas.</p>')+'</section>','Selecione pela câmera ou pelo código informado pelo doador.');
}
export function reviewPage(data,catalog,csrf,values) {
  const {protocol,items,inspection,status,canFinalize,destinationRules}=data;
  if(destinationRules)catalog=Object.values(destinationRules);
  const locked=inspection||!canFinalize||!['pending','received','reviewing'].includes(status);
  const completed=inspection?'<h2>'+v.h(resultLabel(inspection.result))+'</h2><p>'+v.number(inspection.awarded)+' pontos concedidos.</p>'+
    table(inspection.items,catalog):'<p>Esta solicitação não está disponível para conferência.</p>';
  const fieldsets=items.map((item,index)=>{
    const record=values?.['category_'+index]?{
      category:values['category_'+index],condition:values['condition_'+index],destination:values['destination_'+index],quantity:values['quantity_'+index],split_quantity:values['split_'+index]
    }:item;
    return '<fieldset class="v4-group"><legend>Conferir grupo '+(index+1)+'</legend><p>'+v.number(item.quantity)+' peças declaradas · '+v.h(destinations[item.destination])+
      '</p><div class="grid two">'+groupFields(catalog,index,record,true,true,!destinationRules)+'</div></fieldset>';
  }).join('');
  return v.page('Conferir entrega','<section class="card"><h2>'+v.h(protocol)+'</h2>'+table(items,catalog)+'</section>'+
    '<section class="card">'+(locked?completed:v.form('/fiscal/finalizar',csrf,v.hidden('code',protocol)+
    '<p>Para dividir, informe quantas peças seguem para a outra destinação. Use zero nas duas quantidades para recusar o grupo. Justifique as alterações.</p>'+
    fieldsets+(destinationRules?'<p aria-live="polite" data-review-total data-destination-rates="'+v.h(JSON.stringify(destinationRules))+'"></p>':'')+v.textarea('Justificativa geral para aprovação parcial ou recusa','reason',values?.reason??'','maxlength="300"'),'Finalizar fiscalização'))+'</section>'+
    v.btn('Voltar à fila','/fiscal','secondary'));
}
export function opsAdmin(data,catalog,csrf) {
  const points=data.points.map(row=>v.choice(row.id,row.name)).join('');
  const schoolOptions=v.choice('','Sem escola')+data.schools.map(row=>v.choice(row.id,row.name)).join('');
  const card=(title,kind,fields)=>'<div class="card"><h2>'+v.h(title)+'</h2>'+
    v.form('/admin/operacao',csrf,v.hidden('kind',kind)+fields,'Salvar')+'</div>';
  const school=card('Escolas','school',v.select('Editar escola','id',v.choice('','Nova escola')+data.schools.map(row=>v.choice(row.id,row.name)).join(''))+
    v.field('Nome','name','text','','required maxlength="100"')+v.check('Ativa','active',true));
  const policy=card('Regras do ponto','policy',v.select('Ponto','point',points,'required')+v.select('Escola','school',schoolOptions)+
    v.field('Limite de peças','max_pieces','number',30,'required min="1" max="30"')+
    v.check('Aceita doação social','social',true)+v.check('Aceita reciclagem','recycling',false)+
    v.textarea('Critérios aceitos pela reciclagem','instructions','','maxlength="300"'));
  const member=card('Vínculos operacionais','member',v.field('ID da conta','user_id','text','','required maxlength="36"')+
    v.select('Ponto','point',points,'required')+
    v.select('Função','role',options({inspector:'Fiscalizador',school_manager:'Gestor escolar',logistics:'Operador logístico'}),'required')+
    v.check('Conceder vínculo ativo','active',true));
  const values=(row={})=>v.field('Pontos por peça para reciclagem','recycling_points','number',row.recycling,'required min="0" max="1000000"')+
    v.field('Pontos por peça para doação social','social_points','number',row.social,'required min="0" max="1000000"');
  const rate='<section class="card"><h2>Regras de pontuação</h2>'+data.rates.map(row=>'<details><summary>'+v.h(row.label)+'</summary>'+
    v.form('/admin/operacao',csrf,v.hidden('kind','destination_rate')+v.hidden('category',row.id)+values(row),'Salvar pontuação')+'</details>').join('')+
    '<details><summary>Nova categoria</summary>'+v.form('/admin/operacao',csrf,v.hidden('kind','destination_rate')+
      v.field('Nome da categoria','name','text','','required maxlength="100"')+v.field('Identificador','category','text','','required pattern="[a-z0-9][a-z0-9-]{1,59}"')+values(),'Criar categoria')+'</details></section>';
  const disputes=data.disputes.map(row=>'<div class="card"><h3>'+v.h(row.protocol)+'</h3><p>'+v.h(row.reason)+'</p>'+
    v.form('/admin/operacao/contestacao',csrf,v.hidden('id',row.id)+
      v.select('Decisão','outcome',options({upheld:'Aceitar contestação',dismissed:'Encerrar contestação'}))+
      v.textarea('Justificativa','reason','','required minlength="3" maxlength="300"'),'Registrar decisão')+'</div>').join('');
  const list=data.members.map(row=>'<li>'+v.h(row.user_id)+' · '+v.h(row.point)+' · '+v.h(row.role)+' · '+(row.active?'Ativo':'Inativo')+'</li>').join('');
  return v.page('Operação dos pontos','<div class="grid two">'+school+policy+member+rate+'</div><section class="card"><h2>Vínculos registrados</h2>'+
    (list?'<ul>'+list+'</ul>':'<p>Nenhum vínculo registrado.</p>')+'</section><section><h2>Contestações</h2>'+
    (disputes||'<p>Nenhuma contestação aberta.</p>')+'</section>');
}

export function pointsPage(rates) {
  const cards=rates.map(row=>'<article class="card points-category">'+(row.image?'<img alt="" width="68" height="68" src="/static/'+v.h(row.image)+'">':'<span class="points-category-icon" aria-hidden="true">'+(row.id==='shorts-bermudas'?'🩳':row.id==='casacos-jaquetas'?'🧥':'👕')+'</span>')+
    '<h3>'+v.h(row.label)+'</h3><p>Doação social <strong>'+v.number(row.social)+' pts</strong></p><p>Reciclagem <strong>'+v.number(row.recycling)+' pts</strong></p></article>').join('');
  const table='<div class="v4-table points-table" tabindex="0" role="region" aria-label="Pontos por tipo de roupa"><table><thead><tr><th>Tipo de roupa</th><th>Doação social</th><th>Reciclagem</th></tr></thead><tbody>'+
    rates.map(row=>'<tr><th scope="row">'+v.h(row.label)+'</th><td>'+v.number(row.social)+'</td><td>'+v.number(row.recycling)+'</td></tr>').join('')+'</tbody></table></div>';
  const simulator= '<form class="card" data-points-simulator data-rates="'+v.h(JSON.stringify(Object.fromEntries(rates.map(row=>[row.id,row]))))+'"><h2>Simule seus pontos</h2><div class="grid two">'+
    v.select('Tipo de roupa','category',categoryOptions(rates),'required')+v.select('Destinação','destination',options(destinations,'social'))+
    v.field('Quantidade','quantity','number',1,'min="1" max="30" step="1"')+'</div><output aria-live="polite">'+v.number(rates[0]?.social??0)+' pontos estimados</output></form>';
  return v.page('Transforme suas roupas em pontos','<section class="destination-options">'+modality('social')+modality('recycling')+'</section>'+
    simulator+'<section class="section"><h2>Conheça os pontos por peça</h2><div class="grid two">'+cards+'</div></section>'+
    '<section class="section"><h2>Compare as modalidades</h2>'+table+'</section><section class="card"><h2>Perguntas frequentes</h2>'+
    '<details><summary>Quando recebo os pontos?</summary><p>Depois que a fiscalização aprovar as peças entregues.</p></details>'+
    '<details><summary>Posso combinar doação e reciclagem?</summary><p>Sim. Adicione grupos com as destinações aceitas pelo ponto de coleta.</p></details>'+
    '<details><summary>Por que a pontuação final pode mudar?</summary><p>A fiscalização pode corrigir o tipo, a quantidade e a destinação das peças.</p></details></section>'+
    '<div class="actions">'+v.btn('Fazer uma doação','/doar')+v.btn('Consultar recompensas','/recompensas','secondary')+'</div>',
    'Escolha o destino adequado para suas peças. Os pontos são liberados após a fiscalização.');
}
