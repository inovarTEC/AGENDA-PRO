'use client';
export default function PrintButton({ label = 'Imprimir / Salvar como PDF' }) {
  return <button type="button" className="sec noprint" onClick={() => window.print()}>{label}</button>;
}
