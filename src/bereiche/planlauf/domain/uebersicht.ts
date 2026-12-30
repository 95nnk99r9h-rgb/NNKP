/**
 * Gliederung und Zeilenwerte der Planlaufübersicht eines Projekts.
 *
 * Dieselben Regeln gelten für die Liste im Reiter „Planläufe“ und für den
 * Export (Kurz- und Langfassung): Planpakete sind reine Überschriften, ein
 * gebündelt laufendes Planverzeichnis ist ein Planlauf, dessen Pläne mitlaufen,
 * und ein Verzeichnis mit einzeln laufenden Plänen fasst diese nur zusammen.
 * Abgebrochene Läufe stehen gesammelt am Ende. Je Eintrag zählt allein sein
 * aktueller Lauf (istAktuellerLauf); ein abgeschlossener Lauf, an dessen
 * Stelle ein neuer Index trat, steht nur noch unter „Indexstände“ am Eintrag.
 */
import {
  AMPEL_LABEL,
  aktuelleSchritte,
  aktuellerSchritt,
  ampelFuerSchritt,
  eigenstaendigeLaeufe,
  fortschritt,
  laufUeberfuehrt,
  verlaufDerKette,
  type Ampel,
} from './engine';
import { istErledigt, massgeblicheAntwort, zielVon, type Verlauf } from './ablauf';
import { vorlaufVon, type Vorlauf } from './zaehlweise';
import {
  INDEX_LABEL,
  RUN_STATUS_LABEL,
  hatEigenenPlanlauf,
  istAktuellerLauf,
  istEingangPLM,
  verzeichnisGebuendelt,
  type AppData,
  type ID,
  type PlanDocument,
  type PlanRun,
  type Project,
  type RunStatus,
  type RunStep,
  type SchrittDurchlauf,
} from './types';

/** Farbton einer Statusangabe – entspricht den Badges der Oberfläche. */
export type StatusTon = '' | 'green' | 'orange' | 'red' | 'blue' | 'gelb';

/** Eine Zeile der Übersicht: ein Planlauf mit seinem Eintrag. */
export interface UebersichtEintrag {
  run: PlanRun;
  doc: PlanDocument | undefined;
  /** Der führende anstehende Schritt – von mehreren der mit dem frühesten Soll. */
  step: RunStep | undefined;
  /**
   * Alle anstehenden Schritte, der führende zuerst, die übrigen nach Soll. In
   * parallelen Zweigen stehen mehrere Schritte eines Laufs zugleich an.
   */
  schritte: RunStep[];
}

/**
 * Ein Eintrag der obersten Ebene einer Gruppe: ein Planlauf – oder ein
 * Planverzeichnis, dessen Pläne einzeln laufen und das sie nur zusammenfasst.
 */
export type Knoten =
  | { art: 'lauf'; eintrag: UebersichtEintrag }
  | { art: 'klammer'; verzeichnis: PlanDocument; kinder: UebersichtEintrag[] };

/** Zusammengefasster Stand eines Planpakets bzw. einer Verzeichnisklammer. */
export interface Stand {
  pct: number;
  status: RunStatus | null;
  ampel: Ampel | null;
}

/**
 * Die Planläufe, die die Übersicht eines Projekts zeigt: je Eintrag der
 * aktuelle Lauf (laufend, sonst abgeschlossen – istAktuellerLauf). Abgebrochene
 * Läufe kommen vollständig dazu – auch der abgebrochene Vorgänger eines neuen
 * Index bleibt so sichtbar. Aufgeteilte bzw. wieder gebündelte Läufe sind kein
 * Abbruch und entfallen, ebenso abgeschlossene, an deren Stelle ein neuer Index
 * trat (sie stehen unter „Indexstände“ am Eintrag). Läufe von Plänen, die in
 * einem Planverzeichnis mitlaufen, zählen nicht.
 */
export function massgeblicheLaeufe(data: Pick<AppData, 'documents' | 'runs'>, projectId: ID): PlanRun[] {
  const laeufe = eigenstaendigeLaeufe(data.documents, data.runs).filter((r) => r.projectId === projectId);
  const rang = (r: PlanRun) => (r.status === 'laufend' ? 0 : 1);
  const verworfen = laeufe.filter((r) => r.status === 'abgebrochen' && !laufUeberfuehrt(r));
  const aktuell = laeufe
    .filter(istAktuellerLauf)
    .sort((a, b) => rang(a) - rang(b))
    .filter((r, i, alle) => alle.findIndex((x) => x.documentId === r.documentId) === i);
  return [...aktuell, ...verworfen];
}

