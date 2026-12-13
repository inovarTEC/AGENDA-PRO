import Link from 'next/link';
import Fields from '../fields';
import { signIn } from '@/server/actions';
export default async function Page({ searchParams }) {
  const { m } = await searchParams;
  return <><h1>Entrar</h1>
    {m === 'senha-ok' && <p role="status">Senha alterada. Entre com a nova senha.</p>}
    {m === 'erro' && <p role="alert">Não foi possível entrar. Confira e-mail e senha. Após 5 erros, espere 15 minutos.</p>}
    <form action={signIn}><Fields /><button>Entrar</button></form>
    <p><Link href="/esqueci">Esqueci minha senha</Link></p><Link href="/cadastro">Criar conta</Link></>;
}
