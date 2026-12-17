// Função agendada da Netlify: chama a limpeza do app uma vez por dia (só roda no site publicado).
export default async () => {
  const base = process.env.APP_URL, secret = process.env.CRON_SECRET;
  if (!base || !secret) { console.error('limpeza: faltam APP_URL ou CRON_SECRET'); return; }
  const r = await fetch(`${base}/api/cron/limpeza`, { method: 'POST', headers: { authorization: `Bearer ${secret}` } });
  console.log('limpeza', r.status, await r.text());
};
export const config = { schedule: '@daily' };
