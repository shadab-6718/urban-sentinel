import React, { useEffect, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  BarChart3,
  Bell,
  CheckSquare,
  ClipboardCheck,
  Database,
  LayoutGrid,
  List,
  LogOut,
  Map as MapIcon,
  Newspaper,
  PanelLeft,
  Search,
  Settings,
  Shield,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { ThemeMode, useTheme } from '../context/ThemeContext';
import { api } from '../lib/api';
import { getSocket } from '../lib/socket';
import { dashboardOverviewQueryOptions } from '../lib/dashboardQueries';

interface DistrictOption {
  id: string;
  name: string;
  code: string;
  centerLat: number;
  centerLng: number;
}

interface IncidentOptionsResponse {
  data: {
    districts: DistrictOption[];
  };
}

interface LayoutProps {
  selectedDistrict: string;
  setSelectedDistrict: (d: string) => void;
  dateWindow: number;
  setDateWindow: (days: number) => void;
}

export function Layout({
  selectedDistrict,
  setSelectedDistrict,
  dateWindow,
  setDateWindow,
}: LayoutProps) {
  const { user, hasPerm, logout } = useAuth();
  const { theme, setTheme } = useTheme();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [collapsed, setCollapsed] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [realtimeToast, setRealtimeToast] = useState<string | null>(null);

  const { data: alertsData } = useQuery({
    queryKey: ['alerts-badge'],
    queryFn: async () => (await api.get('/alerts?status=ACTIVE')).data.data as Array<{ id: string }>,
  });

  const { data: notifMeta } = useQuery({
    queryKey: ['notifications-badge'],
    queryFn: async () => (await api.get('/notifications')).data.meta as { unreadCount?: number },
  });

  const {
    data: incidentOptions,
    isLoading: districtOptionsLoading,
    isError: districtOptionsError,
  } = useQuery({
    queryKey: ['incident-options'],
    queryFn: async () =>
      (await api.get<IncidentOptionsResponse>('/incidents/meta/options')).data.data,
  });

  const {
    data: datasetLabel,
    isLoading: datasetLabelLoading,
    isError: datasetLabelError,
  } = useQuery({
    ...dashboardOverviewQueryOptions(selectedDistrict, dateWindow),
    select: (response) => response.meta?.datasetLabel,
  });

  const districts = incidentOptions?.districts ?? [];

  useEffect(() => {
    if (
      incidentOptions &&
      selectedDistrict !== 'ALL' &&
      !districts.some((district) => district.id === selectedDistrict || district.name === selectedDistrict)
    ) {
      setSelectedDistrict('ALL');
    }
  }, [districts, incidentOptions, selectedDistrict, setSelectedDistrict]);

  const { data: searchResults } = useQuery({
    queryKey: ['global-search', searchTerm],
    enabled: searchOpen && searchTerm.trim().length >= 2,
    queryFn: async () => (await api.get(`/incidents?search=${encodeURIComponent(searchTerm)}&limit=6`)).data.data as Array<{ id: string; incidentCode: string; title: string; locality: string; districtName: string }>,
  });

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    const sock = getSocket();
    if (!sock) return;

    const handleEvent = (label: string) => () => {
      setRealtimeToast(label);
      setTimeout(() => setRealtimeToast(null), 4000);
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['incidents'] });
      queryClient.invalidateQueries({ queryKey: ['alerts'] });
      queryClient.invalidateQueries({ queryKey: ['alerts-badge'] });
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      queryClient.invalidateQueries({ queryKey: ['notifications-badge'] });
      queryClient.invalidateQueries({ queryKey: ['geo-incidents'] });
    };

    sock.on('incident:created', handleEvent('New incident recorded in Telangana grid'));
    sock.on('incident:verified', handleEvent('Incident verification status updated'));
    sock.on('alert:generated', handleEvent('Early warning signal generated'));
    sock.on('notification:created', handleEvent('New operational notification received'));

    return () => {
      sock.off('incident:created');
      sock.off('incident:verified');
      sock.off('alert:generated');
      sock.off('notification:created');
    };
  }, [queryClient]);

  const activeAlertCount = alertsData?.length ?? 0;
  const unreadCount = notifMeta?.unreadCount ?? 0;
  const sourceUnavailable = datasetLabelError || (!datasetLabelLoading && !datasetLabel);
  const sourceMessage = datasetLabelLoading
    ? 'CHECKING APPLICATION DATA SOURCE…'
    : sourceUnavailable
      ? 'DATA SOURCE STATUS UNAVAILABLE — CHECK API CONNECTION'
      : datasetLabel === 'DATABASE'
        ? 'DATABASE RECORDS — LIVE APPLICATION DATA'
        : datasetLabel;
  const districtOptionLabel = districtOptionsLoading
    ? 'All Telangana (loading districts...)'
    : districtOptionsError
      ? 'All Telangana (district list unavailable)'
      : districts.length === 0
        ? 'All Telangana (0 districts configured)'
        : `All Telangana (${districts.length} ${districts.length === 1 ? 'district' : 'districts'})`;
  const initials = user?.fullName
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase() || 'US';

  const navItems = [
    { to: '/', label: 'Overview', icon: LayoutGrid, show: true },
    { to: '/map', label: 'Live Crime Map', icon: MapIcon, show: true },
    { to: '/incidents', label: 'Incident Management', icon: List, show: true },
    { to: '/citizen-reports', label: 'Citizen Reports', icon: ClipboardCheck, show: hasPerm('citizen_reports:read') },
    { to: '/news', label: 'News Intelligence', icon: Newspaper, show: true },
    { to: '/analytics', label: 'Crime Analytics', icon: BarChart3, show: true },
    { to: '/warnings', label: 'Early Warning Center', icon: AlertTriangle, badge: activeAlertCount, show: true },
    { to: '/verification', label: 'Verification Center', icon: ShieldCheck, show: true },
    { to: '/statistics', label: 'Official Statistics', icon: CheckSquare, show: true },
    { to: '/datasets', label: 'Datasets & Audit', icon: Database, show: hasPerm('statistics:read') },
    { to: '/notifications', label: 'Notifications', icon: Bell, badge: unreadCount, show: true },
    { to: '/users', label: 'User Management', icon: Users, show: hasPerm('users:read') },
    { to: '/settings', label: 'Settings', icon: Settings, show: true },
  ].filter((item) => item.show);

  return (
    <div className="min-h-screen flex w-full bg-light-background dark:bg-dark-background text-light-on-background dark:text-dark-on-background">
      {/* Left Navigation Sidebar */}
      <aside
        id="sidebar"
        className={`min-h-screen ${collapsed ? 'w-16' : 'w-60'} max-md:w-16 shrink-0 bg-light-sidebar dark:bg-dark-sidebar border-r border-light-border dark:border-dark-border flex flex-col justify-between transition-all duration-surface-enter`}
      >
        <div>
          <div className="h-14 px-gutter-md flex items-center justify-between border-b border-light-border dark:border-dark-border">
            <div className="flex items-center gap-gutter-sm overflow-hidden">
              <div className="w-7 h-7 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary flex items-center justify-center shrink-0">
                <Shield className="w-4 h-4" />
              </div>
              {!collapsed && (
                <div className="truncate max-md:hidden">
                  <div className="font-headline text-title-md text-light-on-sidebar dark:text-dark-on-sidebar tracking-tight">
                    URBAN SENTINEL
                  </div>
                  <div className="font-mono text-mono-sm text-light-muted dark:text-dark-muted uppercase">
                    Telangana Grid
                  </div>
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => setCollapsed((c) => !c)}
              aria-label="Toggle sidebar"
              className="w-7 h-7 rounded flex items-center justify-center text-light-muted dark:text-dark-muted hover:text-light-on-surface dark:hover:text-dark-on-surface hover:bg-light-surface-secondary dark:hover:bg-dark-surface-secondary max-md:hidden"
            >
              <PanelLeft className="w-4 h-4" />
            </button>
          </div>

          <nav aria-label="Primary" className="p-gutter-sm flex flex-col gap-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/'}
                  aria-label={item.label}
                  title={item.label}
                  className={({ isActive }) =>
                    isActive
                      ? 'flex items-center justify-between gap-gutter-sm px-gutter-md py-2 rounded bg-light-primary/10 dark:bg-dark-primary/15 text-light-primary dark:text-info-text border border-light-primary/25 dark:border-dark-primary/30 font-label text-label-md'
                      : 'flex items-center justify-between gap-gutter-sm px-gutter-md py-2 rounded text-light-muted dark:text-dark-muted hover:text-light-on-sidebar dark:hover:text-dark-on-sidebar hover:bg-light-surface-secondary dark:hover:bg-dark-surface-secondary font-label text-label-md transition-colors duration-state-change'
                  }
                >
                  <span className="flex items-center gap-gutter-md truncate">
                    <Icon className="w-4 h-4 shrink-0" />
                    {!collapsed && <span className="truncate max-md:hidden">{item.label}</span>}
                  </span>
                  {!collapsed && typeof item.badge === 'number' && item.badge > 0 && (
                    <span className="px-1.5 py-0.5 rounded-sm bg-critical/15 text-critical dark:text-critical-text font-mono text-mono-sm tabular-nums max-md:hidden">
                      {item.badge}
                    </span>
                  )}
                </NavLink>
              );
            })}
          </nav>
        </div>

        <div className="p-gutter-md border-t border-light-border dark:border-dark-border">
          {!collapsed && (
            <>
              <div className="flex items-center gap-gutter-sm mb-2 max-md:hidden">
                <span className="w-2 h-2 rounded-full bg-verified shrink-0" />
                <span className="font-mono text-mono-sm text-light-muted dark:text-dark-muted">
                  IST · ASIA/KOLKATA
                </span>
              </div>
              <div className="font-body text-body-sm text-light-muted dark:text-dark-muted mb-3 max-md:hidden">
                "See Patterns. Detect Risks. Protect Cities."
              </div>
            </>
          )}
          <button
            type="button"
            onClick={() => void logout()}
            aria-label="Sign out"
            className="w-full flex items-center gap-gutter-sm px-gutter-sm py-1.5 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary border border-light-border dark:border-dark-border text-light-muted dark:text-dark-muted hover:text-critical-text font-label text-label-sm max-md:justify-center max-md:px-0"
          >
            <LogOut className="w-3.5 h-3.5 shrink-0" />
            {!collapsed && <span className="max-md:hidden">Sign Out</span>}
          </button>
        </div>
      </aside>

      {/* Main Workspace */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Data Source Status */}
        <div className="bg-light-surface-secondary dark:bg-dark-surface-secondary border-b border-light-border dark:border-dark-border px-gutter-lg py-1.5 flex items-center justify-between gap-gutter-md">
          <div className="flex items-center gap-gutter-sm min-w-0">
            <span className={`w-2 h-2 rounded-full shrink-0 ${sourceUnavailable ? 'bg-critical' : datasetLabel === 'DATABASE' ? 'bg-verified' : 'bg-moderate'}`} />
            <span role="status" className="font-mono text-mono-sm text-light-muted dark:text-dark-muted uppercase tracking-wide max-md:truncate">
              {sourceMessage}
            </span>
          </div>
          <span className="font-mono text-mono-sm text-light-muted dark:text-dark-muted hidden sm:inline tabular-nums">
            {sourceUnavailable || datasetLabelLoading ? 'SOURCE: VERIFYING' : `SOURCE: ${datasetLabel}`}
          </span>
        </div>

        {/* Sticky Top Command Bar */}
        <header className="h-14 bg-light-surface dark:bg-dark-surface border-b border-light-border dark:border-dark-border px-gutter-lg max-md:px-2 flex items-center justify-between gap-gutter-md sticky top-0 z-20">
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            aria-label="Search incidents, localities, and alerts"
            className="flex items-center gap-gutter-sm px-gutter-md py-1.5 w-72 max-md:w-8 max-md:px-0 max-md:justify-center rounded bg-light-surface-secondary dark:bg-dark-surface-secondary border border-light-border dark:border-dark-border text-light-muted dark:text-dark-muted hover:border-light-primary dark:hover:border-dark-primary transition-colors text-left"
          >
            <Search className="w-4 h-4 shrink-0" />
            <span className="font-body text-body-sm flex-1 truncate max-md:hidden">Search IDs, localities, alerts...</span>
            <kbd className="font-mono text-mono-sm px-1.5 py-0.5 rounded-sm bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border max-md:hidden">
              ⌘K
            </kbd>
          </button>

          <div className="flex items-center gap-gutter-sm max-md:gap-1">
            <select
              aria-label="Select Telangana District"
              value={selectedDistrict}
              onChange={(e) => setSelectedDistrict(e.target.value)}
              className="h-8 px-gutter-sm max-md:w-24 max-md:max-w-24 max-md:px-1 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary border border-light-border dark:border-dark-border font-label text-label-md text-light-on-surface dark:text-dark-on-surface"
            >
              <option value="ALL">{districtOptionLabel}</option>
              {districts.map((district) => (
                <option key={district.id} value={district.id}>
                  {district.name}
                </option>
              ))}
            </select>

            <select
              aria-label="Select Time Window"
              value={dateWindow}
              onChange={(e) => setDateWindow(Number(e.target.value))}
              className="h-8 px-gutter-sm rounded bg-light-surface-secondary dark:bg-dark-surface-secondary border border-light-border dark:border-dark-border font-label text-label-md text-light-on-surface dark:text-dark-on-surface hidden md:block"
            >
              <option value={7}>Last 7 Days</option>
              <option value={30}>Last 30 Days</option>
              <option value={90}>Last 90 Days</option>
              <option value={365}>Last 12 Months</option>
            </select>

            <select
              aria-label="Theme Mode"
              value={theme}
              onChange={(e) => setTheme(e.target.value as ThemeMode)}
              className="h-8 px-gutter-sm max-md:w-14 max-md:max-w-14 max-md:px-0 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary border border-light-border dark:border-dark-border font-label text-label-md text-light-on-surface dark:text-dark-on-surface"
            >
              <option value="dark">Dark</option>
              <option value="light">Light</option>
              <option value="system">System</option>
            </select>

            <button
              type="button"
              onClick={() => navigate('/notifications')}
              aria-label="Notifications"
              className="relative w-8 h-8 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary border border-light-border dark:border-dark-border flex items-center justify-center text-light-muted dark:text-dark-muted hover:text-light-on-surface dark:hover:text-dark-on-surface"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-critical" />}
            </button>

            <div className="flex items-center gap-gutter-sm pl-gutter-sm border-l border-light-border dark:border-dark-border max-md:hidden">
              <div className="w-7 h-7 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary border border-light-border dark:border-dark-border flex items-center justify-center font-mono text-mono-sm font-medium">
                {initials}
              </div>
              <div className="hidden lg:block leading-tight">
                <div className="font-label text-label-md">{user?.fullName}</div>
                <div className="font-mono text-mono-sm text-secondary-accent uppercase">
                  {user?.role?.replace(/_/g, ' ')}
                </div>
              </div>
            </div>
          </div>
        </header>

        <main className="p-gutter-lg max-md:p-2 flex flex-col gap-gutter-lg max-md:gap-2 flex-1">
          <Outlet />
        </main>
      </div>

      {/* Global Search Modal */}
      {searchOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-start justify-center pt-24 px-4">
          <div className="w-full max-w-xl rounded-md bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border shadow-xl overflow-hidden">
            <div className="flex items-center gap-2 px-4 py-3 border-b border-light-border dark:border-dark-border">
              <Search className="w-4 h-4 text-light-muted dark:text-dark-muted" />
              <input
                autoFocus
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search Telangana incident codes, localities (Gachibowli, Madhapur...)"
                className="flex-1 bg-transparent text-body-md outline-none"
              />
              <button type="button" onClick={() => setSearchOpen(false)} aria-label="Close search">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="max-h-72 overflow-y-auto divide-y divide-light-border dark:divide-dark-border">
              {(searchResults ?? []).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setSearchOpen(false);
                    navigate(`/incidents?search=${encodeURIComponent(item.incidentCode)}`);
                  }}
                  className="w-full text-left px-4 py-2.5 hover:bg-light-surface-secondary dark:hover:bg-dark-surface-secondary flex items-center justify-between"
                >
                  <div>
                    <div className="font-label text-label-md">{item.title}</div>
                    <div className="font-body text-body-sm text-light-muted dark:text-dark-muted">
                      {item.locality}, {item.districtName}
                    </div>
                  </div>
                  <span className="font-mono text-mono-sm text-secondary-accent">{item.incidentCode}</span>
                </button>
              ))}
              {searchTerm.trim().length >= 2 && (searchResults?.length ?? 0) === 0 && (
                <div className="px-4 py-6 text-center font-body text-body-sm text-light-muted dark:text-dark-muted">
                  No matching incidents found.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Real-time Notification Toast */}
      {realtimeToast && (
        <div className="fixed bottom-4 right-4 z-50 px-4 py-2.5 rounded bg-light-surface dark:bg-dark-surface border border-light-primary dark:border-dark-primary shadow-lg flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-secondary-accent animate-pulse" />
          <span className="font-label text-label-md">{realtimeToast}</span>
        </div>
      )}
    </div>
  );
}
