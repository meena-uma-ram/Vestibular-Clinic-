export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly issues?: { path: string; message: string }[],
  ) {
    super(message);
  }
}

async function call<T>(method: string, url: string, body?: unknown): Promise<T> {
  const res = await fetch(url, {
    method,
    credentials: 'same-origin',
    headers: body !== undefined ? { 'content-type': 'application/json' } : {},
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  const data = res.headers.get('content-type')?.includes('json') ? await res.json() : null;
  if (!res.ok) throw new ApiError(res.status, data?.error ?? res.statusText, data?.issues);
  return data as T;
}

export const api = {
  get: <T>(url: string) => call<T>('GET', url),
  post: <T>(url: string, body: unknown = {}) => call<T>('POST', url, body),
  put: <T>(url: string, body: unknown) => call<T>('PUT', url, body),
  del: <T>(url: string) => call<T>('DELETE', url),
};

export interface Me {
  user: { id: string; name: string; email: string; profile?: { qualification?: string; regNo?: string } };
  clinicProfile?: { address?: string; phone?: string };
  clinicId: string;
  role: 'admin' | 'clinician' | 'student';
  clinicKind: 'clinical' | 'teaching';
  clinics: { id: string; name: string; kind: string; role: string }[];
  assistant: boolean;
}

export interface Identity {
  name: string;
  dob?: string;
  mrn?: string;
  sex?: 'female' | 'male' | 'other' | 'unknown';
  phone?: string;
  email?: string;
  notes?: string;
}

export interface Summary {
  dx: string[];
  hints: string | null;
  maneuvers: string[];
  alert: boolean;
}

export interface PatientListItem {
  id: string;
  synthetic: boolean;
  lastVisit: string | null;
  lastSummary: Summary | null;
  identity: Identity;
}
