import { q } from './db';
import { encrypt, decrypt } from './crypto';
import { refreshToken, MpError } from './mp-core';

export const appCredentials = () => {
  const clientId = process.env.MP_CLIENT_ID, clientSecret = process.env.MP_CLIENT_SECRET;
  if (!clientId || !clientSecret) throw new MpError('config', 'Falta configurar MP_CLIENT_ID e MP_CLIENT_SECRET no servidor.');
  return { clientId, clientSecret };
};
export const redirectUri = () => `${process.env.APP_URL}/api/mp/callback`;

export async function saveAccount(userId, t) {
  const expires = new Date(Date.now() + (Number(t.expires_in) || 15552000) * 1000);
  await q(`insert into mp_accounts (user_id, mp_user_id, access_enc, refresh_enc, expires_at) values ($1,$2,$3,$4,$5)
    on conflict (user_id) do update set mp_user_id=$2, access_enc=$3, refresh_enc=$4, expires_at=$5, connected_at=now()`,
  [userId, String(t.user_id), encrypt(t.access_token), encrypt(t.refresh_token || ''), expires]);
}
export const dropAccount = (userId) => q('delete from mp_accounts where user_id=$1', [userId]);

// Token do profissional; renova quando faltam menos de 7 dias para vencer.
export async function sellerToken(userId) {
  const [a] = await q('select mp_user_id, access_enc, refresh_enc, expires_at from mp_accounts where user_id=$1', [userId]);
  if (!a) throw new MpError('desconectado', 'Este profissional ainda não conectou o Mercado Pago.', true);
  if (new Date(a.expires_at).getTime() - Date.now() >= 7 * 86400000) return decrypt(a.access_enc);
  try {
    const t = await refreshToken({ ...appCredentials(), refresh: decrypt(a.refresh_enc) });
    await saveAccount(userId, { ...t, user_id: t.user_id || a.mp_user_id });
    return t.access_token;
  } catch (e) {
    // Outra chamada pode ter renovado ao mesmo tempo: usa o token novo, se existir.
    const [b] = await q('select access_enc, expires_at from mp_accounts where user_id=$1', [userId]);
    if (b && b.access_enc !== a.access_enc) return decrypt(b.access_enc);
    if (e.definitive) await dropAccount(userId);
    throw e;
  }
}
