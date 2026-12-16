import QRCode from 'qrcode';

// QR Code em SVG, gerado no servidor. Fundo branco para ler em qualquer tema.
export default async function Qr({ text, size = 220 }) {
  const svg = await QRCode.toString(text, { type: 'svg', margin: 1, width: size, errorCorrectionLevel: 'M' });
  return <div role="img" aria-label="QR Code" style={{ background: '#fff', padding: 8, borderRadius: 12, display: 'inline-block', lineHeight: 0 }} dangerouslySetInnerHTML={{ __html: svg }} />;
}
