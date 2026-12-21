import { q } from '@/server/db';
import { ctx } from '@/server/perfil';
import { nowIn } from '@/server/agenda-core';
import NovoAtendimento from './NovoAtendimento';

export const dynamic = 'force-dynamic';

const MSG = { dados: 'Confira o cliente, o dia e o horário.', itens: 'Escolha ao menos um serviço (ou informe um outro serviço com valor).', ocupado: 'Esse horário foi ocupado agora há pouco. Escolha outro horário livre.' };

export default async function Page({ searchParams }) {
  const sp = await searchParams;
  const { u, p } = await ctx();
  const [services, clients] = await Promise.all([
    q('select id, name, price, duration_min from services where user_id=$1 and active order by id', [u.id]),
    q('select id, name, phone from clients where user_id=$1 and removed_at is null order by lower(name) limit 500', [u.id]),
  ]);
  return <>
    <h1>Novo atendimento</h1>
    {MSG[sp.m] && <p role="alert">{MSG[sp.m]}</p>}
    <NovoAtendimento today={nowIn(p.tz).day} preClient={String(sp.c ?? '')}
      services={services.map((s) => ({ id: Number(s.id), name: s.name, price: Number(s.price), duration: Number(s.duration_min) }))}
      clients={clients.map((c) => ({ id: String(c.id), name: c.name, phone: c.phone }))} />
  </>;
}
