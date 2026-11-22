'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { useRouter } from '@/i18n/navigation';
import { apiFetch } from '@/lib/api-client';
import type { ApiException } from '@/lib/api-client';
import { districtOptions } from '@/lib/categories';
import { useToast } from '@/components/ui/toast';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { formatBdt, type Locale } from '@/lib/format';
import { cn } from '@/lib/cn';
import type {
  FieldError,
  ListingMedia,
  MediaSignItem,
  PriceBaseline,
} from '@/lib/types';

const CONDITION_VALUES = ['new', 'likeNew', 'good', 'refurbished', 'forParts'] as const;
const DHAKA_LAT = 23.8103;
const DHAKA_LNG = 90.4125;
const DRAFT_KEY = 'tb:listing-draft';

interface CategoryOption {
  slug: string;
  label: string;
  categoryId: string;
}

interface InitialListing {
  id: string;
  version: number;
  title: string;
  description: string;
  price: number;
  condition: string;
  categoryId: string;
  district: string | null;
  geo: { type: 'Point'; coordinates: [number, number] } | null;
  media: ListingMedia[];
}

interface ListingFormProps {
  mode: 'create' | 'edit';
  locale: Locale;
  categoryOptions: CategoryOption[];
  initial?: InitialListing;
}

interface MediaItem {
  id: string;
  url: string | null;
  localUrl?: string;
  status: 'uploading' | 'done' | 'error';
  progress: number;
}

interface FormState {
  title: string;
  description: string;
  price: string;
  condition: string;
  categorySlug: string;
  district: string;
  lat: string;
  lng: string;
}

const EMPTY_STATE: FormState = {
  title: '',
  description: '',
  price: '',
  condition: CONDITION_VALUES[0],
  categorySlug: '',
  district: '',
  lat: String(DHAKA_LAT),
  lng: String(DHAKA_LNG),
};

