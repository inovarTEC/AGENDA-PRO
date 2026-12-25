'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { informPix } from '@/server/publico';

// O cliente avisa que pagou o sinal por Pix. O profissional confere no banco dele e confirma.
export default function JaPaguei({ slug, code }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  async function go() {
    setBusy(true); setMsg('');
    try { const r = await informPix(slug, code); if (r.ok) { router.refresh(); return; } setMsg(r.message); } catch { setMsg('Algo deu errado. Tente de novo.'); }
    setBusy(false);
  }
  return <><button type="button" disabled={busy} onClick={go}>{busy ? 'Enviando…' : 'Já paguei'}</button>{msg && <p role="alert" style={{ marginTop: 10 }}>{msg}</p>}</>;
}
