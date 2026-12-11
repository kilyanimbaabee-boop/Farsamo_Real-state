import type { Agent, City, Property, SiteSettings, Testimonial } from '../shared/types';
import { apiUrl } from './apiClient';
import {
  CATEGORIES,
  INITIAL_AGENTS,
  INITIAL_CITIES,
  INITIAL_SETTINGS,
  INITIAL_TESTIMONIALS,
  generateInitialProperties,
} from '../../server/seedData';

interface CityWithCounts extends City {
  counts: { total: number; rent: number; sale: number };
}

interface AgentWithCount extends Agent {
  propertyCount: number;
}

export interface BootstrapResponse {
  settings: SiteSettings;
  cities: CityWithCounts[];
  agents: AgentWithCount[];
  testimonials: Testimonial[];
  featuredProperties: Property[];
  latestProperties: Property[];
  rentProperties: Property[];
  saleProperties: Property[];
  categories: typeof CATEGORIES;
  totalActiveCount: number;
}

let cachedStaticProperties: Property[] | null = null;

function getStaticProperties(): Property[] {
  if (!cachedStaticProperties) {
    cachedStaticProperties = generateInitialProperties(INITIAL_CITIES, INITIAL_AGENTS);
  }
  return cachedStaticProperties;
}

async function fetchJsonSafe<T>(url: string, init?: RequestInit): Promise<T | null> {
  try {
    const res = await fetch(apiUrl(url), init);
    const contentType = res.headers.get('content-type') || '';
    if (!res.ok || !contentType.includes('application/json')) {
      return null;
    }
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export async function fetchBootstrapData(): Promise<BootstrapResponse> {
  const apiBase = `${import.meta.env.BASE_URL || '/'}api/public/bootstrap`.replace(/\/+/g, '/');
  const live =
    (await fetchJsonSafe<BootstrapResponse>('/api/public/bootstrap')) ||
    (await fetchJsonSafe<BootstrapResponse>(apiBase));
  if (live) return live;

  // Static fallback for GitHub Pages (when no Node/Express backend is running)
  const props = getStaticProperties();
  const cityCounts = new Map<string, { total: number; rent: number; sale: number }>();
  for (const p of props) {
    const cur = cityCounts.get(p.citySlug) || { total: 0, rent: 0, sale: 0 };
    cur.total += 1;
    if (p.purpose === 'rent') cur.rent += 1;
    else cur.sale += 1;
    cityCounts.set(p.citySlug, cur);
  }

  const cities: CityWithCounts[] = INITIAL_CITIES.map((c) => ({
    ...c,
    counts: cityCounts.get(c.slug) || { total: 0, rent: 0, sale: 0 },
  }));

  const agentCounts = new Map<string, number>();
  for (const p of props) {
    agentCounts.set(p.agentId, (agentCounts.get(p.agentId) || 0) + 1);
  }

  return {
    settings: INITIAL_SETTINGS,
    cities,
    agents: INITIAL_AGENTS.map((a) => ({ ...a, propertyCount: agentCounts.get(a.id) || 0 })),
    testimonials: INITIAL_TESTIMONIALS,
    featuredProperties: props.filter((p) => p.featured).slice(0, 8),
    latestProperties: [...props].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt)).slice(0, 6),
    rentProperties: props.filter((p) => p.purpose === 'rent').slice(0, 6),
    saleProperties: props.filter((p) => p.purpose === 'sale').slice(0, 6),
    categories: CATEGORIES,
    totalActiveCount: props.length,
  };
}

