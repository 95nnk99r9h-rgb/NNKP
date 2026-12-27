/**
 * Auswahl des Workflows für neue Planläufe – im Eintragsdialog der Planliste,
 * im Dialog „Neuer Index“ (nach „wie bisher“) und im Excel-Import (Workflow
 * für Einträge ohne Angabe).
 *
 * Projektvarianten stehen zuerst und sind gekennzeichnet („Projektvariante“,
 * eigene Gruppe in der Auswahl), danach die übergreifenden Workflows.
 * Vorgewählt ist der zuletzt im Projekt verwendete Workflow – der des
 * jüngsten Planlaufs (neue Läufe werden stets angehängt) –, ohne Planlauf die
 * erste Projektvariante, sonst der erste Workflow.
 *
 * Eine Projektvariante darf heißen wie der übergreifende Workflow, aus dem sie
 * entstand. Wo ein Workflow oder der eines Planlaufs genannt wird, kommt der
 * Name deshalb aus `workflowName` bzw. `laufWorkflowName`; gespeichert bleibt
 * der bloße Name. Welchen Workflow ein Name in einer Excel-Liste meint, sagen
 * `nenntWorkflowDesLaufs` (der des bisherigen Laufs geht vor) und
 * `workflowZurBezeichnung`.
 */
import type { AppData, ID, PlanRun, ProcessTemplate } from '../domain/types';

const PROJEKTVARIANTE = '(Projektvariante)';

/** Name eines Workflows für die Anzeige – eine Projektvariante gekennzeichnet. */
export function workflowName(vorlage: Pick<ProcessTemplate, 'name' | 'projectId'>): string {
  return vorlage.projectId === null ? vorlage.name : `${vorlage.name} ${PROJEKTVARIANTE}`;
}

/**
 * Name des Workflows, mit dem ein Planlauf gestartet wurde – gekennzeichnet,
 * wenn er einer Projektvariante folgt. Gibt es den Workflow nicht mehr, bleibt
 * der Name allein.
 */
export function laufWorkflowName(
  run: Pick<PlanRun, 'templateId' | 'templateName'>,
  vorlagen: readonly ProcessTemplate[],
): string {
  const vorlage = vorlagen.find((t) => t.id === run.templateId);
  return workflowName({ name: run.templateName, projectId: vorlage?.projectId ?? null });
}

const gleicherName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Meint der Name aus einer Liste den Workflow, dem der bisherige Planlauf folgt? */
export function nenntWorkflowDesLaufs(
  name: string,
  run: Pick<PlanRun, 'templateId' | 'templateName'>,
  vorlagen: readonly ProcessTemplate[],
): boolean {
  return (
    gleicherName(name, run.templateName) || vorlagen.some((t) => t.id === run.templateId && gleicherName(name, t.name))
  );
}

/**
 * Der Workflow zu einem Namen aus einer Liste: die Projektvariante dieses
 * Namens (von mehreren die zuletzt im Projekt verwendete), sonst der
 * übergreifende.
 */
export function workflowZurBezeichnung(
  name: string,
  data: Pick<AppData, 'runs'>,
  projectId: ID,
  vorlagen: readonly ProcessTemplate[],
): ProcessTemplate | undefined {
  const gleiche = vorlagen.filter((t) => gleicherName(name, t.name));
  const varianten = gleiche.filter((t) => t.projectId !== null);
  return varianten.length > 0 ? zuletztVerwendeterWorkflow(data, projectId, varianten) : gleiche[0];
}

/** Optionen der Auswahl: Projektvarianten zuerst und gekennzeichnet. */
export function workflowOptionen(vorlagen: readonly ProcessTemplate[]): { value: string; label: string; gruppe?: string }[] {
  const varianten = vorlagen.filter((t) => t.projectId !== null);
  const uebergreifend = vorlagen.filter((t) => t.projectId === null);
  const option = (t: ProcessTemplate, gruppe?: string) => ({
    value: t.id,
    label: t.projectId ? `${t.name} (Projektvariante, ${t.steps.length} Schritte)` : `${t.name} (${t.steps.length} Schritte)`,
    gruppe,
  });
  if (varianten.length === 0) return uebergreifend.map((t) => option(t));
  return [
    ...varianten.map((t) => option(t, 'Projektvarianten')),
    ...uebergreifend.map((t) => option(t, 'Übergreifende Workflows')),
  ];
}

/**
 * Der zuletzt im Projekt verwendete Workflow (siehe Kopf der Datei) – nur
 * einer, der noch zur Wahl steht.
 */
export function zuletztVerwendeterWorkflow(
  data: Pick<AppData, 'runs'>,
  projectId: ID,
  vorlagen: readonly ProcessTemplate[],
): ProcessTemplate | undefined {
  for (let i = data.runs.length - 1; i >= 0; i--) {
    const run = data.runs[i];
    if (run.projectId !== projectId || !run.templateId) continue;
    const vorlage = vorlagen.find((t) => t.id === run.templateId);
    if (vorlage) return vorlage;
  }
  return vorlagen.find((t) => t.projectId !== null) ?? vorlagen[0];
}
