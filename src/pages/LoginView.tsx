import React, { useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  Loader2,
  MailCheck,
  ShieldAlert,
} from 'lucide-react';
import {
  isInsideIframe,
  parseFriendlyError,
  registerWithEmailPassword,
  resendVerificationEmail,
  sendResetPasswordEmail,
  signInWithEmailPassword,
  signInWithGoogle,
  signInWithGoogleRedirect,
} from '../lib/firebase';
import { HERO_CAMPUS_URL, LENTERA_LOGO_URL, SCHOOL_LOGO_URL } from '../lib/format';
import { useWorkspace } from '../contexts/WorkspaceContext';

type AuthMode = 'masuk' | 'daftar' | 'lupa';

export function LoginView({ onBackToPublic }: { onBackToPublic: () => void }) {
  const {
    firebaseUser,
    accessDenied,
    accessDeniedReason,
    emailUnverified,
    refreshAuthState,
    logout,
  } = useWorkspace();

  const [mode, setMode] = useState<AuthMode>('masuk');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');
  const [popupBlocked, setPopupBlocked] = useState(false);
  const [unauthorizedHost, setUnauthorizedHost] = useState('');
  const [copiedHost, setCopiedHost] = useState(false);
  const inIframe = isInsideIframe();

  const captureAuthError = (err: unknown) => {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code || '')
        : '';
    const raw = err instanceof Error ? err.message : String(err);
    if (code === 'auth/unauthorized-domain' || raw.includes('unauthorized-domain')) {
      setUnauthorizedHost(typeof window !== 'undefined' ? window.location.hostname : '');
      setCopiedHost(false);
    } else {
      setUnauthorizedHost('');
    }
    setErrorMsg(parseFriendlyError(err));
  };

  const handleCopyHost = async () => {
    if (!unauthorizedHost) return;
    try {
      await navigator.clipboard.writeText(unauthorizedHost);
      setCopiedHost(true);
      setTimeout(() => setCopiedHost(false), 2000);
    } catch {
      // Abaikan jika clipboard ditolak
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');
    setPopupBlocked(false);

    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setErrorMsg('Masukkan alamat email terlebih dahulu.');
      return;
    }

    if (mode === 'lupa') {
      setLoading(true);
      try {
        await sendResetPasswordEmail(cleanEmail);
        setInfoMsg(
          `Tautan atur ulang password telah dikirim ke ${cleanEmail}. Periksa kotak masuk atau folder spam.`
        );
      } catch (err) {
        captureAuthError(err);
      } finally {
        setLoading(false);
      }
      return;
    }

    if (!password) {
      setErrorMsg('Masukkan password terlebih dahulu.');
      return;
    }

    if (mode === 'daftar') {
      if (password.length < 6) {
        setErrorMsg('Password minimal terdiri dari 6 karakter.');
        return;
      }
      if (password !== confirmPassword) {
        setErrorMsg('Konfirmasi password tidak cocok.');
        return;
      }
      setLoading(true);
      try {
        await registerWithEmailPassword(cleanEmail, password);
        setInfoMsg(
          `Akun berhasil dibuat. Tautan verifikasi email telah dikirim ke ${cleanEmail}.`
        );
      } catch (err) {
        captureAuthError(err);
      } finally {
        setLoading(false);
      }
      return;
    }

    setLoading(true);
    try {
      setUnauthorizedHost('');
      await signInWithEmailPassword(cleanEmail, password);
    } catch (err) {
      captureAuthError(err);
    } finally {
      setLoading(false);
    }
  };

  const handleResendVerify = async () => {
    setLoading(true);
    setErrorMsg('');
    setInfoMsg('');
    try {
      await resendVerificationEmail();
      setInfoMsg(
        `Tautan verifikasi email telah dikirim ulang ke ${firebaseUser?.email || email}.`
      );
    } catch (err) {
      setErrorMsg(parseFriendlyError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleCheckVerified = async () => {
    setLoading(true);
    setErrorMsg('');
    setInfoMsg('');
    try {
      const ok = await refreshAuthState();
      if (!ok) {
        setInfoMsg(
          'Email Anda belum terverifikasi. Pastikan tautan di kotak masuk atau folder spam sudah diklik.'
        );
      }
    } catch (err) {
      setErrorMsg(parseFriendlyError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleRedirectLogin = async () => {
    setLoading(true);
    setErrorMsg('');
    setInfoMsg('');
    try {
      await signInWithGoogleRedirect();
    } catch (err) {
      setErrorMsg(parseFriendlyError(err));
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setLoading(true);
    setErrorMsg('');
    setInfoMsg('');
    setPopupBlocked(false);
    try {
      await signInWithGoogle();
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code || '')
          : '';
      const raw = err instanceof Error ? err.message : String(err);
      const isBlocked = code === 'auth/popup-blocked' || raw.includes('popup-blocked');

      if (isBlocked) {
        if (!inIframe) {
          await handleRedirectLogin();
          return;
        }
        setPopupBlocked(true);
        setUnauthorizedHost('');
        setErrorMsg(
          'Jendela sembul Google diblokir oleh peramban. Anda bisa langsung masuk memakai Email & Password di atas, atau buka halaman di tab baru.'
        );
      } else {
        captureAuthError(err);
      }
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-[#F6F8FB] dark:bg-[#081221]">
      {/* Left Institutional Visual Panel */}
      <div className="hidden lg:flex lg:col-span-6 relative bg-[#0B1F3A] text-white flex-col justify-between p-12 overflow-hidden">
        <img
          src={HERO_CAMPUS_URL}
          alt="Lingkungan SMP Negeri 97 Jakarta"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-30"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#061224] via-[#0B1F3A]/75 to-[#0B1F3A]/70" />

        <div className="relative flex items-center gap-3">
          <img
            src={SCHOOL_LOGO_URL}
            alt="Logo SMP Negeri 97 Jakarta"
            className="w-11 h-11 object-contain"
          />
          <div>
            <div className="font-bold text-base">SMP Negeri 97 Jakarta</div>
            <div className="text-xs text-[#DFB54D]">Lentera Akademik 97</div>
          </div>
        </div>

        <div className="relative max-w-md space-y-4">
          <h1 className="text-3xl font-bold leading-tight text-balance">
            Satu Ruang Kerja, Seluruh Pengelolaan Akademik.
          </h1>
          <p className="text-sm text-slate-200 leading-relaxed">
            Akses ruang kerja internal hanya diperuntukkan bagi Wakil Kepala Sekolah Bidang Akademik
            dan anggota tim akademik yang telah diundang dan disetujui.
          </p>
        </div>

        <div className="relative text-xs text-slate-300">
          Pemisahan akses internal dan publik diterapkan secara menyeluruh pada basis data.
        </div>
      </div>

      {/* Right Sign-In Card */}
      <div className="lg:col-span-6 flex flex-col justify-between p-6 sm:p-12">
        <button
          type="button"
          onClick={onBackToPublic}
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-[#0B1F3A] dark:hover:text-white self-start cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Kembali ke Beranda Publik
        </button>

        <div className="w-full max-w-md mx-auto my-8 bg-white dark:bg-[#0E1E36] border border-slate-200 dark:border-slate-800 rounded-2xl p-8">
          <div className="flex flex-col items-center text-center">
            <img
              src={LENTERA_LOGO_URL}
              alt="Logo Lentera Akademik 97"
              className="w-16 h-16 object-contain"
            />
            <h2 className="mt-3 text-2xl font-bold text-[#0B1F3A] dark:text-white">
              Masuk Ruang Kerja
            </h2>
            <p className="mt-1 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
              Masukkan email &amp; password langsung tanpa perlu membuka tab baru.
            </p>
          </div>

          {/* Dedicated Email Verification Step */}
          {emailUnverified ? (
            <div className="mt-6 space-y-4">
              <div className="p-4 rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 text-xs text-blue-900 dark:text-blue-200 space-y-2">
                <div className="flex items-center gap-2 font-bold text-sm">
                  <MailCheck className="w-4 h-4 shrink-0" />
                  Verifikasi Email Diperlukan
                </div>
                <p className="leading-relaxed">
                  Tautan verifikasi telah dikirim ke{' '}
                  <strong>{firebaseUser?.email}</strong>. Klik tautan pada kotak masuk atau folder
                  spam, lalu tekan tombol konfirmasi di bawah.
                </p>
              </div>

              {infoMsg && (
                <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-200">
                  {infoMsg}
                </div>
              )}
              {errorMsg && (
                <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300">
                  {errorMsg}
                </div>
              )}

              <button
                type="button"
                onClick={handleCheckVerified}
                disabled={loading}
                className="w-full py-2.5 rounded-lg bg-[#0B1F3A] hover:bg-[#132B4F] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                Saya Sudah Verifikasi
              </button>

              <div className="flex items-center justify-between text-xs pt-1">
                <button
                  type="button"
                  onClick={handleResendVerify}
                  disabled={loading}
                  className="font-semibold text-[#0B1F3A] dark:text-[#DFB54D] hover:underline cursor-pointer"
                >
                  Kirim ulang tautan
                </button>
                <button
                  type="button"
                  onClick={logout}
                  className="text-slate-500 hover:text-slate-800 dark:hover:text-white cursor-pointer"
                >
                  Keluar &amp; ganti akun
                </button>
              </div>
            </div>
          ) : (
            <>
              {accessDenied && (
                <div className="mt-5 p-4 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-sm text-amber-900 dark:text-amber-200">
                  <div className="flex items-start gap-2.5">
                    <ShieldAlert className="w-5 h-5 shrink-0 mt-0.5 text-amber-700 dark:text-amber-400" />
                    <div>
                      <div className="font-semibold">Akses Belum Aktif</div>
                      <p className="mt-1 text-xs leading-relaxed">{accessDeniedReason}</p>
                      <button
                        type="button"
                        onClick={logout}
                        className="mt-3 text-xs font-semibold underline cursor-pointer"
                      >
                        Keluar dan ganti akun
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Mode Switcher */}
              <div className="mt-6 grid grid-cols-2 gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#0B172A]">
                <button
                  type="button"
                  onClick={() => {
                    setMode('masuk');
                    setErrorMsg('');
                    setInfoMsg('');
                  }}
                  className={`py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                    mode === 'masuk' || mode === 'lupa'
                      ? 'bg-white dark:bg-[#0B1F3A] text-[#0B1F3A] dark:text-white shadow-sm'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  Masuk
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('daftar');
                    setErrorMsg('');
                    setInfoMsg('');
                  }}
                  className={`py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                    mode === 'daftar'
                      ? 'bg-white dark:bg-[#0B1F3A] text-[#0B1F3A] dark:text-white shadow-sm'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  Buat Password
                </button>
              </div>

              {infoMsg && (
                <div className="mt-4 p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-200 leading-relaxed">
                  {infoMsg}
                </div>
              )}

              {errorMsg && (
                <div className="mt-4 p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300 space-y-2.5">
                  <p className="leading-relaxed">{errorMsg}</p>
                  {unauthorizedHost && (
                    <div className="space-y-1.5 pt-1 border-t border-red-200/80 dark:border-red-800/80">
                      <p className="text-[11px] text-red-800 dark:text-red-200">
                        Tambahkan domain berikut di <strong>Firebase Console → Authentication → Settings → Authorized domains</strong>:
                      </p>
                      <div className="flex items-center gap-2">
                        <code className="flex-1 min-w-0 truncate px-2.5 py-1.5 rounded bg-white dark:bg-[#0B172A] border border-red-200 dark:border-red-800 text-[11px] text-slate-800 dark:text-slate-100 select-all">
                          {unauthorizedHost}
                        </code>
                        <button
                          type="button"
                          onClick={handleCopyHost}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-[#0B1F3A] text-white text-[11px] font-semibold hover:bg-[#132B4F] shrink-0 cursor-pointer"
                        >
                          {copiedHost ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                          {copiedHost ? 'Disalin' : 'Salin'}
                        </button>
                      </div>
                    </div>
                  )}
                  {popupBlocked && (
                    <div className="flex flex-wrap gap-2">
                      <a
                        href={typeof window !== 'undefined' ? window.location.href : '/login'}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#0B1F3A] text-white font-semibold hover:bg-[#132B4F]"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        Buka di Tab Baru
                      </a>
                      <button
                        type="button"
                        onClick={handleRedirectLogin}
                        disabled={loading}
                        className="px-3 py-1.5 rounded-md border border-red-300 dark:border-red-700 bg-white dark:bg-[#0B172A] text-red-800 dark:text-red-200 font-semibold cursor-pointer"
                      >
                        Mode Pengalihan
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Direct Email & Password Form */}
              <form onSubmit={handleEmailSubmit} className="mt-4 space-y-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Alamat Email
                  </label>
                  <input
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="nama@guru.smp.belajar.id"
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B172A] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#C99A2E]/45"
                  />
                </div>

                {mode !== 'lupa' && (
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Password
                      </label>
                      {mode === 'masuk' && (
                        <button
                          type="button"
                          onClick={() => {
                            setMode('lupa');
                            setErrorMsg('');
                            setInfoMsg('');
                          }}
                          className="text-[11px] font-medium text-[#0B1F3A] dark:text-[#DFB54D] hover:underline cursor-pointer"
                        >
                          Lupa password?
                        </button>
                      )}
                    </div>
                    <div className="relative">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        autoComplete={mode === 'daftar' ? 'new-password' : 'current-password'}
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Masukkan password"
                        className="w-full pl-3.5 pr-10 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B172A] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#C99A2E]/45"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? 'Sembunyikan password' : 'Lihat password'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                )}

                {mode === 'daftar' && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Ulangi Password
                    </label>
                    <input
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      required
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Ulangi password (min. 6 karakter)"
                      className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B172A] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#C99A2E]/45"
                    />
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 rounded-lg bg-[#0B1F3A] hover:bg-[#132B4F] dark:bg-[#C99A2E] dark:hover:bg-[#B0821C] text-white dark:text-[#061224] text-sm font-semibold transition-colors inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                  {mode === 'masuk'
                    ? 'Masuk'
                    : mode === 'daftar'
                    ? 'Buat Password & Verifikasi'
                    : 'Kirim Tautan Reset Password'}
                </button>

                {mode === 'lupa' && (
                  <button
                    type="button"
                    onClick={() => {
                      setMode('masuk');
                      setErrorMsg('');
                      setInfoMsg('');
                    }}
                    className="w-full text-center text-xs text-slate-500 hover:text-slate-800 dark:hover:text-white cursor-pointer"
                  >
                    Kembali ke halaman masuk
                  </button>
                )}
              </form>

              {/* Divider */}
              <div className="my-5 flex items-center gap-3 text-[11px] text-slate-400">
                <span className="flex-1 h-px bg-slate-200 dark:bg-slate-800" />
                <span>atau</span>
                <span className="flex-1 h-px bg-slate-200 dark:bg-slate-800" />
              </div>

              <button
                type="button"
                onClick={handleGoogleLogin}
                disabled={loading}
                className="w-full flex items-center justify-center gap-3 px-4 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B172A] hover:bg-slate-50 dark:hover:bg-slate-800 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 transition-colors cursor-pointer disabled:opacity-60"
              >
                <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
                  <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
                  <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
                  <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
                  <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
                </svg>
                Masuk dengan Google
              </button>

              <p className="mt-4 text-center text-[11px] text-slate-500 dark:text-slate-400">
                Pendaftaran bebas tidak berlaku. Hanya email yang diundang oleh Wakasek Akademik yang dapat membuka data internal.
              </p>
            </>
          )}
        </div>

        <div className="text-center text-xs text-slate-500 dark:text-slate-400">
          Lentera Akademik 97 · SMP Negeri 97 Jakarta
        </div>
      </div>
    </div>
  );
}
