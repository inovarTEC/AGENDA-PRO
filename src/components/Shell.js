import Nav from './Nav';
import Topo from './Topo';

export default function Shell({ children }) {
  return <div><Topo /><main className="tab">{children}</main><Nav /></div>;
}
