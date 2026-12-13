import Link from 'next/link';
import Fields from '../fields';
import { signUp } from '@/server/actions';
import { PLAN } from '@/server/planos';
const msg = {
  ok: 'Se este e-mail ainda não tiver conta confirmada, o link chegará em instantes. Veja também o spam. Para pedir outro, espere 1 minuto.',
  dados: 'Informe um e-mail válido e uma senha com pelo menos 8 caracteres.',
  aceite: 'Para criar a conta, aceite os Termos de uso e a Política de privacidade.',
  envio: 'O e-mail não pôde ser enviado. Tente de novo em alguns minutos.',
  descartavel: 'Use um e-mail pessoal ou profissional; e-mails temporários não são aceitos.',
  limite: 'Muitos cadastros deste endereço. Tente de novo mais tarde.',
};
export default async function Page({ searchParams }) {
  const { m } = await searchParams;
  return <><h1>Criar conta</h1><p className="mu">Teste grátis de {PLAN.trialDays} dias com tudo liberado. Depois, continue no plano grátis ou assine.</p>
    {msg[m] && <p role={m === 'ok' ? 'status' : 'alert'}>{msg[m]}</p>}
    <form action={signUp}><Fields />
      <label className="days"><span style={{ display: 'flex', alignItems: 'flex-start' }}><input type="checkbox" name="accept" required />Li e aceito os <Link href="/termos">Termos de uso</Link> e a <Link href="/privacidade">Política de privacidade</Link>.</span></label>
      <button>Criar conta</button></form><Link href="/entrar">Já tenho conta</Link></>;
}
