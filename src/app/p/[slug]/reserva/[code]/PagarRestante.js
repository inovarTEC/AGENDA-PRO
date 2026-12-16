'use client';
import { useState } from 'react';
import { payRest } from '@/server/publico';

// Abre o pagamento do restante no Mercado Pago (Pix ou cartão). O valor é calculado no servidor.
export default function PagarRestante({ slug, code, label }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  async function go() {
    setBusy(true); setMsg('');
    try {
      const r = await payRest(slug, code);
      if (r.ok) { window.location.href = r.url; return; }
      setMsg(r.message);
    } catch { setMsg('Algo deu errado. Tente de novo.'); }
    setBusy(false);
  }
  return <><button type="button" disabled={busy} onClick={go}>{busy ? 'Abrindo o pagamento…' : label}</button>{msg && <p role="alert" style={{ marginTop: 10 }}>{msg}</p>}</>;
}
