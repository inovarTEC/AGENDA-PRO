import { ctx } from '@/server/perfil';
import { access, usage, monthNow, PLAN, FREE, LIMIT_TEXT } from '@/server/planos';
import { syncSubscription } from '@/server/assinatura';
import { subscribe, cancelSubscription } from '@/server/billing';
import { brl, dmy } from '@/lib/format';

export const dynamic = 'force-dynamic';

const MSG = {
  retorno: ['status', 'Obrigado! Estamos confirmando a sua assinatura. Se ainda não aparecer ativa, toque em “Verificar assinatura”.'],
  erro: ['alert', 'Não foi possível abrir o pagamento agora. Tente de novo em alguns minutos.'], email: ['alert', 'Informe um e-mail válido para o Mercado Pago.'],
  'ja-assina': ['alert', 'Você já tem uma assinatura ativa. Cancele a atual antes de escolher outro ciclo.'],
  cancelado: ['status', 'Assinatura cancelada. Você mantém o acesso até o fim do período já pago.'], 'erro-cancelar': ['alert', 'Não foi possível cancelar agora. Tente de novo em alguns minutos.'],
};
const Bar = ({ n, max }) => <div className={`bar ${n >= max ? 'full' : n >= max * 0.8 ? 'warn' : ''}`}><i style={{ width: `${Math.min(100, (n / max) * 100)}%` }} /></div>;

export default async function Page({ searchParams }) {
  const sp = await searchParams;
  const { u, p } = await ctx();
  if (sp.m === 'retorno') await syncSubscription(u.id).catch((e) => console.error('sincronizar assinatura', e));
  const [a, use] = await Promise.all([access(u.id), usage(u.id, monthNow(p.tz))]);
  const msg = MSG[sp.m], limit = sp.limite || (sp.m === 'limite-modelo' ? 'services' : '');
  return <>
    <h1>Plano</h1>
    {msg && <p role={msg[0]}>{msg[1]}</p>}
    {limit && FREE[limit] && <p role="alert">Você chegou ao limite do plano grátis: {LIMIT_TEXT[limit]}. Assine para liberar sem limites.</p>}

    <div className="card">
      {a.paid ? <><p className="ct">Seu plano</p><p className="big">Agenda Pro {a.cycle}</p>
        <p className="mu">{a.status === 'authorized' ? `Renova em ${dmy(new Date(a.paidUntil).toISOString().slice(0, 10))}.` : `Cancelada. Acesso até ${dmy(new Date(a.paidUntil).toISOString().slice(0, 10))}.`}</p>
        {a.status === 'authorized' && <form action={cancelSubscription}><button className="sec">Cancelar assinatura</button></form>}</>
        : a.trial ? <><p className="ct">Teste grátis</p><p className="big">{a.trialDays} dia(s) restantes</p><p className="mu">Tudo liberado. Depois do teste você continua no plano grátis, com limites, ou assina.</p></>
        : <><p className="ct">Plano grátis</p><p className="mu">Seu teste terminou. Você continua usando com limites; o que já cadastrou fica guardado.</p></>}
    </div>

    {!a.active && <div className="card"><p className="ct">Uso do plano grátis</p>
      <div className="row"><span>Atendimentos neste mês</span><b>{use.appointments}/{FREE.appointments}</b></div><Bar n={use.appointments} max={FREE.appointments} />
      <div className="row"><span>Serviços</span><b>{use.services}/{FREE.services}</b></div><Bar n={use.services} max={FREE.services} />
      <div className="row"><span>Checklists</span><b>{use.checklists}/{FREE.checklists}</b></div><Bar n={use.checklists} max={FREE.checklists} />
      <p className="mu" style={{ margin: 0 }}>Ao chegar em {FREE.appointments} atendimentos no mês, a página para de aceitar novas reservas até o mês seguinte ou até você assinar.</p></div>}

    {!(a.paid && a.status === 'authorized') && <div className="card"><p className="ct">Assinar o Agenda Pro</p>
      <p className="mu">Reservas e atendimentos ilimitados, serviços e checklists ilimitados. Pagamento recorrente pelo Mercado Pago; cancele quando quiser.</p>
      <form action={subscribe}>
        <label>E-mail da sua conta do Mercado Pago (se for diferente do e-mail de login)<input name="payer_email" type="email" maxLength={200} placeholder={u.email} /></label>
        <div className="g2">
          <div><p className="price">{brl(PLAN.preco.mensal)}</p><p className="mu">por mês</p><button name="cycle" value="mensal">Assinar mensal</button></div>
          <div><p className="price">{brl(PLAN.preco.anual)}</p><p className="mu">por ano (equivale a {brl(PLAN.preco.anual / 12)}/mês)</p><button name="cycle" value="anual">Assinar anual</button></div>
        </div></form></div>}
    <a className="btn sec" href="/painel/plano?m=retorno">Verificar assinatura</a>
  </>;
}
