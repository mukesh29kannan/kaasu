'use client';
import { WifiOff, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { StatusScreen } from '@/components/ui/status-screen';
export default function OfflinePage() {
  return (
    <StatusScreen
      eyebrow="A moment to reconnect"
      title="You are offline"
      description="Your money stays private. Reconnect to see your balances and record new entries; financial data is never stored in the offline cache."
      icon={<WifiOff className="h-7 w-7" />}
    >
      <Button onClick={() => window.location.assign('/home')}>
        <RefreshCw className="h-4 w-4" />
        Try again
      </Button>
    </StatusScreen>
  );
}
