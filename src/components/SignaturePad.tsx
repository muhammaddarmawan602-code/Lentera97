import React, { useEffect, useRef, useState } from 'react';
import { Eraser, ImagePlus, Trash2, Undo2 } from 'lucide-react';

export function SignaturePad({
  label,
  value,
  onChange,
  onNotify,
}: {
  label: string;
  value?: string;
  onChange: (dataUrl: string) => void;
  onNotify?: (msg: string, type?: 'sukses' | 'error' | 'info') => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const drawingRef = useRef(false);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);
  const historyRef = useRef<string[]>([]);

  const [inkColor, setInkColor] = useState<'#0B1F3A' | '#0F172A'>('#0B1F3A');
  const [hasStroke, setHasStroke] = useState(false);

  // Gambar nilai existing jika ada (hanya saat kosong atau berubah dari luar)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    if (!value) {
      setHasStroke(false);
      return;
    }
    setHasStroke(true);
  }, [value]);

  const getPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    canvas.setPointerCapture(e.pointerId);
    historyRef.current = [...historyRef.current.slice(-10), canvas.toDataURL('image/png')];

    // Jika sebelumnya sudah ada gambar uploaded/value dan kanvas kosong, tetap izinkan gambar baru
    drawingRef.current = true;
    const pt = getPoint(e);
    lastPointRef.current = pt;

    ctx.strokeStyle = inkColor;
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, 1.4, 0, Math.PI * 2);
    ctx.fillStyle = inkColor;
    ctx.fill();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx || !lastPointRef.current) return;

    const pt = getPoint(e);
    ctx.strokeStyle = inkColor;
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(lastPointRef.current.x, lastPointRef.current.y);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
    lastPointRef.current = pt;
  };

  const handlePointerUp = () => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    lastPointRef.current = null;
    const canvas = canvasRef.current;
    if (!canvas) return;
    setHasStroke(true);
    onChange(canvas.toDataURL('image/png'));
  };

  const handleClear = () => {
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
    }
    historyRef.current = [];
    setHasStroke(false);
    onChange('');
  };

  const handleUndo = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const prev = historyRef.current.pop();
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!prev) {
      setHasStroke(false);
      onChange('');
      return;
    }
    const img = new Image();
    img.onload = () => {
      ctx.drawImage(img, 0, 0);
      const nextUrl = canvas.toDataURL('image/png');
      setHasStroke(true);
      onChange(nextUrl);
    };
    img.src = prev;
  };

  const handleUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/jpg', 'image/webp'].includes(file.type)) {
      onNotify?.('Gunakan gambar PNG (latar transparan disarankan), JPG, atau WEBP.', 'error');
      return;
    }
    if (file.size > 512 * 1024) {
      onNotify?.('Ukuran gambar tanda tangan maksimal 512 KB.', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        ctx?.clearRect(0, 0, canvas.width, canvas.height);
      }
      setHasStroke(true);
      onChange(dataUrl);
      onNotify?.('Gambar tanda tangan berhasil dipasang.', 'sukses');
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">{label}</span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setInkColor('#0B1F3A')}
            className={`w-4 h-4 rounded-full bg-[#0B1F3A] border-2 cursor-pointer ${
              inkColor === '#0B1F3A' ? 'border-[#C99A2E] scale-110' : 'border-transparent'
            }`}
            title="Tinta biru tua"
            aria-label="Pilih tinta biru tua"
          />
          <button
            type="button"
            onClick={() => setInkColor('#0F172A')}
            className={`w-4 h-4 rounded-full bg-[#0F172A] border-2 cursor-pointer ${
              inkColor === '#0F172A' ? 'border-[#C99A2E] scale-110' : 'border-transparent'
            }`}
            title="Tinta hitam"
            aria-label="Pilih tinta hitam"
          />
          <input
            ref={fileRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={handleUpload}
          />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] rounded border border-slate-300 dark:border-slate-600 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <ImagePlus className="w-3 h-3" />
            Unggah
          </button>
          <button
            type="button"
            onClick={handleUndo}
            disabled={historyRef.current.length === 0}
            className="p-1 rounded text-slate-500 hover:text-slate-800 dark:hover:text-white disabled:opacity-40 cursor-pointer"
            title="Urungkan goresan"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleClear}
            disabled={!hasStroke && !value}
            className="p-1 rounded text-slate-500 hover:text-red-600 disabled:opacity-40 cursor-pointer"
            title="Hapus tanda tangan"
          >
            {value ? <Trash2 className="w-3.5 h-3.5" /> : <Eraser className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      <div className="relative rounded-lg border border-dashed border-slate-300 dark:border-slate-600 bg-white overflow-hidden">
        {value && !hasStroke ? null : null}
        <canvas
          ref={canvasRef}
          width={480}
          height={140}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={handlePointerUp}
          className="w-full h-24 touch-none cursor-crosshair block"
        />
        {value && (
          <img
            src={value}
            alt={label}
            className="pointer-events-none absolute inset-0 w-full h-full object-contain p-1.5 opacity-90"
            style={{ display: historyRef.current.length > 0 ? 'none' : 'block' }}
          />
        )}
        {!value && !hasStroke && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-[11px] text-slate-400">
            Goreskan tanda tangan di sini atau klik Unggah
          </div>
        )}
      </div>
    </div>
  );
}
