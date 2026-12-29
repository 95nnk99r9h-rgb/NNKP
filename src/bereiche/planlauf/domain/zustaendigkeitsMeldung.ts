/**
 * Kurzmeldung nach einer Änderung an Einträgen – Gewerk, Planverzeichnis,
 * Workflow, neuer Index –, wer jetzt welche offenen Schritte hat: „2 offene
 * Schritte jetzt bei Ali Sarikaya, 1 bei Dietmar Krause“. Wer zuständig ist,
 * rechnet allein `zustaendigkeitenNachziehen` (über `kontaktFuerRolleUndGewerk`);
 * hier wird nur der Stand vorher mit dem danach verglichen.
 *
 * Verglichen werden die offenen Schritte laufender Planläufe: im selben Lauf
 * über die Kennung des Schritts; ein neuer Lauf (Neustart, neuer Index) gegen
 * den bisherigen aktuellen Lauf seines Eintrags über den Namen des Schritts.
 * Gezählt wird, was danach bei einer anderen Person liegt – auch ein Schritt,
 * der vorher niemanden hatte; ein Schritt eines neuen Laufs ohne Gegenstück
 * nur, wenn er eine Person hat. Nach einem Neustart nennt die Meldung dazu
 * alle offenen Schritte ohne Person (`zustaendigkeitNachNeustart`). Nach einem
 * Abgleich zählt `neuOhnePerson`, wie viele ihre Person verloren haben.
 */
import { istErledigt } from './ablauf';
import { schritteOhneZustaendige } from './besetzung';
import { kontaktName, zustaendigkeitenNachziehen } from './engine';
import { schritteOhnePerson } from './planlisteImport';
import { istAktuellerLauf, type AppData, type Contact, type ID, type PlanRun, type RunStep } from './types';

/** Schritte eines Laufs vorher und nachher; `neuerLauf`: nachher ist ein anderer Lauf (Abgleich über den Namen). */
export interface LaufVergleich {
  vorher: readonly RunStep[];
  nachher: readonly RunStep[];
  neuerLauf: boolean;
}

/** Offene Schritte, die nach der Änderung bei einer anderen Person liegen – gezählt je neuer Person (null = niemand). */
export function neueZustaendigkeiten(vergleiche: readonly LaufVergleich[]): Map<ID | null, number> {
  const zaehlung = new Map<ID | null, number>();
  const name = (s: RunStep) => s.name.trim().toLowerCase();
  for (const { vorher, nachher, neuerLauf } of vergleiche) {
    const bisher = new Map(vorher.map((s) => [neuerLauf ? name(s) : s.id, s]));
    for (const s of nachher) {
      if (istErledigt(s)) continue;
      const gegenstueck = bisher.get(neuerLauf ? name(s) : s.id);
      if (gegenstueck ? gegenstueck.contactId === s.contactId : !s.contactId) continue;
      zaehlung.set(s.contactId, (zaehlung.get(s.contactId) ?? 0) + 1);
    }
  }
  return zaehlung;
}

/**
 * Vergleiche für zwei Stände des Bestands: je laufendem Lauf nachher der
 * gleiche Lauf vorher, für einen neuen der bisherige aktuelle Lauf seines
 * Eintrags. `nachher` muss mit `zustaendigkeitenNachziehen` gerechnet sein.
 */
export function laufVergleiche(vorher: AppData, nachher: AppData): LaufVergleich[] {
  const bisher = new Map(vorher.runs.map((r) => [r.id, r]));
  const vergleiche: LaufVergleich[] = [];
  for (const run of nachher.runs) {
    if (run.status !== 'laufend') continue;
    const gleich = bisher.get(run.id);
    if (gleich) {
      if (gleich !== run) vergleiche.push({ vorher: gleich.steps, nachher: run.steps, neuerLauf: false });
      continue;
    }
    const vorgaenger = vorher.runs.find((r) => r.documentId === run.documentId && istAktuellerLauf(r));
    vergleiche.push({ vorher: vorgaenger?.steps ?? [], nachher: run.steps, neuerLauf: true });
  }
  return vergleiche;
}

/**
 * Die Schritte eines neuen Laufs, wie `zustaendigkeitenNachziehen` sie nach
 * dem Start besetzt – für die Meldung, bevor der Lauf im Bestand steht
 * (`entwurf`: der Lauf mit seinen neuen Schritten, laufend).
 */
export function besetzteSchritte(daten: AppData, entwurf: PlanRun): RunStep[] {
  const gerechnet = zustaendigkeitenNachziehen({ ...daten, runs: [entwurf] });
  return gerechnet.runs[0].steps;
}

/**
 * Die Meldung für neue Läufe, bevor sie im Bestand stehen (neuer Index,
 * Workflow ändern): je bisherigem Lauf die Schritte seines Nachfolgers, wie
 * `zustaendigkeitenNachziehen` sie nach dem Start besetzt – verglichen über
 * den Namen des Schritts.
 */
export function zustaendigkeitNeuerLaeufe(
  daten: AppData,
  neu: readonly { bisher: PlanRun; steps: RunStep[] }[],
): string {
  return zustaendigkeitsText(neueZustaendigkeiten(vergleicheNeuerLaeufe(daten, neu)), daten.contacts);
}

