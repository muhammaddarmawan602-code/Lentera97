import { CalendarEvent } from '../types/academic';
import { formatTanggalID } from './format';

export type CalendarEventGroup = 'libur' | 'asesmen' | 'program';

export const HOLIDAY_CATEGORIES = [
  'Libur Nasional',
  'Libur Sekolah',
  'Libur Semester',
  'Cuti Bersama',
] as const;

export const ASSESSMENT_CATEGORIES = ['Asesmen & Ujian'] as const;

export const PROGRAM_CATEGORIES = [
  'Rapat Akademik',
  'Kurikulum',
  'Supervisi Guru',
  'Kegiatan Murid',
  'Pelatihan',
  'Lainnya',
] as const;

export const ALL_EVENT_CATEGORIES: string[] = [
  ...HOLIDAY_CATEGORIES,
  ...ASSESSMENT_CATEGORIES,
  ...PROGRAM_CATEGORIES,
];

export interface EventColorStyle {
  group: CalendarEventGroup;
  groupLabel: string;
  chipCls: string;
  dotCls: string;
  textCls: string;
  rowBgCls: string;
  dotHex: string;
  pdfRowFill: [number, number, number];
  pdfTextColor: [number, number, number];
}

const HOLIDAY_STYLE: EventColorStyle = {
  group: 'libur',
  groupLabel: 'Tanggal Libur',
  chipCls:
    'bg-red-100 text-red-800 border border-red-200 hover:bg-red-200/80 dark:bg-red-950/70 dark:text-red-200 dark:border-red-800/80',
  dotCls: 'bg-red-600 dark:bg-red-500',
  textCls: 'text-red-700 dark:text-red-300',
  rowBgCls: 'bg-red-50/55 dark:bg-red-950/20',
  dotHex: '#DC2626',
  pdfRowFill: [254, 226, 226],
  pdfTextColor: [153, 27, 27],
};

const ASSESSMENT_STYLE: EventColorStyle = {
  group: 'asesmen',
  groupLabel: 'Asesmen & Ujian',
  chipCls:
    'bg-amber-100 text-amber-900 border border-amber-300 hover:bg-amber-200/80 dark:bg-amber-950/70 dark:text-amber-200 dark:border-amber-700/80',
  dotCls: 'bg-amber-500 dark:bg-amber-400',
  textCls: 'text-amber-800 dark:text-amber-300',
  rowBgCls: 'bg-amber-50/45 dark:bg-amber-950/15',
  dotHex: '#D97706',
  pdfRowFill: [254, 243, 199],
  pdfTextColor: [146, 64, 14],
};

const PROGRAM_STYLE_MAP: Record<string, EventColorStyle> = {
  'Rapat Akademik': {
    group: 'program',
    groupLabel: 'Program Lainnya',
    chipCls:
      'bg-[#0B1F3A]/10 text-[#0B1F3A] border border-[#0B1F3A]/20 hover:bg-[#0B1F3A]/20 dark:bg-sky-950/70 dark:text-sky-200 dark:border-sky-800/80',
    dotCls: 'bg-[#0B1F3A] dark:bg-sky-400',
    textCls: 'text-[#0B1F3A] dark:text-sky-300',
    rowBgCls: '',
    dotHex: '#0B1F3A',
    pdfRowFill: [239, 246, 255],
    pdfTextColor: [11, 31, 58],
  },
  Kurikulum: {
    group: 'program',
    groupLabel: 'Program Lainnya',
    chipCls:
      'bg-teal-100 text-teal-900 border border-teal-200 hover:bg-teal-200/80 dark:bg-teal-950/70 dark:text-teal-200 dark:border-teal-800/80',
    dotCls: 'bg-teal-600 dark:bg-teal-400',
    textCls: 'text-teal-800 dark:text-teal-300',
    rowBgCls: '',
    dotHex: '#0D9488',
    pdfRowFill: [240, 253, 250],
    pdfTextColor: [17, 94, 89],
  },
  'Supervisi Guru': {
    group: 'program',
    groupLabel: 'Program Lainnya',
    chipCls:
      'bg-indigo-100 text-indigo-900 border border-indigo-200 hover:bg-indigo-200/80 dark:bg-indigo-950/70 dark:text-indigo-200 dark:border-indigo-800/80',
    dotCls: 'bg-indigo-600 dark:bg-indigo-400',
    textCls: 'text-indigo-800 dark:text-indigo-300',
    rowBgCls: '',
    dotHex: '#4F46E5',
    pdfRowFill: [238, 242, 255],
    pdfTextColor: [55, 48, 163],
  },
  'Kegiatan Murid': {
    group: 'program',
    groupLabel: 'Program Lainnya',
    chipCls:
      'bg-emerald-100 text-emerald-900 border border-emerald-200 hover:bg-emerald-200/80 dark:bg-emerald-950/70 dark:text-emerald-200 dark:border-emerald-800/80',
    dotCls: 'bg-emerald-600 dark:bg-emerald-400',
    textCls: 'text-emerald-800 dark:text-emerald-300',
    rowBgCls: '',
    dotHex: '#059669',
    pdfRowFill: [236, 253, 245],
    pdfTextColor: [6, 95, 70],
  },
  Pelatihan: {
    group: 'program',
    groupLabel: 'Program Lainnya',
    chipCls:
      'bg-sky-100 text-sky-900 border border-sky-200 hover:bg-sky-200/80 dark:bg-sky-950/70 dark:text-sky-200 dark:border-sky-800/80',
    dotCls: 'bg-sky-600 dark:bg-sky-400',
    textCls: 'text-sky-800 dark:text-sky-300',
    rowBgCls: '',
    dotHex: '#0284C7',
    pdfRowFill: [240, 249, 255],
    pdfTextColor: [7, 89, 133],
  },
  Lainnya: {
    group: 'program',
    groupLabel: 'Program Lainnya',
    chipCls:
      'bg-slate-100 text-slate-800 border border-slate-300 hover:bg-slate-200/80 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700',
    dotCls: 'bg-slate-500 dark:bg-slate-400',
    textCls: 'text-slate-700 dark:text-slate-300',
    rowBgCls: '',
    dotHex: '#64748B',
    pdfRowFill: [248, 250, 252],
    pdfTextColor: [51, 65, 85],
  },
};

