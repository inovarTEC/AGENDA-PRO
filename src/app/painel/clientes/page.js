import Link from 'next/link';
import { q } from '@/server/db';
import { ctx } from '@/server/perfil';
import { dmy, onlyDigits } from '@/lib/format';

export const dynamic = 'force-dynamic';

const MSG = { removido: 'Cliente removido. O histórico de atendimentos e os valores continuam no Resultado.', dados: 'Não foi possível remover este cliente.' };

export default async function Page({ searchParams }) {
  const sp = await searchParams;
  const { u } = await ctx();
  const term = String(sp.q ?? '').trim().slice(0, 60), digits = onlyDigits(term);
  const like = `%${term.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
  const rows = await q(`select c.id, c.name, c.phone, count(a.id)::int as n, to_char(max(a.starts_at),'YYYY-MM-DD') as last
    from clients c left join appointments a on a.client_id=c.id and a.status in ('agendado','andamento','atendido')
    where c.user_id=$1 and c.removed_at is null and ($2 = '' or c.name ilike $3 or ($4 <> '' and c.phone like '%' || $4 || '%'))
    group by c.id order by lower(c.name) limit 200`, [u.id, term, like, digits]);
  return <>
    <div className="row"><h1>Clientes</h1><Link className="btn sm" href="/painel/agenda/novo">+ Atendimento</Link></div>
    {MSG[sp.m] && <p role={sp.m === 'removido' ? 'status' : 'alert'}>{MSG[sp.m]}</p>}
    <form><label>Buscar por nome ou telefone<input name="q" defaultValue={term} placeholder="Digite e toque em Buscar" /></label><button className="sec">Buscar</button></form>
    <div style={{ marginTop: 12 }}>
      {!rows.length && <div className="card"><p className="mu" style={{ margin: 0 }}>{term ? 'Nenhum cliente encontrado.' : 'Os clientes aparecem aqui quando alguém reserva ou quando você agenda um atendimento.'}</p></div>}
      {rows.map((c) => <Link key={c.id} href={`/painel/clientes/${c.id}`} style={{ textDecoration: 'none', color: 'inherit' }}><div className="card"><div className="row"><b>{c.name}</b><span className="mu">{c.n} atend.</span></div>
        <p className="mu" style={{ margin: '4px 0 0' }}>{c.phone || 'sem telefone'}{c.last ? ` • último ${dmy(c.last)}` : ''}</p></div></Link>)}
    </div></>;
}
