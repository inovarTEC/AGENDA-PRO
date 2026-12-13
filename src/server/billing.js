'use server';
import { randomUUID } from 'node:crypto';
import { redirect } from 'next/navigation';
import { q } from './db';
import { requireUser } from './user';
import { PLAN, CYCLES } from './planos';
import { oneOf } from './valid';
import { createSubscription, cancelPreapproval } from './mp-core';
import { back } from './nav';

const PL = '/painel/plano';

export async function subscribe(f) {
  const u = await requireUser(), cycle = oneOf(f, 'cycle', Object.keys(CYCLES), '');
  if (!cycle) back(PL, 'erro');
  // O Mercado Pago pede o e-mail da conta de quem vai pagar (pode ser diferente do e-mail de login).
  const payer = String(f.get('payer_email') || u.email).trim().toLowerCase().slice(0, 200);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payer)) back(PL, 'email');
  const [s] = await q("select 1 as x from subscriptions where user_id=$1 and status='authorized'", [u.id]);
  if (s) back(PL, 'ja-assina'); // evita cobrar duas vezes: cancele a atual antes de trocar de ciclo
  let link;
  try {
    ({ link } = await createSubscription({
      reason: `${PLAN.nome} (${cycle})`, payer, ref: `${u.id}|${cycle}`, months: CYCLES[cycle], amount: PLAN.preco[cycle],
      backUrl: `${process.env.APP_URL}${PL}?m=retorno`, notifyUrl: `${process.env.APP_URL}/api/webhooks/mercadopago`, key: randomUUID(),
    }));
  } catch (e) { console.error('assinatura', e); back(PL, 'erro'); }
  redirect(link);
}

export async function cancelSubscription() {
  const u = await requireUser();
  const [s] = await q("select mp_id from subscriptions where user_id=$1 and status='authorized'", [u.id]);
  if (!s) back(PL);
  try { await cancelPreapproval(s.mp_id); } catch (e) { console.error('cancelar', e); back(PL, 'erro-cancelar'); }
  await q("update subscriptions set status='cancelled', updated_at=now() where user_id=$1", [u.id]);
  back(PL, 'cancelado');
}
