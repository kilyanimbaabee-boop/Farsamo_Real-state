import type {
  Agent,
  City,
  Inquiry,
  Property,
  PropertyCategory,
  SiteSettings,
  Testimonial,
} from '../shared/types';
import {
  CATEGORIES,
  INITIAL_AGENTS,
  INITIAL_CITIES,
  INITIAL_SETTINGS,
  INITIAL_TESTIMONIALS,
  generateInitialProperties,
} from '../shared/catalogData';

export interface CityWithCounts extends City {
  counts: { total: number; rent: number; sale: number };
}

export interface AgentWithCount extends Agent {
  propertyCount: number;
}

export interface PublicBootstrapPayload {
  settings: SiteSettings;
  cities: CityWithCounts[];
  agents: AgentWithCount[];
  testimonials: Testimonial[];
  featuredProperties: Property[];
  latestProperties: Property[];
  rentProperties: Property[];
  saleProperties: Property[];
  categories: PropertyCategory[];
  totalActiveCount: number;
}

export interface PublicPropertiesResponse {
  items: Property[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface PublicPropertyDetailsResponse {
  property: Property;
  agent: Agent | null;
  similar: Property[];
}

export class StaticHostingUnavailableError extends Error {
  constructor(message = 'Backend API is unavailable in static GitHub Pages mode.') {
    super(message);
    this.name = 'StaticHostingUnavailableError';
  }
}

let cachedStaticCatalog: {
  cities: City[];
  agents: Agent[];
  properties: Property[];
  settings: SiteSettings;
  testimonials: Testimonial[];
} | null = null;

function getStaticCatalog() {
  if (cachedStaticCatalog) return cachedStaticCatalog;
  const cities = INITIAL_CITIES;
  const agents = INITIAL_AGENTS;
  const properties = generateInitialProperties(cities, agents);
  const settings: SiteSettings = {
    ...INITIAL_SETTINGS,
    featuredPropertyIds: properties.filter((p) => p.featured).slice(0, 8).map((p) => p.id),
  };
  cachedStaticCatalog = {
    cities,
    agents,
    properties,
    settings,
    testimonials: INITIAL_TESTIMONIALS,
  };
  return cachedStaticCatalog;
}

export function getApiBaseUrl(): string {
  const raw = import.meta.env.VITE_API_BASE_URL || '';
  return raw.trim().replace(/\/+$/, '');
}

export function apiUrl(path: string): string {
  if (path.startsWith('http://') || path.startsWith('https://')) {
    return path;
  }
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const base = getApiBaseUrl();
  return base ? `${base}${normalizedPath}` : normalizedPath;
}

async function tryApiJson<T>(url: string, init?: RequestInit): Promise<{ ok: true; data: T } | { ok: false; status: number; isJson: boolean; error?: string }> {
  try {
    const res = await fetch(apiUrl(url), init);
    const contentType = res.headers.get('content-type') || '';
    const isJson = contentType.includes('application/json');
    if (!isJson) {
      return { ok: false, status: res.status, isJson: false };
    }
    const data = await res.json();
    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        isJson: true,
        error: typeof data?.error === 'string' ? data.error : `Request failed (${res.status})`,
      };
    }
    return { ok: true, data: data as T };
  } catch {
    return { ok: false, status: 0, isJson: false };
  }
}

