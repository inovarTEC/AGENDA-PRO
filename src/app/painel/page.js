import Link from 'next/link';
import { ctx } from '@/server/perfil';
import { nowIn } from '@/server/agenda-core';
import { summary, periodRange } from '@/server/resultado';
import { notices } from '@/server/avisos';
import { listAppointments } from '@/server/lista';
import { access, usage, FREE } from '@/server/planos';
import { snoozeNotice } from '@/server/gestao';
import ApptCard from '@/components/ApptCard';
import { brl, monthName } from '@/lib/format';

export const dynamic = 'force-dynamic';

const MSG = { ok: 'Feito.' };

export default async function Page({ searchParams }) {
  const sp = await searchParams;
  const { u, p } = await ctx();
  const today = nowIn(p.tz).day, month = today.slice(0, 7), { from, to } = periodRange('mes', month);
  const [s, list, all, acc, use] = await Promise.all([summary(u.id, p.tz, from, to), listAppointments(u.id, today, today), notices(u.id, p), access(u.id), usage(u.id, month)]);
  const shown = sp.todos ? all : all.slice(0, 5);
  const act = list.filter((a) => ['agendado', 'andamento', 'atendido', 'aguardando', 'conflito'].includes(a.status));
  return <>
    <h1>Início</h1>
    {MSG[sp.m] && <p role="status">{MSG[sp.m]}</p>}
    {acc.trial && <div className="card"><div className="note"><p>🎁 Teste grátis: {acc.trialDays} dia(s) restantes, com tudo liberado.</p><Link className="btn sm sec" href="/painel/plano">Ver planos</Link></div></div>}
    {!acc.active && <div className={`card ${use.appointments >= FREE.appointments ? 'w' : ''}`}><div className="note"><p>Plano grátis: {use.appointments}/{FREE.appointments} atendimentos neste mês.</p><Link className="btn sm" href="/painel/plano">Assinar</Link></div></div>}
    <p className="ct">Resumo de {monthName(month)}</p>
    <div className="kpi">
      <div className="card"><span className="mu">Ganhos</span><b className="big pos">{brl(s.earn / 100)}</b></div>
      <div className="card"><span className="mu">Gastos</span><b className="big">{brl(s.spendTotal / 100)}</b></div>
      <div className="card"><span className="mu">Lucro</span><b className={`big ${s.profit < 0 ? 'neg' : 'pos'}`}>{brl(s.profit / 100)}</b></div>
      <div className="card"><span className="mu">A receber</span><b className="big">{brl(s.receivable / 100)}</b></div>
    </div>
    <p className="ct">Atalhos</p>
    <div className="g2" style={{ marginBottom: 12 }}>
      <Link className="btn" href="/painel/agenda/novo">📅 Novo atendimento</Link>
      <Link className="btn sec" href="/painel/resultado#registrar">💰 Ganho ou gasto</Link>
      <Link className="btn sec" href="/painel/checklists">📋 Checklist</Link>
      <Link className="btn sec" href="/painel/clientes">👥 Clientes</Link>
    </div>
    {shown.length > 0 && <><p className="ct">Avisos ({all.length})</p>
      {shown.map((n) => <div key={n.key} className={`card ${n.tone}`}><div className="note"><p>{n.text}</p><Link className="btn sm sec" style={{ width: 'auto' }} href={n.href}>Abrir</Link></div>
        {n.snooze && <div className="acts">
          <form action={snoozeNotice}><input type="hidden" name="key" value={n.key} /><input type="hidden" name="days" value="1" /><button className="sm sec">Lembrar amanhã</button></form>
          <form action={snoozeNotice}><input type="hidden" name="key" value={n.key} /><input type="hidden" name="days" value="7" /><button className="sm sec">Dispensar</button></form></div>}</div>)}
      {!sp.todos && all.length > 5 && <Link className="btn sec" href="/painel?todos=1">Ver mais avisos</Link>}</>}
    <p className="ct" style={{ marginTop: 12 }}>Hoje ({act.length})</p>
    {!act.length && <div className="card"><p className="mu" style={{ margin: 0 }}>Nenhum atendimento para hoje.</p></div>}
    {act.map((a) => <ApptCard key={a.id} a={a} />)}
  </>;
}
