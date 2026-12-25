'use server';
import { q, tx } from './db';
import { requireUser } from './user';
import { text, id, int, money, ok, oneOf } from './valid';
import { parseHm, slugify } from '@/lib/format';
import { dropAccount } from './mp';
import { confirmByCode } from './pagamento';
import { enforce } from './planos';
import { normalizePixKey } from './pix';
import { confirmPix } from './agenda';
import { notifyConfirmed } from './notify';
import { nowIn } from './agenda-core';
import { back } from './nav';

const AJ = '/painel/ajustes', SV = '/painel/servicos', AG = '/painel/agenda';

export async function saveProfile(f) {
  const u = await requireUser();
  const business = text(f, 'business', 60), slug = slugify(text(f, 'slug', 40)), phone = text(f, 'phone', 20), address = text(f, 'address', 120);
  const open = parseHm(text(f, 'open', 5)), close = parseHm(text(f, 'close', 5));
  const picked = f.getAll('days').map(String), days = [0, 1, 2, 3, 4, 5, 6].filter((d) => picked.includes(String(d)));
  const step = int(f, 'step', 15, 60, 30), pct = int(f, 'pct', 10, 100, 50), tol = int(f, 'tol', 0, 60, 15), full = int(f, 'full', 1, 20, 8);
  const pixType = oneOf(f, 'pix_type', ['telefone', 'cpfcnpj', 'email', 'aleatoria'], ''), pixRaw = text(f, 'pix_key', 80), city = text(f, 'city', 15), allowRest = f.get('allow_rest') === 'on';
  const hold = Number(oneOf(f, 'hold', ['5', '10', '15', '30'], '10')), emailHold = f.get('email_hold') === 'on';
  const cancelHours = int(f, 'cancel_hours', 0, 72, 3), msgs = ['confirm', 'remind', 'charge'].map((k) => text(f, `msg_${k}`, 300));
  const pixKey = pixRaw ? normalizePixKey(pixType, pixRaw) : '';
  if (pixRaw && !pixKey) back(AJ, 'pix');
  const mode = oneOf(f, 'deposit_mode', ['mercadopago', 'pix', 'local'], 'mercadopago');
  if (mode === 'pix' && !pixKey) back(AJ, 'pix-obrigatorio');   // sem chave, a página não teria como mostrar o Pix
  if (business.length < 2 || slug.length < 3 || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) || !ok(open) || !ok(close) || close <= open || !days.length || ![15, 30, 60].includes(step)) back(AJ, 'dados');
  try {
    await q('update profiles set business=$2, slug=$3, phone=$4, address=$5, open_min=$6, close_min=$7, days=$8, step_min=$9, deposit_pct=$10, tolerance_min=$11, full_day=$12, pix_key=$13, pix_type=$14, city=$15, allow_rest_online=$16, cancel_hours=$17, msg_confirm=$18, msg_remind=$19, msg_charge=$20, hold_minutes=$21, email_hold=$22, deposit_mode=$23 where user_id=$1',
      [u.id, business, slug, phone, address, open, close, days, step, pct, tol, full, pixKey, pixKey ? pixType : '', city, allowRest, cancelHours, ...msgs, hold, emailHold, mode]);
  } catch (e) {
    if (e.code === '23505') back(AJ, 'slug');
    throw e;
  }
  back(AJ, 'ok');
}

export async function disconnectMp() {
  const u = await requireUser();
  await dropAccount(u.id);
  back(AJ, 'mp-desconectado');
}

