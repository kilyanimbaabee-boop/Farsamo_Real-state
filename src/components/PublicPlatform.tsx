import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Award,
  Building2,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Globe,
  Heart,
  Lock,
  Mail,
  MapPin,
  Menu,
  MessageCircle,
  Phone,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Star,
  Users,
  X,
} from 'lucide-react';
import type { Agent, City, Language, Property, PropertyCategory, SiteSettings, Testimonial } from '../shared/types';
import { CATEGORY_LABELS, UI_TEXT, formatUsd } from '../lib/i18n';
import { resolveAssetUrl } from '../lib/assets';
import { fetchPublicBootstrap, fetchPublicProperties, submitPublicInquiry } from '../lib/apiClient';
import { BrandLogo } from './BrandLogo';
import { PropertyCard } from './PropertyCard';
import { SomaliaMap } from './SomaliaMap';
import { PropertyDetailsView } from './PropertyDetailsView';
import { InquiryModal } from './InquiryModal';

interface CityWithCounts extends City {
  counts: { total: number; rent: number; sale: number };
}

interface AgentWithCount extends Agent {
  propertyCount: number;
}

interface PublicPlatformProps {
  onOpenAdmin: () => void;
}

type PublicView = 'home' | 'listings' | 'cities' | 'city' | 'agents' | 'map' | 'favorites' | 'details';

