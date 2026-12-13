import Link from 'next/link';
import Fields from '../fields';
import { confirmEmail } from '@/server/actions';
export default async function Page({ searchParams }) {
  const { token, m } = await searchParams;
  return <><h1>Confirmar e-mail</h1><p>Digite a senha que você criou no cadastro.</p>
    {m && <p role="alert">Senha incorreta ou link vencido. <Link href="/cadastro">Pedir um novo link</Link></p>}
    <form action={confirmEmail}><input type="hidden" name="token" value={token ?? ''} /><Fields email={false} /><button>Confirmar e entrar</button></form></>;
}