export async function fetchPublicBootstrap(): Promise<PublicBootstrapPayload> {
  const remote = await tryApiJson<PublicBootstrapPayload>('/api/public/bootstrap');
  if (remote.ok) return remote.data;

  const catalog = getStaticCatalog();
  const activeProps = catalog.properties.filter((p) => p.status === 'active');

  const cityStatsMap = new Map<string, { total: number; rent: number; sale: number }>();
  for (const prop of activeProps) {
    const current = cityStatsMap.get(prop.citySlug) || { total: 0, rent: 0, sale: 0 };
    current.total += 1;
    if (prop.purpose === 'rent') current.rent += 1;
    else current.sale += 1;
    cityStatsMap.set(prop.citySlug, current);
  }

  const cities: CityWithCounts[] = catalog.cities.map((city) => ({
    ...city,
    counts: cityStatsMap.get(city.slug) || { total: 0, rent: 0, sale: 0 },
  }));

  const featuredIds = new Set(catalog.settings.featuredPropertyIds);
  let featuredProperties = activeProps.filter((p) => featuredIds.has(p.id) || p.featured);
  featuredProperties = (featuredProperties.length < 6 ? activeProps : featuredProperties).slice(0, 8);

  const latestProperties = [...activeProps]
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
    .slice(0, 6);

  const rentProperties = activeProps.filter((p) => p.purpose === 'rent').slice(0, 6);
  const saleProperties = activeProps.filter((p) => p.purpose === 'sale').slice(0, 6);

  const agentCountMap = new Map<string, number>();
  for (const p of activeProps) {
    agentCountMap.set(p.agentId, (agentCountMap.get(p.agentId) || 0) + 1);
  }

  const agents: AgentWithCount[] = catalog.agents
    .filter((a) => a.active)
    .map((a) => ({
      ...a,
      propertyCount: agentCountMap.get(a.id) || 0,
    }));

  return {
    settings: catalog.settings,
    cities,
    agents,
    testimonials: catalog.testimonials.filter((t) => t.published),
    featuredProperties,
    latestProperties,
    rentProperties,
    saleProperties,
    categories: CATEGORIES,
    totalActiveCount: activeProps.length,
  };
}

export async function fetchPublicProperties(params: URLSearchParams): Promise<PublicPropertiesResponse> {
  const remote = await tryApiJson<PublicPropertiesResponse>(`/api/public/properties?${params.toString()}`);
  if (remote.ok) return remote.data;

  const catalog = getStaticCatalog();
  const q = String(params.get('q') || '').trim().toLowerCase();
  const city = String(params.get('city') || '').trim().toLowerCase();
  const district = String(params.get('district') || '').trim().toLowerCase();
  const purpose = String(params.get('purpose') || '').trim().toLowerCase();
  const category = String(params.get('category') || '').trim();
  const agentId = String(params.get('agentId') || '').trim();
  const furnished = String(params.get('furnished') || '').trim().toLowerCase();
  const featured = String(params.get('featured') || '').trim().toLowerCase();
  const includeInactive = String(params.get('includeAllStatuses') || '') === 'true';
  const minPrice = Number(params.get('minPrice') || 0);
  const maxPrice = Number(params.get('maxPrice') || 0);
  const minBeds = Number(params.get('minBeds') || 0);
  const minBaths = Number(params.get('minBaths') || 0);
  const minSize = Number(params.get('minSize') || 0);
  const maxSize = Number(params.get('maxSize') || 0);
  const sort = String(params.get('sort') || 'newest');
  const page = Math.max(1, Number(params.get('page') || 1));
  const limit = Math.min(100, Math.max(1, Number(params.get('limit') || 12)));

  let items = catalog.properties.filter((p) => (includeInactive ? true : p.status === 'active'));

  if (q) {
    items = items.filter(
      (p) =>
        p.titleSo.toLowerCase().includes(q) ||
        p.titleEn.toLowerCase().includes(q) ||
        p.cityName.toLowerCase().includes(q) ||
        p.district.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.descriptionSo.toLowerCase().includes(q) ||
        p.descriptionEn.toLowerCase().includes(q),
    );
  }
  if (city) {
    items = items.filter((p) => p.citySlug.toLowerCase() === city || p.cityName.toLowerCase() === city);
  }
  if (district) {
    items = items.filter((p) => p.district.toLowerCase() === district);
  }
  if (purpose === 'rent' || purpose === 'sale') {
    items = items.filter((p) => p.purpose === purpose);
  }
  if (category) {
    items = items.filter((p) => p.category.toLowerCase() === category.toLowerCase());
  }
  if (agentId) {
    items = items.filter((p) => p.agentId === agentId);
  }
  if (furnished === 'true' || furnished === 'false') {
    const flag = furnished === 'true';
    items = items.filter((p) => p.furnished === flag);
  }
  if (featured === 'true') {
    items = items.filter((p) => p.featured);
  }
  if (!Number.isNaN(minPrice) && minPrice > 0) {
    items = items.filter((p) => p.price >= minPrice);
  }
  if (!Number.isNaN(maxPrice) && maxPrice > 0) {
    items = items.filter((p) => p.price <= maxPrice);
  }
  if (!Number.isNaN(minBeds) && minBeds > 0) {
    items = items.filter((p) => p.bedrooms >= minBeds);
  }
  if (!Number.isNaN(minBaths) && minBaths > 0) {
    items = items.filter((p) => p.bathrooms >= minBaths);
  }
  if (!Number.isNaN(minSize) && minSize > 0) {
    items = items.filter((p) => p.sizeSqm >= minSize);
  }
  if (!Number.isNaN(maxSize) && maxSize > 0) {
    items = items.filter((p) => p.sizeSqm <= maxSize);
  }

  if (sort === 'price_asc') {
    items.sort((a, b) => a.price - b.price);
  } else if (sort === 'price_desc') {
    items.sort((a, b) => b.price - a.price);
  } else if (sort === 'views') {
    items.sort((a, b) => b.views - a.views);
  } else {
    items.sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
  }

  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const safePage = Math.min(page, totalPages);
  const paged = items.slice((safePage - 1) * limit, safePage * limit);

  return {
    items: paged,
    total,
    page: safePage,
    limit,
    totalPages,
  };
}