/**
 * Abgebrochene Verzeichnisläufe (neue Ausgabe, ersatzlos) von Verzeichnissen, deren Pläne heute
 * einzeln laufen: `massgeblicheLaeufe` führt sie nicht, weil das Verzeichnis keinen eigenen Lauf
 * mehr hat – zum Nachschlagen stehen sie allein in der Planlaufliste unter „Abgebrochen“, nicht
 * im Export.
 */
export function abgebrocheneVerzeichnislaeufe(data: Pick<AppData, 'documents' | 'runs'>, projectId: ID): PlanRun[] {
  const aufgeteilt = new Set(
    data.documents.filter((d) => d.kind === 'verzeichnis' && !verzeichnisGebuendelt(d)).map((d) => d.id),
  );
  return data.runs.filter(
    (r) =>
      r.projectId === projectId && aufgeteilt.has(r.documentId) && r.status === 'abgebrochen' && !laufUeberfuehrt(r),
  );
}

/** Maßgebliches Planpaket – bei Plänen eines Verzeichnisses dessen Paket. */
export function paketVon(documents: PlanDocument[], doc: PlanDocument | undefined): ID | null {
  if (!doc) return null;
  if (doc.kind === 'plan' && doc.parentId) {
    const eltern = documents.find((d) => d.id === doc.parentId);
    if (eltern) return eltern.paketId;
  }
  return doc.paketId;
}

/**
 * Der „aktuelle Stand“ eines Laufs: der zuletzt erledigte Schritt vor dem
 * offenen. Übersprungene Schritte zählen nicht – es gilt der erledigte davor.
 * Ist ein früherer Schritt wieder geöffnet, zählen die erledigten Schritte
 * dahinter nicht – der Stand liegt nie hinter dem nächsten Schritt. In einem
 * parallelen Block zählt je Zweig, was vor seinem offenen Schritt erledigt ist;
 * von diesen Schritten aller Zweige gilt der mit dem spätesten Ist, bei gleichem
 * Ist der zuletzt erledigte (spaetererZweig).
 * Nach einem Rücksprung setzt der Lauf die Schleife zurück; der auslösende
 * Schritt (etwa „Erneute Vorlage von Planer“) steht dann nur noch in der
 * Historie. Er zählt trotzdem, wenn er bis zum Wiedereingang eines anstehenden
 * Schritts erledigt wurde – nicht aber, was eine erneute Bearbeitung
 * zurücksetzte (siehe wiedereingangsStand).
 * Endete der Schritt mit einer Nacharbeit-Antwort, steht sie dabei
 * („BVB-Freigabe: Nein“) – sonst läse sich eine Ablehnung wie eine Freigabe.
 */
export function letzterAbgeschlossenerSchritt(run: PlanRun | undefined): LaufStand | undefined {
  if (!run) return undefined;
  const verlauf = verlaufDerKette(run.steps);
  const stand = standAufDemWeg(verlauf.abschnitte);
  return wiedereingangsStand(run, verlauf.schritte, stand) ?? (stand && standVonSchritt(stand));
}

/** Aktueller Stand eines Laufs: der zuletzt erledigte Schritt in Worten und sein Ist. */
export interface LaufStand {
  /** Bezeichnung des Schritts, nach einer Nacharbeit-Antwort mit ihr (standText). */
  text: string;
  istDatum: string | null;
}

/** „BVB-Freigabe“ bzw. mit der Antwort, die in Nacharbeit führte, „BVB-Freigabe: Nein“. */
const standText = (name: string, nacharbeitAntwort: string | null | undefined): string =>
  nacharbeitAntwort ? `${name}: ${nacharbeitAntwort}` : name;

/** Stand aus einem erledigten Schritt des laufenden Durchlaufs. */
function standVonSchritt(s: RunStep): LaufStand {
  const antwort = s.typ === 'entscheidung' ? massgeblicheAntwort(s) : undefined;
  return { text: standText(s.name, antwort?.nacharbeit ? antwort.text : null), istDatum: s.istDatum };
}

/** Stand aus einem früheren Durchlauf – die Antwort steht nur noch im Historieneintrag. */
const standVonDurchlauf = (h: SchrittDurchlauf): LaufStand => ({
  text: standText(h.name, h.antwortNacharbeit ? h.antwort : null),
  istDatum: h.ist,
});

/** Später erledigter von zwei Schritten (nach Ist). */
const spaeter = <T extends Pick<LaufStand, 'istDatum'>>(a: T | undefined, b: T) => (!a || (b.istDatum ?? '') >= (a.istDatum ?? '') ? b : a);

