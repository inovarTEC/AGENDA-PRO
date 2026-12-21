import { randomBytes, scryptSync, createCipheriv, createDecipheriv } from 'node:crypto';
import { q, tx } from './db';
import { newCode } from './agenda-core';

export class BackupError extends Error {
  constructor(code, message) { super(message); this.code = code; }
}
const LIMITS = { services: 100, clients: 5000, appointments: 3000, items: 20000, payments: 10000, entries: 10000, checklists: 100, checklist_items: 5000 };

// ---------- exportar
export async function snapshot(userId) {
  const run = (sql) => q(sql, [userId]);
  const appointments = await run(`select id, client_id, starts_at::text as starts_at, ends_at::text as ends_at, amount::text as amount, status, paid_on::text as paid_on, code,
    deposit_pct, deposit_amount::text as deposit_amount, arrived_at::text as arrived_at, left_at::text as left_at, archived, created_at::text as created_at
    from appointments where user_id=$1 and status not in ('aguardando','expirado') order by id`);
  const ids = new Set(appointments.map((a) => String(a.id)));
  return {
    app: 'agenda-pro', version: 1, created: new Date().toISOString(),
    data: {
      services: await run('select id, name, price::text as price, duration_min, buffer_min, active from services where user_id=$1 order by id'),
      clients: await run('select id, name, phone, email, (removed_at is not null) as removed from clients where user_id=$1 order by id'),
      appointments,
      items: (await run('select id, appointment_id, description, amount::text as amount, kind, charge from appointment_items where user_id=$1 order by id')).filter((i) => ids.has(String(i.appointment_id))),
      payments: (await run('select id, appointment_id, kind, amount::text as amount, method, mp_payment_id, status, paid_at::text as paid_at from payments where user_id=$1 order by id')).filter((p) => ids.has(String(p.appointment_id))),
      entries: await run("select id, kind, description, amount::text as amount, on_date::text as on_date, category, group_key, part, parts from entries where user_id=$1 order by id"),
      checklists: await run('select id, name from checklists where user_id=$1 order by id'),
      checklist_items: await run('select id, checklist_id, text, done, pos from checklist_items where user_id=$1 order by id'),
    },
  };
}

// ---------- arquivo (com senha opcional: AES-256-GCM, chave derivada por scrypt)
const key = (password, salt) => scryptSync(String(password), salt, 32, { N: 16384, r: 8, p: 1 });
export function seal(obj, password) {
  const json = JSON.stringify(obj);
  if (!password) return json;
  const salt = randomBytes(16), iv = randomBytes(12), c = createCipheriv('aes-256-gcm', key(password, salt), iv);
  const ct = Buffer.concat([c.update(json, 'utf8'), c.final()]);
  return JSON.stringify({ app: 'agenda-pro', enc: 1, salt: salt.toString('base64'), iv: iv.toString('base64'), tag: c.getAuthTag().toString('base64'), data: ct.toString('base64') });
}
export function open(text, password) {
  let o;
  try { o = JSON.parse(text); } catch { throw new BackupError('invalido', 'O arquivo não é um backup do Agenda Pro.'); }
  if (o?.app !== 'agenda-pro') throw new BackupError('invalido', 'O arquivo não é um backup do Agenda Pro.');
  if (o.enc) {
    if (!password) throw new BackupError('senha', 'Este backup tem senha.');
    try {
      const d = createDecipheriv('aes-256-gcm', key(password, Buffer.from(o.salt, 'base64')), Buffer.from(o.iv, 'base64'));
      d.setAuthTag(Buffer.from(o.tag, 'base64'));
      o = JSON.parse(Buffer.concat([d.update(Buffer.from(o.data, 'base64')), d.final()]).toString('utf8'));
    } catch { throw new BackupError('senha', 'Senha incorreta ou arquivo adulterado.'); }
  }
  return validate(o);
}