export async function fetchPublicPropertyDetails(id: string): Promise<PublicPropertyDetailsResponse> {
  const remote = await tryApiJson<PublicPropertyDetailsResponse>(`/api/public/properties/${encodeURIComponent(id)}`);
  if (remote.ok) return remote.data;
  if (remote.isJson && remote.status === 404) {
    throw new Error(remote.error || 'Property not found');
  }

  const catalog = getStaticCatalog();
  const prop = catalog.properties.find((p) => p.id === id);
  if (!prop) {
    throw new Error('Property not found');
  }
  const agent = catalog.agents.find((a) => a.id === prop.agentId) || catalog.agents[0] || null;
  const similar = catalog.properties
    .filter(
      (p) =>
        p.id !== prop.id &&
        p.status === 'active' &&
        (p.citySlug === prop.citySlug || p.category === prop.category) &&
        p.purpose === prop.purpose,
    )
    .slice(0, 4);

  return {
    property: prop,
    agent,
    similar,
  };
}

export async function submitPublicInquiry(payload: {
  propertyId?: string;
  propertyTitle: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  message: string;
}): Promise<{ inquiry: Inquiry }> {
  const remote = await tryApiJson<{ inquiry: Inquiry }>('/api/public/inquiries', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (remote.ok) return remote.data;
  if (remote.isJson && remote.error) {
    throw new Error(remote.error);
  }

  const inquiry: Inquiry = {
    id: `inq-local-${Date.now()}`,
    propertyId: payload.propertyId || '',
    propertyTitle: payload.propertyTitle || 'General Inquiry',
    customerName: payload.customerName.trim(),
    customerPhone: payload.customerPhone.trim(),
    customerEmail: (payload.customerEmail || '').trim(),
    message: payload.message.trim(),
    status: 'new',
    createdAt: new Date().toISOString(),
  };

  try {
    const raw = localStorage.getItem('farsamo_static_inquiries');
    const existing = raw ? (JSON.parse(raw) as Inquiry[]) : [];
    existing.unshift(inquiry);
    localStorage.setItem('farsamo_static_inquiries', JSON.stringify(existing.slice(0, 50)));
  } catch {
    // ignore storage quota errors
  }

  return { inquiry };
}

export async function fetchBackendJson<T>(url: string, init?: RequestInit): Promise<T> {
  const remote = await tryApiJson<T>(url, init);
  if (remote.ok) return remote.data;
  if (!remote.isJson) {
    throw new StaticHostingUnavailableError();
  }
  throw new Error(remote.error || 'Request failed');
}
