import { q } from '@/server/db';
import { ctx } from '@/server/perfil';
import { brl, money2 } from '@/lib/format';
import Link from 'next/link';
import { addService, saveService, deleteService } from '@/server/painel';

export const dynamic = 'force-dynamic';

const MSG = { ok: 'Salvo.', dados: 'Confira o nome e o preço (de R$ 1,00 a R$ 5.000,00).', limite: 'Limite de 30 serviços.' };
const Fields = ({ s }) => <>
  <label>Nome<input name="name" required maxLength={60} defaultValue={s?.name ?? ''} placeholder="Ex.: Corte" /></label>
  <label>Preço (R$)<input name="price" required inputMode="decimal" defaultValue={s ? money2(s.price) : ''} placeholder="40,00" /></label>
  <div className="g2">
    <label>Duração (min)<input name="duration" type="number" min="5" max="480" required defaultValue={s?.duration_min ?? 30} /></label>
    <label>Folga depois (min)<input name="buffer" type="number" min="0" max="120" required defaultValue={s?.buffer_min ?? 10} /></label>
  </div></>;

export default async function Page({ searchParams }) {
  const { m } = await searchParams;
  const { u, p } = await ctx();
  const list = await q('select * from services where user_id=$1 order by active desc, id', [u.id]);
  return <>
    <h1>Serviços</h1>
    {MSG[m] && <p role={m === 'ok' ? 'status' : 'alert'}>{MSG[m]}</p>}
    <p className="mu">A folga é o tempo entre um cliente e o próximo (conversa, limpeza). O sinal de cada reserva é {p.deposit_pct}% do total, com mínimo de R$ 1,00.</p>
    <Link className="btn sec" href="/painel/servicos/modelo">Usar o modelo da minha profissão</Link>
    {list.map((s) => <details key={s.id}>
      <summary><span>{s.name}{!s.active && ' (oculto)'}</span><span>{brl(s.price)} • {s.duration_min} min</span></summary>
      <form action={saveService}><input type="hidden" name="id" value={s.id} /><Fields s={s} />
        <label><input type="checkbox" name="active" defaultChecked={s.active} />Aparece na página do cliente</label><button>Salvar</button></form>
      <form action={deleteService}><input type="hidden" name="id" value={s.id} /><button className="dg">Excluir serviço</button></form>
    </details>)}
    <div className="card" style={{ marginTop: 12 }}><p className="ct">Novo serviço</p>
      <form action={addService}><Fields /><button>Adicionar</button></form></div>
  </>;
}
