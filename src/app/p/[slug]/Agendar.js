'use client';
import { useEffect, useState } from 'react';
import { listSlots, book } from '@/server/publico';
import { brl, hhmm, weekday } from '@/lib/format';

export default function Agendar({ slug, services, depositPct, min, max, days, holdMin, mode = 'mercadopago' }) {
  const local = mode === 'local';
  const [sel, setSel] = useState([]);
  const [day, setDay] = useState('');
  const [slots, setSlots] = useState(null);
  const [start, setStart] = useState(null);
  const [f, setF] = useState({ name: '', phone: '', email: '' });
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [tick, setTick] = useState(0);

  const chosen = services.filter((s) => sel.includes(s.id));
  const total = chosen.reduce((a, s) => a + Math.round(s.price * 100), 0);
  const deposit = local ? 0 : Math.round((total * depositPct) / 100);
  const closed = day && !days.includes(weekday(day));

  useEffect(() => {
    setSlots(null); setStart(null);
    if (!sel.length || !day || closed) return undefined;
    let off = false;
    listSlots(slug, day, sel).then((r) => {
      if (off) return;
      if (r.ok) setSlots(r.slots); else { setSlots([]); setMsg(r.message); }
    }).catch(() => { if (!off) { setSlots([]); setMsg('Não foi possível carregar os horários.'); } });
    return () => { off = true; };
  }, [sel, day, slug, tick, closed]);

  // Dados já digitados ficam só neste aparelho, para o cliente agendar de novo sem digitar tudo.
  useEffect(() => { try { const v = JSON.parse(localStorage.getItem('agenda-cliente') || 'null'); if (v && typeof v === 'object') setF({ name: String(v.name || ''), phone: String(v.phone || ''), email: String(v.email || '') }); } catch { /* sem dados */ } }, []);
  const toggle = (id) => { setMsg(''); setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id])); };

  async function submit(e) {
    e.preventDefault();
    setBusy(true); setMsg('');
    try {
      const r = await book({ slug, ids: sel, day, start, ...f });
      if (r.ok) { try { localStorage.setItem('agenda-cliente', JSON.stringify(f)); } catch { /* sem permissão */ } window.location.href = r.url; return; }
      setMsg(r.message); setBusy(false);
      if (/ocupado/i.test(r.message)) setTick((t) => t + 1);
    } catch { setMsg('Algo deu errado. Tente de novo.'); setBusy(false); }
  }

  return <form onSubmit={submit}>
    <p className="ct">1. Escolha o serviço</p>
    {services.map((s) => <label key={s.id} className={`opt ${sel.includes(s.id) ? 'on' : ''}`}>
      <span><input type="checkbox" checked={sel.includes(s.id)} onChange={() => toggle(s.id)} />{s.name}</span>
      <span>{brl(s.price)} • {s.duration} min</span></label>)}

    <p className="ct" style={{ marginTop: 14 }}>2. Escolha o dia e o horário</p>
    <label>Dia<input type="date" value={day} min={min} max={max} onChange={(e) => { setMsg(''); setDay(e.target.value); }} /></label>
    {!sel.length && <p className="mu">Escolha ao menos um serviço para ver os horários.</p>}
    {sel.length > 0 && day && closed && <p className="mu">Não há atendimento neste dia. Escolha outro.</p>}
    {sel.length > 0 && day && !closed && slots === null && <p className="mu">Carregando horários…</p>}
    {slots && slots.length === 0 && !closed && <p className="mu">Sem horários livres neste dia. Tente outro.</p>}
    {slots && slots.length > 0 && <div className="slots">{slots.map((s) => <button type="button" key={s} className={s === start ? 'on' : ''} onClick={() => setStart(s)}>{hhmm(s)}</button>)}</div>}

    {start !== null && <>
      <p className="ct" style={{ marginTop: 14 }}>3. Seus dados</p>
      <label>Nome<input required maxLength={80} autoComplete="name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
      <label>WhatsApp com DDD<input required inputMode="tel" autoComplete="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></label>
      <label>E-mail (para receber a confirmação)<input required type="email" autoComplete="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></label>
      <div className="card"><div className="row"><span>Total</span><b>{brl(total / 100)}</b></div>
        {local ? <div className="row mu"><span>Pagamento no local</span><span>{brl(total / 100)}</span></div> : <>
          <div className="row"><span>Sinal agora ({depositPct}%)</span><b>{brl(deposit / 100)}</b></div>
          <div className="row mu"><span>Restante no local</span><span>{brl((total - deposit) / 100)}</span></div></>}</div>
      <button disabled={busy}>{busy ? (local ? 'Reservando…' : 'Abrindo o pagamento…') : local ? 'Confirmar reserva' : mode === 'pix' ? `Reservar e pagar o sinal de ${brl(deposit / 100)} por Pix` : `Pagar sinal de ${brl(deposit / 100)}`}</button>
      {!local && <p className="mu" style={{ marginTop: 8 }}>Seu horário fica reservado por {holdMin} minutos enquanto você paga; se o pagamento não for feito nesse prazo, ele é liberado para outras pessoas. {mode === 'pix' ? 'Na próxima tela aparece o QR Code do Pix.' : 'Pagamento por Pix ou cartão no Mercado Pago.'}</p>}
      <p className="mu">Seus dados (nome, telefone e e-mail) serão usados só para esta reserva e ficam com o profissional. Veja a <a href="/privacidade">Política de privacidade</a>.</p>
    </>}
    {msg && <p role="alert" style={{ marginTop: 10 }}>{msg}</p>}
  </form>;
}
