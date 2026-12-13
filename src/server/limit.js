import { headers } from 'next/headers';
import { q } from './db';
import { sha } from './auth';
// Conta tentativas por IP numa janela de tempo. Retorna true se passou do limite.
export async function tooMany(kind, max, minutes) {
  const h = await headers();
  const ip = (h.get('x-nf-client-connection-ip') || h.get('x-forwarded-for') || '?').split(',')[0].trim(), key = sha(ip);
  const [r] = await q('select count(*) n from attempts where kind=$1 and key_hash=$2 and created_at > now() - make_interval(mins => $3)', [kind, key, minutes]);
  if (Number(r.n) >= max) return true;
  await q('insert into attempts (kind,key_hash) values ($1,$2)', [kind, key]);
  await q("delete from attempts where created_at < now() - interval '1 day'");
  return false;
}
