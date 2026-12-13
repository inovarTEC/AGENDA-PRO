import { currentUser } from '@/server/auth';
import { q } from '@/server/db';
import { nowIn } from '@/server/agenda-core';
import { periodRange, entriesIn, paymentsIn, materialsIn } from '@/server/resultado';
import { validMonth } from '@/lib/format';

export const dynamic = 'force-dynamic';

// Células que começam com = + - @ viram texto (evita fórmula executada ao abrir no Excel).
const cell = (v) => { const s = String(v ?? '').replace(/[\r\n]+/g, ' '); return `"${(/^[=+\-@\t]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`; };
const br = (v) => Number(v).toFixed(2).replace('.', ',');

export async function GET(req) {
  const u = await currentUser();
  if (!u) return new Response('Faça login.', { status: 401 });
  const [p] = await q('select tz from profiles where user_id=$1', [u.id]);
  const sp = new URL(req.url).searchParams, tz = p?.tz ?? 'America/Sao_Paulo', today = nowIn(tz).day, year = sp.get('p') === 'ano';
  const m = validMonth(sp.get('mes')) ? sp.get('mes') : today.slice(0, 7), y = /^\d{4}$/.test(sp.get('y') ?? '') ? sp.get('y') : today.slice(0, 4);
  const { from, to } = periodRange(year ? 'ano' : 'mes', year ? y : m);
  const [pays, entries, mats] = await Promise.all([paymentsIn(u.id, tz, from, to), entriesIn(u.id, from, to), materialsIn(u.id, from, to)]);
  const rows = [['Data', 'Tipo', 'Descrição', 'Categoria', 'Valor (R$)'],
    ...pays.map((x) => [x.day, 'Ganho', `${x.name} - ${x.kind} (${x.method})`, 'Atendimento', br(x.amount)]),
    ...entries.map((e) => [e.day, e.kind === 'ganho' ? 'Ganho' : 'Gasto', e.description + (e.parts > 1 ? ` (${e.part}/${e.parts})` : ''), e.category, br(e.kind === 'ganho' ? e.amount : -e.amount)]),
    ...mats.map((x) => [x.day, 'Gasto', `${x.description} (${x.name})`, 'Material', br(-x.amount)])].sort((a, b) => (a[0] === 'Data' ? -1 : b[0] === 'Data' ? 1 : a[0].localeCompare(b[0])));
  return new Response('\ufeff' + rows.map((r) => r.map(cell).join(';')).join('\r\n'), { headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="agenda-pro-${year ? y : m}.csv"` } });
}
