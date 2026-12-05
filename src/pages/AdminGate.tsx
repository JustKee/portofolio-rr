import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { AdminDashboard } from '../components/admin/AdminDashboard';
import { AdminLogin } from '../components/admin/AdminLogin';
import { adminApi, publicApi } from '../lib/api';
import type { AdminAuthStatus } from '../types/portfolio';
import { NotFound } from './NotFound';

export function AdminGate() {
  const location = useLocation();
  const [routeState, setRouteState] = useState<'checking' | 'valid' | 'invalid'>('checking');
  const [authStatus, setAuthStatus] = useState<AdminAuthStatus | null>(null);

  useEffect(() => {
    let active = true;
    setRouteState('checking');
    setAuthStatus(null);

    publicApi
      .checkSecretRoute(location.pathname)
      .then(async (res) => {
        if (!active) return;
        if (!res.isAdminRoute) {
          setRouteState('invalid');
          return;
        }
        setRouteState('valid');
        const status = await adminApi.getAuthStatus();
        if (active) setAuthStatus(status);
      })
      .catch(() => {
        if (active) setRouteState('invalid');
      });

    return () => {
      active = false;
    };
  }, [location.pathname]);

  useEffect(() => {
    if (routeState !== 'valid') return;
    const prevTitle = document.title;
    document.title = 'Admin Workspace';
    let robots = document.querySelector<HTMLMetaElement>('meta[name="robots"]');
    let created = false;
    const prevContent = robots?.getAttribute('content') || '';
    if (!robots) {
      robots = document.createElement('meta');
      robots.setAttribute('name', 'robots');
      document.head.appendChild(robots);
      created = true;
    }
    robots.setAttribute('content', 'noindex, nofollow, noarchive');

    return () => {
      document.title = prevTitle;
      if (created && robots) {
        robots.remove();
      } else if (robots) {
        robots.setAttribute('content', prevContent);
      }
    };
  }, [routeState]);

  if (routeState === 'checking' || (routeState === 'valid' && !authStatus)) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--bg)] text-[var(--text)]">
        <div className="skeleton-bar h-4 w-32" aria-label="Loading" />
      </div>
    );
  }

  if (routeState === 'invalid') {
    return <NotFound />;
  }

  if (!authStatus?.authenticated || !authStatus.username) {
    return (
      <AdminLogin
        configured={Boolean(authStatus?.configured)}
        envHashInvalid={Boolean(authStatus?.envHashInvalid)}
        onAuthenticated={(username) =>
          setAuthStatus((prev) =>
            prev
              ? { ...prev, configured: true, authenticated: true, username }
              : {
                  configured: true,
                  source: 'db',
                  authenticated: true,
                  username,
                  expiresAt: null,
                  csrfToken: '',
                }
          )
        }
      />
    );
  }

  return (
    <AdminDashboard
      username={authStatus.username}
      onLoggedOut={() =>
        setAuthStatus((prev) =>
          prev
            ? { ...prev, authenticated: false, username: null }
            : null
        )
      }
    />
  );
}
