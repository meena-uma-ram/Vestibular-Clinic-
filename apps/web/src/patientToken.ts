// Kept apart from the patient app so the clinic app can store the token without loading it.
export const KEY = 'vcp_patient_token';

/** Store a patient link token from the URL on this device, then take it out of the address bar. */
export function takeToken(token: string | undefined) {
  if (token && /^[A-Za-z0-9_-]{20,100}$/.test(token)) {
    localStorage.setItem(KEY, token);
    history.replaceState(null, '', '#/p');
  }
}
