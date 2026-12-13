'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

// Enquanto o pagamento não é confirmado, recarrega a página a cada 8 segundos (por até 5 minutos).
export default function Atualizar() {
  const router = useRouter();
  useEffect(() => {
    let n = 0;
    const t = setInterval(() => { if (++n > 37) clearInterval(t); else router.refresh(); }, 8000);
    return () => clearInterval(t);
  }, [router]);
  return null;
}
