export const LOGO_MAX = 200 * 1024; // tamanho máximo aceito do logotipo, em bytes

// Reconhece PNG, JPEG e WebP pelos primeiros bytes (nunca pelo nome ou pelo tipo informado). SVG e qualquer outro formato são recusados.
export function sniffImage(buf) {
  if (!buf || buf.length < 24) return '';
  const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (png.every((b, i) => buf[i] === b) && buf.toString('latin1', 12, 16) === 'IHDR') return 'image/png';
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.toString('latin1', 0, 4) === 'RIFF' && buf.toString('latin1', 8, 12) === 'WEBP') return 'image/webp';
  return '';
}
