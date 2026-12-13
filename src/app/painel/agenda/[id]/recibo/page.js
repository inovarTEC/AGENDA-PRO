import { notFound } from 'next/navigation';
import { q } from '@/server/db';
import { ctx } from '@/server/perfil';
import PrintButton from '@/components/PrintButton';
import { brl, dmy, weekday, DOW } from '@/lib/format';

export const dynamic = 'force-dynamic';

// Recibo (ou comprovante, antes de concluir) para imprimir ou salvar em PDF.
export default async function Page({ params }) {
  const { id } = await params;
  const { u, p } = await ctx();
  if (!/^\d{1,15}$/.test(id)) notFound();
  const [a] = await q(`select a.id, a.code, a.status, a.amount, a.paid_on is not null as settled, to_char(a.starts_at,'YYYY-MM-DD') as day, to_char(a.starts_at,'HH24:MI') as hm, c.name, c.phone
    from appointments a join clients c on c.id=a.client_id where a.user_id=$1 and a.id=$2`, [u.id, id]);
  if (!a) notFound();
  const [items, pays] = await Promise.all([
    q("select description, amount, kind from appointment_items where appointment_id=$1 and (kind='servico' or charge) order by id", [a.id]),
    q("select kind, amount, method, to_char(paid_at at time zone $2,'DD/MM/YYYY') as at from payments where appointment_id=$1 and status='aprovado' order by id", [a.id, p.tz]),
  ]);
  const total = Number(a.amount), paid = pays.reduce((s, x) => s + Number(x.amount), 0);
  return <main className="tab">
    <div className="card"><h1>{a.status === 'atendido' && a.settled ? 'Recibo de serviço' : 'Comprovante de agendamento'}</h1>
      <p><b>{p.business}</b>{p.phone ? ` • ${p.phone}` : ''}{p.address ? <><br />{p.address}</> : null}</p>
      <p>Cliente: <b>{a.name}</b><br />Data: {DOW[weekday(a.day)]}, {dmy(a.day)} às {a.hm}<br />Código: {a.code}</p>
      {items.map((i, k) => <div className="ln" key={k}><span>{i.description}</span><span>{brl(i.amount)}</span></div>)}
      <div className="ln"><b>Total</b><b>{brl(total)}</b></div>
      {pays.map((x, k) => <div className="ln" key={k}><span>{x.kind === 'sinal' ? 'Sinal' : 'Restante'} pago em {x.at} ({x.method})</span><span>{brl(x.amount)}</span></div>)}
      <div className="ln"><b>{total - paid > 0 ? 'Falta receber' : 'Quitado'}</b><b>{brl(Math.max(0, total - paid))}</b></div>
      <p className="mu" style={{ marginTop: 12 }}>Documento de controle, sem valor de nota fiscal.</p></div>
    <PrintButton />
  </main>;
}