export async function fetchPropertiesList(params: URLSearchParams): Promise<{
  items: Property[];
  total: number;
  page: number;
  totalPages: number;
}> {
  const live = await fetchJsonSafe<{
    items: Property[];
    total: number;
    page: number;
    totalPages: number;
  }>(`/api/public/properties?${params.toString()}`);
  if (live) return live;

  let items = [...getStaticProperties()].filter((p) => p.status === 'active');
  const q = (params.get('q') || '').trim().toLowerCase();
  const city = (params.get('city') || '').trim().toLowerCase();
  const district = (params.get('district') || '').trim().toLowerCase();
  const purpose = (params.get('purpose') || '').trim().toLowerCase();
  const category = (params.get('category') || '').trim().toLowerCase();
  const agentId = (params.get('agentId') || '').trim();
  const furnished = (params.get('furnished') || '').trim().toLowerCase();
  const minPrice = Number(params.get('minPrice') || 0);
  const maxPrice = Number(params.get('maxPrice') || 0);
  const minBeds = Number(params.get('minBeds') || 0);
  const minBaths = Number(params.get('minBaths') || 0);
  const minSize = Number(params.get('minSize') || 0);
  const sort = params.get('sort') || 'newest';
  const page = Math.max(1, Number(params.get('page') || 1));
  const limit = Math.min(100, Math.max(1, Number(params.get('limit') || 12)));

  if (q) {
    items = items.filter(
      (p) =>
        p.titleSo.toLowerCase().includes(q) ||
        p.titleEn.toLowerCase().includes(q) ||
        p.cityName.toLowerCase().includes(q) ||
        p.district.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q),
    );
  }
  if (city) items = items.filter((p) => p.citySlug.toLowerCase() === city);
  if (district) items = items.filter((p) => p.district.toLowerCase() === district);
  if (purpose === 'rent' || purpose === 'sale') items = items.filter((p) => p.purpose === purpose);
  if (category) items = items.filter((p) => p.category.toLowerCase() === category);
  if (agentId) items = items.filter((p) => p.agentId === agentId);
  if (furnished === 'true' || furnished === 'false') {
    items = items.filter((p) => p.furnished === (furnished === 'true'));
  }
  if (minPrice > 0) items = items.filter((p) => p.price >= minPrice);
  if (maxPrice > 0) items = items.filter((p) => p.price <= maxPrice);
  if (minBeds > 0) items = items.filter((p) => p.bedrooms >= minBeds);
  if (minBaths > 0) items = items.filter((p) => p.bathrooms >= minBaths);
  if (minSize > 0) items = items.filter((p) => p.sizeSqm >= minSize);

  if (sort === 'price_asc') items.sort((a, b) => a.price - b.price);
  else if (sort === 'price_desc') items.sort((a, b) => b.price - a.price);
  else if (sort === 'views') items.sort((a, b) => b.views - a.views);
  else items.sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));

  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const safePage = Math.min(page, totalPages);
  return {
    items: items.slice((safePage - 1) * limit, safePage * limit),
    total,
    page: safePage,
    totalPages,
  };
}

export async function fetchPropertyDetails(id: string): Promise<{
  property: Property;
  agent: Agent | null;
  similar: Property[];
} | null> {
  const live = await fetchJsonSafe<{
    property: Property;
    agent: Agent | null;
    similar: Property[];
  }>(`/api/public/properties/${encodeURIComponent(id)}`);
  if (live) return live;

  const props = getStaticProperties();
  const prop = props.find((p) => p.id === id);
  if (!prop) return null;
  const agent = INITIAL_AGENTS.find((a) => a.id === prop.agentId) || INITIAL_AGENTS[0] || null;
  const similar = props
    .filter(
      (p) =>
        p.id !== prop.id &&
        (p.citySlug === prop.citySlug || p.category === prop.category) &&
        p.purpose === prop.purpose,
    )
    .slice(0, 4);
  return { property: prop, agent, similar };
}

export async function submitPublicInquiry(payload: {
  propertyId?: string;
  propertyTitle?: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  message: string;
}): Promise<boolean> {
  try {
    const res = await fetch(apiUrl('/api/public/inquiries'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.ok) return true;
  } catch {
    // fallback for static GitHub Pages
  }
  try {
    const key = 'farsamo_static_inquiries';
    const prev = JSON.parse(localStorage.getItem(key) || '[]') as unknown[];
    prev.unshift({ ...payload, id: `inq-${Date.now()}`, createdAt: new Date().toISOString() });
    localStorage.setItem(key, JSON.stringify(prev.slice(0, 50)));
  } catch {
    // ignore storage errors
  }
  return true;
}
