import { q } from '@/server/db';
import { ctx } from '@/server/perfil';
import { counts } from '@/server/backup';
import { stageBackup, applyRestore, cancelRestore, undoRestore } from '@/server/gestao';
import { dmy } from '@/lib/format';

export const dynamic = 'force-dynamic';

const MSG = {
  arquivo: ['alert', 'Escolha um arquivo de backup (até 3 MB).'], invalido: ['alert', 'O arquivo não é um backup do Agenda Pro ou está alterado.'], senha: ['alert', 'Senha incorreta ou necessária para abrir este backup.'],
  restaurado: ['status', 'Dados restaurados. Você pode desfazer abaixo.'], desfeito: ['status', 'Restauração desfeita.'], 'sem-copia': ['alert', 'Não há restauração para desfazer.'],
};
const NAMES = { services: 'serviços', clients: 'clientes', appointments: 'atendimentos', items: 'itens de atendimento', payments: 'pagamentos', entries: 'ganhos e gastos', checklists: 'checklists', checklist_items: 'etapas de checklist' };

export default async function Page({ searchParams }) {
  const { m } = await searchParams;
  const { u, p } = await ctx();
  const [pending] = await q("select data from backup_staging where user_id=$1 and kind='pending'", [u.id]);
  const [undo] = await q("select to_char(created_at at time zone $2,'YYYY-MM-DD') as day from backup_staging where user_id=$1 and kind='undo'", [u.id, p.tz]);
  const msg = MSG[m];
  return <>
    <h1>Backup</h1>
    {msg && <p role={msg[0]}>{msg[1]}</p>}
    <p className="mu">{p.last_backup_at ? `Último backup: ${dmy(new Date(p.last_backup_at).toLocaleDateString('en-CA', { timeZone: p.tz }))}.` : 'Você ainda não fez backup.'} O backup guarda serviços, clientes, atendimentos, pagamentos, ganhos, gastos e checklists. Não inclui a conexão do Mercado Pago nem o endereço da página.</p>
    <div className="card"><p className="ct">Baixar backup</p>
      <form action="/painel/backup/baixar" method="post">
        <label>Senha (opcional, recomendado se for enviar por e-mail ou WhatsApp)<input name="password" type="password" minLength={6} maxLength={100} autoComplete="new-password" /></label>
        <p className="mu">Com senha, o arquivo é criptografado. Sem a senha ele não abre: guarde-a em lugar seguro.</p>
        <button>Baixar backup</button></form></div>
    <div className="card"><p className="ct">Restaurar backup</p>
      {pending ? <>
        <p>Este arquivo contém:</p>{Object.entries(counts(pending.data)).filter(([, n]) => n > 0).map(([k, n]) => <div className="ln" key={k}><span>{NAMES[k]}</span><span>{n}</span></div>)}
        <p role="alert" style={{ marginTop: 10 }}>Restaurar <b>substitui</b> serviços, clientes, atendimentos, pagamentos, lançamentos e checklists atuais. Uma cópia de agora fica guardada para desfazer.</p>
        <form action={applyRestore}><button className="dg">Restaurar agora</button></form><form action={cancelRestore}><button className="sec">Cancelar</button></form></>
        : <form action={stageBackup}><label>Arquivo de backup<input name="file" type="file" accept=".json,application/json" required /></label>
          <label>Senha do arquivo (se tiver)<input name="password" type="password" maxLength={100} autoComplete="off" /></label><button className="sec">Ler arquivo</button></form>}
      {undo && !pending && <form action={undoRestore} style={{ marginTop: 10 }}><p className="mu">Cópia de antes da última restauração ({dmy(undo.day)}).</p><button className="sec">Desfazer última restauração</button></form>}
    </div></>;
}