export function ListingForm({ mode, locale, categoryOptions, initial }: ListingFormProps) {
  const t = useTranslations('seller');
  const tRoot = useTranslations();
  const et = useTranslations('error');
  const router = useRouter();
  const { push } = useToast();

  const [state, setState] = useState<FormState>(EMPTY_STATE);
  const [media, setMedia] = useState<MediaItem[]>([]);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [draftSaving, setDraftSaving] = useState(false);
  const [stale, setStale] = useState(false);
  const [baseline, setBaseline] = useState<PriceBaseline | null>(null);
  const [locating, setLocating] = useState(false);
  const [draftLoaded, setDraftLoaded] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const debounceRef = useRef<number | null>(null);

  const selectedCategory = useMemo(
    () => categoryOptions.find((c) => c.slug === state.categorySlug),
    [categoryOptions, state.categorySlug],
  );

  // Initialize from initial (edit) data
  useEffect(() => {
    if (initial) {
      const slug = categoryOptions.find((c) => c.categoryId === initial.categoryId)?.slug ?? '';
      setState({
        title: initial.title,
        description: initial.description,
        price: String(initial.price),
        condition: initial.condition,
        categorySlug: slug,
        district: initial.district ?? '',
        lat: initial.geo ? String(initial.geo.coordinates[1]) : String(DHAKA_LAT),
        lng: initial.geo ? String(initial.geo.coordinates[0]) : String(DHAKA_LNG),
      });
      setMedia(
        initial.media.map((m) => ({
          id: m.id,
          url: m.url,
          status: 'done' as const,
          progress: 100,
        })),
      );
    }
  }, [initial, categoryOptions]);

  // Load draft for create mode
  useEffect(() => {
    if (mode === 'create' && !draftLoaded) {
      try {
        const raw = localStorage.getItem(DRAFT_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as Partial<FormState> & { media?: string[] };
          setState((prev) => ({ ...prev, ...parsed }));
        }
      } catch {
        /* ignore */
      }
      setDraftLoaded(true);
    }
  }, [mode, draftLoaded]);

  // Debounced autosave draft
  useEffect(() => {
    if (mode === 'edit') return;
    if (debounceRef.current) window.clearTimeout(debounceRef.current);
    debounceRef.current = window.setTimeout(() => {
      try {
        localStorage.setItem(DRAFT_KEY, JSON.stringify(state));
      } catch {
        /* ignore */
      }
    }, 800);
    return () => {
      if (debounceRef.current) window.clearTimeout(debounceRef.current);
    };
  }, [state, mode]);

  // Fetch price baseline when category or condition changes
  useEffect(() => {
    if (!selectedCategory || !state.condition) {
      setBaseline(null);
      return;
    }
    let active = true;
    (async () => {
      try {
        const params = new URLSearchParams({
          categoryId: selectedCategory.categoryId,
          condition: state.condition,
        });
        const res = await apiFetch<PriceBaseline | null>(
          `/listings/price-baseline?${params.toString()}`,
          { auth: false },
        );
        if (active) setBaseline(res);
      } catch {
        if (active) setBaseline(null);
      }
    })();
    return () => {
      active = false;
    };
  }, [selectedCategory, state.condition]);

  function update<K extends keyof FormState>(key: K, value: FormState[K]) {
    setState((prev) => ({ ...prev, [key]: value }));
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }

  function mapFieldErrors(fields: FieldError[] | undefined): Record<string, string> {
    if (!fields) return {};
    const mapped: Record<string, string> = {};
    for (const field of fields) {
      const key = field.code;
      try {
        mapped[field.field] = et(`field.${key}`);
      } catch {
        mapped[field.field] = field.message ?? et('field.invalid');
      }
    }
    return mapped;
  }

  function uploadFiles(files: FileList | null) {
    if (!files || files.length === 0) return;
    const fileArray = Array.from(files);

    (async () => {
      try {
        const first = fileArray[0];
        if (!first) return;
        const { uploads: signItems } = await apiFetch<{ uploads: MediaSignItem[] }>(
          '/media/sign',
          {
            method: 'POST',
            body: JSON.stringify({
              purpose: 'listing',
              contentType: first.type,
              sizeBytes: first.size,
              count: fileArray.length,
            }),
          },
        );

        const pending: MediaItem[] = signItems.map((item, i) => ({
          id: item.mediaId,
          url: null,
          localUrl: URL.createObjectURL(fileArray[i] ?? first),
          status: 'uploading',
          progress: 0,
        }));
        setMedia((prev) => [...prev, ...pending]);

        await Promise.all(
          signItems.map((sign, index) => {
            const file = fileArray[index];
            const item = pending[index];
            if (!file || !item) return Promise.resolve();
            return uploadSingle(sign, file);
          }),
        );
      } catch {
        push({ variant: 'error', title: t('uploadError') });
      }
    })();
  }

  function uploadSingle(sign: MediaSignItem, file: File): Promise<void> {
    return new Promise((resolve) => {
      const xhr = new XMLHttpRequest();
      xhr.open('PUT', sign.uploadUrl, true);
      xhr.setRequestHeader('Content-Type', file.type);

      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable) {
          const progress = Math.round((event.loaded / event.total) * 100);
          setMedia((prev) =>
            prev.map((m) => (m.id === sign.mediaId ? { ...m, progress } : m)),
          );
        }
      };

      xhr.onload = async () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          try {
            const completed = await apiFetch<{ id: string; status: string }>(
              `/media/${sign.mediaId}/complete`,
              { method: 'POST' },
            );
            setMedia((prev) =>
              prev.map((m) =>
                m.id === sign.mediaId
                  ? {
                      ...m,
                      id: completed.id,
                      status: completed.status === 'clean' ? 'done' : 'error',
                      progress: 100,
                    }
                  : m,
              ),
            );
          } catch {
            markError(sign.mediaId);
          }
        } else {
          markError(sign.mediaId);
        }
        resolve();
      };

      xhr.onerror = () => {
        markError(sign.mediaId);
        resolve();
      };

      xhr.send(file);
    });
  }

  function markError(id: string) {
    setMedia((prev) =>
      prev.map((m) => (m.id === id ? { ...m, status: 'error' } : m)),
    );
  }

  function removeMedia(id: string) {
    setMedia((prev) => prev.filter((m) => m.id !== id));
  }

  function moveMedia(index: number, direction: -1 | 1) {
    setMedia((prev) => {
      const next = [...prev];
      const target = index + direction;
      if (target < 0 || target >= next.length) return prev;
      const current = next[index];
      const targetItem = next[target];
      if (!current || !targetItem) return prev;
      next[target] = current;
      next[index] = targetItem;
      return next;
    });
  }

  function useMyLocation() {
    if (!navigator.geolocation) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        update('lat', String(pos.coords.latitude));
        update('lng', String(pos.coords.longitude));
        setLocating(false);
      },
      () => setLocating(false),
      { enableHighAccuracy: false, timeout: 5000 },
    );
  }

  function validate(): boolean {
    const errors: Record<string, string> = {};
    if (!state.title.trim()) errors.title = et('field.required');
    if (state.description.trim().length < 20) errors.description = et('field.too_short');
    const priceNum = Number(state.price);
    if (!state.price || !Number.isFinite(priceNum) || priceNum <= 0)
      errors.price = et('field.required');
    if (!state.categorySlug) errors.categorySlug = et('field.required');
    if (!state.district) errors.district = et('field.required');
    if (media.filter((m) => m.status === 'done').length === 0)
      errors.media = t('formMediaMin');

    const latNum = Number(state.lat);
    const lngNum = Number(state.lng);
    if (!Number.isFinite(latNum) || !Number.isFinite(lngNum)) {
      errors.geo = et('field.invalid');
    }

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  }

  async function submit(status: 'active' | 'draft') {
    if (status === 'active' && !validate()) return;

    setSubmitting(true);
    const mediaIds = media.filter((m) => m.status === 'done').map((m) => m.id);
    const payload = {
      title: state.title.trim(),
      description: state.description.trim(),
      price: Number(state.price),
      condition: state.condition,
      categoryId: selectedCategory?.categoryId,
      district: state.district,
      mediaIds,
      geo: {
        type: 'Point' as const,
        coordinates: [Number(state.lng), Number(state.lat)] as [number, number],
      },
    };

    try {
      if (mode === 'create') {
        const created = await apiFetch<{ id: string; status: string }>('/listings', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        if (status === 'active') {
          await apiFetch(`/listings/${created.id}/publish`, { method: 'POST' });
          try {
            localStorage.removeItem(DRAFT_KEY);
          } catch {
            /* ignore */
          }
          push({ variant: 'success', title: t('published') });
          router.push('/seller/listings');
        } else {
          push({ variant: 'success', title: t('draftSaved') });
        }
      } else if (initial) {
        const updated = await apiFetch<{ id: string; status: string }>(`/listings/${initial.id}`, {
          method: 'PATCH',
          body: JSON.stringify({ ...payload, version: initial.version }),
        });
        if (status === 'active') {
          if (updated.status !== 'active') {
            await apiFetch(`/listings/${initial.id}/publish`, { method: 'POST' });
          }
          push({ variant: 'success', title: t('published') });
          router.push('/seller/listings');
        } else {
          push({ variant: 'success', title: t('draftSaved') });
        }
      }
    } catch (err) {
      const e = err as ApiException;
      if (e.error.status === 409) {
        setStale(true);
      } else if (e.error.status === 422) {
        setFieldErrors(mapFieldErrors(e.error.fields));
      } else {
        push({ variant: 'error', title: e.error.message });
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function saveDraft() {
    setDraftSaving(true);
    await submit('draft');
    setDraftSaving(false);
  }

  const districtOpts = districtOptions(locale);
  const isEdit = mode === 'edit';

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <h1 className="text-2xl font-semibold">
        {isEdit ? t('editListing') : t('newListing')}
      </h1>

      {stale ? (
        <div className="rounded-lg border border-accent-200 bg-accent-50 p-4">
          <p className="text-accent-800">{t('stalePrompt')}</p>
          <Button className="mt-3" onClick={() => window.location.reload()}>
            {t('reload')}
          </Button>
        </div>
      ) : null}

      <form className="space-y-5" onSubmit={(e) => e.preventDefault()}>
        <Input
          label={t('formTitle')}
          value={state.title}
          onChange={(e) => update('title', e.target.value)}
          hint={t('formTitleHint')}
          error={fieldErrors.title}
          maxLength={120}
        />

        <div className="space-y-1.5">
          <label htmlFor="description" className="block text-sm font-medium text-ink-700">
            {t('formDescription')}
          </label>
          <textarea
            id="description"
            value={state.description}
            onChange={(e) => update('description', e.target.value)}
            rows={6}
            className={cn(
              'w-full rounded-lg border bg-surface px-3 py-2.5 text-base text-ink-900',
              'placeholder:text-ink-400 focus:border-brand-600 focus:outline-none',
              fieldErrors.description ? 'border-danger-600' : 'border-ink-300',
            )}
            aria-invalid={fieldErrors.description ? true : undefined}
          />
          {fieldErrors.description ? (
            <p className="text-xs font-medium text-danger-600">{fieldErrors.description}</p>
          ) : (
            <p className="text-xs text-ink-500">{t('formDescriptionHint')}</p>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input
            label={t('formPrice')}
            type="number"
            min={0}
            value={state.price}
            onChange={(e) => update('price', e.target.value)}
            hint={t('formPriceHint')}
            error={fieldErrors.price}
          />

          <div className="space-y-1.5">
            <label htmlFor="condition" className="block text-sm font-medium text-ink-700">
              {t('formCondition')}
            </label>
            <select
              id="condition"
              value={state.condition}
              onChange={(e) => update('condition', e.target.value)}
              className="w-full rounded-lg border border-ink-300 bg-surface px-3 py-2.5 text-base text-ink-900 focus:border-brand-600 focus:outline-none"
            >
              {CONDITION_VALUES.map((c) => (
                <option key={c} value={c}>
                  {tRoot(`conditions.${c}`)}
                </option>
              ))}
            </select>
          </div>
        </div>

        {baseline && baseline.sampleSize >= 5 && baseline.p25 && baseline.p75 ? (
          <p className="text-xs text-ink-500">
            {t('baselineHint', {
              low: formatBdt(baseline.p25, locale),
              high: formatBdt(baseline.p75, locale),
            })}
          </p>
        ) : null}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label htmlFor="category" className="block text-sm font-medium text-ink-700">
              {t('formCategory')}
            </label>
            <select
              id="category"
              value={state.categorySlug}
              onChange={(e) => update('categorySlug', e.target.value)}
              className={cn(
                'w-full rounded-lg border bg-surface px-3 py-2.5 text-base text-ink-900 focus:border-brand-600 focus:outline-none',
                fieldErrors.categorySlug ? 'border-danger-600' : 'border-ink-300',
              )}
            >
              <option value="">—</option>
              {categoryOptions.map((c) => (
                <option key={c.slug} value={c.slug}>
                  {c.label}
                </option>
              ))}
            </select>
            {fieldErrors.categorySlug ? (
              <p className="text-xs font-medium text-danger-600">{fieldErrors.categorySlug}</p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="district" className="block text-sm font-medium text-ink-700">
              {t('formDistrict')}
            </label>
            <select
              id="district"
              value={state.district}
              onChange={(e) => update('district', e.target.value)}
              className={cn(
                'w-full rounded-lg border bg-surface px-3 py-2.5 text-base text-ink-900 focus:border-brand-600 focus:outline-none',
                fieldErrors.district ? 'border-danger-600' : 'border-ink-300',
              )}
            >
              <option value="">—</option>
              {districtOpts.map((d) => (
                <option key={d.value} value={d.value}>
                  {d.label}
                </option>
              ))}
            </select>
            {fieldErrors.district ? (
              <p className="text-xs font-medium text-danger-600">{fieldErrors.district}</p>
            ) : null}
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label className="block text-sm font-medium text-ink-700">{t('formGeo')}</label>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              loading={locating}
              onClick={useMyLocation}
            >
              {t('useMyLocation')}
            </Button>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input
              label={t('latitude')}
              type="number"
              step="any"
              value={state.lat}
              onChange={(e) => update('lat', e.target.value)}
              error={fieldErrors.geo}
            />
            <Input
              label={t('longitude')}
              type="number"
              step="any"
              value={state.lng}
              onChange={(e) => update('lng', e.target.value)}
              error={fieldErrors.geo}
            />
          </div>
          <p className="text-xs text-ink-500">{t('formGeoHint')}</p>
        </div>

        <div className="space-y-3">
          <div>
            <label className="block text-sm font-medium text-ink-700">{t('formMedia')}</label>
            <p className="text-xs text-ink-500">{t('formMediaHint')}</p>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(e) => {
              uploadFiles(e.target.files);
              e.target.value = '';
            }}
          />

          <Button
            type="button"
            variant="secondary"
            onClick={() => fileInputRef.current?.click()}
          >
            + {t('formMedia')}
          </Button>

          {fieldErrors.media ? (
            <p className="text-xs font-medium text-danger-600">{fieldErrors.media}</p>
          ) : null}

          {media.length > 0 ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {media.map((m, index) => (
                <div
                  key={m.id}
                  className="relative overflow-hidden rounded-lg border border-line bg-surface"
                >
                  <div className="aspect-square w-full bg-ink-100">
                    {m.url || m.localUrl ? (
                      <img
                        src={m.url ?? m.localUrl}
                        alt=""
                        className="h-full w-full object-cover"
                      />
                    ) : null}
                  </div>
                  {index === 0 ? (
                    <Badge variant="brand" className="absolute left-2 top-2">
                      {t('setCover')}
                    </Badge>
                  ) : null}
                  {m.status === 'uploading' ? (
                    <div className="absolute inset-x-0 bottom-0 h-1.5 bg-ink-200">
                      <div
                        className="h-full bg-brand-600 transition-all"
                        style={{ width: `${m.progress}%` }}
                      />
                    </div>
                  ) : null}
                  {m.status === 'error' ? (
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-ink-900/70">
                      <p className="text-xs text-white">{t('uploadError')}</p>
                      <Button size="sm" variant="secondary" onClick={() => removeMedia(m.id)}>
                        {t('uploadRetry')}
                      </Button>
                    </div>
                  ) : null}
                  <div className="flex items-center justify-between gap-1 border-t border-line p-1.5">
                    <div className="flex gap-1">
                      <button
                        type="button"
                        onClick={() => moveMedia(index, -1)}
                        disabled={index === 0}
                        className="rounded px-1.5 py-0.5 text-xs text-ink-600 hover:bg-ink-100 disabled:opacity-40"
                      >
                        ←
                      </button>
                      <button
                        type="button"
                        onClick={() => moveMedia(index, 1)}
                        disabled={index === media.length - 1}
                        className="rounded px-1.5 py-0.5 text-xs text-ink-600 hover:bg-ink-100 disabled:opacity-40"
                      >
                        →
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeMedia(m.id)}
                      className="rounded px-1.5 py-0.5 text-xs text-danger-600 hover:bg-danger-50"
                    >
                      {t('removePhoto')}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-3 border-t border-line pt-4">
          <Button
            type="button"
            variant="secondary"
            loading={draftSaving}
            onClick={saveDraft}
          >
            {t('saveDraft')}
          </Button>
          <Button
            type="button"
            loading={submitting}
            onClick={() => submit('active')}
          >
            {t('publish')}
          </Button>
        </div>
      </form>
    </div>
  );
}
