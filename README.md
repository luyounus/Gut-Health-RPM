# Gut Health RPM Engine

A continuous-care engine for chronic gut health. It ingests daily patient-reported symptoms, surfaces the trends and clinical flags a care team should act on, computes Remote Patient Monitoring and Chronic Care Management billing eligibility, and drafts a care-team summary with generative AI. TypeScript, Fastify, Node test runner, zero required external services.

```
 Patient app           This engine                       Care team
 (daily logging)  -->   ingest --> trends --> flags  -->  daily readout
                          |          |          |
                          |          |          +--> RPM / CCM billing eligibility
                          |          |
                          |          +--> worsening / red-flag detection
                          |
                          +--> generative-AI summary (LLM as a feature, not a decision-maker)
```

## Why I Built This

I have lived with chronic gut issues. I know the difference between episodic appointments, where you describe three months of symptoms from memory in nine minutes, and continuous care, where the data is already there when you walk in. The second model is obviously better for patients, and it only works if the software underneath it turns a noisy daily symptom stream into something a care team can act on without drowning.

This project is my attempt to build the core of that software. It is small, but it is real: the trend math, the clinical flag rules, and the RPM/CCM eligibility logic all work and are tested. It models the exact loop a continuous-care GI platform runs on, monitor, detect, bill, summarize.

## What It Does

### 1. Ingests the RPM data stream
Patients log a daily entry: abdominal pain, bloating, Bristol stool type, bowel movements, urgency, meals, optional weight. One entry per day is the unit of Remote Patient Monitoring.

### 2. Computes clinically meaningful trends
Not just averages. It compares the current window to the prior window of equal length, so the care team sees direction (pain up 3.2 points) rather than a static snapshot, and it classifies diarrhea and constipation days using the Bristol Stool Scale, the standard clinical instrument.

### 3. Flags what matters, with rules a clinician can read
Deterministic, explainable rules: severe pain on the latest day, a sustained worsening trend, persistent diarrhea (escalated for IBD patients because of flare and dehydration risk), unintentional rapid weight loss (a red flag), and low engagement (a retention and billing risk). The thresholds are stated explicitly in the code, not buried, because a clinical teammate should be able to audit them.

### 4. Computes RPM and CCM billing eligibility
This is the revenue mechanic of a continuous-care clinic, so it has to be exact. RPM data-supply billing (CPT 99454) requires at least 16 days of readings in a 30-day period. CCM (99490) requires at least 20 minutes of care-team time in a month. The engine counts distinct data days (not readings), applies the thresholds, and suggests the right codes. Getting a patient from 9 logged days to 16 is both a clinical-engagement goal and a reimbursement one, and the engine surfaces exactly that gap.

### 5. Drafts a care-team summary with generative AI
The LLM turns the already-computed facts into a short, calm, care-team-facing note. Two deliberate design choices:

- **The model summarizes; it never decides.** Every flag and every billing call comes from the deterministic engine. The model receives the computed facts and is explicitly instructed not to invent symptoms, numbers, or advice. This keeps the clinical safety logic auditable and stops the model from freelancing a recommendation.
- **It degrades gracefully.** With no API key the summary falls back to a deterministic template, so the product and the test suite work fully offline and the request path never hard-depends on a third-party call.

## Run It

```bash
npm install

# See the whole engine work, a care-team readout for three patients
npm run demo

# Run the test suite (14 tests, pure deterministic engine)
npm test

# Start the API
npm start
# then:
curl localhost:8080/patients
curl localhost:8080/patients/p_sara/assessment
```

To see real generative summaries instead of the template, set `ANTHROPIC_API_KEY` before running.

## The Three Demo Patients

The seed data tells three stories the engine has to handle correctly.

- **Maya, IBS-D.** A clear worsening flare in the second half of the period. Severe pain, daily diarrhea, pain up 3.2 points. Fully RPM and CCM eligible. The care team should reach out today.
- **David, GERD.** Stable and improving, pain trending down. RPM eligible on data days, but not yet CCM eligible on care-team minutes. No action needed beyond staying the course.
- **Sara, Crohn's.** The hard one. She is logging sparsely (9 days, under the 16-day RPM threshold) AND showing two urgent clinical flags: persistent diarrhea for an IBD patient and 6% unintentional weight loss. The engine catches the clinical red flag and the engagement gap in the same view, which is exactly the dual signal a continuous-care platform exists to surface.

## API

| Method | Route | Purpose |
|---|---|---|
| GET | `/health` | liveness |
| GET | `/patients` | list enrolled patients |
| GET | `/patients/:id/assessment` | run the full care-loop assessment |
| POST | `/patients/:id/entries` | ingest a new daily symptom entry (validated) |

## Architecture Notes

The engine (`src/engine/`) is pure and deterministic, which is why the clinically and financially load-bearing logic is fully tested. The API layer (`src/api/`) is intentionally thin: validate at the edge, delegate to the engine. The AI layer (`src/ai/`) is isolated and optional. This separation is the point. The parts that must be correct and auditable are correct and auditable, and the probabilistic part is bolted on where it adds value without ever being in the safety path.

## Honest Scope

This is a demonstration built on synthetic data. The billing thresholds are simplified and the flag thresholds would, in a real product, be set and validated with the clinical team. The architecture and the discipline (deterministic safety logic, tested billing rules, LLM kept out of the decision path) are what I would actually carry into production.

## License

MIT. Built by Luay Younus, luayyounus.com.
