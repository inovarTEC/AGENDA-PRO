import Link from 'next/link';
import { empresa, TERMS_VERSION } from '@/lib/empresa';
import { PLAN, FREE } from '@/server/planos';
import { brl } from '@/lib/format';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Termos de uso: Agenda Pro' };

export default function Page() {
  const e = empresa();
  return <>
    <h1>Termos de uso</h1><p className="mu">Versão {TERMS_VERSION}</p>
    <h2>1. O que é o Agenda Pro</h2>
    <p>O Agenda Pro, operado por {e.nome}, é um sistema para profissionais autônomos (como barbeiros, manicures e massagistas) divulgarem uma página de agendamento, receberem reservas com sinal pelo Mercado Pago e organizarem agenda, clientes e finanças.</p>
    <h2>2. Conta</h2>
    <p>Você declara ter 18 anos ou mais, informar dados verdadeiros e manter sua senha em segredo. Você responde pelo que for feito na sua conta. Avise-nos se suspeitar de uso indevido.</p>
    <h2>3. Planos e cobrança</h2>
    <p>Há um teste grátis de {PLAN.trialDays} dias com todos os recursos, um plano grátis com limites ({FREE.appointments} atendimentos por mês, {FREE.services} serviços e {FREE.checklists} checklists) e a assinatura paga, mensal ({brl(PLAN.preco.mensal)}) ou anual ({brl(PLAN.preco.anual)}). A assinatura é cobrada de forma recorrente pelo Mercado Pago e se renova automaticamente até ser cancelada.</p>
    <p>Você pode cancelar a qualquer momento no próprio app, em Ajustes &gt; Plano. O acesso continua até o fim do período já pago. Na primeira contratação, você pode pedir o reembolso em até 7 dias (direito de arrependimento), escrevendo para {e.email || 'o contato abaixo'}. Fora desse prazo não há reembolso proporcional do período em curso. Mudanças de preço valem para novas contratações e para as renovações seguintes, com aviso prévio de 30 dias.</p>
    <p>Quando o teste ou a assinatura terminam, sua conta passa ao plano grátis. Seus dados continuam guardados; apenas a criação de novos itens acima dos limites fica bloqueada.</p>
    <h2>4. Sinais e pagamentos dos seus clientes</h2>
    <p>O sinal é pago pelo cliente diretamente na <b>sua</b> conta do Mercado Pago, conectada por você. O Agenda Pro não recebe, não guarda nem repassa esse dinheiro, e não cobra comissão sobre ele. As tarifas do Mercado Pago são descontadas do valor que você recebe.</p>
    <p>Regras de cancelamento, devolução do sinal, faltas, atrasos e eventuais contestações (chargebacks) são de sua responsabilidade e devem ser combinadas com o cliente. O app apenas registra o que você informa. Devoluções são feitas por você no Mercado Pago.</p>
    <h2>5. Suas responsabilidades como profissional</h2>
    <p>Você é o único responsável pelos serviços que oferece e executa, pelos preços, pela agenda, pelos tributos e pelo cumprimento da lei, inclusive o Código de Defesa do Consumidor. Ofereça apenas serviços para os quais esteja legalmente habilitado: procedimentos de saúde regulamentados (por exemplo, harmonização facial) exigem formação e registro profissional.</p>
    <p>Em relação aos dados dos seus clientes (nome, telefone, e-mail e histórico), você é o controlador, nos termos da LGPD, e o Agenda Pro atua como operador. Use esses dados apenas para o atendimento, não os compartilhe indevidamente e atenda aos pedidos dos seus clientes. Veja a <Link href="/privacidade">Política de privacidade</Link>.</p>
    <h2>6. Uso proibido</h2>
    <p>É proibido usar o app para fraude, spam, conteúdo ilegal ou ofensivo, tentar acessar dados de outras contas, sobrecarregar ou burlar o sistema, ou revender o acesso sem autorização.</p>
    <h2>7. Disponibilidade e seus dados</h2>
    <p>Trabalhamos para manter o serviço no ar, mas ele é oferecido no estado em que está, sem garantia de funcionamento ininterrupto ou livre de erros. Faça backups periódicos em Ajustes &gt; Backup. Podemos suspender contas que violem estes termos.</p>
    <h2>8. Limitação de responsabilidade</h2>
    <p>Na extensão permitida em lei, o Agenda Pro não responde por lucros cessantes, por falhas de terceiros (Mercado Pago, provedores de internet, e-mail e hospedagem) nem por disputas entre você e seus clientes. Nada aqui limita direitos que a lei garante ao consumidor.</p>
    <h2>9. Encerramento</h2>
    <p>Você pode excluir sua conta a qualquer momento em Ajustes &gt; Excluir minha conta. A exclusão apaga seus dados e cancela a assinatura ativa.</p>
    <h2>10. Alterações</h2>
    <p>Podemos atualizar estes termos. Mudanças relevantes serão avisadas no app ou por e-mail. Continuar usando depois do aviso significa concordar com a nova versão.</p>
    <h2>11. Lei e foro</h2>
    <p>Estes termos seguem a lei brasileira. Para consumidores, fica eleito o foro do domicílio do consumidor.</p>
    <h2>12. Contato</h2>
    <p>{e.nome}{e.email ? <> • <a href={`mailto:${e.email}`}>{e.email}</a></> : null}</p>
  </>;
}
