import { useEffect, useMemo, useState } from 'react';
import { evaluateVisit, report, type ReportContext, type ReportDoc, type ReportLevel } from '@vcp/engine';
import { api } from '../api.ts';
import type { VisitData } from '../visitTypes.ts';

type Kind = 'clinical' | 'letter';

export function Report({ id }: { id: string }) {
  const [data, setData] = useState<VisitData | null>(null);
  const [ctx, setCtx] = useState<ReportContext | null>(null);
  const [err, setErr] = useState('');
  const [kind, setKind] = useState<Kind>('clinical');
  const [level, setLevel] = useState<ReportLevel>('detailed');
  const [referrer, setReferrer] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    Promise.all([api.get<{ data: VisitData }>(`/api/visits/${id}`), api.get<ReportContext>(`/api/visits/${id}/report-context`)])
      .then(([v, c]) => {
        setData(v.data);
        setCtx(c);
      })
      .catch((e) => setErr(String(e.message ?? e)));
  }, [id]);

  const doc = useMemo<ReportDoc | null>(() => {
    if (!data || !ctx) return null;
    const ev = evaluateVisit(data);
    const c = { ...ctx, ...(referrer ? { referrer } : {}) };
    return kind === 'letter' ? report.buildLetter(data, ev, c) : report.buildReport(data, ev, c, level);
  }, [data, ctx, kind, level, referrer]);

  if (err) return <p className="error">{err}</p>;
  if (!doc) return <p className="muted">Loading…</p>;

  return (
    <div className="stack">
      <div className="row noprint" style={{ justifyContent: 'space-between' }}>
        <a href={`#/visits/${id}`} className="small">
          ← Visit
        </a>
        <div className="row">
          <div className="chips" role="group" aria-label="Document">
            <button type="button" className="chip" aria-pressed={kind === 'clinical'} onClick={() => setKind('clinical')}>
              Clinical report
            </button>
            <button type="button" className="chip" aria-pressed={kind === 'letter'} onClick={() => setKind('letter')}>
              Letter to the patient
            </button>
          </div>
          {kind === 'clinical' && (
            <div className="chips" role="group" aria-label="Level of detail">
              {(['simple', 'detailed', 'full'] as const).map((l) => (
                <button key={l} type="button" className="chip" aria-pressed={level === l} onClick={() => setLevel(l)}>
                  {l === 'simple' ? 'Summary' : l === 'detailed' ? 'Detailed' : 'Full'}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
      <div className="row noprint">
        <label className="row small" style={{ gap: 6 }}>
          Referrer / copy to
          <input value={referrer} onChange={(e) => setReferrer(e.target.value)} placeholder="e.g. Dr Rao, City GP practice" style={{ width: 260 }} />
        </label>
        <span className="muted small">Used in this document only; not saved.</span>
        <div className="row" style={{ marginLeft: 'auto' }}>
          <button
            className="btn ghost"
            onClick={async () => {
              await navigator.clipboard.writeText(report.reportText(doc));
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            }}
          >
            {copied ? 'Copied' : 'Copy as text'}
          </button>
          <button className="btn" onClick={() => window.print()}>
            Print / save as PDF
          </button>
        </div>
      </div>
      {!doc.signature.signed && (
        <div className="banner warn noprint small">
          <b>Draft.</b> The visit is not signed; the document is marked as a draft.
        </div>
      )}
      <DocView doc={doc} />
    </div>
  );
}

function DocView({ doc }: { doc: ReportDoc }) {
  return (
    <article className={`rep${doc.kind === 'letter' ? ' letter' : ''}`}>
      {!doc.signature.signed && (
        <div className="draftmark" aria-hidden="true">
          DRAFT
        </div>
      )}
      <header className="rhd">
        <div>
          <div className="org">{doc.org}</div>
          {doc.orgLine && <div className="orgs">{doc.orgLine}</div>}
        </div>
        <div className="rtitle">
          {doc.title}
          <small>{doc.date}</small>
        </div>
      </header>
      {doc.meta.length > 0 && (
        <div className="demo">
          {doc.meta.map(([k, v]) => (
            <div key={k}>
              <span>{k}</span>
              <b>{v}</b>
            </div>
          ))}
        </div>
      )}
      {doc.summary.length > 0 && (
        <div className={`sumbox${doc.urgent ? ' urg' : ''}`}>
          {doc.summary.map((b, i) => (
            <BlockView key={i} b={b} />
          ))}
        </div>
      )}
      {doc.sections.map((s, i) => (
        <section key={i}>
          {s.title && <h3>{s.title}</h3>}
          {s.blocks.map((b, j) => (
            <BlockView key={j} b={b} />
          ))}
        </section>
      ))}
      <div className="sig">
        <div>
          <b>{doc.signature.name}</b>
          {doc.signature.line && <small>{doc.signature.line}</small>}
        </div>
        <div>
          <span>{doc.signature.signed ? 'Signed' : 'Not signed'}</span>
          <b>{doc.signature.date}</b>
        </div>
      </div>
      <p className="disc">{doc.footer}</p>
    </article>
  );
}

function BlockView({ b }: { b: report.Block }) {
  switch (b.k) {
    case 'p':
      return (
        <p>
          {b.strong && <b>{b.strong} </b>}
          {b.text}
        </p>
      );
    case 'h':
      return <h4>{b.text}</h4>;
    case 'alert':
      return <p className="alert">⚠ {b.text}</p>;
    case 'note':
      return <p className="note">{b.text}</p>;
    case 'list': {
      const items = b.items.map((x) => (
        <li key={x} className={b.abnormal ? 'abn' : ''}>
          {x}
        </li>
      ));
      return b.ordered ? <ol>{items}</ol> : <ul>{items}</ul>;
    }
    case 'kv':
      return (
        <dl className="kv">
          {b.rows.map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
      );
    case 'table':
      return (
        <table className="rtable">
          <thead>
            <tr>
              {b.head.map((h) => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {b.rows.map((r, i) => (
              <tr key={i}>
                {r.map((c, j) => (
                  <td key={j}>{c}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      );
  }
}
