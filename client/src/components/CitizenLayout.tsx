import { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  ClipboardList,
  FilePlus2,
  Home,
  LayoutDashboard,
  LifeBuoy,
  LogOut,
  Map as MapIcon,
  Menu,
  Moon,
  Newspaper,
  PhoneCall,
  Shield,
  Sun,
  UserCircle2,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';

const CITIZEN_NAV = [
  { to: '/citizen/home', label: 'Home', icon: Home },
  { to: '/citizen/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/citizen/map', label: 'Crime Map', icon: MapIcon },
  { to: '/citizen/news', label: 'News & Updates', icon: Newspaper },
  { to: '/citizen/report', label: 'Report Incident', icon: FilePlus2 },
  { to: '/citizen/reports', label: 'My Reports', icon: ClipboardList },
  { to: '/citizen/resources', label: 'Safety Resources', icon: LifeBuoy },
  { to: '/citizen/profile', label: 'Profile', icon: UserCircle2 },
];

export function CitizenLayout() {
  const { user, logout } = useAuth();
  const { isDark, setTheme } = useTheme();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLogout = async () => {
    await logout();
    navigate('/');
  };

  return (
    <div className="min-h-screen flex flex-col bg-light-background dark:bg-dark-background text-light-on-background dark:text-dark-on-background">
      {/* Emergency Assistance Top Bar */}
      <div className="bg-light-primary dark:bg-dark-surface-secondary text-white dark:text-dark-on-surface border-b border-light-border dark:border-dark-border px-4 py-1.5 text-body-sm">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-medium">
            <PhoneCall className="w-3.5 h-3.5 shrink-0" />
            <span>Emergency Assistance (24x7): Dial <strong>112</strong> or Police <strong>100</strong> · Cybercrime <strong>1930</strong> · Women Helpline <strong>181</strong></span>
          </div>
          <span className="font-mono text-mono-sm opacity-90">
            TELANGANA &amp; HYDERABAD CITIZEN SAFETY PORTAL
          </span>
        </div>
      </div>

      {/* Main Header */}
      <header className="sticky top-0 z-30 bg-light-surface dark:bg-dark-surface border-b border-light-border dark:border-dark-border">
        <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between gap-4">
          <Link to="/citizen/dashboard" className="flex items-center gap-2.5 shrink-0">
            <div className="w-9 h-9 rounded-md bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary flex items-center justify-center">
              <Shield className="w-5 h-5" />
            </div>
            <div>
              <div className="font-headline text-title-md tracking-tight">URBAN SENTINEL</div>
              <div className="font-mono text-mono-sm text-light-muted dark:text-dark-muted uppercase">
                Public Safety Portal
              </div>
            </div>
          </Link>

          {/* Desktop Navigation */}
          <nav aria-label="Citizen Navigation" className="hidden xl:flex items-center gap-1">
            {CITIZEN_NAV.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    isActive
                      ? 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-light-primary/10 dark:bg-dark-primary/15 text-light-primary dark:text-info-text font-label text-label-md border border-light-primary/20'
                      : 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-light-muted dark:text-dark-muted hover:text-light-on-surface dark:hover:text-dark-on-surface hover:bg-light-surface-secondary dark:hover:bg-dark-surface-secondary font-label text-label-md transition-colors'
                  }
                >
                  <Icon className="w-4 h-4" />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTheme(isDark ? 'light' : 'dark')}
              aria-label="Toggle color theme"
              className="w-9 h-9 rounded flex items-center justify-center border border-light-border dark:border-dark-border bg-light-surface-secondary dark:bg-dark-surface-secondary text-light-muted dark:text-dark-muted hover:text-light-on-surface"
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <div className="hidden sm:flex items-center gap-2 px-2.5 py-1 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary border border-light-border dark:border-dark-border">
              <span className="font-label text-label-md truncate max-w-[130px]">{user?.fullName}</span>
              <span className="px-1.5 py-0.5 rounded-sm bg-light-primary/15 text-light-primary dark:text-info-text font-mono text-mono-sm">
                CITIZEN
              </span>
            </div>

            <button
              type="button"
              onClick={() => void handleLogout()}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-light-border dark:border-dark-border bg-light-surface-secondary dark:bg-dark-surface-secondary font-label text-label-md text-light-muted dark:text-dark-muted hover:text-critical-text"
            >
              <LogOut className="w-4 h-4" />
              <span>Logout</span>
            </button>

            <button
              type="button"
              onClick={() => setMobileOpen((v) => !v)}
              aria-label="Toggle navigation menu"
              className="xl:hidden w-9 h-9 rounded flex items-center justify-center border border-light-border dark:border-dark-border"
            >
              {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile / Tablet Navigation Drawer */}
        {mobileOpen && (
          <nav
            aria-label="Mobile Citizen Navigation"
            className="xl:hidden border-t border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface px-4 py-3 flex flex-col gap-1"
          >
            {CITIZEN_NAV.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  onClick={() => setMobileOpen(false)}
                  className={({ isActive }) =>
                    isActive
                      ? 'flex items-center gap-2 px-3 py-2 rounded bg-light-primary/10 text-light-primary dark:text-info-text font-label text-label-md'
                      : 'flex items-center gap-2 px-3 py-2 rounded text-light-muted dark:text-dark-muted hover:bg-light-surface-secondary dark:hover:bg-dark-surface-secondary font-label text-label-md'
                  }
                >
                  <Icon className="w-4 h-4" />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="mt-2 flex items-center gap-2 px-3 py-2 rounded bg-critical/10 text-critical-text font-label text-label-md text-left"
            >
              <LogOut className="w-4 h-4" />
              <span>Logout</span>
            </button>
          </nav>
        )}
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 py-6">
        <Outlet />
      </main>

      {/* Footer */}
      <footer className="border-t border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface py-5 px-4 text-body-sm text-light-muted dark:text-dark-muted">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div>
            <strong>URBAN SENTINEL</strong> — Telangana &amp; Hyderabad Public Safety &amp; Crime Intelligence Platform.
          </div>
          <div className="font-mono text-mono-sm">
            Media news is unverified until reviewed · Official aggregates attributed to NCRB
          </div>
        </div>
      </footer>
    </div>
  );
}
