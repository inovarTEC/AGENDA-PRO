import Link from 'next/link';
import { q } from '@/server/db';
import { ctx } from '@/server/perfil';
import { nowIn, validDay } from '@/server/agenda-core';
import { listAppointments } from '@/server/lista';
import ApptCard, { isHideable } from '@/components/ApptCard';
import { hideMany } from '@/server/gestao';
import { dayLabel, mondayOf, plusDays, addMonths, validMonth, monthName, daysInMonth, weekday } from '@/lib/format';

export const dynamic = 'force-dynamic';

const MSG = {
  cancelado: 'Atendimento cancelado.', faltou: 'Marcado como falta. O sinal fica com você.', recebido: 'Restante registrado e atendimento fechado.',
  devolvido: 'Sinal marcado como devolvido.', verificado: 'Pagamento encontrado e reserva confirmada.', 'sem-pagamento': 'Ainda não encontramos o pagamento desta reserva.',
  'erro-mp': 'Não foi possível consultar o Mercado Pago agora.', 'sinal-confirmado': 'Sinal confirmado. A reserva está firme e o cliente foi avisado por e-mail.', 'conflito-pix': 'O horário já tinha sido ocupado por outra pessoa. O valor ficou registrado: devolva ao cliente e marque “Sinal devolvido”.', 'sem-pix': 'Esta reserva não está mais aguardando o Pix.',
  arquivado: 'Atendimento oculto da agenda. Ele continua no Resultado.', limpo: 'Tela limpa: os atendimentos foram ocultados e continuam no Resultado.', mostrado: 'Atendimento de volta na agenda.', excluido: 'Atendimento excluído.',
};
const FILTERS = [['hoje', 'Hoje'], ['proximos', 'Próximos'], ['atendidos', 'Atendidos'], ['nao', 'Não atendidos'], ['areceber', 'A receber'], ['atencao', 'Atenção'], ['ocultos', 'Ocultos']];
const LIVE = ['agendado', 'andamento', 'atendido', 'aguardando'];

function pick(f, rows, today, d) {
  switch (f) {
    case 'hoje': return rows.filter((a) => a.day === today && a.status !== 'nao' && a.status !== 'cancelado');
    case 'proximos': return rows.filter((a) => a.day > today && ['aguardando', 'agendado', 'andamento', 'conflito'].includes(a.status));
    case 'atendidos': return rows.filter((a) => a.status === 'atendido');
    case 'nao': return rows.filter((a) => ['nao', 'cancelado'].includes(a.status) || (['agendado', 'andamento'].includes(a.status) && a.day < today));
    case 'areceber': return rows.filter((a) => a.status === 'atendido' && !a.settled);
    case 'atencao': return rows.filter((a) => ['conflito', 'aguardando'].includes(a.status) || (a.status === 'cancelado' && a.has_sinal));
    case 'ocultos': return rows;
    case 'dia': return rows.filter((a) => a.day === d);
    default: return [];
  }
}
const load = (n, full, closed) => (closed ? 'l-x' : n === 0 ? 'l-ok' : n >= full ? 'l-full' : 'l-mid');

