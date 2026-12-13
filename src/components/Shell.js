import Nav from './Nav';
import { signOut } from '@/server/actions';
export default function Shell({ children }) {
  return <div>
    <header className="hd"><h1>✂️ Agenda Pro</h1>
      <form action={signOut}><button className="sec sm">Sair</button></form></header>
    <main className="tab">{children}</main><Nav /></div>;
}
