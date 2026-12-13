import { notFound } from 'next/navigation';
import { q } from '@/server/db';
import { confirmByCode } from '@/server/pagamento';
import { brl, dmy, weekday, DOW } from '@/lib/format';
import Atualizar from './Atualizar';

export const dynamic = 'force-dynamic';

const LOAD = `select a.id, a.user_id, a.status, a.amount, a.deposit_amount, (a.hold_expires_at > now()) as holding,
    to_char(a.starts_at,'YYYY-MM-DD') as day, to_char(a.starts_at,'HH24:MI') as hm, c.name,
    p.business, p.phone, p.address, p.tolerance_min,
    coalesce((select string_agg(i.description, ' + ' order by i.id) from appointment_items i where i.appointment_id=a.id),'') as services
  from appointments a join clients c on c.id=a.client_id join profiles p on p.user_id=a.user_id where p.slug=$1 and a.code=$2`;

export default async function Page({ params }) {
  const { slug, code } = await params;
  const args = [String(slug).slice(0, 40), String(code).slice(0, 20).toUpperCase()];
  let [a] = await q(LOAD, args);
  if (!a) notFound();
  // Se o aviso automático ainda não chegou, confere direto no Mercado Pago ao abrir esta página.
  if (a.status === 'aguardando' || a.status === 'expirado') {
    try { await confirmByCode(a.user_id, args[1]); [a] = await q(LOAD, args); } catch (e) { console.error('retorno do pagamento', e); }
  }
  const when = `${DOW[weekday(a.day)]}, ${dmy(a.day)} às ${a.hm}`, rest = Number(a.amount) - Number(a.deposit_amount);
  const waiting = a.status === 'aguardando' && a.holding;
  return <main className="tab">
    <h1>{a.business}</h1>
    {['agendado', 'andamento', 'atendido'].includes(a.status) && <p role="status">✅ Horário confirmado, {a.name.split(' ')[0]}! Enviamos os detalhes para o seu e-mail.</p>}
    {waiting && <><p role="status">⏳ Aguardando a confirmação do pagamento. Esta página atualiza sozinha.</p><Atualizar /></>}
    {(a.status === 'expirado' || (a.status === 'aguardando' && !a.holding)) && <p role="alert">O tempo para pagar acabou e o horário foi liberado. <a href={`/p/${slug}`}>Escolha um novo horário</a>. Se você já pagou, fale com o profissional.</p>}
    {a.status === 'conflito' && <p role="alert">Recebemos seu pagamento, mas o horário já havia sido liberado e foi ocupado. O profissional vai devolver o sinal. Fale com ele{a.phone ? `: ${a.phone}` : ''}.</p>}
    {a.status === 'cancelado' && <p role="alert">Esta reserva foi cancelada.</p>}
    {a.status === 'nao' && <p role="alert">Esta reserva foi marcada como falta.</p>}
    <div className="card">
      <p className="big">{when}</p>
      <p style={{ margin: '6px 0' }}><b>{a.services}</b></p>
      <div className="row"><span>Total</span><b>{brl(a.amount)}</b></div>
      <div className="row"><span>Sinal</span><b>{brl(a.deposit_amount)}</b></div>
      <div className="row mu"><span>Restante no local</span><span>{brl(rest)}</span></div>
      {(a.address || a.phone) && <p className="mu" style={{ marginTop: 10 }}>{[a.address, a.phone].filter(Boolean).join(' • ')}</p>}
      <p className="mu" style={{ margin: 0 }}>Tolerância de atraso: {a.tolerance_min} minutos.</p>
    </div>
    <p className="mu">Código da reserva: <b>{args[1]}</b></p>
  </main>;
}
