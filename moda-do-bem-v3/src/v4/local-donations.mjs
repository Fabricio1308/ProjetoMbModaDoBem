import { admin, assert, digest, now, text, today, token, uid } from '../domain.mjs';
import { groupInput, maxPieces, minReason, normalizeGroups, requiredText, whole } from './donation-rules.mjs';

export function localDonations({ get, all, run, transaction, ledger, log, mark, notify, catalog }) {
  const groups = id => all('SELECT * FROM v4_donation_items WHERE donation_id=? ORDER BY position',id);
  const current = id => get('SELECT * FROM donations WHERE id=?',id);
  const configured = point => get('SELECT * FROM v4_point_policy WHERE point=?',point) ??
    {max_pieces:maxPieces,social:1,recycling:0,instructions:''};
  const pointRoles = user => all('SELECT point,role FROM v4_point_members WHERE user_id=? AND active=1 ORDER BY point,role',user.id);
  const authorized = (user,point,role) => Boolean(get('SELECT 1 FROM v4_point_members WHERE user_id=? AND point=? AND role=? AND active=1',user.id,point,role));
  const inspectionDetail = id => {
    const record = get('SELECT result,reason,awarded,inspected_at FROM v4_inspections WHERE donation_id=?',id);
    if (!record) return null;
    return {...record,items:all('SELECT position,category,condition,destination,quantity,reason,unit_points,rule_version,origin_position FROM v4_inspection_items WHERE donation_id=? ORDER BY position',id)};
  };
  function policyFor(point) {
    const policy=configured(point);
    if (policy.school && !get('SELECT 1 FROM v4_schools WHERE id=? AND active=1',policy.school)) return {...policy,social:0,recycling:0};
    return policy;
  }
  function pointList(user) {
    const favorite=new Set(all('SELECT point FROM v4_favorites WHERE user_id=?',user.id).map(row=>row.point));
    const last=get('SELECT last_point FROM v4_preferences WHERE user_id=?',user.id)?.last_point;
    return all('SELECT * FROM collection_points WHERE active=1 ORDER BY name').map(row=>({
      ...row,...policyFor(row.id),instructions:[row.instructions,policyFor(row.id).instructions].filter(Boolean).join(' · '),favorite:favorite.has(row.id),last:last===row.id
    })).filter(row=>row.social || row.recycling).sort((a,b)=>+b.last-+a.last||+b.favorite-+a.favorite);
  }
  const destinationRates=()=>all("SELECT c.id,CASE WHEN c.id='Moletons' THEN 'Moletons' ELSE c.label END label,c.image,r.recycling,r.social FROM categories c JOIN v42_rates r ON r.category=c.id WHERE c.active=1 ORDER BY c.label");
  const snapshotFor=id=>JSON.parse(get('SELECT rates FROM v42_donation_rules WHERE donation_id=?',id)?.rates??'null');
  function scoreDestination(group,policy,snapshot) {
    const value=snapshot[group.category]?.[group.destination];
    assert(Number.isInteger(value),'Categoria indisponível para esta solicitação.',409);
    assert(!group.quantity||policy[group.destination],'O ponto não aceita esta destinação.',409);
    return {...group,condition:'',unit_points:value,rule_version:'destinacao-'+digest(JSON.stringify(snapshot))};
  }
  function rate(category,group) {
    if (group.destination === 'recycling') {
      const row=get('SELECT unit_points,version FROM v4_recycling_rates WHERE category=? AND enabled=1',group.category);
      return row ? {unit_points:row.unit_points,rule_version:row.version} : {unit_points:0,rule_version:'reciclagem-desativada'};
    }
    const rates=JSON.parse(category.rates);
    const points=rates[group.condition];
    assert(Number.isInteger(points) && points >= 0,'Pontuação indisponível para essa categoria.');
    return {unit_points:points,rule_version:'social-'+digest(category.rates).slice(0,24)};
  }
  function score(group, policy, saved) {
    const category=get('SELECT * FROM categories WHERE id=?',group.category);
    const sameRule=saved && ['category','condition','destination'].every(key=>group[key]===saved[key]);
    assert(category && (category.active || sameRule),'Categoria indisponível.',409);
    if (group.quantity>0) {
      const accepted=group.destination==='social' ? policy.social : policy.recycling;
      assert(accepted,'Este ponto não aceita a destinação selecionada.',409);
    }
    return sameRule ? {unit_points:saved.unit_points,rule_version:saved.rule_version} : rate(category,group);
  }
  function itemRows(row) {
    if(!row)return [];
    const items=groups(row.id);
    return items.length ? items : [{position:0,category:row.category,condition:row.condition,quantity:row.quantity,
      destination:'social',unit_points:Math.floor(row.estimated/row.quantity),rule_version:'legado'}];
  }
  function scopedDonation(user,code) {
    const row=get('SELECT * FROM donations WHERE protocol=?',code);
    assert(row && authorized(user,row.point,'inspector'),'Solicitação não encontrada neste ponto.',404);
    return row;
  }
  return {
    pointRoles,
    destinationRates,
    canInspect: (user,point)=>authorized(user,point,'inspector'),
    isGrouped: id => Boolean(get('SELECT 1 FROM v4_donation_items WHERE donation_id=?',id)),
    donationDetail(user,row) {
      assert(row.user_id===user.id || admin(user.role) || authorized(user,row.point,'inspector'),'Solicitação não encontrada.',404);
      return {items:itemRows(row),inspection:inspectionDetail(row.id),dispute:get(
        'SELECT id,reason,status,resolution,created_at,resolved_at FROM v4_disputes WHERE donation_id=? AND (opened_by=? OR ?=1) ORDER BY created_at DESC LIMIT 1',
        row.id,user.id,+admin(user.role))};
    },
    donationOptions(user) {
      return {categories:destinationRates(),points:pointList(user),
        recycling:all('SELECT category,unit_points FROM v4_recycling_rates WHERE enabled=1')};
    },
    favoritePoint(user,point,enabled) {
      assert(get('SELECT 1 FROM collection_points WHERE id=? AND active=1',point),'Ponto indisponível.',404);
      if(enabled)run('INSERT OR IGNORE INTO v4_favorites VALUES (?,?)',user.id,point);
      else run('DELETE FROM v4_favorites WHERE user_id=? AND point=?',user.id,point);
    },
    createDonation(user,data,file) {
      return transaction(()=>{
        const existing=current(data.id);
        if(existing) {
          assert(existing.user_id===user.id,'Identificador indisponível.',409);
          return existing.id;
        }
        const point=get('SELECT * FROM collection_points WHERE id=? AND active=1',data.point);
        assert(point,'Selecione um ponto de coleta disponível.',409);
        const policy=policyFor(point.id);
        const snapshot=Object.fromEntries(destinationRates().map(row=>[row.id,row]));
        const items=normalizeGroups(data.items,policy.max_pieces,true).map(item=>scoreDestination(item,policy,snapshot));
        const date=today();
        if(data.campaign)assert(get(`SELECT 1 FROM campaigns WHERE id=? AND active=1 AND starts_at<=? AND ends_at>=?
          AND (point_id IS NULL OR point_id=?)`,data.campaign,date,date,point.id),'Campanha indisponível para este ponto.',409);
        const total=items.reduce((sum,item)=>sum+item.quantity,0);
        const estimated=items.reduce((sum,item)=>sum+item.quantity*item.unit_points,0);
        const first=items.find(item=>item.destination==='social')??items[0];
        const condition='Bom'; // Compatibilidade com a coluna obrigatória do SQLite antigo.
        const protocol='MDB-'+token(10).toUpperCase();
        const imageKey=file?user.id+'/donations/'+data.id:null;
        if(file)run('INSERT INTO private_images VALUES (?,?,?,?)',imageKey,user.id,file.type,file.bytes);
        run(`INSERT INTO donations(id,user_id,protocol,category,condition,quantity,point,campaign,estimated,image_key,created_at,updated_at)
          VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,data.id,user.id,protocol,first.category,condition,total,point.id,data.campaign,estimated,imageKey,now(),now());
        run('INSERT INTO v42_donation_rules VALUES (?,?)',data.id,JSON.stringify(snapshot));
        items.forEach((item,position)=>run('INSERT INTO v4_donation_items VALUES (?,?,?,?,?,?,?,?)',data.id,position,
          item.category,item.condition,item.destination,item.quantity,item.unit_points,item.rule_version));
        run(`INSERT INTO v4_preferences(user_id,last_point) VALUES (?,?)
          ON CONFLICT(user_id) DO UPDATE SET last_point=excluded.last_point`,user.id,point.id);
        mark(data.id,user,'pending');
        notify(user.id,'Doação registrada','Apresente o código no ponto de coleta.','/doacoes/'+data.id);
        return data.id;
      });
    },
    inspectionQueue(user) {
      const linked=pointRoles(user);
      assert(linked.some(row=>['inspector','school_manager'].includes(row.role)),'Seu perfil ainda não tem um ponto autorizado.',403);
      return all(`SELECT d.id,d.protocol,d.status,d.quantity,d.point,d.created_at,c.name AS point_name,i.result
        FROM donations d JOIN collection_points c ON c.id=d.point LEFT JOIN v4_inspections i ON i.donation_id=d.id
        WHERE EXISTS (SELECT 1 FROM v4_point_members m WHERE m.point=d.point AND m.user_id=? AND m.active=1
          AND m.role IN ('inspector','school_manager')) ORDER BY d.updated_at DESC LIMIT 100`,user.id);
    },
    findInspection(user,code) {
      const row=scopedDonation(user,code);
      return {protocol:row.protocol,point:row.point,status:row.status,estimated:row.estimated,items:itemRows(row),destinationRules:snapshotFor(row.id),
        inspection:inspectionDetail(row.id),canFinalize:row.user_id!==user.id};
    },
    finalizeInspection(user,code,input) {
      return transaction(()=>{
        const row=scopedDonation(user,code);
        assert(row.user_id!==user.id,'Você não pode fiscalizar a própria doação.',403);
        assert(['pending','received','reviewing'].includes(row.status) && !inspectionDetail(row.id),'Esta solicitação já foi finalizada.',409);
        const originals=itemRows(row);
        assert(input.items.length===originals.length,'Confira todos os grupos.');
        const policy=policyFor(row.point);
        const snapshot=snapshotFor(row.id);
        let partial=false;
        const items=input.items.flatMap((item,index)=>{
          const saved=originals[index];
          const clean=groupInput(item,true,Boolean(snapshot));
          const split=snapshot&&item.split_quantity?whole(item.split_quantity,0,maxPieces,'Confira a divisão.'):0;
          const changed=split>0||['category','condition','destination','quantity'].some(key=>saved[key]!==clean[key]);
          const reason=String(item.reason??'').trim().slice(0,300);
          assert(!changed || reason.length>=minReason,'Informe o motivo de cada divergência.');
          partial ||= clean.quantity+split<saved.quantity;
          const primary=snapshot?scoreDestination(clean,policy,snapshot):{...clean,...score(clean,policy,saved)};
          const rows=[primary];
          if(split) rows.push(scoreDestination({...clean,quantity:split,destination:clean.destination==='social'?'recycling':'social'},policy,snapshot));
          return rows.map(group=>({...group,reason,origin_position:index}));
        });
        const total=items.reduce((sum,item)=>sum+item.quantity,0);
        assert(total<=policy.max_pieces,'O total aprovado supera a capacidade por solicitação.');
        const result=total===0?'rejected':partial?'partial':'approved';
        const reason=result==='approved'?String(input.reason??'').trim().slice(0,300):
          requiredText(input.reason,300,'Informe a justificativa geral da fiscalização.');
        const awarded=items.reduce((sum,item)=>sum+item.quantity*item.unit_points,0);
        run('INSERT INTO v4_inspections VALUES (?,?,?,?,?,?)',row.id,user.id,result,reason,awarded,now());
        items.forEach((item,position)=>run('INSERT INTO v4_inspection_items VALUES (?,?,?,?,?,?,?,?,?,?)',row.id,position,item.category,
          item.condition,item.destination,item.quantity,item.reason,item.unit_points,item.rule_version,item.origin_position));
        const status=total?'approved':'rejected';
        run('UPDATE donations SET status=?,quantity=?,awarded=?,reason=?,updated_at=? WHERE id=?',status,total||row.quantity,awarded,reason||null,now(),row.id);
        if (row.status==='pending') mark(row.id,user,'received');
        mark(row.id,user,status,reason);
        if (awarded>0) ledger(row.user_id,awarded,'donation',row.id);
        log(user,result,'inspection',row.id,{status:row.status},{status,result,awarded});
        notify(row.user_id,total?'Fiscalização concluída':'Doação recusada',total?'Crédito de '+awarded+' pontos.':'Confira a justificativa no histórico.','/doacoes/'+row.id);
        return {result,awarded};
      });
    },
    openDispute(user,id,value) {
      transaction(()=>{
        assert(current(id)?.user_id===user.id && inspectionDetail(id),'Fiscalização não encontrada.',404);
        assert(!get("SELECT 1 FROM v4_disputes WHERE donation_id=? AND status='open'",id),'Já existe uma contestação aberta.',409);
        const reason=requiredText(value,300,'Descreva a divergência.');
        run('INSERT INTO v4_disputes(id,donation_id,opened_by,reason,created_at) VALUES (?,?,?,?,?)',uid(),id,user.id,reason,now());
      });
    },
    resolveDispute(user,id,outcome,value) {
      return transaction(()=>{
        assert(admin(user.role),'Permissão administrativa necessária.',403);
        assert(['upheld','dismissed'].includes(outcome),'Selecione um resultado válido.');
        const row=get("SELECT * FROM v4_disputes WHERE id=? AND status='open'",id);
        assert(row,'Contestação indisponível.',404);
        const reason=requiredText(value,300,'Explique a decisão.');
        run('UPDATE v4_disputes SET status=?,resolution=?,resolved_by=?,resolved_at=? WHERE id=?',outcome,reason,user.id,now(),id);
        log(user,outcome,'dispute',id,{status:'open'},{resolution:reason});
        notify(row.opened_by,'Contestação analisada',reason,'/doacoes/'+row.donation_id);
      });
    },
    operationsAdmin(user) {
      assert(admin(user.role),'Permissão administrativa necessária.',403);
      return {
        schools:all('SELECT * FROM v4_schools ORDER BY name LIMIT 100'),
        points:all('SELECT id,name FROM collection_points ORDER BY name LIMIT 100'),
        members:all('SELECT user_id,point,role,active FROM v4_point_members ORDER BY point,role LIMIT 100'),
        policies:all('SELECT * FROM v4_point_policy ORDER BY point LIMIT 100'),
        rates:destinationRates(),
        disputes:all("SELECT q.id,q.reason,q.created_at,d.protocol FROM v4_disputes q JOIN donations d ON d.id=q.donation_id WHERE q.status='open' ORDER BY q.created_at LIMIT 100")
      };
    },
    saveOperations(user,kind,data) {
      return transaction(()=>{
        assert(user.role==='superadmin' || admin(user.role) && !['member','recycling'].includes(kind),'Permissão administrativa necessária.',403);
        switch(kind) {
          case 'school': {
            const id=data.id || uid();
            const name=requiredText(data.name,100,'Informe o nome da escola.');
            run('INSERT INTO v4_schools VALUES (?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,active=excluded.active',id,name,+(data.active==='1'));
            log(user,'saved','school',id,null,{active:data.active==='1'});
            break;
          }
          case 'policy': {
            assert(get('SELECT 1 FROM collection_points WHERE id=?',data.point),'Ponto não encontrado.',404);
            assert(!data.school || get('SELECT 1 FROM v4_schools WHERE id=?',data.school),'Escola não encontrada.',404);
            const limit=whole(data.max_pieces,1,maxPieces,'Informe de 1 a 30 peças por solicitação.');
            const instructions=String(data.instructions??'').trim().slice(0,300);
            assert(data.recycling!=='1'||instructions.length>=minReason,'Informe os critérios aceitos para reciclagem.');
            run(`INSERT INTO v4_point_policy VALUES (?,?,?,?,?,?) ON CONFLICT(point) DO UPDATE SET school=excluded.school,
              max_pieces=excluded.max_pieces,social=excluded.social,recycling=excluded.recycling,instructions=excluded.instructions`,
              data.point,data.school||null,limit,+(data.social==='1'),+(data.recycling==='1'),instructions);
            log(user,'saved','point_policy',data.point,null,{limit,social:data.social==='1',recycling:data.recycling==='1'});
            break;
          }
          case 'member': {
            assert(get('SELECT 1 FROM profiles WHERE id=?',data.user_id) && get('SELECT 1 FROM collection_points WHERE id=?',data.point),'Conta ou ponto não encontrado.',404);
            assert(data.user_id!==user.id && ['inspector','school_manager','logistics'].includes(data.role),'Vínculo inválido ou elevação do próprio acesso.',403);
            run('INSERT INTO v4_point_members VALUES (?,?,?,?) ON CONFLICT(user_id,point,role) DO UPDATE SET active=excluded.active',
              data.user_id,data.point,data.role,+(data.active==='1'));
            log(user,'saved','point_member',data.user_id,null,{point:data.point,role:data.role,active:data.active==='1'});
            break;
          }
          case 'destination_rate': {
            const id=text(data.category,80);
            const recycling=whole(data.recycling_points,0,1_000_000,'Pontuação inválida.');
            const social=whole(data.social_points,0,1_000_000,'Pontuação inválida.');
            if(text(data.name,100)){
              assert(/^[a-z0-9][a-z0-9-]{1,59}$/.test(id),'Informe um identificador válido.');
              run('INSERT INTO categories(id,label,active,rates) VALUES (?,?,1,?)',id,requiredText(data.name,100,'Informe o nome da categoria.'),JSON.stringify({Ruim:0,Regular:0,Bom:0,Ótimo:0}));
            }
            run('INSERT INTO v42_rates VALUES (?,?,?) ON CONFLICT(category) DO UPDATE SET recycling=excluded.recycling,social=excluded.social',id,recycling,social);
            log(user,'saved','destination_rate',id,null,{recycling,social});
            break;
          }
          case 'recycling': {
            assert(get('SELECT 1 FROM categories WHERE id=?',data.category),'Categoria não encontrada.',404);
            const points=whole(data.points,0,1_000_000,'Pontuação inválida.');
            const rationale=requiredText(data.reason,300,'Registre a autorização da regra.');
            const version='reciclagem-'+uid();
            run('INSERT INTO v4_recycling_rates VALUES (?,?,?,?) ON CONFLICT(category) DO UPDATE SET unit_points=excluded.unit_points,version=excluded.version,enabled=excluded.enabled',
              data.category,points,version,+(data.active==='1'));
            log(user,'saved','recycling_rule',data.category,null,{version,points,rationale,active:data.active==='1'});
            break;
          }
          default: assert(false,'Operação desconhecida.',404);
        }
      });
    }
  };
}
