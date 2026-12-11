// Saving and opening a standalone record as a file on the user's own computer.
// Nothing is kept in the browser. With a password the file is encrypted:
// AES-256-GCM with a key derived by PBKDF2-SHA-256 (600 000 iterations, random salt).
import type { VisitData } from '../visitTypes.ts';
import type { OutcomeItem } from '../components/Outcomes.tsx';

export interface Who {
  patient: string;
  dob: string;
  mrn: string;
  clinician: string;
  clinic: string;
}

export interface StandaloneRecord {
  format: 'vestibular-clinic-standalone';
  version: 1;
  savedAt: string;
  visitDate: string;
  who: Who;
  data: VisitData;
  outcomes: OutcomeItem[];
}

interface Sealed {
  format: 'vestibular-clinic-standalone';
  version: 1;
  encrypted: true;
  kdf: 'PBKDF2-SHA-256';
  iterations: number;
  salt: string;
  iv: string;
  data: string;
}

const ITERATIONS = 600_000;
const b64 = (b: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(b)));
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function keyFrom(password: string, salt: Uint8Array, iterations: number) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

export async function seal(rec: StandaloneRecord, password: string): Promise<string> {
  if (!password) return JSON.stringify(rec, null, 2);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await keyFrom(password, salt, ITERATIONS), new TextEncoder().encode(JSON.stringify(rec)));
  const out: Sealed = { format: 'vestibular-clinic-standalone', version: 1, encrypted: true, kdf: 'PBKDF2-SHA-256', iterations: ITERATIONS, salt: b64(salt), iv: b64(iv), data: b64(ct) };
  return JSON.stringify(out);
}

export class NeedsPassword extends Error {}

/** Parses a saved file. Throws NeedsPassword for an encrypted file opened without one, or a plain Error with a reason. */
export async function open(text: string, password = ''): Promise<StandaloneRecord> {
  let j: unknown;
  try {
    j = JSON.parse(text);
  } catch {
    throw new Error('This is not a saved Vestibular Clinic record.');
  }
  const o = j as Partial<Sealed & StandaloneRecord>;
  if (o.format !== 'vestibular-clinic-standalone') throw new Error('This is not a saved Vestibular Clinic record.');
  if (o.encrypted) {
    if (!password) throw new NeedsPassword('This record is encrypted.');
    let plain: ArrayBuffer;
    try {
      plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(o.iv!) as BufferSource }, await keyFrom(password, unb64(o.salt!), o.iterations!), unb64(o.data!) as BufferSource);
    } catch {
      throw new Error('Wrong password, or the file has been changed.');
    }
    return open(new TextDecoder().decode(plain));
  }
  if (!o.data || !o.who) throw new Error('The record is incomplete.');
  return { outcomes: [], visitDate: new Date().toISOString().slice(0, 10), ...o } as StandaloneRecord;
}

export function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
