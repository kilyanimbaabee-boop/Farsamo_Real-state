import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Bath,
  BedDouble,
  Calendar,
  Car,
  Check,
  CheckCircle2,
  ChefHat,
  Heart,
  MapPin,
  Maximize2,
  MessageCircle,
  Phone,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Sofa,
} from 'lucide-react';
import type { Agent, Language, Property } from '../shared/types';
import { CATEGORY_LABELS, UI_TEXT, formatUsd } from '../lib/i18n';
import { SomaliaMap } from './SomaliaMap';
import { PropertyCard } from './PropertyCard';

interface PropertyDetailsViewProps {
  propertyId: string;
  lang: Language;
  favorites: string[];
  onToggleFavorite: (id: string) => void;
  onBack: () => void;
  onSelectProperty: (id: string) => void;
  onContactAgent: (property: Property) => void;
  onShare: (property: Property) => void;
}

export const PropertyDetailsView: React.FC<PropertyDetailsViewProps> = ({
  propertyId,
  lang,
  favorites,
  onToggleFavorite,
  onBack,
  onSelectProperty,
  onContactAgent,
  onShare,
}) => {
  const t = UI_TEXT[lang];
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [property, setProperty] = useState<Property | null>(null);
  const [agent, setAgent] = useState<Agent | null>(null);
  const [similar, setSimilar] = useState<Property[]>([]);
  const [activePhotoIndex, setActivePhotoIndex] = useState(0);

  const [inqName, setInqName] = useState('');
  const [inqPhone, setInqPhone] = useState('');
  const [inqEmail, setInqEmail] = useState('');
  const [inqMsg, setInqMsg] = useState('');
  const [inqSent, setInqSent] = useState(false);
  const [inqSending, setInqSending] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    setActivePhotoIndex(0);
    setInqSent(false);

    fetch(`/api/public/properties/${encodeURIComponent(propertyId)}`)
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Failed to load property');
        return data;
      })
      .then((data) => {
        if (!active) return;
        setProperty(data.property);
        setAgent(data.agent);
        setSimilar(data.similar || []);
        const title = lang === 'so' ? data.property.titleSo : data.property.titleEn;
        setInqMsg(
          lang === 'so'
            ? `Waxaan rabaa macluumaad dheeraad ah iyo booqasho ku saabsan: ${title}`
            : `I would like more details and a viewing appointment for: ${title}`,
        );
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load property');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    window.scrollTo({ top: 0, behavior: 'smooth' });
    return () => {
      active = false;
    };
  }, [propertyId, lang]);

  const handleInquirySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!property || !inqName.trim() || !inqPhone.trim() || !inqMsg.trim()) return;
    setInqSending(true);
    try {
      const res = await fetch('/api/public/inquiries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          propertyId: property.id,
          propertyTitle: lang === 'so' ? property.titleSo : property.titleEn,
          customerName: inqName.trim(),
          customerPhone: inqPhone.trim(),
          customerEmail: inqEmail.trim(),
          message: inqMsg.trim(),
        }),
      });
      if (res.ok) setInqSent(true);
    } finally {
      setInqSending(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <div className="h-8 w-44 animate-pulse rounded bg-slate-200" />
        <div className="mt-6 h-[420px] w-full animate-pulse rounded-2xl bg-slate-200" />
        <div className="mt-8 grid gap-8 lg:grid-cols-3">
          <div className="h-64 animate-pulse rounded-xl bg-slate-200 lg:col-span-2" />
          <div className="h-64 animate-pulse rounded-xl bg-slate-200" />
        </div>
      </div>
    );
  }

  if (error || !property) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-20 text-center">
        <p className="text-base font-medium text-red-700">{error || 'Property not found'}</p>
        <button
          type="button"
          onClick={onBack}
          className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#0B1D3A] px-5 py-2.5 text-sm font-semibold text-white cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>{t.backToListings}</span>
        </button>
      </div>
    );
  }

  const title = lang === 'so' ? property.titleSo : property.titleEn;
  const description = lang === 'so' ? property.descriptionSo : property.descriptionEn;
  const catLabel = CATEGORY_LABELS[property.category]?.[lang] || property.category;
  const isFav = favorites.includes(property.id);
  const waHref = `https://wa.me/${property.whatsappNumber.replace(/[^0-9]/g, '')}?text=${encodeURIComponent(
    `${title} (${formatUsd(property.price)})`,
  )}`;

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm font-semibold text-[#0B1D3A] hover:text-[#C9A227] cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>{t.backToListings}</span>
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onToggleFavorite(property.id)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
              isFav
                ? 'border-[#C9A227] bg-[#C9A227]/15 text-[#0B1D3A]'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Heart className={`h-4 w-4 ${isFav ? 'fill-[#C9A227] text-[#C9A227]' : ''}`} />
            <span>{isFav ? t.saved : t.save}</span>
          </button>
          <button
            type="button"
            onClick={() => onShare(property)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <Share2 className="h-4 w-4" />
            <span>{t.share}</span>
          </button>
        </div>
      </div>

      {property.isDemo && (
        <div className="mb-6 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
          <p>
            {lang === 'so'
              ? 'Xog Tusaale (Demo Listing): Gurigan waa liis tusaale ah oo u diyaarsan in maamulka FARSAMO ku beddelaan hanti rasmi ah.'
              : 'Sample Demo Listing: This record is part of the initial Somalia demonstration catalogue until replaced with a verified listing by an administrator.'}
          </p>
        </div>
      )}

      {/* Photo Gallery */}
      <div className="mb-8 grid gap-4 lg:grid-cols-4">
        <div className="relative aspect-[16/10] overflow-hidden rounded-2xl bg-[#0B1D3A] lg:col-span-3">
          <img
            src={property.images[activePhotoIndex] || property.images[0]}
            alt={title}
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover"
          />
          <div className="absolute top-4 left-4 flex items-center gap-2">
            <span
              className={`rounded-md px-3 py-1.5 text-xs font-bold ${
                property.purpose === 'sale' ? 'bg-[#C9A227] text-[#0B1D3A]' : 'bg-[#0B1D3A] text-white'
              }`}
            >
              {property.purpose === 'sale' ? t.forSale : t.forRent}
            </span>
          </div>
        </div>
        <div className="grid grid-cols-3 gap-3 lg:grid-cols-1">
          {property.images.slice(0, 3).map((imgUrl, idx) => (
            <button
              key={`${imgUrl}-${idx}`}
              type="button"
              onClick={() => setActivePhotoIndex(idx)}
              className={`relative aspect-[4/3] overflow-hidden rounded-xl border-2 transition-all cursor-pointer ${
                activePhotoIndex === idx ? 'border-[#C9A227] shadow-md' : 'border-transparent opacity-75 hover:opacity-100'
              }`}
            >
              <img src={imgUrl} alt={`${title} ${idx + 1}`} referrerPolicy="no-referrer" className="h-full w-full object-cover" />
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-8 lg:grid-cols-3">
        {/* Left Main Content */}
        <div className="space-y-8 lg:col-span-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-6">
            <div className="mb-2 flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span className="font-semibold text-[#0B1D3A]">{catLabel}</span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1">
                {property.verificationStatus === 'verified' ? (
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                ) : null}
                {property.isDemo ? t.demoLabel : t.verifiedLabel}
              </span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1">
                <Calendar className="h-3.5 w-3.5" />
                {new Date(property.publishedAt).toLocaleDateString()}
              </span>
            </div>

            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h1 className="font-display text-3xl font-bold text-[#0B1D3A] text-balance">{title}</h1>
                <p className="mt-2 flex items-center gap-1.5 text-sm text-slate-600">
                  <MapPin className="h-4 w-4 text-[#C9A227]" />
                  <span>
                    {property.district}, {property.cityName}, Somalia
                  </span>
                </p>
              </div>
              <div className="text-left sm:text-right">
                <p className="font-mono-num text-3xl font-bold text-[#0B1D3A]">{formatUsd(property.price)}</p>
                {property.purpose === 'rent' && <p className="text-xs text-slate-500">{t.perMonth}</p>}
              </div>
            </div>

            <div className="mt-6 border-t border-slate-100 pt-6">
              <p className="leading-relaxed text-slate-700">{description}</p>
            </div>
          </div>

          {/* Specifications */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6">
            <h2 className="font-display text-2xl font-bold text-[#0B1D3A]">{t.specifications}</h2>
            <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3">
              <div className="rounded-xl bg-slate-50 p-3.5">
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <BedDouble className="h-4 w-4 text-[#C9A227]" />
                  <span>{t.bedrooms}</span>
                </div>
                <p className="mt-1 font-mono-num text-lg font-bold text-[#0B1D3A]">{property.bedrooms || '—'}</p>
              </div>
              <div className="rounded-xl bg-slate-50 p-3.5">
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <Bath className="h-4 w-4 text-[#C9A227]" />
                  <span>{t.bathrooms}</span>
                </div>
                <p className="mt-1 font-mono-num text-lg font-bold text-[#0B1D3A]">{property.bathrooms || '—'}</p>
              </div>
              <div className="rounded-xl bg-slate-50 p-3.5">
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <Maximize2 className="h-4 w-4 text-[#C9A227]" />
                  <span>{t.size}</span>
                </div>
                <p className="mt-1 font-mono-num text-lg font-bold text-[#0B1D3A]">{property.sizeSqm} m²</p>
              </div>
              <div className="rounded-xl bg-slate-50 p-3.5">
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <ChefHat className="h-4 w-4 text-[#C9A227]" />
                  <span>{t.kitchen}</span>
                </div>
                <p className="mt-1 text-sm font-semibold text-[#0B1D3A]">{property.kitchen}</p>
              </div>
              <div className="rounded-xl bg-slate-50 p-3.5">
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <Car className="h-4 w-4 text-[#C9A227]" />
                  <span>{t.parking}</span>
                </div>
                <p className="mt-1 text-sm font-semibold text-[#0B1D3A]">
                  {property.parking ? `${t.yes} (${property.parkingSpaces} ${t.spaces})` : t.no}
                </p>
              </div>
              <div className="rounded-xl bg-slate-50 p-3.5">
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <Sofa className="h-4 w-4 text-[#C9A227]" />
                  <span>{t.furnishing}</span>
                </div>
                <p className="mt-1 text-sm font-semibold text-[#0B1D3A]">
                  {property.furnished ? t.furnished : t.unfurnished}
                </p>
              </div>
            </div>
          </div>

          {/* Amenities */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6">
            <h2 className="font-display text-2xl font-bold text-[#0B1D3A]">{t.amenities}</h2>
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {property.amenities.map((amenity) => (
                <div key={amenity} className="flex items-center gap-2.5 text-sm text-slate-700">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#C9A227]/15 text-[#0B1D3A]">
                    <Check className="h-3.5 w-3.5" />
                  </span>
                  <span>{amenity}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Map */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-display text-2xl font-bold text-[#0B1D3A]">{t.locationMap}</h2>
              <span className="font-mono-num text-xs text-slate-500">
                {property.lat.toFixed(4)}, {property.lng.toFixed(4)}
              </span>
            </div>
            <SomaliaMap
              properties={[property]}
              center={[property.lat, property.lng]}
              zoom={12}
              heightClass="h-[340px]"
              lang={lang}
            />
          </div>
        </div>

        {/* Right Sticky Agent & Inquiry Column */}
        <div className="space-y-6">
          <div className="sticky top-24 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            {agent && (
              <div className="mb-6 flex items-center gap-4 border-b border-slate-100 pb-5">
                <img
                  src={agent.photoUrl}
                  alt={agent.name}
                  referrerPolicy="no-referrer"
                  className="h-16 w-16 rounded-full object-cover border border-[#C9A227]/50"
                />
                <div>
                  <h3 className="text-base font-bold text-[#0B1D3A]">{agent.name}</h3>
                  <p className="text-xs text-slate-500">{lang === 'so' ? agent.roleSo : agent.roleEn}</p>
                  <p className="mt-1 text-xs font-medium text-[#C9A227]">
                    {agent.city} · {agent.experienceYears} yrs
                  </p>
                </div>
              </div>
            )}

            <div className="mb-6 grid grid-cols-2 gap-2.5">
              <a
                href={waHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-600 px-3 py-2.5 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                <MessageCircle className="h-4 w-4" />
                <span>{t.whatsapp}</span>
              </a>
              <a
                href={`tel:${property.contactPhone}`}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#0B1D3A] px-3 py-2.5 text-xs font-semibold text-white hover:bg-[#143263]"
              >
                <Phone className="h-4 w-4" />
                <span>{t.callAgent}</span>
              </a>
            </div>

            {inqSent ? (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-center">
                <CheckCircle2 className="mx-auto mb-2 h-7 w-7 text-emerald-600" />
                <p className="text-xs font-medium text-emerald-900">{t.inquirySent}</p>
              </div>
            ) : (
              <form onSubmit={handleInquirySubmit} className="space-y-3">
                <input
                  type="text"
                  required
                  placeholder={t.yourName}
                  value={inqName}
                  onChange={(e) => setInqName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#0B1D3A] focus:outline-none"
                />
                <input
                  type="tel"
                  required
                  placeholder={t.yourPhone}
                  value={inqPhone}
                  onChange={(e) => setInqPhone(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#0B1D3A] focus:outline-none"
                />
                <input
                  type="email"
                  placeholder={t.yourEmail}
                  value={inqEmail}
                  onChange={(e) => setInqEmail(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#0B1D3A] focus:outline-none"
                />
                <textarea
                  rows={3}
                  required
                  value={inqMsg}
                  onChange={(e) => setInqMsg(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#0B1D3A] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={inqSending}
                  className="w-full rounded-lg bg-[#C9A227] px-4 py-2.5 text-sm font-bold text-[#0B1D3A] transition-colors hover:bg-[#b5911f] cursor-pointer"
                >
                  {inqSending ? '...' : t.sendInquiry}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>

      {/* Similar Properties */}
      {similar.length > 0 && (
        <section className="mt-14 border-t border-slate-200 pt-10">
          <h2 className="font-display text-2xl font-bold text-[#0B1D3A]">{t.similarProperties}</h2>
          <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {similar.map((item) => (
              <PropertyCard
                key={item.id}
                property={item}
                lang={lang}
                isFavorite={favorites.includes(item.id)}
                onToggleFavorite={onToggleFavorite}
                onViewDetails={onSelectProperty}
                onContactAgent={onContactAgent}
                onShare={onShare}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
