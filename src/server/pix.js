// Pix estático ("copia e cola" e QR Code) com a chave do próprio profissional. Sem integração: o dinheiro vai direto para a conta dele.
const digits = (s) => String(s ?? '').replace(/\D/g, '');

function cpfOk(d) {
  if (d.length !== 11 || /^(\d)\1+$/.test(d)) return false;
  for (const n of [9, 10]) {
    let sum = 0;
    for (let i = 0; i < n; i++) sum += Number(d[i]) * (n + 1 - i);
    if (((sum * 10) % 11) % 10 !== Number(d[n])) return false;
  }
  return true;
}
function cnpjOk(d) {
  if (d.length !== 14 || /^(\d)\1+$/.test(d)) return false;
  for (const n of [12, 13]) {
    let sum = 0, w = n - 7;
    for (let i = 0; i < n; i++) { sum += Number(d[i]) * w--; if (w < 2) w = 9; }
    if (((sum % 11) < 2 ? 0 : 11 - (sum % 11)) !== Number(d[n])) return false;
  }
  return true;
}

// Valida e normaliza a chave conforme o tipo. Retorna '' se inválida.
export function normalizePixKey(type, raw) {
  const v = String(raw ?? '').trim();
  if (type === 'telefone') { let d = digits(v); if (d.length >= 12 && d.startsWith('55')) d = d.slice(2); return d.length === 10 || d.length === 11 ? `+55${d}` : ''; }
  if (type === 'cpfcnpj') { const d = digits(v); return cpfOk(d) || cnpjOk(d) ? d : ''; }
  if (type === 'email') { const e = v.toLowerCase(); return e.length <= 77 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) ? e : ''; }
  if (type === 'aleatoria') { const k = v.toLowerCase(); return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(k) ? k : ''; }
  return '';
}

// CRC16/CCITT-FALSE (polinômio 0x1021, início 0xFFFF), como exige o BR Code.
export function crc16(text) {
  let crc = 0xffff;
  for (const b of Buffer.from(text, 'utf8')) {
    crc ^= b << 8;
    for (let i = 0; i < 8; i++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}
const tlv = (id, value) => `${id}${String(value.length).padStart(2, '0')}${value}`;
const ascii = (s, max, fallback) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max).trim() || fallback;

// Código "copia e cola" do Pix com valor fixo (amountCents em centavos).
export function pixPayload({ key, name, city, amountCents, txid }) {
  const account = tlv('00', 'br.gov.bcb.pix') + tlv('01', key);
  const body = tlv('00', '01') + tlv('01', '11') + tlv('26', account) + tlv('52', '0000') + tlv('53', '986')
    + (amountCents > 0 ? tlv('54', (amountCents / 100).toFixed(2)) : '') + tlv('58', 'BR')
    + tlv('59', ascii(name, 25, 'PROFISSIONAL')) + tlv('60', ascii(city, 15, 'BRASIL')) + tlv('62', tlv('05', String(txid || '***').replace(/[^A-Za-z0-9]/g, '').slice(0, 25) || '***')) + '6304';
  return body + crc16(body);
}
