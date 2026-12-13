import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';

// Volta para uma página do painel com uma mensagem (?m=...).
export function back(path, m) {
  revalidatePath('/painel', 'layout');
  redirect(m ? `${path}${path.includes('?') ? '&' : '?'}m=${m}` : path);
}
