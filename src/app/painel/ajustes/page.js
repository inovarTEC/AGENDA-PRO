import { cookies } from 'next/headers';
import { q } from '@/server/db';
import { ctx } from '@/server/perfil';
import { hhmm, DOW_SHORT } from '@/lib/format';
import { saveProfile, disconnectMp } from '@/server/painel';
import Link from 'next/link';
import { setTheme } from '@/server/gestao';
import { signOut } from '@/server/actions';
import CopyButton from '@/components/CopyButton';
import LogoUpload from '@/components/LogoUpload';
import { removeLogo } from '@/server/logo';
import { MSG_DEFAULT, MSG_LABEL, MSG_FIELDS } from '@/lib/mensagens';

export const dynamic = 'force-dynamic';

const MSG = {
  ok: ['status', 'Ajustes salvos.'], dados: ['alert', 'Confira os campos: nome, endereço da página (letras, números e hífen), horários e pelo menos um dia.'],
  slug: ['alert', 'Este endereço já está em uso. Escolha outro.'], 'mp-ok': ['status', 'Mercado Pago conectado. Os sinais cairão direto na sua conta.'],
  'mp-erro': ['alert', 'Não foi possível conectar o Mercado Pago. Tente de novo.'], 'mp-config': ['alert', 'Conexão ainda não configurada no servidor (MP_CLIENT_ID e MP_CLIENT_SECRET).'],
  tema: ['status', 'Visual alterado.'], 'pix-obrigatorio': ['alert', 'Para receber o sinal por Pix, cadastre a sua chave Pix (em “Receber o restante”) e salve de novo.'], 'logo-removido': ['status', 'Logotipo removido.'], pix: ['alert', 'A chave Pix não confere com o tipo escolhido. Confira o número, o e-mail ou a chave aleatória.'], 'mp-desconectado': ['status', 'Mercado Pago desconectado. Sua página não aceita reservas até conectar de novo.'],
};

