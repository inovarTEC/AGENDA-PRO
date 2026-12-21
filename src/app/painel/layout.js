import Shell from '@/components/Shell';
import { requireUser } from '@/server/user';
import { q } from '@/server/db';
export default async function Layout({ children }) {
  const u = await requireUser();
  const [b] = await q('select p.business, p.slug, (select extract(epoch from l.updated_at)::bigint from logos l where l.user_id=p.user_id) as v from profiles p where p.user_id=$1', [u.id]);
  const brand = { name: b?.business ?? 'Meu negócio', logo: b?.v ? `/logo/${b.slug}?v=${b.v}` : '' };
  return <Shell brand={brand}>{children}</Shell>;
}
