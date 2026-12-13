import { q } from '@/server/db';
import { ctx } from '@/server/perfil';
import { createChecklist, addCheckItem, toggleCheckItem, moveCheckItem, deleteCheckItem, resetChecklist, deleteChecklist } from '@/server/gestao';

export const dynamic = 'force-dynamic';

const MSG = { ok: 'Salvo.', dados: 'Informe um nome.', limite: 'Limite atingido (30 checklists, 50 etapas em cada).' };

export default async function Page({ searchParams }) {
  const { m } = await searchParams;
  const { u } = await ctx();
  const lists = await q('select id, name from checklists where user_id=$1 order by id', [u.id]);
  const items = await q('select id, checklist_id, text, done from checklist_items where user_id=$1 order by pos, id', [u.id]);
  return <>
    <h1>Checklists</h1>
    {MSG[m] && <p role={m === 'ok' ? 'status' : 'alert'}>{MSG[m]}</p>}
    <p className="mu">Uma lista de etapas para cada serviço (ex.: abertura da barbearia, higienização). Marque ao fazer e reinicie para usar de novo.</p>
    <form action={createChecklist} className="card"><label>Novo checklist<input name="name" required maxLength={60} placeholder="Ex.: Abrir a barbearia" /></label><button>Criar checklist</button></form>
    {lists.map((l) => { const its = items.filter((i) => String(i.checklist_id) === String(l.id)), done = its.filter((i) => i.done).length;
      return <details key={l.id} open><summary><span>{l.name}</span><span>{done}/{its.length}</span></summary>
        <div className="bar"><i style={{ width: `${its.length ? (done / its.length) * 100 : 0}%` }} /></div>
        {its.map((i) => <div className="ck" key={i.id}>
          <form action={toggleCheckItem}><input type="hidden" name="id" value={i.id} /><button className="sm sec" aria-label={i.done ? 'Desmarcar' : 'Marcar'}>{i.done ? '✅' : '⬜'}</button></form>
          <span className={`t ${i.done ? 'done' : ''}`}>{i.text}</span>
          <form action={moveCheckItem}><input type="hidden" name="id" value={i.id} /><input type="hidden" name="dir" value="up" /><button className="sm sec" aria-label="Subir">↑</button></form>
          <form action={moveCheckItem}><input type="hidden" name="id" value={i.id} /><input type="hidden" name="dir" value="down" /><button className="sm sec" aria-label="Descer">↓</button></form>
          <form action={deleteCheckItem}><input type="hidden" name="id" value={i.id} /><button className="sm sec" aria-label="Apagar etapa">🗑️</button></form></div>)}
        <form action={addCheckItem} className="ck"><input type="hidden" name="id" value={l.id} /><input name="text" required maxLength={100} placeholder="Nova etapa" style={{ margin: 0 }} /><button className="sm" style={{ margin: 0 }}>+</button></form>
        <div className="acts"><form action={resetChecklist}><input type="hidden" name="id" value={l.id} /><button className="sm sec">Reiniciar etapas</button></form>
          <form action={deleteChecklist}><input type="hidden" name="id" value={l.id} /><button className="sm dg">Apagar lista</button></form></div></details>; })}
  </>;
}
