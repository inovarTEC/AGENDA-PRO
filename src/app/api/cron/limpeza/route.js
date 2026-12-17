import { createHash, timingSafeEqual } from 'node:crypto';
import { limpar } from '@/server/limpeza';

export const dynamic = 'force-dynamic';

const same = (a, b) => timingSafeEqual(createHash('sha256').update(String(a)).digest(), createHash('sha256').update(String(b)).digest());

// Chamada todo dia pela função agendada da Netlify (netlify/functions/limpeza.mjs), com o segredo CRON_SECRET.
export async function POST(req) {
  const secret = process.env.CRON_SECRET || '';
  const sent = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (secret.length < 16 || !same(sent, secret)) return new Response('não autorizado', { status: 401 });
  try { return Response.json({ ok: true, ...(await limpar()) }); }
  catch (e) { console.error('limpeza', e); return new Response('erro', { status: 500 }); }
}
