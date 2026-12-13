import { q } from '@/server/db';
import { ctx } from '@/server/perfil';
import { nowIn } from '@/server/agenda-core';
import { brl, hhmm } from '@/lib/format';
import { createAppointment } from '@/server/gestao';

export const dynamic = 'force-dynamic';

const MSG = { dados: 'Confira o cliente, o dia e o horário.', itens: 'Escolha ao menos um serviço (ou informe um outro serviço com valor).', ocupado: 'Já existe um atendimento neste horário. Escolha outro ou marque “Permitir sobreposição”.' };

export default async function Page({ searchParams }) {
  const sp = await searchParams;
  const { u, p } = await ctx();
  const [services, clients] = await Promise.all([
    q('select id, name, price, duration_min from services where user_id=$1 and active order by id', [u.id]),
    q('select id, name, phone from clients where user_id=$1 order by lower(name) limit 500', [u.id]),
  ]);
  const now = nowIn(p.tz), pre = String(sp.c ?? '');
  return <>
    <h1>Novo atendimento</h1>
    {MSG[sp.m] && <p role="alert">{MSG[sp.m]}</p>}
    <form action={createAppointment}>
      <div className="card"><p className="ct">Cliente</p>
        <label>Cliente já cadastrado<select name="client_id" defaultValue={pre}><option value="">Novo cliente (preencha abaixo)</option>{clients.map((c) => <option key={c.id} value={c.id}>{c.name}{c.phone ? ` • ${c.phone}` : ''}</option>)}</select></label>
        <label>Nome (novo cliente)<input name="name" maxLength={80} /></label>
        <div className="g2"><label>Telefone<input name="phone" inputMode="tel" maxLength={20} /></label><label>E-mail<input name="email" type="email" maxLength={200} /></label></div></div>
      <div className="card"><p className="ct">Serviços</p>
        {services.map((s) => <label key={s.id} className="opt"><span><input type="checkbox" name="service" value={s.id} />{s.name}</span><span>{brl(s.price)} • {s.duration_min} min</span></label>)}
        {!services.length && <p className="mu">Nenhum serviço cadastrado. Use o campo abaixo ou cadastre em Serviços.</p>}
        <div className="g2"><label>Outro serviço<input name="extra_name" maxLength={80} placeholder="Ex.: Pigmentação" /></label><label>Valor (R$)<input name="extra_price" inputMode="decimal" placeholder="30,00" /></label></div></div>
      <div className="card"><p className="ct">Dia e horário</p>
        <div className="g2"><label>Dia<input name="day" type="date" required defaultValue={now.day} /></label><label>Hora<input name="time" type="time" required defaultValue={hhmm(Math.ceil((now.min + 30) / 30) * 30 % 1440)} /></label></div>
        <label>Duração (min), se vazio usa a dos serviços<input name="duration" type="number" min="5" max="480" /></label>
        <label><input type="checkbox" name="force" />Permitir sobreposição com outro atendimento</label></div>
      <button>Agendar</button>
    </form></>;
}
