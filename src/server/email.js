// Envio pelo Brevo. BREVO_API_BASE existe só para testes locais.
export async function send(to, subject, html, { fromName = 'Agenda Pro', replyTo } = {}) {
  const r = await fetch(`${process.env.BREVO_API_BASE || 'https://api.brevo.com'}/v3/smtp/email`, {
    method: 'POST',
    headers: { 'api-key': process.env.BREVO_API_KEY, 'content-type': 'application/json' },
    body: JSON.stringify({
      sender: { email: process.env.EMAIL_FROM, name: String(fromName).slice(0, 70) },
      to: [{ email: to }], subject, htmlContent: html,
      ...(replyTo ? { replyTo: { email: replyTo } } : {}),
    }),
  });
  if (!r.ok) throw new Error(`Brevo respondeu ${r.status}`);
}
export const sendConfirmation = (email, t) => send(email, 'Confirme seu e-mail no Agenda Pro',
  `<p>Para ativar sua conta no Agenda Pro, <a href="${process.env.APP_URL}/confirmar?token=${t}">confirme seu e-mail</a>. O link vale por 24 horas.</p><p>Se você não pediu este cadastro, ignore a mensagem.</p>`);
export const sendReset = (email, t) => send(email, 'Redefinir sua senha no Agenda Pro',
  `<p><a href="${process.env.APP_URL}/redefinir?token=${t}">Clique aqui para criar uma nova senha</a>. O link vale por 1 hora e só pode ser usado uma vez.</p><p>Se você não pediu, ignore a mensagem: sua senha continua a mesma.</p>`);
