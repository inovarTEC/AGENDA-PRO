import { q } from './db';
import { send } from './email';
import { brl, dmy, weekday, DOW } from '@/lib/format';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// E-mails da reserva confirmada: um para o cliente e um para o profissional. Falha de e-mail nunca derruba a confirmação.
export async function notifyConfirmed(id) {
  try {
    const [a] = await q(`select a.code, a.amount, a.deposit_amount, to_char(a.starts_at,'YYYY-MM-DD') as day, to_char(a.starts_at,'HH24:MI') as hm,
      c.name, c.email, c.phone, p.business, p.phone as pphone, p.address, p.tolerance_min, u.email as uemail,
      coalesce((select string_agg(i.description, ' + ' order by i.id) from appointment_items i where i.appointment_id=a.id), '') as services
      from appointments a join clients c on c.id=a.client_id join profiles p on p.user_id=a.user_id join users u on u.id=a.user_id where a.id=$1`, [id]);
    if (!a) return;
    const when = `${DOW[weekday(a.day)]}, ${dmy(a.day)} às ${a.hm}`, rest = Number(a.amount) - Number(a.deposit_amount);
    const jobs = [];
    if (a.email) {
      jobs.push(send(a.email, `Horário confirmado: ${a.business}`,
        `<p>Olá, ${esc(a.name)}! Seu horário está confirmado.</p><p><b>${esc(a.services)}</b><br>${esc(when)}<br>${esc(a.business)}${a.address ? `<br>${esc(a.address)}` : ''}${a.pphone ? `<br>Contato: ${esc(a.pphone)}` : ''}</p>
         <p>Sinal pago: ${brl(a.deposit_amount)}. Restante no local: ${brl(rest)}.</p><p>Tolerância de atraso: ${Number(a.tolerance_min)} minutos. Depois disso o horário pode ser liberado.</p><p>Código da reserva: <b>${esc(a.code)}</b></p>`,
        { fromName: a.business, replyTo: a.uemail }));
    }
    jobs.push(send(a.uemail, `Nova reserva confirmada: ${a.name}`,
      `<p>Nova reserva confirmada com sinal pago.</p><p><b>${esc(a.name)}</b>${a.phone ? ` (${esc(a.phone)})` : ''}<br>${esc(a.services)}<br>${esc(when)}</p><p>Sinal: ${brl(a.deposit_amount)}. Restante: ${brl(rest)}. Código: ${esc(a.code)}</p>`));
    for (const r of await Promise.allSettled(jobs)) if (r.status === 'rejected') console.error('e-mail da reserva', r.reason);
  } catch (e) { console.error('e-mail da reserva', e); }
}
