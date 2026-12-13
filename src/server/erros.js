import { q } from './db';

// Registro de erros do servidor para acompanhamento. Sem dados pessoais: só o tipo e o padrão da rota (ex.: /p/[slug]), e e-mails são mascarados.
const mask = (s) => String(s ?? '').replace(/[^\s@()'"<>]+@[^\s@()'"<>]+/g, '[e-mail]');
export async function record(err, context) {
  const place = `${context?.routeType ?? ''} ${context?.routePath ?? ''}`.trim().slice(0, 120);
  await q('insert into error_log (place, message, stack) values ($1,$2,$3)', [place, mask(err?.message ?? err).slice(0, 300), mask(err?.stack ?? '').slice(0, 1500)]);
  await q("delete from error_log where at < now() - interval '30 days'");
}
export const recent = () => q("select id, to_char(at at time zone 'America/Sao_Paulo','DD/MM HH24:MI') as at, place, message, stack from error_log order by id desc limit 100");
