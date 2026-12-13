import { q } from './db';
import { CYCLES } from './planos';
import { findSubscriptions } from './mp-core';

// Grava o estado de uma assinatura vinda do Mercado Pago (o corpo do aviso nunca é usado: sempre a consulta direta).
export async function applySubscription(s) {
  const [uid, cycle] = String(s?.external_reference ?? '').split('|');
  if (!/^\d{1,15}$/.test(uid) || !CYCLES[cycle] || !s.id) return false;
  const next = s.status === 'authorized' && s.next_payment_date ? new Date(s.next_payment_date) : null;
  await q(`insert into subscriptions (user_id, cycle, mp_id, status, paid_until) select id, $2::text, $3::text, $4::text, $5::timestamptz from users where id = $1::bigint
    on conflict (user_id) do update set cycle=$2, mp_id=$3, status=$4, updated_at=now(),
      paid_until = case when $5::timestamptz is null then subscriptions.paid_until when subscriptions.mp_id=$3 then greatest($5::timestamptz, subscriptions.paid_until) else $5::timestamptz end`,
  [uid, cycle, String(s.id), String(s.status), next && !Number.isNaN(+next) ? next.toISOString() : null]);
  return true;
}

// Procura as assinaturas do usuário no Mercado Pago (quando o aviso automático ainda não chegou). A mais recente vale.
export async function syncSubscription(userId) {
  const all = [];
  for (const cycle of Object.keys(CYCLES)) all.push(...(await findSubscriptions(`${userId}|${cycle}`)));
  all.sort((a, b) => new Date(a.date_created) - new Date(b.date_created));
  for (const s of all) await applySubscription(s);
  return all.length;
}
