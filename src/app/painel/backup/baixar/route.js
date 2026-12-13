import { currentUser } from '@/server/auth';
import { q } from '@/server/db';
import { snapshot, seal } from '@/server/backup';

export const dynamic = 'force-dynamic';

// Gera o arquivo de backup do usuário logado (com senha opcional).
export async function POST(req) {
  const u = await currentUser();
  if (!u) return new Response('Faça login.', { status: 401 });
  const password = String((await req.formData().catch(() => null))?.get('password') ?? '').slice(0, 100);
  if (password && password.length < 6) return new Response('A senha precisa ter pelo menos 6 caracteres.', { status: 400 });
  const body = seal(await snapshot(u.id), password);
  await q('update profiles set last_backup_at=now() where user_id=$1', [u.id]);
  return new Response(body, { headers: { 'content-type': 'application/json', 'content-disposition': `attachment; filename="agenda-pro-backup-${new Date().toISOString().slice(0, 10)}.json"`, 'cache-control': 'no-store' } });
}