/**
 * Späterer Stand zweier Zweige eines parallelen Blocks: nach Ist, am selben Tag nach dem Zeitpunkt
 * des Erledigens – ohne ihn oder bei gleichem (Sammelaktion) gilt der Zweig weiter hinten. Nur
 * zwischen Zweigen: Sonst sagt die Reihenfolge des Wegs, was später war, auch wenn eine Korrektur
 * („Wieder öffnen“) einem früheren Schritt einen neueren Zeitpunkt gab. Zwischen den Zweigen zählt
 * ein so berichtigter Schritt als zuletzt erledigt.
 */
function spaetererZweig(a: RunStep | undefined, b: RunStep): RunStep {
  const [zeitA, zeitB] = [a?.abschlussInfo?.zeitpunkt, b.abschlussInfo?.zeitpunkt];
  if (a && a.istDatum === b.istDatum && zeitA && zeitB && zeitA > zeitB) return a;
  return spaeter(a, b);
}

/** Liegen zwei Schritte in verschiedenen Zweigen desselben parallelen Blocks? */
const andererZweig = (a: RunStep, b: RunStep): boolean =>
  Boolean(a.parallel && b.parallel && a.parallel.block === b.parallel.block && a.parallel.zweig !== b.parallel.zweig);

/** Wann ein Schritt zuletzt durch einen Rücksprung zurückgesetzt wurde (Zeitstempel). */
const letzterRuecksprung = (s: RunStep): string | undefined =>
  (s.historie ?? []).filter((h) => h.grund === 'ruecksprung').at(-1)?.beendetAm;

/**
 * Stand nach einem Rücksprung: Ging ein anstehender Schritt im weiteren
 * Durchlauf nach dem bisherigen Stand wieder ein, gilt der zuletzt erledigte
 * Schritt bis zu diesem Wiedereingang – abseits des Wegs oder in der Historie
 * eines zurückgesetzten Schritts. Eine erneute Bearbeitung („Wieder öffnen“)
 * zählt nicht: Was sie zurücksetzt, liegt hinter dem wieder geöffneten Schritt.
 * Er hat dann nur die Rücksprünge vor sich, die ihn selbst zurückgesetzt hatten.
 * Am selben Tag gilt der Auslöser, soweit er sich belegen lässt (ausloeserDesRuecksprungs);
 * sonst entscheidet das Ist – nie ein Durchlauf, der vor dem bisherigen Stand endete (seine Antwort
 * wäre überholt). Ausnahme: Wurde dieser Stand im anderen Zweig mit früherem Ist nachgetragen,
 * überholt er den Durchlauf nicht; dann zählt nur, was danach im eigenen Zweig erledigt wurde.
 * Undefined: Es bleibt beim bisherigen Stand.
 */
function wiedereingangsStand(run: PlanRun, aufDemWeg: RunStep[], stand: RunStep | undefined): LaufStand | undefined {
  if (run.status !== 'laufend') return undefined;
  const wieder = aktuelleSchritte(run).filter((s) => (s.durchlauf ?? 1) > 1 && s.eingangIst && letzterRuecksprung(s));
  const eingang = wieder
    .map((s) => s.eingangIst as string)
    .sort()
    .pop();
  if (!eingang || (stand?.istDatum && stand.istDatum > eingang)) return undefined;
  // Ein Rücksprung, der keinen der anstehenden Schritte zurücksetzte, führte zu einem Schritt dahinter
  const bis = wieder.map((s) => letzterRuecksprung(s) as string).sort().pop() as string;
  const belegt = ausloeserDesRuecksprungs(run, wieder, bis);
  if (belegt?.istDatum === eingang) return belegt;
  if (stand?.istDatum === eingang) return undefined;
  const weg = new Set(aufDemWeg.map((s) => s.id));
  const passt = (ist: string | null): ist is string =>
    Boolean(ist) && (ist as string) <= eingang && (!stand?.istDatum || (ist as string) >= stand.istDatum);
  let ausloeser: LaufStand | undefined;
  for (const s of run.steps) {
    for (const h of s.historie ?? []) {
      if (h.grund !== 'ruecksprung' || h.beendetAm > bis) continue;
      // Endete der Durchlauf, bevor der bisherige Stand erledigt wurde, ist er der ältere. Ein im anderen Zweig
      // mit früherem Ist nachgetragener Stand überholt ihn nicht – nur, was danach im eigenen Zweig erledigt wurde
      const nachgetragen = stand && andererZweig(s, stand) && (h.ist ?? '') > (stand.istDatum ?? '');
      const danach = nachgetragen
        ? aufDemWeg.filter((x) => x.status === 'erledigt' && x.parallel?.block === s.parallel?.block && !andererZweig(x, s)).at(-1)
        : stand;
      if (danach && h.beendetAm <= (danach.abschlussInfo?.zeitpunkt ?? '')) continue;
      if (h.status === 'erledigt' && passt(h.ist)) ausloeser = spaeter(ausloeser, standVonDurchlauf(h));
    }
    if (!weg.has(s.id) && s.status === 'erledigt' && passt(s.istDatum)) ausloeser = spaeter(ausloeser, standVonSchritt(s));
  }
  return ausloeser;
}

