import Link from 'next/link';
import { notFound } from 'next/navigation';
import { q } from '@/server/db';
import { ctx } from '@/server/perfil';
import { brl, dmy, weekday, DOW, waLink } from '@/lib/format';
import { cancelAppointment, markNoShow, receiveRest } from '@/server/painel';
import { moveAppointment, addItem, removeItem, arrive, leave, finishService, archiveAppointment, deleteAppointment } from '@/server/gestao';

export const dynamic = 'force-dynamic';

const MSG = { criado: 'Atendimento criado.', ok: 'Salvo.', dados: 'Confira os campos.', ocupado: 'Já existe um atendimento nesse horário. Escolha outro ou marque “Permitir sobreposição”.', status: 'Este atendimento não pode ser remarcado agora.',
  remarcado: 'Horário alterado.', chegou: 'Chegada registrada.', saiu: 'Saída registrada.', concluido: 'Atendimento concluído. O restante fica em “A receber”.', 'tem-pagamento': 'Há pagamento registrado: use Arquivar ou Cancelar em vez de excluir.' };
const STATUS = { aguardando: 'Aguardando o sinal', agendado: 'Agendado', andamento: 'Em andamento', atendido: 'Atendido', nao: 'Faltou', cancelado: 'Cancelado', conflito: 'Pago, horário perdido', expirado: 'Expirado' };
const Hidden = ({ id }) => <input type="hidden" name="id" value={id} />;

