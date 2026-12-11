import React, { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  Building2,
  CheckCircle2,
  Edit3,
  ExternalLink,
  FileText,
  Globe,
  Home,
  Image,
  KeyRound,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  MessageSquare,
  Palette,
  PlusCircle,
  Search,
  Settings,
  ShieldCheck,
  Star,
  Tag,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import type {
  ActivityLog,
  AdminOverviewStats,
  AdminProfile,
  Agent,
  City,
  Inquiry,
  MediaAsset,
  Property,
  SiteSettings,
  Testimonial,
} from '../../shared/types';
import { formatUsd } from '../../lib/i18n';
import { resolveAssetUrl } from '../../lib/assets';
import { BrandLogo } from '../BrandLogo';
import { AdminPropertyEditor } from './AdminPropertyEditor';
import {
  AgentsTab,
  CitiesTab,
  InquiriesTab,
  MediaLibraryTab,
  ReportsTab,
  SecurityAndAccountsTab,
  SettingsEditorTab,
  TestimonialsTab,
} from './AdminSecondaryTabs';

type AdminMenuKey =
  | 'overview'
  | 'properties'
  | 'add-property'
  | 'for-rent'
  | 'for-sale'
  | 'agents'
  | 'cities'
  | 'districts'
  | 'customers'
  | 'messages'
  | 'website-editor'
  | 'branding'
  | 'media-library'
  | 'testimonials'
  | 'reports'
  | 'accounts'
  | 'security'
  | 'settings';

interface AdminDashboardProps {
  token: string;
  admin: {
    username: 'Abdikhabir' | 'Mohamed';
    displayName: string;
    role: 'Super Administrator';
    lastLoginAt: string | null;
  };
  onTokenRefreshed: (token: string) => void;
  onLogout: () => void;
  onViewPublicSite: () => void;
}

const MENU_ITEMS: { key: AdminMenuKey; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { key: 'overview', label: 'Overview', icon: LayoutDashboard },
  { key: 'properties', label: 'Properties', icon: Building2 },
  { key: 'add-property', label: 'Add New Property', icon: PlusCircle },
  { key: 'for-rent', label: 'For Rent', icon: Home },
  { key: 'for-sale', label: 'For Sale', icon: Tag },
  { key: 'agents', label: 'Agents', icon: Users },
  { key: 'cities', label: 'Cities', icon: MapPin },
  { key: 'districts', label: 'Districts', icon: Globe },
  { key: 'customers', label: 'Customers', icon: Users },
  { key: 'messages', label: 'Messages', icon: MessageSquare },
  { key: 'website-editor', label: 'Website Editor', icon: FileText },
  { key: 'branding', label: 'Branding', icon: Palette },
  { key: 'media-library', label: 'Media Library', icon: Image },
  { key: 'testimonials', label: 'Testimonials', icon: Star },
  { key: 'reports', label: 'Reports & Analytics', icon: BarChart3 },
  { key: 'accounts', label: 'Administrator Accounts', icon: KeyRound },
  { key: 'security', label: 'Security', icon: ShieldCheck },
  { key: 'settings', label: 'General Settings', icon: Settings },
];

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  token,
  admin,
  onTokenRefreshed,
  onLogout,
  onViewPublicSite,
}) => {
  const [activeTab, setActiveTab] = useState<AdminMenuKey>('overview');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [toast, setToast] = useState('');

  const [overview, setOverview] = useState<AdminOverviewStats | null>(null);
  const [cities, setCities] = useState<(City & { counts?: { total: number; rent: number; sale: number } })[]>([]);
  const [agents, setAgents] = useState<(Agent & { propertyCount?: number })[]>([]);
  const [inquiries, setInquiries] = useState<Inquiry[]>([]);
  const [testimonials, setTestimonials] = useState<Testimonial[]>([]);
  const [settings, setSettings] = useState<SiteSettings | null>(null);
  const [media, setMedia] = useState<MediaAsset[]>([]);
  const [adminProfiles, setAdminProfiles] = useState<AdminProfile[]>([]);
  const [securityLogs, setSecurityLogs] = useState<ActivityLog[]>([]);

  // Properties table state
  const [propQuery, setPropQuery] = useState('');
  const [propCity, setPropCity] = useState('');
  const [propStatus, setPropStatus] = useState('');
  const [propPage, setPropPage] = useState(1);
  const [propList, setPropList] = useState<Property[]>([]);
  const [propTotal, setPropTotal] = useState(0);
  const [propTotalPages, setPropTotalPages] = useState(1);
  const [editingProperty, setEditingProperty] = useState<Property | null>(null);

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3200);
  };

  const authHeaders = { Authorization: `Bearer ${token}` };

  const refreshAll = useCallback(async () => {
    const [ovRes, ciRes, agRes, inqRes, teRes, seRes, meRes, secRes] = await Promise.all([
      fetch('/api/admin/overview', { headers: authHeaders }),
      fetch('/api/admin/cities', { headers: authHeaders }),
      fetch('/api/admin/agents', { headers: authHeaders }),
      fetch('/api/admin/inquiries', { headers: authHeaders }),
      fetch('/api/admin/testimonials', { headers: authHeaders }),
      fetch('/api/admin/settings', { headers: authHeaders }),
      fetch('/api/admin/media', { headers: authHeaders }),
      fetch('/api/admin/security', { headers: authHeaders }),
    ]);

    if (ovRes.status === 401) {
      onLogout();
      return;
    }

    const [ov, ci, ag, inq, te, se, me, sec] = await Promise.all([
      ovRes.json(),
      ciRes.json(),
      agRes.json(),
      inqRes.json(),
      teRes.json(),
      seRes.json(),
      meRes.json(),
      secRes.json(),
    ]);

    setOverview(ov);
    setCities(ci.cities || []);
    setAgents(ag.agents || []);
    setInquiries(inq.inquiries || []);
    setTestimonials(te.testimonials || []);
    setSettings(se.settings || null);
    setMedia(me.media || []);
    setAdminProfiles(sec.admins || []);
    setSecurityLogs(sec.recentSecurityLogs || []);
  }, [token]);

  const fetchPropertiesTable = useCallback(async () => {
    const params = new URLSearchParams();
    params.set('includeAllStatuses', 'true');
    if (propQuery) params.set('q', propQuery);
    if (propCity) params.set('city', propCity);
    if (activeTab === 'for-rent') params.set('purpose', 'rent');
    else if (activeTab === 'for-sale') params.set('purpose', 'sale');
    params.set('page', String(propPage));
    params.set('limit', '15');

    const res = await fetch(`/api/public/properties?${params.toString()}`);
    const data = await res.json();
    let items: Property[] = data.items || [];
    if (propStatus) {
      items = items.filter((p) => p.status === propStatus);
    }
    setPropList(items);
    setPropTotal(data.total || 0);
    setPropTotalPages(data.totalPages || 1);
  }, [propQuery, propCity, propStatus, propPage, activeTab]);

  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

  useEffect(() => {
    void fetchPropertiesTable();
  }, [fetchPropertiesTable]);

  const quickUpdateProperty = async (id: string, patch: Record<string, unknown>, message: string) => {
    const res = await fetch(`/api/admin/properties/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(patch),
    });
    if (res.ok) {
      notify(message);
      await Promise.all([fetchPropertiesTable(), refreshAll()]);
    }
  };

  const deleteProperty = async (id: string) => {
    const res = await fetch(`/api/admin/properties/${id}`, {
      method: 'DELETE',
      headers: authHeaders,
    });
    if (res.ok) {
      notify('Property deleted.');
      await Promise.all([fetchPropertiesTable(), refreshAll()]);
    }
  };

  const helpers = {
    token,
    currentAdmin: admin.username,
    notify,
    refreshAll,
  };

  return (
    <div className="min-h-screen bg-[#F8F9FB] text-[#0B1D3A] flex">
      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 transform bg-[#071327] text-slate-200 transition-transform duration-200 lg:static lg:translate-x-0 flex flex-col ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <BrandLogo siteName="ADMIN OFFICE" lightText compact />
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="text-slate-400 hover:text-white lg:hidden cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="border-b border-white/10 px-5 py-3 text-xs">
          <p className="font-bold text-white">{admin.displayName}</p>
          <p className="text-[#E6CF83]">{admin.role}</p>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-0.5">
          {MENU_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => {
                  setEditingProperty(null);
                  setActiveTab(item.key);
                  setPropPage(1);
                  setSidebarOpen(false);
                }}
                className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium transition-colors cursor-pointer ${
                  active ? 'bg-[#C9A227] font-bold text-[#0B1D3A]' : 'text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={onLogout}
            className="mt-2 flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-semibold text-red-300 hover:bg-red-500/15 hover:text-red-200 cursor-pointer"
          >
            <LogOut className="h-4 w-4 shrink-0" />
            <span>Logout</span>
          </button>
        </nav>
      </aside>

      {/* Main Content */}
      <div className="flex flex-1 flex-col min-w-0">
        <header className="sticky top-0 z-30 flex items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded-lg border border-slate-200 p-2 text-[#0B1D3A] lg:hidden cursor-pointer"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                FARSAMO REAL ESTATE – ADMIN OFFICE
              </p>
              <h1 className="text-sm font-bold text-[#0B1D3A]">
                {MENU_ITEMS.find((m) => m.key === activeTab)?.label || 'Dashboard'}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onViewPublicSite}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-[#0B1D3A] hover:bg-slate-50 whitespace-nowrap cursor-pointer"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>Public Website</span>
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B1D3A] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#143263] whitespace-nowrap cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Logout</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {/* 1. OVERVIEW */}
          {activeTab === 'overview' && overview && (
            <div className="space-y-6">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {[
                  { label: 'Total Properties', value: overview.totalProperties, sub: `${overview.activeListings} active` },
                  { label: 'Properties For Sale', value: overview.forSale, sub: `${overview.soldProperties} sold` },
                  { label: 'Properties For Rent', value: overview.forRent, sub: `${overview.rentedProperties} rented` },
                  { label: 'Cities & Agents', value: `${overview.totalCities} / ${overview.totalAgents}`, sub: `${overview.unreadInquiries} new inquiries` },
                ].map((kpi) => (
                  <div key={kpi.label} className="rounded-xl border border-slate-200 bg-white p-5">
                    <p className="text-xs font-medium text-slate-500">{kpi.label}</p>
                    <p className="mt-1 font-mono-num text-3xl font-bold text-[#0B1D3A]">{kpi.value}</p>
                    <p className="mt-1 text-xs text-[#C9A227] font-semibold">{kpi.sub}</p>
                  </div>
                ))}
              </div>

              <div className="grid gap-6 lg:grid-cols-2">
                <div className="rounded-xl border border-slate-200 bg-white p-6">
                  <h3 className="text-sm font-bold text-[#0B1D3A]">Top Cities Inventory</h3>
                  <div className="mt-4 space-y-2.5">
                    {overview.topCities.slice(0, 7).map((c) => (
                      <div key={c.slug} className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span className="font-medium text-[#0B1D3A]">{c.cityName}</span>
                          <span className="font-mono-num text-slate-600">
                            {c.rent} Rent · {c.sale} Sale
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                          <div className="h-full bg-[#C9A227]" style={{ width: `${Math.min(100, c.total)}%` }} />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-6">
                  <h3 className="text-sm font-bold text-[#0B1D3A]">Recent Activities</h3>
                  <div className="mt-3 space-y-2.5 text-xs">
                    {overview.recentActivities.slice(0, 8).map((act) => (
                      <div key={act.id} className="flex items-start justify-between gap-3 border-b border-slate-100 pb-2">
                        <div>
                          <span className="font-semibold text-[#0B1D3A]">{act.actor}</span>{' '}
                          <span className="text-slate-600">{act.action}</span>
                          <p className="text-[11px] text-[#C9A227]">{act.target}</p>
                        </div>
                        <span className="font-mono-num text-[11px] text-slate-400 shrink-0">
                          {new Date(act.timestamp).toLocaleDateString()}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-6">
                <div className="mb-4 flex items-center justify-between">
                  <h3 className="text-sm font-bold text-[#0B1D3A]">Latest Property Submissions</h3>
                  <button
                    type="button"
                    onClick={() => setActiveTab('properties')}
                    className="text-xs font-semibold text-[#0B1D3A] hover:text-[#C9A227] cursor-pointer"
                  >
                    Manage All →
                  </button>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 text-slate-500">
                      <tr>
                        <th className="py-2 font-semibold">Title</th>
                        <th className="py-2 font-semibold">City</th>
                        <th className="py-2 font-semibold">Type</th>
                        <th className="py-2 font-semibold text-right">Price</th>
                        <th className="py-2 font-semibold text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {overview.latestProperties.map((p) => (
                        <tr key={p.id}>
                          <td className="py-2.5 font-medium text-[#0B1D3A]">{p.titleEn}</td>
                          <td className="py-2.5 text-slate-600">{p.cityName}</td>
                          <td className="py-2.5 capitalize">{p.purpose}</td>
                          <td className="py-2.5 text-right font-mono-num font-semibold">{formatUsd(p.price)}</td>
                          <td className="py-2.5 text-right capitalize">{p.status}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* 2, 3, 4, 5. PROPERTIES / ADD / FOR RENT / FOR SALE */}
          {(activeTab === 'properties' || activeTab === 'for-rent' || activeTab === 'for-sale') &&
            (editingProperty ? (
              <AdminPropertyEditor
                initialProperty={editingProperty}
                cities={cities}
                agents={agents}
                media={media}
                token={token}
                onSaved={async () => {
                  setEditingProperty(null);
                  notify('Property updated.');
                  await Promise.all([fetchPropertiesTable(), refreshAll()]);
                }}
                onCancel={() => setEditingProperty(null)}
                onMediaUploaded={(asset) => setMedia((prev) => [asset, ...prev])}
              />
            ) : (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-xl font-bold text-[#0B1D3A]">
                      {activeTab === 'for-rent'
                        ? 'Properties For Rent'
                        : activeTab === 'for-sale'
                        ? 'Properties For Sale'
                        : 'All Properties'} ({propTotal})
                    </h2>
                    <p className="text-xs text-slate-500">
                      Edit, verify, feature, switch rent/sale, mark sold/rented, or replace demo listings.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingProperty(null);
                      setActiveTab('add-property');
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B1D3A] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
                  >
                    <PlusCircle className="h-4 w-4" /> Add New Property
                  </button>
                </div>

                <div className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-4">
                  <div className="relative sm:col-span-2">
                    <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
                    <input
                      type="text"
                      placeholder="Search title, district, city..."
                      value={propQuery}
                      onChange={(e) => {
                        setPropQuery(e.target.value);
                        setPropPage(1);
                      }}
                      className="w-full rounded-lg border border-slate-300 py-2 pr-3 pl-9 text-xs"
                    />
                  </div>
                  <select
                    value={propCity}
                    onChange={(e) => {
                      setPropCity(e.target.value);
                      setPropPage(1);
                    }}
                    className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  >
                    <option value="">All 25 Cities</option>
                    {cities.map((c) => (
                      <option key={c.id} value={c.slug}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                  <select
                    value={propStatus}
                    onChange={(e) => setPropStatus(e.target.value)}
                    className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  >
                    <option value="">All Statuses</option>
                    <option value="active">Active</option>
                    <option value="pending">Pending</option>
                    <option value="rented">Rented</option>
                    <option value="sold">Sold</option>
                  </select>
                </div>

                <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                      <tr>
                        <th className="px-4 py-3 font-semibold">Property</th>
                        <th className="px-4 py-3 font-semibold">Location</th>
                        <th className="px-4 py-3 font-semibold">Purpose</th>
                        <th className="px-4 py-3 font-semibold text-right">Price</th>
                        <th className="px-4 py-3 font-semibold">Status</th>
                        <th className="px-4 py-3 font-semibold">Verification</th>
                        <th className="px-4 py-3 font-semibold text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {propList.map((p) => (
                        <tr key={p.id} className="hover:bg-slate-50">
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-3">
                              <img
                                src={resolveAssetUrl(p.images[0])}
                                alt={p.titleEn}
                                referrerPolicy="no-referrer"
                                className="h-10 w-14 rounded object-cover shrink-0"
                              />
                              <div className="min-w-0 max-w-[240px]">
                                <p className="truncate font-semibold text-[#0B1D3A]">{p.titleEn}</p>
                                <p className="text-[11px] text-slate-500">{p.category}</p>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3 text-slate-600">
                            {p.district}, {p.cityName}
                          </td>
                          <td className="px-4 py-3">
                            <button
                              type="button"
                              onClick={() =>
                                quickUpdateProperty(
                                  p.id,
                                  { purpose: p.purpose === 'rent' ? 'sale' : 'rent' },
                                  'Switched listing between rent and sale.',
                                )
                              }
                              className="rounded border border-slate-200 px-2 py-0.5 font-semibold uppercase hover:bg-slate-100 cursor-pointer"
                            >
                              {p.purpose}
                            </button>
                          </td>
                          <td className="px-4 py-3 text-right font-mono-num font-bold text-[#0B1D3A]">
                            {formatUsd(p.price)}
                          </td>
                          <td className="px-4 py-3">
                            <select
                              value={p.status}
                              onChange={(e) =>
                                quickUpdateProperty(p.id, { status: e.target.value }, `Marked property ${e.target.value}.`)
                              }
                              className="rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold capitalize"
                            >
                              <option value="active">Active</option>
                              <option value="pending">Pending</option>
                              <option value="rented">Rented</option>
                              <option value="sold">Sold</option>
                            </select>
                          </td>
                          <td className="px-4 py-3">
                            <button
                              type="button"
                              onClick={() =>
                                quickUpdateProperty(
                                  p.id,
                                  {
                                    verificationStatus: p.verificationStatus === 'verified' ? 'demo' : 'verified',
                                    isDemo: p.verificationStatus === 'verified',
                                  },
                                  'Updated verification badge.',
                                )
                              }
                              className={`rounded px-2 py-0.5 text-[11px] font-semibold cursor-pointer ${
                                p.verificationStatus === 'verified'
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : 'bg-amber-50 text-amber-800'
                              }`}
                            >
                              {p.verificationStatus === 'verified' ? 'Verified' : p.isDemo ? 'Demo' : 'Pending'}
                            </button>
                          </td>
                          <td className="px-4 py-3 text-right whitespace-nowrap space-x-2">
                            <button
                              type="button"
                              onClick={() =>
                                quickUpdateProperty(
                                  p.id,
                                  { featured: !p.featured },
                                  !p.featured ? 'Featured on homepage.' : 'Removed from featured.',
                                )
                              }
                              className={`text-xs font-semibold cursor-pointer ${
                                p.featured ? 'text-[#C9A227]' : 'text-slate-400 hover:text-[#0B1D3A]'
                              }`}
                              title="Toggle Featured"
                            >
                              ★
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingProperty(p)}
                              className="inline-flex items-center gap-1 text-[#0B1D3A] font-semibold hover:underline cursor-pointer"
                            >
                              <Edit3 className="h-3.5 w-3.5" /> Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteProperty(p.id)}
                              className="inline-flex items-center gap-1 text-red-600 font-semibold hover:underline cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" /> Delete
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {propTotalPages > 1 && (
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-500">
                      Page {propPage} of {propTotalPages}
                    </span>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={propPage <= 1}
                        onClick={() => setPropPage((p) => Math.max(1, p - 1))}
                        className="rounded border border-slate-300 bg-white px-3 py-1.5 font-semibold disabled:opacity-40 cursor-pointer"
                      >
                        Previous
                      </button>
                      <button
                        type="button"
                        disabled={propPage >= propTotalPages}
                        onClick={() => setPropPage((p) => Math.min(propTotalPages, p + 1))}
                        className="rounded border border-slate-300 bg-white px-3 py-1.5 font-semibold disabled:opacity-40 cursor-pointer"
                      >
                        Next
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ))}

          {activeTab === 'add-property' && (
            <AdminPropertyEditor
              cities={cities}
              agents={agents}
              media={media}
              token={token}
              onSaved={async () => {
                notify('New property listing published.');
                setActiveTab('properties');
                await Promise.all([fetchPropertiesTable(), refreshAll()]);
              }}
              onCancel={() => setActiveTab('properties')}
              onMediaUploaded={(asset) => setMedia((prev) => [asset, ...prev])}
            />
          )}

          {activeTab === 'agents' && (
            <AgentsTab agents={agents} cities={cities} properties={propList} helpers={helpers} />
          )}

          {activeTab === 'cities' && <CitiesTab cities={cities} mode="cities" helpers={helpers} />}
          {activeTab === 'districts' && <CitiesTab cities={cities} mode="districts" helpers={helpers} />}

          {activeTab === 'customers' && <InquiriesTab inquiries={inquiries} mode="customers" helpers={helpers} />}
          {activeTab === 'messages' && <InquiriesTab inquiries={inquiries} mode="messages" helpers={helpers} />}

          {activeTab === 'website-editor' && settings && (
            <SettingsEditorTab settings={settings} media={media} cities={cities} mode="website" helpers={helpers} />
          )}
          {activeTab === 'branding' && settings && (
            <SettingsEditorTab settings={settings} media={media} cities={cities} mode="branding" helpers={helpers} />
          )}
          {activeTab === 'settings' && settings && (
            <SettingsEditorTab settings={settings} media={media} cities={cities} mode="general" helpers={helpers} />
          )}

          {activeTab === 'media-library' && <MediaLibraryTab media={media} helpers={helpers} />}
          {activeTab === 'testimonials' && <TestimonialsTab testimonials={testimonials} helpers={helpers} />}
          {activeTab === 'reports' && overview && <ReportsTab overview={overview} cities={cities} />}

          {(activeTab === 'accounts' || activeTab === 'security') && settings && (
            <SecurityAndAccountsTab
              mode={activeTab}
              admins={adminProfiles}
              logs={securityLogs}
              settings={settings}
              helpers={helpers}
              onTokenRefreshed={onTokenRefreshed}
            />
          )}
        </main>
      </div>

      {toast && (
        <div className="fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-lg bg-[#0B1D3A] px-4 py-2.5 text-xs font-semibold text-white shadow-xl">
          <CheckCircle2 className="h-4 w-4 text-[#E6CF83]" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
};