/**
 * Der Schritt, der den Rücksprung zum Zeitpunkt `bis` auslöste – nur unmittelbar danach,
 * solange seither nichts erledigt oder übersprungen wurde (abschlussInfo.zeitpunkt): Nur dann
 * stehen genau die Schritte an, zu denen er führte. Aus einem parallelen Block hinaus löst ihn
 * erst der letzte Zweig aus, nicht die Entscheidung – dort zählt nur ein Rücksprung im Block.
 * Undefined, wenn es sich nicht belegen lässt oder der Auslöser übersprungen wurde.
 */
function ausloeserDesRuecksprungs(run: PlanRun, wieder: RunStep[], bis: string): LaufStand | undefined {
  if (run.steps.some((s) => istErledigt(s) && (s.abschlussInfo?.zeitpunkt ?? bis) >= bis)) return undefined;
  for (const s of run.steps) {
    const h = (s.historie ?? []).at(-1);
    if (!h || h.grund !== 'ruecksprung' || h.beendetAm !== bis || h.status !== 'erledigt') continue;
    const zielId = zielVon(s, (x) => x.antworten.find((a) => a.text === h.antwort));
    const ziel = wieder.find((w) => w.id === zielId);
    if (ziel && (!s.parallel || s.parallel.block === ziel.parallel?.block)) return standVonDurchlauf(h);
  }
  return undefined;
}

/** Der zuletzt erledigte Schritt auf dem Weg vor dem ersten offenen. */
function standAufDemWeg(abschnitte: Verlauf<RunStep>['abschnitte']): RunStep | undefined {
  let stand: RunStep | undefined;
  for (const a of abschnitte) {
    if (a.art === 'schritt') {
      if (!istErledigt(a.step)) return stand;
      if (a.step.status === 'erledigt') stand = a.step;
      continue;
    }
    let imBlock: RunStep | undefined;
    let offen = false;
    for (const z of a.zweige) {
      let imZweig: RunStep | undefined;
      for (const s of z.schritte) {
        if (!istErledigt(s)) {
          offen = true;
          break;
        }
        if (s.status === 'erledigt') imZweig = spaeter(imZweig, s);
      }
      if (imZweig) imBlock = spaetererZweig(imBlock, imZweig);
      if (z.rueckSprungZu) offen = true;
    }
    if (imBlock) stand = imBlock;
    if (offen) return stand;
  }
  return stand;
}

/** Anstehende Schritte eines Laufs: der führende zuerst, die übrigen nach Soll. */
export function anstehendeSchritte(run: PlanRun): RunStep[] {
  if (run.status !== 'laufend') return [];
  const fuehrend = aktuellerSchritt(run);
  const uebrige = aktuelleSchritte(run)
    .filter((s) => s !== fuehrend)
    .sort((a, b) => (a.sollDatum ?? '9999').localeCompare(b.sollDatum ?? '9999'));
  return fuehrend ? [fuehrend, ...uebrige] : uebrige;
}

/** Zeilen der Übersicht zu den gegebenen Läufen. */
export function eintraegeVon(documents: PlanDocument[], runs: PlanRun[]): UebersichtEintrag[] {
  return runs.map((run) => {
    const schritte = anstehendeSchritte(run);
    return {
      run,
      doc: documents.find((d) => d.id === run.documentId),
      step: schritte[0],
      schritte,
    };
  });
}

/**
 * Fortschritt eines Laufs, gewichtet nach Fristen (engine.fortschritt) – mit
 * Arbeitstagen, Feiertagen und Eingang Soll seines Projekts bzw. Eintrags.
 */
export function laufFortschritt(data: Pick<AppData, 'projects' | 'documents'>, run: PlanRun): number {
  return fortschritt(
    run,
    data.projects.find((p) => p.id === run.projectId),
    data.documents.find((d) => d.id === run.documentId),
  );
}

