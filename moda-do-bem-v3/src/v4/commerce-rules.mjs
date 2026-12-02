import { assert } from '../domain.mjs';
export const businessZone='America/Sao_Paulo';
const format=new Intl.DateTimeFormat('en-CA',{timeZone:businessZone,year:'numeric',month:'2-digit',day:'2-digit'});
export const businessDay=(date=new Date())=>format.format(date);
export const plusDays=(date,count)=>{
  const time=new Date(date+'T00:00:00.000Z');
  time.setUTCDate(time.getUTCDate()+count);
  return time.toISOString().slice(0,10);
};
export function dateInput(date,message='Informe uma data válida.') {
  assert(typeof date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(date)&&new Date(date).toJSON()?.slice(0,10)===date,message);
  return date;
}
export const cash=cents=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format((cents??0)/100);
export function invoiceStatus(row,today=businessDay()) {
  if(row.paid_cents>=row.net_cents)return 'Quitada';
  if(row.due_on<today)return 'Vencida';
  return row.paid_cents>0?'Pagamento parcial':'Aberta';
}
