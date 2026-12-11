import React, { useState } from 'react';
import { CheckCircle2, MessageCircle, Phone, X } from 'lucide-react';
import type { Language, Property } from '../shared/types';
import { UI_TEXT, formatUsd } from '../lib/i18n';

interface InquiryModalProps {
  property: Property | null;
  lang: Language;
  onClose: () => void;
}

export const InquiryModal: React.FC<InquiryModalProps> = ({ property, lang, onClose }) => {
  const t = UI_TEXT[lang];
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState(
    property
      ? lang === 'so'
        ? `Waxaan danaynayaa: ${property.titleSo} (${formatUsd(property.price)})`
        : `I am interested in: ${property.titleEn} (${formatUsd(property.price)})`
      : '',
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);

  if (!property) return null;

  const title = lang === 'so' ? property.titleSo : property.titleEn;
  const waHref = `https://wa.me/${property.whatsappNumber.replace(/[^0-9]/g, '')}?text=${encodeURIComponent(
    `${title} (${formatUsd(property.price)})`,
  )}`;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!name.trim() || !phone.trim() || !message.trim()) {
      setError(lang === 'so' ? 'Fadlan buuxi magaca, telefoonka, iyo fariinta.' : 'Please complete name, phone, and message.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch('/api/public/inquiries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          propertyId: property.id,
          propertyTitle: title,
          customerName: name.trim(),
          customerPhone: phone.trim(),
          customerEmail: email.trim(),
          message: message.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to send inquiry');
      setSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send inquiry');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#071327]/70 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
    >
      <div className="relative w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute top-4 right-4 flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="mb-4 pr-8">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#C9A227]">{t.contactAgent}</p>
          <h3 className="mt-1 text-lg font-bold text-[#0B1D3A] line-clamp-2">{title}</h3>
          <p className="mt-1 text-xs text-slate-500">
            {property.district}, {property.cityName} · <span className="font-mono-num font-semibold text-[#0B1D3A]">{formatUsd(property.price)}</span>
          </p>
        </div>

        <div className="mb-5 flex flex-wrap gap-2">
          <a
            href={waHref}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-700"
          >
            <MessageCircle className="h-4 w-4" />
            <span>{t.whatsapp}</span>
          </a>
          <a
            href={`tel:${property.contactPhone}`}
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-semibold text-[#0B1D3A] hover:bg-slate-100"
          >
            <Phone className="h-4 w-4" />
            <span>{property.contactPhone}</span>
          </a>
        </div>

        {sent ? (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-5 text-center">
            <CheckCircle2 className="mx-auto mb-2 h-8 w-8 text-emerald-600" />
            <p className="text-sm font-medium text-emerald-900">{t.inquirySent}</p>
            <button
              type="button"
              onClick={onClose}
              className="mt-4 rounded-lg bg-[#0B1D3A] px-5 py-2 text-xs font-semibold text-white hover:bg-[#143263] cursor-pointer"
            >
              OK
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3">
            {error && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{error}</div>
            )}
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">{t.yourName}</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#0B1D3A] focus:outline-none"
              />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">{t.yourPhone}</label>
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+252 61 ..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#0B1D3A] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">{t.yourEmail}</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#0B1D3A] focus:outline-none"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">{t.yourMessage}</label>
              <textarea
                rows={3}
                required
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#0B1D3A] focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-lg bg-[#0B1D3A] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#143263] disabled:opacity-60 cursor-pointer"
            >
              {submitting ? '...' : t.sendInquiry}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
