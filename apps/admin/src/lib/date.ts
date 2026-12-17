export function formatDateTime(value: string | null): string | null {
  if (!value) {
    return null;
  }
  return new Intl.DateTimeFormat('ru-RU', {
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(new Date(value));
}
