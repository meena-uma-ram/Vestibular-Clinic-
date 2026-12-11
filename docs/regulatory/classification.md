# Classification: preliminary analysis

**Draft for a regulatory professional to confirm.** Rules and guidance change, especially in Great Britain. Check the current texts before relying on any line here.

## Which functions matter

| Function | Device function? | Why |
|---|---|---|
| Records, scheduling of reviews, outcomes charts, audit log, exports | Generally no | Storage, display and transfer of data without changing it |
| Teaching clinics with synthetic cases | Generally no | Education; no real patient |
| Questionnaire scoring (DHI, ABC) | Borderline | Standard published scoring; low risk, but it is patient-specific calculation |
| Canal finder and maneuver planner | Yes | Patient-specific diagnosis and treatment suggestions |
| HINTS+ interpretation and stroke alerts | Yes, higher risk | Triage where an error may contribute to a missed stroke |
| History differential and test interpretation | Yes | Patient-specific diagnostic suggestions |
| Video nystagmus measurement | Yes | Analyses images and a physiological signal |
| Patient home program app | Probably an accessory or part of the device | Delivers a clinician-prescribed program; logs adherence and symptoms |
| AI assistant | Yes, if enabled | Generates patient-specific diagnostic text |

## European Union: MDR 2017/745, Annex VIII Rule 11

Software that provides information used to take decisions with diagnostic or therapeutic purposes is:

- class IIa;
- class IIb if those decisions may cause a serious deterioration of health or a surgical intervention;
- class III if they may cause death or an irreversible deterioration.

The HINTS+ and stroke-alert functions feed decisions where an error could contribute to a missed posterior circulation stroke. The MDCG 2019-11 guidance on software qualification and classification should be applied. Expected outcome: **class IIb, with an argument for class III** for the triage function. One option is to separate the acute triage function, or to remove it from the clinical product, so the remaining functions can be justified at IIa. The video measurement does not change this.

Conformity assessment then needs a notified body, an ISO 13485 quality management system, technical documentation (Annexes II and III), a clinical evaluation (MDR Article 61, using MDCG 2020-1 for software), and post-market surveillance.

## Great Britain: UK MDR 2002 and MHRA

The UK MDR 2002 is based on the older directive rules, under which much stand-alone software was class I. The MHRA has been reforming software regulation ("Software and AI as a Medical Device" change programme), and it accepts CE-marked devices for a transition period. Confirm the current position with the MHRA guidance at the time of registration.

**For NHS use, regardless of class:**

- DCB0129: clinical risk management by the manufacturer, with a named clinical safety officer and a clinical safety case.
- DCB0160: the deploying organisation does its own clinical risk management.
- DTAC: the NHS Digital Technology Assessment Criteria.
- DSPT: the Data Security and Protection Toolkit, for the organisation handling NHS data.

## United States: FDA

Section 520(o)(1)(E) of the FD&C Act, as added by the 21st Century Cures Act, excludes some clinical decision support from the device definition. All four of the following must hold:

1. it does not acquire, process or analyse a medical image or a signal;
2. it displays or analyses medical information;
3. it supports, rather than replaces or directs, a healthcare professional's decision;
4. the professional can independently review the basis of the recommendation.

The FDA's 2022 *Clinical Decision Support Software* guidance applies these criteria. Under it:

- **The video nystagmus feature fails criterion 1.** It analyses images and an eye-movement signal.
- **Time-critical outputs, such as stroke triage, and specific single directives are generally treated as failing criterion 3.**

So the clinical product would be a **device software function**. A predicate search would start from nystagmograph devices (for example 21 CFR 882.1460) and from clinical decision support devices. A 510(k) or a De Novo request is likely; a pre-submission (Q-Sub) meeting is the right first step.

The rule engine's other suggestions already show their reasons:

- the matching findings;
- the criteria used;
- what speaks against each diagnosis.

That supports criterion 4 if those functions are offered on their own.

## Other markets

- Australia (TGA): classifies software with rules close to the EU's, with an explicit rule for software that diagnoses or screens for serious disease.
- Canada (Health Canada): SaMD guidance follows the IMDRF framework.
- IMDRF SaMD risk categorisation, for orientation: the tool "drives clinical management" (most functions) or "informs" it, in "serious" to "critical" situations (acute stroke). That is category II to III.

## Decision record

| Market | Proposed class | Route | Decided by | Date |
|---|---|---|---|---|
| EU | | | | |
| Great Britain | | | | |
| United States | | | | |
