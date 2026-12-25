'use server';
import { cookies } from 'next/headers';
import { q, tx } from './db';
import { ctx } from './perfil';
import { back } from './nav';
import { text, id, int, money, ok, oneOf, date, split, plusMonths, groupKey } from './valid';
import { parseHm, onlyDigits, hhmm } from '@/lib/format';
import { nowIn, BookError, validDay } from './agenda-core';
import { addManual, move, slotsFor } from './agenda';
import { CATEGORIES } from './resultado';
import { NOTICE_KEYS } from './avisos';
import { snapshot, open, replaceAll, BackupError } from './backup';
import { enforce } from './planos';

const AG = '/painel/agenda', RS = '/painel/resultado', CK = '/painel/checklists', BK = '/painel/backup', CL = '/painel/clientes';
const detail = (aid) => `${AG}/${aid}`;
const localNow = (tz) => { const n = nowIn(tz); return `${n.day} ${hhmm(n.min)}`; };
// Soma serviços e materiais cobrados no total do atendimento.
const recalc = (run, uid, aid) => run("update appointments set amount = coalesce((select sum(i.amount) from appointment_items i where i.appointment_id=appointments.id and (i.kind='servico' or i.charge)),0) where user_id=$1 and id=$2", [uid, aid]);

// ---------- atendimentos
// Horários livres para o agendamento manual: a mesma grade que o cliente vê (expediente, folga e reservas em andamento).
export async function manualSlots(d) {
  const { u, p } = await ctx();
  const ids = [...new Set((Array.isArray(d?.ids) ? d.ids : []).map(Number))].filter((n) => Number.isSafeInteger(n) && n > 0).slice(0, 12);
  const rows = ids.length ? await q('select duration_min, buffer_min from services where user_id=$1 and id = any($2::bigint[])', [u.id, ids]) : [];
  const given = Number(d?.duration), dur = Number.isInteger(given) && given >= 5 && given <= 480 ? given : rows.reduce((a, r) => a + Number(r.duration_min), 0) || 30;
  const buffer = rows.length ? Math.max(...rows.map((r) => Number(r.buffer_min))) : 0;
  const day = String(d?.day ?? '');
  return { ok: true, slots: validDay(day) ? await slotsFor(p, day, dur, buffer) : [] };
}
export async function createAppointment(f) {
  const { u, p } = await ctx();
  const clientId = id(f, 'client_id'), name = text(f, 'name', 80), phone = onlyDigits(text(f, 'phone', 20)).slice(0, 13), email = text(f, 'email', 200).toLowerCase();
  const day = date(f, 'day'), start = parseHm(text(f, 'time', 5)), force = f.get('force') === 'on';
  const ids = f.getAll('service').map(Number).filter((n) => Number.isSafeInteger(n) && n > 0).slice(0, 12);
  const catalog = ids.length ? await q('select id, name, price, duration_min, buffer_min from services where user_id=$1 and id = any($2::bigint[])', [u.id, ids]) : [];
  const items = catalog.map((s) => ({ name: s.name, cents: Math.round(Number(s.price) * 100) }));
  const extraName = text(f, 'extra_name', 80), extra = money(f, 'extra_price');
  if (extraName && ok(extra)) items.push({ name: extraName, cents: Math.round(extra * 100) });
  const sum = catalog.reduce((a, s) => a + Number(s.duration_min), 0), dur = int(f, 'duration', 5, 480, sum || 30);
  const buffer = catalog.length ? Math.max(...catalog.map((s) => Number(s.buffer_min))) : 0;
  const to = `${AG}/novo`;
  if (!day || !ok(start) || (!clientId && name.length < 2)) back(to, 'dados');
  if (!items.length) back(to, 'itens');
  await enforce(u.id, 'appointments', { month: day.slice(0, 7) });
  try {
    const r = await addManual(p, { client: { id: clientId, name, phone, email }, items, day, start, dur, buffer, force });
    back(detail(r.id), 'criado');
  } catch (e) {
    if (e instanceof BookError) back(to, e.code === 'horario_ocupado' ? 'ocupado' : 'dados');
    throw e;
  }
}
export async function moveAppointment(f) {
  const { u, p } = await ctx(), aid = id(f), day = date(f, 'day'), start = parseHm(text(f, 'time', 5));
  if (!aid || !day || !ok(start)) back(detail(aid), 'dados');
  try { await move(p, aid, day, start, f.get('force') === 'on'); } catch (e) {
    if (e instanceof BookError) back(detail(aid), e.code === 'horario_ocupado' ? 'ocupado' : 'status');
    throw e;
  }
  back(detail(aid), 'remarcado');
}
export async function addItem(f) {
  const { u } = await ctx(), aid = id(f), kind = oneOf(f, 'kind', ['servico', 'material'], 'servico'), description = text(f, 'description', 80), amount = money(f, 'amount', { allowZero: kind === 'material' });
  if (!aid || description.length < 2 || !ok(amount)) back(detail(aid), 'dados');
  await tx(async (run) => {
    const [a] = await run("select 1 as x from appointments where user_id=$1 and id=$2 and status in ('agendado','andamento','atendido')", [u.id, aid]);
    if (!a) return;
    await run('insert into appointment_items (user_id, appointment_id, description, amount, kind, charge) values ($1,$2,$3,$4,$5,$6)', [u.id, aid, description, amount, kind, kind === 'servico' || f.get('charge') === 'on']);
    await recalc(run, u.id, aid);
  });
  back(detail(aid), 'ok');
}
export async function removeItem(f) {
  const { u } = await ctx(), iid = id(f, 'item');
  const aid = await tx(async (run) => {
    const [d] = await run('delete from appointment_items where user_id=$1 and id=$2 returning appointment_id', [u.id, iid]);
    if (d) await recalc(run, u.id, d.appointment_id);
    return d?.appointment_id;
  });
  back(aid ? detail(aid) : AG, 'ok');
}
export async function arrive(f) {
  const { u, p } = await ctx(), aid = id(f);
  await q("update appointments set arrived_at=$3::timestamp, status = case when status='agendado' then 'andamento' else status end where user_id=$1 and id=$2 and status in ('agendado','andamento')", [u.id, aid, localNow(p.tz)]);
  back(detail(aid), 'chegou');
}
export async function leave(f) {
  const { u, p } = await ctx(), aid = id(f);
  await q("update appointments set left_at=$3::timestamp where user_id=$1 and id=$2 and status in ('andamento','atendido')", [u.id, aid, localNow(p.tz)]);
  back(detail(aid), 'saiu');
}
// Concluir sem receber o restante: fica em "A receber".
export async function finishService(f) {
  const { u, p } = await ctx(), aid = id(f);
  await tx(async (run) => {
    const [a] = await run("select amount from appointments where user_id=$1 and id=$2 and status in ('agendado','andamento') for update", [u.id, aid]);
    if (!a) return;
    const [{ paid }] = await run("select coalesce(sum(amount),0) as paid from payments where appointment_id=$1 and status='aprovado'", [aid]);
    const settled = Math.round(Number(a.amount) * 100) - Math.round(Number(paid) * 100) <= 0;
    await run("update appointments set status='atendido', paid_on = case when $3 then $4::date else paid_on end, left_at = coalesce(left_at, $5::timestamp) where id=$1 and user_id=$2", [aid, u.id, settled, nowIn(p.tz).day, localNow(p.tz)]);
  });
  back(detail(aid), 'concluido');
}
// Ocultar da agenda (não apaga nada: continua no Resultado). Só o que já está resolvido: pago, falta ou cancelado sem sinal a devolver.
const NO_MP_PENDING = "not exists (select 1 from payments x where x.appointment_id=appointments.id and x.status='aprovado' and (x.kind='sinal' or x.method='mercadopago'))";
const HIDEABLE = `((status='atendido' and paid_on is not null) or status='nao' or (status='cancelado' and ${NO_MP_PENDING}))`;
export async function archiveAppointment(f) {
  const { u } = await ctx();
  await q(`update appointments set archived=true where user_id=$1 and id=$2 and not archived and ${HIDEABLE}`, [u.id, id(f)]);
  back(AG, 'arquivado');
}
export async function unarchiveAppointment(f) {
  const { u } = await ctx();
  await q('update appointments set archived=false where user_id=$1 and id=$2 and archived', [u.id, id(f)]);
  back(`${AG}?f=ocultos`, 'mostrado');
}
// "Limpar tela": oculta de uma vez os atendidos já pagos, ou as faltas e cancelamentos já resolvidos.
export async function hideMany(f) {
  const { u } = await ctx(), scope = oneOf(f, 'scope', ['atendidos', 'nao'], '');
  if (!scope) back(AG);
  const cond = scope === 'atendidos' ? "status='atendido' and paid_on is not null" : `(status='nao' or (status='cancelado' and ${NO_MP_PENDING}))`;
  await q(`update appointments set archived=true where user_id=$1 and not archived and ${cond}`, [u.id]);
  back(`${AG}?f=${scope}`, 'limpo');
}
// Só apaga se não houver pagamento registrado (senão o faturamento mudaria). Nesse caso use Arquivar ou Cancelar.
export async function deleteAppointment(f) {
  const { u } = await ctx(), aid = id(f);
  const del = await q('delete from appointments a where a.user_id=$1 and a.id=$2 and not exists (select 1 from payments x where x.appointment_id=a.id) returning id', [u.id, aid]);
  back(del.length ? AG : detail(aid), del.length ? 'excluido' : 'tem-pagamento');
}

