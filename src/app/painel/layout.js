import Shell from '@/components/Shell';
import { requireUser } from '@/server/user';
export default async function Layout({ children }) {
  await requireUser();
  return <Shell>{children}</Shell>;
}
