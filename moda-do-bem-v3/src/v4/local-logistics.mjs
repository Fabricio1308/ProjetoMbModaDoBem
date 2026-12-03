import { admin, assert, now, text, uid } from '../domain.mjs';
import { destinations, requiredText, whole } from './donation-rules.mjs';

const pickupStates={
  requested:['reviewing','cancelled'],reviewing:['scheduled','cancelled'],
  scheduled:['collecting','cancelled'],collecting:['collected'],collected:[],cancelled:[]
};
const datePattern=/^\d{4}-\d{2}-\d{2}$/;
export function localLogistics({get,all,run,transaction,log,notify}, scope) {
  const has=(user,point,role)=>scope.pointRoles(user).some(row=>row.point===point&&row.role===role);
  const allowed=(user,point)=>admin(user.role)||has(user,point,'inspector')||has(user,point,'logistics');
  const collector=id=>get('SELECT * FROM v4_collectors WHERE id=?',id);
  const pickup=id=>get('SELECT p.*,c.point,c.destination FROM v4_pickups p JOIN v4_collectors c ON c.id=p.collector WHERE p.id=?',id);
  const event=(user,id,kind,value,note)=>run('INSERT INTO v4_collector_events VALUES (?,?,?,?,?,?,?)',uid(),id,user.id,kind,value,note,now());
  const manage=(user)=>assert(admin(user.role),'Permissão administrativa necessária.',403);
  const transport=(user,row)=>admin(user.role)||row.operator===user.id&&has(user,row.point,'logistics');
  const origins=batch=>all('SELECT pickup FROM v4_batch_pickups WHERE batch=?',batch).map(row=>pickup(row.pickup));
  const notifyAdmins=(title,reason)=>{
    for(const person of all("SELECT id FROM profiles WHERE role IN ('admin','superadmin')"))notify(person.id,title,reason,'/logistica');
  };
  return {
    logistics(user,filters={}) {
      const roles=scope.pointRoles(user);
      assert(admin(user.role)||roles.some(row=>['inspector','logistics'].includes(row.role)),'Vínculo operacional necessário.',403);
      const isAdmin=admin(user.role);
      const allowedPoint=point=>allowed(user,point);
      const collectors=all(`SELECT c.*,p.name AS point_name,p.city,p.state,k.school,
        coalesce((SELECT sum(i.quantity) FROM v4_inspection_items i JOIN donations d ON d.id=i.donation_id
          WHERE d.point=c.point AND i.destination=c.destination),0) AS inspected_pieces FROM v4_collectors c JOIN collection_points p ON p.id=c.point
        LEFT JOIN v4_point_policy k ON k.point=p.id ORDER BY p.name,c.name`).filter(row=>allowedPoint(row.point));
      const rows=all(`SELECT p.*,c.point,c.destination,c.name AS collector_name,n.city,n.state,k.school, b.batch
        FROM v4_pickups p JOIN v4_collectors c ON c.id=p.collector JOIN collection_points n ON n.id=c.point
        LEFT JOIN v4_point_policy k ON k.point=c.point LEFT JOIN v4_batch_pickups b ON b.pickup=p.id
        ORDER BY p.created_at DESC LIMIT 500`).filter(row=>allowedPoint(row.point)&&
          (isAdmin||has(user,row.point,'inspector')||row.operator===user.id));
      const filter=String(filters.region??'').toLowerCase();
      const pickups=rows.filter(row=>(!filter||(row.city+' '+row.state).toLowerCase().includes(filter))&&
        (!filters.school||row.school===filters.school)&&(!filters.modality||row.destination===filters.modality)&&
        (!filters.priority||row.priority===filters.priority));
      const batches=all(`SELECT b.*,d.name AS recipient FROM v4_batches b JOIN v4_destinations d ON d.id=b.destination_id
        ORDER BY b.created_at DESC LIMIT 100`).filter(row=>isAdmin||origins(row.id).every(origin=>transport(user,origin)));
      const history=collectors.map(row=>({id:row.id,events:all(
        'SELECT kind,value,note,created_at FROM v4_collector_events WHERE collector=? ORDER BY created_at DESC LIMIT 12',row.id)}));
      return {collectors,pickups,batches,history,admin:isAdmin,
        points:isAdmin?all('SELECT id,name FROM collection_points WHERE active=1 ORDER BY name'):[],
        schools:isAdmin?all('SELECT id,name FROM v4_schools WHERE active=1 ORDER BY name'):[],
        destinations:all(isAdmin?'SELECT * FROM v4_destinations ORDER BY name':'SELECT id,name,social,recycling FROM v4_destinations WHERE active=1 ORDER BY name')};
    },
    saveLogistics(user,kind,data) {
      return transaction(()=>{
        const id=text(data.id,80)||uid();
        const input=data;
        switch(kind) {
          case 'collector': {
            manage(user);
            const existing=collector(id);
            assert(get('SELECT 1 FROM collection_points WHERE id=?',input.point),'Ponto não encontrado.',404);
            assert(Object.hasOwn(destinations,input.modality)&&['l','kg','m3'].includes(input.unit)&&['active','maintenance','inactive'].includes(input.state),'Confira unidade, modalidade e estado.');
            assert(!existing||existing.point===input.point&&existing.destination===input.modality,'O ponto e a modalidade preservam a origem do histórico.',409);
            const name=requiredText(input.name,100,'Informe o nome do coletor.');
            const capacity=whole(input.capacity,1,1_000_000,'Informe uma capacidade nominal válida.');
            const threshold=whole(input.threshold,1,100,'Informe um limite de alerta de 1 a 100%.');
            run(`INSERT INTO v4_collectors VALUES (?,?,?,?,?,?,?,0,?,?) ON CONFLICT(id) DO UPDATE SET
              name=excluded.name,capacity=excluded.capacity,unit=excluded.unit,threshold=excluded.threshold,status=excluded.status,updated_at=excluded.updated_at`,
              id,input.point,name,input.modality,capacity,input.unit,threshold,input.state,now());
            event(user,id,'configuração',null,text(input.note,300));
            break;
          }
          case 'occupancy': {
            const row=collector(id);
            assert(row&&(admin(user.role)||has(user,row.point,'inspector')),'Coletor não encontrado neste ponto.',404);
            assert(row.status==='active','Coletor indisponível.',409);
            const measured=whole(input.percent,0,100,'Informe ocupação entre 0 e 100%.');
            run('UPDATE v4_collectors SET occupancy=?,updated_at=? WHERE id=?',measured,now(),id);
            event(user,id,'ocupação estimada',measured,text(input.note,300));
            if(row.occupancy<row.threshold&&measured>=row.threshold)notifyAdmins('Coletor perto da capacidade','O coletor '+row.name+' está com ocupação estimada de '+measured+'%.');
            break;
          }
          case 'pickup': {
            const row=collector(id);
            assert(row&&(admin(user.role)||has(user,row.point,'inspector')),'Coletor não encontrado neste ponto.',404);
            assert(row.status!=='inactive','Coletor fora de operação.',409);
            assert(!get("SELECT 1 FROM v4_pickups WHERE collector=? AND status NOT IN ('collected','cancelled')",id),'Já existe uma retirada em andamento.',409);
            assert(['routine','urgent'].includes(input.priority),'Prioridade inválida.');
            const reason=requiredText(input.reason,300,'Informe o motivo da retirada.');
            const stamp=now();
            run(`INSERT INTO v4_pickups(id,collector,actor,occupancy,priority,reason,status,created_at,updated_at)
              VALUES (?,?,?,?,?,?,'requested',?,?)`,uid(),id,user.id,row.occupancy,input.priority,reason,stamp,stamp);
            event(user,id,'retirada solicitada',null,reason);
            notifyAdmins('Nova retirada solicitada',row.name+'. '+reason);
            break;
          }
          case 'movement': {
            const row=pickup(id);
            assert(row&&(admin(user.role)||transport(user,row)),'Retirada não encontrada.',404);
            assert(pickupStates[row.status].includes(input.state),'Transição indisponível.',409);
            if(!admin(user.role))assert(['collecting','collected'].includes(input.state),'Apenas a administração pode agendar ou cancelar.',403);
            const scheduling=input.state==='scheduled';
            if(scheduling)assert(datePattern.test(input.schedule)&&!Number.isNaN(Date.parse(input.schedule))&&
              has({id:input.operator},row.point,'logistics'),'Informe data e operador logístico vinculado ao ponto.');
            const stamp=now();
            const completion=input.state==='collected';
            const remainder=completion?whole(input.percent,0,100,'Informe a ocupação após a retirada.'):null;
            run('UPDATE v4_pickups SET status=?,operator=?,schedule=?,carrier=?,route=?,updated_at=?,collected_at=? WHERE id=?',
              input.state,scheduling?input.operator:row.operator,scheduling?input.schedule:row.schedule,
              scheduling?text(input.carrier,120):row.carrier,scheduling?text(input.route,120):row.route,stamp,completion?stamp:null,id);
            if(completion)run('UPDATE v4_collectors SET occupancy=?,updated_at=? WHERE id=?',remainder,stamp,row.collector);
            event(user,row.collector,input.state,remainder,text(input.note,300));
            break;
          }
          case 'destination': {
            manage(user);
            assert(['ong','charity','association','cooperative','recycler','other'].includes(input.type),'Categoria de destino inválida.');
            const name=requiredText(input.name,150,'Informe o nome do destino.');
            const criteria=requiredText(input.criteria,500,'Informe os critérios de recebimento.');
            assert(input.social==='1'||input.recycling==='1','Selecione ao menos uma modalidade.');
            run(`INSERT INTO v4_destinations VALUES (?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET
              name=excluded.name,kind=excluded.kind,region=excluded.region,criteria=excluded.criteria,address=excluded.address,
              contact=excluded.contact,document=excluded.document,social=excluded.social,recycling=excluded.recycling,active=excluded.active`,
              id,name,input.type,text(input.region,100),criteria,text(input.address,200),text(input.contact,160),
              text(input.document,100),+(input.social==='1'),+(input.recycling==='1'),+(input.active==='1'));
            break;
          }
          case 'batch': {
            const keys=[...new Set(text(input.pickups,2000).split(/[\s,]+/).filter(Boolean))];
            assert(keys.length>0&&keys.length<=20,'Selecione de 1 a 20 retiradas.');
            const rows=keys.map(pickup);
            assert(rows.every(row=>row&&transport(user,row)&&row.status==='collected'&&
              !get('SELECT 1 FROM v4_batch_pickups WHERE pickup=?',row.id)),'Uma retirada está indisponível ou já pertence a um lote.',409);
            const modality=rows[0].destination;
            assert(rows.every(row=>row.destination===modality),'Separe lotes por modalidade.');
            const destination=get('SELECT * FROM v4_destinations WHERE id=? AND active=1',input.destination);
            assert(destination&&destination[modality],'O destino não aceita a modalidade.',409);
            const gross=whole(input.gross,1,1_000_000_000,'Informe o peso bruto em gramas.');
            const tare=whole(input.tare,0,gross-1,'A tara deve ser menor que o peso bruto.');
            const pieces=whole(input.pieces,0,1_000_000,'Informe a quantidade estimada.');
            run(`INSERT INTO v4_batches(id,destination_id,modality,estimated_pieces,gross_g,tare_g,status,proof,created_at)
             VALUES (?,?,?,?,?,?,'weighed',?,?)`,id,destination.id,modality,pieces,gross,tare,text(input.proof,300),now());
            for(const row of rows)run('INSERT INTO v4_batch_pickups VALUES (?,?)',id,row.id);
            break;
          }
          case 'batch_status': {
            const row=get('SELECT * FROM v4_batches WHERE id=?',id);
            assert(row&&origins(id).every(origin=>transport(user,origin)),'Lote não encontrado.',404);
            assert(row.status==='weighed'&&input.state==='transit'||row.status==='transit'&&input.state==='delivered','Transição indisponível.',409);
            if(input.state==='transit')run("UPDATE v4_batches SET status='transit' WHERE id=?",id);
            else {
              const grams=whole(input.grams,1,1_000_000_000,'Informe o peso líquido recebido.');
              const pieces=whole(input.pieces,0,1_000_000,'Informe a quantidade recebida.');
              const proof=requiredText(input.proof,300,'Informe o comprovante ou protocolo de recebimento.');
              run("UPDATE v4_batches SET status='delivered',delivered_g=?,delivered_pieces=?,delivered_at=? WHERE id=?",grams,pieces,now(),id);
              log(user,'delivered','batch',id,{net:row.gross_g-row.tare_g,estimated_pieces:row.estimated_pieces},{grams,pieces,proof});
            }
            break;
          }
          default: assert(false,'Operação logística desconhecida.',404);
        }
        log(user,'updated','logistics',id,null,{kind,state:input.state??null});
        return id;
      });
    }
  };
}
