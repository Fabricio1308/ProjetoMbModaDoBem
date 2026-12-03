import * as v from '../views.mjs';
import { destinations } from './donation-rules.mjs';

const status={requested:'Solicitada',reviewing:'Em análise',scheduled:'Agendada',collecting:'Em retirada',collected:'Retirada concluída',
  cancelled:'Cancelada',weighed:'Pesado',transit:'Em transporte',delivered:'Entregue'};
const neighbors={requested:['reviewing','cancelled'],reviewing:['scheduled','cancelled'],scheduled:['collecting','cancelled'],collecting:['collected']};
const pick=(options,value='')=>Object.entries(options).map(([key,label])=>v.choice(key,label,value)).join('');
const linkOptions=(arr,value='',describe=row=>row.name)=>arr.map(row=>v.choice(row.id,describe(row),value)).join('');
const numeric=(label,name,value,min=0,max=1_000_000)=>v.field(label,name,'number',value,'required min="'+min+'" max="'+max+'" step="1"');
const card=(title,body)=>'<section class="card"><h2>'+v.h(title)+'</h2>'+body+'</section>';
const form=(csrf,kind,body,submit,id='')=>v.form('/logistica',csrf,v.hidden('kind',kind)+v.hidden('id',id)+body,submit);
const kg=g=>new Intl.NumberFormat('pt-BR',{maximumFractionDigits:3}).format(g/1000)+' kg';
function collectorForm(item,data,csrf) {
  return form(csrf,'collector',v.field('Nome','name','text',item?.name??'','required maxlength="100"')+
    v.select('Ponto','point',linkOptions(data.points,item?.point),'required')+
    v.select('Modalidade','modality',pick(destinations,item?.destination))+
    numeric('Capacidade nominal','capacity',item?.capacity??'',1)+v.select('Unidade','unit',pick({l:'Litros',kg:'Quilogramas',m3:'Metros cúbicos'},item?.unit))+
    numeric('Alerta a partir de (%)','threshold',item?.threshold??80,1,100)+
    v.select('Estado','state',pick({active:'Em operação',maintenance:'Em manutenção',inactive:'Inativo'},item?.status))+
    v.textarea('Observação de manutenção','note','','maxlength="300"'),'Salvar coletor',item?.id);
}
function destinationForm(item,csrf) {
  return form(csrf,'destination',v.field('Nome','name','text',item?.name??'')+
    v.select('Tipo','type',pick({ong:'ONG',charity:'Instituição beneficente',association:'Associação',cooperative:'Cooperativa',recycler:'Recicladora',other:'Outro destino autorizado'},item?.kind))+
    v.field('Região','region','text',item?.region??'','maxlength="100"')+v.field('Endereço','address','text',item?.address??'','maxlength="200"')+
    v.field('Contato autorizado','contact','text',item?.contact??'','maxlength="160"')+v.field('Documento de cadastro','document','text',item?.document??'','maxlength="100"')+
    v.textarea('Critérios de recebimento','criteria',item?.criteria??'','required maxlength="500"')+
    v.check('Recebe doações sociais','social',item?.social??true)+v.check('Recebe reciclagem','recycling',item?.recycling??false)+
    v.check('Destino aprovado','active',item?.active??false),'Salvar destino',item?.id);
}
export function logisticsPage(data,linked,user,csrf,filters) {
  const {collectors,pickups,batches,destinations:places,points,schools,history}=data;
  const canInspect=point=>data.admin||linked.some(row=>row.point===point&&row.role==='inspector');
  const filter='<form method="get" action="/logistica" class="grid two">'+v.field('Cidade ou UF','regiao','text',filters.region,'maxlength="80"')+
    v.select('Escola','escola',v.choice('','Todas')+linkOptions(schools,filters.school))+
    v.select('Modalidade','modalidade',v.choice('','Todas')+pick(destinations,filters.modality))+
    v.select('Prioridade','prioridade',v.choice('','Todas')+pick({routine:'Normal',urgent:'Urgente'},filters.priority))+v.submit('Filtrar','secondary')+'</form>';
  const summary='<div class="v4-metrics"><div><strong>'+collectors.filter(row=>row.status==='active'&&row.occupancy>=row.threshold).length+
    '</strong>Coletores em alerta</div><div><strong>'+pickups.filter(row=>!['collected','cancelled'].includes(row.status)).length+
    '</strong>Retiradas ativas</div><div><strong>'+kg(batches.filter(row=>row.status==='delivered'&&row.modality==='recycling').reduce((s,row)=>s+row.delivered_g,0))+
    '</strong>Reciclagem recebida nos lotes exibidos</div></div>';
  const collectorCards=collectors.map(item=>{
    const past=(history.find(row=>row.id===item.id)?.events??[]).map(row=>'<li>'+v.date(row.created_at)+' · '+v.h(row.kind)+
      (row.value===null?'':' · '+v.h(row.value)+'%')+(row.note?' · '+v.h(row.note):'')+'</li>').join('');
    return card(item.name,'<p>'+v.h(item.point_name)+' · '+v.h(destinations[item.destination])+' · '+v.number(item.capacity)+' '+v.h(item.unit)+'</p>'+
      '<p><strong>'+v.number(item.occupancy)+'% ocupado</strong> · Estimativa manual</p><p>'+v.number(item.inspected_pieces??0)+' peças aprovadas nesta modalidade no ponto</p>'+
      (item.status==='active'&&canInspect(item.point)?form(csrf,'occupancy',v.select('Estimativa rápida','preset',
        pick({0:'Vazio',25:'25%',50:'50%',75:'75%',90:'90%',100:'Lotado'},String(item.occupancy)),'data-occupancy')+
        numeric('Ocupação personalizada (%)','percent',item.occupancy,0,100)+v.field('Observação','note','text','','maxlength="300"'),'Atualizar ocupação',item.id)+
        '<details><summary>Solicitar retirada</summary>'+form(csrf,'pickup',v.select('Prioridade','priority',pick({routine:'Normal',urgent:'Urgente'}))+
          v.textarea('Motivo','reason','','required maxlength="300"'),'Solicitar retirada',item.id)+'</details>':'')+
      (data.admin?'<details><summary>Editar coletor</summary>'+collectorForm(item,data,csrf)+'</details>':'')+
      (past?'<details><summary>Histórico</summary><ul>'+past+'</ul></details>':''));
  }).join('');
  const pickupCards=pickups.map(row=>{
    const targets=(neighbors[row.status]??[]).filter(next=>data.admin||row.operator===user.id&&['collecting','collected'].includes(next));
    const transitions=targets.map(next=>'<details><summary>'+v.h(status[next])+'</summary>'+form(csrf,'movement',v.hidden('state',next)+
      (next==='scheduled'?v.field('Data','schedule','date')+v.field('ID do operador vinculado','operator','text')+
        v.field('Transportador','carrier','text','','maxlength="120"')+v.field('Rota','route','text','','maxlength="120"'):'')+
      (next==='collected'?numeric('Ocupação restante (%)','percent',0,0,100):'')+
      v.textarea('Observação','note','','maxlength="300"'),'Registrar atualização',row.id)+'</details>').join('');
    return card(row.collector_name,'<p>'+v.h(status[row.status])+' · '+v.h(row.city)+' · '+v.h(destinations[row.destination])+
      (row.priority==='urgent'?' · Urgente':'')+'</p><p>'+v.h(row.reason)+'</p><p><small>ID '+v.h(row.id)+'</small></p>'+
      (row.schedule?'<p>Agendada para '+v.date(row.schedule)+' · '+v.h(row.carrier??'')+' · '+v.h(row.route??'')+'</p>':'')+transitions);
  }).join('');
  const available=pickups.filter(row=>row.status==='collected'&&!row.batch&&(data.admin||row.operator===user.id));
  const batchForm=available.length&&places.some(row=>row.active===undefined||Boolean(row.active))?'<details class="card"><summary>Consolidar lote pesado</summary>'+
    '<p>IDs disponíveis para este lote. Separe por modalidade.</p><ul>'+available.map(row=>'<li>'+v.h(row.id)+' · '+v.h(row.collector_name)+'</li>').join('')+
    '</ul>'+form(csrf,'batch',v.textarea('IDs das retiradas, separados por vírgula','pickups','','required maxlength="2000"')+
      v.select('Destino','destination',linkOptions(places.filter(row=>row.active===undefined||Boolean(row.active))))+numeric('Peso bruto (g)','gross','',1,1_000_000_000)+
      numeric('Tara (g)','tare',0,0,1_000_000_000)+numeric('Peças estimadas','pieces',0)+
      v.field('Referência do comprovante','proof','text','','maxlength="300"'),'Registrar lote')+'</details>':'';
  const batchCards=batches.map(row=>card(row.recipient,'<p>'+v.h(status[row.status])+' · '+v.h(destinations[row.modality])+
    ' · Pesado '+kg(row.gross_g-row.tare_g)+'</p>'+(row.status==='delivered'?'<p>Recebido '+kg(row.delivered_g)+' e '+v.number(row.delivered_pieces)+' peças.</p>':
      form(csrf,'batch_status',v.hidden('state',row.status==='weighed'?'transit':'delivered')+
        (row.status==='transit'?numeric('Peso líquido recebido (g)','grams','',1,1_000_000_000)+numeric('Peças recebidas','pieces',0)+
          v.field('Referência de recebimento','proof','text','','required maxlength="300"'):''),
        row.status==='weighed'?'Iniciar transporte':'Confirmar entrega',row.id)))).join('');
  const admins=data.admin?'<div class="grid two">'+card('Novo coletor',points.length?collectorForm(null,data,csrf):'<p>Cadastre um ponto ativo na Administração.</p>')+
    card('Novo destino',destinationForm(null,csrf))+'</div>'+places.map(row=>'<details class="card"><summary>Editar '+v.h(row.name)+'</summary>'+destinationForm(row,csrf)+'</details>').join(''):'';
  return v.page('Moda do Bem Logística','<div class="v4-portal v4-stack">'+summary+admins+
    '<h2>Coletores</h2><div class="grid two">'+(collectorCards||'<p>Nenhum coletor cadastrado para seus pontos.</p>')+'</div>'+
    '<h2>Retiradas</h2>'+filter+'<div class="grid two">'+(pickupCards||'<p>Nenhuma retirada corresponde aos filtros.</p>')+'</div>'+
    '<h2>Lotes</h2>'+batchForm+'<div class="grid two">'+(batchCards||'<p>Nenhum lote disponível.</p>')+'</div></div>',
    'Acompanhe a ocupação estimada, as retiradas e os registros de entrega por lote.');
}
