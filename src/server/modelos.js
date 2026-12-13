// Serviços sugeridos por profissão: nome, duração e folga. O preço é de cada profissional.
// Procedimentos de saúde regulados (ex.: harmonização facial) ficam de fora de propósito.
export const MODELOS = {
  barbeiro: { nome: 'Barbeiro', itens: [
    ['Corte masculino', 40, 10], ['Barba', 20, 10], ['Corte + barba', 60, 10], ['Corte infantil', 30, 10], ['Acabamento (pezinho)', 10, 5],
    ['Sobrancelha', 10, 5], ['Pigmentação de barba', 30, 10], ['Hidratação capilar', 20, 10], ['Luzes / platinado', 90, 15], ['Relaxamento capilar', 60, 15]] },
  manicure: { nome: 'Manicure e pedicure', itens: [
    ['Manicure (mãos)', 45, 10], ['Pedicure (pés)', 50, 10], ['Mão e pé', 90, 15], ['Esmaltação em gel', 60, 10], ['Alongamento de unhas (aplicação)', 120, 15],
    ['Manutenção de alongamento', 90, 10], ['Remoção de esmalte em gel', 20, 5], ['Blindagem de unhas', 60, 10], ['Spa dos pés', 60, 10], ['Cutilagem', 30, 5]] },
  cabeleireira: { nome: 'Cabeleireira(o)', itens: [
    ['Corte feminino', 60, 10], ['Escova', 45, 10], ['Coloração (raiz)', 90, 15], ['Mechas / luzes', 180, 20], ['Hidratação', 45, 10],
    ['Progressiva', 150, 20], ['Penteado', 60, 10], ['Tonalização', 60, 10], ['Cronograma capilar', 60, 10], ['Corte infantil', 30, 10]] },
  massagista: { nome: 'Massagista', itens: [
    ['Massagem relaxante', 60, 15], ['Massagem modeladora', 60, 15], ['Drenagem linfática', 60, 15], ['Massagem desportiva', 45, 15], ['Quick massage', 30, 10],
    ['Massagem com pedras quentes', 75, 15], ['Shiatsu', 60, 15]] },
  cilios: { nome: 'Cílios e sobrancelhas', itens: [
    ['Extensão de cílios (fio a fio)', 120, 15], ['Extensão de cílios (volume russo)', 150, 15], ['Manutenção de cílios', 75, 10], ['Lash lifting', 60, 10],
    ['Design de sobrancelha', 30, 10], ['Design com henna', 45, 10], ['Remoção de extensão', 30, 5]] },
};
