'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { apiRequest, ApiClientError } from '@/lib/api-client';
import type {
  ActiveClubSummary,
  AdSyncResponse,
  SchoolRole,
  SwitchRoleResponse,
  UserProfile,
} from '@/lib/types';

type MeResponse = {
  user: UserProfile;
  // Roli aktiv i sesionit aktual, roli maksimal nga AD dhe lista e roleve Multi-Group
  active_role: SchoolRole;
  primary_role: SchoolRole;
  available_roles: SchoolRole[];
  session_id: string;
  // Kontrata e unifikuar me authC /api/v1/auth/me -> clubC /internal/users/:userId/active-clubs
  active_clubs: ActiveClubSummary[];
  clubs_unavailable: boolean;
};

type SyncResult = {
  ok: boolean;
  message: string;
};

type AuthContextValue = {
  user: UserProfile | null;
  school_role: SchoolRole | null;
  primaryRole: SchoolRole | null;
  availableRoles: SchoolRole[];
  active_clubs: ActiveClubSummary[];
  unreadCount: number;
  loading: boolean;
  switchingRole: boolean;
  syncingAd: boolean;
  error: string | null;
  refreshAuth: () => Promise<void>;
  refreshUnreadCount: () => Promise<void>;
  setUnreadCount: (count: number) => void;
  switchRole: (role: SchoolRole) => Promise<void>;
  syncAdSelf: () => Promise<SyncResult>;
  logout: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [primaryRole, setPrimaryRole] = useState<SchoolRole | null>(null);
  const [availableRoles, setAvailableRoles] = useState<SchoolRole[]>([]);
  const [activeClubs, setActiveClubs] = useState<ActiveClubSummary[]>([]);
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(true);
  const [switchingRole, setSwitchingRole] = useState<boolean>(false);
  const [syncingAd, setSyncingAd] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const refreshUnreadCount = useCallback(async () => {
    try {
      const data = await apiRequest<{ unread_count: number }>(
        '/core/notifications?page=1&limit=1&unread_only=true',
      );
      setUnreadCount(data.unread_count ?? 0);
    } catch {
      // Mos blloko UI-ne nese njoftimet nuk jane ende gati
    }
  }, []);

  const refreshAuth = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const me = await apiRequest<MeResponse>('/auth/me');
      setUser(me.user);
      setPrimaryRole(me.primary_role ?? me.user.school_role);
      setAvailableRoles(
        Array.isArray(me.available_roles) && me.available_roles.length > 0
          ? me.available_roles
          : [me.user.school_role],
      );
      setActiveClubs(Array.isArray(me.active_clubs) ? me.active_clubs : []);
      await refreshUnreadCount();
    } catch (err) {
      setUser(null);
      setPrimaryRole(null);
      setAvailableRoles([]);
      setActiveClubs([]);
      if (err instanceof ApiClientError && err.status !== 401) {
        setError(err.message);
      }
    } finally {
      setLoading(false);
    }
  }, [refreshUnreadCount]);

  /**
   * Kalon rolin aktiv VETEM per kete sesion (Multi-Group AD), rifreskon kontekstin
   * e perdoruesit dhe ridrejton te /dashboard qe te mos mbetet ne faqe te paautorizuara.
   */
  const switchRole = useCallback(
    async (role: SchoolRole) => {
      if (!user || role === user.school_role || switchingRole) return;
      setSwitchingRole(true);
      setError(null);
      try {
        await apiRequest<SwitchRoleResponse>('/auth/switch-role', {
          method: 'POST',
          body: JSON.stringify({ role }),
        });
        await refreshAuth();
        if (typeof window !== 'undefined') {
          window.location.assign('/dashboard');
        }
      } catch (err) {
        setError(
          err instanceof ApiClientError
            ? err.message
            : 'Nuk u arrit kalimi i rolit.',
        );
      } finally {
        setSwitchingRole(false);
      }
    },
    [user, switchingRole, refreshAuth],
  );

  /**
   * Sinkronizon profilin dhe grupet e vete perdoruesit me Active Directory
   * dhe rifreskon kontekstin (p.sh. kur i shtohet/hiqet nje grup ne shkolle).
   */
  const syncAdSelf = useCallback(async (): Promise<SyncResult> => {
    setSyncingAd(true);
    try {
      const res = await apiRequest<AdSyncResponse>('/auth/sync-ad', {
        method: 'POST',
        body: JSON.stringify({ scope: 'self' }),
      });
      await refreshAuth();
      const first = res.results[0];
      if (first?.status === 'ad_unavailable') {
        return {
          ok: false,
          message: 'Active Directory nuk është i disponueshëm aktualisht.',
        };
      }
      if (res.role_changed_count > 0 || first?.reactivated) {
        return {
          ok: true,
          message: 'Profili u sinkronizua me AD dhe rolet u përditësuan.',
        };
      }
      return {
        ok: true,
        message: 'Profili u sinkronizua me Active Directory.',
      };
    } catch (err) {
      if (err instanceof ApiClientError && err.code === 'ACCOUNT_DISABLED') {
        setUser(null);
        setPrimaryRole(null);
        setAvailableRoles([]);
        setActiveClubs([]);
        if (typeof window !== 'undefined') {
          window.location.assign('/login');
        }
        return {
          ok: false,
          message: 'Llogaria juaj u çaktivizua në Active Directory.',
        };
      }
      return {
        ok: false,
        message:
          err instanceof ApiClientError
            ? err.message
            : 'Sinkronizimi me Active Directory dështoi.',
      };
    } finally {
      setSyncingAd(false);
    }
  }, [refreshAuth]);

  const logout = useCallback(async () => {
    try {
      await apiRequest('/auth/logout', { method: 'POST', skipAuthRefresh: true });
    } catch {
      // Vazhdo me pastrimin e gjendjes lokale
    }
    setUser(null);
    setPrimaryRole(null);
    setAvailableRoles([]);
    setActiveClubs([]);
    setUnreadCount(0);
    if (typeof window !== 'undefined') {
      window.location.assign('/login');
    }
  }, []);

  useEffect(() => {
    if (typeof window !== 'undefined' && window.location.pathname.startsWith('/login')) {
      setLoading(false);
      return;
    }
    void refreshAuth();
  }, [refreshAuth]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      school_role: user?.school_role ?? null,
      primaryRole,
      availableRoles,
      active_clubs: activeClubs,
      unreadCount,
      loading,
      switchingRole,
      syncingAd,
      error,
      refreshAuth,
      refreshUnreadCount,
      setUnreadCount,
      switchRole,
      syncAdSelf,
      logout,
    }),
    [
      user,
      primaryRole,
      availableRoles,
      activeClubs,
      unreadCount,
      loading,
      switchingRole,
      syncingAd,
      error,
      refreshAuth,
      refreshUnreadCount,
      switchRole,
      syncAdSelf,
      logout,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth duhet të përdoret brenda AuthProvider.');
  }
  return ctx;
}
