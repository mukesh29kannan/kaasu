'use client';
import { WifiOff, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { StatusScreen } from '@/components/ui/status-screen';
export default function OfflinePage() {
  return (
    <StatusScreen
      eyebrow="NET CUT AAYIDUCHU"
      title="You are offline"
      description="Signal thirumba vandhadhum try pannu — unnoda financial data private-aa safe-aa irukku."
      icon={<WifiOff className="h-7 w-7" />}
    >
      <Button onClick={() => window.location.assign('/home')}>
        <RefreshCw className="h-4 w-4" />
        Try again
      </Button>
    </StatusScreen>
  );
}
