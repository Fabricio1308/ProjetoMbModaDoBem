import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stages, staff, admin, transitions, estimate, text, assert, AppError, now, today, uid, token, digest, passwordHash, passwordMatches, categorySeed, rewardSeed, historicalPoint, roles } from './domain.mjs';

import { localDonations } from './v4/local-donations.mjs';
import { localLogistics } from './v4/local-logistics.mjs';
import { localCommerce } from './v4/local-commerce.mjs';

const age = 7 * 86400;
const tables = { categories: 'categories', points: 'collection_points', rewards: 'rewards', campaigns: 'campaigns', partners: 'partners' };
const publicUser = ({ id, name, email, role, avatar_key, preferences }) => ({ id, name, email, role, avatar_key, preferences });
const checkStaff = user => assert(staff(user.role), 'Esta área é exclusiva da equipe.', 403);
const checkAdmin = user => assert(admin(user.role), 'Permissão administrativa necessária.', 403);
const time = () => Math.floor(Date.now() / 1000);

export function createLocal(path = process.env.MB_DB || fileURLToPath(new URL('../data/moda-v3.sqlite', import.meta.url)),{enableV4=process.env.MB_FEATURE_V4==='1',enableLogistics=process.env.MB_FEATURE_V4_LOGISTICS==='1',enableCommerce=process.env.MB_FEATURE_V4_COMMERCE==='1'}={}) {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL;');
  db.exec(readFileSync(new URL('./schema.sql',import.meta.url),'utf8'));

  for(const schema of ['schema','logistics-schema','commerce-schema'])db.exec(readFileSync(new URL('./v4/'+schema+'.sql',import.meta.url),'utf8'));

  const get = (sql,...args) => db.prepare(sql).get(...args);
  const all = (sql,...args) => db.prepare(sql).all(...args);
  const run = (sql,...args) => db.prepare(sql).run(...args);
  function transaction(action) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const result = action();
      db.exec('COMMIT');
      return result;
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }
  const asRow = row => row.rates ? { ...row, rates: JSON.parse(row.rates) } : row;
  function upsert(table, source, ignore = false) {
    const row = Object.entries(source);
    const keys = row.map(([key]) => key);
    const bind = row.map(([, value]) => value != null && typeof value === 'object' ? JSON.stringify(value) : typeof value === 'boolean' ? +value : value ?? null);
    return run('INSERT INTO ' + table + '('+keys.join(',')+') VALUES ('+keys.map(() => '?').join(',')+') ON CONFLICT(id) DO ' +
      (ignore ? 'NOTHING' : 'UPDATE SET '+keys.filter(key => key !== 'id').map(key => key+'=excluded.'+key).join(',')), ...bind);
  }
  for (const item of categorySeed) upsert('categories',item,true);
  if (!get("SELECT 1 FROM pragma_table_info('v4_inspection_items') WHERE name='origin_position'"))
    db.exec('ALTER TABLE v4_inspection_items ADD COLUMN origin_position INTEGER');
  for (const [id,label,recycling,social] of JSON.parse(readFileSync(new URL('./v4/destination-seed.json',import.meta.url),'utf8'))) {
    upsert('categories',{id,label,active:true,rates:{Ruim:0,Regular:0,Bom:0,Ótimo:0}},true);
    run('INSERT OR IGNORE INTO v42_rates VALUES (?,?,?)',id,recycling,social);
  }
  for (const item of rewardSeed) upsert('rewards',item,true);
  upsert('collection_points',historicalPoint,true);
  const dummyHash = passwordHash(token());

  const profile = id => get('SELECT * FROM profiles WHERE id=?', id);
  const newSession = id => {
    const access = token();
    run('DELETE FROM sessions WHERE expires<=?',time());
    run('INSERT INTO sessions VALUES (?,?,?)',digest(access),id,time()+age);
    return { access, age };
  };
  const authAvailable = () => { throw new AppError('Este recurso precisa do Supabase Auth configurado.', 503); };
  const log = (actor, action, entity, id, previous, change) => run(
    'INSERT INTO audit_log(actor,action,entity,entity_id,previous,change,created_at) VALUES (?,?,?,?,?,?,?)',
    actor.id,action,entity,id,previous==null?null:JSON.stringify(previous),change==null?null:JSON.stringify(change),now());
  const mark = (id, actor, status, note) => run(
    'INSERT INTO donation_history(donation_id,actor,status,note,created_at) VALUES (?,?,?,?,?)',id,actor.id,status,note||null,now());
  const notify = (userId,title,body,link) => {
    if (userId && profile(userId)?.preferences) run('INSERT INTO notifications VALUES (?,?,?,?,?,NULL,?)',uid(),userId,title,body,link,now());
  };
  const ledger = (userId,amount,source,id) => {
    if (!userId) return;
    run('INSERT INTO points_ledger(user_id,amount,source,source_id,created_at) VALUES (?,?,?,?,?)',userId,amount,source,id,now());
    run('UPDATE profiles SET points=points+? WHERE id=?',amount,userId);
  };
  function catalog(includeInactive=false) {
    const result = {};
    for (const [key,table] of Object.entries(tables)) {
      const where = includeInactive || key === 'rewards' || key === 'points' ? '' : ' WHERE active=1';
      result[key] = all('SELECT * FROM '+table+where+' ORDER BY '+(key==='categories'?'rowid':'name')+' LIMIT 500').map(asRow);
    }
    const totals = all("SELECT campaign,sum(quantity) AS pieces FROM donations WHERE status='approved' AND campaign IS NOT NULL GROUP BY campaign");
    const byCampaign = new Map(totals.map(row => [row.campaign,row.pieces]));
    result.campaigns = result.campaigns.map(row => ({ ...row, pieces: byCampaign.get(row.id) ?? 0 }));
    result.impact = get("SELECT count(*) AS donations,coalesce(sum(quantity),0) AS pieces FROM donations WHERE status='approved'");
    return result;
  }
  const donation = (id, user) => {
    const item = get('SELECT * FROM donations WHERE id=?',id);
    assert(item && (item.user_id === user.id || staff(user.role)), 'Doação não encontrada.', 404);
    return { ...item, history: all('SELECT status,note,created_at FROM donation_history WHERE donation_id=? ORDER BY id',id) };
  };

  const access={get,all,run,transaction,ledger,log,mark,notify,catalog};
  const operation=localDonations(access);
  return {
    v4:enableV4?{...operation, logisticsModule:enableLogistics?localLogistics(access,operation):null,
      commerceModule:enableCommerce?localCommerce(access):null}:null,
    supportsAchievements:true,
    achievementEvents(user) {
      return all(`SELECT 'donation' AS kind, coalesce(
        (SELECT min(created_at) FROM donation_history WHERE donation_id=d.id AND status='approved'),d.created_at
      ) AS date, d.quantity AS pieces,d.campaign FROM donations d WHERE d.user_id=? AND d.status='approved'
      UNION ALL SELECT 'redemption',created_at,0,NULL FROM reward_redemptions WHERE user_id=?`,user.id,user.id);
    },
    onboarding(user,finish=false) {
      if (finish) run('INSERT INTO user_onboarding VALUES (?,?) ON CONFLICT DO NOTHING',user.id,now());
      return Boolean(get('SELECT 1 FROM user_onboarding WHERE user_id=?',user.id));
    },
    mode:'local', close:() => db.close(),
    catalog,
    async signup(data) {
      const id = uid();
      const hash = await passwordHash(data.password);
      const change = run('INSERT INTO profiles(id,name,email,password_hash,terms_at,created_at) VALUES (?,?,?,?,?,?) ON CONFLICT DO NOTHING',id,data.name,data.email,hash,now(),now());
      assert(change.changes, 'Já existe uma conta com este e-mail.', 409);
      return newSession(id);
    },
    async signin(data) {
      const entry = get('SELECT * FROM profiles WHERE email=?',data.email);
      const valid = await passwordMatches(data.password,entry?.password_hash ?? await dummyHash);
      assert(entry && valid,'E-mail ou senha inválidos.',401);
      return newSession(entry.id);
    },
    signout(session) {
      if (session.access) run('DELETE FROM sessions WHERE token_hash=?',digest(session.access));
    },
    session(session) {
      if (!session.access) return null;
      const user = get('SELECT p.* FROM profiles p JOIN sessions s ON s.user_id=p.id WHERE s.token_hash=? AND s.expires>?',digest(session.access),time());
      return user ? publicUser(user) : null;
    },
    recover:authAvailable, verify:authAvailable,
    rate(key, limit) {
      const stamp = time();
      const row = runRate(key,stamp);
      assert(row.attempts <= limit,'Muitas tentativas. Aguarde alguns minutos e tente novamente.',429);
    },
    async updateProfile(user,data) {
      if (data.email !== user.email) assert(await passwordMatches(data.password,profile(user.id).password_hash),'Confirme a senha atual.',401);
      const conflict = get('SELECT 1 FROM profiles WHERE email=? AND id<>?',data.email,user.id);
      assert(!conflict,'Já existe uma conta com este e-mail.',409);
      run('UPDATE profiles SET name=?,email=?,preferences=? WHERE id=?',data.name,data.email,+data.preferences,user.id);
    },
    async changePassword(user,data) {
      assert(await passwordMatches(data.current,profile(user.id).password_hash),'Senha atual inválida.',401);
      const hash = await passwordHash(data.password);
      run('UPDATE profiles SET password_hash=? WHERE id=?',hash,user.id);
      run('DELETE FROM sessions WHERE user_id=?',user.id);
      return newSession(user.id);
    },
    async deleteAccount(user,data) {
      assert(user.role==='donor','Contas da equipe exigem revisão administrativa.',403);
      assert(await passwordMatches(data.password,profile(user.id).password_hash),'Senha atual inválida.',401);
      transaction(() => {
        run("UPDATE donations SET image_key=NULL,reason=NULL WHERE user_id=?",user.id);
        run("UPDATE donation_history SET note=NULL WHERE donation_id IN (SELECT id FROM donations WHERE user_id=?)",user.id);
        run("UPDATE reward_redemptions SET voucher=NULL WHERE user_id=?",user.id);
        run('DELETE FROM profiles WHERE id=?',user.id);
      });
    },
    dashboard(user, filters = {}) {
      const clauses = ['user_id=?'];
      const args = [user.id];
      if (Object.hasOwn(stages,filters.status)) { clauses.push('status=?'); args.push(filters.status); }
      if (filters.since) { clauses.push('created_at>=?'); args.push(filters.since); }
      const mine = get("SELECT count(*) AS total,coalesce(sum(quantity) FILTER(WHERE status='approved'),0) AS pieces, count(*) FILTER(WHERE status IN ('pending','received','reviewing')) AS pending,count(*) FILTER(WHERE status='approved') AS approved,coalesce(sum(awarded),0) AS earned FROM donations WHERE user_id=?",user.id);
      const months = all("SELECT substr(created_at,1,7) AS month,sum(quantity) AS pieces FROM donations WHERE user_id=? AND status='approved' GROUP BY 1 ORDER BY 1 DESC LIMIT 6",user.id).reverse();
      return {
        overview: { ...mine, balance: profile(user.id).points, redemptions:get('SELECT count(*) AS count FROM reward_redemptions WHERE user_id=?',user.id).count, months },
        donations: all('SELECT * FROM donations WHERE '+clauses.join(' AND ')+' ORDER BY created_at DESC LIMIT 25 OFFSET ?',...args,filters.offset??0),
        redemptions: all('SELECT * FROM reward_redemptions WHERE user_id=? ORDER BY created_at DESC LIMIT 25',user.id),
        ledger: all('SELECT * FROM points_ledger WHERE user_id=? ORDER BY id DESC LIMIT 35',user.id),
        unread: get('SELECT count(*) AS count FROM notifications WHERE user_id=? AND read_at IS NULL',user.id).count
      };
    },
    donation,
    donate(user,item,file) {
      return transaction(() => {
        const list = catalog();
        const point = list.points.find(row => row.id === item.point && row.active);
        assert(point,'Selecione um ponto de coleta disponível.',409);
        const campaign = item.campaign && list.campaigns.find(row => row.id === item.campaign && row.starts_at <= today() && today() <= row.ends_at);
        assert(!item.campaign || (campaign && (!campaign.point_id || campaign.point_id === point.id)),'Campanha indisponível para este ponto.',409);
        const existing = get('SELECT id FROM donations WHERE id=? AND user_id=?',item.id,user.id);
        if (existing) return existing.id;
        const imageKey = file ? user.id+'/donations/'+item.id : null;
        if (file) run('INSERT INTO private_images VALUES (?,?,?,?)',imageKey,user.id,file.type,file.bytes);
        run('INSERT INTO donations(id,user_id,protocol,category,condition,quantity,point,campaign,estimated,image_key,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',
          item.id,user.id,'MDB-'+token(6).toUpperCase(),item.category,item.condition,item.quantity,item.point,item.campaign,
          estimate(list,item),imageKey,now(),now());
        mark(item.id,user,'pending');
        notify(user.id,'Doação registrada','Confira o protocolo e as instruções para entrega.','/doacoes/'+item.id);
        return item.id;
      });
    },
    transition(user,id,target,reason,fields) {
      transaction(() => {
        const item = donation(id,user);
        assert(target==='cancelled' || !operation.isGrouped(id),'Use o portal de fiscalização para esta solicitação.',409);
        assert(transitions[item.status].includes(target),'Esta transição não está disponível.',409);
        if (target === 'cancelled') assert(item.user_id === user.id || staff(user.role),'Permissão insuficiente.',403);
        else {
          checkStaff(user);
          assert(item.user_id!==user.id,'Você não pode fiscalizar a própria doação.',403);
        }
        if (target === 'rejected') assert(reason.length>=3,'Informe o motivo da recusa.');
        const final = target==='approved' && fields ? fields : item;
        const corrected = final.category!==item.category || final.condition!==item.condition || final.quantity!==item.quantity;
        const awarded = target==='approved' ? (corrected ? estimate(catalog(true), final) : item.estimated) : 0;
        run('UPDATE donations SET status=?,reason=?,category=?,condition=?,quantity=?,awarded=?,updated_at=? WHERE id=?',
          target,reason||null,final.category,final.condition,final.quantity,awarded,now(),id);
        mark(id,user,target,reason);
        if (target==='approved') ledger(item.user_id,awarded,'donation',id);
        if (staff(user.role)) log(user,target,'donation',id,{ status:item.status },{ status:target, awarded });
        notify(item.user_id,'Doação '+stages[target].toLowerCase(), target==='approved' ? 'Crédito de '+awarded+' pontos.' : 'Seu acompanhamento foi atualizado.', '/doacoes/'+id);
      });
    },
    redeem(user,rewardId,requestId) {
      return transaction(() => {
        const existing = get('SELECT id FROM reward_redemptions WHERE user_id=? AND request_id=?',user.id,requestId);
        if (existing) return existing.id;
        const reward = get('SELECT r.* FROM rewards r JOIN partners p ON p.id=r.partner_id AND p.active=1 WHERE r.id=? AND r.active=1 AND r.stock>0 AND (r.expires_at IS NULL OR r.expires_at>=?)',rewardId,today());
        assert(reward,'Recompensa indisponível.',409);
        assert(profile(user.id).points>=reward.cost,'Saldo insuficiente para esse resgate.',409);
        const id = uid();
        run('UPDATE rewards SET stock=stock-1 WHERE id=?',rewardId);
        run('INSERT INTO reward_redemptions(id,user_id,reward_id,request_id,label,cost,protocol,created_at,voucher,expires_at) VALUES (?,?,?,?,?,?,?,?,?,?)',
          id,user.id,rewardId,requestId,reward.name,reward.cost,'RES-'+token(8).toUpperCase(),now(),'VCH-'+token(10).toUpperCase(),reward.expires_at);
        ledger(user.id,-reward.cost,'redemption',id);
        notify(user.id,'Voucher disponível','Consulte o código na carteira.','/carteira');
        return id;
      });
    },
    legacyWallet(user) {
      return all(`SELECT d.id,d.label,d.cost points,p.name location,r.description conditions,d.expires_at expires_on,
        d.used_at,d.created_at redeemed_at,1 legacy,
        CASE WHEN d.used_at IS NOT NULL THEN 'used' WHEN d.voucher IS NULL THEN 'pending' WHEN d.expires_at<? THEN 'expired' ELSE 'active' END status,
        CASE WHEN d.used_at IS NULL AND (d.expires_at IS NULL OR d.expires_at>=?) THEN d.voucher END code
        FROM reward_redemptions d JOIN rewards r ON r.id=d.reward_id LEFT JOIN partners p ON p.id=r.partner_id
        WHERE d.user_id=? ORDER BY d.created_at DESC,d.id LIMIT 100`,today(),today(),user.id);
    },
    legacyWalletVoucher(user,id) {
      const row=get('SELECT voucher code FROM reward_redemptions WHERE id=? AND user_id=? AND used_at IS NULL AND (expires_at IS NULL OR expires_at>=?)',id,user.id,today());
      assert(/^VCH-[A-F0-9]{20}$/.test(row?.code??''),'Voucher indisponível.',404);
      return row;
    },
    voucher(user,id,data) {
      checkAdmin(user);
      transaction(() => {
        const entry = get('SELECT * FROM reward_redemptions WHERE id=?',id);
        assert(entry && !entry.used_at,'Resgate indisponível.',409);
        if (data.use) {
          assert(entry.voucher && (!entry.expires_at || entry.expires_at>=today()),'Voucher ainda não emitido ou expirado.',409);
          run('UPDATE reward_redemptions SET used_at=? WHERE id=?',now(),id);
        } else {
          assert(!entry.voucher && data.code && !get('SELECT 1 FROM reward_redemptions WHERE voucher=?',data.code),'Código já emitido ou em uso.',409);
          run('UPDATE reward_redemptions SET voucher=?,expires_at=? WHERE id=?',data.code,data.expires,id);
          notify(entry.user_id,'Voucher disponível','Acesse seu histórico para consultar os dados do vale.','/conta#resgates');
        }
        log(user,data.use?'used':'issued','redemption',id,null,null);
      });
    },
    adminView(user,filter) {
      checkStaff(user);
      const criteria = [];
      const args = [];
      if (filter.protocol) { criteria.push('d.protocol=?'); args.push(filter.protocol); }
      if (filter.status in stages) { criteria.push('d.status=?'); args.push(filter.status); }
      const match = criteria.length ? ' WHERE '+criteria.join(' AND ') : '';
      const data = {
        donations: all('SELECT d.*,p.name AS donor FROM donations d LEFT JOIN profiles p ON p.id=d.user_id'+match+' ORDER BY d.created_at DESC LIMIT 25 OFFSET ?',...args,filter.offset??0).map(row=>{
          if(!enableV4)return row;
          const items=all('SELECT destination,quantity FROM v4_inspection_items WHERE donation_id=? UNION ALL SELECT destination,quantity FROM v4_donation_items WHERE donation_id=? AND NOT EXISTS(SELECT 1 FROM v4_inspections WHERE donation_id=?)',row.id,row.id,row.id);
          const pieces={};
          for(const item of items)pieces[item.destination]=(pieces[item.destination]??0)+item.quantity;
          const snapshot=get('SELECT 1 FROM v42_donation_rules WHERE donation_id=?',row.id);
          return {...row,condition:snapshot?null:row.condition,destination_pieces:pieces};
        }),
        overview: { ...get("SELECT count(*) AS total,count(*) FILTER(WHERE status IN ('pending','received','reviewing')) AS pending,count(*) FILTER(WHERE status='approved') AS approved,count(*) FILTER(WHERE status='rejected') AS rejected,coalesce(sum(quantity) FILTER(WHERE status='approved'),0) AS pieces,coalesce(sum(awarded),0) AS credits FROM donations"),
          ...get('SELECT count(*) AS rewards,count(voucher) AS issued,coalesce(sum(cost),0) AS spent FROM reward_redemptions'),
          users:get('SELECT count(*) AS n FROM profiles').n,
          months:all("SELECT substr(created_at,1,7) AS month,sum(quantity) AS pieces FROM donations WHERE status='approved' GROUP BY 1 ORDER BY 1 DESC LIMIT 6").reverse()
        }
      };
      if (admin(user.role)) {
        data.catalog = catalog(true);
        data.redemptions = all('SELECT r.*,p.name AS donor FROM reward_redemptions r LEFT JOIN profiles p ON p.id=r.user_id ORDER BY r.created_at DESC LIMIT 40');
        data.audit = all('SELECT action,entity,entity_id,created_at FROM audit_log ORDER BY id DESC LIMIT 40');
      }
      if (user.role==='superadmin') data.users = all('SELECT id,name,email,role FROM profiles ORDER BY created_at DESC LIMIT 50');
      return data;
    },
    saveAdmin(user,collection,payload) {
      checkAdmin(user);
      transaction(() => {
        const table=tables[collection];
        assert(table,'Catálogo inválido.');
        const previous=get('SELECT * FROM '+table+' WHERE id=?',payload.id);
        if (collection==='rewards' && payload.active) assert(get('SELECT 1 FROM partners WHERE id=? AND active=1',payload.partner_id),'Ative o parceiro antes da recompensa.');
        try { upsert(table,payload); }
        catch (error) {
          if (String(error.message).includes('constraint')) throw new AppError('Confira os campos e os registros associados.');
          throw error;
        }
        log(user,'saved',collection,payload.id,previous??null,payload);
        if (collection==='campaigns' && payload.active && !previous?.active) {
          for (const profile of all('SELECT id FROM profiles WHERE preferences=1')) notify(profile.id,'Nova campanha',payload.name,'/campanhas');
        }
      });
    },
    setRole(user,id,role) {
      assert(user.role==='superadmin' && user.id!==id && Object.hasOwn(roles,role),'Permissão insuficiente.',403);
      const previous=profile(id);
      assert(previous,'Usuário não encontrado.',404);
      transaction(() => {
        run('UPDATE profiles SET role=? WHERE id=?',role,id);
        log(user,'role','profile',id,{ role:previous.role },{ role });
      });
    },
    notifications(user) {
      return all('SELECT * FROM notifications WHERE user_id=? ORDER BY created_at DESC LIMIT 50',user.id);
    },
    markRead(user,id) {
      if (id) run('UPDATE notifications SET read_at=? WHERE user_id=? AND id=?',now(),user.id,id);
      else run('UPDATE notifications SET read_at=? WHERE user_id=? AND read_at IS NULL',now(),user.id);
    },
    setAvatar(user,file) {
      const key=user.id+'/avatar';
      transaction(() => {
        run('INSERT INTO private_images VALUES (?,?,?,?) ON CONFLICT(key) DO UPDATE SET mime=excluded.mime,content=excluded.content',key,user.id,file.type,file.bytes);
        run('UPDATE profiles SET avatar_key=? WHERE id=?',key,user.id);
      });
    },
    image(user,key) {
      const file=get('SELECT * FROM private_images WHERE key=? AND (user_id=? OR ?=1)',key,user.id,+staff(user.role));
      assert(file,'Imagem não encontrada.',404);
      return { bytes:Buffer.from(file.content),type:file.mime };
    },
    async bootstrap(name,email,password) {
      const hash=await passwordHash(password);
      const result=run("INSERT INTO profiles(id,email,name,password_hash,role,terms_at,created_at) VALUES (?,?,?,?,'superadmin',?,?) ON CONFLICT DO NOTHING",
        uid(),email,name,hash,now(),now());
      assert(result.changes,'Já existe uma conta com este e-mail.',409);
    }
  };

  function runRate(key,stamp) {
    run('DELETE FROM rate_limits WHERE expires<=?',stamp);
    return get('INSERT INTO rate_limits VALUES (?,1,?) ON CONFLICT(key) DO UPDATE SET attempts=attempts+1 RETURNING attempts',key,stamp+900);
  }
}

