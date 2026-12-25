import { notFound } from 'next/navigation';
import { q } from '@/server/db';
import { confirmByCode, confirmRestByCode } from '@/server/pagamento';
import { REST_LINK_MIN } from '@/server/agenda-core';
import { brl, dmy, weekday, DOW, waLink, methodLabel } from '@/lib/format';
import Atualizar from './Atualizar';
import PagarRestante from './PagarRestante';
import Gerenciar from './Gerenciar';
import JaPaguei from './JaPaguei';
import Qr from '@/components/Qr';
import CopyButton from '@/components/CopyButton';
import { pixPayload } from '@/server/pix';
import { nowIn, addDays, WINDOW_DAYS } from '@/server/agenda-core';

export const dynamic = 'force-dynamic';

const LOAD = `select a.id, a.user_id, a.status, a.amount, a.deposit_amount, (a.hold_expires_at > now()) as holding, a.rest_link_at,
    to_char(a.starts_at,'YYYY-MM-DD') as day, to_char(a.starts_at,'HH24:MI') as hm, c.name,
    p.business, p.phone, p.address, p.tolerance_min, p.allow_rest_online, p.cancel_hours, p.tz, a.reschedules, a.pay_mode, a.pix_informed_at is not null as pix_informed, p.pix_key, p.city,
    greatest(0, ceil(extract(epoch from (a.hold_expires_at - now())) / 60))::int as hold_left, (select extract(epoch from l.updated_at)::bigint from logos l where l.user_id=p.user_id) as logo_v,
    (a.starts_at - (now() at time zone p.tz) >= make_interval(hours => p.cancel_hours)) as in_time, exists (select 1 from mp_accounts m where m.user_id=p.user_id) as mp,
    coalesce((select sum(x.amount) from payments x where x.appointment_id=a.id and x.status='aprovado'),0) as paid,
    coalesce((select string_agg(i.description, ' + ' order by i.id) from appointment_items i where i.appointment_id=a.id and i.kind='servico'),'') as services
  from appointments a join clients c on c.id=a.client_id join profiles p on p.user_id=a.user_id where p.slug=$1 and a.code=$2`;
const restOf = (a) => Math.max(0, Math.round(Number(a.amount) * 100) - Math.round(Number(a.paid) * 100));

