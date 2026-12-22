import { apiFetch } from '@/lib/api/client';
export async function readLastRemindedMap(): Promise<Record<string, number>> {
  return apiFetch<Record<string, number>>('/api/reminders');
}
export async function markPersonReminded(personId: string): Promise<Record<string, number>> {
  return apiFetch<Record<string, number>>('/api/reminders', {
    method: 'POST',
    body: JSON.stringify({ personId }),
  });
}
