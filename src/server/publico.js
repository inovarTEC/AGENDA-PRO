'use server';
import { q } from './db';
import { slots, reserve, abandon, clientCancel, clientSlots, clientReschedule } from './agenda';
import { BookError, HOLD_MIN, REST_LINK_MIN } from './agenda-core';
import { sellerToken } from './mp';
import { createPreference } from './mp-core';
import { tooMany } from './limit';
import { onlyDigits } from '@/lib/format';
import { canAdd } from './planos';
import { notifyChange, notifyHold } from './notify';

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
        minutes: p.hold_minutes || HOLD_MIN, name, email, userId: p.user_id, appUrl: process.env.APP_URL, backUrl: `${process.env.APP_URL}/p/${p.slug}/reserva/${r.code}`,
      });
      await q('update appointments set mp_pref_id=$2 where id=$1', [r.id, pref.id]);
      if (p.email_hold) await notifyHold(r.id, pref.link);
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

// O cliente paga o restante pelo Mercado Pago (só se o profissional ligou essa opção). O valor é sempre calculado aqui.
export async function payRest(slug, code) {
  try {
    if (await tooMany('rest', 10, 10)) return fail('Muitas tentativas. Espere alguns minutos e tente de novo.');
    const [a] = await q(`select a.id, a.user_id, a.code, a.amount, a.status, c.name, c.email, p.business, p.slug, p.allow_rest_online,
        exists (select 1 from mp_accounts m where m.user_id=p.user_id) as mp,
        coalesce((select sum(x.amount) from payments x where x.appointment_id=a.id and x.status='aprovado'),0) as paid,
        coalesce((select string_agg(i.description, ' + ' order by i.id) from appointment_items i where i.appointment_id=a.id and i.kind='servico'),'') as services
      from appointments a join clients c on c.id=a.client_id join profiles p on p.user_id=a.user_id where p.slug=$1 and a.code=$2`, [clean(slug, 40), clean(code, 20).toUpperCase()]);
    if (!a || !a.allow_rest_online || !a.mp || !['agendado', 'andamento'].includes(a.status)) return fail('O pagamento online do restante não está disponível. Pague no local.');
    const rest = Math.round(Number(a.amount) * 100) - Math.round(Number(a.paid) * 100);
    if (rest < 100) return fail('Não há valor a pagar agora.');
    const pref = await createPreference(await sellerToken(a.user_id), {
      code: `R-${a.code}`, title: `Restante: ${a.services || 'atendimento'}`, cents: rest, business: a.business, minutes: REST_LINK_MIN,
      name: a.name, email: a.email, userId: a.user_id, appUrl: process.env.APP_URL, backUrl: `${process.env.APP_URL}/p/${a.slug}/reserva/${a.code}`,
    });
    await q('update appointments set rest_link=$2, rest_link_at=now() where id=$1', [a.id, pref.link]);
    return { ok: true, url: pref.link };
  } catch (e) {
    console.error('restante online', e);
    return fail('Não foi possível abrir o pagamento agora. Tente de novo ou pague no local.');
  }
}

// ---------- o cliente cancela ou remarca a própria reserva (o código da reserva é a chave de acesso)
const own = async (slug, code) => {
  const [prof] = await q('select p.* from profiles p where p.slug=$1', [clean(slug, 40)]);
  return prof ? { prof, code: clean(code, 20).toUpperCase() } : null;
};

export async function cancelMine(slug, code) {
  try {
    if (await tooMany('selfsvc', 20, 10)) return fail('Muitas tentativas. Espere alguns minutos.');
    const o = await own(slug, code);
    if (!o) return fail('Reserva não encontrada.');
    const r = await clientCancel(o.prof, o.code);
    await notifyChange(r.id, 'cancelou', { d: r.d, hm: r.hm });
    return { ok: true };
  } catch (e) {
    if (e instanceof BookError) return fail(e.message);
    console.error('cancelar pelo cliente', e);
    return fail('Algo deu errado. Tente de novo ou fale com o profissional.');
  }
}
export async function rescheduleSlots(slug, code, day) {
  try {
    const o = await own(slug, code);
    if (!o) return fail('Reserva não encontrada.');
    return { ok: true, slots: await clientSlots(o.prof, o.code, String(day)) };
  } catch (e) { console.error(e); return fail('Não foi possível carregar os horários.'); }
}
export async function rescheduleMine(slug, code, day, start) {
  try {
    if (await tooMany('selfsvc', 20, 10)) return fail('Muitas tentativas. Espere alguns minutos.');
    const o = await own(slug, code);
    if (!o) return fail('Reserva não encontrada.');
    const r = await clientReschedule(o.prof, o.code, String(day), Number(start));
    await notifyChange(r.id, 'remarcou', { d: r.oldD, hm: r.oldHm });
    return { ok: true };
  } catch (e) {
    if (e instanceof BookError) return fail(e.message);
    console.error('remarcar pelo cliente', e);
    return fail('Algo deu errado. Tente de novo ou fale com o profissional.');
  }
}
