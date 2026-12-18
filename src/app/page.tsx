import { redirect } from 'next/navigation';
import { getOptionalSession } from '@/lib/auth/session';

export default async function RootPage() {
  const session = await getOptionalSession();
  if (session) {
    redirect('/home');
  }
  redirect('/login');
}
