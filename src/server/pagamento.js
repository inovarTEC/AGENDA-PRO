import { sellerToken } from './mp';
import { findByRef } from './mp-core';
import { confirm } from './agenda';
import { notifyConfirmed } from './notify';

// Confirma a reserva e avisa por e-mail uma única vez.
export async function finish(userId, pay) {
  const r = await confirm(userId, pay);
  if (r.confirmed) await notifyConfirmed(r.id);
  return r;
}
// Procura o pagamento pelo código da reserva na conta do profissional (usado quando o aviso não chegou).
export async function confirmByCode(userId, code) {
  const pay = await findByRef(await sellerToken(userId), code);
  return pay ? finish(userId, pay) : { ok: false, reason: 'none' };
}
