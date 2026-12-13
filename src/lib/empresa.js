// Versão dos termos aceitos no cadastro. Ao mudar o texto de forma relevante, mude a data.
export const TERMS_VERSION = '2026-12';
// Quem aparece nos termos e na política de privacidade (variáveis COMPANY_NAME e SUPPORT_EMAIL na Netlify).
export const empresa = () => ({ nome: process.env.COMPANY_NAME || 'Agenda Pro', email: process.env.SUPPORT_EMAIL || process.env.EMAIL_FROM || '' });
