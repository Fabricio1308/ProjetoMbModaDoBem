import { admin, assert, digest, now, text, token, uid } from '../domain.mjs';
import { money, requiredText, whole } from './donation-rules.mjs';
import { businessDay, dateInput, plusDays } from './commerce-rules.mjs';

export function localCommerce({get,all,run,transaction,ledger,log,notify}) {
  const merchant=id=>get('SELECT * FROM v4_merchants WHERE id=?',id);
  const unit=id=>get('SELECT * FROM v4_stores WHERE id=?',id);
  const owner=(user,id)=>merchant(id)?.owner===user.id;
  const canUse=(user,store)=>owner(user,store.merchant)||Boolean(get('SELECT 1 FROM v4_store_members WHERE store=? AND user_id=? AND active=1',store.id,user.id));
  const finance=user=>user.role==='superadmin'||Boolean(get('SELECT 1 FROM v4_finance_members WHERE user_id=? AND active=1',user.id));
  const statusFor=v=>v.status==='active'&&v.expires_on<businessDay()?'expired':v.status;
  const version=id=>get(`SELECT v.*,o.active_version,o.store,s.merchant,m.status AS merchant_status,s.active AS store_active
    FROM v4_offer_versions v JOIN v4_offers o ON o.id=v.offer_id JOIN v4_stores s ON s.id=o.store JOIN v4_merchants m ON m.id=s.merchant WHERE v.id=?`,id);
  const paymentTotal=invoice=>get('SELECT coalesce(sum(cents),0) AS total FROM v4_payments WHERE invoice=?',invoice).total;
  function feeFor(row,day) {
    return get(`SELECT * FROM v4_fees WHERE active=1 AND start_on<=? AND (end_on IS NULL OR end_on>=?)
      AND (scope='platform' OR scope='merchant' AND scope_id=? OR scope='store' AND scope_id=? OR scope='offer' AND scope_id=?)
      ORDER BY CASE scope WHEN 'offer' THEN 1 WHEN 'store' THEN 2 WHEN 'merchant' THEN 3 ELSE 4 END,start_on DESC,created_at DESC LIMIT 1`,
      day,day,row.merchant,row.store,row.offer_id);
  }
  function refund(user,row,status) {
    assert(row.status==='active','Benef�cio j� foi atualizado.',409);
    const restored=Boolean(row.refundable&&row.donor);
    run('UPDATE v4_vouchers SET status=?,restored=? WHERE id=?',status,+restored,row.id);
    if (restored) {
      ledger(row.donor,row.points,'migration',row.id);
      const offer=get('SELECT offer_id FROM v4_offer_versions WHERE id=?',row.version);
      run('UPDATE v4_offer_versions SET stock=stock+1 WHERE id=? AND expires_on>=?',row.version,businessDay());
      log(user,'points_returned','offer',offer.offer_id,null,{voucher:row.id,points:row.points});
    }
    notify(row.donor,status==='expired'?'Voucher expirado':'Voucher cancelado',
      restored?'Os pontos do resgate foram devolvidos.':'Consulte os detalhes na carteira.','/carteira');
  }
  function scanned(user,code) {
    const row=get('SELECT * FROM v4_vouchers WHERE code_hash=?',digest(code));
    assert(row,'Voucher n�o encontrado.',404);
    const store=unit(row.store);
    assert(store&&canUse(user,store),'Este voucher pertence a outra unidade.',403);
    return row;
  }
  function partnerData(user) {
    const shops=all('SELECT * FROM v4_merchants WHERE owner=? ORDER BY name',user.id);
    const isAdmin=admin(user.role);
    const merchantList=isAdmin?all('SELECT * FROM v4_merchants ORDER BY created_at DESC LIMIT 100'):shops;
    const stores=all(`SELECT s.*,m.name AS merchant_name FROM v4_stores s JOIN v4_merchants m ON m.id=s.merchant
        WHERE m.owner=? OR ?=1 ORDER BY s.name LIMIT 100`,user.id,+isAdmin);
    const ownOffers=all(`SELECT v.*,o.store,s.name AS store_name FROM v4_offer_versions v JOIN v4_offers o ON o.id=v.offer_id
       JOIN v4_stores s ON s.id=o.store JOIN v4_merchants m ON m.id=s.merchant
       WHERE m.owner=? OR ?=1 ORDER BY v.created_at DESC LIMIT 150`,user.id,+isAdmin);
    const feeRows=all(`SELECT id,scope,scope_id,cents,start_on,end_on,terms FROM v4_fees WHERE active=1
      ORDER BY created_at DESC LIMIT 150`);
    const fees=shops.flatMap(shop=>feeRows.filter(fee=>fee.scope==='platform'||fee.scope==='merchant'&&fee.scope_id===shop.id||
      fee.scope==='store'&&stores.some(s=>s.id===fee.scope_id&&s.merchant===shop.id)||
      fee.scope==='offer'&&ownOffers.some(v=>v.offer_id===fee.scope_id&&stores.some(s=>s.id===v.store&&s.merchant===shop.id))).map(fee=>({
      ...fee,merchant:shop.id,accepted:Boolean(get('SELECT 1 FROM v4_fee_acceptance WHERE merchant=? AND fee=?',shop.id,fee.id))
    })));
    const members=all(`SELECT a.store,a.user_id,a.active,s.name FROM v4_store_members a JOIN v4_stores s ON s.id=a.store
      JOIN v4_merchants m ON m.id=s.merchant WHERE m.owner=? OR ?=1 ORDER BY s.name LIMIT 100`,user.id,+isAdmin);
    const units=all(`SELECT s.id,s.name FROM v4_stores s JOIN v4_merchants m ON m.id=s.merchant
      WHERE m.owner=? OR EXISTS(SELECT 1 FROM v4_store_members a WHERE a.store=s.id AND a.user_id=? AND a.active=1)`,user.id,user.id);
    return {shops,merchants:merchantList,stores,offers:ownOffers,fees,members,units,admin:isAdmin,finance:finance(user)};
  }
  const listings=(user,filters)=>{
    const date=businessDay();
    return all(`SELECT v.id,v.offer_id,v.name,v.description,v.category,v.terms,v.cost,v.stock,v.expires_on,s.name AS store_name,
      m.name AS merchant_name,m.id AS merchant,s.id AS store,s.city,s.region,s.cep,s.id AS store_id FROM v4_offer_versions v JOIN v4_offers o ON o.active_version=v.id
      JOIN v4_stores s ON s.id=o.store JOIN v4_merchants m ON m.id=s.merchant
      WHERE m.status='approved' AND s.active=1 AND v.status='approved' AND v.starts_on<=? AND v.expires_on>=?
      ORDER BY CASE WHEN lower(s.city)=lower(?) THEN 0 ELSE 1 END,s.city,v.name,v.id`,date,date,text(filters.city,80)||get('SELECT p.city FROM v4_preferences f JOIN collection_points p ON p.id=f.last_point WHERE f.user_id=?',user.id)?.city||'')
      .filter(row=>{
        const fee=feeFor(row,date);
        const matches=!filters.query||[row.name,row.merchant_name,row.store_name,row.description,row.category].join(' ').toLowerCase().includes(filters.query.toLowerCase());
        return matches&&fee&&get('SELECT 1 FROM v4_fee_acceptance WHERE merchant=? AND fee=?',row.merchant,fee.id);
      })
      .filter(row=>(!filters.category||row.category.toLowerCase().includes(filters.category.toLowerCase()))&&
        (!filters.cep||row.cep.startsWith(filters.cep.replace(/\D/g,'')))&&(!filters.store||row.store_id===filters.store))
      .slice(24*((filters.page||1)-1),24*((filters.page||1)-1)+25);
  };
  return {
    commercialRoles(user) {
      const roles=[];
      if(get('SELECT 1 FROM v4_merchants WHERE owner=?',user.id))roles.push({role:'merchant'});
      if(get('SELECT 1 FROM v4_store_members WHERE user_id=? AND active=1',user.id))roles.push({role:'store_staff'});
      if(finance(user))roles.push({role:'finance'});
      return roles;
    },
    marketplace(user,filters) {
      return {items:listings(user,filters),balance:user?get('SELECT points FROM profiles WHERE id=?',user.id).points:0};
    },
    partners:partnerData,
    wallet(user) {
      return transaction(()=>{
        for(const row of all("SELECT * FROM v4_vouchers WHERE donor=? AND status='active' AND expires_on<? LIMIT 100",user.id,businessDay()))
          refund(user,row,'expired');
        return all(`SELECT a.id,a.code,a.label,a.conditions,a.points,a.status,a.expires_on,a.redeemed_at,a.used_at,a.restored,a.refundable,
          s.name AS location,s.city,s.address FROM v4_vouchers a JOIN v4_stores s ON s.id=a.store
          WHERE a.donor=? ORDER BY a.redeemed_at DESC LIMIT 100`,user.id);
      });
    },
    walletVoucher(user,id) {
      const row=get('SELECT id,code,label,status,expires_on FROM v4_vouchers WHERE id=? AND donor=?',id,user.id);
      assert(row&&statusFor(row)==='active','Voucher indispon�vel.',404);
      return row;
    },
    redeemOffer(user,versionId,requestId) {
      return transaction(()=>{
        const last=get('SELECT id FROM v4_vouchers WHERE donor=? AND request_id=?',user.id,requestId);
        if(last)return last.id;
        const row=version(versionId);
        const date=businessDay();
        assert(row&&row.active_version===row.id&&row.status==='approved'&&row.merchant_status==='approved'&&row.store_active&&row.stock>0&&
          row.starts_on<=date&&date<=row.expires_on,'Oferta indispon�vel.',409);
        const used=get(`SELECT count(*) AS amount FROM v4_vouchers a JOIN v4_offer_versions v ON v.id=a.version
          WHERE a.donor=? AND v.offer_id=? AND (a.status='used' OR a.status='active' AND a.expires_on>=?)`,user.id,row.offer_id,date).amount;
        assert(used<row.per_user,'Voc� atingiu o limite de resgates para esta oferta.',409);
        assert(get('SELECT points FROM profiles WHERE id=?',user.id).points>=row.cost,'Saldo insuficiente.',409);
        const fee=feeFor(row,date);
        assert(fee&&get('SELECT 1 FROM v4_fee_acceptance WHERE merchant=? AND fee=?',row.merchant,fee.id),'Condi��o comercial aguardando aceite.',409);
        const expires=[plusDays(date,row.validity_days),row.expires_on].sort()[0];
        const id=uid(),code='VCH-'+token(10).toUpperCase();
        run('UPDATE v4_offer_versions SET stock=stock-1 WHERE id=?',row.id);
        run(`INSERT INTO v4_vouchers(id,request_id,donor,version,store,code_hash,code,label,conditions,points,status,
          expires_on,redeemed_at,fee_version,fee_cents,refundable) VALUES (?,?,?,?,?,?,?,?,?,?,'active',?,?,?,?,?)`,
          id,requestId,user.id,row.id,row.store,digest(code),code,row.name,row.terms,row.cost,expires,now(),fee?.id??null,fee?.cents??null,row.refundable);
        ledger(user.id,-row.cost,'redemption',id);
        notify(user.id,'Voucher na carteira','Apresente o c�digo na unidade indicada.','/carteira');
        return id;
      });
    },
    cancelVoucher(user,id) {
      return transaction(()=>{
        const row=get('SELECT * FROM v4_vouchers WHERE id=? AND donor=?',id,user.id);
        assert(row,'Voucher n�o encontrado.',404);
        assert(statusFor(row)==='active'&&row.refundable,'Este voucher n�o permite cancelamento.',409);
        refund(user,row,'cancelled');
      });
    },
    checkVoucher(user,code) {
      const row=scanned(user,code);
      return {label:row.label,conditions:row.conditions,status:statusFor(row),expires_on:row.expires_on,used_at:row.used_at};
    },
    useVoucher(user,code) {
      return transaction(()=>{
        const row=scanned(user,code);
        assert(row.donor!==user.id,'Voc� n�o pode validar o pr�prio voucher.',403);
        assert(statusFor(row)==='active','Voucher j� utilizado, cancelado ou expirado.',409);
        const stamp=now();
        run("UPDATE v4_vouchers SET status='used',used_at=?,used_by=? WHERE id=?",stamp,user.id,row.id);
        if(row.fee_cents!==null) {
          run(`INSERT INTO v4_charges(id,voucher,merchant,store,cents,kind,created_at,business_on)
            VALUES (?,?,?,?,?,'usage',?,?)`,uid(),row.id,unit(row.store).merchant,row.store,row.fee_cents,stamp,businessDay());
        }
        log(user,'used','commercial_voucher',row.id,null,{store:row.store});
        notify(row.donor,'Voucher utilizado','O estabelecimento registrou a utiliza��o.','/carteira');
        return {used_at:stamp};
      });
    },
    saveCommerce(user,kind,data) {
      return transaction(()=>{
        const id=text(data.id,80)||uid();
        const checkOwner=merchantId=>assert(owner(user,merchantId),'Esta organiza��o n�o pertence � sua conta.',403);
        switch(kind) {
          case 'merchant': {
            const name=requiredText(data.name,100,'Informe o nome comercial.');
            const legalName=requiredText(data.legal_name,150,'Informe a raz�o social.');
            const doc=text(data.document,40).replace(/\D/g,'');
            assert(/^\d{14}$/.test(doc)&&!get('SELECT 1 FROM v4_merchants WHERE document=?',doc),'CNPJ inv�lido ou j� cadastrado.');
            const terms=requiredText(data.terms,500,'Informe a refer�ncia do acordo comercial.');
            run(`INSERT INTO v4_merchants(id,owner,name,legal_name,document,contact,city,region,status,terms,created_at)
              VALUES (?,?,?,?,?,?,?,?,'review',?,?)`,id,user.id,name,legalName,doc,requiredText(data.contact,150,'Informe o contato autorizado.'),
              requiredText(data.city,100,'Informe a cidade.'),text(data.region,2).toUpperCase(),terms,now());
            break;
          }
          case 'merchant_status': {
            assert(admin(user.role),'Permiss�o administrativa necess�ria.',403);
            const row=merchant(id);
            assert(row&&['approved','rejected','suspended'].includes(data.state)&&row.status!==data.state,'Situa��o indispon�vel.',409);
            const reason=requiredText(data.reason,300,'Justifique a mudan�a do parceiro.');
            run('UPDATE v4_merchants SET status=?,reason=? WHERE id=?',data.state,reason,id);
            notify(row.owner,'Cadastro comercial atualizado',reason,'/partners');
            break;
          }
          case 'store': {
            checkOwner(data.merchant);
            assert(merchant(data.merchant).status==='approved','Organiza��o ainda n�o aprovada.',409);
            const name=requiredText(data.name,100,'Informe o nome da unidade.');
            const city=requiredText(data.city,100,'Informe a cidade.');
            const address=requiredText(data.address,200,'Informe o endere�o.');
            const cep=text(data.cep,12).replace(/\D/g,'');
            assert(/^\d{8}$/.test(cep),'Informe um CEP v�lido.');
            const previous=unit(id);
            assert(!previous||previous.merchant===data.merchant,'Esta unidade n�o pertence � sua organiza��o.',403);
            run(`INSERT INTO v4_stores VALUES (?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,
              city=excluded.city,region=excluded.region,address=excluded.address,cep=excluded.cep,active=excluded.active`,
              id,data.merchant,name,city,text(data.region,2).toUpperCase(),address,cep,+(data.active==='1'));
            break;
          }
          case 'store_member': {
            const store=unit(data.store);
            assert(store,'Unidade n�o encontrada.',404);
            checkOwner(store.merchant);
            assert(user.id!==data.user_id && get('SELECT 1 FROM profiles WHERE id=?',data.user_id),'Conta inv�lida para o v�nculo.',403);
            run(`INSERT INTO v4_store_members VALUES (?,?,?) ON CONFLICT(store,user_id) DO UPDATE SET active=excluded.active`,
              store.id,data.user_id,+(data.active==='1'));
            break;
          }
          case 'offer': {
            const store=unit(data.store);
            assert(store,'Unidade n�o encontrada.',404);
            checkOwner(store.merchant);
            assert(merchant(store.merchant).status==='approved'&&store.active,'Unidade indispon�vel.',409);
            const old=get('SELECT * FROM v4_offers WHERE id=?',id);
            assert(!old||old.store===store.id,'Oferta n�o pertence � unidade.',403);
            const name=requiredText(data.name,100,'Informe o nome da oferta.');
            const description=requiredText(data.description,500,'Descreva o benef�cio.');
            const category=requiredText(data.category,80,'Informe uma categoria.');
            const terms=requiredText(data.terms,700,'Informe as condi��es de utiliza��o.');
            const starts=dateInput(data.starts);
            const expires=dateInput(data.expires);
            assert(expires>=starts&&expires>=businessDay(),'Confira a vig�ncia.');
            const stock=whole(data.stock,1,1_000_000,'Informe o estoque dispon�vel.');
            const cost=whole(data.cost,1,1_000_000,'Informe o custo em pontos.');
            const validity=whole(data.validity,1,365,'Informe de 1 a 365 dias de validade.');
            const perUser=whole(data.per_user,1,100,'Informe o limite por usu�rio.');
            if(!old)run('INSERT INTO v4_offers(id,store) VALUES (?,?)',id,store.id);
            for(const {id:adminId} of all("SELECT id FROM profiles WHERE role IN ('admin','superadmin')")) notify(adminId,'Oferta aguardando aprova��o',name,'/partners');
            const revision=uid();
            run(`INSERT INTO v4_offer_versions(id,offer_id,name,description,category,terms,cost,stock,starts_on,expires_on,
                 validity_days,per_user,refundable,status,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,'review',?)`,
                 revision,id,name,description,category,terms,cost,stock,starts,expires,validity,perUser,+(data.refundable==='1'),now());
            break;
          }
          case 'offer_status': {
            const row=version(id);
            assert(row,'Revis�o n�o encontrada.',404);
            const decision=data.state;
            assert(decision==='paused'&&owner(user,row.merchant)||admin(user.role),'Permiss�o insuficiente.',403);
            assert(row.status==='review'&&['approved','rejected'].includes(decision)||row.status==='approved'&&decision==='paused','Transi��o indispon�vel.',409);
            const reason=requiredText(data.reason,300,'Justifique a altera��o da oferta.');
            if(decision==='approved') {
              assert(row.merchant_status==='approved'&&row.store_active,'Ative a organiza��o e a unidade primeiro.',409);
              run("UPDATE v4_offer_versions SET status='superseded' WHERE id=(SELECT active_version FROM v4_offers WHERE id=?)",row.offer_id);
              run('UPDATE v4_offers SET active_version=? WHERE id=?',id,row.offer_id);
            }
            run('UPDATE v4_offer_versions SET status=?,note=? WHERE id=?',decision,reason,id);
            notify(merchant(row.merchant).owner,'Modera��o da oferta',reason,'/partners');
            break;
          }
          case 'fee_accept': {
            checkOwner(data.merchant);
            const available=partnerData(user).fees.find(row=>row.id===id&&row.merchant===data.merchant);
            assert(available,'Condi��o n�o encontrada para este parceiro.',404);
            run('INSERT OR IGNORE INTO v4_fee_acceptance VALUES (?,?,?,?)',data.merchant,id,user.id,now());
            break;
          }
          default: assert(false,'Opera��o comercial desconhecida.',404);
        }
        log(user,'updated','commerce',id,null,{kind,state:data.state??null});
        return id;
      });
    },
    financeView(user) {
      const privileged=finance(user);
      const merchants=all('SELECT id,name,status FROM v4_merchants WHERE owner=? OR ?=1 ORDER BY name',user.id,+privileged);
      assert(privileged||merchants.length,'Permiss�o financeira necess�ria.',403);
      const charges=all(`SELECT c.id,c.voucher,c.merchant,c.cents,c.kind,c.invoice,c.reason,c.business_on,v.label,s.name AS location
        FROM v4_charges c JOIN v4_merchants m ON m.id=c.merchant LEFT JOIN v4_vouchers v ON v.id=c.voucher
        LEFT JOIN v4_stores s ON s.id=c.store WHERE m.owner=? OR ?=1 ORDER BY c.created_at DESC LIMIT 300`,user.id,+privileged);
      const invoices=all(`SELECT i.*,m.name AS organization,(SELECT coalesce(sum(p.cents),0) FROM v4_payments p WHERE p.invoice=i.id) AS paid_cents
        FROM v4_invoices i JOIN v4_merchants m ON m.id=i.merchant WHERE m.owner=? OR ?=1 ORDER BY i.month DESC LIMIT 120`,user.id,+privileged);
      const payments=all(`SELECT p.invoice,p.cents,p.reference,p.received_on FROM v4_payments p JOIN v4_invoices i ON i.id=p.invoice
        JOIN v4_merchants m ON m.id=i.merchant WHERE m.owner=? OR ?=1 ORDER BY p.received_on DESC LIMIT 150`,user.id,+privileged);
      const fees=privileged?all('SELECT * FROM v4_fees ORDER BY created_at DESC LIMIT 100'):[];
      return {charges,invoices,payments,merchants,privileged,fees,superadmin:user.role==='superadmin'};
    },
    saveFinance(user,kind,data) {
      return transaction(()=>{
        assert(finance(user),'Permiss�o financeira necess�ria.',403);
        const id=text(data.id,80)||uid();
        const date=businessDay();
        switch(kind) {
          case 'finance_member': {
            assert(user.role==='superadmin'&&user.id!==data.user_id&&get('SELECT 1 FROM profiles WHERE id=?',data.user_id),'V�nculo financeiro indispon�vel.',403);
            run('INSERT INTO v4_finance_members VALUES (?,?) ON CONFLICT(user_id) DO UPDATE SET active=excluded.active',data.user_id,+(data.active==='1'));
            break;
          }
          case 'fee': {
            const sources={merchant:'v4_merchants',store:'v4_stores',offer:'v4_offers'};
            const scope=data.scope;
            const target=scope==='platform'?'':text(data.target,80);
            assert(scope==='platform'||Object.hasOwn(sources,scope)&&get('SELECT 1 FROM '+sources[scope]+' WHERE id=?',target),'Escopo da taxa inv�lido.');
            const start=dateInput(data.starts);
            const end=data.expires?dateInput(data.expires):null;
            assert(start>=date&&(!end||end>=start),'A regra n�o pode retroagir.');
            const cents=money(data.amount);
            const terms=requiredText(data.terms,700,'Informe as condi��es contratuais aprovadas.');
            run('INSERT INTO v4_fees VALUES (?,?,?,?,?,?,?,?,?)',uid(),scope,target,cents,start,end,terms,1,now());
            break;
          }
          case 'deactivate_fee':
            assert(get('SELECT 1 FROM v4_fees WHERE id=?',id),'Taxa n�o encontrada.',404);
            run('UPDATE v4_fees SET active=0 WHERE id=?',id);
            break;
          case 'reverse': {
            const row=get("SELECT * FROM v4_charges WHERE id=? AND kind='usage'",id);
            assert(row&&!get('SELECT 1 FROM v4_charges WHERE reversal_of=?',id),'Lan�amento indispon�vel para estorno.',409);
            const reason=requiredText(data.reason,300,'Informe o motivo do estorno.');
            run(`INSERT INTO v4_charges(id,voucher,merchant,store,cents,kind,reversal_of,reason,created_at,business_on)
              VALUES (?,?,?,?,?,'credit',?,?,?,?)`,uid(),row.voucher,row.merchant,row.store,-row.cents,row.id,reason,now(),date);
            break;
          }
          case 'close': {
            const month=text(data.month,7);
            assert(/^\d{4}-(0[1-9]|1[0-2])$/.test(month)&&month<date.slice(0,7),'Informe um m�s j� encerrado.');
            assert(merchant(data.merchant),'Parceiro n�o encontrado.',404);
            const due=dateInput(data.due);
            assert(due>=date,'O vencimento precisa ser hoje ou posterior.');
            const previous=get('SELECT id FROM v4_invoices WHERE merchant=? AND month=?',data.merchant,month);
            if(previous)return previous.id;
            const {total,count}=get(`SELECT coalesce(sum(cents),0) AS total,count(*) AS count FROM v4_charges
              WHERE merchant=? AND invoice IS NULL AND substr(business_on,1,7)=?`,data.merchant,month);
            assert(count>0,'N�o h� lan�amentos a fechar neste per�odo.',409);
            assert(!get('SELECT 1 FROM v4_invoices WHERE merchant=? AND month>?',data.merchant,month),'Feche os meses em ordem cronol�gica.',409);
            assert(!get('SELECT 1 FROM v4_charges WHERE merchant=? AND invoice IS NULL AND substr(business_on,1,7)<?',data.merchant,month),
              'Existem lan�amentos de meses anteriores sem fechamento.',409);
            const credit=get('SELECT cents FROM v4_finance_credit WHERE merchant=?',data.merchant)?.cents??0;
            const net=Math.max(0,total-credit);
            const carry=Math.max(0,credit-total);
            run('INSERT INTO v4_invoices VALUES (?,?,?,?,?,?)',id,data.merchant,month,due,net,now());
            run('UPDATE v4_charges SET invoice=? WHERE merchant=? AND invoice IS NULL AND substr(business_on,1,7)=?',id,data.merchant,month);
            run('INSERT INTO v4_finance_credit VALUES (?,?) ON CONFLICT(merchant) DO UPDATE SET cents=excluded.cents',data.merchant,carry);
            run('INSERT INTO v4_invoice_credit_application VALUES (?,?,?)',id,Math.max(0,credit-carry),carry);
            notify(merchant(data.merchant).owner,'Demonstrativo mensal dispon�vel','Consulte as utiliza��es e o saldo do per�odo.','/financeiro');
            break;
          }
          case 'payment': {
            const row=get('SELECT * FROM v4_invoices WHERE id=?',id);
            assert(row,'Cobran�a n�o encontrada.',404);
            const cents=money(data.amount);
            assert(cents>0&&cents+paymentTotal(id)<=row.net_cents,'O pagamento supera o saldo em aberto ou � inv�lido.',409);
            const ref=requiredText(data.reference,180,'Informe a refer�ncia da concilia��o Pix.');
            assert(!get('SELECT 1 FROM v4_payments WHERE reference=?',ref),'Refer�ncia j� registrada.',409);
            const received=dateInput(data.received);
            assert(received<=date,'Informe uma data de recebimento v�lida.');
            run('INSERT INTO v4_payments VALUES (?,?,?,?,?,?,?)',uid(),id,user.id,cents,ref,received,now());
            break;
          }
          default: assert(false,'Opera��o financeira desconhecida.',404);
        }
        log(user,'updated','finance',id,null,{kind});
        return id;
      });
    }
  };
}