// ---------- clientes
export async function saveClient(f) {
  const { u } = await ctx(), cid = id(f), name = text(f, 'name', 80), phone = onlyDigits(text(f, 'phone', 20)).slice(0, 13), email = text(f, 'email', 200).toLowerCase();
  if (!cid || name.length < 2) back(`${CL}/${cid}`, 'dados');
  await q('update clients set name=$3, phone=$4, email=$5 where user_id=$1 and id=$2', [u.id, cid, name, phone, email]);
  back(`${CL}/${cid}`, 'ok');
}

// Remove só o contato (nome, telefone e e-mail). Atendimentos e pagamentos ficam no histórico e nas somas do Resultado.
// Bloqueia enquanto houver algo em aberto: reserva marcada, valor a receber ou sinal a devolver.
export async function removeClient(f) {
  const { u } = await ctx(), cid = id(f), to = `${CL}/${cid}`;
  if (!cid) back(CL);
  if (f.get('confirm') !== 'on') back(to, 'confirmar');
  const [open] = await q(`select 1 as x from appointments a where a.user_id=$1 and a.client_id=$2 and (
      a.status in ('agendado','andamento','conflito') or (a.status='aguardando' and a.hold_expires_at > now()) or (a.status='atendido' and a.paid_on is null)
      or (a.status='cancelado' and exists (select 1 from payments x where x.appointment_id=a.id and x.status='aprovado' and (x.kind='sinal' or x.method='mercadopago')))) limit 1`, [u.id, cid]);
  if (open) back(to, 'em-aberto');
  const r = await q("update clients set name='Cliente removido', phone='', email='', removed_at=now() where user_id=$1 and id=$2 and removed_at is null returning id", [u.id, cid]);
  back(CL, r.length ? 'removido' : 'dados');
}

