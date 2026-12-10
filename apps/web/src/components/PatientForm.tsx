import { useState } from 'react';
import { ApiError, type Identity } from '../api.ts';

export function PatientForm({ initial, onSave, onCancel }: { initial?: Identity; onSave: (i: Identity) => Promise<void>; onCancel: () => void }) {
  const [err, setErr] = useState('');
  return (
    <form
      className="stack"
      onSubmit={async (e) => {
        e.preventDefault();
        const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
        const identity: Identity = { name: f.name!.trim() };
        for (const k of ['dob', 'mrn', 'sex', 'phone', 'email', 'notes'] as const) if (f[k]?.trim()) (identity as unknown as Record<string, string>)[k] = f[k]!.trim();
        try {
          await onSave(identity);
        } catch (x) {
          setErr(x instanceof ApiError ? x.issues?.map((i) => `${i.path}: ${i.message}`).join('; ') || x.message : 'Save failed');
        }
      }}
    >
      <div className="grid2">
        <label className="f">
          Name
          <input name="name" required defaultValue={initial?.name} />
        </label>
        <label className="f">
          MRN / clinic ID
          <input name="mrn" defaultValue={initial?.mrn} />
        </label>
        <label className="f">
          Date of birth
          <input name="dob" type="date" defaultValue={initial?.dob} />
        </label>
        <label className="f">
          Sex
          <select name="sex" defaultValue={initial?.sex ?? ''}>
            <option value="">—</option>
            <option value="female">Female</option>
            <option value="male">Male</option>
            <option value="other">Other</option>
            <option value="unknown">Unknown</option>
          </select>
        </label>
        <label className="f">
          Phone
          <input name="phone" defaultValue={initial?.phone} />
        </label>
        <label className="f">
          Email
          <input name="email" type="email" defaultValue={initial?.email} />
        </label>
      </div>
      {err && <div className="error">{err}</div>}
      <div className="row">
        <button className="btn primary">Save</button>
        <button type="button" className="btn" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}
