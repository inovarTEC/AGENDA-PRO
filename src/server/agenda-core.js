// Regras da agenda: horários livres, preço do sinal, reserva sem choque e confirmação do pagamento.
// Sem dependência do Next: recebe q (consulta) e tx (transação) para poder ser testado com um banco de verdade.
import { randomInt } from 'node:crypto';

export const HOLD_MIN = 10;          // padrão: tempo que o horário fica preso aguardando o pagamento (cada profissional ajusta em Ajustes)
export const REST_LINK_MIN = 120;   // validade do link de pagamento do restante
export const PIX_WAIT_MIN = 120;    // depois do "Já paguei", quanto tempo o horário espera o profissional conferir o Pix
export const LOCAL_MAX_OPEN = 2;    // sem sinal: reservas futuras ao mesmo tempo por telefone ou e-mail
export const LEAD_MIN = 30;          // não aceita horário que começa em menos de 30 min
export const WINDOW_DAYS = 30;       // até quantos dias à frente o cliente pode marcar
export const MAX_SERVICES = 6;
export const MIN_DEPOSIT_CENTS = 100;
const ALPHA = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export class BookError extends Error {
  constructor(code, message) { super(message); this.code = code; }
}

export const newCode = (n = 10) => Array.from({ length: n }, () => ALPHA[randomInt(ALPHA.length)]).join('');
export const cents = (v) => Math.round(Number(v) * 100);
export function validDay(s) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(s))) return false;
  const d = new Date(`${s}T12:00:00Z`);
  return !Number.isNaN(+d) && d.toISOString().slice(0, 10) === s;
}
export const weekdayOf = (s) => new Date(`${s}T12:00:00Z`).getUTCDay();
export function addDays(s, n) {
  const d = new Date(`${s}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
// Dia e minuto atuais no fuso do profissional.
export function nowIn(tz, at = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .formatToParts(at).map((x) => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, min: Number(p.hour) * 60 + Number(p.minute) };
}

const BUSY = "(status in ('agendado','andamento','atendido') or (status='aguardando' and hold_expires_at > now()))";
const lock = (run, userId, day) => run('select pg_advisory_xact_lock(hashtextextended($1,0))', [`${userId}|${day}`]);

export function makeAgenda({ q, tx }) {
  // O servidor lê os serviços no banco e calcula tudo (o navegador nunca decide preço).
  async function quote(run, userId, depositPct, ids) {
    const list = [...new Set((Array.isArray(ids) ? ids : []).map(Number))];
    if (!list.length || list.length > MAX_SERVICES || !list.every((n) => Number.isSafeInteger(n) && n > 0)) throw new BookError('servicos', `Escolha de 1 a ${MAX_SERVICES} serviços.`);
    const rows = await run('select id, name, price, duration_min, buffer_min from services where user_id=$1 and active and id = any($2::bigint[])', [userId, list]);
    if (rows.length !== list.length) throw new BookError('servicos', 'Algum serviço não está mais disponível.');
    const items = list.map((n) => rows.find((r) => Number(r.id) === n)).map((r) => ({ id: Number(r.id), name: r.name, cents: cents(r.price), dur: Number(r.duration_min), buffer: Number(r.buffer_min) }));
    const total = items.reduce((a, x) => a + x.cents, 0);
    return { items, total, dur: items.reduce((a, x) => a + x.dur, 0), buffer: Math.max(...items.map((x) => x.buffer)), deposit: Math.round((total * depositPct) / 100) };
  }

  async function freeSlots(run, prof, day, dur, buffer, exceptId = 0) {
    const now = nowIn(prof.tz);
    if (!validDay(day) || day < now.day || day > addDays(now.day, WINDOW_DAYS)) return [];
    if (!prof.days.map(Number).includes(weekdayOf(day))) return [];
    const busy = await run(`select (extract(epoch from (starts_at - $2::timestamp)) / 60)::int as s, (extract(epoch from (ends_at - $2::timestamp)) / 60)::int as e
      from appointments where user_id=$1 and id <> $3 and ends_at > $2::timestamp and starts_at < $2::timestamp + interval '1 day' and ${BUSY}`, [prof.user_id, day, exceptId]);
    const out = [];
    for (let s = prof.open_min; s + dur <= prof.close_min; s += prof.step_min) {
      if (day === now.day && s < now.min + LEAD_MIN) continue;
      const end = s + dur + buffer;
      if (busy.some((b) => s < Number(b.e) && Number(b.s) < end)) continue;
      out.push(s);
    }
    return out;
  }

  async function slots(prof, day, ids) {
    const c = await quote(q, prof.user_id, prof.deposit_pct, ids);
    return freeSlots(q, prof, day, c.dur, c.buffer);
  }

  // Cria a reserva presa por prof.hold_minutes (padrão HOLD_MIN) minutos. Dois clientes nunca ficam com o mesmo horário.
  async function reserve(prof, d) {
    const mode = prof.deposit_mode || 'mercadopago', local = mode === 'local';
    const c = await quote(q, prof.user_id, local ? 0 : prof.deposit_pct, d.ids);
    if (!local && c.deposit < MIN_DEPOSIT_CENTS) throw new BookError('sinal_minimo', 'O sinal mínimo é R$ 1,00. Peça ao profissional para ajustar os preços.');
    if (!validDay(d.day) || !Number.isInteger(d.start) || d.start < 0 || d.start > 1439) throw new BookError('horario', 'Escolha o dia e o horário.');
    const end = d.start + c.dur + c.buffer, code = newCode();
    return tx(async (run) => {
      await lock(run, prof.user_id, d.day);
      await run("update appointments set status='expirado' where user_id=$1 and status='aguardando' and hold_expires_at <= now()", [prof.user_id]);
      if (local) {
        const [o] = await run(`select count(*)::int as n from appointments a join clients c on c.id=a.client_id where a.user_id=$1 and a.status in ('agendado','andamento') and a.starts_at > (now() at time zone $4)
          and ((c.phone <> '' and c.phone=$2) or (c.email <> '' and lower(c.email)=lower($3)))`, [prof.user_id, d.client.phone, d.client.email, prof.tz]);
        if (o.n >= LOCAL_MAX_OPEN) throw new BookError('limite_local', `Você já tem ${LOCAL_MAX_OPEN} reservas marcadas com este profissional. Depois de um atendimento, é possível marcar outra.`);
      }
      const [g] = await run(`select count(*)::int as n, count(*) filter (where lower(c.email)=lower($2))::int as same
        from appointments a join clients c on c.id=a.client_id where a.user_id=$1 and a.status='aguardando' and a.hold_expires_at > now()`, [prof.user_id, d.client.email]);
      if (g.same >= 3 || g.n >= 40) throw new BookError('muitas_pendentes', 'Há reservas aguardando pagamento. Conclua uma delas ou espere alguns minutos.');
      const free = await freeSlots(run, prof, d.day, c.dur, c.buffer);
      if (!free.includes(d.start)) throw new BookError('horario_ocupado', 'Esse horário acabou de ser ocupado. Escolha outro.');
      let [cl] = await run(`select id from clients where user_id=$1 and ((phone <> '' and phone=$2) or (email <> '' and lower(email)=lower($3))) order by id limit 1`, [prof.user_id, d.client.phone, d.client.email]);
      if (cl) await run('update clients set name=$2, phone=$3, email=$4 where id=$1', [cl.id, d.client.name, d.client.phone, d.client.email]);
      else [cl] = await run('insert into clients (user_id,name,phone,email) values ($1,$2,$3,$4) returning id', [prof.user_id, d.client.name, d.client.phone, d.client.email]);
      const [a] = await run(`insert into appointments (user_id, client_id, starts_at, ends_at, amount, status, code, deposit_pct, deposit_amount, hold_expires_at, pay_mode)
        values ($1, $2, $3::date + make_interval(mins => $4::int), $3::date + make_interval(mins => $5::int), $6, $11, $7, $8, $9, case when $11 = 'agendado' then null else now() + make_interval(mins => $10::int) end, $12) returning id`,
      [prof.user_id, cl.id, d.day, d.start, end, c.total / 100, code, local ? 0 : prof.deposit_pct, c.deposit / 100, prof.hold_minutes || HOLD_MIN, local ? 'agendado' : 'aguardando', mode]);
      for (const it of c.items) await run('insert into appointment_items (user_id, appointment_id, description, amount) values ($1,$2,$3,$4)', [prof.user_id, a.id, it.name, it.cents / 100]);
      return { id: Number(a.id), code, depositCents: c.deposit, totalCents: c.total, items: c.items };
    });
  }

  const overlaps = async (run, userId, start, end, exceptId = 0) => (await run(
    `select count(*)::int as n from appointments where user_id=$1 and id<>$4 and starts_at < $3::timestamp and $2::timestamp < ends_at and ${BUSY}`, [userId, start, end, exceptId]))[0].n > 0;

  // Atendimento lançado pelo próprio profissional (já confirmado, sem sinal). force=true aceita sobreposição.
  async function addManual(prof, d) {
    const items = (d.items ?? []).slice(0, 12);
    if (!items.length || !items.every((i) => i.name && Number.isInteger(i.cents) && i.cents > 0)) throw new BookError('itens', 'Informe ao menos um serviço com valor.');
    if (!validDay(d.day) || d.day < addDays(nowIn(prof.tz).day, -90) || d.day > addDays(nowIn(prof.tz).day, 365)) throw new BookError('horario', 'Informe um dia válido.');
    if (!Number.isInteger(d.start) || d.start < 0 || d.start > 1439 || !Number.isInteger(d.dur) || d.dur < 5 || d.dur > 480) throw new BookError('horario', 'Informe o horário e a duração.');
    const total = items.reduce((a, i) => a + i.cents, 0), end = d.start + d.dur + (d.buffer ?? 0), code = newCode();
    return tx(async (run) => {
      await lock(run, prof.user_id, d.day);
      await run("update appointments set status='expirado' where user_id=$1 and status='aguardando' and hold_expires_at <= now()", [prof.user_id]);
      const [t] = await run(`select ($1::date + make_interval(mins => $2::int))::text as s, ($1::date + make_interval(mins => $3::int))::text as e`, [d.day, d.start, end]);
      if (!d.force && await overlaps(run, prof.user_id, t.s, t.e)) throw new BookError('horario_ocupado', 'Já existe um atendimento neste horário.');
      let clientId = d.client.id ? Number(d.client.id) : 0;
      if (clientId) { const [c] = await run('select id from clients where user_id=$1 and id=$2 and removed_at is null', [prof.user_id, clientId]); if (!c) throw new BookError('cliente', 'Cliente não encontrado.'); }
      else {
        const [c] = await run(`select id from clients where user_id=$1 and ((phone <> '' and phone=$2) or (email <> '' and lower(email)=lower($3))) order by id limit 1`, [prof.user_id, d.client.phone ?? '', d.client.email ?? '']);
        clientId = c ? Number(c.id) : Number((await run('insert into clients (user_id,name,phone,email) values ($1,$2,$3,$4) returning id', [prof.user_id, d.client.name, d.client.phone ?? '', d.client.email ?? '']))[0].id);
      }
      const [a] = await run(`insert into appointments (user_id, client_id, starts_at, ends_at, amount, status, code, deposit_pct, deposit_amount)
        values ($1,$2,$3::timestamp,$4::timestamp,$5,'agendado',$6,0,0) returning id`, [prof.user_id, clientId, t.s, t.e, total / 100, code]);
      for (const i of items) await run("insert into appointment_items (user_id, appointment_id, description, amount, kind) values ($1,$2,$3,$4,'servico')", [prof.user_id, a.id, i.name, i.cents / 100]);
      return { id: Number(a.id), code };
    });
  }

  // Muda o dia e o horário de um atendimento confirmado, mantendo a duração.
  async function move(prof, id, day, start, force = false) {
    if (!validDay(day) || !Number.isInteger(start) || start < 0 || start > 1439) throw new BookError('horario', 'Informe um dia e um horário válidos.');
    return tx(async (run) => {
      const [a] = await run("select status, to_char(starts_at,'YYYY-MM-DD') as d, (extract(epoch from (ends_at - starts_at)) / 60)::int as span from appointments where user_id=$1 and id=$2 and status in ('agendado','andamento') for update", [prof.user_id, id]);
      if (!a) throw new BookError('status', 'Este atendimento não pode ser remarcado.');
      for (const d of [...new Set([a.d, day])].sort()) await lock(run, prof.user_id, d);
      const [t] = await run(`select ($1::date + make_interval(mins => $2::int))::text as s, ($1::date + make_interval(mins => $3::int))::text as e`, [day, start, start + a.span]);
      if (!force && await overlaps(run, prof.user_id, t.s, t.e, id)) throw new BookError('horario_ocupado', 'Já existe um atendimento neste horário.');
      await run('update appointments set starts_at=$3::timestamp, ends_at=$4::timestamp where user_id=$1 and id=$2', [prof.user_id, id, t.s, t.e]);
      return { ok: true };
    });
  }

  // ---------- sinal por Pix da chave do profissional (sem Mercado Pago): o cliente avisa que pagou e o profissional confirma
  // O cliente toca em "Já paguei": o horário passa a esperar até PIX_WAIT_MIN minutos pela conferência do profissional.
  async function clientInformPix(prof, code) {
    return tx(async (run) => {
      const [pre] = await run("select to_char(starts_at,'YYYY-MM-DD') as d from appointments where user_id=$1 and code=$2", [prof.user_id, code]);
      if (!pre) throw new BookError('status', 'Reserva não encontrada.');
      await lock(run, prof.user_id, pre.d);
      const [a] = await run('select id, status, pay_mode, pix_informed_at is not null as informed, (hold_expires_at > now()) as holding from appointments where user_id=$1 and code=$2 for update', [prof.user_id, code]);
      if (a.pay_mode !== 'pix' || a.status !== 'aguardando') throw new BookError('status', 'Esta reserva não está aguardando pagamento por Pix.');
      if (!a.holding) throw new BookError('expirou', 'O tempo para pagar acabou e o horário foi liberado. Escolha um novo horário.');
      if (a.informed) return { id: Number(a.id), already: true };
      await run("update appointments set pix_informed_at=now(), hold_expires_at = now() + make_interval(mins => $2::int) where id=$1", [a.id, PIX_WAIT_MIN]);
      return { id: Number(a.id), already: false };
    });
  }
  // O profissional confere o Pix no banco dele e confirma. Se o horário já foi liberado para outra pessoa, o valor fica registrado como conflito.
  async function confirmPix(userId, id) {
    return tx(async (run) => {
      const [pre] = await run("select to_char(starts_at,'YYYY-MM-DD') as d from appointments where user_id=$1 and id=$2 and pay_mode='pix' and status in ('aguardando','expirado')", [userId, id]);
      if (!pre) return { ok: false, reason: 'status' };
      await lock(run, userId, pre.d);
      const [a] = await run("select id, status, starts_at, ends_at, deposit_amount, (hold_expires_at is null or hold_expires_at <= now()) as expired from appointments where user_id=$1 and id=$2 and pay_mode='pix' and status in ('aguardando','expirado') for update", [userId, id]);
      if (!a) return { ok: false, reason: 'status' };
      const [paid] = await run("select 1 as x from payments where appointment_id=$1 and kind='sinal' and status='aprovado'", [a.id]);
      if (paid) return { ok: false, reason: 'duplicate' };
      let free = a.status === 'aguardando' && !a.expired;
      if (!free) free = (await run(`select count(*)::int as n from appointments where user_id=$1 and id<>$2 and starts_at < $4::timestamp and $3::timestamp < ends_at and ${BUSY}`, [userId, a.id, a.starts_at, a.ends_at]))[0].n === 0;
      await run("insert into payments (user_id, appointment_id, kind, amount, method, status) values ($1,$2,'sinal',$3,'pix','aprovado')", [userId, a.id, a.deposit_amount]);
      if (!free) { await run("update appointments set status='conflito' where id=$1", [a.id]); return { ok: true, confirmed: false, conflict: true, id: Number(a.id) }; }
      await run("update appointments set status='agendado', hold_expires_at=null where id=$1", [a.id]);
      return { ok: true, confirmed: true, id: Number(a.id) };
    });
  }

  // ---------- o próprio cliente cancela ou remarca (código da reserva = chave de acesso)
  // Dentro do prazo (cancel_hours antes do horário): cancela ou remarca sozinho. Fora dele, só o profissional decide.
  const mine = async (run, prof, code, lockIt = false) => (await run(`select id, status, reschedules, to_char(starts_at,'YYYY-MM-DD') as d, to_char(starts_at,'HH24:MI') as hm,
      (extract(epoch from (ends_at - starts_at)) / 60)::int as span, (starts_at - (now() at time zone $3) >= make_interval(hours => $4::int)) as in_time
    from appointments where user_id=$1 and code=$2 ${lockIt ? 'for update' : ''}`, [prof.user_id, code, prof.tz, prof.cancel_hours]))[0];

  async function clientCancel(prof, code) {
    return tx(async (run) => {
      const pre = await mine(run, prof, code);
      if (!pre) throw new BookError('status', 'Reserva não encontrada.');
      await lock(run, prof.user_id, pre.d);
      const a = await mine(run, prof, code, true);
      if (a.status !== 'agendado') throw new BookError('status', 'Esta reserva não pode ser cancelada por aqui.');
      if (!a.in_time) throw new BookError('prazo', `O prazo para cancelar sozinho já passou (até ${prof.cancel_hours}h antes). Fale com o profissional.`);
      await run("update appointments set status='cancelado', cancelled_by='cliente' where id=$1", [a.id]);
      return { id: Number(a.id), d: a.d, hm: a.hm };
    });
  }
  async function clientSlots(prof, code, day) {
    const a = await mine(q, prof, code);
    if (!a || a.status !== 'agendado' || !a.in_time || Number(a.reschedules) >= 1) return [];
    return freeSlots(q, prof, day, Number(a.span), 0, Number(a.id));
  }
  async function clientReschedule(prof, code, day, start) {
    if (!validDay(day) || !Number.isInteger(start) || start < 0 || start > 1439) throw new BookError('horario', 'Escolha o dia e o horário.');
    return tx(async (run) => {
      const pre = await mine(run, prof, code);
      if (!pre) throw new BookError('status', 'Reserva não encontrada.');
      for (const d of [...new Set([pre.d, day])].sort()) await lock(run, prof.user_id, d);
      const a = await mine(run, prof, code, true);
      if (a.status !== 'agendado') throw new BookError('status', 'Esta reserva não pode ser remarcada por aqui.');
      if (!a.in_time) throw new BookError('prazo', `O prazo para remarcar sozinho já passou (até ${prof.cancel_hours}h antes). Fale com o profissional.`);
      if (Number(a.reschedules) >= 1) throw new BookError('limite', 'Esta reserva já foi remarcada uma vez. Fale com o profissional para mudar de novo.');
      if (!(await freeSlots(run, prof, day, Number(a.span), 0, Number(a.id))).includes(start)) throw new BookError('horario_ocupado', 'Esse horário não está mais livre. Escolha outro.');
      const [t] = await run("select ($1::date + make_interval(mins => $2::int))::text as s, ($1::date + make_interval(mins => $3::int))::text as e", [day, start, start + Number(a.span)]);
      await run('update appointments set starts_at=$2::timestamp, ends_at=$3::timestamp, reschedules=reschedules+1 where id=$1', [a.id, t.s, t.e]);
      return { id: Number(a.id), oldD: a.d, oldHm: a.hm };
    });
  }

  // Horários livres para uma duração qualquer (agendamento manual do profissional): mesma grade que o cliente vê.
  const slotsFor = (prof, day, dur, buffer) => freeSlots(q, prof, day, dur, buffer);

  // Libera o horário quando a cobrança não pôde ser criada.
  const abandon = (userId, id) => q("update appointments set status='cancelado' where user_id=$1 and id=$2 and status='aguardando'", [userId, id]);

  // Confirma a reserva se o pagamento aprovado confere (código, valor e profissional).
  // confirmed=true só para a chamada que de fato confirmou (a notificação por e-mail sai uma única vez).
  async function confirm(userId, pay) {
    if (!pay || pay.status !== 'approved') return { ok: false, reason: 'not_approved' };
    return tx(async (run) => {
      const [pre] = await run("select to_char(starts_at,'YYYY-MM-DD') as d from appointments where user_id=$1 and code=$2", [userId, pay.ref]);
      if (!pre) return { ok: false, reason: 'not_found' };
      await lock(run, userId, pre.d);
      const [a] = await run('select id, status, starts_at, ends_at, deposit_amount, (hold_expires_at is null or hold_expires_at <= now()) as expired from appointments where user_id=$1 and code=$2 for update', [userId, pay.ref]);
      if (pay.currency !== 'BRL' || pay.cents !== cents(a.deposit_amount)) return { ok: false, reason: 'amount' };
      const [seen] = await run('select 1 as x from payments where mp_payment_id=$1', [pay.id]);
      if (seen) return { ok: true, confirmed: false, already: true, id: Number(a.id) };
      const [paid] = await run("select 1 as x from payments where appointment_id=$1 and kind='sinal' and status='aprovado'", [a.id]);
      if (paid) return { ok: false, reason: 'duplicate', id: Number(a.id) };
      const record = () => run("insert into payments (user_id, appointment_id, kind, amount, method, mp_payment_id) values ($1,$2,'sinal',$3,'mercadopago',$4)", [userId, a.id, pay.cents / 100, pay.id]);
      let free = a.status === 'aguardando' && !a.expired;
      if (!free && (a.status === 'aguardando' || a.status === 'expirado')) {
        const [c] = await run(`select count(*)::int as n from appointments where user_id=$1 and id<>$2 and starts_at < $4::timestamp and $3::timestamp < ends_at and ${BUSY}`, [userId, a.id, a.starts_at, a.ends_at]);
        free = c.n === 0;
      }
      await record();
      if (!free) {
        await run("update appointments set status='conflito' where id=$1", [a.id]);
        return { ok: true, confirmed: false, conflict: true, id: Number(a.id) };
      }
      await run("update appointments set status='agendado', hold_expires_at=null where id=$1", [a.id]);
      return { ok: true, confirmed: true, id: Number(a.id) };
    });
  }

  // Pagamento do restante pelo Mercado Pago (referência "R-<código>"): sempre registra o valor aprovado e, se quitou, marca o atendimento como pago.
  async function confirmRest(userId, pay) {
    if (!pay || pay.status !== 'approved' || pay.currency !== 'BRL' || !String(pay.ref).startsWith('R-')) return { ok: false, reason: 'not_approved' };
    const code = String(pay.ref).slice(2);
    return tx(async (run) => {
      const [pre] = await run("select to_char(a.starts_at,'YYYY-MM-DD') as d, p.tz from appointments a join profiles p on p.user_id=a.user_id where a.user_id=$1 and a.code=$2", [userId, code]);
      if (!pre) return { ok: false, reason: 'not_found' };
      await lock(run, userId, pre.d);
      const [a] = await run('select id, status, amount from appointments where user_id=$1 and code=$2 for update', [userId, code]);
      const [seen] = await run('select 1 as x from payments where mp_payment_id=$1', [pay.id]);
      if (seen) return { ok: true, confirmed: false, already: true, id: Number(a.id) };
      await run("insert into payments (user_id, appointment_id, kind, amount, method, mp_payment_id) values ($1,$2,'restante',$3,'mercadopago',$4)", [userId, a.id, pay.cents / 100, pay.id]);
      const [{ paid }] = await run("select coalesce(sum(amount),0) as paid from payments where appointment_id=$1 and status='aprovado'", [a.id]);
      const settled = Math.round(Number(paid) * 100) >= Math.round(Number(a.amount) * 100);
      if (settled && ['agendado', 'andamento', 'atendido'].includes(a.status)) await run('update appointments set paid_on = coalesce(paid_on, $2::date) where id=$1', [a.id, nowIn(pre.tz).day]);
      return { ok: true, confirmed: true, rest: true, settled, id: Number(a.id) };
    });
  }

  return { quote: (userId, pct, ids) => quote(q, userId, pct, ids), slots, reserve, abandon, confirm, confirmRest, addManual, move, clientCancel, clientSlots, clientReschedule, slotsFor, clientInformPix, confirmPix };
}
