import Link from 'next/link';
export default function NotFound() {
  return <main className="tab"><h1>Página não encontrada</h1><p>O endereço não existe ou foi removido.</p><Link className="btn" href="/">Voltar ao início</Link></main>;
}
