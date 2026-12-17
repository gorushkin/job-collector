import { useState, type FormEvent } from 'react';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import {
  API_KEY_REJECTED_MESSAGE,
  saveApiKey,
  useApiKeyRejected,
} from './apiKey';
import { verifyApiKey } from './verifyApiKey';

const INVALID_KEY_MESSAGE = 'Неверный ключ доступа. Проверьте ключ и попробуйте ещё раз.';
const SAVE_FAILED_MESSAGE = 'Не удалось сохранить ключ в браузере.';
const VERIFY_FAILED_MESSAGE =
  'Не удалось проверить ключ. Проверьте подключение и попробуйте ещё раз.';

export function ApiKeyGate() {
  const rejected = useApiKeyRejected();
  const [value, setValue] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(
    rejected ? API_KEY_REJECTED_MESSAGE : null,
  );

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const apiKey = value.trim();
    if (apiKey === '') {
      setError('Введите ключ доступа.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const valid = await verifyApiKey(apiKey);
      if (!valid) {
        setError(INVALID_KEY_MESSAGE);
        return;
      }
      try {
        saveApiKey(apiKey);
      } catch {
        setError(SAVE_FAILED_MESSAGE);
      }
    } catch {
      setError(VERIFY_FAILED_MESSAGE);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/40 px-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-sm rounded-lg border bg-background p-6 shadow-sm"
      >
        <h1 className="font-heading text-lg font-semibold">Job Collector</h1>
        <p className="text-sm text-muted-foreground">Collector Admin</p>
        <p className="mt-4 text-sm text-muted-foreground">
          Введите ключ доступа, чтобы открыть интерфейс.
        </p>
        <label htmlFor="api-key" className="mt-4 block text-sm font-medium">
          Ключ доступа
        </label>
        <Input
          id="api-key"
          name="api-key"
          type="password"
          autoComplete="current-password"
          autoFocus
          value={value}
          onChange={(event) => setValue(event.target.value)}
          disabled={submitting}
          className="mt-1"
        />
        {error !== null && (
          <p role="alert" className="mt-3 text-sm text-destructive">
            {error}
          </p>
        )}
        <Button type="submit" className="mt-4 w-full" disabled={submitting || value.trim() === ''}>
          Войти
        </Button>
      </form>
    </div>
  );
}
