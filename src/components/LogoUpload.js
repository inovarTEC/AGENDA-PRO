'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { saveLogo } from '@/server/logo';

const MAX_SIDE = 256;

// Reduz a imagem no próprio navegador (até 256 px) antes de enviar: PNG/WebP mantêm o fundo transparente.
async function shrink(file) {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height)), w = Math.max(1, Math.round(bmp.width * k)), h = Math.max(1, Math.round(bmp.height * k));
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(bmp, 0, 0, w, h);
  const toBlob = (type, quality) => new Promise((ok) => canvas.toBlob(ok, type, quality));
  let blob = await toBlob('image/webp', 0.9);
  if (!blob || blob.type !== 'image/webp') blob = await toBlob('image/png');
  if (blob.size > 180 * 1024) { ctx.globalCompositeOperation = 'destination-over'; ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h); blob = await toBlob('image/jpeg', 0.85); }
  return blob;
}

export default function LogoUpload() {
  const router = useRouter();
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  async function pick(e) {
    const input = e.target, file = input.files?.[0];
    if (!file) return;
    setBusy(true); setMsg('');
    try {
      const blob = await shrink(file), fd = new FormData();
      fd.append('file', new File([blob], 'logo', { type: blob.type }));
      const r = await saveLogo(fd);
      if (r.ok) router.refresh(); else setMsg(r.message);
    } catch { setMsg('Não foi possível ler esta imagem. Use PNG, JPG ou WebP.'); }
    setBusy(false); input.value = '';
  }
  return <><label>{busy ? 'Enviando…' : 'Escolher imagem (PNG, JPG ou WebP)'}<input type="file" accept="image/png,image/jpeg,image/webp" onChange={pick} disabled={busy} /></label>
    {msg && <p role="alert">{msg}</p>}</>;
}
