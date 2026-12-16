import { ctx } from '@/server/perfil';
import { nowIn } from '@/server/agenda-core';
import { summary, periodRange, entriesIn, paymentsIn, materialsIn } from '@/server/resultado';
import PrintButton from '@/components/PrintButton';
import { brl, dmy, methodLabel, monthName, validMonth } from '@/lib/format';

export const dynamic = 'force-dynamic';

// Relatório do período para imprimir ou salvar em PDF.
export default async function Page({ searchParams }) {
  const sp = await searchParams;
  const { u, p } = await ctx();
  const today = nowIn(p.tz).day, year = sp.p === 'ano', m = validMonth(sp.mes) ? sp.mes : today.slice(0, 7), y = /^\d{4}$/.test(sp.y ?? '') ? sp.y : today.slice(0, 4);
  const { from, to } = periodRange(year ? 'ano' : 'mes', year ? y : m);
  const [s, pays, entries, mats] = await Promise.all([summary(u.id, p.tz, from, to), paymentsIn(u.id, p.tz, from, to), entriesIn(u.id, from, to), materialsIn(u.id, from, to)]);
  return <main className="tab">
    <div className="card"><h1>Relatório de {year ? y : monthName(m)}</h1><p className="mu">{p.business} • gerado em {dmy(today)}</p>
      <div className="ln"><span>Ganhos</span><b>{brl(s.earn / 100)}</b></div><div className="ln"><span>Gastos</span><b>{brl(s.spendTotal / 100)}</b></div>
      <div className="ln"><b>{s.profit < 0 ? 'Prejuízo' : 'Lucro'}</b><b>{brl(s.profit / 100)}</b></div><div className="ln"><span>A receber (concluídos)</span><span>{brl(s.receivable / 100)}</span></div>
      <h2 style={{ marginTop: 14 }}>Recebimentos</h2>{pays.map((x) => <div className="ln" key={x.id}><span>{dmy(x.day)} • {x.name} • {x.kind} ({methodLabel(x.method)})</span><span>{brl(x.amount)}</span></div>)}
      {entries.filter((e) => e.kind === 'ganho').map((e) => <div className="ln" key={e.id}><span>{dmy(e.day)} • {e.description}</span><span>{brl(e.amount)}</span></div>)}
      <h2 style={{ marginTop: 14 }}>Gastos</h2>{entries.filter((e) => e.kind === 'gasto').map((e) => <div className="ln" key={e.id}><span>{dmy(e.day)} • {e.description} • {e.category}{e.parts > 1 ? ` (${e.part}/${e.parts})` : ''}</span><span>{brl(e.amount)}</span></div>)}
      {mats.map((x) => <div className="ln" key={x.id}><span>{dmy(x.day)} • {x.description} • Material ({x.name})</span><span>{brl(x.amount)}</span></div>)}
      <p className="mu" style={{ marginTop: 12 }}>Relatório de controle feito com os lançamentos informados; não substitui nota fiscal nem a orientação de um contador.</p></div>
    <PrintButton />
  </main>;
}
