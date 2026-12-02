import { createHash, randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { categories, conditions, rewards } from '../rules.mjs';
const derive = promisify(scrypt);

export class AppError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}
export function assert(test, message, status) {
  if (!test) throw new AppError(message, status);
}
export const text = (value, max = 200) => typeof value === 'string' ? value.trim().slice(0, max) : '';
export const now = () => new Date().toISOString();
export const today = () => now().slice(0, 10);
export const uid = randomUUID;
export const token = (length = 32) => randomBytes(length).toString('hex');
export const digest = value => createHash('sha256').update(value).digest('hex');
export const identifier = value => typeof value === 'string' && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);
export const staff = role => ['operator', 'admin', 'superadmin'].includes(role);
export const admin = role => ['admin', 'superadmin'].includes(role);
export const roles = { donor: 'Doador', operator: 'Operador', admin: 'Administrador', superadmin: 'Superadministrador' };
export const stages = { pending: 'Aguardando entrega', received: 'Recebida', reviewing: 'Em análise', approved: 'Aprovada', rejected: 'Recusada', cancelled: 'Cancelada' };
export const transitions = { pending: ['received','cancelled'], received: ['reviewing','approved','rejected'], reviewing: ['approved','rejected'], approved: [], rejected: [], cancelled: [] };
export const categorySeed = Object.entries(categories).map(([id, row]) => ({
  id, label: row.label, image: row.image, active: true, rates: Object.fromEntries(conditions.map((condition, i) => [condition, row.points[i]]))
}));
export const rewardSeed = Object.entries(rewards).map(([amount, cost]) => ({
  id: 'vale-' + amount, name: 'Vale-presente de R$ ' + amount, amount: +amount, cost, stock: 0, active: false,
  description: 'Emissão depende de disponibilidade e autorização.'
}));
export const historicalPoint = {
  id: 'etec-antonio-furlan', name: 'Etec Antônio Furlan', city: 'Barueri', state: 'SP',
  instructions: 'Local utilizado na edição original do projeto. Disponibilidade atual ainda não confirmada.', active: false
};

