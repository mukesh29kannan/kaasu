import Link from 'next/link';
import { Compass } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { StatusScreen } from '@/components/ui/status-screen';
export default function NotFound() {
  return (
    <StatusScreen
      eyebrow="404 · A small detour"
      title="Page unavailable"
      description="This page may have moved. Your personal ledger is right where you left it."
      icon={<Compass className="h-8 w-8" />}
    >
      <Button asChild>
        <Link href="/home">Back to overview</Link>
      </Button>
      <Button asChild variant="secondary">
        <Link href="/login">Sign in</Link>
      </Button>
    </StatusScreen>
  );
}
