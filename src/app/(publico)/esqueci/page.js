import Link from 'next/link';
import { forgotPassword } from '@/server/actions';
const msg = { ok: 'Se existir uma conta com este e-mail, enviamos um link para criar uma nova senha. Veja também o spam.', dados: 'Informe um e-mail válido.', limite: 'Muitas tentativas. Tente de novo mais tarde.' };
export default async function Page({ searchParams }) {
  const { m } = await searchParams;
  return <><h1>Esqueci minha senha</h1>{msg[m] && <p role="status">{msg[m]}</p>}
    <form action={forgotPassword}><label>E-mail<input name="email" type="email" required autoComplete="email" /></label><button>Enviar link</button></form>
    <Link href="/entrar">Voltar para entrar</Link></>;
}
