import { validSignature, getPayment, getSubscription, getAuthorizedPayment } from '@/server/mp-core';
import { sellerToken } from '@/server/mp';
import { finish } from '@/server/pagamento';
import { applySubscription } from '@/server/assinatura';

export const dynamic = 'force-dynamic';

// Avisos do Mercado Pago. O corpo nunca é usado como verdade: tudo é consultado direto na API.
//  - pagamento do sinal (tem ?p=<profissional>): consulta na conta do profissional;
//  - assinatura do Agenda Pro (subscription_preapproval / subscription_authorized_payment): consulta na conta da plataforma.
export async function POST(req) {
  const sp = new URL(req.url).searchParams, dataId = sp.get('data.id'), uid = sp.get('p');
  if (!validSignature({ secret: process.env.MP_WEBHOOK_SECRET, signature: req.headers.get('x-signature'), requestId: req.headers.get('x-request-id'), dataId }))
    return new Response('assinatura inválida', { status: 401 });
  const body = await req.json().catch(() => ({})), type = sp.get('type') || body.type;
  if (!dataId) return new Response('ok');
  try {
    if (type === 'payment' && /^\d{1,15}$/.test(uid ?? '')) {
      const pay = await getPayment(await sellerToken(uid), dataId);
      if (pay) await finish(uid, pay);
    } else if (type === 'subscription_preapproval') {
      const s = await getSubscription(dataId);
      if (s) await applySubscription(s);
    } else if (type === 'subscription_authorized_payment') {
      const a = await getAuthorizedPayment(dataId);
      const s = a?.preapproval_id ? await getSubscription(a.preapproval_id) : null;
      if (s) await applySubscription(s);
    }
  } catch (e) {
    console.error('webhook', e);
    if (!e.definitive) return new Response('erro', { status: 500 }); // o Mercado Pago tenta de novo
  }
  return new Response('ok');
}
