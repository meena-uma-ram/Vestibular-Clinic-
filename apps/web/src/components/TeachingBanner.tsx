import { useState } from 'react';
import { TEACHING_ANSWERS } from '@vcp/engine';

/** Teaching case number from a synthetic patient's name ("TEACHING · Case 7 · …"), or null. */
export const teachingCaseNo = (name: string | undefined) => {
  const m = /^TEACHING · Case (\d+)/.exec(name ?? '');
  return m && TEACHING_ANSWERS[Number(m[1])] ? Number(m[1]) : null;
};

/** The case's expected answer and teaching point, hidden until the student asks. */
export function TeachingBanner({ n }: { n: number }) {
  const [show, setShow] = useState(false);
  const a = TEACHING_ANSWERS[n];
  return (
    <div className="banner info small noprint">
      <b>Teaching case {n}: findings are pre-filled. Work through the steps, decide, then check.</b>
      {show && a ? (
        <span>
          <b style={{ display: 'inline' }}>Expected answer:</b> {a.answer}
          <br />
          <b style={{ display: 'inline' }}>Teaching point:</b> {a.point}
        </span>
      ) : (
        <button type="button" className="btn small" onClick={() => setShow(true)}>
          Show the expected answer
        </button>
      )}
    </div>
  );
}
