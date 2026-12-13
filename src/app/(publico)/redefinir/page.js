import Link from 'next/link';
import { resetPassword } from '@/server/actions';
const msg = { erro: 'Link inválido ou vencido. Peça um novo.', dados: 'A senha precisa ter pelo menos 8 caracteres.' };
export default async function Page({ searchParams }) {
  const { token, m } = await searchParams;
  return <><h1>Nova senha</h1>{msg[m] && <p role="alert">{msg[m]} {m === 'erro' && <Link href="/esqueci">Pedir novo link</Link>}</p>}
    <form action={resetPassword}><input type="hidden" name="token" value={token ?? ''} />
      <label>Nova senha<input name="password" type="password" required minLength={8} autoComplete="new-password" /></label><button>Salvar nova senha</button></form></>;
}
