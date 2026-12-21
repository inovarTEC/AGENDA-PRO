import Link from 'next/link';
import { empresa, TERMS_VERSION } from '@/lib/empresa';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Política de privacidade: Agenda Pro' };

export default function Page() {
  const e = empresa();
  return <>
    <h1>Política de privacidade</h1><p className="mu">Versão {TERMS_VERSION}. Explica como tratamos dados pessoais, conforme a Lei Geral de Proteção de Dados (LGPD).</p>
    <h2>1. Quem é quem</h2>
    <p><b>Profissionais (donos de conta):</b> {e.nome} é o controlador dos dados de cadastro e de uso da conta.</p>
    <p><b>Clientes que agendam:</b> o controlador dos seus dados é o <b>profissional</b> com quem você agenda. O Agenda Pro é o operador: guarda e processa os dados em nome dele, só para o agendamento.</p>
    <h2>2. Quais dados</h2>
    <p>Profissional: e-mail, senha (guardada apenas de forma irreversível), dados do negócio (nome, logotipo, telefone, endereço, horários, serviços), clientes, atendimentos, valores, ganhos e gastos que você lançar, e a conexão com o Mercado Pago (credenciais criptografadas).</p>
    <p>Cliente que agenda: nome, telefone, e-mail, serviço, dia e horário, status e valor do sinal. Não coletamos dados de cartão: o pagamento acontece no ambiente do Mercado Pago.</p>
    <p>Técnicos: registros de erros do servidor, sem dados pessoais, por 30 dias; e o endereço de rede (IP) em forma de resumo irreversível, apenas para limitar tentativas abusivas por até 24 horas.</p>
    <h2>3. Para que usamos</h2>
    <p>Para executar o serviço contratado (criar a conta, agendar, confirmar o sinal, enviar e-mails de confirmação e de reserva), cumprir obrigações legais, proteger contra fraude e abuso (por exemplo, um teste grátis por pessoa, guardado como resumo do e-mail) e melhorar a estabilidade. Não vendemos dados nem usamos para publicidade.</p>
    <h2>4. Com quem compartilhamos</h2>
    <p>Mercado Pago (pagamentos e assinatura), Brevo (envio de e-mails) e Netlify (hospedagem e banco de dados). Esses provedores podem processar dados fora do Brasil, com as garantias previstas na LGPD. O profissional vê os dados dos clientes que agendaram com ele.</p>
    <h2>5. Por quanto tempo</h2>
    <p>Enquanto a conta existir. Reservas expiradas, abandonadas ou canceladas sem pagamento são apagadas após 90 dias. Clientes sem atendimento há mais de 2 anos têm nome, telefone e e-mail removidos (ficam só os valores, sem identificação). Ao excluir a conta, os dados do profissional e dos clientes dele são apagados. Podem restar registros que a lei exija guardar, e cópias de segurança de terceiros por curto período.</p>
    <h2>6. Seus direitos</h2>
    <p>Você pode pedir confirmação de tratamento, acesso, correção, anonimização ou eliminação, portabilidade e informação sobre compartilhamento, e revogar consentimentos. O profissional pode exportar os dados em Ajustes &gt; Backup e excluir a conta em Ajustes &gt; Excluir minha conta.</p>
    <p><b>Se você é cliente de um profissional,</b> peça ao próprio profissional (ele é o controlador); se preferir, escreva para nós e encaminhamos. Para dados de conta de profissional, escreva para {e.email ? <a href={`mailto:${e.email}`}>{e.email}</a> : 'o contato abaixo'}.</p>
    <h2>7. Cookies</h2>
    <p>Usamos apenas cookies essenciais: um para manter você conectado e outro para lembrar o tema visual. Não usamos cookies de publicidade nem de rastreamento.</p>
    <h2>8. Segurança</h2>
    <p>Conexão criptografada, senhas protegidas por hash, credenciais do Mercado Pago criptografadas, separação dos dados entre contas e limites contra tentativas abusivas. Nenhum sistema é totalmente imune; avisaremos sobre incidentes relevantes conforme a lei.</p>
    <h2>9. Crianças</h2>
    <p>O serviço não é destinado a menores de 18 anos como donos de conta.</p>
    <h2>10. Mudanças e contato</h2>
    <p>Podemos atualizar esta política e avisaremos mudanças relevantes. Veja também os <Link href="/termos">Termos de uso</Link>. Contato: {e.nome}{e.email ? <> • <a href={`mailto:${e.email}`}>{e.email}</a></> : null}</p>
  </>;
}
