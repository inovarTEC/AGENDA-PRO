'use server';
import { q } from './db';
import { slots, reserve, abandon } from './agenda';
import { BookError, HOLD_MIN } from './agenda-core';
import { sellerToken } from './mp';
import { createPreference } from './mp-core';
import { tooMany } from './limit';
import { onlyDigits } from '@/lib/format';
import { canAdd } from './planos';

const fail = (message) => ({ ok: false, message });
const clean = (v, n) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);

async function load(slug) {
  const [p] = await q('select p.*, exists (select 1 from mp_accounts m where m.user_id=p.user_id) as mp from profiles p where p.slug=$1', [clean(slug, 40)]);
  return p;
}
const ids = (v) => (Array.isArray(v) ? v.slice(0, 20).map(Number) : []);

// Horários livres para o dia e os serviços escolhidos (público, só leitura).
export async function listSlots(slug, day, serviceIds) {
  try {
    const p = await load(slug);
    if (!p || !p.mp) return fail('Agenda indisponível.');
    if (!(await canAdd(p.user_id, 'appointments', { month: String(day).slice(0, 7) }))) return fail('Sem horários disponíveis neste período.');
    return { ok: true, slots: await slots(p, String(day), ids(serviceIds)) };
  } catch (e) {
    if (e instanceof BookError) return fail(e.message);
    console.error(e);
    return fail('Não foi possível carregar os horários.');
  }
}

// Reserva o horário e devolve o link de pagamento do sinal. O preço é sempre calculado aqui.
export async function book(d) {
  try {
    if (await tooMany('book', 8, 10)) return fail('Muitas tentativas. Espere alguns minutos e tente de novo.');
    const p = await load(d?.slug);
    if (!p || !p.mp) return fail('Agenda indisponível.');
    if (!(await canAdd(p.user_id, 'appointments', { month: String(d.day).slice(0, 7) }))) return fail('Sem horários disponíveis neste período.');
    const name = clean(d.name, 80), phone = onlyDigits(d.phone).slice(0, 13), email = clean(d.email, 200).toLowerCase();
    if (name.length < 2) return fail('Informe seu nome.');
    if (phone.length < 10 || phone.length > 13) return fail('Informe um telefone com DDD.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail('Informe um e-mail válido.');
    const r = await reserve(p, { ids: ids(d.ids), day: String(d.day), start: Number(d.start), client: { name, phone, email } });
    try {
      const pref = await createPreference(await sellerToken(p.user_id), {
        code: r.code, title: `Sinal: ${r.items.map((i) => i.name).join(' + ')}`, cents: r.depositCents, business: p.business,
        minutes: HOLD_MIN, name, email, userId: p.user_id, appUrl: process.env.APP_URL, backUrl: `${process.env.APP_URL}/p/${p.slug}/reserva/${r.code}`,
      });
      await q('update appointments set mp_pref_id=$2 where id=$1', [r.id, pref.id]);
      return { ok: true, url: pref.link };
    } catch (e) {
      console.error('cobrança', e);
      await abandon(p.user_id, r.id);
      return fail('Não foi possível gerar o pagamento agora. Tente de novo em alguns minutos.');
    }
  } catch (e) {
    if (e instanceof BookError) return fail(e.message);
    console.error(e);
    return fail('Algo deu errado. Tente de novo.');
  }
}
