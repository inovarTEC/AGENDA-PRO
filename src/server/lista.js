import { q } from './db';

// Atendimentos entre dois dias (aaaa-mm-dd), sem arquivados, expirados nem reservas cujo prazo de pagamento acabou.
export const listAppointments = (userId, from, to, { archived = false } = {}) => q(`select a.id, a.status, a.archived, a.pay_mode, a.pix_informed_at is not null as pix_informed, a.amount, a.deposit_amount, a.paid_on is not null as settled,
    to_char(a.starts_at,'YYYY-MM-DD') as day, to_char(a.starts_at,'HH24:MI') as t1, c.id as client_id, c.name, c.phone,
    coalesce((select sum(x.amount) from payments x where x.appointment_id=a.id and x.status='aprovado'),0) as paid,
    exists (select 1 from payments x where x.appointment_id=a.id and x.kind='sinal' and x.status='aprovado') as has_sinal,
    exists (select 1 from payments x where x.appointment_id=a.id and x.status='aprovado' and (x.kind='sinal' or x.method='mercadopago')) as has_mp,
    greatest(0, ceil(extract(epoch from (a.hold_expires_at - now())) / 60))::int as hold_left,
    coalesce((select string_agg(i.description, ' + ' order by i.id) from appointment_items i where i.appointment_id=a.id and i.kind='servico'),'') as services
  from appointments a join clients c on c.id=a.client_id
  where a.user_id=$1 and ${archived ? 'a.archived' : 'not a.archived'} and a.status <> 'expirado' and not (a.status='aguardando' and (a.hold_expires_at is null or a.hold_expires_at <= now()))
    and a.starts_at >= $2::date and a.starts_at < $3::date + 1
  order by a.starts_at limit 500`, [userId, from, to]);