export function nameField(value) {
  const name = text(value, 101);
  assert(name.length >= 2 && name.length <= 100, 'Informe um nome de 2 a 100 caracteres.');
  return name;
}
export function emailField(value) {
  const email = text(value, 255).toLowerCase();
  assert(email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email), 'Informe um e-mail válido.');
  return email;
}
export function passwordField(value) {
  assert(typeof value === 'string' && value.length >= 10 && value.length <= 128, 'Use uma senha de 10 a 128 caracteres.');
  return value;
}
export async function passwordHash(value, salt = token(16)) {
  return salt + ':' + (await derive(value, salt, 64)).toString('hex');
}
export async function passwordMatches(value, stored) {
  if (typeof value !== 'string' || value.length > 128 || !/^[\da-f]{32}:[\da-f]{128}$/.test(stored ?? '')) return false;
  const check = await passwordHash(value, stored.slice(0, 32));
  return timingSafeEqual(Buffer.from(check), Buffer.from(stored));
}
export function donationInput(data) {
  const category = text(data.category, 80);
  const condition = text(data.condition, 20);
  const quantity = Number(data.quantity);
  const point = text(data.point, 80);
  assert(category && conditions.includes(condition), 'Selecione a categoria e o estado das peças.');
  assert(Number.isInteger(quantity) && quantity >= 1 && quantity <= 30, 'Informe de 1 a 30 peças.');
  return { category, condition, quantity, point, campaign: text(data.campaign, 80) || null };
}
export function estimate(catalog, item) {
  const rate = catalog.categories.find(row => row.id === item.category)?.rates[item.condition];
  assert(Number.isInteger(rate), 'Pontuação indisponível para essa categoria.');
  return rate * item.quantity;
}
export function progress(total) {
  const levels = [[0,'Doador iniciante'],[100,'Amigo da solidariedade'],[350,'Agente de transformação'],[750,'Embaixador do bem'],[1500,'Herói da solidariedade']];
  const index = Math.max(0, levels.findLastIndex(([threshold]) => total >= threshold));
  const next = levels[index + 1];
  return { label: levels[index][1], total, next: next?.[1], target: next?.[0] ?? levels[index][0] };
}
export function imageFile(bytes) {
  const png = bytes.length >= 33 && bytes.subarray(0,8).toString('hex') === '89504e470d0a1a0a'
    && bytes.readUInt32BE(8) === 13 && bytes.subarray(12,16).toString() === 'IHDR'
    && bytes.readUInt32BE(16) > 0 && bytes.readUInt32BE(16) <= 4096
    && bytes.readUInt32BE(20) > 0 && bytes.readUInt32BE(20) <= 4096 && bytes.subarray(-8,-4).toString() === 'IEND';
  const jpeg = bytes.length >= 32 && bytes.subarray(0,3).toString('hex') === 'ffd8ff' && bytes.subarray(-2).toString('hex') === 'ffd9';
  assert(png || jpeg, 'Envie uma imagem JPEG ou PNG válida.');
  return { bytes, type: png ? 'image/png' : 'image/jpeg' };
}
export const documents = {
  categorias: { title: 'Categorias e pontuação', collection: 'categories', fields: [
    ['label','Nome'], ...conditions.map(condition => [condition, condition + ' · pontos por peça','number']), ['active','Disponível','checkbox']
  ]},
  locais: { title: 'Pontos de coleta', collection: 'points', fields: [
    ['name','Nome'], ['address','Endereço'], ['city','Cidade'], ['state','UF'], ['cep','CEP'], ['hours','Horário'],
    ['contact','Contato'], ['instructions','Instruções','textarea'], ['active','Disponível','checkbox']
  ]},
  campanhas: { title: 'Campanhas', collection: 'campaigns', fields: [
    ['name','Nome'], ['description','Descrição','textarea'], ['target','Meta em peças','number'], ['starts_at','Início','date'],
    ['ends_at','Fim','date'], ['point_id','Ponto de coleta','point'], ['priority_category','Categoria prioritária','category'], ['active','Publicada','checkbox']
  ]},
  recompensas: { title: 'Recompensas', collection: 'rewards', fields: [
    ['name','Nome'], ['description','Descrição','textarea'], ['amount','Valor em R$','number'], ['cost','Custo em pontos','number'],
    ['stock','Estoque','number'], ['expires_at','Disponível até','date'], ['partner_id','Parceiro emissor','partner'], ['active','Disponível para resgate','checkbox']
  ]},
  parceiros: { title: 'Parceiros', collection: 'partners', fields: [
    ['name','Nome'], ['description','Descrição','textarea'], ['website','Site','url'], ['active','Publicado','checkbox']
  ]}
};
export function adminInput(kind, data) {
  const definition = documents[kind];
  assert(definition, 'Seção administrativa desconhecida.', 404);
  const payload = { id: text(data.id,80) || uid() };
  for (const [key,,type] of definition.fields) {
    if (type === 'number') {
      const number = Number(data[key]);
      assert(data[key] !== '' && Number.isInteger(number) && number >= 0 && number <= 1_000_000, 'Confira os valores numéricos.');
      payload[key] = number;
    } else if (type === 'checkbox') {
      payload[key] = data[key] === '1';
    } else {
      payload[key] = text(data[key], type === 'textarea' ? 1200 : 254) || null;
      if (type === 'date' && payload[key]) {
        const date = payload[key];
        assert(/^\d{4}-\d{2}-\d{2}$/.test(date) && new Date(date).toJSON()?.slice(0,10) === date, 'Informe datas válidas.');
      }
      if (type === 'url' && payload[key]) assert(URL.canParse(payload[key]) && new URL(payload[key]).protocol === 'https:', 'Informe um site HTTPS.');
    }
  }
  nameField(payload.name ?? payload.label);
  if (kind === 'categorias') {
    payload.rates = Object.fromEntries(conditions.map(condition => [condition,payload[condition]]));
    for (const condition of conditions) delete payload[condition];
  }
  if (kind === 'locais') {
    assert(payload.city && /^[A-Za-z]{2}$/.test(payload.state ?? ''), 'Informe a cidade e a UF.');
    payload.state = payload.state.toUpperCase();
    if (payload.cep) assert(/^\d{5}-?\d{3}$/.test(payload.cep), 'Informe um CEP válido.');
  }
  if (kind === 'campanhas') assert(payload.description && payload.target > 0 && payload.starts_at && payload.ends_at >= payload.starts_at, 'Informe descrição, meta e período da campanha.');
  if (kind === 'recompensas') {
    assert(payload.cost > 0, 'O custo em pontos deve ser maior que zero.');
    assert(!payload.active || payload.partner_id, 'Associe um parceiro emissor antes de ativar o resgate.');
  }
  return payload;
}