export default async function Page({ params, searchParams }) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const { u, p } = await ctx();
  if (!/^\d{1,15}$/.test(id)) notFound();
  const [a] = await q(`select a.*, to_char(a.starts_at,'YYYY-MM-DD') as day, to_char(a.starts_at,'HH24:MI') as hm, to_char(a.arrived_at,'DD/MM HH24:MI') as arr, to_char(a.left_at,'DD/MM HH24:MI') as lef,
      (extract(epoch from (a.left_at - a.arrived_at)) / 60)::int as mins, c.id as cid, c.name, c.phone, c.email
    from appointments a join clients c on c.id=a.client_id where a.user_id=$1 and a.id=$2`, [u.id, id]);
  if (!a) notFound();
  const [items, pays] = await Promise.all([
    q('select id, description, amount, kind, charge from appointment_items where appointment_id=$1 order by id', [a.id]),
    q("select kind, amount, method, status, to_char(paid_at at time zone $2,'DD/MM HH24:MI') as at from payments where appointment_id=$1 order by id", [a.id, p.tz]),
  ]);
  const total = Number(a.amount), paid = pays.filter((x) => x.status === 'aprovado').reduce((s, x) => s + Number(x.amount), 0), rest = Math.max(0, total - paid);
  const live = ['agendado', 'andamento'].includes(a.status), payable = live || (a.status === 'atendido' && !a.paid_on), editable = ['agendado', 'andamento', 'atendido'].includes(a.status);
  const when = `${DOW[weekday(a.day)]}, ${dmy(a.day)} às ${a.hm}`;
  const wa = a.phone ? waLink(a.phone, `Olá, ${a.name}! Seu horário: ${when}. Total ${brl(total)}${rest > 0 ? `, falta ${brl(rest)}` : ', pago'}.`) : '';
  return <>
    <p><Link href="/painel/agenda">‹ Agenda</Link></p>
    <h1>{a.name}</h1>
    {MSG[sp.m] && <p role={['ocupado', 'dados', 'status', 'tem-pagamento'].includes(sp.m) ? 'alert' : 'status'}>{MSG[sp.m]}</p>}
    <div className="card"><div className="row"><span className="big">{when}</span><span className="pill">{STATUS[a.status]}</span></div>
      <p className="mu" style={{ margin: '6px 0 0' }}><Link href={`/painel/clientes/${a.cid}`}>Ver cliente</Link>{a.phone && <> • <a href={wa}>WhatsApp</a> • {a.phone}</>}{a.email && <> • {a.email}</>}</p>
      <p className="mu" style={{ margin: '4px 0 0' }}>Código {a.code}</p></div>

    <div className="card"><p className="ct">Valores</p>
      {items.map((i) => <div className="ln" key={i.id}><span>{i.description} {i.kind === 'material' && <span className="mu">(material{i.charge ? ', cobrado' : ', seu gasto'})</span>}</span>
        <span>{brl(i.amount)}{editable && <form action={removeItem} style={{ display: 'inline' }}><input type="hidden" name="item" value={i.id} /> <button className="sm sec" aria-label="Remover item">🗑️</button></form>}</span></div>)}
      <div className="ln"><b>Total</b><b>{brl(total)}</b></div>
      {pays.map((x, i) => <div className="ln" key={i}><span>{x.kind === 'sinal' ? 'Sinal' : 'Restante'} • {x.method} • {x.at}{x.status === 'devolvido' ? ' (devolvido)' : ''}</span><span>{brl(x.amount)}</span></div>)}
      <div className="ln"><b>{payable ? 'Falta receber' : 'Saldo'}</b><b>{brl(rest)}</b></div>
      {editable && <form action={addItem} style={{ marginTop: 10 }}><Hidden id={a.id} />
        <div className="g2"><label>Tipo<select name="kind"><option value="servico">Serviço</option><option value="material">Material</option></select></label><label>Valor (R$)<input name="amount" inputMode="decimal" required /></label></div>
        <label>Descrição<input name="description" required maxLength={80} /></label>
        <label><input type="checkbox" name="charge" defaultChecked />Material cobrado do cliente (desmarque se for gasto seu)</label>
        <button className="sec">Adicionar item</button></form>}
    </div>

    {live && <div className="card"><p className="ct">No local</p>
      <p className="mu">{a.arr ? `Chegada ${a.arr}` : 'Chegada não registrada'}{a.lef ? ` • Saída ${a.lef}` : ''}{a.mins != null ? ` • ${a.mins} min` : ''}</p>
      <div className="acts"><form action={arrive}><Hidden id={a.id} /><button className="sm sec">Cheguei agora</button></form>
        <form action={leave}><Hidden id={a.id} /><button className="sm sec">Saí agora</button></form>
        <form action={finishService}><Hidden id={a.id} /><button className="sm">Concluir (receber depois)</button></form></div></div>}

    <div className="card"><div className="acts" style={{ marginTop: 0 }}>
      {payable && <form action={receiveRest}><Hidden id={a.id} /><select name="method" aria-label="Forma de pagamento"><option value="dinheiro">Dinheiro</option><option value="pix">Pix</option><option value="cartao">Cartão</option></select><button className="sm">Recebi o restante</button></form>}
      <Link className="btn sm sec" href={`/painel/agenda/${a.id}/recibo`}>{a.status === 'atendido' && a.paid_on ? 'Recibo' : 'Comprovante'} / PDF</Link>
      {live && <form action={markNoShow}><Hidden id={a.id} /><button className="sm sec">Faltou</button></form>}
      {['aguardando', 'agendado', 'conflito'].includes(a.status) && <form action={cancelAppointment}><Hidden id={a.id} /><button className="sm dg">Cancelar</button></form>}
      {a.status === 'atendido' && a.paid_on && <form action={archiveAppointment}><Hidden id={a.id} /><button className="sm sec">Arquivar</button></form>}</div></div>

    {live && <div className="card"><p className="ct">Remarcar</p>
      <form action={moveAppointment}><Hidden id={a.id} />
        <div className="g2"><label>Dia<input name="day" type="date" required defaultValue={a.day} /></label><label>Hora<input name="time" type="time" required defaultValue={a.hm} /></label></div>
        <label><input type="checkbox" name="force" />Permitir sobreposição</label><button className="sec">Remarcar</button></form></div>}

    <details><summary><span>Excluir atendimento</span></summary><p className="mu">Só é possível excluir se não houver pagamento registrado. Com pagamento, use Arquivar ou Cancelar.</p>
      <form action={deleteAppointment}><Hidden id={a.id} /><button className="dg">Excluir atendimento</button></form></details>
  </>;
}
