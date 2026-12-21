import { q } from '@/server/db';

export const dynamic = 'force-dynamic';

// Logotipo público do profissional (página de reservas, painel e e-mails). O endereço leva ?v=<versão>, então o cache é seguro.
export async function GET(_req, { params }) {
  const { slug } = await params;
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(String(slug)) || slug.length > 40) return new Response('não encontrado', { status: 404 });
  const [l] = await q('select l.mime, l.data from logos l join profiles p on p.user_id=l.user_id where p.slug=$1', [slug]);
  if (!l) return new Response('não encontrado', { status: 404 });
  return new Response(l.data, { headers: {
    'content-type': l.mime, 'cache-control': 'public, max-age=3600', 'x-content-type-options': 'nosniff',
    'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox",
  } });
}
