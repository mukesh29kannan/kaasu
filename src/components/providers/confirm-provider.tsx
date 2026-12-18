'use client';
import * as React from 'react';
import { Dialog, SheetDialogContent } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
type Options = { title: string; message: string; confirmLabel?: string; danger?: boolean };
const Context = React.createContext<((options: Options) => Promise<boolean>) | null>(null);
export function ConfirmProvider({ children }: { children: React.ReactNode }) {
  const [options, setOptions] = React.useState<Options | null>(null);
  const resolveRef = React.useRef<((value: boolean) => void) | null>(null);
  const settle = (value: boolean) => {
    resolveRef.current?.(value);
    resolveRef.current = null;
    setOptions(null);
  };
  const confirm = React.useCallback(
    (next: Options) =>
      new Promise<boolean>((resolve) => {
        resolveRef.current?.(false);
        resolveRef.current = resolve;
        setOptions(next);
      }),
    [],
  );
  React.useEffect(() => () => resolveRef.current?.(false), []);
  return (
    <Context.Provider value={confirm}>
      {children}
      <Dialog open={options !== null} onOpenChange={(open) => !open && settle(false)}>
        {options && (
          <SheetDialogContent
            title={options.title}
            subtitle={options.message}
            systemTag="Please confirm"
          >
            <div className="flex justify-end gap-3">
              <Button variant="secondary" onClick={() => settle(false)}>
                Cancel
              </Button>
              <Button variant={options.danger ? 'danger' : 'primary'} onClick={() => settle(true)}>
                {options.confirmLabel || 'Confirm'}
              </Button>
            </div>
          </SheetDialogContent>
        )}
      </Dialog>
    </Context.Provider>
  );
}
export function useConfirm() {
  const value = React.useContext(Context);
  if (!value) throw new Error('Confirmation provider is missing');
  return value;
}
