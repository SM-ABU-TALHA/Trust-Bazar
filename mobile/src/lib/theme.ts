/** Brand tokens mirrored from the web storefront (`frontend/src/app/globals.css`). */
export const colors = {
  brand50: '#ecfdf5',
  brand100: '#d1fae5',
  brand200: '#a7f3d0',
  brand500: '#10b981',
  brand600: '#059669',
  brand700: '#047857',
  ink50: '#f8fafc',
  ink100: '#f1f5f9',
  ink200: '#e2e8f0',
  ink300: '#cbd5e1',
  ink400: '#94a3b8',
  ink500: '#64748b',
  ink600: '#475569',
  ink700: '#334155',
  ink800: '#1e293b',
  ink900: '#0f172a',
  accent50: '#fffbeb',
  accent500: '#f59e0b',
  accent700: '#b45309',
  danger50: '#fef2f2',
  danger600: '#dc2626',
  danger700: '#b91c1c',
  success50: '#f0fdf4',
  success600: '#16a34a',
  success700: '#15803d',
  surface: '#ffffff',
  surfaceMuted: '#f8fafc',
  line: '#e2e8f0',
} as const;

export const radius = { sm: 8, md: 12, lg: 16, pill: 999 } as const;

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;

export const text = {
  h1: { fontSize: 26, fontWeight: '700', color: colors.ink900 },
  h2: { fontSize: 20, fontWeight: '700', color: colors.ink900 },
  body: { fontSize: 15, color: colors.ink700 },
  label: { fontSize: 13, fontWeight: '600', color: colors.ink600 },
  caption: { fontSize: 12, color: colors.ink500 },
} as const;
