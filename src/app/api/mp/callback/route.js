import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { currentUser } from '@/server/auth';
import { appCredentials, redirectUri, saveAccount } from '@/server/mp';
import { exchangeCode } from '@/server/mp-core';

export const dynamic = 'force-dynamic';

// O Mercado Pago volta para cá com o código de autorização.
export async function GET(req) {
  const home = process.env.APP_URL, go = (m) => NextResponse.redirect(`${home}/painel/ajustes?m=${m}`);
  const u = await currentUser();
  if (!u) return NextResponse.redirect(`${home}/entrar`);
  const sp = new URL(req.url).searchParams, jar = await cookies();
  const state = jar.get('mp_state')?.value;
  jar.delete('mp_state');
  if (!state || sp.get('state') !== state || !sp.get('code')) return go('mp-erro');
  try {
    await saveAccount(u.id, await exchangeCode({ ...appCredentials(), code: sp.get('code'), redirect: redirectUri() }));
  } catch (e) { console.error(e); return go('mp-erro'); }
  return go('mp-ok');
}