export default async function Page({ searchParams }) {
  const { m } = await searchParams;
  const { u, p } = await ctx();
  const [mp] = await q('select connected_at from mp_accounts where user_id=$1', [u.id]);
  const [lg] = await q('select extract(epoch from updated_at)::bigint as v from logos where user_id=$1', [u.id]);
  const theme = (await cookies()).get('tema')?.value ?? 'executivo';
  const link = `${process.env.APP_URL ?? ''}/p/${p.slug}`, msg = MSG[m];
  return <>
    <h1>Ajustes</h1>
    <div className="menu">
      <Link href="/painel/servicos"><span>🏷️ Serviços e preços</span><span>›</span></Link>
      <Link href="/painel/plano"><span>⭐ Plano e assinatura</span><span>›</span></Link>
      <Link href="/painel/backup"><span>💾 Backup dos dados</span><span>›</span></Link>
      <Link href="/termos"><span>📄 Termos de uso</span><span>›</span></Link>
      <Link href="/privacidade"><span>🔒 Política de privacidade</span><span>›</span></Link>
      <Link href="/painel/conta"><span>🗑️ Excluir minha conta</span><span>›</span></Link>
    </div>
    {msg && <p role={msg[0]}>{msg[1]}</p>}
    <div className="card"><p className="ct">Link para seus clientes</p>
      <p className="link">{link}</p>
      <div className="acts" style={{ marginTop: 0 }}><CopyButton text={link} label="Copiar link" /><a className="btn sm sec" href={`https://wa.me/?text=${encodeURIComponent(`Agende seu horário: ${link}`)}`}>Compartilhar no WhatsApp</a></div>
      <p className="mu" style={{ margin: '10px 0 0' }}>Coloque no Instagram e no WhatsApp. O cliente escolhe o serviço, o horário e paga o sinal.</p></div>
    <div className="card"><p className="ct">Logotipo do seu negócio</p>
      {lg ? <><img className="logo-prev" src={`/logo/${p.slug}?v=${lg.v}`} alt="Seu logotipo" /><form action={removeLogo}><button className="sm sec">Remover logotipo</button></form></> : <p className="mu">Ainda sem logotipo. Ele aparece no topo do painel, na sua página de reservas e nos e-mails ao cliente.</p>}
      <LogoUpload /><p className="mu" style={{ margin: 0 }}>A imagem é reduzida automaticamente. Use um logo quadrado ou com fundo transparente.</p></div>
    <div className="card"><p className="ct">Mercado Pago</p>
      {mp ? <><p><span className="pill">✅ Conectado</span></p><p className="mu">O sinal de cada reserva cai direto na sua conta. A tarifa do Mercado Pago é descontada do que você recebe.</p>
        <form action={disconnectMp}><button className="sec">Desconectar</button></form></>
        : <><p><span className="pill w">Não conectado</span></p><p className="mu">Necessário no modo “Mercado Pago” (sem a conexão, esse modo não aceita reservas) e para cobrar o restante por link. Você autoriza uma vez e pronto.</p>
          <a className="btn" href="/api/mp/conectar">Conectar Mercado Pago</a></>}
    </div>
    <form action={saveProfile}>
    <div className="card"><p className="ct">Como receber o sinal</p>
      {[['mercadopago', 'Mercado Pago (automático)', 'O cliente paga Pix ou cartão no Mercado Pago e a reserva se confirma sozinha. Precisa conectar a sua conta.'],
        ['pix', 'Pix da minha chave', 'O cliente paga pelo Pix da sua chave e toca em “Já paguei”. Você confere no seu banco e confirma. Não precisa de Mercado Pago, mas precisa cadastrar a chave abaixo.'],
        ['local', 'Sem sinal (pagar no local)', 'A reserva é confirmada na hora e o cliente paga tudo no atendimento. Não precisa de conta nem de chave. Cada cliente pode ter no máximo 2 reservas futuras ao mesmo tempo.']].map(([v, t, d]) =>
        <label key={v} style={{ display: 'block', color: 'var(--tx)', marginBottom: 12 }}><input type="radio" name="deposit_mode" value={v} defaultChecked={(p.deposit_mode || 'mercadopago') === v} /><b>{t}</b><span className="mu" style={{ display: 'block', marginLeft: 26, fontWeight: 400 }}>{d}</span></label>)}
      {(p.deposit_mode || 'mercadopago') === 'mercadopago' && !mp && <p role="alert">Modo atual: Mercado Pago, mas a conta ainda não está conectada. Conecte acima para a página aceitar reservas.</p>}
      <p className="mu" style={{ margin: 0 }}>A porcentagem do sinal (em “Sinal e atraso”) vale para o Mercado Pago e para o Pix. O Mercado Pago é o único modo com confirmação 100% automática.</p></div>
    <div className="card"><p className="ct">Sua página</p>
      <label>Nome do negócio<input name="business" required maxLength={60} defaultValue={p.business} /></label>
      <label>Endereço da página (/p/…)<input name="slug" required minLength={3} maxLength={40} defaultValue={p.slug} autoCapitalize="none" /></label>
      <label>Telefone<input name="phone" maxLength={20} defaultValue={p.phone} inputMode="tel" /></label>
      <label>Endereço do atendimento<input name="address" maxLength={120} defaultValue={p.address} /></label></div>
    <div className="card"><p className="ct">Horários</p>
      <div className="g2"><label>Abre<input name="open" type="time" required defaultValue={hhmm(p.open_min)} /></label>
        <label>Fecha<input name="close" type="time" required defaultValue={hhmm(p.close_min === 1440 ? 1439 : p.close_min)} /></label></div>
      <p className="mu">Dias de atendimento</p>
      <div className="days">{DOW_SHORT.map((d, i) => <label key={d}><input type="checkbox" name="days" value={i} defaultChecked={p.days.map(Number).includes(i)} />{d}</label>)}</div>
      <label>Intervalo entre horários<select name="step" defaultValue={p.step_min}><option value="15">15 minutos</option><option value="30">30 minutos</option><option value="60">60 minutos</option></select></label></div>
    <div className="card"><p className="ct">Sinal e atraso</p>
      <label>Sinal (% do total)<input name="pct" type="number" min="10" max="100" required defaultValue={p.deposit_pct} /></label>
      <label>Tolerância de atraso do cliente (min)<input name="tol" type="number" min="0" max="60" required defaultValue={p.tolerance_min} /></label>
      <p className="mu">Passada a tolerância, você pode marcar “Faltou” e o sinal fica com você.</p>
      <label>Tempo para o cliente pagar o sinal<select name="hold" defaultValue={String(p.hold_minutes)}><option value="5">5 minutos</option><option value="10">10 minutos</option><option value="15">15 minutos</option><option value="30">30 minutos</option></select></label>
      <p className="mu">Se o sinal não for pago nesse tempo, o horário volta a ficar livre sozinho. O link de pagamento vence junto.</p>
      <label><input type="checkbox" name="email_hold" defaultChecked={p.email_hold} />Avisar o cliente por e-mail, na hora da reserva, que o horário será liberado se ele não pagar</label>
      <label>Prazo para o cliente cancelar ou remarcar sozinho (horas antes)<input name="cancel_hours" type="number" min="0" max="72" required defaultValue={p.cancel_hours} /></label>
      <p className="mu">Dentro do prazo, o cliente cancela ou remarca pelo link da reserva e você devolve o sinal se for o caso. Depois do prazo, o sinal fica com você e quem decide é você. O prazo aparece para o cliente antes de pagar.</p>
      <label>Dia cheio na agenda (atendimentos)<input name="full" type="number" min="1" max="20" required defaultValue={p.full_day} /></label></div>
    <div className="card"><p className="ct">Receber o restante</p>
      <label>Tipo da chave Pix<select name="pix_type" defaultValue={p.pix_type || 'telefone'}><option value="telefone">Telefone</option><option value="cpfcnpj">CPF ou CNPJ</option><option value="email">E-mail</option><option value="aleatoria">Chave aleatória</option></select></label>
      <label>Sua chave Pix (opcional)<input name="pix_key" maxLength={80} defaultValue={p.pix_key} autoComplete="off" /></label>
      <label>Cidade (aparece no Pix)<input name="city" maxLength={15} defaultValue={p.city} placeholder="Ex.: Recife" /></label>
      <p className="mu">Com a chave, a tela do atendimento gera o QR Code do Pix com o valor exato do restante. O dinheiro cai direto na sua conta, sem o Mercado Pago, e você confirma no seu banco.</p>
      <label><input type="checkbox" name="allow_rest" defaultChecked={p.allow_rest_online} />Deixar o cliente pagar o restante online (Mercado Pago), na página da reserva dele</label></div>
    <div className="card"><p className="ct">Mensagens de WhatsApp para o cliente</p>
      <p className="mu">Deixe em branco para usar a mensagem padrão. Campos que você pode usar: {MSG_FIELDS.map((k) => `{${k}}`).join(' ')}</p>
      {['confirm', 'remind', 'charge'].map((k) => <label key={k}>{MSG_LABEL[k]}<textarea name={`msg_${k}`} rows={3} maxLength={300} defaultValue={p[`msg_${k}`]} placeholder={MSG_DEFAULT[k]} /></label>)}</div>
    <button>Salvar ajustes</button></form>
    <form action={setTheme} className="card" style={{ marginTop: 12 }}><p className="ct">Visual</p>
      <label>Tema<select name="theme" defaultValue={theme}><option value="executivo">Executivo (claro)</option><option value="noturno">Noturno (escuro)</option><option value="facil">Fácil de ler (letra maior)</option></select></label><button className="sec">Aplicar</button></form>
    <form action={signOut} style={{ marginTop: 12 }}><button className="dg">Sair do aplicativo</button></form>
  </>;
}
