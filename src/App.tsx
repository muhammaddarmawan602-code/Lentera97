import React, { useEffect, useState, useCallback } from 'react';
import { Loader2 } from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { WorkspaceProvider, useWorkspace } from './contexts/WorkspaceContext';
import { ToastHost } from './components/ToastHost';
import { AiDrawer } from './components/AiDrawer';
import { GlobalSearchModal } from './components/GlobalSearchModal';
import { WorkspaceShell, NAV_MODULES } from './components/WorkspaceShell';
import { PublicPortal } from './pages/PublicPortal';
import { LoginView } from './pages/LoginView';
import { DashboardView } from './pages/modules/DashboardView';
import { CalendarView } from './pages/modules/CalendarView';
import { ProgramsView } from './pages/modules/ProgramsView';
import { TasksView } from './pages/modules/TasksView';
import { CurriculumView } from './pages/modules/CurriculumView';
import { AssessmentView } from './pages/modules/AssessmentView';
import { SupervisionView } from './pages/modules/SupervisionView';
import { AnalyticsView } from './pages/modules/AnalyticsView';
import { FilesArchiveView } from './pages/modules/FilesArchiveView';
import { JournalView } from './pages/modules/JournalView';
import { ReportsView } from './pages/modules/ReportsView';
import { TimelineView } from './pages/modules/TimelineView';
import { PublicationsView } from './pages/modules/PublicationsView';
import { DownloadsView } from './pages/modules/DownloadsView';
import { SchoolStatsView } from './pages/modules/SchoolStatsView';
import { RaporPendidikanView } from './pages/modules/RaporPendidikanView';
import { AiAssistantView } from './pages/modules/AiAssistantView';
import { SettingsView } from './pages/modules/SettingsView';
import { HelpView } from './pages/modules/HelpView';
import { ModuleKey } from './types/academic';
import { LENTERA_LOGO_URL } from './lib/format';

type PublicRoute = 'home' | 'akademik' | 'program' | 'berita' | 'unduhan';
type AppRouteState =
  | { area: 'public'; route: PublicRoute }
  | { area: 'login' }
  | { area: 'workspace'; module: ModuleKey };

const VALID_MODULES = new Set<ModuleKey>(NAV_MODULES.map((m) => m.key));

function parsePathname(pathname: string): AppRouteState {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean === '/' || clean === '') return { area: 'public', route: 'home' };
  if (clean === '/akademik') return { area: 'public', route: 'akademik' };
  if (clean === '/program') return { area: 'public', route: 'program' };
  if (clean === '/berita') return { area: 'public', route: 'berita' };
  if (clean === '/unduhan') return { area: 'public', route: 'unduhan' };
  if (clean === '/login') return { area: 'login' };
  if (clean === '/app') return { area: 'workspace', module: 'dashboard' };
  if (clean.startsWith('/app/')) {
    const seg = clean.slice(5).split('/')[0] as ModuleKey;
    if (VALID_MODULES.has(seg)) {
      return { area: 'workspace', module: seg };
    }
    return { area: 'workspace', module: 'dashboard' };
  }
  return { area: 'public', route: 'home' };
}

function toPathname(state: AppRouteState): string {
  if (state.area === 'public') {
    return state.route === 'home' ? '/' : `/${state.route}`;
  }
  if (state.area === 'login') return '/login';
  return state.module === 'dashboard' ? '/app' : `/app/${state.module}`;
}

