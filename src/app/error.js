'use client';
export default function Error({ reset }) {
  return <main className="tab"><h1>Algo deu errado</h1><p>O problema foi registrado. Tente de novo em instantes.</p>
    <button onClick={() => reset()}>Tentar de novo</button><a className="btn sec" href="/">Voltar ao início</a></main>;
}
