// Validação de entrada usada por todas as ações do servidor. Nunca confiar no navegador.
import { MAX_MONEY, validDate } from '@/lib/format';

export const text = (f, k, n = 80) => String(f.get(k) ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n);
export const id = (f, k = 'id') => { const v = Math.trunc(Number(f.get(k))); return v > 0 && v < 9e15 ? v : 0; };
export const int = (f, k, min, max, dflt = min) => {
  const raw = f.get(k);
  if (raw === null || raw === '') return dflt;
  const v = Math.trunc(Number(raw));
  return Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : dflt;
};
// Valor em reais: aceita "1.234,56" ou "1234.56". Retorna NaN se inválido ou acima do teto.
export function money(f, k, { allowZero = false } = {}) {
  let s = String(f.get(k) ?? '').trim();
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  const v = Math.round(Number(s) * 100) / 100;
  if (!Number.isFinite(v) || v > MAX_MONEY || v < 0 || (!allowZero && v === 0)) return NaN;
  return v;
}
export const ok = (v) => Number.isFinite(v);
export const oneOf = (f, k, list, dflt) => { const v = text(f, k); return list.includes(v) ? v : dflt; };
// Data aaaa-mm-dd real entre 1990 e 2100; com noFuture recusa datas depois de today.
export function date(f, k, { noFuture = false, today = '' } = {}) {
  const d = text(f, k, 10);
  if (!validDate(d) || d < '1990-01-01' || d > '2100-12-31') return null;
  return noFuture && d > today ? null : d;
}
// Divide um total em n parcelas sem perder centavos (300/3 = 100+100+100; 100/3 = 33,34+33,33+33,33).
export function split(total, n) {
  const c = Math.round(total * 100), base = Math.floor(c / n), rest = c - base * n;
  return Array.from({ length: n }, (_, i) => (base + (i < rest ? 1 : 0)) / 100);
}
// Mesma data em meses seguintes (31/01 + 1 mês = 28/02 ou 29/02).
export function plusMonths(d, n) {
  const [y, m, day] = d.split('-').map(Number), last = new Date(Date.UTC(y, m - 1 + n + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + n, Math.min(day, last))).toISOString().slice(0, 10);
}
export const groupKey = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
