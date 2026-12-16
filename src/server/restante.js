'use server';
import { q } from './db';
import { ctx } from './perfil';
import { back } from './nav';
import { id } from './valid';
import { sellerToken } from './mp';
import { createPreference } from './mp-core';
import { confirmRestByCode } from './pagamento';
import { REST_LINK_MIN } from './agenda-core';

const detail = (aid) => `/painel/agenda/${aid}`;

// Quanto falta receber (centavos) de um atendimento do usuário que ainda pode receber pagamento.
async function outstanding(userId, aid) {
  const [a] = await q(`select a.id, a.code, a.amount, c.name, c.email, p.business, p.slug,
      coalesce((select sum(x.amount) from payments x where x.appointment_id=a.id and x.status='aprovado'),0) as paid,
      coalesce((select string_agg(i.description, ' + ' order by i.id) from appointment_items i where i.appointment_id=a.id and i.kind='servico'),'') as services
    from appointments a join clients c on c.id=a.client_id join profiles p on p.user_id=a.user_id
    where a.user_id=$1 and a.id=$2 and a.status in ('agendado','andamento','atendido')`, [userId, aid]);
  if (!a) return null;
  return { ...a, rest: Math.round(Number(a.amount) * 100) - Math.round(Number(a.paid) * 100) };
}

// O profissional gera o link (Pix ou cartão) do restante na conta dele; o QR Code é desse link.
export async function createRestCharge(f) {
  const { u } = await ctx(), aid = id(f), a = await outstanding(u.id, aid);
  if (!a || a.rest < 100) back(detail(aid), 'sem-restante'); // abaixo de R$ 1,00 o Mercado Pago não aceita
  let pref;
  try {
    pref = await createPreference(await sellerToken(u.id), {
      code: `R-${a.code}`, title: `Restante: ${a.services || 'atendimento'}`, cents: a.rest, business: a.business, minutes: REST_LINK_MIN,
      name: a.name, email: a.email, userId: u.id, appUrl: process.env.APP_URL, backUrl: `${process.env.APP_URL}/p/${a.slug}/reserva/${a.code}`,
    });
  } catch (e) { console.error('cobrança do restante', e); back(detail(aid), 'erro-link'); }
  await q('update appointments set rest_link=$3, rest_link_at=now() where user_id=$1 and id=$2', [u.id, aid, pref.link]);
  back(detail(aid), 'link-ok');
}

// Procura o pagamento do restante no Mercado Pago quando o aviso automático não chegou.
export async function verifyRest(f) {
  const { u } = await ctx(), aid = id(f);
  const [a] = await q('select code from appointments where user_id=$1 and id=$2', [u.id, aid]);
  let m = 'sem-pagamento';
  if (a) { try { const r = await confirmRestByCode(u.id, a.code); m = r.ok ? 'verificado-restante' : 'sem-pagamento'; } catch (e) { console.error(e); m = 'erro-mp'; } }
  back(detail(aid), m);
}
