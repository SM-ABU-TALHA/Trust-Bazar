import { ApiException } from '@/lib/api-client';
import type { FieldError } from '@/lib/types';
import type { ToastContextValue } from '@/components/ui/toast';

type TranslateFn = (key: string, vars?: Record<string, string | number | Date>) => string;

/**
 * Maps an `ApiException` to a translated toast. Callers should pass an
 * `error`-namespaced translator, e.g. `const t = useTranslations('error')`.
 */
export function handleApiError(
  err: unknown,
  t: TranslateFn,
  toast: Pick<ToastContextValue, 'push'>,
): void {
  const e = err instanceof ApiException ? err.error : undefined;
  const status = e?.status;
  const seconds = e?.retryAfter ?? 0;

  switch (status) {
    case 401:
      toast.push({ variant: 'error', title: t('unauthorized') });
      return;
    case 403:
      toast.push({ variant: 'error', title: t('forbidden') });
      return;
    case 409:
      toast.push({ variant: 'error', title: t('conflict') });
      return;
    case 429:
      toast.push({
        variant: 'error',
        title: seconds > 0 ? t('rateLimited', { seconds }) : t('rateLimited', { seconds: 0 }),
      });
      return;
    default:
      toast.push({ variant: 'error', title: t('generic') });
      return;
  }
}

/**
 * Returns the translated inline error for a given field from a 422 response,
 * falling back to `error.field.invalid` when the specific code is missing.
 */
export function fieldErrorMessage(
  fields: FieldError[] | undefined,
  field: string,
  t: TranslateFn,
): string | undefined {
  const match = fields?.find((f) => f.field === field);
  if (!match) return undefined;
  const key = `field.${match.code}`;
  let translated: string;
  try {
    translated = t(key);
  } catch {
    translated = t('field.invalid');
  }
  return translated;
}
