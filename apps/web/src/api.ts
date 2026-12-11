export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly issues?: { path: string; message: string }[],
    readonly code?: string,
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
  if (!res.ok) {
    // the clinic started requiring two-step sign-in mid-session: let the shell show the setup screen
    if (res.status === 403 && data?.code === 'mfa_setup') dispatchEvent(new Event('vcp:mfa-setup'));
    throw new ApiError(res.status, data?.error ?? res.statusText, data?.issues, data?.code);
  }
  return data as T;
}

export const api = {
  get: <T>(url: string) => call<T>('GET', url),
  post: <T>(url: string, body: unknown = {}) => call<T>('POST', url, body),
  put: <T>(url: string, body: unknown) => call<T>('PUT', url, body),
  del: <T>(url: string) => call<T>('DELETE', url),
};

export interface Me {
  user: { id: string; name: string; email: string; mfa: boolean; profile?: { qualification?: string; regNo?: string } };
  requireMfa: boolean;
  mfaSetupNeeded: boolean;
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

export const errText = (x: unknown) => (x instanceof ApiError ? x.issues?.map((i) => i.message).join('; ') || x.message : 'Could not reach the server');

/** Fetch a JSON export and save it as a file, using the server's suggested file name. */
export async function download(url: string, body?: unknown) {
  const res = await fetch(url, {
    method: body === undefined ? 'GET' : 'POST',
    credentials: 'same-origin',
    headers: body === undefined ? {} : { 'content-type': 'application/json' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => null);
    throw new ApiError(res.status, data?.error ?? res.statusText, data?.issues, data?.code);
  }
  const name = /filename="([^"]+)"/.exec(res.headers.get('content-disposition') ?? '')?.[1] ?? 'export.json';
  const a = document.createElement('a');
  a.href = URL.createObjectURL(await res.blob());
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
  return name;
}
