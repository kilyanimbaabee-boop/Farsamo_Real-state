/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { PublicPlatform } from './components/PublicPlatform';
import { AdminLogin } from './components/admin/AdminLogin';
import { AdminDashboard } from './components/admin/AdminDashboard';

interface AdminSession {
  token: string;
  admin: {
    username: 'Abdikhabir' | 'Mohamed';
    displayName: string;
    role: 'Super Administrator';
    lastLoginAt: string | null;
  };
}

export default function App() {
  const [mode, setMode] = useState<'public' | 'admin'>('public');
  // Bearer session token kept strictly in JS/React memory (never localStorage/sessionStorage)
  const [adminSession, setAdminSession] = useState<AdminSession | null>(null);

  const handleLogout = async () => {
    if (adminSession?.token) {
      try {
        await fetch('/api/auth/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${adminSession.token}` },
        });
      } catch {
        // ignore network errors on logout
      }
    }
    setAdminSession(null);
  };

  if (mode === 'admin') {
    if (!adminSession) {
      return (
        <AdminLogin
          onSuccess={(session) => setAdminSession(session)}
          onExit={() => setMode('public')}
        />
      );
    }

    return (
      <AdminDashboard
        token={adminSession.token}
        admin={adminSession.admin}
        onTokenRefreshed={(newToken) =>
          setAdminSession((prev) => (prev ? { ...prev, token: newToken } : null))
        }
        onLogout={handleLogout}
        onViewPublicSite={() => setMode('public')}
      />
    );
  }

  return <PublicPlatform onOpenAdmin={() => setMode('admin')} />;
}
