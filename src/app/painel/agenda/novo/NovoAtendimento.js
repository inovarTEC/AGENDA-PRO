'use client';
import { useEffect, useState } from 'react';
import { createAppointment, manualSlots } from '@/server/gestao';
import { brl, hhmm } from '@/lib/format';

// Agendamento manual: o profissional escolhe os serviços, o dia e toca num horário livre da mesma grade que o cliente vê.
export default function NovoAtendimento({ services, clients, preClient, today }) {
  const [sel, setSel] = useState([]);
  const [duration, setDuration] = useState('');
  const [day, setDay] = useState(today);
  const [slots, setSlots] = useState(null);
  const [time, setTime] = useState('');
  const [other, setOther] = useState(false);
  const [hasExtra, setHasExtra] = useState(false);

  useEffect(() => {
    setSlots(null); setTime('');
    if (other || !day || (!sel.length && !duration && !hasExtra)) return undefined;
    let off = false;
    manualSlots({ ids: sel, day, duration: duration ? Number(duration) : undefined })
      .then((r) => { if (!off) setSlots(r.ok ? r.slots : []); }).catch(() => { if (!off) setSlots([]); });
    return () => { off = true; };
  }, [sel, day, duration, other, hasExtra]);

  const toggle = (id) => setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  return <form action={createAppointment}>
    <div className="card"><p className="ct">Cliente</p>
      <label>Cliente já cadastrado<select name="client_id" defaultValue={preClient}><option value="">Novo cliente (preencha abaixo)</option>{clients.map((c) => <option key={c.id} value={c.id}>{c.name}{c.phone ? ` • ${c.phone}` : ''}</option>)}</select></label>
      <label>Nome (novo cliente)<input name="name" maxLength={80} /></label>
      <div className="g2"><label>Telefone<input name="phone" inputMode="tel" maxLength={20} /></label><label>E-mail<input name="email" type="email" maxLength={200} /></label></div></div>

    <div className="card"><p className="ct">Serviços</p>
      {services.map((s) => <label key={s.id} className={`opt ${sel.includes(s.id) ? 'on' : ''}`}><span><input type="checkbox" name="service" value={s.id} checked={sel.includes(s.id)} onChange={() => toggle(s.id)} />{s.name}</span><span>{brl(s.price)} • {s.duration} min</span></label>)}
      {!services.length && <p className="mu">Nenhum serviço cadastrado. Use o campo abaixo ou cadastre em Ajustes &gt; Serviços e preços.</p>}
      <div className="g2"><label>Outro serviço<input name="extra_name" maxLength={80} placeholder="Ex.: Pigmentação" onChange={(e) => setHasExtra(!!e.target.value.trim())} /></label><label>Valor (R$)<input name="extra_price" inputMode="decimal" placeholder="30,00" /></label></div>
      <label>Duração (min), se vazio usa a dos serviços<input name="duration" type="number" min="5" max="480" value={duration} onChange={(e) => setDuration(e.target.value)} /></label></div>

    <div className="card"><p className="ct">Dia e horário</p>
      <label>Dia<input name="day" type="date" required value={day} onChange={(e) => setDay(e.target.value)} /></label>
      {!other && <>
        {!sel.length && !duration && !hasExtra && <p className="mu">Escolha ao menos um serviço (ou informe a duração) para ver os horários livres.</p>}
        {(sel.length > 0 || duration || hasExtra) && slots === null && <p className="mu">Carregando horários…</p>}
        {slots && slots.length === 0 && <p className="mu">Sem horários livres neste dia. Escolha outro dia ou use “Outro horário”.</p>}
        {slots && slots.length > 0 && <div className="slots">{slots.map((s) => <button type="button" key={s} className={hhmm(s) === time ? 'on' : ''} onClick={() => setTime(hhmm(s))}>{hhmm(s)}</button>)}</div>}
        <input type="hidden" name="time" value={time} /></>}
      {other && <><label>Hora<input name="time" type="time" required value={time} onChange={(e) => setTime(e.target.value)} /></label>
        <label><input type="checkbox" name="force" />Permitir sobreposição com outro atendimento</label></>}
      <button type="button" className="sm sec" onClick={() => { setOther(!other); setTime(''); }}>{other ? 'Voltar aos horários livres' : 'Outro horário (fora da grade)'}</button></div>
    <button disabled={!time}>Agendar{time ? ` às ${time}` : ''}</button>
  </form>;
}
