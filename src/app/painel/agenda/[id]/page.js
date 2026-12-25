import Link from 'next/link';
import { notFound } from 'next/navigation';
import { q } from '@/server/db';
import { ctx } from '@/server/perfil';
import { pixPayload } from '@/server/pix';
import { REST_LINK_MIN } from '@/server/agenda-core';
import Qr from '@/components/Qr';
import CopyButton from '@/components/CopyButton';
import { brl, dmy, weekday, DOW, waLink, methodLabel } from '@/lib/format';
import { cancelAppointment, markNoShow, receiveRest, confirmDeposit } from '@/server/painel';
import { moveAppointment, addItem, removeItem, arrive, leave, finishService, archiveAppointment, unarchiveAppointment, deleteAppointment } from '@/server/gestao';
import { createRestCharge, verifyRest } from '@/server/restante';
import { renderMsg, templateOf, MSG_LABEL } from '@/lib/mensagens';

export const dynamic = 'force-dynamic';

const MSG = { criado: 'Atendimento criado.', ok: 'Salvo.', dados: 'Confira os campos.', ocupado: 'Já existe um atendimento nesse horário. Escolha outro ou marque “Permitir sobreposição”.', status: 'Este atendimento não pode ser remarcado agora.',
  remarcado: 'Horário alterado.', chegou: 'Chegada registrada.', saiu: 'Saída registrada.', concluido: 'Atendimento concluído. O restante fica em “A receber”.', 'tem-pagamento': 'Há pagamento registrado: use Ocultar ou Cancelar em vez de excluir.',
  'link-ok': 'Link de pagamento gerado. Mostre o QR Code ao cliente.', 'erro-link': 'Não foi possível gerar o link agora. Confira se o Mercado Pago está conectado.', 'sem-restante': 'Não há valor a cobrar (o mínimo é R$ 1,00).',
  'verificado-restante': 'Pagamento do restante encontrado e registrado.', 'sem-pagamento': 'Ainda não encontramos o pagamento.', 'erro-mp': 'Não foi possível consultar o Mercado Pago agora.' };
const STATUS = { aguardando: 'Aguardando o sinal', agendado: 'Agendado', andamento: 'Em andamento', atendido: 'Atendido', nao: 'Faltou', cancelado: 'Cancelado', conflito: 'Pago, horário perdido', expirado: 'Expirado' };
const Hidden = ({ id }) => <input type="hidden" name="id" value={id} />;
const Receive = ({ id, label = 'Recebi o restante', def = 'dinheiro' }) => <form action={receiveRest} className="acts" style={{ marginTop: 0 }}><Hidden id={id} />
  <select name="method" aria-label="Forma de pagamento" defaultValue={def}><option value="dinheiro">Dinheiro</option><option value="pix">Pix</option><option value="cartao">Cartão (maquininha)</option></select><button className="sm">{label}</button></form>;

