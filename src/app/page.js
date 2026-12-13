import Link from 'next/link';
import { redirect } from 'next/navigation';
import { currentUser } from '@/server/auth';
import { PLAN, FREE } from '@/server/planos';
import Rodape from '@/components/Rodape';
import { brl } from '@/lib/format';

export const dynamic = 'force-dynamic';

export default async function Page({ searchParams }) {
  const { m } = await searchParams;
  if (await currentUser()) redirect('/painel');
  return <main className="tab"><div className="hero"><h1>✂️ Agenda Pro</h1>
    <p>Sua agenda online com sinal pelo Mercado Pago: o cliente escolhe o horário, paga o sinal e a reserva se confirma sozinha.</p></div>
    {m === 'conta-excluida' && <p role="status">Sua conta e seus dados foram excluídos.</p>}
    <Link className="btn" href="/cadastro">Começar com {PLAN.trialDays} dias grátis</Link><Link className="btn sec" href="/entrar">Entrar</Link>
    <div className="card" style={{ marginTop: 18 }}><p className="ct">Planos</p>
      <div className="ln"><span><b>Grátis</b><br /><span className="mu">{FREE.appointments} atendimentos/mês, {FREE.services} serviços</span></span><b>{brl(0)}</b></div>
      <div className="ln"><span><b>Mensal</b><br /><span className="mu">Tudo ilimitado</span></span><b>{brl(PLAN.preco.mensal)}/mês</b></div>
      <div className="ln"><span><b>Anual</b><br /><span className="mu">Tudo ilimitado</span></span><b>{brl(PLAN.preco.anual)}/ano</b></div></div>
    <Rodape /></main>;
}
