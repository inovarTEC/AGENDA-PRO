import Link from 'next/link';
import { ctx } from '@/server/perfil';
import { deleteAccount } from '@/server/conta';

export const dynamic = 'force-dynamic';

const MSG = { senha: 'Senha incorreta.', texto: 'Digite EXCLUIR para confirmar.', limite: 'Muitas tentativas. Tente de novo mais tarde.', assinatura: 'Não foi possível cancelar sua assinatura agora. Tente de novo em alguns minutos (a conta não foi excluída).' };

export default async function Page({ searchParams }) {
  const { m } = await searchParams;
  await ctx();
  return <>
    <p><Link href="/painel/mais">‹ Mais</Link></p>
    <h1>Excluir minha conta</h1>
    {MSG[m] && <p role="alert">{MSG[m]}</p>}
    <div className="card e"><p><b>Isto não tem volta.</b> Serão apagados: seu cadastro, página de reservas, serviços, clientes, atendimentos, pagamentos registrados, ganhos e gastos, checklists e a conexão com o Mercado Pago. Se houver assinatura ativa, ela é cancelada.</p>
      <p>Antes, <Link href="/painel/backup">baixe um backup</Link> se quiser guardar seus dados. O dinheiro dos sinais já está na sua conta do Mercado Pago e não é afetado.</p></div>
    <form action={deleteAccount} className="card"><label>Sua senha<input name="password" type="password" required autoComplete="current-password" /></label>
      <label>Digite EXCLUIR para confirmar<input name="confirm" required autoComplete="off" /></label><button className="dg">Excluir minha conta para sempre</button></form>
  </>;
}
