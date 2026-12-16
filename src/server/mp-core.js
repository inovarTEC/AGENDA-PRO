// Conversa com o Mercado Pago: conectar a conta do profissional (OAuth), cobrar o sinal e conferir pagamentos.
// MP_API_BASE existe só para testes locais.
import { createHmac, timingSafeEqual } from 'node:crypto';

export class MpError extends Error {
  constructor(code, message, definitive = false) { super(message); this.code = code; this.definitive = definitive; }
}
const base = () => process.env.MP_API_BASE || 'https://api.mercadopago.com';

async function call(path, { method = 'GET', token, body, headers } = {}) {
  let r;
  try {
    r = await fetch(base() + path, {
      method,
      headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}), ...headers },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch { throw new MpError('rede', 'Não consegui falar com o Mercado Pago agora.'); }
  const json = await r.json().catch(() => ({}));
  return { ok: r.ok, status: r.status, json };
}

export const authUrl = ({ clientId, state, redirect }) =>
  'https://auth.mercadopago.com.br/authorization?' + new URLSearchParams({ client_id: clientId, response_type: 'code', platform_id: 'mp', state, redirect_uri: redirect });

export async function exchangeCode({ clientId, clientSecret, code, redirect }) {
  const r = await call('/oauth/token', { method: 'POST', body: { client_id: clientId, client_secret: clientSecret, grant_type: 'authorization_code', code, redirect_uri: redirect } });
  if (!r.ok || !r.json.access_token) throw new MpError('oauth', 'O Mercado Pago não autorizou a conexão.');
  return r.json;
}
export async function refreshToken({ clientId, clientSecret, refresh }) {
  const r = await call('/oauth/token', { method: 'POST', body: { client_id: clientId, client_secret: clientSecret, grant_type: 'refresh_token', refresh_token: refresh } });
  if (!r.ok || !r.json.access_token) throw new MpError('desconectado', 'A conexão com o Mercado Pago expirou. Conecte de novo.', r.status >= 400 && r.status < 500);
  return r.json;
}

export const descriptor = (name) => String(name || 'AGENDA').normalize('NFD').replace(/[^\x20-\x7E]/g, '').toUpperCase().replace(/[^A-Z0-9 ]/g, '').trim().slice(0, 22) || 'AGENDA';

// Cobrança do sinal: um único tipo de cobrança com valor variável, criada na conta do profissional.
export async function createPreference(token, d) {
  const pref = {
    items: [{ id: d.code, title: String(d.title).slice(0, 120), quantity: 1, currency_id: 'BRL', unit_price: d.cents / 100 }],
    external_reference: d.code,
    statement_descriptor: descriptor(d.business),
    expires: true,
    expiration_date_to: new Date(Date.now() + d.minutes * 60000).toISOString().replace('Z', '+00:00'),
    ...(d.email ? { payer: { name: d.name, email: d.email } } : {}),
    back_urls: { success: d.backUrl, failure: d.backUrl, pending: d.backUrl },
    auto_return: 'approved',
    notification_url: `${d.appUrl}/api/webhooks/mercadopago?p=${d.userId}&source_news=webhooks`,
  };
  const r = await call('/checkout/preferences', { method: 'POST', token, body: pref });
  if (!r.ok || !r.json.init_point) throw new MpError('preferencia', `O Mercado Pago não aceitou a cobrança (${r.json.message || r.status}).`);
  return { id: String(r.json.id), link: r.json.init_point };
}

export const normalize = (p) => ({ id: String(p.id), status: p.status, cents: Math.round(Number(p.transaction_amount) * 100), ref: p.external_reference || '', currency: p.currency_id || 'BRL' });

export async function getPayment(token, id) {
  const r = await call(`/v1/payments/${encodeURIComponent(id)}`, { token });
  if (r.status === 404) return null;
  if (!r.ok) throw new MpError('consulta', 'Não consegui consultar o pagamento.');
  return normalize(r.json);
}
// Procura pelo código da reserva; prefere o pagamento aprovado.
export async function findByRef(token, ref) {
  const r = await call(`/v1/payments/search?sort=date_created&criteria=desc&limit=10&external_reference=${encodeURIComponent(ref)}`, { token });
  if (!r.ok) throw new MpError('consulta', 'Não consegui consultar o pagamento.');
  const list = (r.json.results || []).filter((p) => p.external_reference === ref).map(normalize);
  return list.find((p) => p.status === 'approved') || list[0] || null;
}

// Confere a assinatura que o Mercado Pago coloca nos avisos (webhooks).
export function validSignature({ secret, signature, requestId, dataId }) {
  if (!secret || !signature) return false;
  const parts = Object.fromEntries(String(signature).split(',').map((p) => p.trim().split('=')).filter((p) => p.length === 2));
  if (!parts.ts || !/^[a-f0-9]{64}$/i.test(parts.v1 ?? '')) return false;
  if (dataId && !/^[\w-]{1,64}$/.test(dataId)) return false;
  const manifest = `${dataId ? `id:${String(dataId).toLowerCase()};` : ''}${requestId ? `request-id:${requestId};` : ''}ts:${parts.ts};`;
  const mine = Buffer.from(createHmac('sha256', secret).update(manifest).digest('hex')), theirs = Buffer.from(parts.v1.toLowerCase());
  return mine.length === theirs.length && timingSafeEqual(mine, theirs);
}

// ---------- Assinatura do profissional (cobrada na conta do Agenda Pro, com MP_ACCESS_TOKEN)
const platform = () => {
  if (!process.env.MP_ACCESS_TOKEN) throw new MpError('config', 'Falta configurar MP_ACCESS_TOKEN no servidor.');
  return process.env.MP_ACCESS_TOKEN;
};
export async function createSubscription({ reason, payer, ref, months, amount, backUrl, notifyUrl, key }) {
  const r = await call('/preapproval', {
    method: 'POST', token: platform(), headers: { 'x-idempotency-key': key },
    body: { reason, payer_email: payer, external_reference: ref, auto_recurring: { frequency: months, frequency_type: 'months', transaction_amount: amount, currency_id: 'BRL' }, back_url: backUrl, notification_url: notifyUrl, status: 'pending' },
  });
  if (!r.ok || !r.json.init_point) throw new MpError('assinatura', `O Mercado Pago não aceitou a assinatura (${r.json.message || r.status}).`);
  return { id: String(r.json.id), link: r.json.init_point };
}
export async function getSubscription(id) {
  const r = await call(`/preapproval/${encodeURIComponent(id)}`, { token: platform() });
  if (r.status === 404) return null;
  if (!r.ok) throw new MpError('consulta', 'Não consegui consultar a assinatura.');
  return r.json;
}
export async function getAuthorizedPayment(id) {
  const r = await call(`/authorized_payments/${encodeURIComponent(id)}`, { token: platform() });
  if (r.status === 404) return null;
  if (!r.ok) throw new MpError('consulta', 'Não consegui consultar a cobrança.');
  return r.json;
}
export async function findSubscriptions(ref) {
  const r = await call(`/preapproval/search?external_reference=${encodeURIComponent(ref)}&limit=20`, { token: platform() });
  if (!r.ok) throw new MpError('consulta', 'Não consegui consultar a assinatura.');
  return (r.json.results || []).filter((s) => s.external_reference === ref);
}
export async function cancelPreapproval(id) {
  const r = await call(`/preapproval/${encodeURIComponent(id)}`, { method: 'PUT', token: platform(), body: { status: 'cancelled' } });
  if (!r.ok) throw new MpError('cancelar', 'Não consegui cancelar a assinatura agora.');
}
