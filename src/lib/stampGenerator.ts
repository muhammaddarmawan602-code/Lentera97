import { PdfExportSettings } from '../types/academic';

function drawArcText(
  ctx: CanvasRenderingContext2D,
  text: string,
  centerX: number,
  centerY: number,
  radius: number,
  startAngle: number,
  endAngle: number,
  inward: boolean
) {
  const clean = text.trim();
  if (!clean) return;
  const totalAngle = endAngle - startAngle;
  const step = clean.length > 1 ? totalAngle / (clean.length - 1) : 0;

  ctx.save();
  for (let i = 0; i < clean.length; i++) {
    const angle = clean.length > 1 ? startAngle + i * step : (startAngle + endAngle) / 2;
    ctx.save();
    ctx.translate(centerX + Math.cos(angle) * radius, centerY + Math.sin(angle) * radius);
    ctx.rotate(inward ? angle - Math.PI / 2 : angle + Math.PI / 2);
    ctx.fillText(clean[i], 0, 0);
    ctx.restore();
  }
  ctx.restore();
}

export function generateSchoolStampDataUrl(settings: PdfExportSettings): string {
  if (settings.stampMode === 'unggah' && settings.stampCustomDataUrl?.trim()) {
    return settings.stampCustomDataUrl.trim();
  }

  const size = 400;
  const cx = size / 2;
  const cy = size / 2;
  const color = settings.stampColor || '#2E2E8F';
  const alpha = Math.max(0.2, Math.min(1, settings.stampOpacity ?? 0.72));

  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  ctx.clearRect(0, 0, size, size);
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Ring luar ganda tebal-tipis + ring dalam (menyerupai stempel dinas DKI)
  ctx.lineWidth = 8.5;
  ctx.beginPath();
  ctx.arc(cx, cy, 180, 0, Math.PI * 2);
  ctx.stroke();

  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.arc(cx, cy, 167, 0, Math.PI * 2);
  ctx.stroke();

  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.arc(cx, cy, 114, 0, Math.PI * 2);
  ctx.stroke();

  // Teks lengkung atas
  const topText = (settings.stampTopText || 'PEMERINTAH PROVINSI DKI JAKARTA').toUpperCase();
  ctx.font = 'bold 21px Arial, sans-serif';
  drawArcText(ctx, topText, cx, cy, 141, -Math.PI * 0.9, -Math.PI * 0.1, false);

  // Teks lengkung bawah
  const bottomText = (settings.stampBottomText || 'DINAS PENDIDIKAN').toUpperCase();
  ctx.font = 'bold 23px Arial, sans-serif';
  drawArcText(ctx, bottomText, cx, cy, 141, Math.PI * 0.78, Math.PI * 0.22, true);

  // Bintang kecil di sisi kiri dan kanan
  ctx.font = 'bold 22px Arial, sans-serif';
  ctx.fillText('★', cx - 141, cy + 4);
  ctx.fillText('★', cx + 141, cy + 4);

  // Perisai sederhana di tengah (ilustrasi Jaya Raya + Monas + SMPN 97)
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(cx - 56, cy - 66);
  ctx.lineTo(cx + 56, cy - 66);
  ctx.lineTo(cx + 56, cy - 4);
  ctx.quadraticCurveTo(cx + 54, cy + 42, cx, cy + 56);
  ctx.quadraticCurveTo(cx - 54, cy + 42, cx - 56, cy - 4);
  ctx.closePath();
  ctx.stroke();

  // Pita atas perisai: JAYA RAYA
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(cx - 56, cy - 40);
  ctx.lineTo(cx + 56, cy - 40);
  ctx.stroke();
  ctx.font = 'bold 14px Arial, sans-serif';
  ctx.fillText('JAYA RAYA', cx, cy - 52);

  // Siluet tugu Monas di tengah perisai
  ctx.beginPath();
  ctx.moveTo(cx, cy - 30);
  ctx.lineTo(cx + 4, cy - 18);
  ctx.lineTo(cx + 3, cy + 16);
  ctx.lineTo(cx + 15, cy + 22);
  ctx.lineTo(cx + 12, cy + 30);
  ctx.lineTo(cx - 12, cy + 30);
  ctx.lineTo(cx - 15, cy + 22);
  ctx.lineTo(cx - 3, cy + 16);
  ctx.lineTo(cx - 4, cy - 18);
  ctx.closePath();
  ctx.fill();

  // Lengkung padi & kapas sederhana
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.arc(cx, cy + 2, 34, Math.PI * 0.68, Math.PI * 1.15);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy + 2, 34, -Math.PI * 0.15, Math.PI * 0.32);
  ctx.stroke();

  // Label bawah perisai: SMPN 97 (atau teks tengah kustom)
  const centerLabel = (settings.stampCenterText || 'SMPN 97').toUpperCase();
  ctx.font = 'bold 20px Arial, sans-serif';
  ctx.fillText(centerLabel, cx, cy + 79);

  return canvas.toDataURL('image/png');
}
