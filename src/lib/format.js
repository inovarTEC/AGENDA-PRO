export const MAX_MONEY = 10000000;
export const brl = (v) => (Number(v) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
export const DOW = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
export const DOW_SHORT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
// 'aaaa-mm-dd' -> 'dd/mm/aaaa'
export const dmy = (v) => {
  const m = String(v ?? '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : '';
};
export const weekday = (day) => new Date(`${day}T12:00:00Z`).getUTCDay();
export const dayLabel = (day) => `${DOW_SHORT[weekday(day)]}, ${dmy(day).slice(0, 5)}`;
export const hhmm = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
// 'HH:MM' -> minutos desde 00:00 (NaN se inválido)
export function parseHm(s) {
  const m = String(s ?? '').match(/^(\d{2}):(\d{2})$/);
  if (!m) return NaN;
  const h = Number(m[1]), mi = Number(m[2]);
  return h > 24 || mi > 59 || (h === 24 && mi !== 0) ? NaN : h * 60 + mi;
}
export const onlyDigits = (s) => String(s ?? '').replace(/\D/g, '');
export const waLink = (phone, text) => {
  const d = onlyDigits(phone), n = d && d.length <= 11 ? `55${d}` : d;
  return `https://wa.me/${n}?text=${encodeURIComponent(text)}`;
};
export const slugify = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/g, '');
export const money2 = (v) => Number(v).toFixed(2).replace('.', ',');
export const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
export const monthName = (m) => `${MESES[Number(m.slice(5, 7)) - 1]} de ${m.slice(0, 4)}`;
export const validMonth = (v) => /^\d{4}-(0[1-9]|1[0-2])$/.test(String(v ?? ''));
export const addMonths = (m, n) => new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)) - 1 + n, 1)).toISOString().slice(0, 7);
export const daysInMonth = (m) => new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)), 0)).getUTCDate();
// Segunda-feira da semana do dia informado.
export function mondayOf(day) {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}
export const plusDays = (day, n) => { const d = new Date(`${day}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
export const validDate = (s) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(s))) return false;
  const d = new Date(`${s}T12:00:00Z`);
  return !Number.isNaN(+d) && d.toISOString().slice(0, 10) === s;
};
// Nome da forma de pagamento mostrada ao profissional e ao cliente.
export const METHOD_LABEL = { mercadopago: 'Mercado Pago (Pix ou cartão)', pix: 'Pix', cartao: 'Cartão', dinheiro: 'Dinheiro' };
export const methodLabel = (m) => METHOD_LABEL[m] ?? m;
