'use server';
import { q } from './db';
import { requireUser } from './user';
import { back } from './nav';
import { money, ok, oneOf, int } from './valid';
import { MODELOS } from './modelos';
import { access, FREE } from './planos';

const SV = '/painel/servicos';

// Cadastra de uma vez os serviços marcados no modelo da profissão. Nomes vêm do servidor; o profissional informa preço, duração e folga.
export async function addFromModel(f) {
  const u = await requireUser(), key = oneOf(f, 'niche', Object.keys(MODELOS), ''), model = MODELOS[key];
  if (!model) back(SV, 'dados');
  const picks = [...new Set(f.getAll('pick').map(Number))].filter((i) => Number.isInteger(i) && i >= 0 && i < model.itens.length);
  if (!picks.length) back(`${SV}/modelo?n=${key}`, 'nenhum');
  const field = (name) => ({ get: () => f.get(name) });
  const rows = picks.map((i) => ({
    name: model.itens[i][0], price: money(field(`price_${i}`), 'v'),
    dur: int(field(`dur_${i}`), 'v', 5, 480, model.itens[i][1]), buf: int(field(`buf_${i}`), 'v', 0, 120, model.itens[i][2]),
  }));
  if (rows.some((r) => !ok(r.price) || r.price < 1 || r.price > 5000)) back(`${SV}/modelo?n=${key}`, 'preco');
  const [{ n }] = await q('select count(*)::int as n from services where user_id=$1', [u.id]);
  if (n + rows.length > 30) back(SV, 'limite');
  if (!(await access(u.id)).active && n + rows.length > FREE.services) back('/painel/plano', `limite-modelo`);
  for (const r of rows) await q('insert into services (user_id,name,price,duration_min,buffer_min) values ($1,$2,$3,$4,$5)', [u.id, r.name, r.price, r.dur, r.buf]);
  back(SV, 'ok');
}