export default async function Page({ params, searchParams }) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const { u, p } = await ctx();
  if (!/^\d{1,15}$/.test(id)) notFound();
  const [a] = await q(`select a.*, to_char(a.starts_at,'YYYY-MM-DD') as day, to_char(a.starts_at,'HH24:MI') as hm, to_char(a.arrived_at,'DD/MM HH24:MI') as arr, to_char(a.left_at,'DD/MM HH24:MI') as lef,
      (extract(epoch from (a.left_at - a.arrived_at)) / 60)::int as mins, c.id as cid, c.name, c.phone, c.email, c.removed_at
    from appointments a join clients c on c.id=a.client_id where a.user_id=$1 and a.id=$2`, [u.id, id]);
  if (!a) notFound();
  const [items, pays, [mp]] = await Promise.all([
    q('select id, description, amount, kind, charge from appointment_items where appointment_id=$1 order by id', [a.id]),
    q("select kind, amount, method, status, to_char(paid_at at time zone $2,'DD/MM HH24:MI') as at from payments where appointment_id=$1 order by id", [a.id, p.tz]),
    q('select 1 as x from mp_accounts where user_id=$1', [u.id]),
  ]);
  const total = Number(a.amount), paid = pays.filter((x) => x.status === 'aprovado').reduce((s, x) => s + Number(x.amount), 0), rest = Math.max(0, total - paid), restCents = Math.round(rest * 100);
  const live = ['agendado', 'andamento'].includes(a.status), payable = live || (a.status === 'atendido' && !a.paid_on), editable = ['agendado', 'andamento', 'atendido'].includes(a.status);
  const when = `${DOW[weekday(a.day)]}, ${dmy(a.day)} às ${a.hm}`, first = a.name.split(' ')[0];
  const linkFresh = a.rest_link && a.rest_link_at && Date.now() - new Date(a.rest_link_at).getTime() < REST_LINK_MIN * 60000;
  const code = p.pix_key && restCents >= 1 ? pixPayload({ key: p.pix_key, name: p.business, city: p.city, amountCents: restCents, txid: a.code }) : '';
  const vars = { nome: first, data: when, dia: dmy(a.day), hora: a.hm, negocio: p.business, endereco: p.address ? ` Endereço: ${p.address}.` : '', total: brl(total), restante: brl(rest), link: linkFresh ? ` Pague pelo link: ${a.rest_link}` : '', codigo: a.code };
  const msgs = a.phone ? ['confirm', 'remind', ...(rest >= 1 ? ['charge'] : [])].map((k) => [MSG_LABEL[k], renderMsg(templateOf(p, k), vars)]) : [];
  return <>
    <h1>{a.name}</h1>
    {MSG[sp.m] && <p role={['ocupado', 'dados', 'status', 'tem-pagamento', 'erro-link', 'sem-restante', 'sem-pagamento', 'erro-mp'].includes(sp.m) ? 'alert' : 'status'}>{MSG[sp.m]}</p>}
    <div className="card"><div className="row"><span className="big">{when}</span><span className="pill">{STATUS[a.status]}</span></div>
      <p className="mu" style={{ margin: '6px 0 0' }}>{a.removed_at ? <span>Cliente removido</span> : <Link href={`/painel/clientes/${a.cid}`}>Ver cliente</Link>}{a.phone && <> • {a.phone}</>}{a.email && <> • {a.email}</>}</p>
      <p className="mu" style={{ margin: '4px 0 0' }}>Código {a.code}</p>
      {msgs.length > 0 && <div className="acts">{msgs.map(([l, t]) => <a key={l} className="btn sm sec" href={waLink(a.phone, t)}>WhatsApp: {l}</a>)}</div>}</div>

    <div className="card"><p className="ct">Valores</p>
      {items.map((i) => <div className="ln" key={i.id}><span>{i.description} {i.kind === 'material' && <span className="mu">(material{i.charge ? ', cobrado' : ', seu gasto'})</span>}</span>
        <span>{brl(i.amount)}{editable && <form action={removeItem} style={{ display: 'inline' }}><input type="hidden" name="item" value={i.id} /> <button className="sm sec" aria-label="Remover item">🗑️</button></form>}</span></div>)}
      <div className="ln"><b>Total</b><b>{brl(total)}</b></div>
      {pays.map((x, i) => <div className="ln" key={i}><span>{x.kind === 'sinal' ? 'Sinal' : 'Restante'} • {methodLabel(x.method)} • {x.at}{x.status === 'devolvido' ? ' (devolvido)' : ''}</span><span>{brl(x.amount)}</span></div>)}
      <div className="ln"><b>{payable ? 'Falta receber' : 'Saldo'}</b><b>{brl(rest)}</b></div>
      {editable && <form action={addItem} style={{ marginTop: 10 }}><Hidden id={a.id} />
        <div className="g2"><label>Tipo<select name="kind"><option value="servico">Serviço</option><option value="material">Material</option></select></label><label>Valor (R$)<input name="amount" inputMode="decimal" required /></label></div>
        <label>Descrição<input name="description" required maxLength={80} /></label>
        <label><input type="checkbox" name="charge" defaultChecked />Material cobrado do cliente (desmarque se for gasto seu)</label>
        <button className="sec">Adicionar item</button></form>}
    </div>

    {a.status === 'aguardando' && a.pay_mode === 'pix' && <div className="card w"><p className="ct">Sinal por Pix: {brl(a.deposit_amount)}</p>
      <p>{a.pix_informed_at ? 'O cliente avisou que pagou. Confira no seu banco se o Pix de ' + brl(a.deposit_amount) + ' chegou e confirme.' : 'O cliente ainda não avisou que pagou. Se você já recebeu o Pix, pode confirmar mesmo assim.'}</p>
      <form action={confirmDeposit}><Hidden id={a.id} /><button>Confirmar sinal recebido</button></form></div>}
    {payable && restCents >= 1 && <div className="card"><p className="ct">Cobrar o restante: {brl(rest)}</p>
      <details><summary><span>Pix da minha chave (QR Code)</span></summary>
        {code ? <><p className="mu">O cliente lê o QR Code ou usa o “copia e cola”, em qualquer banco. Este Pix não passa pelo Mercado Pago: confira no seu banco e toque em “Recebi”.</p>
          <div style={{ textAlign: 'center' }}><Qr text={code} /></div>
          <p className="link" style={{ marginTop: 8 }}>{code}</p><div className="acts"><CopyButton text={code} label="Copiar código Pix" /></div>
          <Receive id={a.id} label="Recebi o Pix" def="pix" /></>
          : <p className="mu">Cadastre sua chave Pix em <Link href="/painel/ajustes">Ajustes</Link> para gerar o QR Code com o valor exato.</p>}</details>
      <details><summary><span>Link do Mercado Pago (Pix ou cartão)</span></summary>
        {mp ? <><p className="mu">O cliente escolhe Pix ou cartão no Mercado Pago e o pagamento é confirmado sozinho. O Mercado Pago cobra a tarifa dele.</p>
          {linkFresh && <><div style={{ textAlign: 'center' }}><Qr text={a.rest_link} /></div><p className="link" style={{ marginTop: 8 }}>{a.rest_link}</p>
            <div className="acts"><CopyButton text={a.rest_link} label="Copiar link" /><form action={verifyRest}><Hidden id={a.id} /><button className="sm sec">Verificar pagamento</button></form></div></>}
          <form action={createRestCharge}><Hidden id={a.id} /><button className="sec">{linkFresh ? 'Gerar novo link' : 'Gerar link e QR Code'}</button></form></>
          : <p className="mu">Conecte o Mercado Pago em <Link href="/painel/ajustes">Ajustes</Link> para gerar o link.</p>}</details>
      <details><summary><span>Recebi (dinheiro, Pix ou cartão)</span></summary><Receive id={a.id} /></details></div>}

    {live && <div className="card"><p className="ct">No local</p>
      <p className="mu">{a.arr ? `Chegada ${a.arr}` : 'Chegada não registrada'}{a.lef ? ` • Saída ${a.lef}` : ''}{a.mins != null ? ` • ${a.mins} min` : ''}</p>
      <div className="acts"><form action={arrive}><Hidden id={a.id} /><button className="sm sec">Cheguei agora</button></form>
        <form action={leave}><Hidden id={a.id} /><button className="sm sec">Saí agora</button></form>
        <form action={finishService}><Hidden id={a.id} /><button className="sm">{rest >= 0.01 ? 'Concluir (receber depois)' : 'Concluir atendimento'}</button></form>
        <Link className="btn sm sec" href="/painel/checklists">📋 Checklist</Link></div></div>}

    <div className="card"><div className="acts" style={{ marginTop: 0 }}>
      <Link className="btn sm sec" href={`/painel/agenda/${a.id}/recibo`}>{a.status === 'atendido' && a.paid_on ? 'Recibo' : 'Comprovante'} / PDF</Link>
      {live && <form action={markNoShow}><Hidden id={a.id} /><button className="sm sec">Faltou</button></form>}
      {['aguardando', 'agendado', 'conflito'].includes(a.status) && <form action={cancelAppointment}><Hidden id={a.id} /><button className="sm dg">Cancelar</button></form>}
      {!a.archived && ((a.status === 'atendido' && a.paid_on) || a.status === 'nao' || (a.status === 'cancelado' && !pays.some((x) => x.status === 'aprovado' && x.method === 'mercadopago'))) && <form action={archiveAppointment}><Hidden id={a.id} /><button className="sm sec">Ocultar da agenda</button></form>}
      {a.archived && <form action={unarchiveAppointment}><Hidden id={a.id} /><button className="sm">Mostrar na agenda</button></form>}</div></div>

    {live && <div className="card"><p className="ct">Remarcar</p>
      <form action={moveAppointment}><Hidden id={a.id} />
        <div className="g2"><label>Dia<input name="day" type="date" required defaultValue={a.day} /></label><label>Hora<input name="time" type="time" required defaultValue={a.hm} /></label></div>
        <label><input type="checkbox" name="force" />Permitir sobreposição</label><button className="sec">Remarcar</button></form></div>}

    <details><summary><span>Excluir atendimento</span></summary><p className="mu">Só é possível excluir se não houver pagamento registrado. Com pagamento, use Ocultar ou Cancelar.</p>
      <form action={deleteAppointment}><Hidden id={a.id} /><button className="dg">Excluir atendimento</button></form></details>
  </>;
}