function vergleicheNeuerLaeufe(daten: AppData, neu: readonly { bisher: PlanRun; steps: RunStep[] }[]): LaufVergleich[] {
  return neu.map(({ bisher, steps }) => ({
    vorher: bisher.steps,
    nachher: besetzteSchritte(daten, { ...bisher, status: 'laufend', ersetztDurch: undefined, steps }),
    neuerLauf: true,
  }));
}

/**
 * Wie `zustaendigkeitNeuerLaeufe`, für „Workflow ändern …“: Der andere Workflow
 * kann Funktionen nennen, die im Projekt niemand ausfüllt. Statt nur der
 * Schritte, die ihre Person verlieren, zählt die Meldung deshalb alle offenen
 * ohne Person – mit `schritteOhnePerson` wie beim neuen Eintrag, über alle Läufe:
 * „2 offene Schritte jetzt bei Ali Sarikaya; 3 Schritte noch ohne Person“.
 */
export function zustaendigkeitNachNeustart(daten: AppData, neu: readonly { bisher: PlanRun; steps: RunStep[] }[]): string {
  const vergleiche = vergleicheNeuerLaeufe(daten, neu);
  const zaehlung = neueZustaendigkeiten(vergleiche);
  zaehlung.delete(null);
  const ohne = neu.reduce((summe, { bisher }, n) => {
    const offen = vergleiche[n].nachher.filter((s) => !istErledigt(s) && !s.contactId);
    const gewerk = daten.documents.find((d) => d.id === bisher.documentId)?.gewerk ?? '';
    const kontakte = daten.contacts.filter((c) => c.projectId === bisher.projectId);
    const rollen = daten.roles.filter((r) => r.projectId === bisher.projectId);
    return summe + schritteOhnePerson(offen.map((s) => s.roleName), gewerk, kontakte, rollen).anzahl;
  }, 0);
  return [
    zustaendigkeitsText(zaehlung, daten.contacts),
    ohne > 0 ? `${ohne === 1 ? '1 Schritt' : `${ohne} Schritte`} noch ohne Person` : '',
  ]
    .filter(Boolean)
    .join('; ');
}

/**
 * Offene Schritte, die nach der Änderung niemanden mehr haben, vorher aber eine
 * Person hatten – für die Kurzmeldung nach einem Abgleich. Was eine Lücke ist, sagt
 * für beide Stände allein `schritteOhneZustaendige`; verglichen wird wie in
 * `laufVergleiche` (ein neuer Lauf gegen den bisherigen seines Eintrags).
 */
export function neuOhnePerson(vorher: AppData, nachher: AppData): number {
  const luecken = (d: AppData) => new Map(d.projects.flatMap((p) => [...schritteOhneZustaendige(d, p.id)]));
  const danach = luecken(nachher);
  if (danach.size === 0) return 0;
  const davor = luecken(vorher);
  const bisher = new Map(vorher.runs.map((r) => [r.id, r]));
  const dokument = new Map(nachher.runs.map((r) => [r.id, r.documentId]));
  const name = (s: RunStep) => s.name.trim().toLowerCase();
  let anzahl = 0;
  for (const [runId, schritte] of danach) {
    const gleich = bisher.get(runId);
    const lauf = gleich ?? vorher.runs.find((r) => r.documentId === dokument.get(runId) && istAktuellerLauf(r));
    if (!lauf) continue;
    const schonOhne = new Set(davor.get(lauf.id)?.map((x) => x.step.id));
    const schluessel = gleich ? (s: RunStep) => s.id : name;
    // Jeder Schritt mit Person zählt einmal – auch von mehreren gleichnamigen
    const mitPerson = lauf.steps.filter((s) => s.contactId && !schonOhne.has(s.id)).map(schluessel);
    for (const { step } of schritte) {
      const i = mitPerson.indexOf(schluessel(step));
      if (i < 0) continue;
      mitPerson.splice(i, 1);
      anzahl++;
    }
  }
  return anzahl;
}

/**
 * Die Meldung: „2 offene Schritte jetzt bei Ali Sarikaya, 1 bei Dietmar
 * Krause, 1 ohne Person“ (die meisten zuerst); leer, wenn niemand wechselt.
 */
export function zustaendigkeitsText(zaehlung: Map<ID | null, number>, kontakte: readonly Contact[]): string {
  const teile = [...zaehlung.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([id, n]) => {
      const wer = id ? `bei ${kontaktName(kontakte.find((c) => c.id === id)) || 'unbekannt'}` : 'ohne Person';
      return { n, wer };
    });
  if (teile.length === 0) return '';
  const [erster, ...weitere] = teile;
  return [
    `${erster.n} ${erster.n === 1 ? 'offener Schritt' : 'offene Schritte'} jetzt ${erster.wer}`,
    ...weitere.map((t) => `${t.n} ${t.wer}`),
  ].join(', ');
}

/**
 * Hängt die Meldung zur Zuständigkeit an eine Kurzmeldung an: „Eintrag
 * aktualisiert – 2 offene Schritte jetzt bei …“; ohne Wechsel bleibt sie, wie sie ist.
 */
export function mitZustaendigkeitsText(meldung: string, zustaendigkeit: string): string {
  if (!zustaendigkeit) return meldung;
  return `${meldung.replace(/\.$/, '')}${meldung.includes(' – ') ? '; ' : ' – '}${zustaendigkeit}.`;
}
