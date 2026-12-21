'use server';
import { revalidatePath } from 'next/cache';
import { q } from './db';
import { ctx } from './perfil';
import { tooMany } from './limit';
import { back } from './nav';
import { sniffImage, LOGO_MAX } from '@/lib/imagem';

const fail = (message) => ({ ok: false, message });

// Guarda o logotipo (o navegador já reduziu a imagem). Só PNG, JPG e WebP, reconhecidos pelos bytes.
export async function saveLogo(f) {
  const { u } = await ctx();
  if (await tooMany('logo', 20, 10)) return fail('Muitas tentativas. Espere alguns minutos.');
  const file = f.get('file');
  if (!file || typeof file.arrayBuffer !== 'function' || !file.size) return fail('Escolha uma imagem.');
  if (file.size > LOGO_MAX) return fail('A imagem é grande demais (máximo 200 KB). Tente uma menor.');
  const buf = Buffer.from(await file.arrayBuffer()), mime = sniffImage(buf);
  if (!mime) return fail('Use uma imagem PNG, JPG ou WebP.');
  await q(`insert into logos (user_id, mime, data) values ($1,$2,$3) on conflict (user_id) do update set mime=$2, data=$3, updated_at=now()`, [u.id, mime, buf]);
  revalidatePath('/painel', 'layout');
  return { ok: true };
}

export async function removeLogo() {
  const { u } = await ctx();
  await q('delete from logos where user_id=$1', [u.id]);
  back('/painel/ajustes', 'logo-removido');
}
