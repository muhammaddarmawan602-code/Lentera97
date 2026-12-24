export type AiMode = 'cepat' | 'mendalam';
export type AiAction =
  | 'buatkan'
  | 'perbaiki'
  | 'kembangkan'
  | 'ringkas'
  | 'analisis'
  | 'bandingkan'
  | 'rekomendasi'
  | 'buat_ulang';

export interface AiAssistRequest {
  prompt: string;
  action?: AiAction;
  mode?: AiMode;
  moduleContext?: string;
  academicYear?: string;
  semester?: string;
  contextData?: string;
  attachedSources?: string;
}

export interface AiAssistResponse {
  text: string;
  mode: AiMode;
  action: string;
  moduleContext: string;
  periodLabel: string;
  generatedAt: string;
}

export async function callLenteraAi(payload: AiAssistRequest): Promise<AiAssistResponse> {
  const res = await fetch('/api/ai/assist', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || 'Asisten AI belum dapat merespons saat ini.');
  }
  return data as AiAssistResponse;
}

export interface InspectUrlResponse {
  valid: boolean;
  sourceType: 'youtube' | 'gdrive' | 'url';
  storageMechanism: 'tautan_eksternal';
  externalId: string | null;
  format: string;
  embedUrl: string | null;
  thumbnailUrl: string | null;
  note: string;
}

export async function inspectExternalUrl(url: string): Promise<InspectUrlResponse> {
  const res = await fetch('/api/media/inspect-url', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || 'URL tidak valid atau tidak dapat diperiksa.');
  }
  return data as InspectUrlResponse;
}
