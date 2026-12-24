import React, { useState } from 'react';
import { ArrowLeft, ExternalLink, ShieldAlert } from 'lucide-react';
import {
  isInsideIframe,
  parseFriendlyError,
  signInWithGoogle,
  signInWithGoogleRedirect,
} from '../lib/firebase';
import { HERO_CAMPUS_URL, LENTERA_LOGO_URL, SCHOOL_LOGO_URL } from '../lib/format';
import { useWorkspace } from '../contexts/WorkspaceContext';

export function LoginView({ onBackToPublic }: { onBackToPublic: () => void }) {
  const { accessDenied, accessDeniedReason, logout } = useWorkspace();
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [popupBlocked, setPopupBlocked] = useState(false);
  const inIframe = isInsideIframe();

  const handleRedirectLogin = async () => {
    setLoading(true);
    setErrorMsg('');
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
    setPopupBlocked(false);
    try {
      await signInWithGoogle();
    } catch (err) {
      const code = typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code || '')
        : '';
      const raw = err instanceof Error ? err.message : String(err);
      const isBlocked = code === 'auth/popup-blocked' || raw.includes('popup-blocked');

      if (isBlocked) {
        if (!inIframe) {
          // Di tab peramban biasa, langsung beralih ke mode pengalihan (tanpa popup)
          await handleRedirectLogin();
          return;
        }
        setPopupBlocked(true);
        setErrorMsg(
          'Jendela sembul diblokir oleh peramban. Silakan buka halaman login di tab baru atau coba mode pengalihan di bawah.'
        );
      } else {
        setErrorMsg(parseFriendlyError(err));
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
          <img src={SCHOOL_LOGO_URL} alt="Logo SMP Negeri 97 Jakarta" className="w-11 h-11 object-contain" />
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

        <div className="w-full max-w-md mx-auto my-12 bg-white dark:bg-[#0E1E36] border border-slate-200 dark:border-slate-800 rounded-2xl p-8">
          <div className="flex flex-col items-center text-center">
            <img
              src={LENTERA_LOGO_URL}
              alt="Logo Lentera Akademik 97"
              className="w-20 h-20 object-contain"
            />
            <h2 className="mt-4 text-2xl font-bold text-[#0B1F3A] dark:text-white">
              Masuk Ruang Kerja
            </h2>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
              Gunakan akun Google resmi yang telah terdaftar atau diundang oleh Wakasek Akademik.
            </p>
          </div>

          {accessDenied && (
            <div className="mt-6 p-4 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-sm text-amber-900 dark:text-amber-200">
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

          {errorMsg && (
            <div className="mt-5 p-3.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300 space-y-3">
              <p className="leading-relaxed">{errorMsg}</p>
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
                    Masuk Tanpa Popup
                  </button>
                </div>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={handleGoogleLogin}
            disabled={loading}
            className="mt-7 w-full flex items-center justify-center gap-3 px-4 py-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B172A] hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-semibold text-slate-800 dark:text-slate-100 transition-colors cursor-pointer disabled:opacity-60"
          >
            <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true">
              <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
              <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
              <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
              <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
            </svg>
            {loading ? 'Menghubungkan akun...' : 'Masuk dengan Google'}
          </button>

          <button
            type="button"
            onClick={handleRedirectLogin}
            disabled={loading}
            className="mt-3 w-full text-center text-xs font-medium text-[#0B1F3A] dark:text-[#DFB54D] hover:underline cursor-pointer disabled:opacity-50"
          >
            Popup diblokir? Masuk tanpa popup (mode pengalihan)
          </button>

          <p className="mt-5 text-center text-xs text-slate-500 dark:text-slate-400">
            Pendaftaran bebas tidak tersedia. Hanya akun yang diundang yang dapat mengakses data internal.
          </p>
        </div>

        <div className="text-center text-xs text-slate-500 dark:text-slate-400">
          Lentera Akademik 97 · SMP Negeri 97 Jakarta
        </div>
      </div>
    </div>
  );
}
