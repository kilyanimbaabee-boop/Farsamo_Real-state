import React, { useEffect, useState } from 'react';
import { ArrowLeft, KeyRound, Lock, ShieldCheck, UserCheck } from 'lucide-react';
import type { AdminProfile, AuthUser } from '../../shared/types';
import { apiUrl, fetchBackendJson, getApiBaseUrl, StaticHostingUnavailableError } from '../../lib/apiClient';
import { BrandLogo } from '../BrandLogo';

interface AuthSession {
  token: string;
  user: AuthUser;
}

interface AdminLoginProps {
  onSuccess: (session: AuthSession) => void;
  onExit: () => void;
}

export const AdminLogin: React.FC<AdminLoginProps> = ({ onSuccess, onExit }) => {
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [needsInitialSetup, setNeedsInitialSetup] = useState(false);
  const [admins, setAdmins] = useState<AdminProfile[]>([]);

  // First-run password claim state
  const [abdikhabbirPass, setAbdikhabbirPass] = useState('');
  const [mohamedPass, setMohamedPass] = useState('');

  // Login state
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [staticMode, setStaticMode] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const loadAuthStatus = async () => {
    setLoadingStatus(true);
    setStaticMode(false);
    setError('');
    try {
      const data = await fetchBackendJson<{ needsInitialSetup: boolean; admins: AdminProfile[] }>('/api/auth/status');
      setNeedsInitialSetup(Boolean(data.needsInitialSetup));
      setAdmins(data.admins || []);
    } catch (err) {
      if (err instanceof StaticHostingUnavailableError) {
        setStaticMode(true);
      } else {
        setError('Unable to reach Admin authentication service.');
      }
    } finally {
      setLoadingStatus(false);
    }
  };

  useEffect(() => {
    void loadAuthStatus();
  }, []);

  const handleBootstrap = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await fetch(apiUrl('/api/auth/bootstrap'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          abdikhabbirPassword: abdikhabbirPass,
          mohamedPassword: mohamedPass,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to initialize administrator accounts');
      setNeedsInitialSetup(false);
      setAdmins(data.admins || []);
      setUsername('Abdikhabbir');
      setPassword('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Initialization failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await fetch(apiUrl('/api/auth/login'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: username.trim(), password }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Login failed');
      const user: AuthUser = data.user || {
        username: data.admin.username,
        displayName: data.admin.displayName,
        role: 'super_admin',
        roleLabel: 'Super Administrator',
        permissions: ['properties', 'agents', 'cities', 'inquiries', 'media', 'testimonials', 'reports'],
        isSuperAdmin: true,
        lastLoginAt: data.admin.lastLoginAt,
      };
      onSuccess({ token: data.token, user });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setSubmitting(false);
    }
  };

  const configuredApiUrl = getApiBaseUrl();

  return (
    <div className="min-h-screen bg-[#071327] flex flex-col justify-center px-4 py-12">
      <div className="mx-auto w-full max-w-md">
        <div className="mb-6 flex items-center justify-between">
          <button
            type="button"
            onClick={onExit}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-300 hover:text-white cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Public Website</span>
          </button>
          <span className="text-[11px] font-semibold uppercase tracking-widest text-[#E6CF83]">
            Private Office
          </span>
        </div>

        <div className="rounded-2xl border border-white/10 bg-white p-7 shadow-2xl sm:p-8">
          <div className="mb-6 border-b border-slate-100 pb-5">
            <BrandLogo siteName="FARSAMO REAL ESTATE" compact />
            <h1 className="mt-4 font-display text-2xl font-bold text-[#0B1D3A]">
              FARSAMO REAL ESTATE – ADMIN OFFICE
            </h1>
            <p className="mt-1 text-xs text-slate-500">
              Restricted portal for authorized Super Administrators (Abdikhabbir &amp; Mohamed) and assigned staff accounts.
            </p>
          </div>

          {loadingStatus ? (
            <div className="py-10 text-center text-sm text-slate-500">Verifying Admin Office security...</div>
          ) : staticMode ? (
            <div className="space-y-4">
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-950 space-y-2">
                <p className="font-bold text-sm text-[#0B1D3A]">
                  {configuredApiUrl ? 'Backend Server Unreachable' : 'Backend API URL Not Configured'}
                </p>
                <p className="leading-relaxed">
                  {configuredApiUrl
                    ? `Could not reach the backend server at ${configuredApiUrl}. Please ensure the Express server is running and CORS allows this site.`
                    : 'The public FARSAMO REAL ESTATE website (25 Somalia cities & 1,250 listings) is active. To connect the Admin Office on GitHub Pages, deploy the Node.js Express backend (e.g., on Render) and set VITE_API_BASE_URL in your GitHub Actions variables.'}
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => void loadAuthStatus()}
                  className="flex-1 rounded-lg border border-[#0B1D3A] px-4 py-3 text-sm font-bold text-[#0B1D3A] transition-colors hover:bg-slate-50 cursor-pointer"
                >
                  Retry Connection
                </button>
                <button
                  type="button"
                  onClick={onExit}
                  className="flex-1 rounded-lg bg-[#0B1D3A] px-4 py-3 text-sm font-bold text-white transition-colors hover:bg-[#143263] cursor-pointer"
                >
                  Public Website
                </button>
              </div>
            </div>
          ) : needsInitialSetup ? (
            <form onSubmit={handleBootstrap} className="space-y-4">
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
                <p className="font-semibold flex items-center gap-1.5">
                  <KeyRound className="h-4 w-4 text-amber-700" />
                  First-Run Super Administrator Password Setup
                </p>
                <p className="mt-1 leading-relaxed">
                  Set initial passwords (min. 8 characters) for both authorized Super Administrators. Passwords are
                  hashed with bcrypt on the server and this setup locks permanently once completed.
                </p>
              </div>

              {error && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  {error}
                </div>
              )}

              {!admins.find((a) => a.username === 'Abdikhabbir')?.hasPasswordSet && (
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#0B1D3A]">
                    Abdikhabbir — Initial Password
                  </label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={abdikhabbirPass}
                    onChange={(e) => setAbdikhabbirPass(e.target.value)}
                    placeholder="Minimum 8 characters"
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#0B1D3A] focus:outline-none"
                  />
                </div>
              )}

              {!admins.find((a) => a.username === 'Mohamed')?.hasPasswordSet && (
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#0B1D3A]">
                    Mohamed — Initial Password
                  </label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={mohamedPass}
                    onChange={(e) => setMohamedPass(e.target.value)}
                    placeholder="Minimum 8 characters"
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#0B1D3A] focus:outline-none"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-lg bg-[#0B1D3A] px-4 py-3 text-sm font-bold text-white hover:bg-[#143263] cursor-pointer"
              >
                {submitting ? 'Securing Accounts...' : 'Activate Super Administrator Accounts'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleLogin} className="space-y-4">
              {error && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
                  {error}
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-semibold text-[#0B1D3A]">
                  Administrator or User Username
                </label>
                <div className="relative">
                  <UserCheck className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    required
                    autoComplete="username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="Abdikhabbir, Mohamed, or staff username"
                    className="w-full rounded-lg border border-slate-300 py-2.5 pr-3.5 pl-9 text-sm focus:border-[#0B1D3A] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[#0B1D3A]">Password</label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-slate-400" />
                  <input
                    type="password"
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full rounded-lg border border-slate-300 py-2.5 pr-3.5 pl-9 text-sm focus:border-[#0B1D3A] focus:outline-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-lg bg-[#0B1D3A] px-4 py-3 text-sm font-bold text-white transition-colors hover:bg-[#143263] cursor-pointer"
              >
                {submitting ? 'Authenticating...' : 'Sign In to Admin Office'}
              </button>

              <div className="flex items-center gap-2 pt-2 text-[11px] text-slate-500">
                <ShieldCheck className="h-4 w-4 shrink-0 text-[#C9A227]" />
                <span>Protected by bcrypt hashing, JWT session tokens, and login lockout protection.</span>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
