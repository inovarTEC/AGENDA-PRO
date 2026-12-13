import { notFound } from 'next/navigation';
import { requireUser } from '@/server/user';
import { recent } from '@/server/erros';

export const dynamic = 'force-dynamic';

// Só o e-mail definido em ADMIN_EMAIL enxerga esta página.
export default async function Page() {
  const u = await requireUser();
  if (!process.env.ADMIN_EMAIL || process.env.ADMIN_EMAIL.trim().toLowerCase() !== u.email) notFound();
  const rows = await recent();
  return <main className="tab"><h1>Erros do servidor</h1><p className="mu">Últimos 100, guardados por 30 dias. Sem dados pessoais.</p>
    {!rows.length && <div className="card"><p style={{ margin: 0 }}>Nenhum erro registrado.</p></div>}
    {rows.map((r) => <details key={r.id}><summary><span>{r.at} • {r.place || 'servidor'}</span></summary><p><b>{r.message}</b></p><pre style={{ whiteSpace: 'pre-wrap', fontSize: 11 }}>{r.stack}</pre></details>)}</main>;
}
