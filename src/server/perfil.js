import { q } from './db';
import { requireUser } from './user';
import { slugify } from '@/lib/format';

// Cada conta tem um perfil; ele nasce no primeiro acesso ao painel, com um endereço gerado a partir do e-mail.
async function ensureProfile(u) {
  const [p] = await q('select user_id from profiles where user_id=$1', [u.id]);
  if (p) return;
  let base = slugify(u.email.split('@')[0]) || 'barbearia';
  if (base.length < 3) base += '-agenda';
  for (let i = 0; i < 5; i++) {
    const slug = i === 0 ? base : `${base.slice(0, 34)}-${Math.random().toString(36).slice(2, 6)}`;
    try { await q('insert into profiles (user_id, slug) values ($1,$2) on conflict (user_id) do nothing', [u.id, slug]); return; }
    catch (e) { if (e.code !== '23505') throw e; }
  }
  throw new Error('Não foi possível criar o endereço da página.');
}
// Usuário logado + perfil (usado por todas as páginas do painel).
export async function ctx() {
  const u = await requireUser();
  await ensureProfile(u);
  const [p] = await q('select * from profiles where user_id=$1', [u.id]);
  return { u, p };
}
