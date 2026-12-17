import Link from 'next/link';
import { ctx } from '@/server/perfil';
import { nowIn } from '@/server/agenda-core';
import { summary, periodRange, entriesIn, paymentsIn, materialsIn, CATEGORIES } from '@/server/resultado';
import { addEntry, deleteEntry } from '@/server/gestao';
import { brl, dmy, methodLabel, monthName, addMonths, validMonth } from '@/lib/format';

export const dynamic = 'force-dynamic';

const MSG = { ok: 'Lançamento salvo.', apagado: 'Lançamento apagado.', dados: 'Confira a descrição, o valor (até R$ 10.000.000) e a data (não pode ser futura).' };

export default async function Page({ searchParams }) {
  const sp = await searchParams;
  const { u, p } = await ctx();
  const today = nowIn(p.tz).day, year = sp.p === 'ano';
  const m = validMonth(sp.mes) ? sp.mes : today.slice(0, 7), y = /^\d{4}$/.test(sp.y ?? '') ? sp.y : today.slice(0, 4);
  const key = year ? y : m, { from, to } = periodRange(year ? 'ano' : 'mes', key);
  const [s, pays, entries, mats] = await Promise.all([summary(u.id, p.tz, from, to), paymentsIn(u.id, p.tz, from, to), entriesIn(u.id, from, to), materialsIn(u.id, from, to)]);
  const prev = year ? `/painel/resultado?p=ano&y=${Number(y) - 1}` : `/painel/resultado?mes=${addMonths(m, -1)}`, next = year ? `/painel/resultado?p=ano&y=${Number(y) + 1}` : `/painel/resultado?mes=${addMonths(m, 1)}`;
  const q2 = year ? `p=ano&y=${y}` : `mes=${m}`;
  return <>
    <h1>Resultado</h1>
    {MSG[sp.m] && <p role={sp.m === 'dados' ? 'alert' : 'status'}>{MSG[sp.m]}</p>}
    <div className="seg"><Link className={!year ? 'on' : ''} href={`/painel/resultado?mes=${today.slice(0, 7)}`}>Mês</Link><Link className={year ? 'on' : ''} href={`/painel/resultado?p=ano&y=${today.slice(0, 4)}`}>Ano</Link></div>
    <div className="nav2"><Link href={prev}>‹</Link><b>{year ? y : monthName(m)}</b><Link href={next}>›</Link></div>
    <div className="kpi">
      <div className="card"><span className="mu">Ganhos</span><b className="big pos">{brl(s.earn / 100)}</b></div>
      <div className="card"><span className="mu">Gastos</span><b className="big">{brl(s.spendTotal / 100)}</b></div>
      <div className="card"><span className="mu">{s.profit < 0 ? 'Prejuízo' : 'Lucro'}</span><b className={`big ${s.profit < 0 ? 'neg' : 'pos'}`}>{brl(s.profit / 100)}</b></div>
      <div className="card"><span className="mu">A receber</span><b className="big">{brl(s.receivable / 100)}</b></div>
    </div>
    <div className="card"><p className="ct">Cancelamentos e faltas</p>
      <div className="ln"><span>Cancelamentos</span><b>{s.cancelled}{s.byClient ? ` (${s.byClient} pelo cliente)` : ''}</b></div>
      <div className="ln"><span>Faltas</span><b>{s.noshow}</b></div>
      <div className="ln"><span>Sinais retidos (faltas)</span><b>{brl(s.retained / 100)}</b></div>
      <div className="ln"><span>Valores a devolver (cancelados)</span><b>{brl(s.toReturn / 100)}</b></div></div>
    {s.margin !== null && <p className="mu">{s.margin}% do que você ganhou ficou com você. Ganhos contam quando o dinheiro entra (sinal e restante); a tarifa do Mercado Pago não é descontada aqui.</p>}
    {s.spend.length > 0 && <div className="card"><p className="ct">Onde foi o dinheiro</p>{s.spend.map(([c, v]) => <div className="ln" key={c}><span>{c}</span><span>{brl(v / 100)} ({Math.round((v / s.spendTotal) * 100)}%)</span></div>)}</div>}
    <div className="acts" style={{ marginBottom: 12 }}><Link className="btn sm sec" href={`/painel/resultado/relatorio?${q2}`}>Relatório (PDF)</Link><a className="btn sm sec" href={`/painel/resultado/csv?${q2}`}>Exportar CSV</a></div>

    <div className="card" id="registrar"><p className="ct">Registrar ganho</p>
      <form action={addEntry}><input type="hidden" name="kind" value="ganho" />
        <label>Descrição<input name="description" required maxLength={80} placeholder="Ex.: Venda de pomada" /></label>
        <div className="g2"><label>Valor (R$)<input name="amount" required inputMode="decimal" /></label><label>Data<input name="date" type="date" required max={today} defaultValue={today} /></label></div><button>Registrar ganho</button></form></div>
    <div className="card"><p className="ct">Registrar gasto</p>
      <form action={addEntry}><input type="hidden" name="kind" value="gasto" />
        <label>Descrição<input name="description" required maxLength={80} placeholder="Ex.: Máquina de corte" /></label>
        <div className="g2"><label>Valor (R$)<input name="amount" required inputMode="decimal" /></label><label>Data<input name="date" type="date" required max={today} defaultValue={today} /></label></div>
        <div className="g2"><label>Categoria<select name="category">{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></label><label>Parcelas no cartão<input name="parts" type="number" min="1" max="24" defaultValue="1" /></label></div>
        <button>Registrar gasto</button></form></div>

    <details><summary><span>Recebimentos ({pays.length})</span></summary>{pays.map((x) => <div className="ln" key={x.id}><span>{dmy(x.day)} • {x.name} • {x.kind === 'sinal' ? 'sinal' : 'restante'} ({methodLabel(x.method)})</span><span>{brl(x.amount)}</span></div>)}</details>
    <details open><summary><span>Lançamentos ({entries.length})</span></summary>{!entries.length && <p className="mu">Nenhum lançamento no período.</p>}
      {entries.map((e) => <div className="ln" key={e.id}><span>{dmy(e.day)} • {e.description}{e.kind === 'gasto' && e.category ? ` • ${e.category}` : ''}{e.parts > 1 ? ` (${e.part}/${e.parts})` : ''}</span>
        <span className={e.kind === 'ganho' ? 'pos' : ''} style={e.kind === 'ganho' ? { color: 'var(--ac)' } : undefined}>{e.kind === 'ganho' ? '+' : '−'}{brl(e.amount)}<form action={deleteEntry} style={{ display: 'inline' }}><input type="hidden" name="id" value={e.id} /> <button className="sm sec" aria-label="Apagar lançamento">🗑️</button></form></span></div>)}
      {entries.some((e) => e.parts > 1) && <p className="mu">Apagar uma parcela apaga todas as parcelas da compra.</p>}</details>
    <details><summary><span>Materiais de atendimentos ({mats.length})</span></summary>{mats.map((x) => <div className="ln" key={x.id}><span>{dmy(x.day)} • {x.description} • {x.name}</span><span>{brl(x.amount)}</span></div>)}</details>
  </>;
}
