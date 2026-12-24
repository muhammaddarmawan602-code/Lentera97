import React, { useState } from 'react';
import {
  Archive,
  BarChart3,
  BookMarked,
  BookOpen,
  Calendar,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Download,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  GitBranch,
  Globe,
  HelpCircle,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  PieChart,
  Search,
  Settings,
  Sparkles,
  Star,
  Sun,
  TrendingUp,
  UserCheck,
  X,
} from 'lucide-react';
import { useWorkspace } from '../contexts/WorkspaceContext';
import { LENTERA_LOGO_URL, ROLE_LABELS } from '../lib/format';
import { ModuleKey } from '../types/academic';

export interface NavModuleMeta {
  key: ModuleKey;
  label: string;
  group: string;
  icon: React.ComponentType<{ className?: string }>;
}

export const NAV_MODULES: NavModuleMeta[] = [
  { key: 'dashboard', label: 'Beranda', group: 'Utama', icon: LayoutDashboard },
  { key: 'kalender', label: 'Kalender Akademik', group: 'Utama', icon: Calendar },
  { key: 'program', label: 'Program Kerja', group: 'Utama', icon: ClipboardCheck },
  { key: 'tugas', label: 'Tugas dan Tindak Lanjut', group: 'Utama', icon: CheckSquare },
  { key: 'kurikulum', label: 'Pengelolaan Kurikulum', group: 'Akademik', icon: BookOpen },
  { key: 'asesmen', label: 'Asesmen dan Evaluasi', group: 'Akademik', icon: BarChart3 },
  { key: 'pemantauan', label: 'Pemantauan Guru', group: 'Akademik', icon: UserCheck },
  { key: 'analisis', label: 'Analisis Akademik', group: 'Akademik', icon: TrendingUp },
  { key: 'rapor_pendidikan', label: 'Rapor Pendidikan', group: 'Akademik', icon: FileSpreadsheet },
  { key: 'statistik', label: 'Statistik Sekolah', group: 'Akademik', icon: PieChart },
  { key: 'file', label: 'Pusat File dan Media', group: 'Dokumen & Kerja', icon: FolderOpen },
  { key: 'buku_kerja', label: 'Buku Kerja Wakasek', group: 'Dokumen & Kerja', icon: BookMarked },
  { key: 'arsip', label: 'Arsip Digital Cerdas', group: 'Dokumen & Kerja', icon: Archive },
  { key: 'laporan', label: 'Studio Laporan', group: 'Dokumen & Kerja', icon: FileText },
  { key: 'persetujuan', label: 'Persetujuan Dokumen', group: 'Koordinasi', icon: FileCheck2 },
  { key: 'linimasa', label: 'Linimasa Akademik', group: 'Koordinasi', icon: GitBranch },
  { key: 'publikasi', label: 'Publikasi Akademik', group: 'Koordinasi', icon: Globe },
  { key: 'unduhan', label: 'Pusat Unduhan', group: 'Koordinasi', icon: Download },
  { key: 'asisten_ai', label: 'Asisten AI Lentera', group: 'Sistem', icon: Sparkles },
  { key: 'pengaturan', label: 'Pengaturan', group: 'Sistem', icon: Settings },
  { key: 'bantuan', label: 'Panduan Pengguna', group: 'Sistem', icon: HelpCircle },
];

