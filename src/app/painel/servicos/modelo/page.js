import Link from 'next/link';
import { ctx } from '@/server/perfil';
import { MODELOS } from '@/server/modelos';
import { addFromModel } from '@/server/servicos';

export const dynamic = 'force-dynamic';

const MSG = { nenhum: 'Marque ao menos um serviço.', preco: 'Informe o preço (de R$ 1,00 a R$ 5.000,00) de cada serviço marcado.' };

export default async function Page({ searchParams }) {
  const { n, m } = await searchParams;
  await ctx();
  const model = MODELOS[n];
  if (!model) return <>
    <p><Link href="/painel/servicos">‹ Serviços</Link></p><h1>Modelo da profissão</h1>
    <p className="mu">Escolha a sua profissão para receber uma lista pronta de serviços, já com duração e folga sugeridas. Você marca o que faz e digita o preço.</p>
    <div className="menu">{Object.entries(MODELOS).map(([k, v]) => <Link key={k} href={`/painel/servicos/modelo?n=${k}`}><span>{v.nome}</span><span>›</span></Link>)}</div></>;
  return <>
    <p><Link href="/painel/servicos/modelo">‹ Profissões</Link></p><h1>{model.nome}</h1>
    {MSG[m] && <p role="alert">{MSG[m]}</p>}
    <p className="mu">Marque os serviços que você faz e informe o preço. Duração e folga já vêm sugeridas e podem ser ajustadas.</p>
    <form action={addFromModel}><input type="hidden" name="niche" value={n} />
      {model.itens.map(([name, dur, buf], i) => <div className="card" key={name}>
        <label style={{ margin: 0 }}><span style={{ display: 'flex', alignItems: 'center', color: 'var(--tx)', fontWeight: 800 }}><input type="checkbox" name="pick" value={i} />{name}</span></label>
        <div className="g2" style={{ marginTop: 8 }}>
          <label>Preço (R$)<input name={`price_${i}`} inputMode="decimal" placeholder="0,00" /></label>
          <label>Duração (min)<input name={`dur_${i}`} type="number" min="5" max="480" defaultValue={dur} /></label></div>
        <label style={{ margin: 0 }}>Folga depois (min)<input name={`buf_${i}`} type="number" min="0" max="120" defaultValue={buf} /></label></div>)}
      <button>Adicionar os marcados</button></form></>;
}
