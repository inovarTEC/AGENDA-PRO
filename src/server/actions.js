'use server';
import { redirect } from 'next/navigation';
import { q } from './db';
import { token, sha, hashPassword, checkPassword, createSession, endSession } from './auth';
import { sendConfirmation, sendReset } from './email';
import { isDisposable, normalizeEmail } from './email-rules';
import { PLAN } from './planos';
import { TERMS_VERSION } from '@/lib/empresa';
import { tooMany } from './limit';

const read = (f) => ({
  email: String(f.get('email') ?? '').trim().toLowerCase().slice(0, 200),
  password: String(f.get('password') ?? '').slice(0, 200),
});
const validEmail = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);

export async function signUp(form) {
  const { email, password } = read(form);
  if (!validEmail(email) || password.length < 8) redirect('/cadastro?m=dados');
  if (form.get('accept') !== 'on') redirect('/cadastro?m=aceite');
  if (isDisposable(email)) redirect('/cadastro?m=descartavel');
  if (await tooMany('signup', 5, 60)) redirect('/cadastro?m=limite');
  await q('insert into users (email) values ($1) on conflict (email) do nothing', [email]);
  const [u] = await q('select id, confirmed_at from users where email=$1', [email]);
  await q('update users set terms_accepted_at=now(), terms_version=$2 where id=$1 and confirmed_at is null', [u.id, TERMS_VERSION]);
  const recent = await q("select 1 from confirmations where user_id=$1 and created_at > now() - interval '1 minute'", [u.id]);
  let failed = false;
  if (!u.confirmed_at && !recent.length) {
    const t = token();
    await q('insert into confirmations (token_hash,user_id,password_hash) values ($1,$2,$3)', [sha(t), u.id, hashPassword(password)]);
    try { await sendConfirmation(email, t); }
    catch (e) { console.error(e); failed = true; await q('delete from confirmations where token_hash=$1', [sha(t)]); }
  }
  redirect(failed ? '/cadastro?m=envio' : '/cadastro?m=ok');
}

export async function confirmEmail(form) {
  const t = String(form.get('token') ?? '');
  const { password } = read(form);
  const [c] = await q("select user_id, password_hash from confirmations where token_hash=$1 and created_at > now() - interval '24 hours'", [sha(t)]);
  if (!c || !checkPassword(password, c.password_hash)) redirect(`/confirmar?token=${encodeURIComponent(t)}&m=erro`);
  await q('update users set password_hash=$2, confirmed_at=coalesce(confirmed_at, now()) where id=$1', [c.user_id, c.password_hash]);
  await q('delete from confirmations where user_id=$1', [c.user_id]);
  // Teste grátis: uma vez por pessoa (pelo e-mail normalizado, guardado só como hash).
  const [usr] = await q('select email from users where id=$1', [c.user_id]);
  const first = await q('insert into trial_used (email_hash) values ($1) on conflict (email_hash) do nothing returning email_hash', [sha(normalizeEmail(usr.email))]);
  if (first.length) await q('update users set trial_ends_at = now() + make_interval(days => $2::int) where id=$1 and trial_ends_at is null', [c.user_id, PLAN.trialDays]);
  await createSession(c.user_id);
  redirect('/painel');
}

export async function signIn(form) {
  const { email, password } = read(form);
  const [u] = await q('select id, password_hash, locked_until > now() as locked from users where email=$1 and confirmed_at is not null', [email]);
  if (!u || u.locked) redirect('/entrar?m=erro');
  if (!checkPassword(password, u.password_hash)) {
    await q("update users set failed_logins = case when failed_logins>=4 then 0 else failed_logins+1 end, locked_until = case when failed_logins>=4 then now() + interval '15 minutes' else locked_until end where id=$1", [u.id]);
    redirect('/entrar?m=erro');
  }
  await q('update users set failed_logins=0, locked_until=null where id=$1', [u.id]);
  await createSession(u.id);
  redirect('/painel');
}

export async function signOut() {
  await endSession();
  redirect('/entrar');
}

export async function forgotPassword(form) {
  const { email } = read(form);
  if (!validEmail(email)) redirect('/esqueci?m=dados');
  if (await tooMany('reset', 5, 60)) redirect('/esqueci?m=limite');
  const [u] = await q('select id from users where email=$1 and confirmed_at is not null', [email]);
  if (u) {
    const recent = await q("select 1 from password_resets where user_id=$1 and created_at > now() - interval '1 minute'", [u.id]);
    if (!recent.length) {
      const t = token();
      await q('insert into password_resets (token_hash,user_id) values ($1,$2)', [sha(t), u.id]);
      try { await sendReset(email, t); } catch (e) { console.error(e); await q('delete from password_resets where token_hash=$1', [sha(t)]); }
    }
  }
  redirect('/esqueci?m=ok'); // mesma resposta exista a conta ou não
}

export async function resetPassword(form) {
  const t = String(form.get('token') ?? ''), { password } = read(form);
  const back = (m) => redirect(`/redefinir?token=${encodeURIComponent(t)}&m=${m}`);
  if (password.length < 8) back('dados');
  const [r] = await q("select user_id from password_resets where token_hash=$1 and created_at > now() - interval '1 hour'", [sha(t)]);
  if (!r) back('erro');
  await q('update users set password_hash=$2, failed_logins=0, locked_until=null where id=$1', [r.user_id, hashPassword(password)]);
  await q('delete from sessions where user_id=$1', [r.user_id]);
  await q('delete from password_resets where user_id=$1', [r.user_id]);
  redirect('/entrar?m=senha-ok');
}
