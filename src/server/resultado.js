import { q } from './db';
import { addMonths } from '@/lib/format';

export const CATEGORIES = ['Material', 'Ferramenta', 'Alimentação', 'Transporte', 'Marketing', 'Aluguel', 'Outros'];
const cents = (v) => Math.round(Number(v) * 100);

// Período [from, to) em datas aaaa-mm-dd. kind: 'mes' (key aaaa-mm) ou 'ano' (key aaaa).
export const periodRange = (kind, key) => (kind === 'ano' ? { from: `${key}-01-01`, to: `${Number(key) + 1}-01-01` } : { from: `${key}-01`, to: `${addMonths(key, 1)}-01` });

const PAID_IN = "(p.paid_at at time zone $2)::date >= $3::date and (p.paid_at at time zone $2)::date < $4::date";

// Ganhos = pagamentos recebidos (sinal e restante, na data em que entraram) + ganhos lançados.
// Gastos = gastos lançados + materiais dos atendimentos concluídos. Valores em centavos.
export async function summary(userId, tz, from, to) {
  const [pay] = await q(`select coalesce(sum(p.amount),0) as v from payments p where p.user_id=$1 and p.status='aprovado' and ${PAID_IN}`, [userId, tz, from, to]);
  const [man] = await q("select coalesce(sum(amount),0) as v from entries where user_id=$1 and kind='ganho' and on_date >= $2::date and on_date < $3::date", [userId, from, to]);
  const spent = await q("select category, coalesce(sum(amount),0) as v from entries where user_id=$1 and kind='gasto' and on_date >= $2::date and on_date < $3::date group by category", [userId, from, to]);
  const [mat] = await q(`select coalesce(sum(i.amount),0) as v from appointment_items i join appointments a on a.id=i.appointment_id
    where i.user_id=$1 and i.kind='material' and a.status='atendido' and a.starts_at >= $2::date and a.starts_at < $3::date`, [userId, from, to]);
  const byCat = new Map(spent.map((r) => [r.category || 'Outros', cents(r.v)]));
  if (cents(mat.v)) byCat.set('Material', (byCat.get('Material') ?? 0) + cents(mat.v));
  const spend = [...byCat.entries()].sort((a, b) => b[1] - a[1]), spendTotal = spend.reduce((a, [, v]) => a + v, 0);
  const earn = cents(pay.v) + cents(man.v), profit = earn - spendTotal;
  const [ind] = await q(`select count(*) filter (where status='cancelado')::int as cancelled, count(*) filter (where status='cancelado' and cancelled_by='cliente')::int as by_client, count(*) filter (where status='nao')::int as noshow,
      coalesce(sum((select sum(x.amount) from payments x where x.appointment_id=a.id and x.kind='sinal' and x.status='aprovado')) filter (where a.status='nao'),0) as retained,
      coalesce(sum((select sum(x.amount) from payments x where x.appointment_id=a.id and x.status='aprovado' and (x.kind='sinal' or x.method='mercadopago'))) filter (where a.status in ('cancelado','conflito')),0) as to_return
    from appointments a where a.user_id=$1 and a.starts_at >= $2::date and a.starts_at < $3::date`, [userId, from, to]);
  return { cancelled: ind.cancelled, byClient: ind.by_client, noshow: ind.noshow, retained: cents(ind.retained), toReturn: cents(ind.to_return), earn, earnPay: cents(pay.v), earnManual: cents(man.v), spend, spendTotal, profit, margin: earn > 0 ? Math.round((profit / earn) * 100) : null, ...(await receivable(userId)) };
}

// A receber: atendimentos concluídos e ainda não pagos por inteiro.
export async function receivable(userId) {
  const [r] = await q(`select count(*)::int as n, coalesce(sum(greatest(a.amount - coalesce((select sum(x.amount) from payments x where x.appointment_id=a.id and x.status='aprovado'),0), 0)),0) as v
    from appointments a where a.user_id=$1 and a.status='atendido' and a.paid_on is null`, [userId]);
  return { receivable: cents(r.v), receivableN: r.n };
}

export const paymentsIn = (userId, tz, from, to) => q(`select p.id, p.kind, p.amount, p.method, to_char(p.paid_at at time zone $2, 'YYYY-MM-DD') as day, c.name,
    coalesce((select string_agg(i.description, ' + ' order by i.id) from appointment_items i where i.appointment_id=a.id and i.kind='servico'),'') as services
  from payments p join appointments a on a.id=p.appointment_id join clients c on c.id=a.client_id
  where p.user_id=$1 and p.status='aprovado' and ${PAID_IN} order by p.paid_at`, [userId, tz, from, to]);

export const entriesIn = (userId, from, to) => q("select id, kind, description, amount, to_char(on_date,'YYYY-MM-DD') as day, category, part, parts, group_key from entries where user_id=$1 and on_date >= $2::date and on_date < $3::date order by on_date, id", [userId, from, to]);

export const materialsIn = (userId, from, to) => q(`select i.id, i.description, i.amount, to_char(a.starts_at,'YYYY-MM-DD') as day, c.name
  from appointment_items i join appointments a on a.id=i.appointment_id join clients c on c.id=a.client_id
  where i.user_id=$1 and i.kind='material' and a.status='atendido' and a.starts_at >= $2::date and a.starts_at < $3::date order by a.starts_at`, [userId, from, to]);
