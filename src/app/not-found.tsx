import Link from 'next/link';
import { Compass } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { StatusScreen } from '@/components/ui/status-screen';
export default function NotFound() {
  return (
    <StatusScreen
      eyebrow="404 · WRONG ROUTE"
      title="Inge onnum illa boss"
      description="Route maari vandhuttinga pola — unnoda kaasu safe-aa overview-la irukku."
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
