import { conditions } from '../../rules.mjs';
import { assert, text } from '../domain.mjs';

export const destinations = { social: 'Doação social', recycling: 'Reciclagem' };
export const conservation = [...conditions, 'Inadequado para uso'];
export const maxPieces = 30;
export const minReason = 3;
export const maxGroups = 12;

export function parseGroups(form) {
  return Array.from({ length: maxGroups }, (_, index) => ({
    category: form['category_' + index],
    condition: form['condition_' + index],
    destination: form['destination_' + index],
    quantity: form['quantity_' + index]
  })).filter(item => item.category || item.quantity);
}
export function parseReview(form, count) {
  return Array.from({ length: count }, (_, index) => ({
    category: form['category_' + index],
    condition: form['condition_' + index],
    destination: form['destination_' + index],
    quantity: form['quantity_' + index],
    split_quantity: form['split_' + index],
    reason: form['reason_' + index]
  }));
}
export function groupInput(item, allowZero = false, destinationOnly = false) {
  const category = text(item?.category, 80);
  const condition = destinationOnly?'':text(item?.condition, 24);
  const destination = text(item?.destination, 15);
  const quantity = Number(item?.quantity);
  assert(Number.isSafeInteger(quantity) && quantity >= (allowZero ? 0 : 1) && quantity <= maxPieces &&
    item?.quantity !== '' && item?.quantity !== null, 'Informe uma quantidade válida.');
  assert(category && Object.hasOwn(destinations, destination) && (destinationOnly||conservation.includes(condition)), 'Confira categoria, conservação e destinação.');
  assert(destinationOnly || destination === 'recycling' || conditions.includes(condition), 'Peças inadequadas para uso devem ser avaliadas para reciclagem.');
  return { category, condition, destination, quantity };
}
export function normalizeGroups(groups, limit, destinationOnly=false) {
  assert(Array.isArray(groups) && groups.length > 0 && groups.length <= maxGroups, 'Inclua de 1 a 12 grupos de roupas.');
  const grouped = new Map();
  for (const item of groups) {
    const group = groupInput(item,false,destinationOnly);
    const key = JSON.stringify([group.category, group.condition, group.destination]);
    if (grouped.has(key)) grouped.get(key).quantity += group.quantity;
    else grouped.set(key, group);
  }
  const result = [...grouped.values()];
  assert(result.reduce((sum, item) => sum + item.quantity, 0) <= limit, 'Este ponto aceita até '+limit+' peças por solicitação.');
  return result;
}
export function codeInput(value, prefix) {
  const code = text(value, 32).toUpperCase();
  const format = prefix === 'MDB' ? /^MDB-[A-F\d]{12,20}$/ : /^VCH-[A-F\d]{20}$/;
  assert(format.test(code), 'Informe um código válido.');
  return code;
}
export function whole(value, min, max, message) {
  const raw = String(value ?? '');
  const n = Number(raw);
  assert(/^\d+$/.test(raw) && Number.isSafeInteger(n) && n >= min && n <= max, message);
  return n;
}
export function requiredText(value, max, message) {
  const result = text(value,max);
  assert(result.length >= 3,message);
  return result;
}
export function money(value) {
  const match = /^(\d{1,7})(?:[,.](\d{1,2}))?$/.exec(String(value ?? ''));
  assert(match,'Informe um valor monetário válido.');
  return Number(match[1])*100 + Number((match[2] ?? '').padEnd(2,'0'));
}