export function isHolidayCategory(category?: string): boolean {
  if (!category) return false;
  const c = category.toLowerCase();
  return c.includes('libur') || c.includes('cuti');
}

export function isAssessmentCategory(category?: string): boolean {
  if (!category) return false;
  const c = category.toLowerCase();
  return c.includes('asesmen') || c.includes('ujian') || c.includes('penilaian') || c.includes('tka');
}

export function getEventGroup(category?: string): CalendarEventGroup {
  if (isHolidayCategory(category)) return 'libur';
  if (isAssessmentCategory(category)) return 'asesmen';
  return 'program';
}

export function getEventColorStyle(category?: string): EventColorStyle {
  if (isHolidayCategory(category)) return HOLIDAY_STYLE;
  if (isAssessmentCategory(category)) return ASSESSMENT_STYLE;
  if (category && PROGRAM_STYLE_MAP[category]) return PROGRAM_STYLE_MAP[category];
  return PROGRAM_STYLE_MAP['Lainnya'];
}

export function getEffectiveEndDate(ev: Pick<CalendarEvent, 'date' | 'endDate'>): string {
  if (ev.endDate && /^\d{4}-\d{2}-\d{2}$/.test(ev.endDate) && ev.endDate >= ev.date) {
    return ev.endDate;
  }
  return ev.date;
}

export function isEventOnDate(ev: Pick<CalendarEvent, 'date' | 'endDate'>, isoDate: string): boolean {
  const end = getEffectiveEndDate(ev);
  return ev.date <= isoDate && isoDate <= end;
}

export function isEventInMonth(
  ev: Pick<CalendarEvent, 'date' | 'endDate'>,
  year: number,
  month1Based: number
): boolean {
  const start = `${year}-${String(month1Based).padStart(2, '0')}-01`;
  const lastDay = new Date(year, month1Based, 0).getDate();
  const end = `${year}-${String(month1Based).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
  const evEnd = getEffectiveEndDate(ev);
  return ev.date <= end && evEnd >= start;
}

export function isEventInMonthOnly(
  ev: Pick<CalendarEvent, 'date' | 'endDate'>,
  month1Based: number
): boolean {
  const mm = String(month1Based).padStart(2, '0');
  const evStartM = Number(ev.date.slice(5, 7));
  const evEnd = getEffectiveEndDate(ev);
  const evEndM = Number(evEnd.slice(5, 7));
  const evStartY = Number(ev.date.slice(0, 4));
  const evEndY = Number(evEnd.slice(0, 4));
  if (evStartY === evEndY) {
    return month1Based >= evStartM && month1Based <= evEndM;
  }
  return ev.date.includes(`-${mm}-`) || evEnd.includes(`-${mm}-`) || month1Based >= evStartM || month1Based <= evEndM;
}

export function formatEventDateRange(ev: Pick<CalendarEvent, 'date' | 'endDate'>): string {
  const end = getEffectiveEndDate(ev);
  if (end === ev.date) return formatTanggalID(ev.date);
  return `${formatTanggalID(ev.date)} – ${formatTanggalID(end)}`;
}
