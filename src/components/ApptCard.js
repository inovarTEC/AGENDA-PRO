import Link from 'next/link';
import { brl, waLink } from '@/lib/format';
import { cancelAppointment, markNoShow, receiveRest, refundDeposit, verifyPayment, confirmDeposit } from '@/server/painel';
import { archiveAppointment, unarchiveAppointment } from '@/server/gestao';

const LABEL = { aguardando: '⏳ Aguardando o sinal', agendado: 'Agendado', andamento: '🔧 Em andamento', atendido: 'Atendido', conflito: '⚠️ Pago, horário perdido', cancelado: 'Cancelado', nao: 'Faltou' };
const Hidden = ({ id }) => <input type="hidden" name="id" value={id} />;

// Pode sair da tela: já resolvido (pago, falta ou cancelado sem sinal a devolver). Ocultar não apaga nada: o atendimento continua no Resultado.
export const isHideable = (a) => !a.archived && ((a.status === 'atendido' && a.settled) || a.status === 'nao' || (a.status === 'cancelado' && !a.has_mp));

// Cartão de atendimento da Agenda e do Início. Toque no nome para abrir os detalhes.
export default function ApptCard({ a }) {
  const total = Number(a.amount), paid = Number(a.paid), rest = Math.max(0, total - paid);
  const tone = a.status === 'conflito' ? 'e' : ['aguardando', 'cancelado'].includes(a.status) || (a.status === 'atendido' && !a.settled) ? 'w' : '';
  const live = ['agendado', 'andamento'].includes(a.status), payable = (live || (a.status === 'atendido' && !a.settled)) && rest > 0;
  return <div className={`card ${tone}`}>
    <div className="row"><span className="big">{a.t1}</span>
      <span className={`pill ${tone}`}>{a.status === 'aguardando' && a.pay_mode === 'pix' ? (a.pix_informed ? '💬 Cliente informou o Pix' : '⏳ Aguardando o Pix') : live && a.settled ? '✅ Pago' : a.status === 'agendado' && a.has_sinal ? '✅ Sinal pago' : a.status === 'atendido' && a.settled ? '✅ Pago' : LABEL[a.status]}</span></div>
    <p style={{ margin: '6px 0 0', fontWeight: 800 }}><Link href={`/painel/agenda/${a.id}`}>{a.name}</Link></p>
    <p className="mu" style={{ margin: 0 }}>{a.services}</p>
    <p className="mu" style={{ margin: '4px 0 0' }}>Total {brl(total)} • Pago {brl(paid)}{payable ? ` • Falta ${brl(rest)}` : ''}</p>
    {a.phone && <p className="mu" style={{ margin: '4px 0 0' }}><a href={waLink(a.phone, `Olá, ${a.name}! Aqui é sobre o seu horário das ${a.t1}.`)}>WhatsApp</a> • {a.phone}</p>}
    {a.status === 'aguardando' && a.pay_mode === 'pix' && <p className="mu" style={{ margin: '6px 0 0' }}>{a.pix_informed ? 'O cliente diz que pagou o sinal por Pix. Confira no seu banco e confirme.' : 'O cliente ainda vai pagar o sinal por Pix.'} O horário fica reservado por mais {a.hold_left} min.</p>}
    {a.status === 'aguardando' && a.pay_mode !== 'pix' && <p className="mu" style={{ margin: '6px 0 0' }}>O horário fica reservado por mais {a.hold_left} min enquanto o cliente paga; depois volta a ficar livre.</p>}
    {a.status === 'conflito' && <p style={{ margin: '6px 0 0' }}>O cliente pagou depois que o horário foi liberado e outro cliente já o ocupa. Devolva o sinal pelo Mercado Pago e marque abaixo.</p>}
    {a.status === 'cancelado' && a.has_sinal && <p className="mu" style={{ margin: '6px 0 0' }}>Existe um sinal pago nesta reserva. Devolva pelo Mercado Pago, se for o caso, e marque abaixo.</p>}
    <div className="acts">
      {payable && <form action={receiveRest}><Hidden id={a.id} />
        <select name="method" aria-label="Forma de pagamento"><option value="dinheiro">Dinheiro</option><option value="pix">Pix</option><option value="cartao">Cartão</option></select>
        <button className="sm">Recebi o restante</button></form>}
      {['agendado', 'andamento'].includes(a.status) && <form action={markNoShow}><Hidden id={a.id} /><button className="sm sec">Faltou</button></form>}
      {a.status === 'aguardando' && a.pay_mode === 'pix' && <form action={confirmDeposit}><Hidden id={a.id} /><button className="sm">Confirmar sinal recebido</button></form>}
      {a.status === 'aguardando' && a.pay_mode !== 'pix' && <form action={verifyPayment}><Hidden id={a.id} /><button className="sm sec">Verificar pagamento</button></form>}
      {(a.status === 'conflito' || (a.status === 'cancelado' && a.has_sinal)) && <form action={refundDeposit}><Hidden id={a.id} /><button className="sm">Sinal devolvido</button></form>}
      {isHideable(a) && <form action={archiveAppointment}><Hidden id={a.id} /><button className="sm sec">Ocultar</button></form>}
      {a.archived && <form action={unarchiveAppointment}><Hidden id={a.id} /><button className="sm">Mostrar de novo</button></form>}
      {['aguardando', 'agendado', 'conflito'].includes(a.status) && <form action={cancelAppointment}><Hidden id={a.id} /><button className="sm dg">Cancelar</button></form>}
    </div></div>;
}
