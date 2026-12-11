import React, { useMemo, useState } from 'react';
import { ImagePlus, MapPin, Save, Trash2, X } from 'lucide-react';
import type { Agent, City, MediaAsset, Property, PropertyCategory, PropertyStatus, VerificationStatus } from '../../shared/types';
import { apiUrl } from '../../lib/apiClient';
import { resolveAssetUrl } from '../../lib/assets';
import { SomaliaMap } from '../SomaliaMap';

const CATEGORIES: PropertyCategory[] = [
  'Houses',
  'Apartments',
  'Villas',
  'Luxury Homes',
  'Commercial Buildings',
  'Offices',
  'Shops',
  'Land & Plots',
  'Hotels',
  'Other Properties',
];

interface AdminPropertyEditorProps {
  initialProperty?: Property | null;
  cities: City[];
  agents: Agent[];
  media: MediaAsset[];
  token: string;
  onSaved: (prop: Property) => void;
  onCancel: () => void;
  onMediaUploaded: (asset: MediaAsset) => void;
}

export const AdminPropertyEditor: React.FC<AdminPropertyEditorProps> = ({
  initialProperty,
  cities,
  agents,
  media,
  token,
  onSaved,
  onCancel,
  onMediaUploaded,
}) => {
  const defaultCity = initialProperty
    ? cities.find((c) => c.slug === initialProperty.citySlug) || cities[0]
    : cities[0];

  const [titleSo, setTitleSo] = useState(initialProperty?.titleSo || '');
  const [titleEn, setTitleEn] = useState(initialProperty?.titleEn || '');
  const [price, setPrice] = useState(String(initialProperty?.price ?? 1200));
  const [purpose, setPurpose] = useState<'rent' | 'sale'>(initialProperty?.purpose || 'rent');
  const [citySlug, setCitySlug] = useState(initialProperty?.citySlug || defaultCity?.slug || '');
  const [district, setDistrict] = useState(initialProperty?.district || defaultCity?.districts[0] || '');
  const [category, setCategory] = useState<PropertyCategory>(initialProperty?.category || 'Houses');
  const [bedrooms, setBedrooms] = useState(String(initialProperty?.bedrooms ?? 3));
  const [bathrooms, setBathrooms] = useState(String(initialProperty?.bathrooms ?? 2));
  const [kitchen, setKitchen] = useState(initialProperty?.kitchen || 'Modern Fitted Kitchen');
  const [parking, setParking] = useState(initialProperty?.parking ?? true);
  const [parkingSpaces, setParkingSpaces] = useState(String(initialProperty?.parkingSpaces ?? 2));
  const [sizeSqm, setSizeSqm] = useState(String(initialProperty?.sizeSqm ?? 240));
  const [furnished, setFurnished] = useState(initialProperty?.furnished ?? true);
  const [amenitiesText, setAmenitiesText] = useState(
    (initialProperty?.amenities || ['Solar Backup', 'Water Tank', '24/7 Security']).join(', '),
  );
  const [descriptionSo, setDescriptionSo] = useState(initialProperty?.descriptionSo || '');
  const [descriptionEn, setDescriptionEn] = useState(initialProperty?.descriptionEn || '');
  const [agentId, setAgentId] = useState(initialProperty?.agentId || agents[0]?.id || '');
  const [contactPhone, setContactPhone] = useState(initialProperty?.contactPhone || agents[0]?.phone || '');
  const [whatsappNumber, setWhatsappNumber] = useState(initialProperty?.whatsappNumber || agents[0]?.whatsapp || '');
  const [lat, setLat] = useState(initialProperty?.lat ?? defaultCity?.lat ?? 2.0469);
  const [lng, setLng] = useState(initialProperty?.lng ?? defaultCity?.lng ?? 45.3182);
  const [status, setStatus] = useState<PropertyStatus>(initialProperty?.status || 'active');
  const [verificationStatus, setVerificationStatus] = useState<VerificationStatus>(
    initialProperty?.verificationStatus || 'verified',
  );
  const [isDemo, setIsDemo] = useState(initialProperty?.isDemo ?? false);
  const [featured, setFeatured] = useState(initialProperty?.featured ?? false);
  const [images, setImages] = useState<string[]>(
    initialProperty?.images?.length ? initialProperty.images : ['/src/assets/images/property_modern_villa_1796972414110.jpg'],
  );
  const [showMediaPicker, setShowMediaPicker] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const activeCity = useMemo(() => cities.find((c) => c.slug === citySlug) || cities[0], [cities, citySlug]);

  const handleCityChange = (slug: string) => {
    setCitySlug(slug);
    const city = cities.find((c) => c.slug === slug);
    if (city) {
      setDistrict(city.districts[0] || 'Central');
      setLat(city.lat);
      setLng(city.lng);
    }
  };

  const handleAgentChange = (id: string) => {
    setAgentId(id);
    const ag = agents.find((a) => a.id === id);
    if (ag) {
      setContactPhone(ag.phone);
      setWhatsappNumber(ag.whatsapp);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setUploading(true);
    setError('');
    try {
      for (const file of Array.from(files)) {
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result));
          reader.onerror = () => reject(new Error('Failed to read file'));
          reader.readAsDataURL(file);
        });
        const res = await fetch(apiUrl('/api/admin/media'), {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            name: file.name,
            category: 'property',
            dataUrl,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Upload failed');
        onMediaUploaded(data.asset);
        setImages((prev) => [...prev, data.asset.url]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Image upload failed');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!titleSo.trim() && !titleEn.trim()) {
      setError('Please enter a property title.');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        titleSo: titleSo.trim() || titleEn.trim(),
        titleEn: titleEn.trim() || titleSo.trim(),
        price: Number(price),
        purpose,
        citySlug,
        district,
        category,
        bedrooms: Number(bedrooms),
        bathrooms: Number(bathrooms),
        kitchen,
        parking,
        parkingSpaces: Number(parkingSpaces),
        sizeSqm: Number(sizeSqm),
        furnished,
        amenities: amenitiesText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        images,
        descriptionSo: descriptionSo.trim() || descriptionEn.trim(),
        descriptionEn: descriptionEn.trim() || descriptionSo.trim(),
        agentId,
        contactPhone,
        whatsappNumber,
        lat,
        lng,
        status,
        verificationStatus,
        isDemo,
        featured,
      };

      const url = initialProperty ? `/api/admin/properties/${initialProperty.id}` : '/api/admin/properties';
      const method = initialProperty ? 'PUT' : 'POST';
      const res = await fetch(apiUrl(url), {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save property');
      onSaved(data.property);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6 rounded-2xl border border-slate-200 bg-white p-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
        <div>
          <h2 className="text-xl font-bold text-[#0B1D3A]">
            {initialProperty ? 'Edit Property Listing' : 'Add New Property Listing'}
          </h2>
          <p className="text-xs text-slate-500">
            Configure bilingual details, specifications, photography, agent assignment, and Somalia map coordinates.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B1D3A] px-5 py-2 text-xs font-semibold text-white hover:bg-[#143263] cursor-pointer"
          >
            <Save className="h-4 w-4" />
            <span>{saving ? 'Saving...' : 'Save Property'}</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700">
          {error}
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">Property Title (Somali)</label>
          <input
            type="text"
            required
            value={titleSo}
            onChange={(e) => setTitleSo(e.target.value)}
            placeholder="e.g., Fiilo Casri ah — Hodan, Muqdisho"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">Property Title (English)</label>
          <input
            type="text"
            required
            value={titleEn}
            onChange={(e) => setTitleEn(e.target.value)}
            placeholder="e.g., Modern Villa in Hodan, Mogadishu"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">Price (USD $)</label>
          <input
            type="number"
            min={0}
            required
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-num"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">Listing Type</label>
          <select
            value={purpose}
            onChange={(e) => setPurpose(e.target.value as 'rent' | 'sale')}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="rent">For Rent (Kiro)</option>
            <option value="sale">For Sale (Iib)</option>
          </select>
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">Category</label>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as PropertyCategory)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          >
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">City</label>
          <select
            value={citySlug}
            onChange={(e) => handleCityChange(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          >
            {cities.map((c) => (
              <option key={c.id} value={c.slug}>
                {c.name} ({c.nameSo})
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">District</label>
          <select
            value={district}
            onChange={(e) => setDistrict(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          >
            {(activeCity?.districts || ['Central']).map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-6">
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">Bedrooms</label>
          <input
            type="number"
            min={0}
            value={bedrooms}
            onChange={(e) => setBedrooms(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">Bathrooms</label>
          <input
            type="number"
            min={0}
            value={bathrooms}
            onChange={(e) => setBathrooms(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">Size (m²)</label>
          <input
            type="number"
            min={1}
            value={sizeSqm}
            onChange={(e) => setSizeSqm(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">Kitchen</label>
          <input
            type="text"
            value={kitchen}
            onChange={(e) => setKitchen(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">Parking Spaces</label>
          <input
            type="number"
            min={0}
            value={parkingSpaces}
            onChange={(e) => {
              setParkingSpaces(e.target.value);
              setParking(Number(e.target.value) > 0);
            }}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">Furnished</label>
          <select
            value={furnished ? 'true' : 'false'}
            onChange={(e) => setFurnished(e.target.value === 'true')}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="true">Furnished</option>
            <option value="false">Unfurnished</option>
          </select>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">Description (Somali)</label>
          <textarea
            rows={4}
            value={descriptionSo}
            onChange={(e) => setDescriptionSo(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">Description (English)</label>
          <textarea
            rows={4}
            value={descriptionEn}
            onChange={(e) => setDescriptionEn(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
      </div>

      <div>
        <label className="mb-1 block text-xs font-semibold text-slate-700">Amenities (comma-separated)</label>
        <input
          type="text"
          value={amenitiesText}
          onChange={(e) => setAmenitiesText(e.target.value)}
          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
        />
      </div>

      {/* Agent & Statuses */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">Assigned Agent</label>
          <select
            value={agentId}
            onChange={(e) => handleAgentChange(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          >
            {agents.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name} ({a.city})
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">Contact Phone</label>
          <input
            type="text"
            value={contactPhone}
            onChange={(e) => setContactPhone(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">WhatsApp Number</label>
          <input
            type="text"
            value={whatsappNumber}
            onChange={(e) => setWhatsappNumber(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">Listing Status</label>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value as PropertyStatus)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="active">Active</option>
            <option value="pending">Pending Approval</option>
            <option value="rented">Rented</option>
            <option value="sold">Sold</option>
          </select>
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">Verification</label>
          <select
            value={verificationStatus}
            onChange={(e) => {
              const val = e.target.value as VerificationStatus;
              setVerificationStatus(val);
              setIsDemo(val === 'demo');
            }}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="verified">Verified Real Listing</option>
            <option value="pending">Pending Verification</option>
            <option value="demo">Demo Sample Listing</option>
          </select>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-6">
        <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#0B1D3A] cursor-pointer">
          <input type="checkbox" checked={featured} onChange={(e) => setFeatured(e.target.checked)} />
          <span>Feature on Homepage</span>
        </label>
        <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#0B1D3A] cursor-pointer">
          <input type="checkbox" checked={isDemo} onChange={(e) => setIsDemo(e.target.checked)} />
          <span>Mark as Demo Sample</span>
        </label>
      </div>

      {/* Multi-photo manager */}
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#0B1D3A]">
            Property Photographs ({images.length})
          </h3>
          <div className="flex items-center gap-2">
            <label className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B1D3A] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#143263] cursor-pointer">
              <ImagePlus className="h-3.5 w-3.5" />
              <span>{uploading ? 'Uploading...' : 'Upload Photos'}</span>
              <input type="file" accept="image/*" multiple onChange={handleFileUpload} className="hidden" />
            </label>
            <button
              type="button"
              onClick={() => setShowMediaPicker((v) => !v)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-[#0B1D3A] cursor-pointer"
            >
              {showMediaPicker ? 'Hide Media Library' : 'Pick from Media Library'}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 md:grid-cols-6">
          {images.map((url, idx) => (
            <div key={`${url}-${idx}`} className="group relative aspect-[4/3] overflow-hidden rounded-lg border border-slate-200 bg-white">
              <img src={resolveAssetUrl(url)} alt={`Photo ${idx + 1}`} referrerPolicy="no-referrer" className="h-full w-full object-cover" />
              {images.length > 1 && (
                <button
                  type="button"
                  onClick={() => setImages((prev) => prev.filter((_, i) => i !== idx))}
                  className="absolute top-1.5 right-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-red-600 text-white opacity-90 hover:opacity-100 cursor-pointer"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              )}
            </div>
          ))}
        </div>

        {showMediaPicker && (
          <div className="mt-4 border-t border-slate-200 pt-4">
            <div className="mb-2 flex items-center justify-between text-xs font-semibold text-slate-600">
              <span>Click any Media Library image to attach it:</span>
              <button type="button" onClick={() => setShowMediaPicker(false)} className="cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
              {media.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setImages((prev) => (prev.includes(m.url) ? prev : [...prev, m.url]))}
                  className="overflow-hidden rounded-lg border border-slate-200 bg-white hover:border-[#C9A227] cursor-pointer"
                >
                  <img src={resolveAssetUrl(m.url)} alt={m.name} referrerPolicy="no-referrer" className="h-16 w-full object-cover" />
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Interactive Somalia Map Coordinate Picker */}
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#0B1D3A]">
            <MapPin className="h-4 w-4 text-[#C9A227]" />
            <span>Map Location Coordinates</span>
          </div>
          <div className="flex items-center gap-2 text-xs font-mono-num">
            <input
              type="number"
              step="0.0001"
              value={lat}
              onChange={(e) => setLat(Number(e.target.value))}
              className="w-28 rounded border border-slate-300 bg-white px-2 py-1"
              aria-label="Latitude"
            />
            <input
              type="number"
              step="0.0001"
              value={lng}
              onChange={(e) => setLng(Number(e.target.value))}
              className="w-28 rounded border border-slate-300 bg-white px-2 py-1"
              aria-label="Longitude"
            />
          </div>
        </div>
        <SomaliaMap
          center={[lat, lng]}
          zoom={12}
          heightClass="h-[300px]"
          editable
          selectedCoords={{ lat, lng }}
          onPickCoords={(pickedLat, pickedLng) => {
            setLat(pickedLat);
            setLng(pickedLng);
          }}
          lang="en"
        />
      </div>
    </form>
  );
};
