import { notFound } from 'next/navigation';
import { q } from '@/server/db';
import { nowIn, addDays, WINDOW_DAYS } from '@/server/agenda-core';
import { DOW_SHORT } from '@/lib/format';
import Rodape from '@/components/Rodape';
import Agendar from './Agendar';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const [p] = await q('select business from profiles where slug=$1', [String(slug).slice(0, 40)]);
  return { title: p ? `${p.business}: agende seu horário` : 'Agenda Pro' };
}

export default async function Page({ params }) {
  const { slug } = await params;
  const [p] = await q('select p.*, exists (select 1 from mp_accounts m where m.user_id=p.user_id) as mp, (select extract(epoch from l.updated_at)::bigint from logos l where l.user_id=p.user_id) as logo_v from profiles p where p.slug=$1', [String(slug).slice(0, 40)]);
  if (!p) notFound();
  const services = await q('select id, name, price, duration_min from services where user_id=$1 and active order by id', [p.user_id]);
  const today = nowIn(p.tz).day, mode = p.deposit_mode || 'mercadopago', ready = mode === 'pix' ? !!p.pix_key : mode === 'local' ? true : p.mp;
  return <main className="tab">
    {p.logo_v && <img className="logo-pub" src={`/logo/${p.slug}?v=${p.logo_v}`} alt={p.business} />}
    <h1>{p.business}</h1>
    {(p.address || p.phone) && <p className="mu">{[p.address, p.phone].filter(Boolean).join(' • ')}</p>}
    {!ready || !services.length
      ? <div className="card"><p style={{ margin: 0 }}>A agenda online deste profissional ainda não está disponível.{p.phone ? ' Fale direto pelo telefone acima.' : ''}</p></div>
      : <>
        <p className="mu">Atende {p.days.map(Number).map((d) => DOW_SHORT[d]).join(', ')}. {mode === 'local' ? 'Você paga tudo no local, no atendimento.' : mode === 'pix' ? `Para garantir o horário, você paga ${p.deposit_pct}% agora por Pix (o QR Code aparece na próxima tela) e avisa que pagou; o profissional confirma. O restante é no local. O horário fica reservado por ${p.hold_minutes} minutos enquanto você paga.` : `Para garantir o horário, você paga ${p.deposit_pct}% agora pelo Mercado Pago e o restante no local. O horário fica reservado por ${p.hold_minutes} minutos enquanto você paga.`} Tolerância de atraso: {p.tolerance_min} minutos. {mode === 'local' ? `Cancelar ou remarcar: até ${p.cancel_hours}h antes do horário; depois disso, fale com o profissional.` : `Cancelar ou remarcar sem perder o sinal: até ${p.cancel_hours}h antes do horário; depois disso, o sinal fica com o profissional.`}</p>
        <Agendar slug={p.slug} depositPct={p.deposit_pct} holdMin={p.hold_minutes} mode={mode} min={today} max={addDays(today, WINDOW_DAYS)} days={p.days.map(Number)}
          services={services.map((s) => ({ id: Number(s.id), name: s.name, price: Number(s.price), duration: Number(s.duration_min) }))} />
      </>}
    <Rodape />
  </main>;
}
