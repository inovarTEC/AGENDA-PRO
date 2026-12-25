import { q } from './db';
import { send } from './email';
import { brl, dmy, weekday, DOW } from '@/lib/format';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const logoTag = (slug, v, business) => (v ? `<p><img src="${process.env.APP_URL}/logo/${esc(slug)}?v=${Number(v)}" alt="${esc(business)}" style="max-height:64px;max-width:200px"></p>` : '');

// E-mails da reserva confirmada: um para o cliente e um para o profissional. Falha de e-mail nunca derruba a confirmação.
export async function notifyConfirmed(id) {
  try {
    const [a] = await q(`select a.code, a.amount, a.deposit_amount, to_char(a.starts_at,'YYYY-MM-DD') as day, to_char(a.starts_at,'HH24:MI') as hm,
      c.name, c.email, c.phone, p.business, p.phone as pphone, p.address, p.tolerance_min, p.cancel_hours, p.slug, (select extract(epoch from l.updated_at)::bigint from logos l where l.user_id=a.user_id) as logo_v, u.email as uemail,
      coalesce((select string_agg(i.description, ' + ' order by i.id) from appointment_items i where i.appointment_id=a.id), '') as services
      from appointments a join clients c on c.id=a.client_id join profiles p on p.user_id=a.user_id join users u on u.id=a.user_id where a.id=$1`, [id]);
    if (!a) return;
    const when = `${DOW[weekday(a.day)]}, ${dmy(a.day)} às ${a.hm}`, rest = Number(a.amount) - Number(a.deposit_amount), none = Number(a.deposit_amount) === 0;   // none: reserva sem sinal (paga no local)
    const jobs = [];
    if (a.email) {
      jobs.push(send(a.email, `Horário confirmado: ${a.business}`,
        `${logoTag(a.slug, a.logo_v, a.business)}<p>Olá, ${esc(a.name)}! Seu horário está confirmado.</p><p><b>${esc(a.services)}</b><br>${esc(when)}<br>${esc(a.business)}${a.address ? `<br>${esc(a.address)}` : ''}${a.pphone ? `<br>Contato: ${esc(a.pphone)}` : ''}</p>
         ${none ? `<p>Pagamento no local: ${brl(a.amount)}.</p>` : `<p>Sinal pago: ${brl(a.deposit_amount)}. Restante no local: ${brl(rest)}.</p>`}<p>Tolerância de atraso: ${Number(a.tolerance_min)} minutos. Depois disso o horário pode ser liberado.</p>${none ? `<p>Cancelar ou remarcar: até ${Number(a.cancel_hours)}h antes do horário. Depois disso, fale com o profissional.</p>` : `<p>Cancelar ou remarcar sem perder o sinal: até ${Number(a.cancel_hours)}h antes do horário. Depois disso o sinal fica com o profissional.</p>`}<p><a href="${process.env.APP_URL}/p/${esc(a.slug)}/reserva/${esc(a.code)}">Ver, remarcar ou cancelar a reserva</a><br>Código da reserva: <b>${esc(a.code)}</b></p>`,
        { fromName: a.business, replyTo: a.uemail }));
    }
    jobs.push(send(a.uemail, `Nova reserva confirmada: ${a.name}`,
      `<p>${none ? 'Nova reserva confirmada (pagamento no local).' : 'Nova reserva confirmada com sinal pago.'}</p><p><b>${esc(a.name)}</b>${a.phone ? ` (${esc(a.phone)})` : ''}<br>${esc(a.services)}<br>${esc(when)}</p><p>${none ? `Total a receber no local: ${brl(a.amount)}.` : `Sinal: ${brl(a.deposit_amount)}. Restante: ${brl(rest)}.`} Código: ${esc(a.code)}</p>`));
    for (const r of await Promise.allSettled(jobs)) if (r.status === 'rejected') console.error('e-mail da reserva', r.reason);
  } catch (e) { console.error('e-mail da reserva', e); }
}

