import { cookies } from 'next/headers';
import './globals.css';
export const metadata = { title: 'Agenda Pro', description: 'Agenda online com sinal pelo Mercado Pago' };
export const viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover' };
export default async function Layout({ children }) {
  const t = (await cookies()).get('tema')?.value;
  return <html lang="pt-BR" data-theme={['executivo', 'noturno', 'facil'].includes(t) ? t : 'executivo'}>
    <body><div className="app">{children}</div></body></html>;
}
