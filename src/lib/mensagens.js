// Mensagens de WhatsApp do profissional para o cliente. Campos entre chaves são trocados pelos dados do atendimento.
export const MSG_DEFAULT = {
  confirm: 'Olá, {nome}! Seu horário está confirmado: {data}. {negocio}',
  remind: 'Olá, {nome}! Lembrete do seu horário: {data} em {negocio}.{endereco}',
  charge: 'Olá, {nome}! Falta {restante} do seu atendimento.{link}',
};
export const MSG_FIELDS = ['nome', 'data', 'dia', 'hora', 'negocio', 'endereco', 'total', 'restante', 'link', 'codigo'];
export const MSG_LABEL = { confirm: 'Confirmar horário', remind: 'Lembrete', charge: 'Cobrar restante' };

// Troca {campo} pelo valor; campo desconhecido some (nunca aparece "{...}" para o cliente).
export function renderMsg(template, vars) {
  return String(template || '').replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '').replace(/[ \t]+/g, ' ').trim();
}
export const templateOf = (profile, key) => (profile[`msg_${key}`] || '').trim() || MSG_DEFAULT[key];
