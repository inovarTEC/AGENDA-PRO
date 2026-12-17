import { q } from './db';
import { send } from './email';
import { brl, dmy, weekday, DOW } from '@/lib/format';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// E-mails da reserva confirmada: um para o cliente e um para o profissional. Falha de e-mail nunca derruba a confirmação.
export async function notifyConfirmed(id) {
  try {
    const [a] = await q(`select a.code, a.amount, a.deposit_amount, to_char(a.starts_at,'YYYY-MM-DD') as day, to_char(a.starts_at,'HH24:MI') as hm,
      c.name, c.email, c.phone, p.business, p.phone as pphone, p.address, p.tolerance_min, p.cancel_hours, p.slug, u.email as uemail,
      coalesce((select string_agg(i.description, ' + ' order by i.id) from appointment_items i where i.appointment_id=a.id), '') as services
      from appointments a join clients c on c.id=a.client_id join profiles p on p.user_id=a.user_id join users u on u.id=a.user_id where a.id=$1`, [id]);
    if (!a) return;
    const when = `${DOW[weekday(a.day)]}, ${dmy(a.day)} às ${a.hm}`, rest = Number(a.amount) - Number(a.deposit_amount);
    const jobs = [];
    if (a.email) {
      jobs.push(send(a.email, `Horário confirmado: ${a.business}`,
        `<p>Olá, ${esc(a.name)}! Seu horário está confirmado.</p><p><b>${esc(a.services)}</b><br>${esc(when)}<br>${esc(a.business)}${a.address ? `<br>${esc(a.address)}` : ''}${a.pphone ? `<br>Contato: ${esc(a.pphone)}` : ''}</p>
         <p>Sinal pago: ${brl(a.deposit_amount)}. Restante no local: ${brl(rest)}.</p><p>Tolerância de atraso: ${Number(a.tolerance_min)} minutos. Depois disso o horário pode ser liberado.</p><p>Cancelar ou remarcar sem perder o sinal: até ${Number(a.cancel_hours)}h antes do horário. Depois disso o sinal fica com o profissional.</p><p><a href="${process.env.APP_URL}/p/${esc(a.slug)}/reserva/${esc(a.code)}">Ver, remarcar ou cancelar a reserva</a><br>Código da reserva: <b>${esc(a.code)}</b></p>`,
        { fromName: a.business, replyTo: a.uemail }));
    }
    jobs.push(send(a.uemail, `Nova reserva confirmada: ${a.name}`,
      `<p>Nova reserva confirmada com sinal pago.</p><p><b>${esc(a.name)}</b>${a.phone ? ` (${esc(a.phone)})` : ''}<br>${esc(a.services)}<br>${esc(when)}</p><p>Sinal: ${brl(a.deposit_amount)}. Restante: ${brl(rest)}. Código: ${esc(a.code)}</p>`));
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