/** Mittel der Lauf-Werte (Pakete, Projekte); nur aktuelle Läufe zählen – keine abgebrochenen oder ersetzten. */
export function mittlererFortschritt(data: Pick<AppData, 'projects' | 'documents'>, runs: PlanRun[]): number {
  const gezaehlt = runs.filter(istAktuellerLauf);
  if (gezaehlt.length === 0) return 0;
  return Math.round(gezaehlt.reduce((summe, r) => summe + laufFortschritt(data, r), 0) / gezaehlt.length);
}

/** Gliederung der Übersicht: Planpakete als Überschriften, abgebrochene Läufe am Ende. */
export interface Gliederung {
  /** Planpakete mit mindestens einem Eintrag – in der Reihenfolge des Bestands. */
  pakete: { paket: PlanDocument; eintraege: UebersichtEintrag[] }[];
  /** Einträge ohne Planpaket. */
  ohnePaket: UebersichtEintrag[];
  /** Abgebrochene Läufe. */
  verworfene: UebersichtEintrag[];
}

export function gliederungBilden(documents: PlanDocument[], eintraege: UebersichtEintrag[]): Gliederung {
  const verworfene = eintraege.filter((e) => e.run.status === 'abgebrochen');
  const laufende = eintraege.filter((e) => istAktuellerLauf(e.run));
  const pakete = documents
    .filter((d) => d.kind === 'paket' && laufende.some((e) => paketVon(documents, e.doc) === d.id))
    .map((paket) => ({ paket, eintraege: laufende.filter((e) => paketVon(documents, e.doc) === paket.id) }));
  const ohnePaket = laufende.filter((e) => !pakete.some((p) => p.paket.id === paketVon(documents, e.doc)));
  return { pakete, ohnePaket, verworfene };
}

/**
 * Oberste Ebene einer Gruppe – unsortiert. Pläne mit eigenem Lauf stehen unter
 * ihrem Verzeichnis: unter dessen Zeile, wenn es gebündelt läuft, sonst unter
 * einer Klammer. Ist das Verzeichnis nicht in der Liste, steht der Plan für sich.
 */
export function knotenBilden(documents: PlanDocument[], liste: UebersichtEintrag[]): Knoten[] {
  const mitLauf = new Set(liste.filter((e) => e.doc?.kind === 'verzeichnis').map((e) => e.doc!.id));
  const klammern = new Map<string, UebersichtEintrag[]>();
  const knoten: Knoten[] = [];
  for (const e of liste) {
    const elternId = e.doc?.kind === 'plan' ? e.doc.parentId : null;
    if (elternId && mitLauf.has(elternId)) continue;
    const eltern = elternId ? documents.find((d) => d.id === elternId) : undefined;
    if (eltern && !verzeichnisGebuendelt(eltern)) {
      // Klammer an der Stelle ihres ersten Plans einreihen
      if (!klammern.has(eltern.id)) {
        klammern.set(eltern.id, []);
        knoten.push({ art: 'klammer', verzeichnis: eltern, kinder: klammern.get(eltern.id)! });
      }
      klammern.get(eltern.id)!.push(e);
      continue;
    }
    knoten.push({ art: 'lauf', eintrag: e });
  }
  return knoten;
}

/**
 * Pläne eines gebündelt laufenden Verzeichnisses, die in dessen Lauf
 * mitlaufen (also keinen eigenen Lauf haben).
 */
export function mitlaufendePlaene(documents: PlanDocument[], verzeichnisId: ID): PlanDocument[] {
  return documents.filter(
    (d) => d.kind === 'plan' && d.parentId === verzeichnisId && !hatEigenenPlanlauf(d, documents),
  );
}

/**
 * Plan unter einem nicht mehr aktuellen Verzeichnislauf (neue Ausgabe, abgebrochen): Der Eintrag
 * kennt nur den heutigen Index, und mit läuft der Plan allenfalls im aktuellen Lauf – beides so
 * gekennzeichnet, für Planlaufliste und Planlauf dieselben Worte.
 */
export const indexHeute = (plan: Pick<PlanDocument, 'index'>): string =>
  `heute ${plan.index ? `${INDEX_LABEL.plan} ${plan.index}` : 'ohne Index'}`;

/** Wo dieser Plan heute mitläuft – `verzeichnisLaeuft`: Das Verzeichnis hat einen aktuellen Lauf. */
export const mitlaufHeute = (verzeichnisLaeuft: boolean): string =>
  verzeichnisLaeuft ? 'läuft im aktuellen Planlauf mit' : 'kein aktueller Planlauf';

/** Dasselbe für einen herausgelösten bzw. einzeln laufenden Plan – `lauf`: sein aktueller Lauf. */
export const eigenerLaufHeute = (lauf: Pick<PlanRun, 'status'> | undefined): string =>
  !lauf
    ? 'kein aktueller Planlauf'
    : lauf.status === 'laufend'
      ? 'läuft mit eigenem Planlauf'
      : 'eigener Planlauf abgeschlossen';

