'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { parentOf } from '@/lib/navegacao';

// Topo do painel: nas telas internas, "Voltar" para a página de cima; no Início, o botão Ajustes.
export default function Topo({ brand }) {
  const path = usePathname(), parent = parentOf(path);
  return <header className="hd">
    {parent ? <Link href={parent} className="back">‹ Voltar</Link> : <div className="brand">{brand?.logo && <img src={brand.logo} alt="" width="32" height="32" />}<h1>{brand?.name || 'Agenda Pro'}</h1></div>}
    {path === '/painel' ? <Link href="/painel/ajustes" className="gear" aria-label="Ajustes">⚙️</Link> : <span />}
  </header>;
}