function readService(f) {
  return { name: text(f, 'name', 60), price: money(f, 'price'), dur: int(f, 'duration', 5, 480, 30), buf: int(f, 'buffer', 0, 120, 10) };
}
export async function addService(f) {
  const u = await requireUser(), s = readService(f);
  if (s.name.length < 2 || !ok(s.price) || s.price < 1 || s.price > 5000) back(SV, 'dados');
  const [{ n }] = await q('select count(*)::int as n from services where user_id=$1', [u.id]);
  if (n >= 30) back(SV, 'limite');
  await enforce(u.id, 'services');
  await q('insert into services (user_id, name, price, duration_min, buffer_min) values ($1,$2,$3,$4,$5)', [u.id, s.name, s.price, s.dur, s.buf]);
  back(SV, 'ok');
}
export async function saveService(f) {
  const u = await requireUser(), s = readService(f), sid = id(f);
  if (!sid || s.name.length < 2 || !ok(s.price) || s.price < 1 || s.price > 5000) back(SV, 'dados');
  await q('update services set name=$3, price=$4, duration_min=$5, buffer_min=$6, active=$7 where user_id=$1 and id=$2', [u.id, sid, s.name, s.price, s.dur, s.buf, f.get('active') === 'on']);
  back(SV, 'ok');
}
export async function deleteService(f) {
  const u = await requireUser();
  await q('delete from services where user_id=$1 and id=$2', [u.id, id(f)]);
  back(SV, 'ok');
}
// Todas as ações abaixo só mexem em atendimentos do próprio usuário (user_id na consulta).
export async function cancelAppointment(f) {
  const u = await requireUser();
  await q("update appointments set status='cancelado', cancelled_by='profissional', hold_expires_at=null where user_id=$1 and id=$2 and status in ('aguardando','agendado','conflito')", [u.id, id(f)]);
  back(AG, 'cancelado');
}
export async function markNoShow(f) {
  const u = await requireUser();
  await q("update appointments set status='nao' where user_id=$1 and id=$2 and status in ('agendado','andamento')", [u.id, id(f)]);
  back(AG, 'faltou');
}
// Restante recebido no local: registra o pagamento e fecha o atendimento (também serve para um atendimento já concluído e a receber).
export async function receiveRest(f) {
  const u = await requireUser(), aid = id(f), method = oneOf(f, 'method', ['dinheiro', 'pix', 'cartao'], 'dinheiro');
  await tx(async (run) => {
    const [a] = await run("select a.amount, a.status, p.tz from appointments a join profiles p on p.user_id=a.user_id where a.user_id=$1 and a.id=$2 and a.status in ('agendado','andamento','atendido') and a.paid_on is null for update of a", [u.id, aid]);
    if (!a) return;
    const [{ paid }] = await run("select coalesce(sum(amount),0) as paid from payments where appointment_id=$1 and status='aprovado'", [aid]);
    const rest = Math.round(Number(a.amount) * 100) - Math.round(Number(paid) * 100);
    if (rest > 0) await run("insert into payments (user_id, appointment_id, kind, amount, method) values ($1,$2,'restante',$3,$4)", [u.id, aid, rest / 100, method]);
    await run("update appointments set status='atendido', paid_on=$2 where id=$1", [aid, nowIn(a.tz).day]);
  });
  back(AG, 'recebido');
}
// Marca o sinal como devolvido (a devolução em si é feita no Mercado Pago).
export async function refundDeposit(f) {
  const u = await requireUser(), aid = id(f);
  await q("update payments set status='devolvido' where user_id=$1 and appointment_id=$2 and status='aprovado' and (kind='sinal' or method='mercadopago')", [u.id, aid]);
  await q("update appointments set status='cancelado' where user_id=$1 and id=$2 and status='conflito'", [u.id, aid]);
  back(AG, 'devolvido');
}
// Procura o pagamento no Mercado Pago quando o aviso automático não chegou.
export async function verifyPayment(f) {
  const u = await requireUser();
  const [a] = await q("select code from appointments where user_id=$1 and id=$2 and status in ('aguardando','expirado')", [u.id, id(f)]);
  let m = 'sem-pagamento';
  if (a) {
    try { const r = await confirmByCode(u.id, a.code); m = r.ok ? 'verificado' : 'sem-pagamento'; }
    catch (e) { console.error(e); m = 'erro-mp'; }
  }
  back(AG, m);
}

// Sinal por Pix: o profissional conferiu no banco e confirma. A reserva fica firme e o cliente recebe o e-mail de confirmação.
export async function confirmDeposit(f) {
  const u = await requireUser(), aid = id(f);
  const r = await confirmPix(u.id, aid);
  if (r.confirmed) await notifyConfirmed(r.id);
  back(AG, r.conflict ? 'conflito-pix' : r.ok ? 'sinal-confirmado' : 'sem-pix');
}
