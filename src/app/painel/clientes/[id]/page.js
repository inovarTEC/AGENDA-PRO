import Link from 'next/link';
import { notFound } from 'next/navigation';
import { q } from '@/server/db';
import { ctx } from '@/server/perfil';
import { saveClient, removeClient } from '@/server/gestao';
import { brl, dmy, waLink } from '@/lib/format';

export const dynamic = 'force-dynamic';

const STATUS = { aguardando: 'Aguardando sinal', agendado: 'Agendado', andamento: 'Em andamento', atendido: 'Atendido', nao: 'Faltou', cancelado: 'Cancelado', conflito: 'Pago, horário perdido' };

export default async function Page({ params, searchParams }) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const { u } = await ctx();
  if (!/^\d{1,15}$/.test(id)) notFound();
  const [c] = await q('select id, name, phone, email from clients where user_id=$1 and id=$2 and removed_at is null', [u.id, id]);
  if (!c) notFound();
  const hist = await q(`select a.id, a.status, a.amount, to_char(a.starts_at,'YYYY-MM-DD') as day, to_char(a.starts_at,'HH24:MI') as hm,
      coalesce((select sum(x.amount) from payments x where x.appointment_id=a.id and x.status='aprovado'),0) as paid, a.paid_on is not null as settled,
      coalesce((select string_agg(i.description, ' + ' order by i.id) from appointment_items i where i.appointment_id=a.id and i.kind='servico'),'') as services
    from appointments a where a.user_id=$1 and a.client_id=$2 and a.status not in ('expirado') and not (a.status='aguardando' and (a.hold_expires_at is null or a.hold_expires_at <= now())) order by a.starts_at desc limit 100`, [u.id, id]);
  const paid = hist.reduce((s, h) => s + Number(h.paid), 0), due = hist.filter((h) => h.status === 'atendido' && !h.settled).reduce((s, h) => s + Math.max(0, Number(h.amount) - Number(h.paid)), 0);
  return <>
    <h1>{c.name}</h1>
    {sp.m === 'ok' && <p role="status">Salvo.</p>}{sp.m === 'dados' && <p role="alert">Informe o nome.</p>}{sp.m === 'confirmar' && <p role="alert">Marque a confirmação para remover o cliente.</p>}{sp.m === 'em-aberto' && <p role="alert">Este cliente tem algo em aberto (reserva marcada, valor a receber ou sinal a devolver). Resolva antes de remover.</p>}
    <div className="kpi"><div className="card"><span className="mu">Já pagou</span><b className="big pos">{brl(paid)}</b></div><div className="card"><span className="mu">A receber</span><b className="big">{brl(due)}</b></div></div>
    <p className="mu">Cancelou {hist.filter((h) => h.status === 'cancelado').length} vez(es) • Faltou {hist.filter((h) => h.status === 'nao').length} vez(es)</p>
    <div className="acts" style={{ marginBottom: 12 }}>{c.phone && <><a className="btn sm sec" href={`tel:+55${c.phone}`}>Ligar</a><a className="btn sm sec" href={waLink(c.phone, `Olá, ${c.name}!`)}>WhatsApp</a></>}
      <Link className="btn sm" href={`/painel/agenda/novo?c=${c.id}`}>+ Novo atendimento</Link></div>
    <p className="ct">Histórico</p>
    {!hist.length && <div className="card"><p className="mu" style={{ margin: 0 }}>Sem atendimentos.</p></div>}
    {hist.map((h) => <Link key={h.id} href={`/painel/agenda/${h.id}`} style={{ textDecoration: 'none', color: 'inherit' }}><div className="card"><div className="row"><b>{dmy(h.day)} • {h.hm}</b><span className="pill">{STATUS[h.status]}</span></div>
      <p className="mu" style={{ margin: '4px 0 0' }}>{h.services} • {brl(h.amount)}</p></div></Link>)}
    <form action={saveClient} className="card" style={{ marginTop: 12 }}><p className="ct">Dados do cliente</p><input type="hidden" name="id" value={c.id} />
      <label>Nome<input name="name" required maxLength={80} defaultValue={c.name} /></label>
      <div className="g2"><label>Telefone<input name="phone" inputMode="tel" maxLength={20} defaultValue={c.phone} /></label><label>E-mail<input name="email" type="email" maxLength={200} defaultValue={c.email} /></label></div>
      <button>Salvar</button></form>
    <details><summary><span>Remover cliente</span></summary>
      <p className="mu">Remove só o contato (nome, telefone e e-mail). Os atendimentos e os valores continuam no histórico e nas somas do mês e do ano, como “Cliente removido”. Não tem volta.</p>
      <form action={removeClient}><input type="hidden" name="id" value={c.id} /><label><input type="checkbox" name="confirm" />Entendo que o contato será apagado</label><button className="dg">Remover cliente</button></form></details>
  </>;
}
