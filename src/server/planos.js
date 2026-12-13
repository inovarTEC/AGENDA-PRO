import { redirect } from 'next/navigation';
import { q } from './db';
import { nowIn } from './agenda-core';

// Valores e limites do produto: troque aqui. Os preços valem para novas assinaturas.
export const PLAN = { nome: 'Agenda Pro', trialDays: 7, preco: { mensal: 29.9, anual: 299 } };
export const CYCLES = { mensal: 1, anual: 12 };
// Limites do plano grátis (e depois do teste, se não assinar). Quem já passou do limite mantém o que tem; só não cria mais.
export const FREE = { services: 3, checklists: 2, appointments: 10 };
export const LIMIT_TEXT = {
  services: `${FREE.services} serviços`, checklists: `${FREE.checklists} checklists`, appointments: `${FREE.appointments} atendimentos por mês`,
};
const GRACE = '7 days'; // tolerância para o Mercado Pago tentar de novo uma cobrança que falhou

export async function access(userId) {
  const [r] = await q(`select u.trial_ends_at, (u.trial_ends_at > now()) as trial, s.cycle, s.status, s.paid_until,
      (s.paid_until is not null and s.paid_until + (case when s.status = 'authorized' then $2::interval else interval '0' end) > now()) as paid
    from users u left join subscriptions s on s.user_id = u.id where u.id = $1`, [userId, GRACE]);
  const trial = !!r?.trial, paid = !!r?.paid;
  return {
    trial, trialEnds: r?.trial_ends_at ?? null, trialDays: trial ? Math.max(1, Math.ceil((new Date(r.trial_ends_at) - Date.now()) / 86400000)) : 0,
    paid, cycle: paid ? r.cycle : null, status: r?.status ?? null, paidUntil: r?.paid_until ?? null, active: trial || paid,
  };
}

// Itens já cadastrados. Atendimentos contam no mês (aaaa-mm) do dia do atendimento.
export async function usage(userId, month) {
  const [r] = await q(`select (select count(*)::int from services where user_id=$1) as services,
      (select count(*)::int from checklists where user_id=$1) as checklists,
      (select count(*)::int from appointments where user_id=$1 and to_char(starts_at,'YYYY-MM')=$2
         and (status in ('agendado','andamento','atendido','nao','conflito') or (status='aguardando' and hold_expires_at > now()))) as appointments`, [userId, month]);
  return r;
}

export async function canAdd(userId, resource, { month = '', extra = 1 } = {}) {
  if ((await access(userId)).active) return true;
  return (await usage(userId, month))[resource] + extra <= FREE[resource];
}
// Nas ações do painel: acima do limite do plano grátis, leva para a página de planos.
export async function enforce(userId, resource, opts) {
  if (!(await canAdd(userId, resource, opts))) redirect(`/painel/plano?limite=${resource}`);
}
export const monthNow = (tz) => nowIn(tz).day.slice(0, 7);