export function WorkspaceShell({
  activeModule,
  onSelectModule,
  onViewPublic,
  onGlobalSearch,
  children,
}: {
  activeModule: ModuleKey;
  onSelectModule: (m: ModuleKey) => void;
  onViewPublic: () => void;
  onGlobalSearch: (term: string) => void;
  children: React.ReactNode;
}) {
  const {
    profile,
    academicYears,
    semesters,
    activeYearId,
    activeSemesterId,
    setActivePeriod,
    darkMode,
    toggleDarkMode,
    favorites,
    toggleFavorite,
    logout,
    openAiDrawer,
  } = useWorkspace();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchInput, setSearchInput] = useState('');
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);

  const groups = ['Utama', 'Akademik', 'Dokumen & Kerja', 'Koordinasi', 'Sistem'];
  const yearSemesters = semesters.filter((s) => s.academicYearId === activeYearId);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchInput.trim()) onGlobalSearch(searchInput.trim());
  };

  const renderSidebarContent = (isMobile = false) => (
    <div className="flex flex-col h-full bg-[#0B1F3A] text-slate-200 select-none">
      {/* Brand Lockup */}
      <div className="h-16 px-4 flex items-center justify-between border-b border-white/10 shrink-0">
        <button
          type="button"
          onClick={() => {
            onSelectModule('dashboard');
            if (isMobile) setMobileOpen(false);
          }}
          className="flex items-center gap-2.5 min-w-0 cursor-pointer"
        >
          <img
            src={LENTERA_LOGO_URL}
            alt="Lentera Akademik 97"
            className="w-8 h-8 object-contain shrink-0"
          />
          {(!collapsed || isMobile) && (
            <div className="text-left min-w-0">
              <div className="text-sm font-bold text-white truncate">Lentera Akademik 97</div>
              <div className="text-[11px] text-[#DFB54D] truncate">SMP Negeri 97 Jakarta</div>
            </div>
          )}
        </button>
        {isMobile ? (
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="p-1.5 text-slate-300 hover:text-white"
            aria-label="Tutup navigasi"
          >
            <X className="w-5 h-5" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="p-1 rounded-md text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            aria-label={collapsed ? 'Perluas menu samping' : 'Perkecil menu samping'}
          >
            {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
        )}
      </div>

      {/* Favorites */}
      {(!collapsed || isMobile) && favorites.length > 0 && (
        <div className="px-3 pt-4 pb-1">
          <div className="px-2.5 mb-1.5 text-[11px] font-semibold text-slate-400">Favorit</div>
          <div className="space-y-0.5">
            {favorites.map((fk) => {
              const meta = NAV_MODULES.find((m) => m.key === fk);
              if (!meta) return null;
              const Icon = meta.icon;
              return (
                <button
                  key={`fav-${fk}`}
                  type="button"
                  onClick={() => {
                    onSelectModule(fk);
                    if (isMobile) setMobileOpen(false);
                  }}
                  className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-xs transition-colors cursor-pointer ${
                    activeModule === fk
                      ? 'bg-[#C99A2E]/20 text-[#DFB54D] font-semibold'
                      : 'text-slate-300 hover:bg-white/8 hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{meta.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Main Grouped Navigation */}
      <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-4">
        {groups.map((grp) => {
          const items = NAV_MODULES.filter((m) => m.group === grp);
          return (
            <div key={grp}>
              {(!collapsed || isMobile) && (
                <div className="px-2.5 mb-1 text-[11px] font-semibold text-slate-400">
                  {grp}
                </div>
              )}
              <div className="space-y-0.5">
                {items.map((item) => {
                  const Icon = item.icon;
                  const active = activeModule === item.key;
                  const isFav = favorites.includes(item.key);
                  return (
                    <div key={item.key} className="group flex items-center">
                      <button
                        type="button"
                        onClick={() => {
                          onSelectModule(item.key);
                          if (isMobile) setMobileOpen(false);
                        }}
                        title={collapsed && !isMobile ? item.label : undefined}
                        className={`flex-1 flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[13px] transition-colors cursor-pointer ${
                          active
                            ? 'bg-white/15 text-white font-semibold'
                            : 'text-slate-300 hover:bg-white/8 hover:text-white'
                        }`}
                      >
                        <Icon
                          className={`w-4 h-4 shrink-0 ${
                            active ? 'text-[#DFB54D]' : 'text-slate-400 group-hover:text-slate-200'
                          }`}
                        />
                        {(!collapsed || isMobile) && (
                          <span className="truncate">{item.label}</span>
                        )}
                      </button>
                      {(!collapsed || isMobile) && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleFavorite(item.key);
                          }}
                          aria-label={isFav ? 'Hapus dari favorit' : 'Tambah ke favorit'}
                          className={`p-1 rounded transition-opacity cursor-pointer ${
                            isFav
                              ? 'opacity-100 text-[#DFB54D]'
                              : 'opacity-0 group-hover:opacity-70 text-slate-400 hover:text-[#DFB54D]'
                          }`}
                        >
                          <Star className="w-3.5 h-3.5" fill={isFav ? 'currentColor' : 'none'} />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>

      {/* Bottom link to Public View */}
      <div className="p-3 border-t border-white/10 shrink-0">
        <button
          type="button"
          onClick={onViewPublic}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-slate-300 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
        >
          <Globe className="w-4 h-4 shrink-0" />
          {(!collapsed || isMobile) && <span>Lihat Area Publik</span>}
        </button>
      </div>
    </div>
  );

  const activeMeta = NAV_MODULES.find((m) => m.key === activeModule);

  return (
    <div className="min-h-screen flex bg-[#F6F8FB] dark:bg-[#081221] text-[#0F172A] dark:text-[#F1F5F9]">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:block shrink-0 transition-[width] duration-200 sticky top-0 h-screen ${
          collapsed ? 'w-[72px]' : 'w-[264px]'
        }`}
      >
        {renderSidebarContent(false)}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-[270px] h-full shadow-2xl">{renderSidebarContent(true)}</div>
          <div
            className="flex-1 bg-black/50"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Workspace Header */}
        <header className="sticky top-0 z-20 h-16 bg-white/95 dark:bg-[#0E1E36]/95 backdrop-blur-sm border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Buka navigasi"
              className="lg:hidden p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Menu className="w-5 h-5" />
            </button>

            {/* Period Selector: Tahun Pelajaran & Semester */}
            <div className="flex items-center gap-2 min-w-0">
              <select
                aria-label="Pilih Tahun Pelajaran"
                value={activeYearId}
                onChange={(e) => {
                  const newYearId = e.target.value;
                  const firstSem = semesters.find((s) => s.academicYearId === newYearId);
                  setActivePeriod(newYearId, firstSem?.id || activeSemesterId);
                }}
                className="text-xs font-semibold px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B172A] text-[#0B1F3A] dark:text-slate-100 max-w-[145px] truncate cursor-pointer"
              >
                {academicYears.length === 0 ? (
                  <option value="">TP 2026/2027</option>
                ) : (
                  academicYears.map((y) => (
                    <option key={y.id} value={y.id}>
                      TP {y.label}{y.status === 'terkunci' ? ' (Terkunci)' : ''}
                    </option>
                  ))
                )}
              </select>

              <select
                aria-label="Pilih Semester"
                value={activeSemesterId}
                onChange={(e) => setActivePeriod(activeYearId, e.target.value)}
                className="text-xs font-medium px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B172A] text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                {yearSemesters.length === 0 ? (
                  <option value="">Semester 1</option>
                ) : (
                  yearSemesters.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))
                )}
              </select>
            </div>
          </div>

          {/* Right Utilities */}
          <div className="flex items-center gap-2 shrink-0">
            <form onSubmit={handleSearchSubmit} className="hidden md:flex items-center relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
              <input
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Cari program, dokumen, tugas..."
                className="w-56 xl:w-72 pl-9 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B172A] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#C99A2E]/40"
              />
            </form>

            <button
              type="button"
              onClick={() => openAiDrawer(activeMeta?.label || 'Pusat Kendali')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#FDF9EE] dark:bg-[#C99A2E]/15 text-[#8F6814] dark:text-[#DFB54D] border border-[#C99A2E]/35 hover:bg-[#F9F1DC] dark:hover:bg-[#C99A2E]/25 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Asisten AI</span>
            </button>

            <button
              type="button"
              onClick={toggleDarkMode}
              aria-label={darkMode ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'}
              className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setProfileMenuOpen((v) => !v)}
                className="flex items-center gap-2 pl-2 pr-2.5 py-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                {profile?.photoURL ? (
                  <img
                    src={profile.photoURL}
                    alt={profile.displayName}
                    referrerPolicy="no-referrer"
                    className="w-7 h-7 rounded-full object-cover border border-slate-200 dark:border-slate-700"
                  />
                ) : (
                  <div className="w-7 h-7 rounded-full bg-[#0B1F3A] text-white text-xs font-bold flex items-center justify-center">
                    {(profile?.displayName || 'W').charAt(0).toUpperCase()}
                  </div>
                )}
                <span className="hidden xl:inline text-xs font-medium text-slate-700 dark:text-slate-200 max-w-[120px] truncate">
                  {profile?.displayName || 'Pengguna'}
                </span>
              </button>

              {profileMenuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-30"
                    onClick={() => setProfileMenuOpen(false)}
                    aria-hidden="true"
                  />
                  <div className="absolute right-0 mt-2 w-60 rounded-xl bg-white dark:bg-[#0E1E36] border border-slate-200 dark:border-slate-800 shadow-xl z-40 p-2">
                    <div className="px-3 py-2 border-b border-slate-100 dark:border-slate-800">
                      <div className="text-sm font-semibold text-[#0B1F3A] dark:text-white truncate">
                        {profile?.displayName}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {profile?.email}
                      </div>
                      <div className="mt-1 text-[11px] font-medium text-[#8F6814] dark:text-[#DFB54D]">
                        {ROLE_LABELS[profile?.role || 'viewer']}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        onSelectModule('pengaturan');
                      }}
                      className="w-full mt-1 flex items-center gap-2 px-3 py-2 text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg cursor-pointer"
                    >
                      <Settings className="w-4 h-4" />
                      Pengaturan Akun & Tim
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        logout();
                      }}
                      className="w-full flex items-center gap-2 px-3 py-2 text-xs text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-lg cursor-pointer"
                    >
                      <LogOut className="w-4 h-4" />
                      Keluar
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </header>

        {/* Scrollable Workspace Body */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