// ---------- validação rigorosa: nada do arquivo entra no banco sem passar por aqui
const bad = () => { throw new BackupError('invalido', 'O arquivo está incompleto ou foi alterado.'); };
const str = (v, n, allowEmpty = true) => { if (typeof v !== 'string' || v.length > n || (!allowEmpty && !v)) bad(); return v.replace(/[\u0000-\u001f\u007f]/g, ' '); };
const num = (v, min, max) => { const x = Number(v); if (v === null || v === '' || !Number.isFinite(x) || x < min || x > max) bad(); return x; };
const int = (v, min, max) => { const x = num(v, min, max); if (!Number.isInteger(x)) bad(); return x; };
const bool = (v) => { if (typeof v !== 'boolean') bad(); return v; };
const one = (v, list) => { if (!list.includes(v)) bad(); return v; };
const day = (v) => { if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v) || Number.isNaN(+new Date(`${v}T12:00:00Z`))) bad(); return v; };
const ts = (v) => { if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(:\d{2}(\.\d+)?)?([+-]\d{2}(:?\d{2})?|Z)?$/.test(v) || Number.isNaN(+new Date(v.replace(' ', 'T').replace(/([+-]\d{2})$/, '$1:00')))) bad(); return v; };
const opt = (f) => (v) => (v === null || v === undefined ? null : f(v));
const rid = (v) => { if (typeof v !== 'string' && typeof v !== 'number') bad(); const s = String(v); if (!/^\d{1,15}$/.test(s)) bad(); return s; };
const arr = (name, v) => { if (!Array.isArray(v) || v.length > LIMITS[name]) bad(); return v; };
const STATUS = ['agendado', 'andamento', 'atendido', 'nao', 'cancelado', 'conflito'];
const rows = (name, d, f) => arr(name, d[name] ?? []).map((r) => { if (!r || typeof r !== 'object' || Array.isArray(r)) bad(); return f(r); });

export function validate(o) {
  const d = o?.data;
  if (o?.version !== 1 || !d || typeof d !== 'object') bad();
  const out = {
    services: rows('services', d, (r) => ({ name: str(r.name, 60, false), price: num(r.price, 1, 5000), duration_min: int(r.duration_min, 5, 480), buffer_min: int(r.buffer_min, 0, 120), active: bool(r.active) })),
    clients: rows('clients', d, (r) => ({ id: rid(r.id), name: str(r.name, 80, false), phone: str(r.phone ?? '', 20), email: str(r.email ?? '', 200), removed: r.removed === true })),
    appointments: rows('appointments', d, (r) => ({
      id: rid(r.id), client_id: rid(r.client_id), starts_at: ts(r.starts_at), ends_at: ts(r.ends_at), amount: num(r.amount, 0, 1e7), status: one(r.status, STATUS), paid_on: opt(day)(r.paid_on),
      code: str(r.code, 20, false), deposit_pct: int(r.deposit_pct, 0, 100), deposit_amount: num(r.deposit_amount, 0, 1e7), arrived_at: opt(ts)(r.arrived_at), left_at: opt(ts)(r.left_at), archived: bool(r.archived ?? false) })),
    items: rows('items', d, (r) => ({ appointment_id: rid(r.appointment_id), description: str(r.description, 80, false), amount: num(r.amount, 0, 1e7), kind: one(r.kind, ['servico', 'material']), charge: bool(r.charge) })),
    payments: rows('payments', d, (r) => ({ appointment_id: rid(r.appointment_id), kind: one(r.kind, ['sinal', 'restante']), amount: num(r.amount, 0.01, 1e7), method: str(r.method, 20, false), mp_payment_id: opt((v) => str(v, 40, false))(r.mp_payment_id), status: one(r.status, ['aprovado', 'devolvido']), paid_at: ts(r.paid_at) })),
    entries: rows('entries', d, (r) => ({ kind: one(r.kind, ['ganho', 'gasto']), description: str(r.description, 80, false), amount: num(r.amount, 0.01, 1e7), on_date: day(r.on_date), category: str(r.category ?? '', 30), group_key: opt((v) => str(v, 40))(r.group_key), part: int(r.part, 1, 24), parts: int(r.parts, 1, 24) })),
    checklists: rows('checklists', d, (r) => ({ id: rid(r.id), name: str(r.name, 60, false) })),
    checklist_items: rows('checklist_items', d, (r) => ({ checklist_id: rid(r.checklist_id), text: str(r.text, 100, false), done: bool(r.done), pos: int(r.pos, 0, 100000) })),
  };
  return out;
}
export const counts = (v) => Object.fromEntries(Object.keys(LIMITS).map((k) => [k, v[k].length]));