/**
 * Mitlaufende Pläne je Planverzeichnis (wie mitlaufendePlaene), in einem Zug
 * über alle Einträge – für Suche und Filter langer Listen.
 */
export function mitlaufendeJeVerzeichnis(documents: PlanDocument[]): Map<ID, PlanDocument[]> {
  const verzeichnisse = new Map(documents.filter((d) => d.kind === 'verzeichnis').map((d) => [d.id, d]));
  const je = new Map<ID, PlanDocument[]>();
  for (const d of documents) {
    const eltern = d.kind === 'plan' && d.parentId ? verzeichnisse.get(d.parentId) : undefined;
    if (!eltern || hatEigenenPlanlauf(d, [eltern])) continue;
    const liste = je.get(eltern.id);
    if (liste) liste.push(d);
    else je.set(eltern.id, [d]);
  }
  return je;
}

/** Was Suche und Gewerkfilter an einem Planlauf treffen (laufTreffer). */
export interface LaufTreffer {
  passt: boolean;
  /** Die Zeile passt selbst, nicht nur über einen mitlaufenden Plan. */
  selbst: boolean;
  /** Getroffene mitlaufende Pläne – leer, wenn die Suche nur die Zeile selbst trifft oder nichts gesetzt ist. */
  plaene: PlanDocument[];
}

/**
 * Suche und Gewerkfilter für einen Planlauf (Reiter „Planläufe“ und
 * Fristenliste): Er gilt auch für die Pläne, die darin mitlaufen – Nummer,
 * Titel, Index und Gewerk jedes Plans zählen mit. `eigen` ist, was die Zeile
 * selbst zeigt. Sind Suche und Gewerk gesetzt, müssen beide auf denselben
 * Eintrag passen; was die Zeile selbst zeigt, gilt dabei auch für ihre Pläne –
 * auch ihr Gewerk, wenn ein Plan keines trägt.
 */
export function laufTreffer(
  eigen: { text: string; gewerk: string },
  mitlaufend: PlanDocument[],
  suche: string,
  gewerk: string,
): LaufTreffer {
  const q = suche.trim().toLowerCase();
  const eigenText = eigen.text.toLowerCase().includes(q);
  const selbst = eigenText && (!gewerk || eigen.gewerk === gewerk);
  const plaene =
    q || gewerk
      ? mitlaufend.filter(
          (p) =>
            (!gewerk || (p.gewerk || eigen.gewerk) === gewerk) &&
            ((gewerk !== '' && eigenText) || `${p.nummer} ${p.titel} ${p.index}`.toLowerCase().includes(q)),
        )
      : [];
  return { passt: selbst || plaene.length > 0, selbst, plaene };
}

/**
 * Stand einer Klammer – eines Planpakets oder eines Verzeichnisses mit einzeln
 * laufenden Plänen: Sie laufen selbst nicht; Fortschritt und Status ergeben
 * sich aus den enthaltenen Einträgen mit eigenem Lauf. Je Eintrag zählt der
 * aktuelle Lauf (istAktuellerLauf); abgebrochene und ersetzte bleiben außen vor.
 */
export function standVon(zugehoerig: PlanDocument[], basis: PlanRun[], project: Project): Stand {
  const vorlauf = vorlaufVon(project);
  const laufendZuerst = (r: PlanRun) => (r.status === 'laufend' ? 0 : 1);
  const laeufe = zugehoerig
    .map(
      (d) =>
        basis
          .filter((r) => r.documentId === d.id && istAktuellerLauf(r))
          .sort((a, b) => laufendZuerst(a) - laufendZuerst(b))[0],
    )
    .filter((r): r is PlanRun => Boolean(r));
  if (laeufe.length === 0) return { pct: 0, status: null, ampel: null };
  const pct = Math.round(
    laeufe.reduce((sum, r) => sum + fortschritt(r, project, zugehoerig.find((d) => d.id === r.documentId)), 0) /
      laeufe.length,
  );
  const status: RunStatus = laeufe.some((r) => r.status === 'laufend') ? 'laufend' : 'abgeschlossen';
  // Dringlichkeit: der kritischste anstehende Schritt der laufenden Einträge
  const ampeln = laeufe
    .filter((r) => r.status === 'laufend')
    .map((r) => laufAmpel(aktuelleSchritte(r), vorlauf));
  const ampel = AMPEL_RANG.find((a) => a !== 'erledigt' && ampeln.includes(a)) ?? (ampeln.length ? 'neutral' : null);
  return { pct, status, ampel };
}