export default async function Page({ params }) {
  const { slug, code } = await params;
  const args = [String(slug).slice(0, 40), String(code).slice(0, 20).toUpperCase()];
  let [a] = await q(LOAD, args);
  if (!a) notFound();
  // Se o aviso automático ainda não chegou, confere direto no Mercado Pago ao abrir esta página.
  if ((a.status === 'aguardando' || a.status === 'expirado') && a.pay_mode === 'mercadopago') {
    try { await confirmByCode(a.user_id, args[1]); [a] = await q(LOAD, args); } catch (e) { console.error('retorno do pagamento', e); }
  }
  const recent = a.rest_link_at && Date.now() - new Date(a.rest_link_at).getTime() < REST_LINK_MIN * 60000;
  if (recent && restOf(a) > 0 && ['agendado', 'andamento'].includes(a.status)) {
    try { await confirmRestByCode(a.user_id, args[1]); [a] = await q(LOAD, args); } catch (e) { console.error('retorno do restante', e); }
  }
  const pays = await q("select kind, amount, method, status, to_char(paid_at,'DD/MM/YYYY') as at from payments where appointment_id=$1 order by id", [a.id]);
  const when = `${DOW[weekday(a.day)]}, ${dmy(a.day)} às ${a.hm}`, rest = restOf(a), live = ['agendado', 'andamento'].includes(a.status);
  const today = nowIn(a.tz).day, waiting = a.status === 'aguardando' && a.holding, restWaiting = recent && rest > 0 && live;
  return <main className="tab">
    {a.logo_v && <img className="logo-pub" src={`/logo/${slug}?v=${a.logo_v}`} alt={a.business} />}
    <h1>{a.business}</h1>
    {['agendado', 'andamento', 'atendido'].includes(a.status) && <p role="status">✅ Horário confirmado, {a.name.split(' ')[0]}! Enviamos os detalhes para o seu e-mail.</p>}
    {waiting && a.pay_mode !== 'pix' && <><p role="status">⏳ Aguardando a confirmação do pagamento. Esta página atualiza sozinha.</p><Atualizar /></>}
    {waiting && a.pay_mode === 'pix' && <><p role="status">{a.pix_informed ? '⏳ Aviso enviado. O profissional vai conferir o Pix e confirmar a sua reserva. Esta página atualiza sozinha.' : `⏳ Falta pagar o sinal por Pix. Seu horário fica reservado por mais ${a.hold_left} min.`}</p><Atualizar />
      {!a.pix_informed && a.pix_key && <div className="card"><p className="ct">Pague o sinal por Pix: {brl(a.deposit_amount)}</p>
        <div style={{ textAlign: 'center' }}><Qr text={pixPayload({ key: a.pix_key, name: a.business, city: a.city, amountCents: Math.round(Number(a.deposit_amount) * 100), txid: args[1] })} /></div>
        <p className="link" style={{ marginTop: 8 }}>{pixPayload({ key: a.pix_key, name: a.business, city: a.city, amountCents: Math.round(Number(a.deposit_amount) * 100), txid: args[1] })}</p>
        <div className="acts"><CopyButton text={pixPayload({ key: a.pix_key, name: a.business, city: a.city, amountCents: Math.round(Number(a.deposit_amount) * 100), txid: args[1] })} label="Copiar código Pix" /></div>
        <p className="mu">Abra o app do seu banco, escolha Pix, leia o QR Code ou cole o código. Depois de pagar, toque em “Já paguei”.</p>
        <JaPaguei slug={slug} code={args[1]} /></div>}</>}
    {restWaiting && <><p role="status">⏳ Conferindo o pagamento do restante. Esta página atualiza sozinha.</p><Atualizar /></>}
    {(a.status === 'expirado' || (a.status === 'aguardando' && !a.holding)) && <p role="alert">O tempo para pagar acabou e o horário foi liberado. <a href={`/p/${slug}`}>Escolha um novo horário</a>. Se você já pagou, fale com o profissional.</p>}
    {a.status === 'conflito' && <p role="alert">Recebemos seu pagamento, mas o horário já havia sido liberado e foi ocupado. O profissional vai devolver o sinal. Fale com ele{a.phone ? `: ${a.phone}` : ''}.</p>}
    {a.status === 'cancelado' && <p role="alert">Esta reserva foi cancelada.</p>}
    {a.status === 'nao' && <p role="alert">Esta reserva foi marcada como falta.</p>}
    <div className="card">
      <p className="big">{when}</p>
      <p style={{ margin: '6px 0' }}><b>{a.services}</b></p>
      <div className="row"><span>Total</span><b>{brl(a.amount)}</b></div>
      {pays.map((x, i) => <div className="ln" key={i}><span>{x.kind === 'sinal' ? 'Sinal' : 'Restante'} pago em {x.at}<br /><span className="mu">{methodLabel(x.method)}{x.status === 'devolvido' ? ' • devolvido' : ''}</span></span><b>{brl(x.amount)}</b></div>)}
      {a.status !== 'cancelado' && a.status !== 'conflito' && <div className="row"><span>{rest > 0 ? 'Falta pagar (no local)' : 'Tudo pago'}</span><b>{brl(rest / 100)}</b></div>}
      {(a.address || a.phone) && <p className="mu" style={{ marginTop: 10 }}>{[a.address, a.phone].filter(Boolean).join(' • ')}</p>}
      <p className="mu" style={{ margin: 0 }}>Tolerância de atraso: {a.tolerance_min} minutos.</p>
    </div>
    {a.status === 'agendado' && a.in_time && <Gerenciar slug={slug} code={args[1]} canReschedule={Number(a.reschedules) < 1} min={today} max={addDays(today, WINDOW_DAYS)} hours={a.cancel_hours} noDeposit={a.pay_mode === 'local'} />}
    {a.status === 'agendado' && !a.in_time && <p className="mu">O prazo para cancelar ou remarcar sozinho passou (até {a.cancel_hours}h antes). Para mudar algo, fale com o profissional.</p>}
    {live && rest >= 100 && a.allow_rest_online && a.mp && <PagarRestante slug={slug} code={args[1]} label={`Pagar o restante agora (${brl(rest / 100)})`} />}
    {a.phone && <a className="btn sec" href={waLink(a.phone, `Olá! Sou ${a.name}. Sobre minha reserva ${args[1]}: ${when}.`)}>Falar com o profissional no WhatsApp</a>}
    <a className="btn sec" href={`/p/${slug}`}>Fazer outro agendamento</a>
    <p className="mu">Código da reserva: <b>{args[1]}</b></p>
  </main>;
}
