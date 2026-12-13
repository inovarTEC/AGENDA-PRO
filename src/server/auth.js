import { randomBytes, scryptSync, timingSafeEqual, createHash } from 'node:crypto';
import { cookies } from 'next/headers';
import { q } from './db';

export const token = () => randomBytes(32).toString('hex');
export const sha = (v) => createHash('sha256').update(v).digest('hex');
export function hashPassword(p) {
  const salt = randomBytes(16).toString('hex');
  return `${salt}:${scryptSync(p, salt, 64).toString('hex')}`;
}
export function checkPassword(p, stored) {
  if (!stored) return false;
  const [salt, hash] = stored.split(':');
  return timingSafeEqual(Buffer.from(hash, 'hex'), scryptSync(p, salt, 64));
}
export async function createSession(userId) {
  const t = token();
  await q("insert into sessions values ($1,$2, now() + interval '30 days')", [sha(t), userId]);
  (await cookies()).set('sessao', t, { httpOnly: true, sameSite: 'lax', path: '/', maxAge: 2592000,
    secure: process.env.NODE_ENV === 'production' });
}
export async function currentUser() {
  const t = (await cookies()).get('sessao')?.value;
  if (!t) return null;
  const [u] = await q('select u.id, u.email from sessions s join users u on u.id=s.user_id where s.token_hash=$1 and s.expires_at>now()', [sha(t)]);
  return u ?? null;
}
export async function endSession() {
  const c = await cookies();
  const t = c.get('sessao')?.value;
  if (t) await q('delete from sessions where token_hash=$1', [sha(t)]);
  c.delete('sessao');
}
