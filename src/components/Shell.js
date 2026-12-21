import Nav from './Nav';
import Topo from './Topo';

export default function Shell({ children, brand }) {
  return <div><Topo brand={brand} /><main className="tab">{children}</main><Nav /></div>;
}
