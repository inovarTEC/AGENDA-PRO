import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

// Criptografa as credenciais do Mercado Pago dos profissionais antes de ir para o banco.
function key() {
  const k = process.env.TOKEN_ENC_KEY || '';
  if (k.length < 32) throw new Error('TOKEN_ENC_KEY precisa ter pelo menos 32 caracteres.');
  return createHash('sha256').update(k).digest();
}
const b64 = (b) => Buffer.from(b).toString('base64url');

export function encrypt(text) {
  const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', key(), iv);
  const ct = Buffer.concat([c.update(String(text), 'utf8'), c.final()]);
  return `v1.${b64(iv)}.${b64(c.getAuthTag())}.${b64(ct)}`;
}
export function decrypt(blob) {
  const [v, iv, tag, ct] = String(blob || '').split('.');
  if (v !== 'v1' || !iv || !tag || !ct) throw new Error('Credencial ilegível.');
  const d = createDecipheriv('aes-256-gcm', key(), Buffer.from(iv, 'base64url'));
  d.setAuthTag(Buffer.from(tag, 'base64url'));
  return Buffer.concat([d.update(Buffer.from(ct, 'base64url')), d.final()]).toString('utf8');
}
