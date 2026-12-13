import Link from 'next/link';

export default function Page() {
  return <>
    <h1>Mais</h1>
    <div className="menu">
      <Link href="/painel/servicos"><span>✂️ Serviços e preços</span><span>›</span></Link>
      <Link href="/painel/checklists"><span>📋 Checklists</span><span>›</span></Link>
      <Link href="/painel/backup"><span>💾 Backup dos dados</span><span>›</span></Link>
      <Link href="/painel/ajustes"><span>⚙️ Ajustes e Mercado Pago</span><span>›</span></Link>
      <Link href="/painel/plano"><span>⭐ Plano e assinatura</span><span>›</span></Link>
      <Link href="/termos"><span>📄 Termos de uso</span><span>›</span></Link>
      <Link href="/privacidade"><span>🔒 Política de privacidade</span><span>›</span></Link>
      <Link href="/painel/conta"><span>🗑️ Excluir minha conta</span><span>›</span></Link>
    </div></>;
}