export const PublicPlatform: React.FC<PublicPlatformProps> = ({ onOpenAdmin }) => {
  const [settings, setSettings] = useState<SiteSettings | null>(null);
  const [lang, setLang] = useState<Language>('so');
  const [cities, setCities] = useState<CityWithCounts[]>([]);
  const [agents, setAgents] = useState<AgentWithCount[]>([]);
  const [testimonials, setTestimonials] = useState<Testimonial[]>([]);
  const [featured, setFeatured] = useState<Property[]>([]);
  const [latest, setLatest] = useState<Property[]>([]);
  const [rentProps, setRentProps] = useState<Property[]>([]);
  const [saleProps, setSaleProps] = useState<Property[]>([]);
  const [categories, setCategories] = useState<PropertyCategory[]>([]);
  const [totalActiveCount, setTotalActiveCount] = useState(1250);
  const [loadingBoot, setLoadingBoot] = useState(true);

  const [view, setView] = useState<PublicView>('home');
  const [selectedCitySlug, setSelectedCitySlug] = useState('');
  const [selectedPropertyId, setSelectedPropertyId] = useState('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [homeTab, setHomeTab] = useState<'rent' | 'sale' | 'latest'>('rent');
  const [inquiryProperty, setInquiryProperty] = useState<Property | null>(null);
  const [toastMsg, setToastMsg] = useState('');

  // Favorites persisted in localStorage
  const [favorites, setFavorites] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('farsamo_favorites');
      return saved ? (JSON.parse(saved) as string[]) : [];
    } catch {
      return [];
    }
  });

  // Search & Filter state
  const [filterQ, setFilterQ] = useState('');
  const [filterCity, setFilterCity] = useState('');
  const [filterDistrict, setFilterDistrict] = useState('');
  const [filterPurpose, setFilterPurpose] = useState<'' | 'rent' | 'sale'>('');
  const [filterCategory, setFilterCategory] = useState('');
  const [filterMinPrice, setFilterMinPrice] = useState('');
  const [filterMaxPrice, setFilterMaxPrice] = useState('');
  const [filterMinBeds, setFilterMinBeds] = useState('');
  const [filterMinBaths, setFilterMinBaths] = useState('');
  const [filterFurnished, setFilterFurnished] = useState('');
  const [filterMinSize, setFilterMinSize] = useState('');
  const [filterAgentId, setFilterAgentId] = useState('');
  const [filterSort, setFilterSort] = useState('newest');
  const [page, setPage] = useState(1);

  const [searchResults, setSearchResults] = useState<Property[]>([]);
  const [searchTotal, setSearchTotal] = useState(0);
  const [searchTotalPages, setSearchTotalPages] = useState(1);
  const [searchLoading, setSearchLoading] = useState(false);

  // Contact section form
  const [contactName, setContactName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactMessage, setContactMessage] = useState('');
  const [contactSent, setContactSent] = useState(false);
  const [contactSubmitting, setContactSubmitting] = useState(false);

  useEffect(() => {
    fetchPublicBootstrap()
      .then((data) => {
        setSettings(data.settings);
        setLang(data.settings?.defaultLanguage || 'so');
        setCities(data.cities || []);
        setAgents(data.agents || []);
        setTestimonials(data.testimonials || []);
        setFeatured(data.featuredProperties || []);
        setLatest(data.latestProperties || []);
        setRentProps(data.rentProperties || []);
        setSaleProps(data.saleProperties || []);
        setCategories(data.categories || []);
        setTotalActiveCount(data.totalActiveCount || 1250);

        const urlParams = new URLSearchParams(window.location.search);
        const sharedProp = urlParams.get('property');
        if (sharedProp) {
          setSelectedPropertyId(sharedProp);
          setView('details');
        }
      })
      .finally(() => setLoadingBoot(false));
  }, []);

  useEffect(() => {
    if (!settings) return;
    document.title = lang === 'so' ? settings.homepageTitleSo : settings.homepageTitleEn;
  }, [settings, lang]);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 3000);
  };

  const toggleFavorite = (id: string) => {
    setFavorites((prev) => {
      const next = prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id];
      try {
        localStorage.setItem('farsamo_favorites', JSON.stringify(next));
      } catch {
        // ignore storage quota
      }
      return next;
    });
  };

  const handleShare = (prop: Property) => {
    const title = lang === 'so' ? prop.titleSo : prop.titleEn;
    const base = import.meta.env.BASE_URL || '/';
    const shareUrl = `${window.location.origin}${base}?property=${encodeURIComponent(prop.id)}`;
    if (navigator.clipboard) {
      void navigator.clipboard.writeText(`${title} — ${formatUsd(prop.price)} (${shareUrl})`);
    }
    showToast(UI_TEXT[lang].copied);
  };

  const availableDistricts = useMemo(() => {
    const activeSlug = view === 'city' ? selectedCitySlug : filterCity;
    if (!activeSlug) return [];
    const found = cities.find((c) => c.slug === activeSlug);
    return found ? found.districts : [];
  }, [cities, filterCity, selectedCitySlug, view]);

  // Fetch filtered listings whenever listings, city, or map view is active
  useEffect(() => {
    if (view !== 'listings' && view !== 'city' && view !== 'map') return;

    const params = new URLSearchParams();
    if (filterQ) params.set('q', filterQ);
    const activeCity = view === 'city' ? selectedCitySlug : filterCity;
    if (activeCity) params.set('city', activeCity);
    if (filterDistrict) params.set('district', filterDistrict);
    if (filterPurpose) params.set('purpose', filterPurpose);
    if (filterCategory) params.set('category', filterCategory);
    if (filterMinPrice) params.set('minPrice', filterMinPrice);
    if (filterMaxPrice) params.set('maxPrice', filterMaxPrice);
    if (filterMinBeds) params.set('minBeds', filterMinBeds);
    if (filterMinBaths) params.set('minBaths', filterMinBaths);
    if (filterFurnished) params.set('furnished', filterFurnished);
    if (filterMinSize) params.set('minSize', filterMinSize);
    if (filterAgentId) params.set('agentId', filterAgentId);
    params.set('sort', filterSort);
    params.set('page', String(page));
    params.set('limit', view === 'map' ? '100' : '12');

    setSearchLoading(true);
    fetchPublicProperties(params)
      .then((data) => {
        setSearchResults(data.items || []);
        setSearchTotal(data.total || 0);
        setSearchTotalPages(data.totalPages || 1);
      })
      .finally(() => setSearchLoading(false));
  }, [
    view,
    selectedCitySlug,
    filterQ,
    filterCity,
    filterDistrict,
    filterPurpose,
    filterCategory,
    filterMinPrice,
    filterMaxPrice,
    filterMinBeds,
    filterMinBaths,
    filterFurnished,
    filterMinSize,
    filterAgentId,
    filterSort,
    page,
  ]);

  const resetFilters = () => {
    setFilterQ('');
    setFilterCity('');
    setFilterDistrict('');
    setFilterPurpose('');
    setFilterCategory('');
    setFilterMinPrice('');
    setFilterMaxPrice('');
    setFilterMinBeds('');
    setFilterMinBaths('');
    setFilterFurnished('');
    setFilterMinSize('');
    setFilterAgentId('');
    setFilterSort('newest');
    setPage(1);
  };

  const openCityPage = (slug: string) => {
    setSelectedCitySlug(slug);
    setFilterCity(slug);
    setFilterDistrict('');
    setPage(1);
    setView('city');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openPropertyDetails = (id: string) => {
    setSelectedPropertyId(id);
    setView('details');
  };

  const handleNavClick = (target: string) => {
    setMobileMenuOpen(false);
    if (target === 'home') {
      setView('home');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (target === 'listings') {
      setPage(1);
      setView('listings');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (target === 'cities') {
      setView('cities');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (target === 'agents') {
      setView('agents');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (target === 'map') {
      setView('map');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (target === 'contact') {
      setView('home');
      setTimeout(() => {
        document.getElementById('contact-section')?.scrollIntoView({ behavior: 'smooth' });
      }, 100);
    }
  };

  const handleGeneralContactSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!contactName.trim() || !contactPhone.trim() || !contactMessage.trim()) return;
    setContactSubmitting(true);
    try {
      await submitPublicInquiry({
        propertyTitle: 'General Website Contact',
        customerName: contactName.trim(),
        customerPhone: contactPhone.trim(),
        customerEmail: contactEmail.trim(),
        message: contactMessage.trim(),
      });
      setContactSent(true);
      setContactName('');
      setContactPhone('');
      setContactEmail('');
      setContactMessage('');
    } finally {
      setContactSubmitting(false);
    }
  };

  const t = UI_TEXT[lang];
  const primaryColor = settings?.primaryColor || '#0B1D3A';
  const accentColor = settings?.accentColor || '#C9A227';

  const popularCities = useMemo(() => {
    if (!settings?.popularCitySlugs?.length) return cities.slice(0, 6);
    const set = new Set(settings.popularCitySlugs);
    const matched = cities.filter((c) => set.has(c.slug));
    return matched.length > 0 ? matched : cities.slice(0, 6);
  }, [cities, settings]);

  const activeCityObj = useMemo(() => cities.find((c) => c.slug === selectedCitySlug) || null, [cities, selectedCitySlug]);

  const favoriteProperties = useMemo(() => {
    const allKnown = [...featured, ...latest, ...rentProps, ...saleProps, ...searchResults];
    const map = new Map<string, Property>();
    for (const p of allKnown) {
      if (favorites.includes(p.id)) map.set(p.id, p);
    }
    return Array.from(map.values());
  }, [favorites, featured, latest, rentProps, saleProps, searchResults]);

  if (loadingBoot && !settings) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8F9FB]">
        <div className="text-center">
          <div className="mx-auto h-10 w-10 animate-spin rounded-full border-4 border-[#0B1D3A] border-t-[#C9A227]" />
          <p className="mt-4 text-sm font-medium text-[#0B1D3A]">FARSAMO REAL ESTATE...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F8F9FB] text-[#0B1D3A] flex flex-col">
      {/* Slim Demo / Announcement Banner */}
      {settings?.bannerVisible && (
        <div className="border-b border-[#C9A227]/30 bg-[#071327] px-4 py-2 text-center text-xs text-slate-200">
          {lang === 'so' ? settings.bannerTextSo : settings.bannerTextEn}
        </div>
      )}

      {/* Top Navigation Bar — 3-Zone Contract */}
      <header className="sticky top-0 z-40 border-b border-slate-200/90 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-4 py-3.5 sm:px-6">
          {/* Zone 1: Single-line Brand */}
          <button
            type="button"
            onClick={() => handleNavClick('home')}
            className="text-left focus-visible:outline-none cursor-pointer"
          >
            <BrandLogo
              siteName={settings?.siteName || 'FARSAMO REAL ESTATE'}
              logoUrl={settings?.logoUrl}
              primaryColor={primaryColor}
              accentColor={accentColor}
            />
          </button>

          {/* Zone 2: Concise single-line navigation links */}
          <nav className="hidden lg:flex items-center gap-6 text-sm font-medium text-slate-600">
            {(settings?.navItems || [])
              .filter((item) => item.visible)
              .slice(0, 5)
              .map((item) => {
                const isActive =
                  (item.target === 'home' && view === 'home') ||
                  (item.target === 'listings' && view === 'listings') ||
                  (item.target === 'cities' && (view === 'cities' || view === 'city')) ||
                  (item.target === 'agents' && view === 'agents') ||
                  (item.target === 'map' && view === 'map');
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavClick(item.target)}
                    className={`whitespace-nowrap shrink-0 pb-0.5 transition-colors cursor-pointer ${
                      isActive
                        ? 'border-b-2 border-[#C9A227] font-semibold text-[#0B1D3A]'
                        : 'hover:text-[#0B1D3A]'
                    }`}
                  >
                    {lang === 'so' ? item.labelSo : item.labelEn}
                  </button>
                );
              })}
          </nav>

          {/* Zone 3: Primary CTA + mobile menu trigger */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => handleNavClick('listings')}
              className="hidden sm:inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              style={{ backgroundColor: primaryColor }}
            >
              <span>{t.browseAll}</span>
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle Menu"
              className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-[#0B1D3A] lg:hidden cursor-pointer"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="border-t border-slate-200 bg-white px-4 py-4 lg:hidden">
            <div className="flex flex-col space-y-2">
              {(settings?.navItems || [])
                .filter((i) => i.visible)
                .map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavClick(item.target)}
                    className="rounded-lg px-3 py-2.5 text-left text-sm font-medium text-[#0B1D3A] hover:bg-slate-50 cursor-pointer"
                  >
                    {lang === 'so' ? item.labelSo : item.labelEn}
                  </button>
                ))}
              <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setLang(lang === 'so' ? 'en' : 'so');
                    setMobileMenuOpen(false);
                  }}
                  className="flex-1 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-[#0B1D3A] cursor-pointer"
                >
                  {lang === 'so' ? 'English' : 'Af-Soomaali'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setView('favorites');
                  }}
                  className="flex-1 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-[#0B1D3A] cursor-pointer"
                >
                  {t.savedFavorites} ({favorites.length})
                </button>
              </div>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onOpenAdmin();
                }}
                className="rounded-lg bg-[#0B1D3A] px-3 py-2.5 text-xs font-semibold text-white cursor-pointer"
              >
                {t.adminOffice}
              </button>
            </div>
          </div>
        )}
      </header>

      {/* Secondary Utility Strip (Language, Saved Favorites, Admin Office) */}
      <div className="border-b border-slate-200/70 bg-slate-100/80">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-2 text-xs sm:px-6">
          <div className="flex items-center gap-3 text-slate-600">
            <span>{lang === 'so' ? settings?.taglineSo : settings?.taglineEn}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-num font-semibold text-[#0B1D3A]">
              {totalActiveCount.toLocaleString()} {t.propertiesAvailable}
            </span>
          </div>
          <div className="flex items-center gap-3">
            <div className="inline-flex rounded-md border border-slate-200 bg-white p-0.5">
              <button
                type="button"
                onClick={() => setLang('so')}
                className={`rounded px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                  lang === 'so' ? 'bg-[#0B1D3A] text-white' : 'text-slate-600 hover:text-[#0B1D3A]'
                }`}
              >
                Soomaali
              </button>
              <button
                type="button"
                onClick={() => setLang('en')}
                className={`rounded px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                  lang === 'en' ? 'bg-[#0B1D3A] text-white' : 'text-slate-600 hover:text-[#0B1D3A]'
                }`}
              >
                English
              </button>
            </div>
            <button
              type="button"
              onClick={() => setView('favorites')}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 font-medium text-[#0B1D3A] hover:bg-slate-50 cursor-pointer"
            >
              <Heart className="h-3.5 w-3.5 text-[#C9A227]" />
              <span className="tabular-nums">
                {t.savedFavorites} ({favorites.length})
              </span>
            </button>
            <button
              type="button"
              onClick={onOpenAdmin}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#0B1D3A]/20 bg-white px-2.5 py-1.5 font-semibold text-[#0B1D3A] hover:bg-[#0B1D3A] hover:text-white transition-colors cursor-pointer"
            >
              <Lock className="h-3.5 w-3.5 text-[#C9A227]" />
              <span>{t.adminOffice}</span>
            </button>
          </div>
        </div>
      </div>

      {/* MAIN VIEW SWITCHER */}
      <main className="flex-1">
        {view === 'details' && selectedPropertyId && (
          <PropertyDetailsView
            propertyId={selectedPropertyId}
            lang={lang}
            favorites={favorites}
            onToggleFavorite={toggleFavorite}
            onBack={() => setView('listings')}
            onSelectProperty={openPropertyDetails}
            onContactAgent={(p) => setInquiryProperty(p)}
            onShare={handleShare}
          />
        )}

        {view === 'home' && (
          <>
            {/* HERO SECTION */}
            <section className="relative overflow-hidden bg-[#0B1D3A]">
              <img
                src={resolveAssetUrl(settings?.heroImageUrl || '/src/assets/images/hero_somalia_villa_1796972413943.jpg')}
                alt="FARSAMO REAL ESTATE Somalia"
                referrerPolicy="no-referrer"
                className="absolute inset-0 h-full w-full object-cover opacity-55"
              />
              <div className="absolute inset-0 bg-gradient-to-r from-[#071327]/95 via-[#0B1D3A]/80 to-[#0B1D3A]/45" />

              <div className="relative mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:py-24">
                <div className="max-w-3xl">
                  <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#E6CF83]">
                    {settings?.siteName} · 25 {lang === 'so' ? 'Magaalo oo Soomaaliya ah' : 'Somali Cities'}
                  </p>
                  <h1 className="mt-3 font-display text-4xl font-bold leading-tight text-white sm:text-5xl lg:text-6xl text-balance">
                    {lang === 'so' ? settings?.heroTitleSo : settings?.heroTitleEn}
                  </h1>
                  <p className="mt-4 max-w-2xl text-base leading-relaxed text-slate-200 sm:text-lg">
                    {lang === 'so' ? settings?.heroSubtitleSo : settings?.heroSubtitleEn}
                  </p>
                </div>

                {/* Integrated Property Search Engine Card */}
                <div className="mt-10 rounded-2xl border border-white/15 bg-white p-4 shadow-2xl sm:p-5">
                  <div className="grid gap-3 md:grid-cols-6">
                    <div className="md:col-span-2">
                      <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                        {lang === 'so' ? 'Magaalada' : 'City'}
                      </label>
                      <select
                        value={filterCity}
                        onChange={(e) => {
                          setFilterCity(e.target.value);
                          setFilterDistrict('');
                        }}
                        className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-medium text-[#0B1D3A] focus:border-[#0B1D3A] focus:outline-none"
                      >
                        <option value="">{t.allCities}</option>
                        {cities.map((c) => (
                          <option key={c.id} value={c.slug}>
                            {lang === 'so' ? `${c.nameSo} (${c.name})` : c.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                        {lang === 'so' ? 'Xaafadda' : 'District'}
                      </label>
                      <select
                        value={filterDistrict}
                        onChange={(e) => setFilterDistrict(e.target.value)}
                        disabled={!filterCity}
                        className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-medium text-[#0B1D3A] disabled:opacity-50 focus:border-[#0B1D3A] focus:outline-none"
                      >
                        <option value="">{t.allDistricts}</option>
                        {availableDistricts.map((d) => (
                          <option key={d} value={d}>
                            {d}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                        {lang === 'so' ? 'Ujeedada' : 'Purpose'}
                      </label>
                      <select
                        value={filterPurpose}
                        onChange={(e) => setFilterPurpose(e.target.value as '' | 'rent' | 'sale')}
                        className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-medium text-[#0B1D3A] focus:border-[#0B1D3A] focus:outline-none"
                      >
                        <option value="">{t.allPurposes}</option>
                        <option value="rent">{t.forRent}</option>
                        <option value="sale">{t.forSale}</option>
                      </select>
                    </div>

                    <div>
                      <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                        {lang === 'so' ? 'Nooca Guriga' : 'Property Type'}
                      </label>
                      <select
                        value={filterCategory}
                        onChange={(e) => setFilterCategory(e.target.value)}
                        className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-medium text-[#0B1D3A] focus:border-[#0B1D3A] focus:outline-none"
                      >
                        <option value="">{t.allTypes}</option>
                        {categories.map((cat) => (
                          <option key={cat} value={cat}>
                            {CATEGORY_LABELS[cat]?.[lang] || cat}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="flex flex-col justify-end">
                      <button
                        type="button"
                        onClick={() => {
                          setPage(1);
                          setView('listings');
                        }}
                        className="inline-flex h-[42px] w-full items-center justify-center gap-2 rounded-lg px-4 text-sm font-bold text-[#0B1D3A] transition-colors cursor-pointer"
                        style={{ backgroundColor: accentColor }}
                      >
                        <Search className="h-4 w-4" />
                        <span>{t.searchBtn}</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* FEATURED PROPERTIES */}
            <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
              <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
                <div>
                  <h2 className="font-display text-3xl font-bold text-[#0B1D3A]">{t.featuredTitle}</h2>
                  <p className="mt-1.5 max-w-2xl text-sm text-slate-600">{t.featuredSub}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setView('listings')}
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0B1D3A] hover:text-[#C9A227] cursor-pointer"
                >
                  <span>{t.browseAll}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
              <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
                {featured.slice(0, 4).map((prop) => (
                  <PropertyCard
                    key={prop.id}
                    property={prop}
                    lang={lang}
                    isFavorite={favorites.includes(prop.id)}
                    onToggleFavorite={toggleFavorite}
                    onViewDetails={openPropertyDetails}
                    onContactAgent={(p) => setInquiryProperty(p)}
                    onShare={handleShare}
                  />
                ))}
              </div>
            </section>

            {/* RENT / SALE / LATEST INTERACTIVE SHOWCASE */}
            <section className="border-y border-slate-200 bg-white py-14">
              <div className="mx-auto max-w-7xl px-4 sm:px-6">
                <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <h2 className="font-display text-3xl font-bold text-[#0B1D3A]">
                      {homeTab === 'rent' ? t.forRentTitle : homeTab === 'sale' ? t.forSaleTitle : t.latestTitle}
                    </h2>
                    <p className="mt-1 text-sm text-slate-600">
                      {homeTab === 'rent' ? t.forRentSub : homeTab === 'sale' ? t.forSaleSub : t.latestSub}
                    </p>
                  </div>
                  <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-1">
                    <button
                      type="button"
                      onClick={() => setHomeTab('rent')}
                      className={`rounded-md px-4 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                        homeTab === 'rent' ? 'bg-[#0B1D3A] text-white' : 'text-slate-600 hover:text-[#0B1D3A]'
                      }`}
                    >
                      {t.forRent}
                    </button>
                    <button
                      type="button"
                      onClick={() => setHomeTab('sale')}
                      className={`rounded-md px-4 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                        homeTab === 'sale' ? 'bg-[#0B1D3A] text-white' : 'text-slate-600 hover:text-[#0B1D3A]'
                      }`}
                    >
                      {t.forSale}
                    </button>
                    <button
                      type="button"
                      onClick={() => setHomeTab('latest')}
                      className={`rounded-md px-4 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                        homeTab === 'latest' ? 'bg-[#0B1D3A] text-white' : 'text-slate-600 hover:text-[#0B1D3A]'
                      }`}
                    >
                      {t.latestTitle}
                    </button>
                  </div>
                </div>

                <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                  {(homeTab === 'rent' ? rentProps : homeTab === 'sale' ? saleProps : latest).map((prop) => (
                    <PropertyCard
                      key={prop.id}
                      property={prop}
                      lang={lang}
                      isFavorite={favorites.includes(prop.id)}
                      onToggleFavorite={toggleFavorite}
                      onViewDetails={openPropertyDetails}
                      onContactAgent={(p) => setInquiryProperty(p)}
                      onShare={handleShare}
                    />
                  ))}
                </div>
              </div>
            </section>

            {/* POPULAR CITIES & 25-CITY NETWORK */}
            <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
              <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
                <div>
                  <h2 className="font-display text-3xl font-bold text-[#0B1D3A]">{t.popularCitiesTitle}</h2>
                  <p className="mt-1 text-sm text-slate-600">{t.popularCitiesSub}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setView('cities')}
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0B1D3A] hover:text-[#C9A227] cursor-pointer"
                >
                  <span>{t.allCitiesTitle}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>

              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {popularCities.map((city) => (
                  <button
                    key={city.id}
                    type="button"
                    onClick={() => openCityPage(city.slug)}
                    className="group relative flex h-56 flex-col justify-end overflow-hidden rounded-xl border border-slate-200 bg-[#0B1D3A] p-5 text-left cursor-pointer"
                  >
                    <img
                      src={resolveAssetUrl(city.imageUrl)}
                      alt={city.name}
                      referrerPolicy="no-referrer"
                      className="absolute inset-0 h-full w-full object-cover opacity-70 transition-transform duration-300 group-hover:scale-105"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#071327]/95 via-[#071327]/45 to-transparent" />
                    <div className="relative z-10">
                      <p className="text-xs font-medium text-[#E6CF83]">{city.region}</p>
                      <h3 className="font-display text-2xl font-bold text-white">
                        {lang === 'so' ? city.nameSo : city.name}
                      </h3>
                      <p className="mt-1 text-xs text-slate-200 tabular-nums">
                        {city.counts.rent} {t.forRent} · {city.counts.sale} {t.forSale}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            </section>

            {/* SOMALIA INTERACTIVE MAP PREVIEW */}
            <section className="border-y border-slate-200 bg-white py-14">
              <div className="mx-auto max-w-7xl px-4 sm:px-6">
                <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
                  <div>
                    <h2 className="font-display text-3xl font-bold text-[#0B1D3A]">{t.somaliaMapTitle}</h2>
                    <p className="mt-1 text-sm text-slate-600">{t.somaliaMapSub}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setView('map')}
                    className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0B1D3A] hover:text-[#C9A227] cursor-pointer"
                  >
                    <span>{lang === 'so' ? 'Fur Khariidadda Buuxda' : 'Open Full Map Explorer'}</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
                <SomaliaMap
                  properties={[...featured, ...rentProps, ...saleProps]}
                  heightClass="h-[420px]"
                  onSelectProperty={openPropertyDetails}
                  lang={lang}
                />
              </div>
            </section>

            {/* OUR AGENTS */}
            <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
              <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
                <div>
                  <h2 className="font-display text-3xl font-bold text-[#0B1D3A]">{t.agentsTitle}</h2>
                  <p className="mt-1 text-sm text-slate-600">{t.agentsSub}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setView('agents')}
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0B1D3A] hover:text-[#C9A227] cursor-pointer"
                >
                  <span>{t.viewAllCity}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
              <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
                {agents.slice(0, 4).map((agent) => (
                  <div key={agent.id} className="rounded-xl border border-slate-200 bg-white p-5">
                    <div className="flex items-center gap-3.5">
                      <img
                        src={resolveAssetUrl(agent.photoUrl)}
                        alt={agent.name}
                        referrerPolicy="no-referrer"
                        className="h-14 w-14 rounded-full object-cover border border-[#C9A227]/40"
                      />
                      <div className="min-w-0">
                        <h3 className="truncate text-sm font-bold text-[#0B1D3A]">{agent.name}</h3>
                        <p className="truncate text-xs text-slate-500">{lang === 'so' ? agent.roleSo : agent.roleEn}</p>
                        <p className="text-xs font-semibold text-[#C9A227]">{agent.city}</p>
                      </div>
                    </div>
                    <p className="mt-3 line-clamp-2 text-xs leading-relaxed text-slate-600">
                      {lang === 'so' ? agent.bioSo : agent.bioEn}
                    </p>
                    <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs">
                      <span className="font-mono-num text-slate-500">{agent.propertyCount} listings</span>
                      <div className="flex items-center gap-2">
                        <a
                          href={`https://wa.me/${agent.whatsapp}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-semibold text-emerald-700 hover:underline"
                        >
                          WhatsApp
                        </a>
                        <button
                          type="button"
                          onClick={() => {
                            setFilterAgentId(agent.id);
                            setPage(1);
                            setView('listings');
                          }}
                          className="font-semibold text-[#0B1D3A] hover:text-[#C9A227] cursor-pointer"
                        >
                          {lang === 'so' ? 'Guryaha' : 'Listings'}
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* WHY CHOOSE FARSAMO REAL ESTATE */}
            <section className="bg-[#0B1D3A] py-16 text-white">
              <div className="mx-auto max-w-7xl px-4 sm:px-6">
                <h2 className="font-display text-3xl font-bold text-white text-balance">
                  {lang === 'so' ? settings?.whyChooseTitleSo : settings?.whyChooseTitleEn}
                </h2>
                <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
                  {[
                    {
                      num: '01.',
                      title: lang === 'so' ? '25 Magaalo oo Soomaaliya ah' : '25 Somali Cities Covered',
                      desc:
                        lang === 'so'
                          ? 'Shabakad qaran oo ka hawl-gasha Muqdisho, Hargeysa, Garoowe, Boosaaso, Kismaayo, iyo dhammaan gobollada.'
                          : 'Unified national coverage spanning Mogadishu, Hargeisa, Garowe, Bosaso, Kismayo, and regional hubs.',
                      icon: Globe,
                    },
                    {
                      num: '02.',
                      title: lang === 'so' ? 'Hanti La Xaqiijiyay & Hufnaan' : 'Transparent Verification',
                      desc:
                        lang === 'so'
                          ? 'Kala saarista hufan ee xogta tusaalaha iyo hantida rasmiga ah ee dukumeentigeeda la hubiyay.'
                          : 'Clear distinction between sample catalogue entries and administrator-verified real estate titles.',
                      icon: ShieldCheck,
                    },
                    {
                      num: '03.',
                      title: lang === 'so' ? 'La-taliyayaal Maxalli ah' : 'Dedicated Local Advisors',
                      desc:
                        lang === 'so'
                          ? 'Wakiilo khibrad leh oo si toos ah WhatsApp iyo taleefan kuugu haga booqashada iyo heshiiska.'
                          : 'Seasoned Somali advisors guiding inspections, negotiations, and diaspora investments.',
                      icon: Users,
                    },
                    {
                      num: '04.',
                      title: lang === 'so' ? 'Qiimeyn Sax ah (USD)' : 'Clear USD Valuation',
                      desc:
                        lang === 'so'
                          ? 'Qiimo cad oo Doollarka Maraykanka ah, khariidad sax ah, iyo macluumaad dhameystiran.'
                          : 'Consistent USD pricing, coordinate-verified mapping, and full specification breakdowns.',
                      icon: Award,
                    },
                  ].map((item) => (
                    <div key={item.num} className="rounded-xl border border-white/10 bg-white/5 p-6">
                      <div className="flex items-center justify-between">
                        <span className="font-mono-num text-sm font-bold text-[#E6CF83]">{item.num}</span>
                        <item.icon className="h-5 w-5 text-[#E6CF83]" />
                      </div>
                      <h3 className="mt-4 text-lg font-semibold text-white">{item.title}</h3>
                      <p className="mt-2 text-sm leading-relaxed text-slate-300">{item.desc}</p>
                    </div>
                  ))}
                </div>
              </div>
            </section>

            {/* TESTIMONIALS & CONTACT */}
            <section id="contact-section" className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
              <div className="grid gap-10 lg:grid-cols-2">
                <div>
                  <h2 className="font-display text-3xl font-bold text-[#0B1D3A]">{t.testimonialsTitle}</h2>
                  <div className="mt-6 space-y-4">
                    {testimonials.map((item) => (
                      <div key={item.id} className="rounded-xl border border-slate-200 bg-white p-5">
                        <div className="mb-2 flex items-center gap-1 text-[#C9A227]">
                          {Array.from({ length: item.rating }).map((_, idx) => (
                            <Star key={idx} className="h-4 w-4 fill-current" />
                          ))}
                        </div>
                        <p className="text-sm leading-relaxed text-slate-700">
                          “{lang === 'so' ? item.quoteSo : item.quoteEn}”
                        </p>
                        <div className="mt-3 text-xs text-slate-500">
                          <span className="font-semibold text-[#0B1D3A]">{item.name}</span>
                          <span aria-hidden="true"> · </span>
                          <span>{lang === 'so' ? item.roleSo : item.roleEn}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8">
                  <h2 className="font-display text-3xl font-bold text-[#0B1D3A]">{t.contactTitle}</h2>
                  <p className="mt-1.5 text-sm text-slate-600">{t.contactSub}</p>

                  <div className="mt-5 grid gap-3 sm:grid-cols-2 text-xs">
                    <a
                      href={`tel:${settings?.contactPhone}`}
                      className="flex items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-50 p-3 font-medium text-[#0B1D3A] hover:bg-slate-100"
                    >
                      <Phone className="h-4 w-4 text-[#C9A227]" />
                      <span>{settings?.contactPhone}</span>
                    </a>
                    <a
                      href={`https://wa.me/${settings?.whatsappNumber}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50 p-3 font-medium text-emerald-900 hover:bg-emerald-100"
                    >
                      <MessageCircle className="h-4 w-4 text-emerald-700" />
                      <span>WhatsApp: +{settings?.whatsappNumber}</span>
                    </a>
                  </div>

                  {contactSent ? (
                    <div className="mt-6 rounded-xl border border-emerald-200 bg-emerald-50 p-6 text-center">
                      <CheckCircle2 className="mx-auto mb-2 h-8 w-8 text-emerald-600" />
                      <p className="text-sm font-medium text-emerald-900">{t.inquirySent}</p>
                    </div>
                  ) : (
                    <form onSubmit={handleGeneralContactSubmit} className="mt-6 space-y-3">
                      <input
                        type="text"
                        required
                        placeholder={t.yourName}
                        value={contactName}
                        onChange={(e) => setContactName(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#0B1D3A] focus:outline-none"
                      />
                      <div className="grid gap-3 sm:grid-cols-2">
                        <input
                          type="tel"
                          required
                          placeholder={t.yourPhone}
                          value={contactPhone}
                          onChange={(e) => setContactPhone(e.target.value)}
                          className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#0B1D3A] focus:outline-none"
                        />
                        <input
                          type="email"
                          placeholder={t.yourEmail}
                          value={contactEmail}
                          onChange={(e) => setContactEmail(e.target.value)}
                          className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#0B1D3A] focus:outline-none"
                        />
                      </div>
                      <textarea
                        rows={4}
                        required
                        placeholder={t.yourMessage}
                        value={contactMessage}
                        onChange={(e) => setContactMessage(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#0B1D3A] focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={contactSubmitting}
                        className="w-full rounded-lg bg-[#0B1D3A] px-5 py-3 text-sm font-bold text-white hover:bg-[#143263] cursor-pointer"
                      >
                        {contactSubmitting ? '...' : t.sendInquiry}
                      </button>
                    </form>
                  )}
                </div>
              </div>
            </section>
          </>
        )}

        {/* LISTINGS / CITY PROPERTY PAGE */}
        {(view === 'listings' || view === 'city') && (
          <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
            {view === 'city' && activeCityObj && (
              <div className="mb-8 overflow-hidden rounded-2xl bg-[#0B1D3A] p-6 text-white sm:p-8">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-widest text-[#E6CF83]">
                      {activeCityObj.region} · Somalia
                    </p>
                    <h1 className="mt-1 font-display text-3xl font-bold sm:text-4xl">
                      {lang === 'so' ? activeCityObj.nameSo : activeCityObj.name}
                    </h1>
                    <p className="mt-2 max-w-2xl text-sm text-slate-200">
                      {lang === 'so' ? activeCityObj.descriptionSo : activeCityObj.descriptionEn}
                    </p>
                  </div>
                  <div className="flex gap-4 text-center">
                    <div className="rounded-xl bg-white/10 px-4 py-2.5">
                      <p className="font-mono-num text-xl font-bold text-[#E6CF83]">{activeCityObj.counts.rent}</p>
                      <p className="text-[11px] text-slate-200">{t.forRent}</p>
                    </div>
                    <div className="rounded-xl bg-white/10 px-4 py-2.5">
                      <p className="font-mono-num text-xl font-bold text-[#E6CF83]">{activeCityObj.counts.sale}</p>
                      <p className="text-[11px] text-slate-200">{t.forSale}</p>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Full Multi-Filter Bar */}
            <div className="mb-8 rounded-2xl border border-slate-200 bg-white p-5">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-sm font-bold text-[#0B1D3A]">
                  <SlidersHorizontal className="h-4 w-4 text-[#C9A227]" />
                  <span>{lang === 'so' ? 'Shaandhada Guryaha' : 'Search & Filter Properties'}</span>
                  <span className="font-mono-num text-xs font-normal text-slate-500">({searchTotal})</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    resetFilters();
                    if (view === 'city') setView('listings');
                  }}
                  className="text-xs font-semibold text-slate-600 hover:text-[#0B1D3A] cursor-pointer"
                >
                  {t.resetBtn}
                </button>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-6">
                <input
                  type="text"
                  placeholder={t.searchPlaceholder}
                  value={filterQ}
                  onChange={(e) => {
                    setFilterQ(e.target.value);
                    setPage(1);
                  }}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-xs sm:col-span-2"
                />
                <select
                  value={view === 'city' ? selectedCitySlug : filterCity}
                  onChange={(e) => {
                    const val = e.target.value;
                    setFilterCity(val);
                    setSelectedCitySlug(val);
                    setFilterDistrict('');
                    setPage(1);
                    if (!val && view === 'city') setView('listings');
                  }}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
                >
                  <option value="">{t.allCities}</option>
                  {cities.map((c) => (
                    <option key={c.id} value={c.slug}>
                      {lang === 'so' ? c.nameSo : c.name}
                    </option>
                  ))}
                </select>
                <select
                  value={filterDistrict}
                  onChange={(e) => {
                    setFilterDistrict(e.target.value);
                    setPage(1);
                  }}
                  disabled={availableDistricts.length === 0}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-xs disabled:opacity-50"
                >
                  <option value="">{t.allDistricts}</option>
                  {availableDistricts.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
                <select
                  value={filterPurpose}
                  onChange={(e) => {
                    setFilterPurpose(e.target.value as '' | 'rent' | 'sale');
                    setPage(1);
                  }}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
                >
                  <option value="">{t.allPurposes}</option>
                  <option value="rent">{t.forRent}</option>
                  <option value="sale">{t.forSale}</option>
                </select>
                <select
                  value={filterCategory}
                  onChange={(e) => {
                    setFilterCategory(e.target.value);
                    setPage(1);
                  }}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
                >
                  <option value="">{t.allTypes}</option>
                  {categories.map((cat) => (
                    <option key={cat} value={cat}>
                      {CATEGORY_LABELS[cat]?.[lang] || cat}
                    </option>
                  ))}
                </select>

                <input
                  type="number"
                  min={0}
                  placeholder={t.minPrice}
                  value={filterMinPrice}
                  onChange={(e) => {
                    setFilterMinPrice(e.target.value);
                    setPage(1);
                  }}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
                <input
                  type="number"
                  min={0}
                  placeholder={t.maxPrice}
                  value={filterMaxPrice}
                  onChange={(e) => {
                    setFilterMaxPrice(e.target.value);
                    setPage(1);
                  }}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
                <select
                  value={filterMinBeds}
                  onChange={(e) => {
                    setFilterMinBeds(e.target.value);
                    setPage(1);
                  }}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
                >
                  <option value="">{t.bedrooms}: {t.any}</option>
                  {[1, 2, 3, 4, 5, 6].map((n) => (
                    <option key={n} value={String(n)}>
                      {n}+ {t.bedrooms}
                    </option>
                  ))}
                </select>
                <select
                  value={filterMinBaths}
                  onChange={(e) => {
                    setFilterMinBaths(e.target.value);
                    setPage(1);
                  }}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
                >
                  <option value="">{t.bathrooms}: {t.any}</option>
                  {[1, 2, 3, 4, 5].map((n) => (
                    <option key={n} value={String(n)}>
                      {n}+ {t.bathrooms}
                    </option>
                  ))}
                </select>
                <select
                  value={filterFurnished}
                  onChange={(e) => {
                    setFilterFurnished(e.target.value);
                    setPage(1);
                  }}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
                >
                  <option value="">{t.furnishing}: {t.any}</option>
                  <option value="true">{t.furnished}</option>
                  <option value="false">{t.unfurnished}</option>
                </select>
                <input
                  type="number"
                  min={0}
                  placeholder={t.minSize}
                  value={filterMinSize}
                  onChange={(e) => {
                    setFilterMinSize(e.target.value);
                    setPage(1);
                  }}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 text-xs">
                <div className="text-slate-500">
                  {lang === 'so'
                    ? `Muujinaya ${searchResults.length} ka mid ah ${searchTotal} hanti`
                    : `Showing ${searchResults.length} of ${searchTotal} properties`}
                </div>
                <select
                  value={filterSort}
                  onChange={(e) => setFilterSort(e.target.value)}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium"
                >
                  <option value="newest">{lang === 'so' ? 'Ugu Cusub' : 'Newest First'}</option>
                  <option value="price_asc">{lang === 'so' ? 'Qiimaha: Yar ilaa Weyn' : 'Price: Low to High'}</option>
                  <option value="price_desc">{lang === 'so' ? 'Qiimaha: Weyn ilaa Yar' : 'Price: High to Low'}</option>
                  <option value="views">{lang === 'so' ? 'Ugu Daawashada Badan' : 'Most Viewed'}</option>
                </select>
              </div>
            </div>

            {searchLoading ? (
              <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <div key={n} className="h-96 animate-pulse rounded-xl bg-slate-200" />
                ))}
              </div>
            ) : searchResults.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center">
                <Building2 className="mx-auto h-10 w-10 text-slate-300" />
                <p className="mt-3 text-base font-semibold text-[#0B1D3A]">
                  {lang === 'so' ? 'Wax guri ah laguma helin shaandhadan.' : 'No properties matched your selected filters.'}
                </p>
                <button
                  type="button"
                  onClick={resetFilters}
                  className="mt-4 rounded-lg bg-[#0B1D3A] px-5 py-2 text-xs font-semibold text-white cursor-pointer"
                >
                  {t.resetBtn}
                </button>
              </div>
            ) : (
              <>
                <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                  {searchResults.map((prop) => (
                    <PropertyCard
                      key={prop.id}
                      property={prop}
                      lang={lang}
                      isFavorite={favorites.includes(prop.id)}
                      onToggleFavorite={toggleFavorite}
                      onViewDetails={openPropertyDetails}
                      onContactAgent={(p) => setInquiryProperty(p)}
                      onShare={handleShare}
                    />
                  ))}
                </div>

                {/* Pagination */}
                {searchTotalPages > 1 && (
                  <div className="mt-10 flex items-center justify-center gap-3">
                    <button
                      type="button"
                      disabled={page <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold disabled:opacity-40 cursor-pointer"
                    >
                      <ChevronLeft className="h-4 w-4" />
                      <span>Prev</span>
                    </button>
                    <span className="font-mono-num text-xs font-semibold text-[#0B1D3A]">
                      {page} / {searchTotalPages}
                    </span>
                    <button
                      type="button"
                      disabled={page >= searchTotalPages}
                      onClick={() => setPage((p) => Math.min(searchTotalPages, p + 1))}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold disabled:opacity-40 cursor-pointer"
                    >
                      <span>Next</span>
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* ALL 25 CITIES DIRECTORY */}
        {view === 'cities' && (
          <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
            <h1 className="font-display text-4xl font-bold text-[#0B1D3A]">{t.allCitiesTitle}</h1>
            <p className="mt-2 text-sm text-slate-600">{t.popularCitiesSub}</p>
            <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {cities.map((city) => (
                <div
                  key={city.id}
                  onClick={() => openCityPage(city.slug)}
                  className="group cursor-pointer overflow-hidden rounded-xl border border-slate-200 bg-white transition-all hover:-translate-y-0.5 hover:shadow-md"
                >
                  <div className="relative h-40 overflow-hidden bg-[#0B1D3A]">
                    <img
                      src={resolveAssetUrl(city.imageUrl)}
                      alt={city.name}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover opacity-80 transition-transform duration-300 group-hover:scale-105"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#071327]/90 via-transparent to-transparent" />
                    <div className="absolute bottom-3 left-4 right-4 text-white">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-[#E6CF83]">{city.region}</p>
                      <h3 className="font-display text-2xl font-bold">
                        {lang === 'so' ? city.nameSo : city.name}
                      </h3>
                    </div>
                  </div>
                  <div className="p-4">
                    <p className="line-clamp-2 text-xs text-slate-600">
                      {lang === 'so' ? city.descriptionSo : city.descriptionEn}
                    </p>
                    <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3 text-xs font-semibold">
                      <span className="font-mono-num text-[#0B1D3A]">
                        {city.counts.rent} {t.forRent} · {city.counts.sale} {t.forSale}
                      </span>
                      <span className="text-[#C9A227]">{t.viewAllCity} →</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* AGENTS DIRECTORY */}
        {view === 'agents' && (
          <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
            <h1 className="font-display text-4xl font-bold text-[#0B1D3A]">{t.agentsTitle}</h1>
            <p className="mt-2 text-sm text-slate-600">{t.agentsSub}</p>
            <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {agents.map((agent) => (
                <div key={agent.id} className="flex flex-col rounded-2xl border border-slate-200 bg-white p-6">
                  <div className="flex items-center gap-4">
                    <img
                      src={resolveAssetUrl(agent.photoUrl)}
                      alt={agent.name}
                      referrerPolicy="no-referrer"
                      className="h-20 w-20 rounded-full object-cover border-2 border-[#C9A227]"
                    />
                    <div>
                      <h3 className="text-lg font-bold text-[#0B1D3A]">{agent.name}</h3>
                      <p className="text-xs font-medium text-slate-500">{lang === 'so' ? agent.roleSo : agent.roleEn}</p>
                      <p className="mt-1 text-xs font-semibold text-[#C9A227]">
                        {agent.city} · {agent.experienceYears} yrs
                      </p>
                    </div>
                  </div>
                  <p className="mt-4 flex-1 text-sm leading-relaxed text-slate-600">
                    {lang === 'so' ? agent.bioSo : agent.bioEn}
                  </p>
                  <div className="mt-4 space-y-1.5 border-t border-slate-100 pt-4 text-xs text-slate-600">
                    <div className="flex items-center gap-2">
                      <Phone className="h-3.5 w-3.5 text-[#C9A227]" />
                      <span>{agent.phone}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Mail className="h-3.5 w-3.5 text-[#C9A227]" />
                      <span>{agent.email}</span>
                    </div>
                  </div>
                  <div className="mt-5 grid grid-cols-2 gap-2.5">
                    <a
                      href={`https://wa.me/${agent.whatsapp}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      <span>WhatsApp</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => {
                        setFilterAgentId(agent.id);
                        setPage(1);
                        setView('listings');
                      }}
                      className="rounded-lg bg-[#0B1D3A] px-3 py-2 text-xs font-semibold text-white hover:bg-[#143263] cursor-pointer"
                    >
                      {agent.propertyCount} {lang === 'so' ? 'Guryo' : 'Properties'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* INTERACTIVE MAP VIEW */}
        {view === 'map' && (
          <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
            <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
              <div>
                <h1 className="font-display text-3xl font-bold text-[#0B1D3A]">{t.somaliaMapTitle}</h1>
                <p className="mt-1 text-sm text-slate-600">{t.somaliaMapSub}</p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <select
                  value={filterCity}
                  onChange={(e) => setFilterCity(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium"
                >
                  <option value="">{t.allCities}</option>
                  {cities.map((c) => (
                    <option key={c.id} value={c.slug}>
                      {lang === 'so' ? c.nameSo : c.name}
                    </option>
                  ))}
                </select>
                <select
                  value={filterPurpose}
                  onChange={(e) => setFilterPurpose(e.target.value as '' | 'rent' | 'sale')}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium"
                >
                  <option value="">{t.allPurposes}</option>
                  <option value="rent">{t.forRent}</option>
                  <option value="sale">{t.forSale}</option>
                </select>
              </div>
            </div>
            <SomaliaMap
              properties={searchResults}
              center={
                filterCity
                  ? (() => {
                      const c = cities.find((city) => city.slug === filterCity);
                      return c ? ([c.lat, c.lng] as [number, number]) : [5.1521, 46.1996];
                    })()
                  : [5.1521, 46.1996]
              }
              zoom={filterCity ? 11 : 6}
              heightClass="h-[600px]"
              onSelectProperty={openPropertyDetails}
              lang={lang}
            />
          </div>
        )}

        {/* FAVORITES VIEW */}
        {view === 'favorites' && (
          <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
            <h1 className="font-display text-3xl font-bold text-[#0B1D3A]">
              {t.savedFavorites} ({favorites.length})
            </h1>
            {favoriteProperties.length === 0 ? (
              <div className="mt-8 rounded-2xl border border-slate-200 bg-white p-12 text-center">
                <Heart className="mx-auto h-10 w-10 text-slate-300" />
                <p className="mt-3 text-sm text-slate-600">
                  {lang === 'so' ? 'Wali ma aadan keydin wax guri ah.' : 'You have not saved any properties yet.'}
                </p>
                <button
                  type="button"
                  onClick={() => setView('listings')}
                  className="mt-4 rounded-lg bg-[#0B1D3A] px-5 py-2.5 text-xs font-semibold text-white cursor-pointer"
                >
                  {t.browseAll}
                </button>
              </div>
            ) : (
              <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {favoriteProperties.map((prop) => (
                  <PropertyCard
                    key={prop.id}
                    property={prop}
                    lang={lang}
                    isFavorite={favorites.includes(prop.id)}
                    onToggleFavorite={toggleFavorite}
                    onViewDetails={openPropertyDetails}
                    onContactAgent={(p) => setInquiryProperty(p)}
                    onShare={handleShare}
                  />
                ))}
              </div>
            )}
          </div>
        )}
      </main>

      {/* FOOTER */}
      <footer className="border-t border-slate-200 bg-[#071327] text-slate-300">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
          <div className="grid gap-10 md:grid-cols-4">
            <div className="md:col-span-2">
              <BrandLogo
                siteName={settings?.siteName || 'FARSAMO REAL ESTATE'}
                logoUrl={settings?.logoUrl}
                lightText
              />
              <p className="mt-3 max-w-md text-sm leading-relaxed text-slate-300">
                {lang === 'so' ? settings?.siteDescriptionSo : settings?.siteDescriptionEn}
              </p>
              <div className="mt-4 space-y-1.5 text-xs text-slate-400">
                <p className="flex items-center gap-2">
                  <MapPin className="h-3.5 w-3.5 text-[#E6CF83]" />
                  <span>{lang === 'so' ? settings?.officeAddressSo : settings?.officeAddressEn}</span>
                </p>
                <p className="flex items-center gap-2">
                  <Phone className="h-3.5 w-3.5 text-[#E6CF83]" />
                  <span>
                    {settings?.contactPhone} · {settings?.contactPhoneSecondary}
                  </span>
                </p>
                <p className="flex items-center gap-2">
                  <Mail className="h-3.5 w-3.5 text-[#E6CF83]" />
                  <span>{settings?.contactEmail}</span>
                </p>
              </div>
            </div>

            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-[#E6CF83]">
                {lang === 'so' ? 'Magaalooyinka' : 'Top Cities'}
              </h4>
              <ul className="mt-3 space-y-2 text-xs">
                {cities.slice(0, 6).map((c) => (
                  <li key={c.id}>
                    <button
                      type="button"
                      onClick={() => openCityPage(c.slug)}
                      className="hover:text-white cursor-pointer"
                    >
                      {lang === 'so' ? c.nameSo : c.name}
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-[#E6CF83]">
                {lang === 'so' ? 'Maamulka & Xiriirka' : 'Navigation'}
              </h4>
              <ul className="mt-3 space-y-2 text-xs">
                <li>
                  <button type="button" onClick={() => handleNavClick('listings')} className="hover:text-white cursor-pointer">
                    {t.browseAll}
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => handleNavClick('cities')} className="hover:text-white cursor-pointer">
                    {t.allCitiesTitle}
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => handleNavClick('agents')} className="hover:text-white cursor-pointer">
                    {t.agentsTitle}
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => handleNavClick('map')} className="hover:text-white cursor-pointer">
                    {t.somaliaMapTitle}
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={onOpenAdmin}
                    className="inline-flex items-center gap-1.5 font-semibold text-[#E6CF83] hover:underline cursor-pointer"
                  >
                    <Lock className="h-3 w-3" />
                    <span>{t.adminOffice}</span>
                  </button>
                </li>
              </ul>
            </div>
          </div>

          <div className="mt-10 border-t border-white/10 pt-6 text-xs text-slate-400">
            {lang === 'so' ? settings?.footerTextSo : settings?.footerTextEn}
          </div>
        </div>
      </footer>

      {toastMsg && (
        <div className="fixed bottom-5 right-5 z-50 rounded-lg bg-[#0B1D3A] px-4 py-2.5 text-xs font-semibold text-white shadow-lg">
          {toastMsg}
        </div>
      )}

      <InquiryModal property={inquiryProperty} lang={lang} onClose={() => setInquiryProperty(null)} />
    </div>
  );
};