export default async function Page({ searchParams }) {
  const sp = await searchParams;
  const { u, p } = await ctx();
  const today = nowIn(p.tz).day, v = ['lista', 'semana', 'mes'].includes(sp.v) ? sp.v : 'lista';
  const days = p.days.map(Number);
  const Tabs = <div className="seg">{[['lista', '📋 Lista'], ['semana', '🗓️ Semana'], ['mes', '📆 Mês']].map(([k, l]) => <Link key={k} className={v === k ? 'on' : ''} href={`/painel/agenda?v=${k}`}>{l}</Link>)}</div>;
  const head = <><div className="row"><h1>Agenda</h1><Link className="btn sm" href="/painel/agenda/novo">+ Novo</Link></div>{MSG[sp.m] && <p role="status">{MSG[sp.m]}</p>}{Tabs}</>;

  if (v === 'lista') {
    const [rows0, hidden] = await Promise.all([listAppointments(u.id, plusDays(today, -60), plusDays(today, 90)), listAppointments(u.id, plusDays(today, -3650), plusDays(today, 90), { archived: true })]);
    const f0 = [...FILTERS.map((x) => x[0]), 'dia'].includes(sp.f) ? sp.f : 'hoje', rows = f0 === 'ocultos' ? hidden : rows0;
    const f = f0, d = validDay(sp.d) ? sp.d : today;
    const list = pick(f, rows, today, d), dayName = FILTERS.find((x) => x[0] === f)?.[1];
    return <>{head}
      <div className="chips">{FILTERS.map(([k, l]) => <Link key={k} className={f === k ? 'on' : ''} href={`/painel/agenda?f=${k}`}>{l} {k === 'ocultos' ? hidden.length : pick(k, rows, today, d).length}</Link>)}</div>
      {(f === 'atendidos' || f === 'nao') && list.some(isHideable) && <form action={hideMany} className="acts" style={{ marginTop: 0 }}><input type="hidden" name="scope" value={f} /><button className="sm sec">Limpar tela ({list.filter(isHideable).length})</button><span className="mu">Oculta os já resolvidos; continuam no Resultado.</span></form>}
      {f === 'ocultos' && <p className="mu">Atendimentos ocultados da agenda. Eles continuam contando no Resultado.</p>}
      {f === 'dia' && <p className="ct">Dia {dayLabel(d)} ({list.length}) • <Link href="/painel/agenda?v=mes">voltar ao calendário</Link></p>}
      {!list.length && <div className="card"><p className="mu" style={{ margin: 0 }}>Nada em “{dayName ?? 'Dia'}”.</p></div>}
      {list.map((a) => <div key={a.id}>{f !== 'hoje' && <p className="mu" style={{ margin: '0 0 4px', fontWeight: 800 }}>{dayLabel(a.day)}</p>}<ApptCard a={a} /></div>)}</>;
  }

  const counts = async (from, to) => new Map((await q(`select to_char(starts_at,'YYYY-MM-DD') as d, count(*)::int as n from appointments
    where user_id=$1 and status = any($4) and (status <> 'aguardando' or hold_expires_at > now()) and starts_at >= $2::date and starts_at < $3::date group by 1`, [u.id, from, to, LIVE])).map((r) => [r.d, r.n]));

  if (v === 'semana') {
    const mon = mondayOf(validDay(sp.s) ? sp.s : today), c = await counts(mon, plusDays(mon, 7));
    return <>{head}
      <div className="nav2"><Link href={`/painel/agenda?v=semana&s=${plusDays(mon, -7)}`}>‹</Link><b>{dayLabel(mon)} a {dayLabel(plusDays(mon, 6))}</b><Link href={`/painel/agenda?v=semana&s=${plusDays(mon, 7)}`}>›</Link></div>
      <div className="wk">{Array.from({ length: 7 }, (_, i) => plusDays(mon, i)).map((d) => { const n = c.get(d) ?? 0, closed = !days.includes(weekday(d));
        return <Link key={d} href={`/painel/agenda?f=dia&d=${d}`} className={load(n, p.full_day, closed)} style={d === today ? { outline: '2px solid var(--pr)' } : undefined}><span>{dayLabel(d)}</span><span>{closed ? 'Folga' : n ? `${n} atend.` : 'Livre'}</span></Link>; })}</div>
      <p className="mu">Verde: livre • Amarelo: com vaga • Vermelho: cheio ({p.full_day}+ atendimentos) • Cinza: folga. Mude o limite em Ajustes.</p></>;
  }

  const m = validMonth(sp.mes) ? sp.mes : today.slice(0, 7), first = `${m}-01`, c = await counts(first, `${addMonths(m, 1)}-01`), pad = (weekday(first) + 6) % 7;
  return <>{head}
    <div className="nav2"><Link href={`/painel/agenda?v=mes&mes=${addMonths(m, -1)}`}>‹</Link><b>{monthName(m)}</b><Link href={`/painel/agenda?v=mes&mes=${addMonths(m, 1)}`}>›</Link></div>
    <div className="cal">{['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'].map((d) => <b key={d}>{d}</b>)}
      {Array.from({ length: pad }, (_, i) => <span key={`p${i}`} />)}
      {Array.from({ length: daysInMonth(m) }, (_, i) => { const d = `${m}-${String(i + 1).padStart(2, '0')}`, n = c.get(d) ?? 0, closed = !days.includes(weekday(d));
        return <Link key={d} href={`/painel/agenda?f=dia&d=${d}`} className={load(n, p.full_day, closed)} style={d === today ? { outline: '2px solid var(--pr)' } : undefined}>{i + 1}{n > 0 && <small>{n}</small>}</Link>; })}</div>
    <p className="mu">Toque num dia para ver os atendimentos. Vermelho: cheio ({p.full_day}+).</p></>;
}