// ---------- ganhos e gastos lançados
export async function addEntry(f) {
  const { u, p } = await ctx(), kind = oneOf(f, 'kind', ['ganho', 'gasto'], 'gasto'), description = text(f, 'description', 80), amount = money(f, 'amount');
  const on = date(f, 'date', { noFuture: true, today: nowIn(p.tz).day });
  const category = kind === 'gasto' ? oneOf(f, 'category', CATEGORIES, 'Outros') : '', parts = kind === 'gasto' ? int(f, 'parts', 1, 24, 1) : 1;
  if (description.length < 2 || !ok(amount) || !on) back(RS, 'dados');
  const key = parts > 1 ? groupKey() : null;
  await tx(async (run) => {
    const values = split(amount, parts);
    for (let i = 0; i < parts; i++) await run('insert into entries (user_id,kind,description,amount,on_date,category,group_key,part,parts) values ($1,$2,$3,$4,$5::date,$6,$7,$8,$9)', [u.id, kind, description, values[i], plusMonths(on, i), category, key, i + 1, parts]);
  });
  back(RS, 'ok');
}
export async function deleteEntry(f) {
  const { u } = await ctx();
  await q('delete from entries where user_id=$1 and (id=$2 or (group_key is not null and group_key = (select group_key from entries where user_id=$1 and id=$2)))', [u.id, id(f)]);
  back(RS, 'apagado');
}

