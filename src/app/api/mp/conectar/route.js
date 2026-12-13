import { NextResponse } from 'next/server';
import { currentUser, token } from '@/server/auth';
import { appCredentials, redirectUri } from '@/server/mp';
import { authUrl } from '@/server/mp-core';

export const dynamic = 'force-dynamic';

// Começa a conexão: leva o profissional para a tela de autorização do Mercado Pago.
export async function GET() {
  const home = process.env.APP_URL;
  if (!(await currentUser())) return NextResponse.redirect(`${home}/entrar`);
  let url;
  const state = token();
  try { url = authUrl({ clientId: appCredentials().clientId, state, redirect: redirectUri() }); }
  catch (e) { console.error(e); return NextResponse.redirect(`${home}/painel/ajustes?m=mp-config`); }
  const res = NextResponse.redirect(url);
  res.cookies.set('mp_state', state, { httpOnly: true, sameSite: 'lax', path: '/api/mp', maxAge: 600, secure: process.env.NODE_ENV === 'production' });
  return res;
}
