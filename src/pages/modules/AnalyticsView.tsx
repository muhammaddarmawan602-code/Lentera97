import React, { useRef, useState } from 'react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { BarChart3, Sparkles, Upload } from 'lucide-react';
import { useWorkspace } from '../../contexts/WorkspaceContext';
import { computeNumericStats, parseExcelFile, ParsedWorkbook } from '../../lib/excelHelper';
import { formatAngka } from '../../lib/format';
import { btnGoldCls, btnSecondaryCls, EmptyState, inputCls, labelCls, PageHeader } from '../../components/ui/Primitives';

export function AnalyticsView() {
  const { openAiDrawer, showToast } = useWorkspace();
  const fileRef = useRef<HTMLInputElement>(null);
  const [workbook, setWorkbook] = useState<ParsedWorkbook | null>(null);
  const [sheetName, setSheetName] = useState('');
  const [numericCol, setNumericCol] = useState('');
  const [groupCol, setGroupCol] = useState('');

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = await parseExcelFile(file);
      setWorkbook(parsed);
      const first = parsed.sheetNames[0] || '';
      setSheetName(first);
      const cols = parsed.sheets[first]?.[0] ? Object.keys(parsed.sheets[first][0]) : [];
      setNumericCol(cols.find((c) => /nilai|skor|jumlah|total|persen/i.test(c)) || cols[0] || '');
      setGroupCol(cols.find((c) => /kelas|mapel|bulan|kategori|semester/i.test(c)) || '');
      showToast(`File "${file.name}" berhasil dimuat.`, 'sukses');
    } catch {
      showToast('Gagal membaca spreadsheet. Gunakan format .xlsx, .xls, atau .csv.', 'error');
    }
  };

  const rows = workbook && sheetName ? workbook.sheets[sheetName] || [] : [];
  const columns = rows[0] ? Object.keys(rows[0]) : [];

  const values = rows
    .map((r) => {
      const v = r[numericCol];
      return typeof v === 'number' ? v : Number(String(v ?? '').replace(',', '.'));
    })
    .filter((n) => !Number.isNaN(n) && Number.isFinite(n));

  const stats = computeNumericStats(values);

  const groupedData = (() => {
    if (!groupCol) return [];
    const map = new Map<string, number[]>();
    for (const r of rows) {
      const key = String(r[groupCol] ?? 'Tidak Diisi').trim();
      const raw = r[numericCol];
      const num = typeof raw === 'number' ? raw : Number(String(raw ?? '').replace(',', '.'));
      if (Number.isNaN(num) || !Number.isFinite(num)) continue;
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(num);
    }
    return Array.from(map.entries()).map(([label, arr]) => ({
      label: label.length > 18 ? `${label.slice(0, 18)}…` : label,
      rataRata: computeNumericStats(arr).mean,
      jumlahData: arr.length,
    }));
  })();

  const handleAnalyzeWithAi = () => {
    const context = [
      `Sumber File: ${workbook?.fileName || '-'} | Sheet: ${sheetName}`,
      `Kolom Dianalisis: ${numericCol} (${stats.count} baris valid)`,
      `Statistik: Rata-rata=${stats.mean}, Median=${stats.median}, Min=${stats.min}, Max=${stats.max}, Simpangan Baku=${stats.stdDev}`,
      groupCol ? `Pengelompokan per "${groupCol}": ${groupedData.map((g) => `${g.label}=${g.rataRata} (n=${g.jumlahData})`).join('; ')}` : '',
    ].join('\n');
    openAiDrawer('Analisis Akademik', context);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Analisis Akademik"
        subtitle="Impor lembar kerja Excel untuk pemetaan kolom, statistik deskriptif, visualisasi tren, serta rekomendasi tindak lanjut berbasis data nyata."
        actions={
          <>
            <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv" onChange={handleUpload} className="hidden" />
            <button type="button" onClick={() => fileRef.current?.click()} className={btnSecondaryCls}>
              <Upload className="w-4 h-4" />
              {workbook ? 'Ganti File Excel' : 'Impor Spreadsheet'}
            </button>
            {workbook && stats.count > 0 && (
              <button type="button" onClick={handleAnalyzeWithAi} className={btnGoldCls}>
                <Sparkles className="w-4 h-4" />
                Analisis Mendalam AI
              </button>
            )}
          </>
        }
      />

      {!workbook ? (
        <EmptyState
          icon={<BarChart3 className="w-5 h-5" />}
          title="Unggah file Excel atau CSV untuk memulai analisis"
          description="Pilih lembar kerja, petakan kolom angka dan kategori, lalu periksa statistik dan grafik secara instan tanpa mengubah data sumber."
          action={
            <button type="button" onClick={() => fileRef.current?.click()} className={btnSecondaryCls}>
              <Upload className="w-4 h-4" />
              Pilih File Excel
            </button>
          }
        />
      ) : (
        <div className="space-y-6">
          <div className="bg-white dark:bg-[#0E1E36] border border-slate-200 dark:border-slate-800 rounded-xl p-5 grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className={labelCls}>Lembar Kerja (Sumber: {workbook.fileName})</label>
              <select value={sheetName} onChange={(e) => setSheetName(e.target.value)} className={inputCls}>
                {workbook.sheetNames.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
            <div>
              <label className={labelCls}>Kolom Numerik Dianalisis</label>
              <select value={numericCol} onChange={(e) => setNumericCol(e.target.value)} className={inputCls}>
                {columns.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <label className={labelCls}>Kelompokkan Berdasarkan</label>
              <select value={groupCol} onChange={(e) => setGroupCol(e.target.value)} className={inputCls}>
                <option value="">Tanpa Pengelompokan</option>
                {columns.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
            {[
              { label: 'Baris Valid', val: formatAngka(stats.count) },
              { label: 'Rata-rata', val: formatAngka(stats.mean, 2) },
              { label: 'Median', val: formatAngka(stats.median, 2) },
              { label: 'Minimum', val: formatAngka(stats.min, 2) },
              { label: 'Maksimum', val: formatAngka(stats.max, 2) },
              { label: 'Simpangan Baku', val: formatAngka(stats.stdDev, 2) },
            ].map((item) => (
              <div key={item.label} className="bg-white dark:bg-[#0E1E36] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                <div className="text-xs text-slate-500">{item.label}</div>
                <div className="mt-1 text-xl font-bold text-[#0B1F3A] dark:text-white tabular-nums">{item.val}</div>
              </div>
            ))}
          </div>

          {groupedData.length > 0 && (
            <div className="bg-white dark:bg-[#0E1E36] border border-slate-200 dark:border-slate-800 rounded-xl p-6">
              <h3 className="text-sm font-bold text-[#0B1F3A] dark:text-white mb-4">
                Rata-rata "{numericCol}" menurut "{groupCol}"
              </h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={groupedData} margin={{ top: 8, right: 12, left: -12, bottom: 20 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} angle={-12} textAnchor="end" height={45} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                    <Tooltip />
                    <Bar dataKey="rataRata" name="Rata-rata" fill="#0B1F3A" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          {/* Data Preview Table */}
          <div className="bg-white dark:bg-[#0E1E36] border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
            <div className="px-5 py-3 border-b border-slate-100 dark:border-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-300">
              Pratinjau Data (menampilkan hingga 20 baris pertama dari {rows.length} baris)
            </div>
            <table className="w-full text-xs">
              <thead className="bg-slate-50 dark:bg-[#0B172A] border-b border-slate-200 dark:border-slate-800">
                <tr>
                  {columns.slice(0, 8).map((c) => (
                    <th key={c} className="px-3 py-2 text-left font-semibold text-slate-600 dark:text-slate-300">{c}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {rows.slice(0, 20).map((r, i) => (
                  <tr key={i}>
                    {columns.slice(0, 8).map((c) => (
                      <td key={c} className="px-3 py-2 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {r[c] ?? '-'}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