// ---------- checklists
const LIST_MAX = 30, ITEM_MAX = 50;
export async function createChecklist(f) {
  const { u } = await ctx(), name = text(f, 'name', 60);
  if (name.length < 2) back(CK, 'dados');
  const [{ n }] = await q('select count(*)::int as n from checklists where user_id=$1', [u.id]);
  if (n >= LIST_MAX) back(CK, 'limite');
  await enforce(u.id, 'checklists');
  await q('insert into checklists (user_id,name) values ($1,$2)', [u.id, name]);
  back(CK, 'ok');
}
export async function addCheckItem(f) {
  const { u } = await ctx(), lid = id(f), t = text(f, 'text', 100);
  if (!lid || t.length < 1) back(CK, 'dados');
  const [l] = await q('select (select count(*)::int from checklist_items where checklist_id=$2) as n, (select coalesce(max(pos),0) from checklist_items where checklist_id=$2) as pos from checklists where user_id=$1 and id=$2', [u.id, lid]);
  if (!l) back(CK, 'dados');
  if (l.n >= ITEM_MAX) back(CK, 'limite');
  await q('insert into checklist_items (checklist_id,user_id,text,pos) values ($1,$2,$3,$4)', [lid, u.id, t, Number(l.pos) + 1]);
  back(CK, 'ok');
}
export async function toggleCheckItem(f) {
  const { u } = await ctx();
  await q('update checklist_items set done = not done where user_id=$1 and id=$2', [u.id, id(f)]);
  back(CK);
}
export async function moveCheckItem(f) {
  const { u } = await ctx(), iid = id(f), up = f.get('dir') === 'up';
  await tx(async (run) => {
    const [a] = await run('select checklist_id from checklist_items where user_id=$1 and id=$2', [u.id, iid]);
    if (!a) return;
    // Renumera a lista inteira (1, 2, 3...) já com o item trocado de lugar.
    const list = (await run('select id from checklist_items where checklist_id=$1 order by pos, id', [a.checklist_id])).map((r) => String(r.id));
    const i = list.indexOf(String(iid)), j = up ? i - 1 : i + 1;
    if (j >= 0 && j < list.length) [list[i], list[j]] = [list[j], list[i]];
    for (let n = 0; n < list.length; n++) await run('update checklist_items set pos=$2 where id=$1', [list[n], n + 1]);
  });
  back(CK);
}
export async function deleteCheckItem(f) {
  const { u } = await ctx();
  await q('delete from checklist_items where user_id=$1 and id=$2', [u.id, id(f)]);
  back(CK);
}
export async function resetChecklist(f) {
  const { u } = await ctx();
  await q('update checklist_items set done=false where user_id=$1 and checklist_id=$2', [u.id, id(f)]);
  back(CK);
}
export async function deleteChecklist(f) {
  const { u } = await ctx();
  await q('delete from checklists where user_id=$1 and id=$2', [u.id, id(f)]);
  back(CK, 'ok');
}

// ---------- avisos e aparência
export async function snoozeNotice(f) {
  const { u } = await ctx(), key = text(f, 'key', 20), days = int(f, 'days', 1, 7, 1);
  if (NOTICE_KEYS.includes(key)) await q("insert into notice_snoozes (user_id,key,until_at) values ($1,$2, now() + make_interval(days => $3::int)) on conflict (user_id,key) do update set until_at=excluded.until_at", [u.id, key, days]);
  back('/painel');
}
export async function setTheme(f) {
  await ctx();
  (await cookies()).set('tema', oneOf(f, 'theme', ['executivo', 'noturno', 'facil'], 'executivo'), { path: '/', maxAge: 31536000, sameSite: 'lax' });
  back('/painel/ajustes', 'tema');
}

// ---------- restaurar backup (baixar é a rota /painel/backup/baixar)
export async function stageBackup(f) {
  const { u } = await ctx(), file = f.get('file');
  if (!file || typeof file.text !== 'function' || !file.size || file.size > 3 * 1024 * 1024) back(BK, 'arquivo');
  let v;
  try { v = open(await file.text(), String(f.get('password') ?? '').slice(0, 200)); }
  catch (e) { if (e instanceof BackupError) back(BK, e.code); throw e; }
  await q("insert into backup_staging (user_id,kind,data) values ($1,'pending',$2::jsonb) on conflict (user_id,kind) do update set data=excluded.data, created_at=now()", [u.id, JSON.stringify(v)]);
  back(BK, 'previa');
}
export async function applyRestore() {
  const { u } = await ctx();
  const [s] = await q("select data from backup_staging where user_id=$1 and kind='pending'", [u.id]);
  if (!s) back(BK, 'arquivo');
  // Guarda uma cópia do estado atual (para desfazer) e só então troca os dados.
  await q("insert into backup_staging (user_id,kind,data) values ($1,'undo',$2::jsonb) on conflict (user_id,kind) do update set data=excluded.data, created_at=now()", [u.id, JSON.stringify((await snapshot(u.id)).data)]);
  await replaceAll(u.id, s.data);
  await q("delete from backup_staging where user_id=$1 and kind='pending'", [u.id]);
  back(BK, 'restaurado');
}
export async function cancelRestore() {
  const { u } = await ctx();
  await q("delete from backup_staging where user_id=$1 and kind='pending'", [u.id]);
  back(BK);
}
export async function undoRestore() {
  const { u } = await ctx();
  const [s] = await q("select data from backup_staging where user_id=$1 and kind='undo'", [u.id]);
  if (!s) back(BK, 'sem-copia');
  await replaceAll(u.id, s.data);
  await q("delete from backup_staging where user_id=$1 and kind='undo'", [u.id]);
  back(BK, 'desfeito');
}
