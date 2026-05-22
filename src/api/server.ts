/**
 * HTTP API for the RPM engine, built on Fastify (the framework Salvo uses).
 *
 * Endpoints:
 *   GET  /health                      liveness
 *   GET  /patients                    list enrolled patients
 *   GET  /patients/:id/assessment     run the full care-loop assessment
 *   POST /patients/:id/entries        ingest a new daily symptom entry
 *
 * The route layer is thin on purpose: it validates input and delegates to the
 * deterministic engine, which is where the real logic and the tests live.
 */

import Fastify from "fastify";
import type { SymptomEntry } from "../types/index.js";
import { PATIENTS, ENTRIES, CARE_MINUTES } from "../data/seed.js";
import { assessPatient } from "../engine/assess.js";

export function buildServer() {
  const app = Fastify({ logger: false });

  app.get("/health", async () => ({ status: "ok" }));

  app.get("/patients", async () => PATIENTS);

  app.get<{ Params: { id: string } }>(
    "/patients/:id/assessment",
    async (req, reply) => {
      const patient = PATIENTS.find((p) => p.patientId === req.params.id);
      if (!patient) {
        return reply.code(404).send({ error: "patient not found" });
      }
      const entries = ENTRIES[patient.patientId] ?? [];
      const minutes = CARE_MINUTES[patient.patientId] ?? 0;
      return assessPatient(patient, entries, minutes);
    },
  );

  app.post<{ Params: { id: string }; Body: Partial<SymptomEntry> }>(
    "/patients/:id/entries",
    async (req, reply) => {
      const patient = PATIENTS.find((p) => p.patientId === req.params.id);
      if (!patient) {
        return reply.code(404).send({ error: "patient not found" });
      }
      const b = req.body ?? {};
      // minimal validation, the kind a quality API does at the edge
      const required = ["date", "abdominalPain", "bloating", "bristolType", "urgency"];
      const missing = required.filter((k) => (b as any)[k] === undefined);
      if (missing.length) {
        return reply.code(400).send({ error: "missing fields", missing });
      }
      const newEntry: SymptomEntry = {
        patientId: patient.patientId,
        date: b.date!,
        abdominalPain: b.abdominalPain!,
        bloating: b.bloating!,
        bristolType: b.bristolType!,
        bowelMovements: b.bowelMovements ?? 0,
        urgency: b.urgency!,
        meals: b.meals ?? 0,
        weightKg: b.weightKg,
        notes: b.notes,
      };
      ENTRIES[patient.patientId] = [...(ENTRIES[patient.patientId] ?? []), newEntry];
      return reply.code(201).send({ accepted: true, entry: newEntry });
    },
  );

  return app;
}

// Start only when run directly.
const isMain = process.argv[1]?.endsWith("server.js") || process.argv[1]?.endsWith("server.ts");
if (isMain) {
  const app = buildServer();
  const port = Number(process.env.PORT ?? 8080);
  app.listen({ port, host: "0.0.0.0" }).then(() => {
    console.log(`gut-health-rpm API listening on http://localhost:${port}`);
  });
}
