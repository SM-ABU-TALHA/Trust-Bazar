import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { HomeSearchBar } from '@/components/layout/search-bar';
import { TrendingRail } from '@/components/listings/trending-rail';
import { BoostedRail } from '@/components/listings/boosted-rail';
import { buttonClass } from '@/components/ui/button';
import { categoryName, TOP_CATEGORIES } from '@/lib/categories';
import { getTrending } from '@/lib/api';
import { buildMetadata, serializeJsonLd, websiteJsonLd } from '@/lib/seo';
import type { Locale } from '@/lib/format';
import type { Metadata } from 'next';

export const revalidate = 60;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'meta' });

  return buildMetadata({
    locale: locale as Locale,
    path: '/',
    title: `${t('siteName')} — ${t('tagline')}`,
    description: t('description'),
  });
}

export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);

  const t = await getTranslations({ locale });
  const activeLocale = locale as Locale;
  const trending = await getTrending(undefined, 12);
  const items = trending ?? [];
  const boosted = items.filter((listing) => listing.boosted);
  const organic = items.filter((listing) => !listing.boosted);

  const trustPoints = [
    { title: t('home.trust1Title'), body: t('home.trust1Body') },
    { title: t('home.trust2Title'), body: t('home.trust2Body') },
    { title: t('home.trust3Title'), body: t('home.trust3Body') },
    { title: t('home.trust4Title'), body: t('home.trust4Body') },
  ];

  return (
    <div className="space-y-14">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(websiteJsonLd(activeLocale)) }}
      />

      <section className="relative isolate overflow-hidden rounded-3xl bg-gradient-to-br from-brand-900 via-brand-800 to-emerald-950 px-6 py-14 text-white shadow-raised sm:px-10 sm:py-16">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-brand-400/25 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-32 -left-16 h-80 w-80 rounded-full bg-emerald-300/15 blur-3xl"
        />

        <div className="relative">
          <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-brand-100 backdrop-blur">
            <ShieldCheckIcon className="h-3.5 w-3.5" />
            {t('home.eyebrow')}
          </span>

          <h1 className="mt-5 max-w-2xl text-3xl text-white sm:text-5xl sm:leading-[1.12]">
            {t('home.title')}
          </h1>
          <p className="mt-4 max-w-2xl text-brand-100/90 sm:text-lg">{t('home.subtitle')}</p>

          <div className="mt-7 max-w-2xl">
            <HomeSearchBar locale={locale} placeholder={t('home.searchHint')} />
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Link href="/search" className={buttonClass({ variant: 'inverse' })}>
              {t('home.browseCta')}
            </Link>
            <Link href="/login" className={buttonClass({ variant: 'ghostOnDark' })}>
              {t('home.sellCta')}
            </Link>
          </div>

          <ul className="mt-8 flex flex-wrap gap-2">
            {trustPoints.slice(0, 3).map((point) => (
              <li
                key={point.title}
                className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-xs font-medium text-brand-50 ring-1 ring-inset ring-white/10"
              >
                <CheckIcon className="h-3.5 w-3.5 text-brand-300" />
                {point.title}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section aria-labelledby="categories-heading" className="space-y-4">
        <div>
          <h2 id="categories-heading" className="text-xl">
            {t('home.categoriesTitle')}
          </h2>
          <p className="text-sm text-ink-500">{t('home.categoriesSubtitle')}</p>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {TOP_CATEGORIES.map((category) => (
            <Link
              key={category.slug}
              href={`/category/${category.slug}`}
              className="group flex items-center gap-3 rounded-2xl border border-line bg-surface px-4 py-3.5 text-sm font-medium text-ink-800 no-underline shadow-card transition duration-200 hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-raised"
            >
              <span
                className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ring-1 ring-inset transition-transform duration-200 group-hover:scale-105 ${categoryTheme(category.slug)}`}
              >
                <CategoryIcon slug={category.slug} />
              </span>
              <span className="group-hover:text-brand-800">
                {categoryName(category, activeLocale)}
              </span>
              <ArrowIcon className="ml-auto h-4 w-4 -translate-x-1 text-ink-300 opacity-0 transition duration-200 group-hover:translate-x-0 group-hover:opacity-100" />
            </Link>
          ))}
        </div>
      </section>

      {boosted.length > 0 ? <BoostedRail items={boosted} locale={activeLocale} /> : null}

      <TrendingRail initialItems={organic} locale={activeLocale} />

      <section aria-labelledby="trust-heading" className="space-y-4">
        <h2 id="trust-heading" className="text-xl">
          {t('home.trustTitle')}
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {trustPoints.map((point, index) => (
            <div
              key={point.title}
              className="rounded-2xl border border-line bg-surface p-5 shadow-card transition duration-200 hover:border-brand-200 hover:shadow-raised"
            >
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-700 ring-1 ring-inset ring-brand-100">
                <TrustIcon index={index} />
              </span>
              <h3 className="mt-4 text-base text-ink-900">{point.title}</h3>
              <p className="mt-1.5 text-sm text-ink-600">{point.body}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

type IconProps = { className?: string };

function strokeProps(className?: string) {
  return {
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.8,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    className: className ?? 'h-6 w-6',
    'aria-hidden': true,
  };
}

function ArrowIcon({ className }: IconProps) {
  return (
    <svg {...strokeProps(className)}>
      <path d="M5 12h14" />
      <path d="m13 6 6 6-6 6" />
    </svg>
  );
}

function CheckIcon({ className }: IconProps) {
  return (
    <svg {...strokeProps(className)} strokeWidth={2.2}>
      <path d="m4 12.5 5 5L20 6.5" />
    </svg>
  );
}

function ShieldCheckIcon({ className }: IconProps) {
  return (
    <svg {...strokeProps(className)}>
      <path d="M12 3 4.5 6v6c0 4.6 3.2 7.7 7.5 9 4.3-1.3 7.5-4.4 7.5-9V6z" />
      <path d="m8.8 12 2.2 2.2 4.2-4.4" />
    </svg>
  );
}

function IdCardIcon({ className }: IconProps) {
  return (
    <svg {...strokeProps(className)}>
      <rect x="3" y="5" width="18" height="14" rx="2.5" />
      <circle cx="8.5" cy="11" r="1.8" />
      <path d="M5.5 16c.6-1.4 1.7-2.1 3-2.1s2.4.7 3 2.1" />
      <path d="M14.5 10h4M14.5 13.5h3" />
    </svg>
  );
}

function ChatIcon({ className }: IconProps) {
  return (
    <svg {...strokeProps(className)}>
      <path d="M21 11.5a8 8 0 0 1-8 8H6.8L3 22v-5.2A8 8 0 0 1 5 5.6a8 8 0 0 1 5-2.1h3a8 8 0 0 1 8 8z" />
      <path d="M8.5 11.5h7M8.5 8.5h4" />
    </svg>
  );
}

function FlagIcon({ className }: IconProps) {
  return (
    <svg {...strokeProps(className)}>
      <path d="M5 21V4" />
      <path d="M5 4.8c1.2-.7 2.5-1 3.8-.7 1.6.4 2.6 1.7 4.2 2 1.3.2 2.6 0 3.8-.6l1.7 7.6c-1.2.6-2.5.8-3.8.6-1.6-.3-2.6-1.6-4.2-2-1.3-.3-2.6 0-3.8.7z" />
    </svg>
  );
}

function PhoneIcon({ className }: IconProps) {
  return (
    <svg {...strokeProps(className)}>
      <rect x="6.5" y="2.5" width="11" height="19" rx="2.5" />
      <path d="M10.5 18.5h3" />
    </svg>
  );
}

function MonitorIcon({ className }: IconProps) {
  return (
    <svg {...strokeProps(className)}>
      <rect x="3" y="4" width="18" height="12.5" rx="2" />
      <path d="M9 20.5h6M12 16.5v4" />
    </svg>
  );
}

function CarIcon({ className }: IconProps) {
  return (
    <svg {...strokeProps(className)}>
      <path d="M3.5 13.5 5 8.8A2 2 0 0 1 6.9 7.4h10.2a2 2 0 0 1 1.9 1.4l1.5 4.7" />
      <path d="M3 13.5h18v4.2h-2.2v1.8h-2.6v-1.8H7.8v1.8H5.2v-1.8H3z" />
      <path d="M6.8 16.2h1.4M15.8 16.2h1.4" />
    </svg>
  );
}

function HouseIcon({ className }: IconProps) {
  return (
    <svg {...strokeProps(className)}>
      <path d="m3 10.5 9-7.5 9 7.5" />
      <path d="M5.2 9.6V20a1 1 0 0 0 1 1h11.6a1 1 0 0 0 1-1V9.6" />
      <path d="M9.8 21v-5.4h4.4V21" />
    </svg>
  );
}

function PlugIcon({ className }: IconProps) {
  return (
    <svg {...strokeProps(className)}>
      <path d="M9 3v5M15 3v5" />
      <path d="M6.5 8h11v2.6a5.5 5.5 0 0 1-11 0z" />
      <path d="M12 16.1V21" />
    </svg>
  );
}

function SofaIcon({ className }: IconProps) {
  return (
    <svg {...strokeProps(className)}>
      <path d="M5 11V7.5A2.5 2.5 0 0 1 7.5 5h9A2.5 2.5 0 0 1 19 7.5V11" />
      <path d="M3 12.5a2 2 0 0 1 4 0v3.2h10v-3.2a2 2 0 0 1 4 0V19H3z" />
    </svg>
  );
}

function ShirtIcon({ className }: IconProps) {
  return (
    <svg {...strokeProps(className)}>
      <path d="M8.5 3.2 12 5.4l3.5-2.2 4 3.4-2.6 2.4v11H7.1v-11L4.5 6.6z" />
    </svg>
  );
}

function SmileIcon({ className }: IconProps) {
  return (
    <svg {...strokeProps(className)}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M9 14.2c.8 1 1.8 1.5 3 1.5s2.2-.5 3-1.5" />
      <path d="M9.3 9.6h.01M14.7 9.6h.01" strokeWidth={2.4} />
    </svg>
  );
}

function BookIcon({ className }: IconProps) {
  return (
    <svg {...strokeProps(className)}>
      <path d="M4 4.5h5.5A2.5 2.5 0 0 1 12 7v13a2.5 2.5 0 0 0-2.5-2.5H4z" />
      <path d="M20 4.5h-5.5A2.5 2.5 0 0 0 12 7v13a2.5 2.5 0 0 1 2.5-2.5H20z" />
    </svg>
  );
}

function DumbbellIcon({ className }: IconProps) {
  return (
    <svg {...strokeProps(className)}>
      <path d="M4 9v6M7 7.5v9M17 7.5v9M20 9v6M7 12h10" />
    </svg>
  );
}

function PawIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className ?? 'h-6 w-6'} aria-hidden="true">
      <ellipse cx="7" cy="8.6" rx="1.9" ry="2.6" />
      <ellipse cx="12" cy="6.8" rx="1.9" ry="2.8" />
      <ellipse cx="17" cy="8.6" rx="1.9" ry="2.6" />
      <path d="M12 11.4c3 0 5.2 2.1 5.2 4.3 0 1.7-1.4 2.8-3 2.5-1.5-.2-2.9-.2-4.4 0-1.6.3-3-.8-3-2.5 0-2.2 2.2-4.3 5.2-4.3z" />
    </svg>
  );
}

function WrenchIcon({ className }: IconProps) {
  return (
    <svg {...strokeProps(className)}>
      <path d="M14.6 6.4a4.2 4.2 0 0 0 5.3 5.3l-8.7 8.7a2.4 2.4 0 0 1-3.4-3.4z" />
      <path d="M14.6 6.4 12.9 4.7a4.2 4.2 0 0 1 5.7 5.7l-1.7-1.7" />
    </svg>
  );
}

function BriefcaseIcon({ className }: IconProps) {
  return (
    <svg {...strokeProps(className)}>
      <rect x="3" y="7.5" width="18" height="12" rx="2" />
      <path d="M9 7.5V6a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v1.5" />
      <path d="M3 12.5h18" />
    </svg>
  );
}

function LeafIcon({ className }: IconProps) {
  return (
    <svg {...strokeProps(className)}>
      <path d="M20 4c0 9-5.5 13-11 13a5 5 0 0 1-5-5C4 6 10.5 4 20 4z" />
      <path d="M4 20c2.5-4 6-6.5 11-8.5" />
    </svg>
  );
}

function TagIcon({ className }: IconProps) {
  return (
    <svg {...strokeProps(className)}>
      <path d="M20.5 13.4 13.4 20.5a2 2 0 0 1-2.8 0L3 12.8V3h9.8l7.7 7.7a2 2 0 0 1 0 2.7z" />
      <circle cx="7.8" cy="7.8" r="1.3" />
    </svg>
  );
}

const CATEGORY_THEMES: Record<string, string> = {
  mobiles: 'bg-gradient-to-br from-sky-100 to-sky-50 text-sky-600 ring-sky-200/70',
  electronics: 'bg-gradient-to-br from-indigo-100 to-indigo-50 text-indigo-600 ring-indigo-200/70',
  vehicles: 'bg-gradient-to-br from-amber-100 to-amber-50 text-amber-600 ring-amber-200/70',
  property: 'bg-gradient-to-br from-emerald-100 to-emerald-50 text-emerald-600 ring-emerald-200/70',
  'home-appliances': 'bg-gradient-to-br from-cyan-100 to-cyan-50 text-cyan-600 ring-cyan-200/70',
  furniture: 'bg-gradient-to-br from-orange-100 to-orange-50 text-orange-600 ring-orange-200/70',
  fashion: 'bg-gradient-to-br from-rose-100 to-rose-50 text-rose-600 ring-rose-200/70',
  'baby-kids': 'bg-gradient-to-br from-pink-100 to-pink-50 text-pink-600 ring-pink-200/70',
  'books-education': 'bg-gradient-to-br from-violet-100 to-violet-50 text-violet-600 ring-violet-200/70',
  'sports-fitness': 'bg-gradient-to-br from-lime-100 to-lime-50 text-lime-700 ring-lime-200/70',
  pets: 'bg-gradient-to-br from-teal-100 to-teal-50 text-teal-600 ring-teal-200/70',
  services: 'bg-gradient-to-br from-slate-100 to-slate-50 text-slate-600 ring-slate-200/70',
  jobs: 'bg-gradient-to-br from-blue-100 to-blue-50 text-blue-600 ring-blue-200/70',
  agriculture: 'bg-gradient-to-br from-green-100 to-green-50 text-green-600 ring-green-200/70',
};

function categoryTheme(slug: string): string {
  return (
    CATEGORY_THEMES[slug] ??
    'bg-gradient-to-br from-brand-100 to-brand-50 text-brand-700 ring-brand-200/70'
  );
}

function CategoryIcon({ slug }: { slug: string }) {
  switch (slug) {
    case 'mobiles':
      return <PhoneIcon />;
    case 'electronics':
      return <MonitorIcon />;
    case 'vehicles':
      return <CarIcon />;
    case 'property':
      return <HouseIcon />;
    case 'home-appliances':
      return <PlugIcon />;
    case 'furniture':
      return <SofaIcon />;
    case 'fashion':
      return <ShirtIcon />;
    case 'baby-kids':
      return <SmileIcon />;
    case 'books-education':
      return <BookIcon />;
    case 'sports-fitness':
      return <DumbbellIcon />;
    case 'pets':
      return <PawIcon />;
    case 'services':
      return <WrenchIcon />;
    case 'jobs':
      return <BriefcaseIcon />;
    case 'agriculture':
      return <LeafIcon />;
    default:
      return <TagIcon />;
  }
}

const TRUST_ICONS = [ShieldCheckIcon, IdCardIcon, ChatIcon, FlagIcon];

function TrustIcon({ index }: { index: number }) {
  const Icon = TRUST_ICONS[index] ?? ShieldCheckIcon;
  return <Icon className="h-5 w-5" />;
}
