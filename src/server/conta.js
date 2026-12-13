'use server';
import { redirect } from 'next/navigation';
import { q } from './db';
import { requireUser } from './user';
import { checkPassword, endSession } from './auth';
import { cancelPreapproval } from './mp-core';
import { tooMany } from './limit';
import { text } from './valid';
import { back } from './nav';

const CT = '/painel/conta';

// Exclui a conta e todos os dados do profissional (clientes, atendimentos, pagamentos registrados, serviços, lançamentos, checklists).
export async function deleteAccount(f) {
  const u = await requireUser();
  if (await tooMany('delacc', 5, 15)) back(CT, 'limite');
  if (text(f, 'confirm', 20).toUpperCase() !== 'EXCLUIR') back(CT, 'texto');
  const [r] = await q('select password_hash from users where id=$1', [u.id]);
  let okPass = false;
  try { okPass = checkPassword(String(f.get('password') ?? '').slice(0, 200), r.password_hash); } catch { okPass = false; }
  if (!okPass) back(CT, 'senha');
  // Antes de apagar, encerra a cobrança recorrente: senão o Mercado Pago continuaria cobrando.
  const [s] = await q("select mp_id from subscriptions where user_id=$1 and status='authorized'", [u.id]);
  if (s) { try { await cancelPreapproval(s.mp_id); } catch (e) { console.error('cancelar na exclusão', e); back(CT, 'assinatura'); } }
  await endSession();
  await q('delete from users where id=$1', [u.id]); // apaga tudo em cascata
  redirect('/?m=conta-excluida');
}