function AppRouter() {
  const { authReady, profile, accessDenied, recordRecentModule } = useWorkspace();
  const [routeState, setRouteState] = useState<AppRouteState>(() =>
    parsePathname(window.location.pathname)
  );
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

  const navigate = useCallback(
    (next: AppRouteState, replace = false) => {
      setRouteState(next);
      const targetPath = toPathname(next);
      if (window.location.pathname !== targetPath) {
        if (replace) {
          window.history.replaceState({}, '', targetPath);
        } else {
          window.history.pushState({}, '', targetPath);
        }
      }
      if (next.area === 'workspace') {
        recordRecentModule(next.module);
      }
      window.scrollTo({ top: 0, behavior: 'auto' });
    },
    [recordRecentModule]
  );

  useEffect(() => {
    const onPop = () => setRouteState(parsePathname(window.location.pathname));
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  // Automatically enter workspace after signing in on /login
  useEffect(() => {
    if (authReady && profile && !accessDenied && routeState.area === 'login') {
      navigate({ area: 'workspace', module: 'dashboard' }, true);
    }
  }, [authReady, profile, accessDenied, routeState.area, navigate]);

  const handleSelectModule = useCallback(
    (mod: ModuleKey) => {
      navigate({ area: 'workspace', module: mod });
    },
    [navigate]
  );

  const handleGlobalSearch = useCallback((term: string) => {
    setSearchTerm(term);
    setSearchOpen(true);
  }, []);

  if (routeState.area === 'public') {
    return (
      <>
        <PublicPortal
          route={routeState.route}
          onNavigate={(r) => navigate({ area: 'public', route: r })}
          onOpenLogin={() =>
            navigate(
              profile && !accessDenied
                ? { area: 'workspace', module: 'dashboard' }
                : { area: 'login' }
            )
          }
        />
        <ToastHost />
      </>
    );
  }

  if (!authReady) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#F6F8FB] dark:bg-[#081221] text-[#0B1F3A] dark:text-white gap-4">
        <img
          src={LENTERA_LOGO_URL}
          alt="Lentera Akademik 97"
          className="w-12 h-12 object-contain"
        />
        <div className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
          <Loader2 className="w-4 h-4 animate-spin" />
          Memuat ruang kerja Lentera Akademik 97...
        </div>
      </div>
    );
  }

  if (routeState.area === 'login' || !profile || accessDenied) {
    return (
      <>
        <LoginView
          onBackToPublic={() => navigate({ area: 'public', route: 'home' })}
        />
        <ToastHost />
      </>
    );
  }

  const renderActiveModule = () => {
    switch (routeState.module) {
      case 'dashboard':
        return <DashboardView onSelectModule={handleSelectModule} />;
      case 'kalender':
        return <CalendarView />;
      case 'program':
        return <ProgramsView />;
      case 'tugas':
        return <TasksView />;
      case 'kurikulum':
        return <CurriculumView />;
      case 'asesmen':
        return <AssessmentView />;
      case 'pemantauan':
        return <SupervisionView />;
      case 'analisis':
        return <AnalyticsView />;
      case 'file':
        return <FilesArchiveView mode="file" />;
      case 'arsip':
        return <FilesArchiveView mode="arsip" />;
      case 'buku_kerja':
        return <JournalView />;
      case 'laporan':
        return <ReportsView mode="laporan" />;
      case 'persetujuan':
        return <ReportsView mode="persetujuan" />;
      case 'linimasa':
        return <TimelineView />;
      case 'publikasi':
        return <PublicationsView />;
      case 'unduhan':
        return <DownloadsView />;
      case 'statistik':
        return <SchoolStatsView />;
      case 'rapor_pendidikan':
        return <RaporPendidikanView />;
      case 'asisten_ai':
        return <AiAssistantView />;
      case 'pengaturan':
        return <SettingsView />;
      case 'bantuan':
        return <HelpView />;
      default:
        return <DashboardView onSelectModule={handleSelectModule} />;
    }
  };

  return (
    <>
      <WorkspaceShell
        activeModule={routeState.module}
        onSelectModule={handleSelectModule}
        onViewPublic={() => navigate({ area: 'public', route: 'home' })}
        onGlobalSearch={handleGlobalSearch}
      >
        {renderActiveModule()}
      </WorkspaceShell>
      <GlobalSearchModal
        open={searchOpen}
        initialTerm={searchTerm}
        onClose={() => setSearchOpen(false)}
        onSelectModule={handleSelectModule}
      />
      <AiDrawer />
      <ToastHost />
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <WorkspaceProvider>
        <AppRouter />
      </WorkspaceProvider>
    </ErrorBoundary>
  );
}
