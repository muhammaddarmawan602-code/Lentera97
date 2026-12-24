import React, { useCallback, useEffect, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  Activity,
  CalendarRange,
  DatabaseBackup,
  Download,
  Lock,
  Plus,
  ShieldCheck,
  Trash2,
  Unlock,
  UserPlus,
  Users,
} from 'lucide-react';
import { db, generateDocId, parseFriendlyError } from '../../lib/firebase';
import { useWorkspace } from '../../contexts/WorkspaceContext';
import {
  AcademicYear,
  ActivityLog,
  BackupLog,
  Invitation,
  Semester,
  UserProfile,
  UserRole,
} from '../../types/academic';
import { formatTanggalID, ROLE_LABELS } from '../../lib/format';
import {
  btnPrimaryCls,
  btnSecondaryCls,
  ConfirmDialog,
  inputCls,
  labelCls,
  LoadingRows,
  PageHeader,
  StatusText,
} from '../../components/ui/Primitives';

type SettingsTab = 'profil' | 'tim' | 'periode' | 'backup' | 'aktivitas' | 'integrasi';

export function SettingsView() {
  const {
    profile,
    firebaseUser,
    isOwner,
    isAdmin,
    academicYears,
    semesters,
    activeYearId,
    activeYear,
    refreshPeriods,
    showToast,
    logActivity,
  } = useWorkspace();

  const [tab, setTab] = useState<SettingsTab>('profil');
  const [saving, setSaving] = useState(false);

  // Profile form
  const [displayName, setDisplayName] = useState(profile?.displayName || '');
  const [title, setTitle] = useState(profile?.title || '');

  // Team & invitations
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [loadingTeam, setLoadingTeam] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteName, setInviteName] = useState('');
  const [inviteTitle, setInviteTitle] = useState('');
  const [inviteRole, setInviteRole] = useState<Exclude<UserRole, 'owner'>>('editor');
  const [deleteInvite, setDeleteInvite] = useState<Invitation | null>(null);

  // New academic year
  const [newYearLabel, setNewYearLabel] = useState('');
  const [newYearStart, setNewYearStart] = useState('2027-07-12');
  const [newYearEnd, setNewYearEnd] = useState('2028-06-23');

  // Logs & backups
  const [activityLogs, setActivityLogs] = useState<ActivityLog[]>([]);
  const [backupLogs, setBackupLogs] = useState<BackupLog[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(false);

  useEffect(() => {
    if (profile) {
      setDisplayName(profile.displayName || '');
      setTitle(profile.title || '');
    }
  }, [profile]);

  const loadTeam = useCallback(async () => {
    if (!isAdmin) return;
    setLoadingTeam(true);
    try {
      const [uSnap, iSnap] = await Promise.all([
        getDocs(query(collection(db, 'users'), limit(100))),
        getDocs(query(collection(db, 'invitations'), limit(100))),
      ]);
      setUsers(uSnap.docs.map((d) => ({ id: d.id, ...d.data() } as UserProfile)));
      setInvitations(iSnap.docs.map((d) => ({ id: d.id, ...d.data() } as Invitation)));
    } catch (err) {
      showToast(parseFriendlyError(err), 'error');
    } finally {
      setLoadingTeam(false);
    }
  }, [isAdmin, showToast]);

  const loadActivityLogs = useCallback(async () => {
    if (!firebaseUser) return;
    setLoadingLogs(true);
    try {
      const q = isAdmin
        ? query(collection(db, 'activity_logs'), limit(80))
        : query(
            collection(db, 'activity_logs'),
            where('actorUid', '==', firebaseUser.uid),
            limit(50)
          );
      const snap = await getDocs(q);
      const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() } as ActivityLog));
      rows.sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
      setActivityLogs(rows);
    } catch (err) {
      showToast(parseFriendlyError(err), 'error');
    } finally {
      setLoadingLogs(false);
    }
  }, [firebaseUser, isAdmin, showToast]);

  const loadBackupLogs = useCallback(async () => {
    if (!isAdmin) return;
    setLoadingLogs(true);
    try {
      const snap = await getDocs(query(collection(db, 'backup_logs'), limit(50)));
      const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() } as BackupLog));
      rows.sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
      setBackupLogs(rows);
    } catch (err) {
      showToast(parseFriendlyError(err), 'error');
    } finally {
      setLoadingLogs(false);
    }
  }, [isAdmin, showToast]);

  useEffect(() => {
    if (tab === 'tim') loadTeam();
    if (tab === 'aktivitas') loadActivityLogs();
    if (tab === 'backup') loadBackupLogs();
  }, [tab, loadTeam, loadActivityLogs, loadBackupLogs]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !profile) return;
    setSaving(true);
    try {
      await updateDoc(doc(db, 'users', firebaseUser.uid), {
        displayName: displayName.trim().slice(0, 120) || profile.email,
        title: title.trim().slice(0, 120),
        photoURL: profile.photoURL || '',
        updatedAt: serverTimestamp(),
      });
      await logActivity('memperbarui profil akun', 'Pengaturan', displayName.trim());
      showToast('Profil tersimpan. Muat ulang jika nama di pojok kanan belum berubah.', 'sukses');
    } catch (err) {
      showToast(parseFriendlyError(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !isAdmin || !inviteEmail.trim()) return;
    setSaving(true);
    try {
      const id = generateDocId('inv');
      await setDoc(doc(db, 'invitations', id), {
        email: inviteEmail.trim().toLowerCase().slice(0, 200),
        displayName: inviteName.trim().slice(0, 120),
        title: inviteTitle.trim().slice(0, 120),
        role: inviteRole,
        status: 'menunggu',
        invitedByUid: firebaseUser.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await logActivity('mengundang anggota tim', 'Pengaturan', inviteEmail.trim());
      showToast('Undangan tersimpan. Setelah pengguna masuk pertama kali, aktifkan akunnya di daftar anggota.', 'sukses');
      setInviteEmail('');
      setInviteName('');
      setInviteTitle('');
      await loadTeam();
    } catch (err) {
      showToast(parseFriendlyError(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateUser = async (target: UserProfile, changes: { role?: UserRole; active?: boolean }) => {
    if (!isAdmin) return;
    if (target.role === 'owner' && !isOwner) {
      showToast('Hanya Pemilik Aplikasi yang dapat mengubah akun pemilik.', 'error');
      return;
    }
    if (target.uid === firebaseUser?.uid && changes.active === false) {
      showToast('Anda tidak dapat menonaktifkan akun sendiri.', 'error');
      return;
    }
    setSaving(true);
    try {
      await updateDoc(doc(db, 'users', target.uid), {
        displayName: target.displayName,
        title: target.title || '',
        role: changes.role ?? target.role,
        active: changes.active ?? target.active,
        photoURL: target.photoURL || '',
        updatedAt: serverTimestamp(),
      });
      await logActivity('memperbarui hak akses tim', 'Pengaturan', target.email);
      showToast('Hak akses anggota diperbarui.', 'sukses');
      await loadTeam();
    } catch (err) {
      showToast(parseFriendlyError(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleRevokeInvite = async () => {
    if (!deleteInvite) return;
    setSaving(true);
    try {
      await deleteDoc(doc(db, 'invitations', deleteInvite.id));
      await logActivity('menghapus undangan tim', 'Pengaturan', deleteInvite.email);
      showToast('Undangan dihapus.', 'info');
      setDeleteInvite(null);
      await loadTeam();
    } catch (err) {
      showToast(parseFriendlyError(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateAcademicYear = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !isAdmin || !newYearLabel.trim()) return;
    setSaving(true);
    try {
      const slug = newYearLabel.trim().replace(/[^a-zA-Z0-9]+/g, '_');
      const yId = `tp_${slug}`;
      const s1Id = `sem_${slug}_1`;
      const s2Id = `sem_${slug}_2`;

      await setDoc(doc(db, 'academic_years', yId), {
        label: newYearLabel.trim().slice(0, 30),
        startDate: newYearStart,
        endDate: newYearEnd,
        status: 'aktif',
        isCurrent: false,
        ownerId: firebaseUser.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const startYr = newYearStart.slice(0, 4);
      const endYr = newYearEnd.slice(0, 4);
      await setDoc(doc(db, 'semesters', s1Id), {
        academicYearId: yId,
        name: 'Semester 1',
        startDate: newYearStart,
        endDate: `${startYr}-12-23`,
        status: 'aktif',
        isCurrent: false,
        ownerId: firebaseUser.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await setDoc(doc(db, 'semesters', s2Id), {
        academicYearId: yId,
        name: 'Semester 2',
        startDate: `${endYr}-01-04`,
        endDate: newYearEnd,
        status: 'aktif',
        isCurrent: false,
        ownerId: firebaseUser.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await logActivity('membuat Tahun Pelajaran baru', 'Pengaturan', newYearLabel.trim());
      showToast('Tahun Pelajaran dan Semester 1–2 berhasil ditambahkan. Data lama tetap utuh.', 'sukses');
      setNewYearLabel('');
      await refreshPeriods();
    } catch (err) {
      showToast(parseFriendlyError(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleYearStatus = async (yr: AcademicYear, nextStatus: AcademicYear['status']) => {
    if (!isAdmin) return;
    setSaving(true);
    try {
      await updateDoc(doc(db, 'academic_years', yr.id), {
        label: yr.label,
        startDate: yr.startDate,
        endDate: yr.endDate,
        status: nextStatus,
        isCurrent: yr.isCurrent,
        updatedAt: serverTimestamp(),
      });
      await logActivity(`mengubah status periode ke ${nextStatus}`, 'Pengaturan', yr.label);
      showToast(`Status Tahun Pelajaran ${yr.label} diubah menjadi ${nextStatus}.`, 'sukses');
      await refreshPeriods();
    } catch (err) {
      showToast(parseFriendlyError(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSetCurrentYear = async (yr: AcademicYear) => {
    if (!isAdmin) return;
    setSaving(true);
    try {
      for (const other of academicYears) {
        if (other.isCurrent && other.id !== yr.id) {
          await updateDoc(doc(db, 'academic_years', other.id), {
            label: other.label,
            startDate: other.startDate,
            endDate: other.endDate,
            status: other.status,
            isCurrent: false,
            updatedAt: serverTimestamp(),
          });
        }
      }
      await updateDoc(doc(db, 'academic_years', yr.id), {
        label: yr.label,
        startDate: yr.startDate,
        endDate: yr.endDate,
        status: yr.status,
        isCurrent: true,
        updatedAt: serverTimestamp(),
      });
      await logActivity('menetapkan Tahun Pelajaran berjalan', 'Pengaturan', yr.label);
      showToast(`TP ${yr.label} ditetapkan sebagai periode berjalan.`, 'sukses');
      await refreshPeriods();
    } catch (err) {
      showToast(parseFriendlyError(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleExportJsonBackup = async () => {
    if (!firebaseUser || !profile || !isAdmin || !activeYearId) return;
    setSaving(true);
    try {
      const collectionsToExport = [
        'programs',
        'events',
        'tasks',
        'curriculum_items',
        'files',
        'reports',
        'publications_draft',
      ];
      const snapshotData: Record<string, unknown[]> = {};
      let totalCount = 0;

      for (const colName of collectionsToExport) {
        const snap = await getDocs(
          query(collection(db, colName), where('academicYearId', '==', activeYearId), limit(500))
        );
        const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        snapshotData[colName] = rows;
        totalCount += rows.length;
      }

      const payload = {
        app: 'Lentera Akademik 97',
        academicYear: activeYear?.label || activeYearId,
        exportedAt: new Date().toISOString(),
        exportedBy: profile.displayName || profile.email,
        note: 'Cadangan metadata & catatan akademik (tidak termasuk berkas biner eksternal seperti file Google Drive atau video YouTube).',
        data: snapshotData,
      };

      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `cadangan-lentera97-tp-${(activeYear?.label || 'aktif').replace(/\//g, '-')}.json`;
      a.click();
      URL.revokeObjectURL(url);

      const logId = generateDocId('bkp');
      await setDoc(doc(db, 'backup_logs', logId), {
        actorUid: firebaseUser.uid,
        actorName: profile.displayName || profile.email,
        scope: `TP ${activeYear?.label || activeYearId} (data inti non-sensitif)`,
        itemCount: totalCount,
        format: 'JSON',
        createdAt: serverTimestamp(),
      });
      await logActivity('mengekspor cadangan JSON', 'Pengaturan', `TP ${activeYear?.label}`);
      showToast(`Cadangan berhasil diunduh (${totalCount} catatan).`, 'sukses');
      await loadBackupLogs();
    } catch (err) {
      showToast(parseFriendlyError(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const tabs: { key: SettingsTab; label: string; adminOnly?: boolean; icon: React.ComponentType<{ className?: string }> }[] = [
    { key: 'profil', label: 'Profil Saya', icon: ShieldCheck },
    { key: 'tim', label: 'Tim & Undangan', adminOnly: true, icon: Users },
    { key: 'periode', label: 'Tahun Pelajaran', adminOnly: true, icon: CalendarRange },
    { key: 'backup', label: 'Pencadangan', adminOnly: true, icon: DatabaseBackup },
    { key: 'aktivitas', label: 'Riwayat Aktivitas', icon: Activity },
    { key: 'integrasi', label: 'Integrasi & Sistem', icon: ShieldCheck },
  ];

  const visibleTabs = tabs.filter((t) => !t.adminOnly || isAdmin);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Pengaturan"
        subtitle="Kelola profil pengguna, anggota tim akademik, siklus Tahun Pelajaran, pencadangan data, dan catatan integrasi."
      />

      <div className="flex flex-wrap gap-1.5 border-b border-slate-200 dark:border-slate-800 pb-3">
        {visibleTabs.map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                tab === t.key
                  ? 'bg-[#0B1F3A] text-white dark:bg-[#C99A2E] dark:text-[#061224]'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* PROFIL */}
      {tab === 'profil' && (
        <form
          onSubmit={handleSaveProfile}
          className="max-w-xl rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1E36] p-6 space-y-4"
        >
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-[#0B1F3A] dark:text-white">Informasi Akun</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">{profile?.email}</p>
            </div>
            <StatusText label={ROLE_LABELS[profile?.role || 'viewer']} tone="gold" />
          </div>
          <div>
            <label className={labelCls}>Nama Lengkap</label>
            <input
              type="text"
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>Jabatan / Peran Sekolah</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Contoh: Wakil Kepala Sekolah Bidang Akademik"
              className={inputCls}
            />
          </div>
          <div className="pt-2">
            <button type="submit" disabled={saving} className={btnPrimaryCls}>
              {saving ? 'Menyimpan...' : 'Simpan Perubahan'}
            </button>
          </div>
        </form>
      )}

      {/* TIM & UNDANGAN */}
      {tab === 'tim' && isAdmin && (
        <div className="space-y-6">
          <form
            onSubmit={handleInvite}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1E36] p-6 space-y-4"
          >
            <div className="flex items-center gap-2">
              <UserPlus className="w-4 h-4 text-[#0B1F3A] dark:text-[#DFB54D]" />
              <h2 className="text-base font-bold text-[#0B1F3A] dark:text-white">Undang Anggota Tim Akademik</h2>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Ruang kerja bersifat tertutup khusus undangan. Pendaftaran publik dinonaktifkan.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className={labelCls}>Email Google / Belajar.id</label>
                <input
                  type="email"
                  required
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  placeholder="nama@guru.smp.belajar.id"
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Nama Lengkap</label>
                <input
                  type="text"
                  value={inviteName}
                  onChange={(e) => setInviteName(e.target.value)}
                  placeholder="Opsional"
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Jabatan</label>
                <input
                  type="text"
                  value={inviteTitle}
                  onChange={(e) => setInviteTitle(e.target.value)}
                  placeholder="Staf Kurikulum / Guru"
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Peran Akses</label>
                <select
                  value={inviteRole}
                  onChange={(e) => setInviteRole(e.target.value as Exclude<UserRole, 'owner'>)}
                  className={inputCls}
                >
                  <option value="editor">Penyunting</option>
                  <option value="admin">Admin Akademik</option>
                  <option value="viewer">Pembaca</option>
                </select>
              </div>
            </div>
            <button type="submit" disabled={saving} className={btnPrimaryCls}>
              <Plus className="w-4 h-4" />
              Catat Undangan
            </button>
          </form>

          {loadingTeam ? (
            <LoadingRows count={4} />
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1E36] overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
                  <h3 className="text-sm font-bold text-[#0B1F3A] dark:text-white">
                    Anggota Terdaftar ({users.length})
                  </h3>
                </div>
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {users.map((u) => (
                    <div key={u.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-[#0B1F3A] dark:text-white truncate">
                          {u.displayName}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {u.email} · {u.title || 'Tim Akademik'}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <select
                          value={u.role}
                          disabled={u.role === 'owner' && !isOwner}
                          onChange={(e) => handleUpdateUser(u, { role: e.target.value as UserRole })}
                          className="text-xs px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B172A] text-slate-800 dark:text-slate-100"
                        >
                          {u.role === 'owner' && <option value="owner">Pemilik Aplikasi</option>}
                          <option value="admin">Admin Akademik</option>
                          <option value="editor">Penyunting</option>
                          <option value="viewer">Pembaca</option>
                        </select>
                        <button
                          type="button"
                          disabled={u.uid === firebaseUser?.uid || u.role === 'owner'}
                          onClick={() => handleUpdateUser(u, { active: !u.active })}
                          className="text-xs px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                        >
                          {u.active ? 'Aktif' : 'Nonaktif'}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1E36] overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
                  <h3 className="text-sm font-bold text-[#0B1F3A] dark:text-white">
                    Daftar Undangan ({invitations.length})
                  </h3>
                </div>
                {invitations.length === 0 ? (
                  <p className="p-5 text-xs text-slate-500 dark:text-slate-400">
                    Belum ada undangan tercatat.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {invitations.map((inv) => (
                      <div key={inv.id} className="p-4 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-[#0B1F3A] dark:text-white truncate">
                            {inv.email}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400">
                            {ROLE_LABELS[inv.role]} · {inv.status}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setDeleteInvite(inv)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                          title="Hapus undangan"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAHUN PELAJARAN */}
      {tab === 'periode' && isAdmin && (
        <div className="space-y-6">
          <form
            onSubmit={handleCreateAcademicYear}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1E36] p-6 space-y-4"
          >
            <h2 className="text-base font-bold text-[#0B1F3A] dark:text-white">
              Tambah Tahun Pelajaran Baru
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Menambahkan periode baru akan otomatis membuat Semester 1 dan Semester 2 tanpa menghapus data lama dan tanpa menyalin nilai asesmen atau catatan supervisi.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className={labelCls}>Label Tahun Pelajaran</label>
                <input
                  type="text"
                  required
                  value={newYearLabel}
                  onChange={(e) => setNewYearLabel(e.target.value)}
                  placeholder="2027/2028"
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Tanggal Mulai</label>
                <input
                  type="date"
                  required
                  value={newYearStart}
                  onChange={(e) => setNewYearStart(e.target.value)}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Tanggal Selesai</label>
                <input
                  type="date"
                  required
                  value={newYearEnd}
                  onChange={(e) => setNewYearEnd(e.target.value)}
                  className={inputCls}
                />
              </div>
            </div>
            <button type="submit" disabled={saving} className={btnPrimaryCls}>
              <Plus className="w-4 h-4" />
              Buat Tahun Pelajaran & Semester
            </button>
          </form>

          <div className="space-y-3">
            {academicYears.map((yr) => {
              const yrSems: Semester[] = semesters.filter((s) => s.academicYearId === yr.id);
              return (
                <div
                  key={yr.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1E36] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div>
                    <div className="flex items-center gap-2.5">
                      <h3 className="text-base font-bold text-[#0B1F3A] dark:text-white">
                        Tahun Pelajaran {yr.label}
                      </h3>
                      {yr.isCurrent && <StatusText label="Periode Berjalan" tone="green" />}
                      <StatusText
                        label={yr.status === 'terkunci' ? 'Terkunci' : yr.status === 'arsip' ? 'Diarsipkan' : 'Aktif'}
                        tone={yr.status === 'terkunci' ? 'amber' : 'navy'}
                      />
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      {formatTanggalID(yr.startDate)} s.d. {formatTanggalID(yr.endDate)} ·{' '}
                      {yrSems.map((s) => s.name).join(', ') || 'Belum ada semester'}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {!yr.isCurrent && (
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => handleSetCurrentYear(yr)}
                        className={btnSecondaryCls}
                      >
                        Jadikan Berjalan
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() =>
                        handleToggleYearStatus(yr, yr.status === 'terkunci' ? 'aktif' : 'terkunci')
                      }
                      className={btnSecondaryCls}
                    >
                      {yr.status === 'terkunci' ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                      {yr.status === 'terkunci' ? 'Buka Kunci' : 'Kunci'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* PENCADANGAN */}
      {tab === 'backup' && isAdmin && (
        <div className="space-y-6">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1E36] p-6 space-y-4">
            <h2 className="text-base font-bold text-[#0B1F3A] dark:text-white">
              Ekspor & Pencadangan Data Periode Aktif
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              Unduh salinan JSON untuk Program Kerja, Kalender, Tugas, Kurikulum, Metadata File/Arsip, Laporan, dan Draf Publikasi pada TP{' '}
              <strong>{activeYear?.label || '-'}</strong>. Cadangan basis data terpisah dari berkas eksternal (tautan Google Drive / YouTube).
            </p>
            <button type="button" disabled={saving} onClick={handleExportJsonBackup} className={btnPrimaryCls}>
              <Download className="w-4 h-4" />
              {saving ? 'Menyiapkan cadangan...' : 'Unduh Cadangan JSON'}
            </button>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1E36] overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-sm font-bold text-[#0B1F3A] dark:text-white">Riwayat Pencadangan</h3>
            </div>
            {loadingLogs ? (
              <div className="p-5">
                <LoadingRows count={3} />
              </div>
            ) : backupLogs.length === 0 ? (
              <p className="p-5 text-xs text-slate-500 dark:text-slate-400">Belum ada riwayat pencadangan.</p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {backupLogs.map((b) => (
                  <div key={b.id} className="px-5 py-3 flex items-center justify-between gap-4 text-xs">
                    <div>
                      <div className="font-semibold text-[#0B1F3A] dark:text-white">{b.scope}</div>
                      <div className="text-slate-500 dark:text-slate-400">
                        {b.actorName} · {b.itemCount} catatan · {b.format}
                      </div>
                    </div>
                    <span className="text-slate-400 whitespace-nowrap">{formatTanggalID(b.createdAt)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* RIWAYAT AKTIVITAS */}
      {tab === 'aktivitas' && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1E36] overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
            <h2 className="text-sm font-bold text-[#0B1F3A] dark:text-white">
              {isAdmin ? 'Log Aktivitas Tim Akademik' : 'Riwayat Aktivitas Saya'}
            </h2>
          </div>
          {loadingLogs ? (
            <div className="p-5">
              <LoadingRows count={4} />
            </div>
          ) : activityLogs.length === 0 ? (
            <p className="p-5 text-xs text-slate-500 dark:text-slate-400">Belum ada aktivitas tercatat.</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {activityLogs.map((log) => (
                <div key={log.id} className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                  <div>
                    <span className="font-semibold text-[#0B1F3A] dark:text-white">{log.actorName}</span>{' '}
                    <span className="text-slate-600 dark:text-slate-300">{log.action}</span>{' '}
                    <span className="font-medium text-[#8F6814] dark:text-[#DFB54D]">{log.targetTitle}</span>
                    <div className="text-slate-400 mt-0.5">{log.module}</div>
                  </div>
                  <span className="text-slate-400 whitespace-nowrap">{formatTanggalID(log.createdAt)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* INTEGRASI & SISTEM */}
      {tab === 'integrasi' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[
            {
              title: 'Basis Data & Autentikasi',
              desc: 'Penyimpanan cloud terstruktur dan autentikasi akun Google dengan aturan keamanan berbasis peran (Pemilik, Admin, Penyunting, Pembaca).',
            },
            {
              title: 'Asisten AI Lentera',
              desc: 'Diproses secara aman di sisi server sehingga kunci API tidak pernah dikirim ke peramban pengguna. Mendukung Mode Cepat dan Mode Mendalam.',
            },
            {
              title: 'Tautan Google Drive & YouTube',
              desc: 'Tautan YouTube diputar melalui sematan resmi. Tautan Google Drive disimpan sebagai tautan eksternal terverifikasi (bukan salinan biner di server ini).',
            },
            {
              title: 'Ekspor PDF & Excel',
              desc: 'Pembuatan PDF vektor multi-halaman (A4, A3, F4, Letter, Kustom) dengan kop surat dan nomor halaman otomatis serta impor/ekspor spreadsheet .xlsx langsung di peramban.',
            },
          ].map((card) => (
            <div
              key={card.title}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1E36] p-5"
            >
              <h3 className="text-sm font-bold text-[#0B1F3A] dark:text-white">{card.title}</h3>
              <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                {card.desc}
              </p>
            </div>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteInvite)}
        title="Hapus undangan?"
        message={`Undangan untuk ${deleteInvite?.email} akan dihapus.`}
        onConfirm={handleRevokeInvite}
        onCancel={() => setDeleteInvite(null)}
        loading={saving}
      />
    </div>
  );
}
