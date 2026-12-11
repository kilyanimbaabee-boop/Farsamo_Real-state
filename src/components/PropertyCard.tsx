import React from 'react';
import { Bath, BedDouble, Heart, MapPin, Maximize2, MessageCircle, PhoneCall, Share2 } from 'lucide-react';
import type { Language, Property } from '../shared/types';
import { CATEGORY_LABELS, UI_TEXT, formatUsd } from '../lib/i18n';
import { resolveAssetUrl } from '../lib/assets';

interface PropertyCardProps {
  property: Property;
  lang: Language;
  isFavorite: boolean;
  onToggleFavorite: (id: string) => void;
  onViewDetails: (id: string) => void;
  onContactAgent: (property: Property) => void;
  onShare: (property: Property) => void;
}

export const PropertyCard: React.FC<PropertyCardProps> = ({
  property,
  lang,
  isFavorite,
  onToggleFavorite,
  onViewDetails,
  onContactAgent,
  onShare,
}) => {
  const t = UI_TEXT[lang];
  const title = lang === 'so' ? property.titleSo : property.titleEn;
  const catLabel = CATEGORY_LABELS[property.category]?.[lang] || property.category;
  const statusLabel =
    property.status === 'sold'
      ? t.soldLabel
      : property.status === 'rented'
      ? t.rentedLabel
      : property.isDemo
      ? t.demoLabel
      : property.verificationStatus === 'verified'
      ? t.verifiedLabel
      : t.pendingLabel;

  const waMessage = encodeURIComponent(
    `${lang === 'so' ? 'Salaan, waxaan danaynayaa gurigan:' : 'Hello, I am interested in:'} ${title} (${formatUsd(property.price)}) - ID: ${property.id}`,
  );
  const waHref = `https://wa.me/${property.whatsappNumber.replace(/[^0-9]/g, '')}?text=${waMessage}`;

  return (
    <article className="group flex flex-col overflow-hidden rounded-xl border border-slate-200/90 bg-white transition-transform duration-200 hover:-translate-y-0.5 hover:shadow-md">
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-gradient-to-br from-[#0B1D3A] to-[#1D3557]">
        {property.images[0] ? (
          <img
            src={resolveAssetUrl(property.images[0])}
            alt={title}
            referrerPolicy="no-referrer"
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-white/70 text-sm">
            {property.cityName}
          </div>
        )}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/70 via-black/25 to-transparent" />

        <div className="absolute top-3 left-3 flex items-center gap-2">
          <span
            className={`rounded-md px-2.5 py-1 text-xs font-semibold tracking-wide text-white shadow-sm ${
              property.purpose === 'sale' ? 'bg-[#C9A227] text-[#0B1D3A]' : 'bg-[#0B1D3A]'
            }`}
          >
            {property.purpose === 'sale' ? t.forSale : t.forRent}
          </span>
        </div>

        <div className="absolute top-3 right-3 flex items-center gap-1.5">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleFavorite(property.id);
            }}
            aria-label={isFavorite ? t.saved : t.save}
            className={`flex h-9 w-9 items-center justify-center rounded-lg backdrop-blur-sm transition-colors cursor-pointer ${
              isFavorite ? 'bg-[#C9A227] text-[#0B1D3A]' : 'bg-[#0B1D3A]/75 text-white hover:bg-[#0B1D3A]'
            }`}
          >
            <Heart className={`h-4 w-4 ${isFavorite ? 'fill-current' : ''}`} />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onShare(property);
            }}
            aria-label={t.share}
            className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#0B1D3A]/75 text-white backdrop-blur-sm transition-colors hover:bg-[#0B1D3A] cursor-pointer"
          >
            <Share2 className="h-4 w-4" />
          </button>
        </div>

        <div className="absolute bottom-3 left-3 right-3 flex items-baseline justify-between text-white">
          <p className="font-mono-num text-xl font-bold tracking-tight">
            {formatUsd(property.price)}
            {property.purpose === 'rent' && (
              <span className="ml-1 text-xs font-normal text-white/85">{t.perMonth}</span>
            )}
          </p>
        </div>
      </div>

      <div className="flex flex-1 flex-col p-5">
        <div className="mb-1.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
          <span className="font-medium text-[#0B1D3A]">{catLabel}</span>
          <span aria-hidden="true">·</span>
          <span className={property.isDemo ? 'text-amber-700 font-medium' : 'text-emerald-700 font-medium'}>
            {statusLabel}
          </span>
        </div>

        <h3
          onClick={() => onViewDetails(property.id)}
          className="mb-2 line-clamp-2 cursor-pointer text-base font-semibold leading-snug text-[#0B1D3A] hover:text-[#C9A227] transition-colors"
        >
          {title}
        </h3>

        <div className="mb-4 flex items-center gap-1.5 text-xs text-slate-600">
          <MapPin className="h-3.5 w-3.5 shrink-0 text-[#C9A227]" />
          <span className="truncate">
            {property.district}, {property.cityName}
          </span>
        </div>

        <div className="mb-4 grid grid-cols-3 gap-2 border-y border-slate-100 py-2.5 text-xs text-slate-600">
          <div className="flex items-center gap-1.5">
            <BedDouble className="h-3.5 w-3.5 text-slate-400" />
            <span className="tabular-nums">{property.bedrooms > 0 ? `${property.bedrooms} Bed` : '—'}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <Bath className="h-3.5 w-3.5 text-slate-400" />
            <span className="tabular-nums">{property.bathrooms > 0 ? `${property.bathrooms} Bath` : '—'}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <Maximize2 className="h-3.5 w-3.5 text-slate-400" />
            <span className="tabular-nums">{property.sizeSqm} m²</span>
          </div>
        </div>

        <div className="mt-auto grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => onViewDetails(property.id)}
            className="col-span-1 rounded-lg bg-[#0B1D3A] px-2.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#143263] whitespace-nowrap cursor-pointer"
          >
            {t.viewDetails}
          </button>
          <a
            href={waHref}
            target="_blank"
            rel="noopener noreferrer"
            className="col-span-1 inline-flex items-center justify-center gap-1 rounded-lg border border-emerald-600/30 bg-emerald-50 px-2 py-2 text-xs font-semibold text-emerald-800 transition-colors hover:bg-emerald-100 whitespace-nowrap"
          >
            <MessageCircle className="h-3.5 w-3.5" />
            <span>{t.whatsapp}</span>
          </a>
          <button
            type="button"
            onClick={() => onContactAgent(property)}
            className="col-span-1 inline-flex items-center justify-center gap-1 rounded-lg border border-[#C9A227]/60 bg-[#C9A227]/10 px-2 py-2 text-xs font-semibold text-[#0B1D3A] transition-colors hover:bg-[#C9A227]/20 whitespace-nowrap cursor-pointer"
          >
            <PhoneCall className="h-3.5 w-3.5" />
            <span className="truncate">{t.contactAgent}</span>
          </button>
        </div>
      </div>
    </article>
  );
};