/** Ampeln nach Dringlichkeit – die erste vorkommende gilt. */
const AMPEL_RANG: Ampel[] = ['ueberfaellig', 'faellig', 'geplant', 'neutral', 'erledigt'];

/**
 * Dringlichste Ampel über alle anstehenden Schritte eines Laufs; ohne
 * anstehenden Schritt „erledigt“.
 */
export function laufAmpel(schritte: RunStep[], vorlauf: Vorlauf): Ampel {
  const ampeln = schritte.map((s) => ampelFuerSchritt(s, vorlauf, true));
  return AMPEL_RANG.find((a) => ampeln.includes(a)) ?? 'erledigt';
}

/**
 * Status einer Zeile als Wert für Filter und Sortierung: abgeschlossen bzw.
 * abgebrochen, sonst die Ampel eines anstehenden Schritts – solange der
 * Eingang beim Planlaufmanagement aussteht „angekündigt“, ein überfälliger
 * Eingang zählt aber als überfällig.
 */
export type StatusWert = Ampel | 'angekuendigt' | 'abgeschlossen' | 'abgebrochen';

function schrittStatusWert(step: RunStep, vorlauf: Vorlauf): StatusWert {
  const ampel = ampelFuerSchritt(step, vorlauf, true);
  if (ampel !== 'ueberfaellig' && istEingangPLM(step.name)) return 'angekuendigt';
  return ampel;
}

/** Maßgeblicher Status einer Zeile – der dringlichste ihrer anstehenden Schritte. */
export function statusWert(run: PlanRun, schritte: RunStep[], vorlauf: Vorlauf): StatusWert {
  if (run.status !== 'laufend') return run.status;
  const ampel = laufAmpel(schritte, vorlauf);
  if (ampel === 'ueberfaellig') return ampel;
  if (schritte.some((s) => istEingangPLM(s.name))) return 'angekuendigt';
  return schritte.length ? ampel : 'neutral';
}

/**
 * Alle Statuswerte einer Zeile – je anstehendem Schritt einer. Der
 * Statusfilter trifft eine Zeile, sobald einer ihrer Schritte passt.
 */
export function statusWerte(run: PlanRun, schritte: RunStep[], vorlauf: Vorlauf): StatusWert[] {
  if (run.status !== 'laufend') return [run.status];
  if (schritte.length === 0) return ['neutral'];
  return [...new Set(schritte.map((s) => schrittStatusWert(s, vorlauf)))];
}

/** Stand eines Planpakets aus seinen Einträgen mit eigenem Lauf. */
export function paketStand(documents: PlanDocument[], paketId: ID, basis: PlanRun[], project: Project): Stand {
  return standVon(
    documents.filter(
      (d) => d.kind !== 'paket' && paketVon(documents, d) === paketId && hatEigenenPlanlauf(d, documents),
    ),
    basis,
    project,
  );
}

/** Stand eines Verzeichnisses mit einzeln laufenden Plänen. */
export function verzeichnisStand(
  documents: PlanDocument[],
  verzeichnisId: ID,
  basis: PlanRun[],
  project: Project,
): Stand {
  return standVon(
    documents.filter(
      (d) => d.kind === 'plan' && d.parentId === verzeichnisId && hatEigenenPlanlauf(d, documents),
    ),
    basis,
    project,
  );
}

const AMPEL_TON: Record<Ampel, StatusTon> = {
  erledigt: 'green',
  ueberfaellig: 'red',
  faellig: 'orange',
  geplant: 'blue',
  neutral: '',
};

const RUN_STATUS_TON: Record<RunStatus, StatusTon> = {
  laufend: 'blue',
  abgeschlossen: 'green',
  abgebrochen: '',
};

/** Der Lauf wartet auf den Eingang beim Planlaufmanagement – er ist angekündigt. */
export function wartetAufEingang(run: PlanRun, schritte: RunStep[]): boolean {
  return run.status === 'laufend' && schritte.some((s) => istEingangPLM(s.name));
}

/**
 * Statusangabe einer Zeile, wie sie die Übersicht zeigt: abgeschlossen bzw.
 * abgebrochen, sonst „Angekündigt“ oder die dringlichste Ampel der anstehenden
 * Schritte. Ein überfälliger Eingang zählt als überfällig.
 */
export function statusAnzeige(
  run: PlanRun,
  schritte: RunStep[],
  vorlauf: Vorlauf,
): { text: string; ton: StatusTon } {
  if (run.status !== 'laufend') return { text: RUN_STATUS_LABEL[run.status], ton: RUN_STATUS_TON[run.status] };
  const ampel = laufAmpel(schritte, vorlauf);
  if (wartetAufEingang(run, schritte) && ampel !== 'ueberfaellig') return { text: 'Angekündigt', ton: 'gelb' };
  return { text: AMPEL_LABEL[ampel], ton: AMPEL_TON[ampel] };
}

