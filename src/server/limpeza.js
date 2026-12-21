import { q } from './db';

// Limpeza diária: tira do banco o que não serve mais. Valores já pagos e o financeiro não são apagados.
export async function limpar() {
  const n = async (sql) => (await q(`${sql} returning 1`)).length;
  const out = {};
  // Reservas que nunca foram pagas e canceladas sem pagamento, depois de 90 dias.
  out.reservas = await n(`delete from appointments a where a.starts_at < now() - interval '90 days' and (
      a.status = 'expirado' or (a.status = 'aguardando' and a.hold_expires_at < now() - interval '90 days')
      or (a.status = 'cancelado' and not exists (select 1 from payments p where p.appointment_id=a.id and p.status='aprovado')))`);
  // Clientes que ficaram sem nenhum atendimento.
  out.clientes_sem_atendimento = await n('delete from clients c where not exists (select 1 from appointments a where a.client_id=c.id)');
  // Clientes sem atendimento há mais de 2 anos: tira os dados pessoais e mantém só os valores.
  out.clientes_anonimizados = await n(`update clients set name='Cliente removido', phone='', email='', removed_at=coalesce(removed_at, now()) where (phone <> '' or email <> '' or name <> 'Cliente removido')
      and not exists (select 1 from appointments a where a.client_id=clients.id and a.starts_at > now() - interval '730 days')`);
  // Registros técnicos vencidos.
  out.tecnicos = (await n("delete from attempts where created_at < now() - interval '1 day'"))
    + (await n("delete from confirmations where created_at < now() - interval '7 days'")) + (await n("delete from password_resets where created_at < now() - interval '1 day'"))
    + (await n('delete from sessions where expires_at < now()')) + (await n("delete from backup_staging where kind='pending' and created_at < now() - interval '1 day'"))
    + (await n("delete from notice_snoozes where until_at < now() - interval '1 day'")) + (await n("delete from error_log where at < now() - interval '30 days'"));
  return out;
}
