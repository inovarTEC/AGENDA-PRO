// O Next chama esta função em todo erro de página, rota ou ação do servidor.
export async function onRequestError(err, request, context) {
  console.error('erro no servidor:', err?.message);
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  try { const { record } = await import('./server/erros'); await record(err, context); }
  catch (e) { console.error('não foi possível registrar o erro:', e?.message); }
}