// ---------- restaurar: troca todos os dados do usuário pelos do backup (tudo ou nada)
export function replaceAll(userId, v) {
  return tx(async (run) => {
    for (const t of ['appointments', 'clients', 'services', 'entries', 'checklists']) await run(`delete from ${t} where user_id=$1`, [userId]);
    for (const s of v.services) await run('insert into services (user_id,name,price,duration_min,buffer_min,active) values ($1,$2,$3,$4,$5,$6)', [userId, s.name, s.price, s.duration_min, s.buffer_min, s.active]);
    const cid = new Map(), aid = new Map(), lid = new Map();
    for (const c of v.clients) cid.set(c.id, (await run('insert into clients (user_id,name,phone,email,removed_at) values ($1,$2,$3,$4,case when $5 then now() else null end) returning id', [userId, c.name, c.phone, c.email, c.removed]))[0].id);
    for (const a of v.appointments) {
      if (!cid.has(a.client_id)) continue;
      let code = a.code;
      if ((await run('select 1 as x from appointments where code=$1', [code])).length) code = newCode();
      aid.set(a.id, (await run(`insert into appointments (user_id,client_id,starts_at,ends_at,amount,status,paid_on,code,deposit_pct,deposit_amount,arrived_at,left_at,archived)
        values ($1,$2,$3::timestamp,$4::timestamp,$5,$6,$7,$8,$9,$10,$11::timestamp,$12::timestamp,$13) returning id`,
      [userId, cid.get(a.client_id), a.starts_at, a.ends_at, a.amount, a.status, a.paid_on, code, a.deposit_pct, a.deposit_amount, a.arrived_at, a.left_at, a.archived]))[0].id);
    }
    for (const i of v.items) if (aid.has(i.appointment_id)) await run('insert into appointment_items (user_id,appointment_id,description,amount,kind,charge) values ($1,$2,$3,$4,$5,$6)', [userId, aid.get(i.appointment_id), i.description, i.amount, i.kind, i.charge]);
    for (const p of v.payments) {
      if (!aid.has(p.appointment_id)) continue;
      const mp = p.mp_payment_id && !(await run('select 1 as x from payments where mp_payment_id=$1', [p.mp_payment_id])).length ? p.mp_payment_id : null;
      await run('insert into payments (user_id,appointment_id,kind,amount,method,mp_payment_id,status,paid_at) values ($1,$2,$3,$4,$5,$6,$7,$8::timestamptz)', [userId, aid.get(p.appointment_id), p.kind, p.amount, p.method, mp, p.status, p.paid_at]);
    }
    for (const e of v.entries) await run('insert into entries (user_id,kind,description,amount,on_date,category,group_key,part,parts) values ($1,$2,$3,$4,$5::date,$6,$7,$8,$9)', [userId, e.kind, e.description, e.amount, e.on_date, e.category, e.group_key, e.part, e.parts]);
    for (const l of v.checklists) lid.set(l.id, (await run('insert into checklists (user_id,name) values ($1,$2) returning id', [userId, l.name]))[0].id);
    for (const i of v.checklist_items) if (lid.has(i.checklist_id)) await run('insert into checklist_items (user_id,checklist_id,text,done,pos) values ($1,$2,$3,$4,$5)', [userId, lid.get(i.checklist_id), i.text, i.done, i.pos]);
  });
}
