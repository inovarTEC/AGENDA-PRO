'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { cancelMine, rescheduleSlots, rescheduleMine } from '@/server/publico';
import { hhmm } from '@/lib/format';

// O cliente cancela ou remarca a própria reserva, dentro do prazo definido pelo profissional.
export default function Gerenciar({ slug, code, canReschedule, min, max, hours, noDeposit = false }) {
  const router = useRouter();
  const [mode, setMode] = useState('');            // '', 'remarcar' ou 'cancelar'
  const [day, setDay] = useState('');
  const [slots, setSlots] = useState(null);
  const [start, setStart] = useState(null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setSlots(null); setStart(null);
    if (mode !== 'remarcar' || !day) return undefined;
    let off = false;
    rescheduleSlots(slug, code, day).then((r) => { if (!off) { if (r.ok) setSlots(r.slots); else { setSlots([]); setMsg(r.message); } } }).catch(() => { if (!off) setSlots([]); });
    return () => { off = true; };
  }, [mode, day, slug, code]);

  async function run(fn) {
    setBusy(true); setMsg('');
    try { const r = await fn(); if (r.ok) { router.refresh(); return; } setMsg(r.message); } catch { setMsg('Algo deu errado. Tente de novo.'); }
    setBusy(false);
  }

  return <div className="card">
    <p className="ct">Cancelar ou remarcar</p>
    <p className="mu">{noDeposit ? `Até ${hours}h antes do horário. Depois disso, fale com o profissional.` : `Sem perder o sinal até ${hours}h antes do horário. Depois disso, o sinal fica com o profissional.`}</p>
    {!mode && <div className="acts" style={{ marginTop: 0 }}>
      {canReschedule && <button type="button" className="sm sec" onClick={() => setMode('remarcar')}>Remarcar</button>}
      <button type="button" className="sm dg" onClick={() => setMode('cancelar')}>Cancelar reserva</button></div>}
    {mode === 'remarcar' && <>
      <label>Novo dia<input type="date" value={day} min={min} max={max} onChange={(e) => { setMsg(''); setDay(e.target.value); }} /></label>
      {day && slots === null && <p className="mu">Carregando horários…</p>}
      {slots && slots.length === 0 && <p className="mu">Sem horários livres neste dia.</p>}
      {slots && slots.length > 0 && <div className="slots">{slots.map((s) => <button type="button" key={s} className={s === start ? 'on' : ''} onClick={() => setStart(s)}>{hhmm(s)}</button>)}</div>}
      <div className="acts"><button type="button" className="sm" disabled={busy || start === null} onClick={() => run(() => rescheduleMine(slug, code, day, start))}>{busy ? 'Remarcando…' : 'Confirmar novo horário'}</button>
        <button type="button" className="sm sec" onClick={() => { setMode(''); setMsg(''); }}>Voltar</button></div>
      <p className="mu">Você pode remarcar uma vez por aqui.{noDeposit ? '' : ' O sinal vale para o novo horário.'}</p></>}
    {mode === 'cancelar' && <>
      <p>Tem certeza? O profissional será avisado{noDeposit ? '.' : ' e devolve o sinal, se for o caso.'}</p>
      <div className="acts"><button type="button" className="sm dg" disabled={busy} onClick={() => run(() => cancelMine(slug, code))}>{busy ? 'Cancelando…' : 'Sim, cancelar'}</button>
        <button type="button" className="sm sec" onClick={() => { setMode(''); setMsg(''); }}>Não, voltar</button></div></>}
    {msg && <p role="alert" style={{ marginTop: 10 }}>{msg}</p>}
  </div>;
}
