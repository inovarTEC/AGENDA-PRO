'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

const items = [
  { href: '/painel', icon: '📊', label: 'Início', exact: true },
  { href: '/painel/agenda', icon: '📅', label: 'Agenda' },
  { href: '/painel/clientes', icon: '👥', label: 'Clientes' },
  { href: '/painel/resultado', icon: '💰', label: 'Resultado' },
];
export default function Nav() {
  const p = usePathname();
  const on = (i) => (i.exact ? p === i.href : p.startsWith(i.href));
  return <nav>{items.map((i) => <Link key={i.href} href={i.href} className={on(i) ? 'on' : ''}><i>{i.icon}</i>{i.label}</Link>)}</nav>;
}