// Avisa o profissional quando o cliente cancela ou remarca pelo link da reserva.
export async function notifyChange(id, what, old) {
  try {
    const [a] = await q(`select c.name, c.phone, p.business, u.email as uemail, to_char(a.starts_at,'YYYY-MM-DD') as day, to_char(a.starts_at,'HH24:MI') as hm,
        coalesce((select string_agg(i.description, ' + ' order by i.id) from appointment_items i where i.appointment_id=a.id and i.kind='servico'),'') as services
      from appointments a join clients c on c.id=a.client_id join profiles p on p.user_id=a.user_id join users u on u.id=a.user_id where a.id=$1`, [id]);
    if (!a) return;
    const before = `${DOW[weekday(old.d)]}, ${dmy(old.d)} às ${old.hm}`, after = `${DOW[weekday(a.day)]}, ${dmy(a.day)} às ${a.hm}`;
    const body = what === 'cancelou'
      ? `<p><b>${esc(a.name)}</b> cancelou a reserva de ${esc(before)} (${esc(a.services)}).</p><p>O sinal pago aparece na Agenda para você devolver pelo Mercado Pago, se for o caso.</p>`
      : `<p><b>${esc(a.name)}</b> remarcou a reserva (${esc(a.services)}).</p><p>De: ${esc(before)}<br>Para: <b>${esc(after)}</b></p>`;
    await send(a.uemail, `Cliente ${what}: ${a.name}`, `${body}${a.phone ? `<p>Telefone: ${esc(a.phone)}</p>` : ''}`);
  } catch (e) { console.error('e-mail da mudança', e); }
}

// Logo após reservar: avisa o cliente que o horário será liberado se o sinal não for pago a tempo, com o link de pagamento.
export async function notifyHold(id, payLink) {
  try {
    const [a] = await q(`select a.code, a.deposit_amount, to_char(a.starts_at,'YYYY-MM-DD') as day, to_char(a.starts_at,'HH24:MI') as hm, c.name, c.email, p.business, p.slug, p.hold_minutes, (select extract(epoch from l.updated_at)::bigint from logos l where l.user_id=a.user_id) as logo_v, u.email as uemail,
        coalesce((select string_agg(i.description, ' + ' order by i.id) from appointment_items i where i.appointment_id=a.id), '') as services
      from appointments a join clients c on c.id=a.client_id join profiles p on p.user_id=a.user_id join users u on u.id=a.user_id where a.id=$1 and a.status='aguardando'`, [id]);
    if (!a || !a.email) return;
    const when = `${DOW[weekday(a.day)]}, ${dmy(a.day)} às ${a.hm}`;
    await send(a.email, `Pague o sinal para garantir seu horário: ${a.business}`,
      `${logoTag(a.slug, a.logo_v, a.business)}<p>Olá, ${esc(a.name)}! Seu horário está <b>reservado por ${Number(a.hold_minutes)} minutos</b>.</p><p><b>${esc(a.services)}</b><br>${esc(when)}<br>${esc(a.business)}</p>
       <p>Para garantir, pague o sinal de <b>${brl(a.deposit_amount)}</b>. Se o pagamento não for feito em ${Number(a.hold_minutes)} minutos, o horário será liberado para outras pessoas.</p>
       <p><a href="${esc(payLink)}">Pagar o sinal agora</a></p><p class="mu">Reserva: <a href="${process.env.APP_URL}/p/${esc(a.slug)}/reserva/${esc(a.code)}">acompanhar</a> • código ${esc(a.code)}</p>`,
      { fromName: a.business, replyTo: a.uemail });
  } catch (e) { console.error('e-mail da espera', e); }
}

// Sinal por Pix: o cliente tocou em "Já paguei". Avisa o profissional para conferir no banco e confirmar.
export async function notifyPixInformed(id) {
  try {
    const [a] = await q(`select c.name, c.phone, a.deposit_amount, p.business, u.email as uemail, to_char(a.starts_at,'YYYY-MM-DD') as day, to_char(a.starts_at,'HH24:MI') as hm,
        coalesce((select string_agg(i.description, ' + ' order by i.id) from appointment_items i where i.appointment_id=a.id and i.kind='servico'),'') as services
      from appointments a join clients c on c.id=a.client_id join profiles p on p.user_id=a.user_id join users u on u.id=a.user_id where a.id=$1 and a.status='aguardando'`, [id]);
    if (!a) return;
    const when = `${DOW[weekday(a.day)]}, ${dmy(a.day)} às ${a.hm}`;
    await send(a.uemail, `Confirme o Pix do sinal: ${a.name}`,
      `<p><b>${esc(a.name)}</b>${a.phone ? ` (${esc(a.phone)})` : ''} informou que pagou o sinal de <b>${brl(a.deposit_amount)}</b> por Pix.</p><p>${esc(a.services)}<br>${esc(when)}</p>
       <p>Confira no seu banco e confirme. O horário fica reservado por algumas horas esperando a sua conferência.</p><p><a href="${process.env.APP_URL}/painel/agenda/${Number(id)}">Abrir a reserva e confirmar o sinal</a></p>`);
  } catch (e) { console.error('e-mail do Pix informado', e); }
}
