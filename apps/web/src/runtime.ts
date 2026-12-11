// What differs between the server-backed app and the standalone single file.
export const runtime = {
  /** true in the standalone file: no server, no camera models, nothing stored. */
  standalone: false,
  /** Reads a learning-content file (path under /learn). The standalone file replaces this with inlined copies. */
  learn: async (path: string): Promise<string> => {
    const r = await fetch(`/learn/${path}`);
    if (!r.ok) throw new Error(String(r.status));
    return r.text();
  },
};
