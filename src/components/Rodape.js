import Link from 'next/link';

export default function Rodape() {
  return <p className="foot"><Link href="/termos">Termos de uso</Link>•<Link href="/privacidade">Política de privacidade</Link></p>;
}
