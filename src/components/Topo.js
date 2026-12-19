'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { parentOf } from '@/lib/navegacao';

// Topo do painel: nas telas internas, "Voltar" para a página de cima; no Início, o botão Ajustes.
export default function Topo() {
  const path = usePathname(), parent = parentOf(path);
  return <header className="hd">
    {parent ? <Link href={parent} className="back">‹ Voltar</Link> : <h1>✂️ Agenda Pro</h1>}
    {path === '/painel' ? <Link href="/painel/ajustes" className="gear" aria-label="Ajustes">⚙️</Link> : <span />}
  </header>;
}