/** Statusangabe eines Planpakets bzw. einer Verzeichnisklammer. */
export function standAnzeige(stand: Stand): { text: string; ton: StatusTon } | null {
  if (stand.status === 'laufend' && stand.ampel) return { text: AMPEL_LABEL[stand.ampel], ton: AMPEL_TON[stand.ampel] };
  if (stand.status) return { text: RUN_STATUS_LABEL[stand.status], ton: RUN_STATUS_TON[stand.status] };
  return null;
}

/* ------------------------------------------------------------------ */
/* Mehrfachauswahl im Reiter „Planläufe“                               */
/* ------------------------------------------------------------------ */

/**
 * Auswahlschlüssel einer Lauf-Zeile – dieselben wie `zeilenSchluessel` im
 * Export: der Lauf selbst und bei einem gebündelt laufenden Verzeichnis die
 * Pläne, die darin mitlaufen. Abgebrochene Läufe sind nicht wählbar.
 */
export function auswahlSchluessel(documents: PlanDocument[], eintrag: Pick<UebersichtEintrag, 'run' | 'doc'>): ID[] {
  if (!istAktuellerLauf(eintrag.run)) return [];
  const doc = eintrag.doc;
  const plaene = doc?.kind === 'verzeichnis' ? mitlaufendePlaene(documents, doc.id).map((p) => p.id) : [];
  return [eintrag.run.id, ...plaene];
}

/** Alle wählbaren Schlüssel der angezeigten Läufe (ohne abgebrochene). */
export function waehlbareSchluessel(documents: PlanDocument[], runs: PlanRun[]): Set<ID> {
  return new Set(
    runs.flatMap((run) => auswahlSchluessel(documents, { run, doc: documents.find((d) => d.id === run.documentId) })),
  );
}

/** Ein mitlaufender Plan wurde gewählt, ohne sein Verzeichnis – die Aktion wirkt auf dessen Lauf. */
export interface MitlaufendeWahl {
  verzeichnis: PlanDocument;
  lauf: PlanRun;
  /** Die gewählten Pläne … */
  gewaehlt: PlanDocument[];
  /** … von so vielen, die im Lauf mitlaufen. */
  plaene: number;
}

/**
 * Löst eine Auswahl in Planläufe auf (ohne Dubletten, in der Reihenfolge der
 * Läufe): gewählte Lauf-Zeilen und – für gewählte mitlaufende Pläne – der Lauf
 * ihres Verzeichnisses. Ist das Verzeichnis selbst nicht gewählt, nennt
 * `mitlaufend` den Lauf, damit die Oberfläche darauf hinweisen kann.
 * Abgebrochene Läufe bleiben außen vor.
 */
export function auswahlAufloesen(
  documents: PlanDocument[],
  runs: PlanRun[],
  auswahl: Set<ID>,
): { laeufe: PlanRun[]; mitlaufend: MitlaufendeWahl[] } {
  const laeufe: PlanRun[] = [];
  const mitlaufend: MitlaufendeWahl[] = [];
  for (const run of runs) {
    if (!istAktuellerLauf(run)) continue;
    const doc = documents.find((d) => d.id === run.documentId);
    const plaene = doc?.kind === 'verzeichnis' ? mitlaufendePlaene(documents, doc.id) : [];
    const gewaehlt = plaene.filter((p) => auswahl.has(p.id));
    if (auswahl.has(run.id)) laeufe.push(run);
    else if (doc && gewaehlt.length > 0) {
      laeufe.push(run);
      mitlaufend.push({ verzeichnis: doc, lauf: run, gewaehlt, plaene: plaene.length });
    }
  }
  return { laeufe, mitlaufend };
}

/** Hinweis zu einer mitlaufenden Wahl: „wirkt auf den Planlauf von <Verzeichnis> (n Pläne)“. */
export function mitlaufendHinweis(m: MitlaufendeWahl): string {
  const plan = m.gewaehlt.length === 1 ? `„${m.gewaehlt[0].titel}“` : `${m.gewaehlt.length} gewählte Pläne`;
  const name = [m.verzeichnis.nummer, m.verzeichnis.titel].filter(Boolean).join(' ');
  return `${plan} wirkt auf den Planlauf von ${name} (${m.plaene} ${m.plaene === 1 ? 'Plan' : 'Pläne'}).`;
}
