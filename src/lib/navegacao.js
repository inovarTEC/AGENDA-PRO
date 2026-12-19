// A página "de cima" de cada tela do painel: o botão Voltar leva sempre para ela (nunca para o histórico do navegador).
// Nas 4 abas principais não há Voltar (retorna null).
const MAIN = ['/painel', '/painel/agenda', '/painel/clientes', '/painel/resultado'];

export function parentOf(path) {
  const p = String(path || '').replace(/\/+$/, '') || '/';
  if (MAIN.includes(p)) return null;
  let m;
  if ((m = p.match(/^(\/painel\/agenda\/[^/]+)\/recibo$/))) return m[1];
  if (/^\/painel\/agenda\/[^/]+$/.test(p)) return '/painel/agenda';
  if (/^\/painel\/clientes\/[^/]+$/.test(p)) return '/painel/clientes';
  if (p === '/painel/resultado/relatorio') return '/painel/resultado';
  if (p === '/painel/servicos/modelo') return '/painel/servicos';
  if (['/painel/servicos', '/painel/backup', '/painel/plano', '/painel/conta'].includes(p)) return '/painel/ajustes';
  return '/painel';
}
