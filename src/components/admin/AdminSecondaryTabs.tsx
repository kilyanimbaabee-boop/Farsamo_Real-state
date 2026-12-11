import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Edit3,
  ImagePlus,
  KeyRound,
  MapPin,
  MessageCircle,
  Plus,
  Save,
  Shield,
  Star,
  Trash2,
  Upload,
  UserCheck,
  UserPlus,
  UserX,
} from 'lucide-react';
import type {
  ActivityLog,
  AdminOverviewStats,
  AdminProfile,
  Agent,
  City,
  Inquiry,
  ManagedUser,
  MediaAsset,
  Property,
  SiteSettings,
  Testimonial,
  UserPermission,
} from '../../shared/types';
import { apiUrl } from '../../lib/apiClient';
import { formatUsd } from '../../lib/i18n';
import { resolveAssetUrl } from '../../lib/assets';
import { BrandLogo } from '../BrandLogo';
import { auth, db, handleFirestoreError, OperationType, signInWithGoogle } from '../../lib/firebase';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';

export interface AdminTabHelpers {
  token: string;
  currentAdmin: string;
  isSuperAdmin?: boolean;
  notify: (msg: string) => void;
  refreshAll: () => Promise<void>;
}

// ---------------------------------------------------------------------------
// 6. AGENTS MANAGEMENT
// ---------------------------------------------------------------------------
export const AgentsTab: React.FC<{
  agents: (Agent & { propertyCount?: number })[];
  cities: City[];
  properties: Property[];
  helpers: AdminTabHelpers;
}> = ({ agents, cities, properties, helpers }) => {
  const [editing, setEditing] = useState<Partial<Agent> | null>(null);
  const [assigningAgent, setAssigningAgent] = useState<Agent | null>(null);
  const [selectedPropIds, setSelectedPropIds] = useState<string[]>([]);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !editing) return;
    setUploadingPhoto(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('Read failed'));
        reader.readAsDataURL(file);
      });
      const res = await fetch(apiUrl('/api/admin/media'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${helpers.token}` },
        body: JSON.stringify({ name: `Agent-${file.name}`, category: 'agent', dataUrl }),
      });
      const data = await res.json();
      if (res.ok) setEditing({ ...editing, photoUrl: data.asset.url });
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleSaveAgent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing?.name || !editing.phone) return;
    const isUpdate = Boolean(editing.id);
    const res = await fetch(apiUrl(isUpdate ? `/api/admin/agents/${editing.id}` : '/api/admin/agents'), {
      method: isUpdate ? 'PUT' : 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${helpers.token}` },
      body: JSON.stringify(editing),
    });
    if (res.ok) {
      setEditing(null);
      helpers.notify(isUpdate ? 'Agent updated.' : 'New agent added.');
      await helpers.refreshAll();
    }
  };

  const toggleActive = async (agent: Agent) => {
    await fetch(apiUrl(`/api/admin/agents/${agent.id}`), {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${helpers.token}` },
      body: JSON.stringify({ active: !agent.active }),
    });
    helpers.notify(`${agent.name} ${!agent.active ? 'activated' : 'deactivated'}.`);
    await helpers.refreshAll();
  };

  const deleteAgent = async (agent: Agent) => {
    await fetch(apiUrl(`/api/admin/agents/${agent.id}`), {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${helpers.token}` },
    });
    helpers.notify(`Deleted agent ${agent.name}.`);
    await helpers.refreshAll();
  };

  const openAssign = (agent: Agent) => {
    setAssigningAgent(agent);
    setSelectedPropIds(properties.filter((p) => p.agentId === agent.id).map((p) => p.id));
  };

  const saveAssignments = async () => {
    if (!assigningAgent) return;
    await fetch(apiUrl(`/api/admin/agents/${assigningAgent.id}`), {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${helpers.token}` },
      body: JSON.stringify({ assignedPropertyIds: selectedPropIds }),
    });
    setAssigningAgent(null);
    helpers.notify(`Updated property assignments for ${assigningAgent.name}.`);
    await helpers.refreshAll();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-[#0B1D3A]">Agents Management ({agents.length})</h2>
          <p className="text-xs text-slate-500">Manage advisor profiles, photos, active statuses, and assigned listings.</p>
        </div>
        <button
          type="button"
          onClick={() =>
            setEditing({
              name: '',
              roleSo: 'La-taliyaha Guryaha',
              roleEn: 'Property Advisor',
              phone: '+252 61 ',
              whatsapp: '25261',
              email: '',
              city: cities[0]?.name || 'Mogadishu',
              bioSo: '',
              bioEn: '',
              experienceYears: 5,
              photoUrl: '/src/assets/images/agent_somali_executive_1796972417701.jpg',
              active: true,
            })
          }
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B1D3A] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          <span>Add Agent</span>
        </button>
      </div>

      {editing && (
        <form onSubmit={handleSaveAgent} className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
          <h3 className="text-base font-bold text-[#0B1D3A]">{editing.id ? 'Edit Agent' : 'Add New Agent'}</h3>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <input
              type="text"
              required
              placeholder="Full Name"
              value={editing.name || ''}
              onChange={(e) => setEditing({ ...editing, name: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              type="text"
              required
              placeholder="Phone (+252 ...)"
              value={editing.phone || ''}
              onChange={(e) => setEditing({ ...editing, phone: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              type="text"
              placeholder="WhatsApp (digits only)"
              value={editing.whatsapp || ''}
              onChange={(e) => setEditing({ ...editing, whatsapp: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              type="email"
              placeholder="Email"
              value={editing.email || ''}
              onChange={(e) => setEditing({ ...editing, email: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <select
              value={editing.city || 'Mogadishu'}
              onChange={(e) => setEditing({ ...editing, city: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              {cities.map((c) => (
                <option key={c.id} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
            <input
              type="number"
              min={0}
              placeholder="Years Experience"
              value={editing.experienceYears ?? 5}
              onChange={(e) => setEditing({ ...editing, experienceYears: Number(e.target.value) })}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              type="text"
              placeholder="Role (Somali)"
              value={editing.roleSo || ''}
              onChange={(e) => setEditing({ ...editing, roleSo: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              type="text"
              placeholder="Role (English)"
              value={editing.roleEn || ''}
              onChange={(e) => setEditing({ ...editing, roleEn: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <label className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold cursor-pointer">
              <Upload className="h-4 w-4" />
              <span>{uploadingPhoto ? 'Uploading...' : 'Upload Profile Photo'}</span>
              <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
            </label>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <textarea
              rows={2}
              placeholder="Biography (Somali)"
              value={editing.bioSo || ''}
              onChange={(e) => setEditing({ ...editing, bioSo: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <textarea
              rows={2}
              placeholder="Biography (English)"
              value={editing.bioEn || ''}
              onChange={(e) => setEditing({ ...editing, bioEn: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex gap-2">
            <button type="submit" className="rounded-lg bg-[#0B1D3A] px-4 py-2 text-xs font-semibold text-white cursor-pointer">
              Save Agent
            </button>
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {assigningAgent && (
        <div className="rounded-2xl border border-[#C9A227] bg-white p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-[#0B1D3A]">
              Assign Properties to {assigningAgent.name}
            </h3>
            <button
              type="button"
              onClick={saveAssignments}
              className="rounded-lg bg-[#0B1D3A] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
            >
              Save Assignments ({selectedPropIds.length})
            </button>
          </div>
          <div className="max-h-64 overflow-y-auto grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {properties.slice(0, 60).map((p) => {
              const checked = selectedPropIds.includes(p.id);
              return (
                <label key={p.id} className="flex items-center gap-2 rounded-lg border border-slate-200 p-2 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() =>
                      setSelectedPropIds((prev) =>
                        checked ? prev.filter((id) => id !== p.id) : [...prev, p.id],
                      )
                    }
                  />
                  <span className="truncate">{p.titleEn}</span>
                </label>
              );
            })}
          </div>
        </div>
      )}

      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {agents.map((ag) => (
          <div key={ag.id} className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-center gap-3.5">
              <img
                src={resolveAssetUrl(ag.photoUrl)}
                alt={ag.name}
                referrerPolicy="no-referrer"
                className="h-14 w-14 rounded-full object-cover border border-slate-200"
              />
              <div className="min-w-0 flex-1">
                <h3 className="truncate text-sm font-bold text-[#0B1D3A]">{ag.name}</h3>
                <p className="truncate text-xs text-slate-500">{ag.city} · {ag.phone}</p>
                <p className="text-xs font-semibold text-[#C9A227]">
                  {ag.propertyCount ?? 0} assigned · {ag.active ? 'Active' : 'Inactive'}
                </p>
              </div>
            </div>
            <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-3">
              <button
                type="button"
                onClick={() => setEditing(ag)}
                className="inline-flex items-center gap-1 rounded border border-slate-200 px-2.5 py-1 text-xs font-medium hover:bg-slate-50 cursor-pointer"
              >
                <Edit3 className="h-3 w-3" /> Edit
              </button>
              <button
                type="button"
                onClick={() => openAssign(ag)}
                className="rounded border border-slate-200 px-2.5 py-1 text-xs font-medium hover:bg-slate-50 cursor-pointer"
              >
                Assign Properties
              </button>
              <button
                type="button"
                onClick={() => toggleActive(ag)}
                className="inline-flex items-center gap-1 rounded border border-slate-200 px-2.5 py-1 text-xs font-medium hover:bg-slate-50 cursor-pointer"
              >
                {ag.active ? <UserX className="h-3 w-3" /> : <UserCheck className="h-3 w-3" />}
                <span>{ag.active ? 'Deactivate' : 'Activate'}</span>
              </button>
              <button
                type="button"
                onClick={() => deleteAgent(ag)}
                className="inline-flex items-center gap-1 rounded border border-red-200 px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50 cursor-pointer"
              >
                <Trash2 className="h-3 w-3" /> Delete
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

// ---------------------------------------------------------------------------
// 7 & 8. CITIES & DISTRICTS MANAGEMENT
// ---------------------------------------------------------------------------
export const CitiesTab: React.FC<{
  cities: (City & { counts?: { total: number; rent: number; sale: number } })[];
  mode: 'cities' | 'districts';
  helpers: AdminTabHelpers;
}> = ({ cities, mode, helpers }) => {
  const [editingCity, setEditingCity] = useState<Partial<City> | null>(null);
  const [selectedCityId, setSelectedCityId] = useState(cities[0]?.id || '');
  const [newDistrict, setNewDistrict] = useState('');

  const activeCity = cities.find((c) => c.id === selectedCityId) || cities[0];

  const saveCity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCity?.name) return;
    const isUpdate = Boolean(editingCity.id);
    const res = await fetch(apiUrl(isUpdate ? `/api/admin/cities/${editingCity.id}` : '/api/admin/cities'), {
      method: isUpdate ? 'PUT' : 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${helpers.token}` },
      body: JSON.stringify(editingCity),
    });
    if (res.ok) {
      setEditingCity(null);
      helpers.notify(isUpdate ? 'City updated.' : 'City created.');
      await helpers.refreshAll();
    }
  };

  const deleteCity = async (city: City) => {
    await fetch(apiUrl(`/api/admin/cities/${city.id}`), {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${helpers.token}` },
    });
    helpers.notify(`Deleted ${city.name}.`);
    await helpers.refreshAll();
  };

  const addDistrict = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCity || !newDistrict.trim()) return;
    const updated = Array.from(new Set([...activeCity.districts, newDistrict.trim()]));
    await fetch(apiUrl(`/api/admin/cities/${activeCity.id}`), {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${helpers.token}` },
      body: JSON.stringify({ districts: updated }),
    });
    setNewDistrict('');
    helpers.notify(`Added district to ${activeCity.name}.`);
    await helpers.refreshAll();
  };

  const removeDistrict = async (districtName: string) => {
    if (!activeCity) return;
    const updated = activeCity.districts.filter((d) => d !== districtName);
    await fetch(apiUrl(`/api/admin/cities/${activeCity.id}`), {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${helpers.token}` },
      body: JSON.stringify({ districts: updated }),
    });
    helpers.notify(`Removed district ${districtName}.`);
    await helpers.refreshAll();
  };

  if (mode === 'districts') {
    return (
      <div className="space-y-6">
        <div>
          <h2 className="text-xl font-bold text-[#0B1D3A]">Districts Management</h2>
          <p className="text-xs text-slate-500">Add or remove districts inside each of Somalia’s cities.</p>
        </div>
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <label className="mb-2 block text-xs font-bold uppercase text-slate-500">Select City</label>
            <div className="max-h-[420px] space-y-1 overflow-y-auto">
              {cities.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedCityId(c.id)}
                  className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs font-medium cursor-pointer ${
                    c.id === activeCity?.id ? 'bg-[#0B1D3A] text-white' : 'hover:bg-slate-100 text-[#0B1D3A]'
                  }`}
                >
                  <span>{c.name} ({c.nameSo})</span>
                  <span className="font-mono-num opacity-75">{c.districts.length}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-2">
            {activeCity && (
              <>
                <h3 className="text-lg font-bold text-[#0B1D3A]">
                  {activeCity.name} Districts ({activeCity.districts.length})
                </h3>
                <form onSubmit={addDistrict} className="mt-4 flex gap-2">
                  <input
                    type="text"
                    required
                    placeholder="New district name..."
                    value={newDistrict}
                    onChange={(e) => setNewDistrict(e.target.value)}
                    className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                  <button
                    type="submit"
                    className="rounded-lg bg-[#0B1D3A] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
                  >
                    Add District
                  </button>
                </form>

                <div className="mt-5 grid gap-2 sm:grid-cols-2">
                  {activeCity.districts.map((dist) => (
                    <div
                      key={dist}
                      className="flex items-center justify-between rounded-lg border border-slate-200 px-3.5 py-2.5 text-sm"
                    >
                      <span className="font-medium text-[#0B1D3A]">{dist}</span>
                      <button
                        type="button"
                        onClick={() => removeDistrict(dist)}
                        className="text-red-600 hover:text-red-800 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-[#0B1D3A]">Somalia Cities ({cities.length})</h2>
          <p className="text-xs text-slate-500">Add, edit, or delete cities and configure coordinates.</p>
        </div>
        <button
          type="button"
          onClick={() =>
            setEditingCity({
              name: '',
              nameSo: '',
              region: '',
              lat: 5.1521,
              lng: 46.1996,
              districts: ['Central', 'Horseed'],
              descriptionSo: '',
              descriptionEn: '',
              featured: false,
            })
          }
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B1D3A] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          <span>Add City</span>
        </button>
      </div>

      {editingCity && (
        <form onSubmit={saveCity} className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
          <h3 className="text-base font-bold text-[#0B1D3A]">{editingCity.id ? 'Edit City' : 'Add City'}</h3>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <input
              type="text"
              required
              placeholder="City Name (English)"
              value={editingCity.name || ''}
              onChange={(e) => setEditingCity({ ...editingCity, name: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              type="text"
              placeholder="City Name (Somali)"
              value={editingCity.nameSo || ''}
              onChange={(e) => setEditingCity({ ...editingCity, nameSo: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              type="text"
              placeholder="Region"
              value={editingCity.region || ''}
              onChange={(e) => setEditingCity({ ...editingCity, region: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              type="number"
              step="0.0001"
              placeholder="Latitude"
              value={editingCity.lat ?? 5.1521}
              onChange={(e) => setEditingCity({ ...editingCity, lat: Number(e.target.value) })}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              type="number"
              step="0.0001"
              placeholder="Longitude"
              value={editingCity.lng ?? 46.1996}
              onChange={(e) => setEditingCity({ ...editingCity, lng: Number(e.target.value) })}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <label className="flex items-center gap-2 text-xs font-semibold text-[#0B1D3A]">
              <input
                type="checkbox"
                checked={Boolean(editingCity.featured)}
                onChange={(e) => setEditingCity({ ...editingCity, featured: e.target.checked })}
              />
              <span>Popular Homepage City</span>
            </label>
          </div>
          <div className="flex gap-2">
            <button type="submit" className="rounded-lg bg-[#0B1D3A] px-4 py-2 text-xs font-semibold text-white cursor-pointer">
              Save City
            </button>
            <button
              type="button"
              onClick={() => setEditingCity(null)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
            <tr>
              <th className="px-4 py-3 font-semibold">City</th>
              <th className="px-4 py-3 font-semibold">Region</th>
              <th className="px-4 py-3 font-semibold">Districts</th>
              <th className="px-4 py-3 font-semibold text-right">Rent</th>
              <th className="px-4 py-3 font-semibold text-right">Sale</th>
              <th className="px-4 py-3 font-semibold text-right">Total</th>
              <th className="px-4 py-3 font-semibold text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {cities.map((c) => (
              <tr key={c.id} className="hover:bg-slate-50">
                <td className="px-4 py-3 font-semibold text-[#0B1D3A]">
                  {c.name} <span className="text-slate-400 font-normal">({c.nameSo})</span>
                </td>
                <td className="px-4 py-3 text-slate-600">{c.region}</td>
                <td className="px-4 py-3 text-slate-600 max-w-xs truncate">{c.districts.join(', ')}</td>
                <td className="px-4 py-3 text-right font-mono-num">{c.counts?.rent ?? 0}</td>
                <td className="px-4 py-3 text-right font-mono-num">{c.counts?.sale ?? 0}</td>
                <td className="px-4 py-3 text-right font-mono-num font-bold text-[#0B1D3A]">{c.counts?.total ?? 0}</td>
                <td className="px-4 py-3 text-right whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => setEditingCity(c)}
                    className="mr-2 text-[#0B1D3A] hover:underline cursor-pointer"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteCity(c)}
                    className="text-red-600 hover:underline cursor-pointer"
                  >
                    Delete
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

// ---------------------------------------------------------------------------
// 9 & 10. CUSTOMERS & MESSAGES
// ---------------------------------------------------------------------------
export const InquiriesTab: React.FC<{
  inquiries: Inquiry[];
  mode: 'customers' | 'messages';
  helpers: AdminTabHelpers;
}> = ({ inquiries, mode, helpers }) => {
  const [filterStatus, setFilterStatus] = useState('all');

  const customers = useMemo(() => {
    const map = new Map<string, { name: string; phone: string; email: string; count: number; lastDate: string }>();
    for (const inq of inquiries) {
      const key = inq.customerPhone;
      const existing = map.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        map.set(key, {
          name: inq.customerName,
          phone: inq.customerPhone,
          email: inq.customerEmail,
          count: 1,
          lastDate: inq.createdAt,
        });
      }
    }
    return Array.from(map.values());
  }, [inquiries]);

  const updateStatus = async (id: string, status: 'new' | 'contacted' | 'closed') => {
    await fetch(apiUrl(`/api/admin/inquiries/${id}`), {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${helpers.token}` },
      body: JSON.stringify({ status }),
    });
    helpers.notify(`Inquiry marked ${status}.`);
    await helpers.refreshAll();
  };

  const removeInquiry = async (id: string) => {
    await fetch(apiUrl(`/api/admin/inquiries/${id}`), {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${helpers.token}` },
    });
    helpers.notify('Message deleted.');
    await helpers.refreshAll();
  };

  if (mode === 'customers') {
    return (
      <div className="space-y-4">
        <h2 className="text-xl font-bold text-[#0B1D3A]">Customers Directory ({customers.length})</h2>
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
              <tr>
                <th className="px-4 py-3 font-semibold">Customer Name</th>
                <th className="px-4 py-3 font-semibold">Phone / WhatsApp</th>
                <th className="px-4 py-3 font-semibold">Email</th>
                <th className="px-4 py-3 font-semibold text-right">Inquiries</th>
                <th className="px-4 py-3 font-semibold text-right">Last Activity</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {customers.map((c) => (
                <tr key={c.phone} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-semibold text-[#0B1D3A]">{c.name}</td>
                  <td className="px-4 py-3 font-mono-num">{c.phone}</td>
                  <td className="px-4 py-3 text-slate-600">{c.email || '—'}</td>
                  <td className="px-4 py-3 text-right font-mono-num font-bold">{c.count}</td>
                  <td className="px-4 py-3 text-right text-slate-500">{new Date(c.lastDate).toLocaleDateString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  const filtered = filterStatus === 'all' ? inquiries : inquiries.filter((i) => i.status === filterStatus);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-bold text-[#0B1D3A]">Customer Messages &amp; Inquiries ({filtered.length})</h2>
        <select
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium"
        >
          <option value="all">All Statuses</option>
          <option value="new">New</option>
          <option value="contacted">Contacted</option>
          <option value="closed">Closed</option>
        </select>
      </div>

      <div className="space-y-3">
        {filtered.map((inq) => (
          <div key={inq.id} className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-sm font-bold text-[#0B1D3A]">{inq.customerName}</p>
                <p className="text-xs text-slate-500">
                  {inq.customerPhone} {inq.customerEmail ? `· ${inq.customerEmail}` : ''} ·{' '}
                  {new Date(inq.createdAt).toLocaleString()}
                </p>
                <p className="mt-1 text-xs font-semibold text-[#C9A227]">{inq.propertyTitle}</p>
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={inq.status}
                  onChange={(e) => updateStatus(inq.id, e.target.value as 'new' | 'contacted' | 'closed')}
                  className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-semibold"
                >
                  <option value="new">New</option>
                  <option value="contacted">Contacted</option>
                  <option value="closed">Closed</option>
                </select>
                <a
                  href={`https://wa.me/${inq.customerPhone.replace(/[^0-9]/g, '')}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white"
                >
                  <MessageCircle className="h-3 w-3" /> Reply
                </a>
                <button
                  type="button"
                  onClick={() => removeInquiry(inq.id)}
                  className="rounded-lg border border-red-200 p-1.5 text-red-600 hover:bg-red-50 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
            <p className="mt-3 rounded-lg bg-slate-50 p-3 text-sm text-slate-700">{inq.message}</p>
          </div>
        ))}
      </div>
    </div>
  );
};

// ---------------------------------------------------------------------------
// 11, 12, 18. WEBSITE EDITOR, BRANDING, GENERAL SETTINGS
// ---------------------------------------------------------------------------
export const SettingsEditorTab: React.FC<{
  settings: SiteSettings;
  media: MediaAsset[];
  cities: City[];
  mode: 'website' | 'branding' | 'general';
  helpers: AdminTabHelpers;
}> = ({ settings, media, cities, mode, helpers }) => {
  const [draft, setDraft] = useState<SiteSettings>(settings);
  const [saving, setSaving] = useState(false);

  const handleUploadAsset = async (field: 'logoUrl' | 'faviconUrl' | 'heroImageUrl', category: 'logo' | 'banner') => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) return;
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('Failed'));
        reader.readAsDataURL(file);
      });
      const res = await fetch(apiUrl('/api/admin/media'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${helpers.token}` },
        body: JSON.stringify({ name: `${field}-${file.name}`, category, dataUrl }),
      });
      const data = await res.json();
      if (res.ok) {
        setDraft((prev) => ({ ...prev, [field]: data.asset.url }));
        helpers.notify('Asset uploaded and selected. Click Publish Changes to publish.');
      }
    };
    input.click();
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch(apiUrl('/api/admin/settings'), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${helpers.token}` },
        body: JSON.stringify(draft),
      });
      if (res.ok) {
        helpers.notify('Website configuration published live.');
        await helpers.refreshAll();
      } else {
        const err = await res.json().catch(() => ({}));
        helpers.notify(err.error || 'Only Super Administrators can update website settings.');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-[#0B1D3A]">
            {mode === 'branding'
              ? 'Logo & Branding Studio'
              : mode === 'website'
              ? 'Website & Homepage Editor'
              : 'General & Contact Settings'}
          </h2>
          <p className="text-xs text-slate-500">All saved changes update the public website automatically.</p>
        </div>
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B1D3A] px-5 py-2.5 text-xs font-semibold text-white cursor-pointer"
        >
          <Save className="h-4 w-4" />
          <span>{saving ? 'Publishing...' : 'Publish Changes'}</span>
        </button>
      </div>

      {mode === 'branding' && (
        <div className="space-y-6">
          {/* Live Branding Preview */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6">
            <p className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-500">Live Header Preview</p>
            <div
              className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 px-6 py-4"
              style={{ backgroundColor: draft.surfaceColor }}
            >
              <BrandLogo
                siteName={draft.siteName}
                logoUrl={draft.logoUrl}
                primaryColor={draft.primaryColor}
                accentColor={draft.accentColor}
              />
              <span
                className="rounded-lg px-4 py-2 text-xs font-semibold text-white"
                style={{ backgroundColor: draft.primaryColor }}
              >
                {draft.taglineSo}
              </span>
            </div>
          </div>

          <div className="grid gap-6 rounded-2xl border border-slate-200 bg-white p-6 md:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Website Brand Name</label>
              <input
                type="text"
                value={draft.siteName}
                onChange={(e) => setDraft({ ...draft, siteName: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Tagline (Somali)</label>
              <input
                type="text"
                value={draft.taglineSo}
                onChange={(e) => setDraft({ ...draft, taglineSo: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Primary Color (Navy)</label>
              <div className="flex gap-2">
                <input
                  type="color"
                  value={draft.primaryColor}
                  onChange={(e) => setDraft({ ...draft, primaryColor: e.target.value })}
                  className="h-10 w-14 rounded border border-slate-300"
                />
                <input
                  type="text"
                  value={draft.primaryColor}
                  onChange={(e) => setDraft({ ...draft, primaryColor: e.target.value })}
                  className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-num"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Accent Color (Gold)</label>
              <div className="flex gap-2">
                <input
                  type="color"
                  value={draft.accentColor}
                  onChange={(e) => setDraft({ ...draft, accentColor: e.target.value })}
                  className="h-10 w-14 rounded border border-slate-300"
                />
                <input
                  type="text"
                  value={draft.accentColor}
                  onChange={(e) => setDraft({ ...draft, accentColor: e.target.value })}
                  className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-num"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Display Font</label>
              <select
                value={draft.fontDisplay}
                onChange={(e) => setDraft({ ...draft, fontDisplay: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="Cormorant Garamond">Cormorant Garamond</option>
                <option value="Playfair Display">Playfair Display</option>
                <option value="Plus Jakarta Sans">Plus Jakarta Sans</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Body Font</label>
              <select
                value={draft.fontBody}
                onChange={(e) => setDraft({ ...draft, fontBody: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="Plus Jakarta Sans">Plus Jakarta Sans</option>
                <option value="DM Sans">DM Sans</option>
                <option value="Manrope">Manrope</option>
              </select>
            </div>
            <div className="md:col-span-2 flex flex-wrap gap-3 pt-2">
              <button
                type="button"
                onClick={() => handleUploadAsset('logoUrl', 'logo')}
                className="inline-flex items-center gap-2 rounded-lg bg-[#0B1D3A] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                <Upload className="h-4 w-4" /> Upload New Logo
              </button>
              {draft.logoUrl && (
                <button
                  type="button"
                  onClick={() => setDraft({ ...draft, logoUrl: '' })}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold cursor-pointer"
                >
                  Reset to Default SVG Logo
                </button>
              )}
              <button
                type="button"
                onClick={() => handleUploadAsset('faviconUrl', 'logo')}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold cursor-pointer"
              >
                <Upload className="h-4 w-4" /> Upload Favicon
              </button>
            </div>
          </div>
        </div>
      )}

      {mode === 'website' && (
        <div className="space-y-6 rounded-2xl border border-slate-200 bg-white p-6">
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Hero Title (Somali)</label>
              <input
                type="text"
                value={draft.heroTitleSo}
                onChange={(e) => setDraft({ ...draft, heroTitleSo: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Hero Title (English)</label>
              <input
                type="text"
                value={draft.heroTitleEn}
                onChange={(e) => setDraft({ ...draft, heroTitleEn: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Hero Subtitle (Somali)</label>
              <textarea
                rows={3}
                value={draft.heroSubtitleSo}
                onChange={(e) => setDraft({ ...draft, heroSubtitleSo: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Hero Subtitle (English)</label>
              <textarea
                rows={3}
                value={draft.heroSubtitleEn}
                onChange={(e) => setDraft({ ...draft, heroSubtitleEn: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="border-t border-slate-100 pt-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700">Hero Background Image</label>
                <p className="text-xs text-slate-500 truncate max-w-md">{draft.heroImageUrl}</p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => handleUploadAsset('heroImageUrl', 'banner')}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B1D3A] px-3.5 py-2 text-xs font-semibold text-white cursor-pointer"
                >
                  <ImagePlus className="h-4 w-4" /> Upload Hero Image
                </button>
                <select
                  value={draft.heroImageUrl}
                  onChange={(e) => setDraft({ ...draft, heroImageUrl: e.target.value })}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
                >
                  {media.map((m) => (
                    <option key={m.id} value={m.url}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <div className="border-t border-slate-100 pt-4 grid gap-4 md:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Top Banner Text (Somali)</label>
              <input
                type="text"
                value={draft.bannerTextSo}
                onChange={(e) => setDraft({ ...draft, bannerTextSo: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Top Banner Text (English)</label>
              <input
                type="text"
                value={draft.bannerTextEn}
                onChange={(e) => setDraft({ ...draft, bannerTextEn: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#0B1D3A]">
              <input
                type="checkbox"
                checked={draft.bannerVisible}
                onChange={(e) => setDraft({ ...draft, bannerVisible: e.target.checked })}
              />
              <span>Display Top Announcement Banner</span>
            </label>
          </div>

          <div className="border-t border-slate-100 pt-4">
            <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-500">
              Popular Cities on Homepage
            </h3>
            <div className="flex flex-wrap gap-2">
              {cities.map((c) => {
                const active = draft.popularCitySlugs.includes(c.slug);
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() =>
                      setDraft({
                        ...draft,
                        popularCitySlugs: active
                          ? draft.popularCitySlugs.filter((s) => s !== c.slug)
                          : [...draft.popularCitySlugs, c.slug],
                      })
                    }
                    className={`rounded-lg border px-3 py-1.5 text-xs font-medium cursor-pointer ${
                      active ? 'border-[#0B1D3A] bg-[#0B1D3A] text-white' : 'border-slate-200 bg-slate-50 text-slate-700'
                    }`}
                  >
                    {c.name}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="border-t border-slate-100 pt-4">
            <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-500">Navigation Menu</h3>
            <div className="space-y-2">
              {draft.navItems.map((nav, idx) => (
                <div key={nav.id} className="grid gap-2 sm:grid-cols-4 items-center">
                  <input
                    type="text"
                    value={nav.labelSo}
                    onChange={(e) => {
                      const next = [...draft.navItems];
                      next[idx] = { ...nav, labelSo: e.target.value };
                      setDraft({ ...draft, navItems: next });
                    }}
                    className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                  />
                  <input
                    type="text"
                    value={nav.labelEn}
                    onChange={(e) => {
                      const next = [...draft.navItems];
                      next[idx] = { ...nav, labelEn: e.target.value };
                      setDraft({ ...draft, navItems: next });
                    }}
                    className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                  />
                  <label className="inline-flex items-center gap-2 text-xs">
                    <input
                      type="checkbox"
                      checked={nav.visible}
                      onChange={(e) => {
                        const next = [...draft.navItems];
                        next[idx] = { ...nav, visible: e.target.checked };
                        setDraft({ ...draft, navItems: next });
                      }}
                    />
                    <span>Visible</span>
                  </label>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {mode === 'general' && (
        <div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Default Language</label>
              <select
                value={draft.defaultLanguage}
                onChange={(e) => setDraft({ ...draft, defaultLanguage: e.target.value as 'so' | 'en' })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="so">Somali (Primary)</option>
                <option value="en">English (Secondary)</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Official Email</label>
              <input
                type="email"
                value={draft.contactEmail}
                onChange={(e) => setDraft({ ...draft, contactEmail: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Primary Phone</label>
              <input
                type="text"
                value={draft.contactPhone}
                onChange={(e) => setDraft({ ...draft, contactPhone: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Secondary Phone</label>
              <input
                type="text"
                value={draft.contactPhoneSecondary}
                onChange={(e) => setDraft({ ...draft, contactPhoneSecondary: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Official WhatsApp (digits)</label>
              <input
                type="text"
                value={draft.whatsappNumber}
                onChange={(e) => setDraft({ ...draft, whatsappNumber: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Office Address (Somali)</label>
              <input
                type="text"
                value={draft.officeAddressSo}
                onChange={(e) => setDraft({ ...draft, officeAddressSo: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Footer Text (Somali)</label>
              <input
                type="text"
                value={draft.footerTextSo}
                onChange={(e) => setDraft({ ...draft, footerTextSo: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Footer Text (English)</label>
              <input
                type="text"
                value={draft.footerTextEn}
                onChange={(e) => setDraft({ ...draft, footerTextEn: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>
        </div>
      )}
    </form>
  );
};

// ---------------------------------------------------------------------------
// 13. MEDIA LIBRARY
// ---------------------------------------------------------------------------
export const MediaLibraryTab: React.FC<{
  media: MediaAsset[];
  helpers: AdminTabHelpers;
}> = ({ media, helpers }) => {
  const [catFilter, setCatFilter] = useState('all');
  const [uploadCat, setUploadCat] = useState<'property' | 'agent' | 'logo' | 'banner'>('property');
  const [uploading, setUploading] = useState(false);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files?.length) return;
    setUploading(true);
    try {
      for (const file of Array.from(files)) {
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const r = new FileReader();
          r.onload = () => resolve(String(r.result));
          r.onerror = () => reject(new Error('Read error'));
          r.readAsDataURL(file);
        });
        await fetch(apiUrl('/api/admin/media'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${helpers.token}` },
          body: JSON.stringify({ name: file.name, category: uploadCat, dataUrl }),
        });
      }
      helpers.notify('Media asset(s) uploaded to server storage.');
      await helpers.refreshAll();
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const deleteAsset = async (id: string) => {
    await fetch(apiUrl(`/api/admin/media/${id}`), {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${helpers.token}` },
    });
    helpers.notify('Media asset deleted.');
    await helpers.refreshAll();
  };

  const filtered = catFilter === 'all' ? media : media.filter((m) => m.category === catFilter);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-[#0B1D3A]">Media Library ({media.length})</h2>
          <p className="text-xs text-slate-500">Persistent server image storage for properties, agents, logos, and banners.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={uploadCat}
            onChange={(e) => setUploadCat(e.target.value as 'property' | 'agent' | 'logo' | 'banner')}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
          >
            <option value="property">Category: Property</option>
            <option value="agent">Category: Agent</option>
            <option value="logo">Category: Logo</option>
            <option value="banner">Category: Banner</option>
          </select>
          <label className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B1D3A] px-4 py-2 text-xs font-semibold text-white cursor-pointer">
            <ImagePlus className="h-4 w-4" />
            <span>{uploading ? 'Uploading...' : 'Upload Images'}</span>
            <input type="file" accept="image/*" multiple onChange={handleUpload} className="hidden" />
          </label>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {['all', 'property', 'agent', 'logo', 'banner'].map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => setCatFilter(c)}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold capitalize cursor-pointer ${
              catFilter === c ? 'bg-[#0B1D3A] text-white' : 'bg-white border border-slate-200 text-slate-600'
            }`}
          >
            {c}
          </button>
        ))}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
        {filtered.map((item) => (
          <div key={item.id} className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            <div className="aspect-[4/3] bg-slate-100">
              <img src={resolveAssetUrl(item.url)} alt={item.name} referrerPolicy="no-referrer" className="h-full w-full object-cover" />
            </div>
            <div className="p-3">
              <p className="truncate text-xs font-semibold text-[#0B1D3A]">{item.name}</p>
              <p className="mt-0.5 text-[11px] text-slate-500">
                {item.category} · {(item.sizeBytes / 1024).toFixed(0)} KB
              </p>
              <div className="mt-2.5 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (navigator.clipboard) void navigator.clipboard.writeText(item.url);
                    helpers.notify('Image URL copied.');
                  }}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0B1D3A] cursor-pointer"
                >
                  <Copy className="h-3 w-3" /> Copy URL
                </button>
                <button
                  type="button"
                  onClick={() => deleteAsset(item.id)}
                  className="text-red-600 hover:text-red-800 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

// ---------------------------------------------------------------------------
// 14. TESTIMONIALS
// ---------------------------------------------------------------------------
export const TestimonialsTab: React.FC<{
  testimonials: Testimonial[];
  helpers: AdminTabHelpers;
}> = ({ testimonials, helpers }) => {
  const [editing, setEditing] = useState<Partial<Testimonial> | null>(null);

  const saveTestimonial = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing?.name) return;
    const isUpdate = Boolean(editing.id);
    const res = await fetch(apiUrl(isUpdate ? `/api/admin/testimonials/${editing.id}` : '/api/admin/testimonials'), {
      method: isUpdate ? 'PUT' : 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${helpers.token}` },
      body: JSON.stringify(editing),
    });
    if (res.ok) {
      setEditing(null);
      helpers.notify('Testimonial saved.');
      await helpers.refreshAll();
    }
  };

  const deleteTestimonial = async (id: string) => {
    await fetch(apiUrl(`/api/admin/testimonials/${id}`), {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${helpers.token}` },
    });
    helpers.notify('Testimonial removed.');
    await helpers.refreshAll();
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold text-[#0B1D3A]">Customer Testimonials ({testimonials.length})</h2>
        <button
          type="button"
          onClick={() =>
            setEditing({ name: '', roleSo: '', roleEn: '', city: 'Mogadishu', quoteSo: '', quoteEn: '', rating: 5, published: true })
          }
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B1D3A] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
        >
          <Plus className="h-4 w-4" /> Add Testimonial
        </button>
      </div>

      {editing && (
        <form onSubmit={saveTestimonial} className="rounded-2xl border border-slate-200 bg-white p-6 space-y-3">
          <div className="grid gap-3 sm:grid-cols-3">
            <input
              type="text"
              required
              placeholder="Client Name"
              value={editing.name || ''}
              onChange={(e) => setEditing({ ...editing, name: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              type="text"
              placeholder="Role (Somali)"
              value={editing.roleSo || ''}
              onChange={(e) => setEditing({ ...editing, roleSo: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              type="text"
              placeholder="Role (English)"
              value={editing.roleEn || ''}
              onChange={(e) => setEditing({ ...editing, roleEn: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <textarea
              rows={2}
              required
              placeholder="Quote (Somali)"
              value={editing.quoteSo || ''}
              onChange={(e) => setEditing({ ...editing, quoteSo: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <textarea
              rows={2}
              placeholder="Quote (English)"
              value={editing.quoteEn || ''}
              onChange={(e) => setEditing({ ...editing, quoteEn: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex gap-2">
            <button type="submit" className="rounded-lg bg-[#0B1D3A] px-4 py-2 text-xs font-semibold text-white cursor-pointer">
              Save
            </button>
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        {testimonials.map((t) => (
          <div key={t.id} className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1 text-[#C9A227]">
                {Array.from({ length: t.rating }).map((_, i) => (
                  <Star key={i} className="h-3.5 w-3.5 fill-current" />
                ))}
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setEditing(t)}
                  className="text-xs font-semibold text-[#0B1D3A] cursor-pointer"
                >
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => deleteTestimonial(t.id)}
                  className="text-xs font-semibold text-red-600 cursor-pointer"
                >
                  Delete
                </button>
              </div>
            </div>
            <p className="mt-2 text-sm text-slate-700">“{t.quoteSo}”</p>
            <p className="mt-2 text-xs font-semibold text-[#0B1D3A]">
              {t.name} · <span className="text-slate-500 font-normal">{t.roleEn}</span>
            </p>
          </div>
        ))}
      </div>
    </div>
  );
};

// ---------------------------------------------------------------------------
// 15. REPORTS & ANALYTICS
// ---------------------------------------------------------------------------
export const ReportsTab: React.FC<{
  overview: AdminOverviewStats;
  cities: (City & { counts?: { total: number; rent: number; sale: number } })[];
}> = ({ overview, cities }) => {
  const maxCat = Math.max(1, ...overview.categoryBreakdown.map((c) => c.count));

  return (
    <div className="space-y-6">
      <h2 className="text-xl font-bold text-[#0B1D3A]">Portfolio Reports &amp; Analytics</h2>
      <div className="grid gap-4 sm:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Total Inventory</p>
          <p className="mt-1 font-mono-num text-2xl font-bold text-[#0B1D3A]">{overview.totalProperties}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Verified Real Listings</p>
          <p className="mt-1 font-mono-num text-2xl font-bold text-emerald-700">{overview.verifiedProperties}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Demo Sample Listings</p>
          <p className="mt-1 font-mono-num text-2xl font-bold text-amber-700">{overview.demoProperties}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Municipalities Covered</p>
          <p className="mt-1 font-mono-num text-2xl font-bold text-[#0B1D3A]">{overview.totalCities}</p>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <h3 className="text-sm font-bold text-[#0B1D3A]">Listings by Property Category</h3>
        <div className="mt-4 space-y-3">
          {overview.categoryBreakdown.map((row) => (
            <div key={row.category} className="space-y-1">
              <div className="flex justify-between text-xs">
                <span className="font-medium text-[#0B1D3A]">{row.category}</span>
                <span className="font-mono-num font-semibold text-slate-600">{row.count}</span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-[#0B1D3A]"
                  style={{ width: `${Math.round((row.count / maxCat) * 100)}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
            <tr>
              <th className="px-4 py-3 font-semibold">City</th>
              <th className="px-4 py-3 font-semibold">Region</th>
              <th className="px-4 py-3 font-semibold text-right">Rent</th>
              <th className="px-4 py-3 font-semibold text-right">Sale</th>
              <th className="px-4 py-3 font-semibold text-right">Total</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {cities.map((c) => (
              <tr key={c.id}>
                <td className="px-4 py-2.5 font-semibold text-[#0B1D3A]">{c.name}</td>
                <td className="px-4 py-2.5 text-slate-600">{c.region}</td>
                <td className="px-4 py-2.5 text-right font-mono-num">{c.counts?.rent ?? 0}</td>
                <td className="px-4 py-2.5 text-right font-mono-num">{c.counts?.sale ?? 0}</td>
                <td className="px-4 py-2.5 text-right font-mono-num font-bold">{c.counts?.total ?? 0}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

// ---------------------------------------------------------------------------
// 16 & 17. ADMINISTRATOR ACCOUNTS & SECURITY + REGISTERED USERS MANAGEMENT
// ---------------------------------------------------------------------------
const PERMISSION_LABELS: { key: UserPermission; label: string }[] = [
  { key: 'properties', label: 'Properties (Add / Edit / Delete)' },
  { key: 'agents', label: 'Agents Management' },
  { key: 'cities', label: 'Cities & Districts' },
  { key: 'inquiries', label: 'Customers & Inquiries' },
  { key: 'media', label: 'Media Library Uploads' },
  { key: 'testimonials', label: 'Customer Testimonials' },
  { key: 'reports', label: 'Reports & Analytics' },
];

export const UsersManagementTab: React.FC<{
  users: ManagedUser[];
  helpers: AdminTabHelpers;
}> = ({ users, helpers }) => {
  const [editing, setEditing] = useState<{
    id?: string;
    username: string;
    displayName: string;
    email: string;
    password: string;
    permissions: UserPermission[];
    active: boolean;
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [saving, setSaving] = useState(false);

  const togglePerm = (perm: UserPermission) => {
    if (!editing) return;
    const has = editing.permissions.includes(perm);
    setEditing({
      ...editing,
      permissions: has ? editing.permissions.filter((p) => p !== perm) : [...editing.permissions, perm],
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setErrorMsg('');
    setSaving(true);
    try {
      const isUpdate = Boolean(editing.id);
      const res = await fetch(apiUrl(isUpdate ? `/api/admin/users/${editing.id}` : '/api/admin/users'), {
        method: isUpdate ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${helpers.token}` },
        body: JSON.stringify(editing),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Failed to save user account.');
        return;
      }
      setEditing(null);
      helpers.notify(isUpdate ? 'User account updated.' : 'Ordinary user account created.');
      await helpers.refreshAll();
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (u: ManagedUser) => {
    const res = await fetch(apiUrl(`/api/admin/users/${u.id}`), {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${helpers.token}` },
      body: JSON.stringify({ active: !u.active }),
    });
    if (res.ok) {
      helpers.notify(`${u.username} ${!u.active ? 'activated' : 'deactivated'}.`);
      await helpers.refreshAll();
    }
  };

  const deleteUser = async (u: ManagedUser) => {
    const res = await fetch(apiUrl(`/api/admin/users/${u.id}`), {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${helpers.token}` },
    });
    if (res.ok) {
      helpers.notify(`Deleted user ${u.username}.`);
      await helpers.refreshAll();
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-[#0B1D3A]">Registered Staff &amp; Ordinary Users ({users.length})</h2>
          <p className="text-xs text-slate-500">
            Create ordinary user accounts and assign exact feature permissions. Ordinary users can never change site settings, logo, or administrator security.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setErrorMsg('');
            setEditing({
              username: '',
              displayName: '',
              email: '',
              password: '',
              permissions: ['properties', 'inquiries'],
              active: true,
            });
          }}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B1D3A] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
        >
          <UserPlus className="h-4 w-4" />
          <span>Create Ordinary User</span>
        </button>
      </div>

      {editing && (
        <form onSubmit={handleSave} className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
          <h3 className="text-base font-bold text-[#0B1D3A]">
            {editing.id ? `Edit User: ${editing.username}` : 'Create New Ordinary User'}
          </h3>
          {errorMsg && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {errorMsg}
            </div>
          )}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Username</label>
              <input
                type="text"
                required
                disabled={Boolean(editing.id)}
                placeholder="e.g., halima.staff"
                value={editing.username}
                onChange={(e) => setEditing({ ...editing, username: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Full Name</label>
              <input
                type="text"
                required
                placeholder="e.g., Halima Hassan"
                value={editing.displayName}
                onChange={(e) => setEditing({ ...editing, displayName: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Email</label>
              <input
                type="email"
                placeholder="staff@farsamorealestate.so"
                value={editing.email}
                onChange={(e) => setEditing({ ...editing, email: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                {editing.id ? 'Reset Password (optional)' : 'Password (min 8 chars)'}
              </label>
              <input
                type="password"
                required={!editing.id}
                minLength={editing.id && !editing.password ? undefined : 8}
                placeholder={editing.id ? 'Leave blank to keep current' : 'Minimum 8 characters'}
                value={editing.password}
                onChange={(e) => setEditing({ ...editing, password: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <p className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">
              Assigned Permissions (Ordinary User)
            </p>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {PERMISSION_LABELS.map((perm) => (
                <label
                  key={perm.key}
                  className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-[#0B1D3A] cursor-pointer hover:bg-slate-50"
                >
                  <input
                    type="checkbox"
                    checked={editing.permissions.includes(perm.key)}
                    onChange={() => togglePerm(perm.key)}
                  />
                  <span>{perm.label}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-4 pt-1">
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#0B1D3A] cursor-pointer">
              <input
                type="checkbox"
                checked={editing.active}
                onChange={(e) => setEditing({ ...editing, active: e.target.checked })}
              />
              <span>Account Active</span>
            </label>
          </div>

          <div className="flex gap-2">
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-[#0B1D3A] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
            >
              {saving ? 'Saving...' : editing.id ? 'Update User' : 'Create User'}
            </button>
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
            <tr>
              <th className="px-4 py-3 font-semibold">User</th>
              <th className="px-4 py-3 font-semibold">Role</th>
              <th className="px-4 py-3 font-semibold">Assigned Permissions</th>
              <th className="px-4 py-3 font-semibold">Status</th>
              <th className="px-4 py-3 font-semibold">Last Login</th>
              <th className="px-4 py-3 font-semibold text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {users.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                  No ordinary user accounts created yet. Only Super Administrators (Abdikhabbir &amp; Mohamed) currently have access.
                </td>
              </tr>
            ) : (
              users.map((u) => (
                <tr key={u.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <p className="font-semibold text-[#0B1D3A]">{u.displayName}</p>
                    <p className="text-[11px] text-slate-500 font-mono-num">
                      @{u.username} {u.email ? `· ${u.email}` : ''}
                    </p>
                  </td>
                  <td className="px-4 py-3 font-medium text-slate-700">Ordinary User</td>
                  <td className="px-4 py-3 max-w-xs">
                    {u.permissions.length === 0 ? (
                      <span className="text-slate-400">No permissions assigned</span>
                    ) : (
                      <div className="flex flex-wrap gap-1">
                        {u.permissions.map((perm) => (
                          <span
                            key={perm}
                            className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold capitalize text-[#0B1D3A]"
                          >
                            {perm}
                          </span>
                        ))}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`rounded px-2 py-0.5 text-[11px] font-semibold ${
                        u.active ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'
                      }`}
                    >
                      {u.active ? 'Active' : 'Disabled'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-slate-500">
                    {u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString() : 'Never'}
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap space-x-2">
                    <button
                      type="button"
                      onClick={() => {
                        setErrorMsg('');
                        setEditing({
                          id: u.id,
                          username: u.username,
                          displayName: u.displayName,
                          email: u.email,
                          password: '',
                          permissions: u.permissions,
                          active: u.active,
                        });
                      }}
                      className="text-[#0B1D3A] font-semibold hover:underline cursor-pointer"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleActive(u)}
                      className="text-amber-700 font-semibold hover:underline cursor-pointer"
                    >
                      {u.active ? 'Disable' : 'Enable'}
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteUser(u)}
                      className="text-red-600 font-semibold hover:underline cursor-pointer"
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export const SecurityAndAccountsTab: React.FC<{
  mode: 'accounts' | 'security';
  admins: AdminProfile[];
  logs: ActivityLog[];
  settings: SiteSettings;
  helpers: AdminTabHelpers;
  onTokenRefreshed: (newToken: string) => void;
}> = ({ mode, admins, logs, settings, helpers, onTokenRefreshed }) => {
  const [targetUsername, setTargetUsername] = useState<'Abdikhabbir' | 'Mohamed'>(
    helpers.currentAdmin === 'Mohamed' ? 'Mohamed' : 'Abdikhabbir',
  );
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [cloudSyncing, setCloudSyncing] = useState(false);

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg('');
    setErrorMsg('');
    const res = await fetch(apiUrl('/api/auth/change-password'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${helpers.token}` },
      body: JSON.stringify({ targetUsername, currentPassword, newPassword }),
    });
    const data = await res.json();
    if (!res.ok) {
      setErrorMsg(data.error || 'Password update failed');
      return;
    }
    if (data.token) onTokenRefreshed(data.token);
    setCurrentPassword('');
    setNewPassword('');
    setStatusMsg(`Password updated securely for ${targetUsername}.`);
    await helpers.refreshAll();
  };

  const syncSettingsToFirestore = async () => {
    setCloudSyncing(true);
    try {
      if (!auth.currentUser) {
        await signInWithGoogle();
      }
      await setDoc(doc(db, 'siteSettings', 'main'), {
        siteName: settings.siteName,
        tagline: settings.taglineSo,
        logoUrl: settings.logoUrl,
        primaryColor: settings.primaryColor,
        accentColor: settings.accentColor,
        heroTitle: settings.heroTitleSo,
        heroSubtitle: settings.heroSubtitleSo,
        phone: settings.contactPhone,
        whatsapp: settings.whatsappNumber,
        email: settings.contactEmail,
        isPublished: true,
        updatedAt: serverTimestamp(),
      });
      helpers.notify('Synced site settings to Cloud Firestore.');
    } catch (error) {
      try {
        handleFirestoreError(error, OperationType.WRITE, 'siteSettings/main');
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Cloud sync failed');
      }
    } finally {
      setCloudSyncing(false);
    }
  };

  return (
    <div className="space-y-6">
      <h2 className="text-xl font-bold text-[#0B1D3A]">
        {mode === 'accounts' ? 'Authorized Super Administrators' : 'Security & Audit Protection'}
      </h2>

      <div className="grid gap-4 sm:grid-cols-2">
        {admins.map((admin) => (
          <div key={admin.username} className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-[#0B1D3A]">{admin.displayName}</h3>
                <p className="text-xs font-semibold text-[#C9A227]">{admin.role}</p>
              </div>
              <span className="rounded-md bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
                Full Access
              </span>
            </div>
            <div className="mt-3 border-t border-slate-100 pt-3 text-xs text-slate-600 space-y-1">
              <p>Username: <span className="font-mono-num font-semibold text-[#0B1D3A]">{admin.username}</span></p>
              <p>
                Last Login:{' '}
                {admin.lastLoginAt ? new Date(admin.lastLoginAt).toLocaleString() : 'Not logged in yet'}
              </p>
            </div>
          </div>
        ))}
      </div>

      {/* Secure Password Change */}
      <form onSubmit={handlePasswordChange} className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
        <div className="flex items-center gap-2 text-sm font-bold text-[#0B1D3A]">
          <KeyRound className="h-4 w-4 text-[#C9A227]" />
          <span>Update Administrator Password</span>
        </div>
        {statusMsg && (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
            {statusMsg}
          </div>
        )}
        {errorMsg && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
            {errorMsg}
          </div>
        )}
        <div className="grid gap-3 sm:grid-cols-3">
          <select
            value={targetUsername}
            onChange={(e) => setTargetUsername(e.target.value as 'Abdikhabbir' | 'Mohamed')}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="Abdikhabbir">Abdikhabbir</option>
            <option value="Mohamed">Mohamed</option>
          </select>
          <input
            type="password"
            required
            placeholder="Your Current Password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            type="password"
            required
            minLength={8}
            placeholder="New Password (min 8 chars)"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <button
          type="submit"
          className="rounded-lg bg-[#0B1D3A] px-5 py-2 text-xs font-semibold text-white cursor-pointer"
        >
          Update Password
        </button>
      </form>

      {mode === 'security' && (
        <>
          <div className="rounded-xl border border-slate-200 bg-white p-5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h3 className="text-sm font-bold text-[#0B1D3A] flex items-center gap-2">
                <Shield className="h-4 w-4 text-[#C9A227]" /> Cloud Firestore Backup Sync
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                Optionally back up published branding &amp; site configuration to Firebase Firestore using Google Sign-In.
              </p>
            </div>
            <button
              type="button"
              disabled={cloudSyncing}
              onClick={syncSettingsToFirestore}
              className="rounded-lg border border-[#0B1D3A] px-4 py-2 text-xs font-semibold text-[#0B1D3A] hover:bg-[#0B1D3A] hover:text-white cursor-pointer"
            >
              {cloudSyncing ? 'Syncing...' : 'Sync Site Settings to Cloud'}
            </button>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <h3 className="mb-3 text-sm font-bold text-[#0B1D3A]">Recent Security &amp; Audit Log</h3>
            <div className="space-y-2 text-xs">
              {logs.map((log) => (
                <div key={log.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 py-2">
                  <div>
                    <span className="font-semibold text-[#0B1D3A]">{log.actor}</span>{' '}
                    <span className="text-slate-600">— {log.action}</span>{' '}
                    <span className="text-[#C9A227] font-medium">({log.target})</span>
                  </div>
                  <span className="font-mono-num text-slate-400">{new Date(log.timestamp).toLocaleString()}</span>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
};
