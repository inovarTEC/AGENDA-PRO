import { q } from './db';
import { nowIn } from './agenda-core';
import { brl } from '@/lib/format';
import { receivable } from './resultado';
import { access, usage, FREE } from './planos';

// Avisos do Início, dos mais urgentes para os menos. "snooze" = pode lembrar amanhã ou dispensar.
export async function notices(userId, p) {
  const today = nowIn(p.tz).day, out = [];
  const [c] = await q(`select
      count(*) filter (where status='conflito')::int as conflito,
      count(*) filter (where status='aguardando' and hold_expires_at > now())::int as aguardando,
      count(*) filter (where status='aguardando' and pay_mode='pix' and pix_informed_at is not null and hold_expires_at > now())::int as pix,
      count(*) filter (where status in ('agendado','andamento') and to_char(starts_at,'YYYY-MM-DD') = $2)::int as hoje,
      count(*) filter (where status in ('agendado','andamento') and to_char(starts_at,'YYYY-MM-DD') < $2)::int as atrasados,
      count(*)::int as total
    from appointments where user_id=$1 and not archived`, [userId, today]);
  const [{ n: services }] = await q('select count(*)::int as n from services where user_id=$1 and active', [userId]);
  const [mp] = await q('select 1 as x from mp_accounts where user_id=$1', [userId]);
  const [ck] = await q('select count(*)::int as n from checklist_items where user_id=$1 and not done', [userId]);
  const rec = await receivable(userId);
  const acc = await access(userId), use = await usage(userId, nowIn(p.tz).day.slice(0, 7));
  const backupOld = c.total > 0 && (!p.last_backup_at || Date.now() - new Date(p.last_backup_at).getTime() > 15 * 86400000);

  if (!acc.active && use.appointments >= FREE.appointments) out.push({ key: 'limite', tone: 'e', text: `Limite do plano grátis atingido (${FREE.appointments} atendimentos no mês): novas reservas estão pausadas.`, href: '/painel/plano' });
  else if (acc.trial && acc.trialDays <= 2) out.push({ key: 'trial', tone: 'w', text: `Seu teste grátis termina em ${acc.trialDays} dia(s).`, href: '/painel/plano', snooze: true });
  if (c.conflito) out.push({ key: 'conflito', tone: 'e', text: `${c.conflito} reserva(s) paga(s) sem horário. Devolva o sinal.`, href: '/painel/agenda?f=atencao' });
  if (c.pix) out.push({ key: 'pix', tone: 'w', text: `${c.pix} cliente(s) informaram o pagamento do sinal por Pix. Confira no seu banco e confirme.`, href: '/painel/agenda?f=atencao' });
  if (!mp && (p.deposit_mode ?? 'mercadopago') === 'mercadopago') out.push({ key: 'mp', tone: 'w', text: 'Conecte o Mercado Pago para receber reservas com sinal.', href: '/painel/ajustes', snooze: true });
  if (!services) out.push({ key: 'servicos', tone: 'w', text: 'Cadastre seus serviços para abrir a agenda.', href: '/painel/servicos', snooze: true });
  if (c.atrasados) out.push({ key: 'atrasados', tone: 'w', text: `${c.atrasados} atendimento(s) de dias anteriores para fechar (recebi ou faltou).`, href: '/painel/agenda?f=nao' });
  if (c.aguardando) out.push({ key: 'aguardando', tone: 'w', text: `${c.aguardando} reserva(s) aguardando o sinal.`, href: '/painel/agenda?f=atencao', snooze: true });
  if (c.hoje) out.push({ key: 'hoje', tone: '', text: `Você tem ${c.hoje} atendimento(s) hoje.`, href: '/painel/agenda?f=hoje', snooze: true });
  if (rec.receivableN) out.push({ key: 'areceber', tone: 'w', text: `${brl(rec.receivable / 100)} a receber de ${rec.receivableN} atendimento(s) concluído(s).`, href: '/painel/agenda?f=areceber', snooze: true });
  if (ck.n) out.push({ key: 'checklist', tone: '', text: `${ck.n} etapa(s) pendente(s) nos checklists.`, href: '/painel/checklists', snooze: true });
  if (backupOld) out.push({ key: 'backup', tone: 'w', text: p.last_backup_at ? 'Faz mais de 15 dias do último backup.' : 'Você ainda não fez backup dos seus dados.', href: '/painel/backup', snooze: true });

  const sn = new Set((await q('select key from notice_snoozes where user_id=$1 and until_at > now()', [userId])).map((r) => r.key));
  return out.filter((n) => !sn.has(n.key));
}
export const NOTICE_KEYS = ['trial', 'mp', 'servicos', 'aguardando', 'hoje', 'areceber', 'checklist', 'backup'];
