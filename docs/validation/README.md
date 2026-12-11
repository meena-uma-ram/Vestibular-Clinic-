# Clinical validation kit

The rule engine (canal finder, maneuver planner, HINTS+, history differential, test interpretation) is checked against a library of clinical cases. Each case says what a vestibular clinician expects, and which guideline that expectation follows. The cases run on every `npm test`, so a rule change that breaks one is caught before release.

- Cases: `packages/engine/validation/cases/*.json`
- Run: `npm run validate -w @vcp/engine` (add `-- --actual` to print what the engine returned)
- Report: `npm run validate -w @vcp/engine -- --report` writes [report.md](report.md), with a sign-off table

## What a pass means, and what it does not

A pass means the engine agrees with the case's expectation. It does not show that the expectation is right, or that the cases cover enough of practice. Two things close that gap:

1. **Independent review.** A clinician who did not write the rules checks every expectation against its source, and adds cases from their own practice, especially the ones that are easy to get wrong.
2. **Clinical performance data.** Before relying on the tool, compare its output with clinicians' final diagnoses on real (de-identified) consecutive cases. See *Performance study* below.

## Adding a case

Add an object to the right file (or a new `NN-topic.json` file):

```json
{
  "id": "BPPV-12",
  "title": "Short description of the scenario",
  "basis": "The guideline or paper the expectation follows",
  "reviewedBy": "Name, profession, date (optional)",
  "input": { "positional": { "performed": ["dhR", "dhL"], "dhR": { "dir": "upT", "tor": "R", "lat": "yes", "dur": "lt60" }, "dhL": { "dir": "none" } } },
  "expect": { "bppv": ["pccaR"], "maneuver": "epley", "maneuverSide": "R" }
}
```

`input` has the same shape as a visit in the app: `history`, `positional`, `hints` (`gate` and `exam`), `tests`, `precautions`, `redFlags`, `age`. The quickest way to get it right is to enter the scenario in a teaching clinic and export the record (the visit's `findings` is exactly this shape).

`expect` can check any of:

| Key | Checks |
|---|---|
| `bppv` | the working canal candidates, exactly (for example `pccaR`, `lcgL`, `lcacuL`, `central`) |
| `maneuver`, `maneuverSide`, `notManeuver` | the first plan's primary maneuver and side, or a maneuver that must not be first |
| `refer`, `noPlans` | referral needed; no maneuver offered at all (red flags) |
| `gate`, `hints`, `hintsSide` | HINTS+ gate decision and result (`central`, `peripheral`, `incomplete`) |
| `syndrome` | history syndrome: `avs`, `tevs`, `sevs`, `cvs`, `episodic`, `red` |
| `topDx`, `inTop3`, `notInTop3`, `urgent` | the history differential |
| `alerts`, `noAlerts` | text that must appear in the safety alerts |
| `centralTests`, `findings` | test interpretation |

When a case fails, decide which is wrong. If the engine is wrong, fix the rule and keep the case. If the expectation is wrong, correct it and say why in `basis`. Do not weaken a case only to make it pass.

## Findings so far

Writing the first 34 cases found two engine errors, both fixed and now covered by cases:

- **BPPV-10**: bilateral posterior canal BPPV (both Dix-Hallpikes positive, each with its own torsion) was reported as "fits no pattern". The multi-canal logic now considers each side.
- **AVS-10**: central signs lowered vestibular neuritis but not labyrinthitis, which stayed second in the differential. Labyrinthitis is now penalised the same way.

## Independent review procedure

1. The reviewer reads this file and the report.
2. For each section, they check every expectation against the cited source and mark agree or disagree in a copy of the report.
3. They add at least five cases from their own practice per section, including atypical presentations.
4. Disagreements are resolved between the reviewer and the rule author. The outcome is recorded as a new or corrected case, with the reasoning in `basis`.
5. The reviewer signs the table at the end of the regenerated report. Keep the signed copy with the release.

Repeat the review when rules change, and at least once a year.

## Performance study (before clinical use)

Prospective or retrospective, on consecutive patients seen in the clinic:

- Enter each visit's findings blind to the final diagnosis, or use visits already recorded.
- The reference standard is the treating clinician's final diagnosis at follow-up (and imaging where done).
- Report, per condition and for BPPV canal and side: agreement (sensitivity and positive predictive value of the top suggestion, and of the top three), with 95% confidence intervals.
- Report every case where the tool missed a central cause, or offered a maneuver when one was contraindicated, individually. These are the safety-critical errors.
- Size: enough cases for confidence intervals narrow enough to matter, for example at least 100 BPPV visits and 50 acute vestibular syndrome visits.

The clinic export (Clinic → Records and data) gives the findings and the engine's summary for each visit.
