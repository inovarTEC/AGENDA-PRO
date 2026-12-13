import pg from 'pg';

// Datas e horários sem fuso voltam como texto ('2026-12-11', '2026-12-11 14:30:00'), nunca como Date:
// assim o fuso do servidor não muda o horário que o cliente escolheu.
pg.types.setTypeParser(1114, (v) => v);
pg.types.setTypeParser(1082, (v) => v);

// DATABASE_URL só é usada fora da Netlify. Na Netlify o pacote do banco entrega a conexão.
async function connectionString() {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;
  const mod = await import('@netlify/database');
  const get = mod['getConnectionString'];
  if (typeof get === 'function') return get();
  return process.env.NETLIFY_DB_URL || process.env.NETLIFY_DATABASE_URL;
}
async function pool() {
  if (!globalThis.pool) {
    const p = new pg.Pool({ connectionString: await connectionString(), max: 3 });
    // Conexão ociosa derrubada pelo banco não pode derrubar o servidor: a próxima consulta abre outra.
    p.on('error', (e) => console.error('conexão do banco', e.message));
    globalThis.pool = p;
  }
  return globalThis.pool;
}
export const q = async (sql, params) => (await (await pool()).query(sql, params)).rows;

// Tudo ou nada: se um passo falhar, nada é gravado.
export async function tx(work) {
  const c = await (await pool()).connect();
  try {
    await c.query('begin');
    const result = await work(async (sql, p) => (await c.query(sql, p)).rows);
    await c.query('commit');
    return result;
  } catch (e) {
    await c.query('rollback');
    throw e;
  } finally {
    c.release();
  }
}
