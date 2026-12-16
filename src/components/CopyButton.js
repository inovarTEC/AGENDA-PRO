'use client';
import { useState } from 'react';

// Copia um texto (código Pix ou link) para a área de transferência.
export default function CopyButton({ text, label = 'Copiar' }) {
  const [done, setDone] = useState(false);
  return <button type="button" className="sm sec" onClick={async () => { try { await navigator.clipboard.writeText(text); setDone(true); setTimeout(() => setDone(false), 2000); } catch { /* sem permissão */ } }}>{done ? 'Copiado!' : label}</button>;
}
