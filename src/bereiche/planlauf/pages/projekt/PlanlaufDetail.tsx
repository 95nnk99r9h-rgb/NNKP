/**
 * Detailansicht eines Planlaufs: Kopf mit Fortschritt, voraussichtlicher
 * Freigabe (nachweis.freigabeVon), voraussichtlichem Ende und Verzug, darunter
 * – wenn gefüllt – die Bemerkung des Eintrags (nicht im Export);
 * der Verlauf (domain/ablauf.ts) mit parallelen Blöcken als Gruppe,
 * je Schritt Frist, Soll, Ist, Verzug, Seite, Erinnerungen und frühere
 * Durchläufe (einen Eingang zeigt die Liste nicht – er ist das Ist des
 * Vorgängers); Aktionen an jedem anstehenden Schritt; Wieder öffnen,
 * Schritt anpassen bzw. einfügen; Terminnachweis und Protokoll. Die Karte
 * „Prozessschritte“ zeigt den Verlauf, darunter die Schritte außerhalb des
 * Verlaufs – „Früher durchlaufen (vor dem Rücksprung)“ und die nie
 * durchlaufenen. Die Kopfkarte nennt Plan und Index bzw. Ausgabe im Titel,
 * darunter nur Start und Vorlage; die Kennzahl „Verzug gegenüber Basis“ rollt
 * zur Karte „Terminnachweis“ (`zuAbschnitt`). Im Kopf
 * „Eintrag bearbeiten …“ (der Eintragsdialog der Planliste, PlanDialog),
 * „Neuer Index …“ bzw. „Neue Ausgabe …“ für den aktuellen Lauf – laufend wie
 * abgeschlossen (NeuerIndexDialog) –, „Planlauf abbrechen“ (AbbruchDialog) und
 * „Lauf löschen“ (LaufLoeschenDialog). Hat der Eintrag mehr als einen
 * Indexstand, folgt dem Kopf die Karte „Indexstände“ (IndexStaende). Ein
 * ersetzter Indexstand bleibt abgeschlossen und lässt sich nicht wieder öffnen.
 *
 * Dialoge merken sich nur IDs und lesen Lauf und Schritt nach jedem
 * Store-Update frisch – der Lauf kommt bei jeder Änderung neu aus `data`.
 */
import { useId, useMemo, useRef, useState, type MouseEvent } from 'react';
import { flushSync } from 'react-dom';
import {
  ampelFuerSchritt,
  erledigteUebernehmen,
  fortschritt,
  funktionenFuerGewerk,
  istErsterSchritt,
  kontaktFuerRolleUndGewerk,
  kontaktName,
  laufSchritteAusVorlage,
  massgeblicheAntwort,
  neueLaufFelder,
  nichtImPfad,
  rolleDesGewerks,
  rolleFuerSchritt,
  seiteFuerSchritt,
  sollVorEingang,
  verlaufDerKette,
  vorlagenSchritte,
  type Verlauf,
} from '../../domain/engine';
import {
  aktuelleSchritte,
  blockTitel,
  einfuegenMoeglich,
  folgeImVerlauf,
  istBegonnen,
  istErledigt,
  nachfolger,
  schrittImLaufEinfuegen as mitEingefuegtem,
  strukturVon,
  zweigTitel,
  type Abschnitt,
  type EinfuegePosition,
} from '../../domain/ablauf';
import { namenListe } from '../../domain/abgleich';
import { umbenennungsTexte, vorlageMitProjektnamen } from '../../domain/bestand';
import { standardAntworten } from '../../domain/workflowGraph';
import { versandSchrittVor } from '../../domain/email';
import {
  eingangNachziehen,
  wiederOeffnenArt,
  wiedereingang,
  zustaendigkeitBerichtigen,
  type Aenderung,
  type WiederOeffnenArt,
} from '../../domain/abschluss';
import { ENTFAELLT_ABGEBROCHEN, sollNachAbbruch } from '../../domain/export';
import { basisplanFestlegen, regelwegSchritte } from '../../domain/simulation';
import { entfallendeAnpassungen, wiederkehrendeSchritte } from '../../domain/neustart';
import { entfernteSchritte, workflowAenderungen } from '../../domain/workflowStand';
import { indexHeute, mitlaufHeute } from '../../domain/uebersicht';
import { ausgabeVermerkVon } from '../../domain/protokoll';
import { freigabeVon, hatFreigabeschritt, terminnachweis, type Terminnachweis } from '../../domain/nachweis';
import {
  abweichungVomSoll,
  basisVerzugText,
  tageEinheit,
  tageText,
  verzugBisHeute,
  vorlaufVon,
  zeitrahmenDesLaufs,
  type Zeitrahmen,
} from '../../domain/zaehlweise';
import { formatDate, today } from '../../../../shared/dates';
import {
  INDEX_LABEL,
  NACHWEIS_LABEL,
  SEITE_LABEL,
  STANDARD_ANTWORTEN,
  STEP_STATUS_LABEL,
  STEP_TYPE_LABEL,
  ANLIEGEN_OPTIONEN,
  eingangSollDesLaufs,
  hatEigenenPlanlauf,
  istAktuellerLauf,
  istPrueferRolle,
  laufAbgeloest,
  verzeichnisGebuendelt,
  type Antwort,
  type ID,
  type Nachweis,
  type PlanDocument,
  type PlanRun,
  type ProcessTemplateStep,
  type Project,
  type RunStep,
  type StepType,
  type VersandAnliegen,
} from '../../domain/types';
import { newId, useStore } from '../../store/store';
import { useToast } from '../../../../shared/toast';
import {
  AmpelBadge,
  DocKindIcon,
  Kennzahl,
  RunStatusBadge,
  SeiteBadge,
  StepTypBadge,
  erinnerungText,
  zeitpunktText,
} from '../../components/common';
import {
  Badge,
  Callout,
  Card,
  CardHeader,
  ConfirmDialog,
  Field,
  Modal,
  Progress,
  Select,
  TextArea,
  TextInput,
} from '../../../../shared/ui';
import { BuendelnDialog, planeMitEigenemLauf } from '../../components/BuendelnDialog';
import { AbbruchDialog } from '../../components/AbbruchDialog';
import { NeuerIndexDialog, indexWorte } from '../../components/NeuerIndexDialog';
import { IndexStaende } from '../../components/IndexStaende';
import { LaufLoeschenDialog, VERZUG_NACH_NEUSTART } from '../../components/PlanlisteAktionen';
import { mitZustaendigkeitsText, zustaendigkeitNachNeustart } from '../../domain/zustaendigkeitsMeldung';
import { PlanDialog } from './Plaene';
import { EmailDialog } from '../../components/EmailDialog';
import { SammelErinnern } from '../../components/SammelErinnern';
import { anEigenePerson, eigenerVersandschritt, uebergabeRegeln } from '../../domain/mailRegeln';
import { DOPPELKLICK_SPERRE_MS, DOPPELKLICK_WEITE, antwortWeg, ohneTastenwiederholung, useSchrittStatus, zweitenKlickVerwerfen } from '../../components/SchrittStatus';
import { PruefberichtDialog } from '../../components/PruefberichtDialog';
import { pruefberichtMoeglich } from '../../domain/pruefbericht';
import { LaufSchritte } from '../../components/AblaufVorschau';
import { laufWorkflowName, workflowName, workflowOptionen } from '../../components/workflowAuswahl';
import { KARTE_TERMINNACHWEIS, TerminnachweisKarte } from '../../components/Terminnachweis';
import { ProtokollKarte } from '../../components/Protokoll';
import { Icon } from '../../../../shared/icons';
import { fokusInListeHalten, zuAbschnitt } from '../../../../shared/fokus';
import { FunktionsAuswahl, type FunktionsWahl } from '../../components/FunktionsAuswahl';
import { artVon, gewerkRang } from '../../../../gemeinsam/funktionskatalog';
import '../../components/planlauf.css';

/** Satzende – ohne zweiten Punkt nach einer Abkürzung („… → Freigabe-Nr.“). */
const mitPunkt = (text: string): string => (text.endsWith('.') ? text : `${text}.`);

/** Bis zu so viele Angaben nennt „Geändert: …“ alle, von mehr zunächst eine weniger – so sind nie weniger als zwei verborgen. */
const GEAENDERT_GRENZE = 5;

/** „Geändert: …“ unter dem Hinweis auf eine frühere Fassung des Workflows – eine lange Liste klappt auf. */
function GeaendertListe({ texte }: { texte: string[] }) {
  const [offen, setOffen] = useState(false);
  const lang = texte.length > GEAENDERT_GRENZE;
  const gezeigt = lang && !offen ? texte.slice(0, GEAENDERT_GRENZE - 1) : texte;
  const text = `Geändert: ${gezeigt.join(', ')}`;
  return (
    <span className="small muted block [overflow-wrap:anywhere]">
      {lang && !offen ? text : mitPunkt(text)}
      {lang ? (
        <>
          {' '}
          <button type="button" className="pl-link" aria-expanded={offen} onClick={() => setOffen((o) => !o)}>
            {offen ? 'Weniger anzeigen' : `und ${texte.length - gezeigt.length} weitere anzeigen`}
          </button>
        </>
      ) : null}
    </span>
  );
}

/**
 * Was den Lauf vom Standard-Workflow unterscheidet: Zahl der gekennzeichneten Schritte
 * (`abweichungen`) und die beim Anlegen entfernten (`entfernteSchritte`) – leer ohne beides.
 */
function abweichungsText(abweichungen: number, entfernt: string[]): string {
  const weg = `${entfernt.length === 1 ? 'ist' : 'sind'} entfernt (${namenListe(entfernt)})`;
  const teile = [
    abweichungen > 0
      ? `${abweichungen === 1 ? 'Ein Schritt weicht' : `${abweichungen} Schritte weichen`} vom Standard-Workflow ab`
      : '',
    entfernt.length > 0
      ? `${entfernt.length === 1 ? 'ein Schritt' : `${entfernt.length} Schritte`}${abweichungen > 0 ? '' : ' des Standard-Workflows'} ${weg}`
      : '',
  ].filter(Boolean);
  const text = teile.join(', ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/**
 * Hinweis an einem offenen Schritt, dessen Soll von Hand vor seinem Eingang
 * liegt (`sollVorEingang`) – sonst leer. Das Soll bleibt, die Prognose rechnet
 * ab dem Eingang; „voraussichtlich“, solange dieser noch bevorsteht.
 */
function sollVorEingangText(step: Pick<RunStep, 'status' | 'sollDatum' | 'eingangDatum' | 'eingangIst'>): string {
  const eingang = sollVorEingang(step);
  if (!eingang) return '';
  return `Soll liegt vor dem ${step.eingangIst && eingang <= today() ? '' : 'voraussichtlichen '}Eingang (${formatDate(eingang)})`;
}

export function PlanlaufDetail({
  project,
  run,
  onZurueck,
  zurueckTitel,
  oeffneLauf,
}: {
  project: Project;
  run: PlanRun;
  /** „Zurück“ – dorthin, woher der Lauf geöffnet wurde (Planliste, Fristenliste, Übersicht, sonst „Planläufe“). */
  onZurueck: () => void;
  /** Wohin „Zurück“ führt – als Tooltip, etwa „Zurück zur Planliste“. */
  zurueckTitel?: string;
  /** Öffnet einen anderen Planlauf – etwa den Nachfolger nach einem Abbruch. */
  oeffneLauf?: (runId: string) => void;
}) {
  const {
    data,
    aenderungenAnwenden,
    planHerausloesen,
    verzeichnisAufteilen,
  } = useStore();
  const toast = useToast();
  const [mailStepId, setMailStepId] = useState<ID | null>(null);
  /** Versandmail für den eigenen Versandschritt dieses Laufs. */
  const [versandOffen, setVersandOffen] = useState(false);
  const [bearbeitenId, setBearbeitenId] = useState<ID | null>(null);
  const [wiederOeffnenId, setWiederOeffnenId] = useState<ID | null>(null);
  const [neuerSchritt, setNeuerSchritt] = useState(false);
  const [laufLoeschen, setLaufLoeschen] = useState(false);
  /** „Eintrag bearbeiten …“: der Eintragsdialog der Planliste für den Eintrag dieses Laufs. */
  const [eintragOffen, setEintragOffen] = useState(false);
  const [abbrechen, setAbbrechen] = useState(false);
  /** „Neuer Index …“ bzw. „Neue Ausgabe …“ (NeuerIndexDialog) – für den laufenden wie den abgeschlossenen Lauf. */
  const [neuerIndex, setNeuerIndex] = useState(false);
  /** Neustart: „neu“ – Workflow ändern; „umstellen“ – auf die aktuelle Fassung, erledigte Schritte übernehmen. */
  const [neustart, setNeustart] = useState<'neu' | 'umstellen' | null>(null);
  /**
   * Ist je anstehendem Schritt für „Erledigt“ und „Überspringen“ – ohne Eintrag heute.
   * Es gilt, bis der Schritt abgeschlossen ist: Wird der Dialog „… erfassen“
   * (Nachweis-Nr.) abgebrochen, bleibt das gewählte Ist stehen.
   */
  const [istWahl, setIstWahl] = useState<Record<ID, string>>({});
  /**
   * Wann und wo zuletzt ein Schritt abgeschlossen bzw. dafür der Dialog geöffnet wurde (siehe
   * abschliessen); ohne Stelle aus einem Dialog heraus – dann gilt die Sperre überall.
   */
  const zuletztAbgeschlossen = useRef<{ zeit: number; stelle: { x: number; y: number } | null }>({ zeit: -Infinity, stelle: null });
  const { setzeStatus, nachweisDialog } = useSchrittStatus({
    nachAbschluss: (_runId, stepId) => {
      zuletztAbgeschlossen.current = { zeit: performance.now(), stelle: null };
      setIstWahl((alt) => {
        if (!(stepId in alt)) return alt;
        const { [stepId]: _weg, ...rest } = alt;
        return rest;
      });
    },
  });
  /** Offener Dialog „Prüfbericht erstellen“ – für diesen Schritt „Formale Prüfung“. */
  const [berichtStepId, setBerichtStepId] = useState<ID | null>(null);
  const [aufgeklappt, setAufgeklappt] = useState<string[]>([]);
  const [durchlaeufeOffen, setDurchlaeufeOffen] = useState<string[]>([]);
  /** Die Pläne eines Verzeichnisses sind zunächst zugeklappt. */
  const [plaeneOffen, setPlaeneOffen] = useState(false);
  const [nachtrag, setNachtrag] = useState<
    { art: 'herausloesen'; plan: PlanDocument } | { art: 'aufteilen' } | { art: 'buendeln' } | null
  >(null);

  const doc = data.documents.find((d) => d.id === run.documentId);
  // Pläne eines Verzeichnisses: laufen mit oder haben einen eigenen Lauf
  const plaene =
    doc?.kind === 'verzeichnis' ? data.documents.filter((d) => d.kind === 'plan' && d.parentId === doc.id) : [];
  const eigenerLaufVon = (planId: string) => data.runs.find((r) => r.documentId === planId && istAktuellerLauf(r));
  const mitlaufend = plaene.filter((p) => !hatEigenenPlanlauf(p, data.documents));
  /** Pläne, die selbst laufen sollen (hatEigenenPlanlauf), aber keinen aktuellen Lauf haben – wie in der Planliste. */
  const nichtGestartet = plaene.filter((p) => hatEigenenPlanlauf(p, data.documents) && !eigenerLaufVon(p.id)).length;
  const ohneEigenenLauf = plaene.filter((p) => !eigenerLaufVon(p.id));
  /**
   * Ein nicht mehr aktueller Lauf (neue Ausgabe, abgebrochen): Index und Lauf der Pläne sind die von
   * heute und so gekennzeichnet – was damals galt, belegt allein der Vermerk im Protokoll.
   */
  const plaeneHeute = !istAktuellerLauf(run);
  const ausgabeVermerk = plaeneHeute ? ausgabeVermerkVon(run) : null;
  const verzeichnisLaeuft = doc !== undefined && eigenerLaufVon(doc.id) !== undefined;
  /** Nur ein laufender, gebündelter Verzeichnislauf lässt sich herauslösen bzw. aufteilen. */
  const nachtraeglich = doc?.kind === 'verzeichnis' && verzeichnisGebuendelt(doc) && run.status === 'laufend';
  /** Pläne mit eigenem Lauf lassen sich wieder bündeln – auch nach dem Aufteilen. */
  const buendelbar = doc?.kind === 'verzeichnis' ? planeMitEigenemLauf(data.documents, data.runs, doc.id).length : 0;

  const rollen = useMemo(() => data.roles.filter((r) => r.projectId === project.id), [data.roles, project.id]);
  const kontakte = useMemo(
    () => data.contacts.filter((c) => c.projectId === project.id),
    [data.contacts, project.id],
  );
  const gewerk = doc?.gewerk ?? '';
  const rahmen = zeitrahmenDesLaufs(run, project);
  const verlauf = verlaufDerKette(run.steps);
  /** Laufende Nummer im Verlauf (Blöcke: Zweig 0, dann Zweig 1 …). */
  const nummer = new Map(verlauf.schritte.map((s, i) => [s.id, i + 1]));
  const abseits = nichtImPfad(run.steps);
  // In parallelen Zweigen stehen mehrere Schritte zugleich an – jeder ist bedienbar.
  // Ein abgebrochener Lauf hat keine anstehenden Schritte mehr (keine Ampel, kein Verzug).
  const anstehendeListe = run.status === 'laufend' ? aktuelleSchritte(run) : [];
  const anstehend = new Set(anstehendeListe.map((s) => s.id));
  const vorlauf = vorlaufVon(project);
  const abweichend = abweichungsText(run.steps.filter((s) => s.abweichung).length, entfernteSchritte(run));
  const beendet = run.status !== 'laufend';
  const nw = useMemo(() => terminnachweis(run, project, rollen, kontakte, doc), [run, project, rollen, kontakte, doc]);
  const fortschrittWert = fortschritt(run, project, doc);
  const erledigtImVerlauf = verlauf.schritte.filter(istErledigt).length;
  const vorlage = data.templates.find((t) => t.id === run.templateId);
  /** Was am Workflow seit dem Start dieses Laufs geändert wurde – leer: Er folgt der heutigen Fassung. */
  const workflowGeaendert = useMemo(
    () =>
      workflowAenderungen(run, vorlage, {
        heute: (t) => vorlageMitProjektnamen(run, t, data.runs, rollen, gewerk).vorlage,
        gibtEs: (name) => Boolean(rolleFuerSchritt(rollen, name, gewerk)),
      }),
    [run, vorlage, data.runs, rollen, gewerk],
  );
  const veraltet = workflowGeaendert.length > 0;
  // Größter aktueller Verzug unter den anstehenden Schritten
  let ueberfaellig: { step: RunStep; tage: number } | null = null;
  for (const s of anstehendeListe) {
    const n = verzugBisHeute(s, rahmen);
    if (n > 0 && (!ueberfaellig || n > ueberfaellig.tage)) ueberfaellig = { step: s, tage: n };
  }

  /**
   * Die Kette der Neustarts vor diesem Lauf: rückwärts die neu gestarteten
   * Läufe desselben Eintrags bis zum ersten anderen Lauf. Neue Läufe werden
   * stets angehängt, die Reihenfolge im Bestand ist also die zeitliche.
   */
  const vorherige: PlanRun[] = [];
  const position = data.runs.findIndex((x) => x.id === run.id);
  for (const r of (position < 0 ? [] : data.runs.slice(0, position)).reverse()) {
    if (r.documentId !== run.documentId) continue;
    if (r.status !== 'abgebrochen' || r.abbruchArt !== 'neu_gestartet') break;
    vorherige.unshift(r);
  }
  /**
   * Der aktuelle Lauf des Eintrags, der nach einem Neustart bzw. einem neuen
   * Index an die Stelle dieses Laufs getreten ist.
   */
  const aktuelleDesEintrags = data.runs.filter(
    (r) => r.documentId === run.documentId && r.id !== run.id && istAktuellerLauf(r),
  );
  const nachfolger =
    run.abbruchArt === 'neu_gestartet' || laufAbgeloest(run)
      ? (aktuelleDesEintrags.find((r) => r.status === 'laufend') ?? aktuelleDesEintrags[0])
      : undefined;
  /** Neuer Index bzw. neue Ausgabe – nur für den aktuellen Lauf eines Eintrags mit eigenem Planlauf. */
  const indexAenderbar = Boolean(doc && hatEigenenPlanlauf(doc, data.documents) && istAktuellerLauf(run));
  const worte = indexWorte(doc);

  /** Klappt einen erledigten oder künftigen Schritt auf bzw. wieder zu. */
  const klappen = (stepId: string) =>
    setAufgeklappt((a) => (a.includes(stepId) ? a.filter((x) => x !== stepId) : [...a, stepId]));
  const durchlaeufeKlappen = (stepId: string) =>
    setDurchlaeufeOffen((a) => (a.includes(stepId) ? a.filter((x) => x !== stepId) : [...a, stepId]));

  const waehleAntwort = (step: RunStep, antwortId: string) =>
    aenderungenAnwenden(run.id, [{ art: 'step', stepId: step.id, patch: { gewaehlteAntwortId: antwortId } }]);

  /**
   * Erledigt bzw. überspringt einen anstehenden Schritt mit dem Ist aus dem Feld daneben (Vorgabe heute).
   * Der Knopf verschwindet danach – der Tastaturfokus geht an den Knopf des nun anstehenden Schritts
   * (auch nach einem Rücksprung und erst nach einem Dialog), nicht verloren (fokusInListeHalten).
   * Dieser rückt dabei unter den Mauszeiger: Ein Klick kurz nach dem vorigen Abschluss an derselben
   * Stelle (Doppelklick) zählt deshalb nicht – ein zügiger an anderer Stelle (parallele Zweige) und
   * jeder einzelne Tastendruck schon. Es gilt die Zeit des Klicks selbst, nicht die seiner Verarbeitung.
   */
  const abschliessen = (step: RunStep, status: 'erledigt' | 'uebersprungen', e: MouseEvent<HTMLElement>) => {
    const { zeit, stelle } = zuletztAbgeschlossen.current;
    const nah = !stelle || Math.hypot(e.clientX - stelle.x, e.clientY - stelle.y) <= DOPPELKLICK_WEITE;
    if (e.detail > 0 && nah && e.timeStamp - zeit < DOPPELKLICK_SPERRE_MS) return;
    const heute = today();
    const ist = istWahl[step.id] ?? heute;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(ist)) {
      toast('Bitte das Ist-Datum angeben.');
      return;
    }
    if (ist > heute) {
      toast('Das Ist-Datum darf nicht in der Zukunft liegen.');
      return;
    }
    fokusInListeHalten(e.currentTarget, '[data-schritt-aktion]');
    // Das Feld setzt nachAbschluss zurück – fehlt noch die Nachweis-Nr., bleibt es bis dahin stehen
    if (setzeStatus(run, step, status, { istDatum: ist })) zuletztAbgeschlossen.current = { zeit: performance.now(), stelle: { x: e.clientX, y: e.clientY } };
  };

  /* ---------------- Ein Schritt ---------------- */

  const schrittDetails = (step: RunStep, istAktiv: boolean, imVerlauf: boolean) => {
    const erledigt = istErledigt(step);
    const dauerhaftOffen = istAktiv && !beendet;
    const kontakt = data.contacts.find((c) => c.id === step.contactId);
    // Abgeschlossene Schritte zeigen die Momentaufnahme beim Abschluss
    const info = erledigt ? step.abschlussInfo : null;
    const person = info ? info.kontaktName || 'nicht zugeordnet' : kontakt ? kontaktName(kontakt) : 'nicht zugeordnet';
    const seite = info ? info.seite : seiteFuerSchritt(step.roleName, rollen, gewerk);
    const ersterMitEingangSoll =
      Boolean(eingangSollDesLaufs(run, doc)) &&
      imVerlauf &&
      (verlauf.vorgaenger.get(step.id) ?? []).length === 0 &&
      (step.durchlauf ?? 1) === 1;
    // Offene Schritte eines abgebrochenen Laufs entfallen – mit Soll nur, wenn es feststand
    const entfaellt = !erledigt && run.status === 'abgebrochen';
    const kuenftig = !erledigt && !istAktiv && !entfaellt;
    const sollHinweis = entfaellt ? '' : sollVorEingangText(step);
    const verzugJetzt = istAktiv ? verzugBisHeute(step, rahmen) : 0;
    const abweichung = erledigt && step.sollDatum && step.istDatum ? abweichungVomSoll(step.sollDatum, step.istDatum, step.vorSollFest, rahmen) : 0;
    const erinnerungen = (step.erinnerungen ?? []).filter(
      (e) => e.durchlauf === null || e.durchlauf === (step.durchlauf ?? 1),
    );
    const historie = step.historie ?? [];
    const historieOffen = durchlaeufeOffen.includes(step.id);
    // Prüfbericht als PDF – freiwillig und unabhängig vom Erledigen, am anstehenden wie am
    // erledigten Schritt; gespeichert wird nur der Tag (RunStep.pruefberichtErstellt)
    const berichtKnopf = pruefberichtMoeglich(step) ? (
      <button
        type="button"
        className="btn btn-sm btn-outline"
        onClick={() => setBerichtStepId(step.id)}
        title="Prüfbericht zur formalen Prüfung als PDF – ändert nichts am Ablauf; gespeichert wird nur der Tag der Erstellung"
      >
        <Icon name="protokoll" size={13} /> Prüfbericht erstellen …
      </button>
    ) : null;
    return (
      <>
        <div className="pl-angaben">
          <span>
            Verantwortlich: <b>{info?.roleName || step.roleName || '–'}</b>
          </span>
          <span>
            Person: <b>{person}</b>
          </span>
          <span>
            Seite: <SeiteBadge seite={seite} />
          </span>
          <span>
            Frist: <b>{ersterMitEingangSoll ? 'Eingang laut Eintrag' : tageText(step.fristTage)}</b>
          </span>
          <span className={kuenftig ? 'pl-voraussichtlich' : ''}>
            Soll: {kuenftig ? 'voraussichtlich ' : ''}
            <b>{formatDate(entfaellt ? sollNachAbbruch(step) : step.sollDatum)}</b>
            {step.sollManuell ? (step.sollGrund ? ` (von Hand: ${step.sollGrund})` : ' (von Hand)') : ''}
          </span>
          {sollHinweis ? <span className="pl-soll-warnung">{sollHinweis}</span> : null}
          {erledigt || step.istDatum ? (
            <span>
              Ist: <b>{formatDate(step.istDatum)}</b>
            </span>
          ) : null}
          {verzugJetzt > 0 ? (
            <span className="pl-verzug">Verzug: {tageText(verzugJetzt)}</span>
          ) : null}
          {abweichung > 0 ? (
            <span className="pl-verzug">{tageText(abweichung)} nach dem Soll</span>
          ) : abweichung < 0 ? (
            <span className="pl-frueher">{tageText(-abweichung)} vor dem Soll</span>
          ) : null}
          {step.nachweisNummer ? (
            <span>
              {NACHWEIS_LABEL[step.nachweis]} <b>{step.nachweisNummer}</b>
              {step.nachweis === 'freigabe' && step.freigabeDatum ? (
                <>
                  {' '}
                  vom <b>{formatDate(step.freigabeDatum)}</b>
                </>
              ) : null}
            </span>
          ) : step.nachweis !== 'keine' && !erledigt ? (
            <span className="tertiary">{NACHWEIS_LABEL[step.nachweis]} wird beim Erledigen erfasst</span>
          ) : null}
          {step.pruefberichtErstellt ? (
            <span>
              Prüfbericht erstellt am: <b>{formatDate(step.pruefberichtErstellt)}</b>
            </span>
          ) : null}
        </div>

        {step.typ === 'entscheidung' && step.antworten.length > 0 ? (
          <div className="row wrap" style={{ gap: 6 }}>
            <span className="small muted">Antwort:</span>
            {step.antworten.map((a) => {
              const gewaehlt = massgeblicheAntwort(step)?.id === a.id;
              const gesetzt = step.gewaehlteAntwortId === a.id;
              return (
                <button
                  key={a.id}
                  type="button"
                  className={`antwort-chip ${gewaehlt ? 'gewaehlt' : ''}`}
                  onClick={() => waehleAntwort(step, a.id)}
                  disabled={!dauerhaftOffen}
                  aria-pressed={gewaehlt}
                  title={antwortWeg(run.steps, step.id, a)}
                >
                  {a.text}
                  {gesetzt ? <Icon name="check" size={12} /> : null}
                </button>
              );
            })}
            {dauerhaftOffen && !step.gewaehlteAntwortId ? (
              <span className="small tertiary">(Vorschau: erste Möglichkeit)</span>
            ) : null}
          </div>
        ) : null}

        {step.bemerkung ? <p className="small tertiary">{step.bemerkung}</p> : null}

        {erinnerungen.length > 0 ? (
          <div className="pl-liste">
            {erinnerungen.length > 3 ? <span>… {erinnerungen.length - 3} frühere E-Mails</span> : null}
            {erinnerungen.slice(-3).map((e, i) => (
              <span key={`${e.zeitpunkt}-${i}`}>{erinnerungText(e)}</span>
            ))}
          </div>
        ) : null}

        {historie.length > 0 ? (
          <>
            <button type="button" className="pl-link" onClick={() => durchlaeufeKlappen(step.id)}>
              {historieOffen ? 'Frühere Durchläufe ausblenden' : `Frühere Durchläufe (${historie.length})`}
            </button>
            {historieOffen ? <FruehereDurchlaeufe step={step} rahmen={rahmen} /> : null}
          </>
        ) : null}

        {dauerhaftOffen ? (
          <div className="step-actions">
            <button
              type="button"
              className="btn btn-sm btn-primary"
              data-schritt-aktion=""
              onClick={(e) => abschliessen(step, 'erledigt', e)}
              onKeyDown={ohneTastenwiederholung}
            >
              <Icon name="check" size={13} />{' '}
              {step.typ === 'entscheidung' && massgeblicheAntwort(step)
                ? `Erledigt mit „${massgeblicheAntwort(step)!.text}“`
                : 'Erledigt'}
            </button>
            <label className="pl-ist-feld" title="Tag der Erledigung – höchstens heute">
              <span>Ist</span>
              <TextInput
                type="date"
                value={istWahl[step.id] ?? today()}
                max={today()}
                onChange={(ist) => setIstWahl((alt) => ({ ...alt, [step.id]: ist }))}
              />
            </label>
            {step.eingangIst && (istWahl[step.id] ?? today()) < step.eingangIst ? (
              <span className="pl-ist-warnung">vor dem Eingang ({formatDate(step.eingangIst)})</span>
            ) : null}
            <button
              type="button"
              className="btn btn-sm"
              data-schritt-aktion=""
              onClick={(e) => abschliessen(step, 'uebersprungen', e)}
              onKeyDown={ohneTastenwiederholung}
            >
              Überspringen
            </button>
            {/* Keine Erinnerung an sich selbst; am eigenen Versandschritt die Versandmail */}
            {eigenerVersandschritt(data.contacts, run, step) ? (
              <button
                type="button"
                className="btn btn-sm btn-outline"
                onClick={() => setVersandOffen(true)}
                title="Versandmail an die danach Zuständigen"
              >
                <Icon name="mail" size={13} /> Versandmail …
              </button>
            ) : !anEigenePerson(data.contacts, step.contactId, step.roleName) ? (
              <button
                type="button"
                className="btn btn-sm btn-outline"
                onClick={() => setMailStepId(step.id)}
                title="Vorbereitete E-Mail an die zuständige Person"
              >
                <Icon name="mail" size={13} /> Erinnern
              </button>
            ) : null}
            {berichtKnopf}
          </div>
        ) : imVerlauf && erledigt && istAktuellerLauf(run) ? (
          <div className="step-actions">
            <button type="button" className="btn btn-sm" onClick={() => setWiederOeffnenId(step.id)}>
              Wieder öffnen …
            </button>
            {berichtKnopf}
          </div>
        ) : null}
      </>
    );
  };

  const zeile = (step: RunStep, mitLinie: boolean, imVerlauf = true) => {
    const istAktiv = anstehend.has(step.id);
    const ampel = ampelFuerSchritt(step, vorlauf, istAktiv);
    const erledigt = istErledigt(step);
    const uebersprungen = step.status === 'uebersprungen';
    const entfaellt = !erledigt && run.status === 'abgebrochen';
    const festesSoll = entfaellt ? sollNachAbbruch(step) : null;
    // Eingeklappt: Ist bzw. „Übersprungen am …“, an der formalen Prüfung der Tag des Prüfberichts
    const kurzInfo = erledigt
      ? [
          uebersprungen
            ? step.istDatum
              ? `Übersprungen am ${formatDate(step.istDatum)}`
              : 'Übersprungen'
            : `Ist ${formatDate(step.istDatum)}`,
          step.pruefberichtErstellt ? `Prüfbericht erstellt am ${formatDate(step.pruefberichtErstellt)}` : '',
        ]
          .filter(Boolean)
          .join(' · ')
      : imVerlauf && entfaellt
        ? [festesSoll ? `Soll ${formatDate(festesSoll)}` : '', ENTFAELLT_ABGEBROCHEN].filter(Boolean).join(' · ')
        : imVerlauf && step.sollDatum
          ? `Soll voraussichtlich ${formatDate(step.sollDatum)}`
          : (step.historie ?? []).length > 0
            ? `${step.historie.length} frühere${step.historie.length === 1 ? 'r' : ''} Durchl${step.historie.length === 1 ? 'auf' : 'äufe'}`
            : step.pruefberichtErstellt
              ? `Prüfbericht erstellt am ${formatDate(step.pruefberichtErstellt)}`
              : '';
    // Anstehende Schritte sind stets offen; erledigte und künftige bleiben auf
    // Titel und Nummer reduziert und lassen sich per Klick aufklappen.
    const dauerhaftOffen = istAktiv && !beendet;
    const details = dauerhaftOffen || aufgeklappt.includes(step.id);
    const nr = nummer.get(step.id);
    return (
      <div
        className={`step-row mit-aktion ${dauerhaftOffen ? 'aktiv' : ''} ${details ? '' : 'kompakt'}`}
        key={step.id}
      >
        <div className="step-marker">
          {/* Übersprungen: neutrales graues Symbol statt des grünen Hakens */}
          <div
            className={`step-num ${
              uebersprungen
                ? 'uebersprungen'
                : ampel === 'erledigt'
                  ? 'done'
                  : ampel === 'ueberfaellig'
                    ? 'late'
                    : istAktiv
                      ? 'current'
                      : ''
            }`}
            title={uebersprungen ? 'Übersprungen' : undefined}
          >
            {uebersprungen ? (
              <Icon name="uebersprungen" size={13} strokeWidth={2.2} />
            ) : erledigt ? (
              <Icon name="check" size={12} strokeWidth={2.4} />
            ) : (
              (nr ?? '·')
            )}
          </div>
          {mitLinie ? <div className="step-line" /> : null}
        </div>

        <div className="step-body">
          <div className="step-title">
            {dauerhaftOffen ? (
              <strong>{step.name}</strong>
            ) : (
              <button
                type="button"
                className={`step-aufklappen ${details ? 'offen' : ''}`}
                onClick={() => klappen(step.id)}
                title={details ? 'Details ausblenden' : 'Details anzeigen'}
              >
                <strong>{step.name}</strong>
                <span className="chev">
                  <Icon name="chevron" size={13} />
                </span>
              </button>
            )}
            {details ? (
              <>
                <StepTypBadge typ={step.typ} />
                {uebersprungen ? (
                  <Badge>Übersprungen</Badge>
                ) : entfaellt ? (
                  <Badge>{ENTFAELLT_ABGEBROCHEN}</Badge>
                ) : (
                  <AmpelBadge ampel={ampel} />
                )}
                {step.abweichung ? <Badge ton="orange">Abweichung</Badge> : null}
                {(step.durchlauf ?? 1) > 1 ? <Badge ton="purple">{step.durchlauf}. Durchlauf</Badge> : null}
              </>
            ) : (
              <>
                <span className="small tertiary">{kurzInfo}</span>
                {!entfaellt && sollVorEingangText(step) ? (
                  <span className="pl-soll-warnung">{sollVorEingangText(step)}</span>
                ) : null}
              </>
            )}
          </div>
          {details ? schrittDetails(step, istAktiv, imVerlauf) : null}
        </div>

        {!beendet ? (
          <button
            type="button"
            className="btn-icon step-anpassen"
            title="Schritt anpassen"
            aria-label="Schritt anpassen"
            onClick={() => setBearbeitenId(step.id)}
          >
            <Icon name="bearbeiten" size={15} />
          </button>
        ) : null}
      </div>
    );
  };

  /* ---------------- Paralleler Block ---------------- */

  const blockAnsicht = (a: Extract<Abschnitt<RunStep>, { art: 'parallel' }>) => {
    const name = (id: ID | null) => (id ? (run.steps.find((s) => s.id === id)?.name ?? '?') : '');
    const durchgang = a.zweige.flatMap((z) => z.schritte)[0]?.blockDurchgang ?? 1;
    return (
      <div className="pl-block" key={`${a.block}-${durchgang}`}>
        <div className="pl-block-kopf">
          <strong>{blockTitel(a.name, a.zweige.length)}</strong>
          {durchgang > 1 ? <Badge ton="purple">{durchgang}. Durchgang</Badge> : null}
          <span>Die Zweige laufen gleichzeitig.</span>
        </div>
        <div className="pl-zweige">
          {a.zweige.map((z) => {
            const fertig = z.schritte.filter(istErledigt).length;
            return (
              <div className="pl-zweig" key={z.zweig}>
                <div className="pl-zweig-kopf">
                  <span title={z.name ? `Zweig ${z.zweig + 1}` : undefined}>{zweigTitel(z.name, z.zweig)}</span>
                  <span>
                    {fertig} von {z.schritte.length} erledigt
                  </span>
                </div>
                {z.schritte.length === 0 ? <div className="pl-zweig-leer">Keine Schritte in diesem Zweig.</div> : null}
                {z.schritte.map((s, i) => zeile(s, i < z.schritte.length - 1))}
                {z.rueckSprungZu ? (
                  <div className="pl-hinweis schleife">
                    ↺ Rücksprung im Zweig zu „{z.rueckSprungZu.name}“ – ist der Zweig bis hier erledigt, beginnt dort ein
                    weiterer Durchlauf.
                  </div>
                ) : null}
                {z.abgeschnitten ? (
                  <div className="pl-hinweis">
                    Der Block wird über einen anderen Zweig verlassen – hier wird Laufendes noch erledigt, Neues beginnt
                    nicht mehr.
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
        {a.ausstiegVon && a.ausstiegNach ? (
          <div className="pl-hinweis ausstieg">
            Der Block wird über „{name(a.ausstiegVon)}“ verlassen – nach diesem Schritt geht es bei „
            {name(a.ausstiegNach)}“ weiter.
            {a.ausstiegWirksam ? ' Die übrigen Zweige beginnen nichts Neues mehr.' : ''}
          </div>
        ) : null}
        <div className="pl-block-fuss">Weiter, wenn alle Zweige erledigt sind.</div>
      </div>
    );
  };

  /* ---------------- Kopf ---------------- */

  const gv = nw.gesamtverzug;
  const anzeigeIndex = istAktuellerLauf(run) ? doc?.index : run.index;
  // Die Bemerkung des Eintrags (der Export führt sie nicht); geändert wird sie im Eintragsdialog
  const bemerkung = (doc?.bemerkung ?? '').trim();
  const ende =
    run.status === 'abgebrochen'
      ? { label: 'Abgebrochen am', wert: formatDate(run.abbruchDatum) }
      : run.status === 'abgeschlossen'
        ? { label: 'Abgeschlossen am', wert: formatDate(nw.ende) }
        : { label: 'Ende voraussichtlich', wert: nw.ende ? formatDate(nw.ende) : '–' };
  // Das Ende ist frühestens der Eingang des letzten Schritts (domain/nachweis.ts). Liegt dessen Ist davor, steht es
  // dabei – nur, wenn kein anderer letzter Schritt (paralleler Zweig) sein Ist am Ende hat: Dann erklärt sich das
  // Datum. Das Ist eines Vorgängers erklärt es nicht
  const amEnde = nw.ausfuehrungen.filter((a) => a.istVorEingang && a.eingang === nw.ende).at(-1);
  const endeZusatz =
    run.status === 'abgeschlossen' && amEnde && !verlauf.schritte.some((s) => verlauf.schluss.includes(s.id) && s.istDatum === nw.ende)
      ? ` · „${amEnde.name}“ Ist ${formatDate(amEnde.ist)}`
      : '';
  // Freigabe getrennt vom Ende – das Ende schließt Genehmigung und Versand ein. Ohne
  // Freigabe sagt die Unterzeile, ob der Workflow keinen Schritt mit Freigabe-Nr. hat
  // oder der Lauf ihn nicht erreicht (Prognose) bzw. nicht erledigt hat (beendet).
  const freigabe = freigabeVon(run, nw);
  const freigabeKennzahl = freigabe
    ? {
        label: freigabe.erteilt ? 'Freigabe erteilt am' : 'Freigabe voraussichtlich',
        wert: formatDate(freigabe.datum),
        // Freigabedatum von Hand: das Ist des Schritts dazu
        sub: `„${freigabe.name}“${freigabe.datum !== freigabe.ist ? ` · Ist ${formatDate(freigabe.ist)}` : ''}`,
      }
    : {
        label: run.status === 'laufend' ? 'Freigabe voraussichtlich' : 'Freigabe',
        wert: '–',
        sub: !hatFreigabeschritt(run)
          ? 'kein Schritt mit Freigabe-Nr.'
          : run.status === 'laufend'
            ? 'laut Prognose nicht erreicht'
            : 'nicht erteilt',
      };
  // Außerhalb des Verlaufs: schon durchlaufene (vor einem Rücksprung) und nie durchlaufene getrennt
  const abseitsMitVergangenheit = abseits.filter((s) => (s.historie ?? []).length > 0 || istBegonnen(s));
  const abseitsUebrige = abseits.filter((s) => !abseitsMitVergangenheit.includes(s));

  return (
    <div className="stack">
      <div className="row-between wrap">
        <button type="button" className="btn btn-ghost" onClick={onZurueck} title={zurueckTitel}>
          <Icon name="zurueck" size={14} /> Zurück
        </button>
        <div className="row wrap">
          {doc ? (
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => setEintragOffen(true)}
              title="Stammdaten des Eintrags bearbeiten – derselbe Dialog wie in der Planliste"
            >
              <Icon name="bearbeiten" size={14} /> Eintrag bearbeiten …
            </button>
          ) : null}
          {indexAenderbar ? (
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => setNeuerIndex(true)}
              title={
                run.status === 'laufend'
                  ? 'Für den geänderten Stand beginnt ein neuer Planlauf – dieser wird abgebrochen'
                  : 'Planänderung: Für den geänderten Stand beginnt ein neuer Planlauf – dieser bleibt abgeschlossen'
              }
            >
              {worte.neu} …
            </button>
          ) : null}
          {run.status === 'laufend' ? (
            <>
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => setNeustart('neu')}
                title="Anderen Workflow wählen und den Planlauf von vorn beginnen"
              >
                Workflow ändern …
              </button>
              <button type="button" className="btn btn-outline" onClick={() => setAbbrechen(true)}>
                Planlauf abbrechen
              </button>
            </>
          ) : null}
          <button type="button" className="btn btn-danger" onClick={() => setLaufLoeschen(true)}>
            <Icon name="loeschen" size={14} /> Lauf löschen
          </button>
        </div>
      </div>

      {run.status === 'abgebrochen' && run.abbruchArt === 'aufgeteilt' ? (
        <Callout>
          <strong>
            In Einzelläufe der Pläne aufgeteilt{run.abbruchDatum ? ` am ${formatDate(run.abbruchDatum)}` : ''}.
          </strong>
          <div>Jeder Plan des Verzeichnisses führt den Planlauf seither mit dem übernommenen Stand selbst fort.</div>
        </Callout>
      ) : run.status === 'abgebrochen' && run.abbruchArt === 'neu_gestartet' ? (
        <Callout>
          <div className="row-between wrap" style={{ gap: 10 }}>
            <span>
              <strong>
                Mit geändertem Workflow neu gestartet{run.abbruchDatum ? ` am ${formatDate(run.abbruchDatum)}` : ''}.
              </strong>
              <div>{run.abbruchGrund}</div>
            </span>
            {nachfolger ? (
              <button type="button" className="btn btn-sm btn-outline" onClick={() => oeffneLauf?.(nachfolger.id)}>
                Aktuellen Planlauf öffnen
              </button>
            ) : null}
          </div>
        </Callout>
      ) : run.status === 'abgebrochen' && run.abbruchArt === 'gebuendelt' ? (
        <Callout>
          <strong>
            Wieder im Planlauf des Verzeichnisses gebündelt
            {run.abbruchDatum ? ` am ${formatDate(run.abbruchDatum)}` : ''}.
          </strong>
          <div>Der Plan läuft seither im gebündelten Lauf seines Verzeichnisses mit.</div>
        </Callout>
      ) : run.status === 'abgebrochen' ? (
        <Callout ton="error" icon="!">
          <div className="row-between wrap" style={{ gap: 10 }}>
            <span>
              <strong>
                Planlauf abgebrochen{run.abbruchDatum ? ` am ${formatDate(run.abbruchDatum)}` : ''}
                {run.abbruchArt === 'neuer_index' && run.abbruchNeuerIndex
                  ? ` – ersetzt durch ${worte.label} ${run.abbruchNeuerIndex}`
                  : ''}
                .
              </strong>
              <div>{run.abbruchGrund || 'Ohne Begründung.'}</div>
            </span>
            {nachfolger ? (
              <button type="button" className="btn btn-sm btn-outline" onClick={() => oeffneLauf?.(nachfolger.id)}>
                Aktuellen Planlauf öffnen
              </button>
            ) : null}
          </div>
        </Callout>
      ) : run.ersetztDurch ? (
        <Callout icon="i">
          <div className="row-between wrap" style={{ gap: 10 }}>
            <span>
              <strong>
                Ersetzt durch {worte.label} {run.ersetztDurch.index || '–'} am {formatDate(run.ersetztDurch.datum)}{' '}
                (Planänderung).
              </strong>
              <div>
                Der Planlauf bleibt mit seinem Ist abgeschlossen und zum Nachschlagen erhalten.
                {run.ersetztDurch.grund ? ` Anlass: ${run.ersetztDurch.grund}` : ''}
              </div>
            </span>
            {nachfolger ? (
              <button type="button" className="btn btn-sm btn-outline" onClick={() => oeffneLauf?.(nachfolger.id)}>
                Aktuellen Planlauf öffnen
              </button>
            ) : null}
          </div>
        </Callout>
      ) : null}

      <Card>
        <CardHeader
          /* Ein abgelöster bzw. abgebrochener Lauf nennt seinen eigenen Index – der Eintrag führt schon den neuen */
          titel={
            doc
              ? `${doc.nummer} · ${doc.titel}${anzeigeIndex ? ` (${INDEX_LABEL[doc.kind]} ${anzeigeIndex})` : ''}`
              : run.name
          }
          sub={`${doc ? '' : 'ohne Plan · '}Start: ${formatDate(run.start)} · Workflow: ${laufWorkflowName(run, data.templates)}`}
          actions={<RunStatusBadge status={run.status} />}
        />
        <div className="pl-kennzahlen">
          <Kennzahl
            label="Fortschritt"
            wert={`${fortschrittWert} %`}
            sub={`${erledigtImVerlauf} von ${verlauf.schritte.length} Schritten im Verlauf erledigt`}
          >
            <Progress wert={fortschrittWert} />
          </Kennzahl>
          <Kennzahl label={freigabeKennzahl.label} wert={freigabeKennzahl.wert} sub={freigabeKennzahl.sub} />
          <Kennzahl
            label={ende.label}
            wert={ende.wert}
            sub={
              (nw.basisEnde
                ? `geplant ${formatDate(nw.basisEnde)}`
                : run.basis
                  ? 'geplantes Ende nicht berechenbar'
                  : 'ohne Basisplan') + endeZusatz
            }
          />
          <Kennzahl
            label="Verzug gegenüber Basis"
            wert={basisVerzugText(gv)}
            ton={gv === null ? '' : gv > 0 ? 'rot' : 'gruen'}
            title="Zum Terminnachweis"
            onClick={() => zuAbschnitt(document.getElementById(KARTE_TERMINNACHWEIS))}
            sub={
              ueberfaellig
                ? `„${ueberfaellig.step.name}“ ${tageText(ueberfaellig.tage)} überfällig`
                : run.status === 'laufend' && nw.endeIstPrognose
                  ? 'nach Prognose'
                  : undefined
            }
          />
        </div>
        {abweichend || run.bemerkung || bemerkung || vorherige.length > 0 || veraltet ? (
          <div className="card-pad" style={{ borderTop: '1px solid var(--separator)' }}>
            {veraltet && vorlage ? (
              <Callout icon="i">
                <div className="row-between wrap" style={{ gap: 10 }}>
                  <span>
                    Der Workflow „{workflowName(vorlage)}“ wurde seit dem Start dieses Planlaufs geändert – der Lauf folgt noch
                    der früheren Fassung.
                    <GeaendertListe texte={workflowGeaendert} />
                  </span>
                  <button type="button" className="btn btn-sm btn-outline" onClick={() => setNeustart('umstellen')}>
                    Auf aktuelle Fassung umstellen …
                  </button>
                </div>
              </Callout>
            ) : null}
            {abweichend ? (
              <div className={veraltet ? 'mt-2.5' : undefined}>
                <Callout ton="warn" icon="!">
                  {abweichend}. Änderungen wirken nur in diesem Planlauf.
                </Callout>
              </div>
            ) : null}
            {bemerkung ? (
              <div className="mt-2.5 first:mt-0">
                <div className="text-[12.5px] text-gedaempft">Bemerkung</div>
                <div className="whitespace-pre-wrap [overflow-wrap:anywhere]">{bemerkung}</div>
              </div>
            ) : null}
            {run.bemerkung ? <p className="small muted" style={{ marginTop: 10 }}>{run.bemerkung}</p> : null}
            {vorherige.length > 0 ? (
              <div className="row wrap" style={{ gap: 6, marginTop: 10 }}>
                <span className="small muted">Frühere Läufe vor dem Neustart:</span>
                {vorherige.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    className="btn btn-sm btn-ghost"
                    onClick={() => oeffneLauf?.(r.id)}
                    title="Bisherigen Lauf zum Nachschlagen öffnen"
                  >
                    Workflow „{laufWorkflowName(r, data.templates)}“{r.abbruchDatum ? ` · bis ${formatDate(r.abbruchDatum)}` : ''}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}
      </Card>

      {doc ? (
        <IndexStaende runs={data.runs} doc={doc} offenerLauf={run.id} oeffneLauf={(id) => oeffneLauf?.(id)} alsKarte />
      ) : null}

      {plaene.length > 0 && doc ? (
        <Card>
          <CardHeader
            titel="Pläne dieses Verzeichnisses"
            sub={`${plaeneHeute ? 'Heute ' : ''}${
              verzeichnisGebuendelt(doc)
                ? `${plaene.length} ${plaene.length === 1 ? 'Plan' : 'Pläne'} · ${mitlaufend.length} ${
                    plaeneHeute && !verzeichnisLaeuft
                      ? 'ohne aktuellen Planlauf'
                      : `${mitlaufend.length === 1 ? 'läuft' : 'laufen'} ${plaeneHeute ? 'im aktuellen' : 'in diesem'} Planlauf mit`
                  } · ${plaene.length - mitlaufend.length - nichtGestartet} mit eigenem Lauf`
                : `${plaene.length} ${plaene.length === 1 ? 'Plan' : 'Pläne'} · jeder mit eigenem Planlauf`
            }${nichtGestartet > 0 ? ` · ${nichtGestartet} nicht gestartet` : ''}`}
            actions={
              <span className="row" style={{ gap: 6 }}>
                {buendelbar > 0 ? (
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() => setNachtrag({ art: 'buendeln' })}
                  >
                    Pläne wieder bündeln …
                  </button>
                ) : null}
                {nachtraeglich && ohneEigenenLauf.length > 0 ? (
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() => setNachtrag({ art: 'aufteilen' })}
                  >
                    Alle Pläne einzeln weiterführen …
                  </button>
                ) : null}
                <button type="button" className="btn btn-sm" onClick={() => setPlaeneOffen((o) => !o)}>
                  {plaeneOffen ? 'Ausblenden' : 'Anzeigen'}
                </button>
              </span>
            }
          />
          {plaeneOffen && ausgabeVermerk ? (
            <p className="card-pad small muted [overflow-wrap:anywhere]">{ausgabeVermerk}.</p>
          ) : null}
          {plaeneOffen
            ? plaene.map((plan) => {
                const eigener = eigenerLaufVon(plan.id);
                return (
                  <div className="list-row" key={plan.id}>
                    <DocKindIcon kind="plan" />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <span className="num">
                        {plan.nummer}
                        {plaeneHeute
                          ? ` · ${indexHeute(plan)}`
                          : plan.index
                            ? ` · ${INDEX_LABEL.plan} ${plan.index}`
                            : ''}
                      </span>
                      <div>
                        <strong>{plan.titel}</strong>
                      </div>
                    </div>
                    {eigener ? (
                      <>
                        <RunStatusBadge status={eigener.status} />
                        <button
                          type="button"
                          className="btn btn-sm btn-outline"
                          onClick={() => oeffneLauf?.(eigener.id)}
                        >
                          Planlauf öffnen
                        </button>
                      </>
                    ) : hatEigenenPlanlauf(plan, data.documents) ? (
                      <span className="small tertiary">nicht gestartet</span>
                    ) : (
                      <>
                        <span className="small tertiary">
                          {plaeneHeute ? mitlaufHeute(verzeichnisLaeuft) : 'läuft mit'}
                        </span>
                        {nachtraeglich ? (
                          <button
                            type="button"
                            className="btn btn-sm btn-outline"
                            onClick={() => setNachtrag({ art: 'herausloesen', plan })}
                          >
                            Herauslösen …
                          </button>
                        ) : null}
                      </>
                    )}
                  </div>
                );
              })
            : null}
        </Card>
      ) : null}

      {/* data-fokus-liste: Nach dem Erledigen geht der Fokus an den Knopf des nun anstehenden Schritts */}
      <Card data-fokus-liste="">
        <CardHeader
          titel="Prozessschritte"
          sub={
            // Abgeschlossen fehlen die Stifte „Schritt anpassen“ – berichtigt wird über den letzten Schritt
            run.status === 'abgeschlossen' && istAktuellerLauf(run)
              ? 'Ist oder Freigabe-Nr. berichtigen: den letzten Schritt aufklappen und über „Wieder öffnen …“ als Korrektur öffnen, den betroffenen Schritt mit „Schritt anpassen“ (Stift) ändern und den letzten mit seinem Ist wieder erledigen.'
              : 'Die Frist zählt ab dem Ist des vorherigen Schritts.'
          }
          actions={
            !beendet ? (
              <button type="button" className="btn btn-outline btn-sm" onClick={() => setNeuerSchritt(true)}>
                <Icon name="plus" size={13} /> Schritt einfügen
              </button>
            ) : null
          }
        />
        {verlauf.abschnitte.map((a, k) =>
          a.art === 'schritt'
            ? zeile(a.step, k < verlauf.abschnitte.length - 1 || Boolean(verlauf.rueckSprungZu))
            : blockAnsicht(a),
        )}

        {verlauf.rueckSprungZu ? (
          <div className="step-row">
            <div className="step-marker">
              <div className="step-num" title="Rücksprung">
                <Icon name="schleife" size={12} />
              </div>
            </div>
            <div className="step-body">
              <div className="step-title">
                <strong>Rücksprung zu „{verlauf.rueckSprungZu.name}“</strong>
                <Badge ton="purple">Schleife</Badge>
              </div>
              <p className="small muted">
                Der Ablauf führt hier zurück. Sobald der Schritt davor erledigt wird, beginnt ab diesem Schritt
                ein weiterer Durchlauf.
              </p>
            </div>
          </div>
        ) : null}

        {abseitsMitVergangenheit.length > 0 ? (
          <div className="pl-abseits">
            <div className="small muted">Früher durchlaufen (vor dem Rücksprung):</div>
            <div>{abseitsMitVergangenheit.map((s) => zeile(s, false, false))}</div>
          </div>
        ) : null}
        {abseitsUebrige.length > 0 ? (
          <div className="pl-abseits">
            <div className="small muted">
              Nicht im aktuellen Verlauf – werden bei anderer Entscheidung durchlaufen:
            </div>
            <div className="row wrap" style={{ gap: 6 }}>
              {abseitsUebrige.map((s) => (
                <span key={s.id} className="badge">
                  {s.name}
                  {s.roleName ? ` · ${s.roleName}` : ''}
                </span>
              ))}
            </div>
          </div>
        ) : null}
      </Card>

      <TerminnachweisKarte project={project} run={run} doc={doc} nw={nw} kontakte={kontakte} />

      <ProtokollKarte run={run} />

      {mailStepId && run.steps.some((s) => s.id === mailStepId) ? (
        <EmailDialog project={project} runId={run.id} stepId={mailStepId} onClose={() => setMailStepId(null)} />
      ) : null}
      {versandOffen ? <SammelErinnern art="versand" runIds={[run.id]} onClose={() => setVersandOffen(false)} /> : null}

      {bearbeitenId && run.steps.some((s) => s.id === bearbeitenId) ? (
        <SchrittDialog
          key={bearbeitenId}
          project={project}
          run={run}
          stepId={bearbeitenId}
          verlauf={verlauf}
          nummer={nummer}
          nw={nw}
          onClose={() => setBearbeitenId(null)}
        />
      ) : null}

      {neuerSchritt ? (
        <SchrittDialog
          project={project}
          run={run}
          verlauf={verlauf}
          nummer={nummer}
          nw={nw}
          onClose={() => setNeuerSchritt(false)}
        />
      ) : null}

      {wiederOeffnenId && run.steps.some((s) => s.id === wiederOeffnenId) ? (
        <WiederOeffnenDialog run={run} stepId={wiederOeffnenId} onClose={() => setWiederOeffnenId(null)} />
      ) : null}

      {nachweisDialog}

      {berichtStepId && run.steps.some((s) => s.id === berichtStepId) ? (
        <PruefberichtDialog
          run={run}
          step={run.steps.find((s) => s.id === berichtStepId)!}
          onClose={() => setBerichtStepId(null)}
        />
      ) : null}

      {nachtrag?.art === 'herausloesen' ? (
        <ConfirmDialog
          titel="Plan herauslösen?"
          text={`„${nachtrag.plan.titel}“ erhält einen eigenen Planlauf und übernimmt dazu den Stand dieses Laufs – erledigte Schritte bleiben erledigt. Dieser Lauf geht für die übrigen Pläne weiter.`}
          bestaetigenLabel="Herauslösen"
          onConfirm={() => {
            if (planHerausloesen(nachtrag.plan.id)) toast('Plan herausgelöst – er läuft jetzt einzeln weiter.');
          }}
          onClose={() => setNachtrag(null)}
        />
      ) : null}

      {nachtrag?.art === 'buendeln' && doc ? (
        <BuendelnDialog
          verzeichnis={doc}
          onClose={() => setNachtrag(null)}
          onGebuendelt={(runId) => {
            setPlaeneOffen(true);
            // Ist ein neuer Verzeichnislauf entstanden, dorthin wechseln
            if (runId !== run.id) oeffneLauf?.(runId);
          }}
        />
      ) : null}

      {nachtrag?.art === 'aufteilen' ? (
        <ConfirmDialog
          titel="Alle Pläne einzeln weiterführen?"
          text={`${ohneEigenenLauf.length === 1 ? 'Ein Plan erhält' : `${ohneEigenenLauf.length} Pläne erhalten`} einen eigenen Planlauf mit dem Stand dieses Laufs. Dieser gebündelte Lauf endet, das Verzeichnis ordnet die Pläne danach nur noch.`}
          bestaetigenLabel="Einzeln weiterführen"
          onConfirm={() => {
            const anzahl = verzeichnisAufteilen(run.documentId);
            toast(
              anzahl === 1 ? 'Ein Plan läuft jetzt einzeln weiter.' : `${anzahl} Pläne laufen jetzt einzeln weiter.`,
            );
            setPlaeneOffen(true);
          }}
          onClose={() => setNachtrag(null)}
        />
      ) : null}

      {neustart ? (
        <NeustartDialog
          project={project}
          run={run}
          doc={doc}
          umstellen={neustart === 'umstellen'}
          onClose={() => setNeustart(null)}
          onNeuGestartet={(id) => oeffneLauf?.(id)}
        />
      ) : null}

      {abbrechen ? (
        <AbbruchDialog run={run} doc={doc} onClose={() => setAbbrechen(false)} onNeuerLauf={(id) => oeffneLauf?.(id)} />
      ) : null}

      {neuerIndex && doc && indexAenderbar ? (
        <NeuerIndexDialog
          run={run}
          doc={doc}
          onClose={() => setNeuerIndex(false)}
          onNeuerLauf={(id) => oeffneLauf?.(id)}
        />
      ) : null}

      {eintragOffen && doc ? (
        <PlanDialog
          project={project}
          doc={doc}
          onClose={() => setEintragOffen(false)}
          oeffneLauf={(id) => oeffneLauf?.(id)}
          offenerLauf={run.id}
          onGeloescht={onZurueck}
        />
      ) : null}

      {laufLoeschen ? (
        <LaufLoeschenDialog
          run={run}
          onClose={() => setLaufLoeschen(false)}
          onGeloescht={onZurueck}
          onAbbrechenStatt={() => setAbbrechen(true)}
        />
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------------------ */

/** Frühere Durchläufe eines Schritts (Historie), neueste zuerst. */
function FruehereDurchlaeufe({ step, rahmen }: { step: RunStep; rahmen: Zeitrahmen }) {
  return (
    <div className="pl-durchlaeufe">
      {[...(step.historie ?? [])].reverse().map((h, i) => {
        const erinnerungen = (step.erinnerungen ?? []).filter((e) => e.durchlauf === h.durchlauf);
        const abw = h.soll && h.ist ? abweichungVomSoll(h.soll, h.ist, h.vorSollFest, rahmen) : 0;
        return (
          <div className="pl-durchlauf" key={`${h.durchlauf}-${i}`}>
            <div className="pl-durchlauf-titel">
              {h.durchlauf}. Durchlauf
              <Badge ton={h.status === 'erledigt' ? 'green' : ''}>{STEP_STATUS_LABEL[h.status]}</Badge>
              <span className="small muted" style={{ fontWeight: 400 }}>
                {h.grund === 'ruecksprung' ? 'beendet durch Rücksprung' : 'beendet durch Wieder öffnen'} am{' '}
                {zeitpunktText(h.beendetAm)}
              </span>
            </div>
            <div className="pl-angaben">
              {h.name !== step.name ? (
                <span>
                  als <b>{h.name}</b>
                </span>
              ) : null}
              <span>
                Person: <b>{h.kontaktName || '–'}</b>
                {h.roleName ? ` (${h.roleName})` : ''}
              </span>
              <span>
                Seite: <b>{h.seite ? SEITE_LABEL[h.seite] : 'Seite fehlt'}</b>
              </span>
              <span>
                Frist: <b>{tageText(h.fristTage)}</b>
              </span>
              <span>
                Soll: <b>{formatDate(h.soll)}</b>
                {h.sollManuell ? (h.sollGrund ? ` (von Hand: ${h.sollGrund})` : ' (von Hand)') : ''}
              </span>
              <span>
                Ist: <b>{formatDate(h.ist)}</b>
              </span>
              {abw > 0 ? (
                <span className="pl-verzug">{tageText(abw)} nach dem Soll</span>
              ) : null}
              {h.antwort ? (
                <span>
                  Antwort: <b>{h.antwort}</b>
                  {h.antwortNacharbeit ? ' (führt zu Nacharbeit)' : ''}
                </span>
              ) : null}
              {h.nachweisNummer ? (
                <span>
                  Nachweis: <b>{h.nachweisNummer}</b>
                  {h.freigabeDatum ? (
                    <>
                      {' '}
                      vom <b>{formatDate(h.freigabeDatum)}</b>
                    </>
                  ) : null}
                </span>
              ) : null}
              {h.pruefberichtErstellt ? (
                <span>
                  Prüfbericht erstellt am: <b>{formatDate(h.pruefberichtErstellt)}</b>
                </span>
              ) : null}
            </div>
            {h.bemerkung ? <span className="small tertiary">{h.bemerkung}</span> : null}
            {erinnerungen.map((e, k) => (
              <span className="small muted" key={`${e.zeitpunkt}-${k}`}>
                {erinnerungText(e)}
              </span>
            ))}
          </div>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------------ */

/**
 * Wieder öffnen mit Erklärung der beiden Fälle (abschluss.ts):
 * Korrektur – solange kein Nachfolger ein Ist hat oder nach einem Rücksprung
 * neu eingegangen ist; sonst erneute Bearbeitung mit einem weiteren Durchlauf ab
 * diesem Schritt. Der Hinweis nennt, was die Korrektur ausschließt.
 */
function WiederOeffnenDialog({ run, stepId, onClose }: { run: PlanRun; stepId: ID; onClose: () => void }) {
  const { wiederOeffnen } = useStore();
  const toast = useToast();
  const step = run.steps.find((s) => s.id === stepId);
  const moeglich: WiederOeffnenArt = step ? wiederOeffnenArt(run, step) : 'korrektur';
  const [modus, setModus] = useState<WiederOeffnenArt>(moeglich);
  const [eingang, setEingang] = useState(today());
  if (!step) return null;

  const verlauf = verlaufDerKette(run.steps);
  const folge = (folgeImVerlauf(verlauf, step.id) ?? []).filter((s) => s.id !== step.id);
  const mitIst = folge.filter((s) => s.istDatum);
  /** Nachfolger, deren Eingang aus einem Rücksprung oder einer erneuten Bearbeitung stammt – mit einer Korrektur ginge er verloren. */
  const neuEingegangen = folge.flatMap((s) => {
    const grund = wiedereingang(s, verlauf, run.steps);
    if (!grund) return [];
    const wie = grund === 'ruecksprung' ? `läuft nach einem Rücksprung im ${s.durchlauf}. Durchlauf` : 'wurde wieder geöffnet';
    return [`„${s.name}“ ${wie} und ging dafür am ${formatDate(s.eingangIst)} neu ein`];
  });
  const betroffen = folge.filter((s) => istBegonnen(s));
  const namen = (liste: RunStep[]) => liste.map((s) => `„${s.name}“`).join(', ');

  const bestaetigen = () => {
    if (modus === 'erneut' && !eingang) {
      toast('Bitte den Eingang des neuen Durchlaufs angeben.');
      return;
    }
    const ergebnis = wiederOeffnen(run.id, step.id, modus, modus === 'erneut' ? eingang : undefined);
    if (ergebnis?.art === 'aenderung') toast(ergebnis.meldung);
    onClose();
  };

  return (
    <Modal
      titel="Schritt wieder öffnen"
      sub={step.name}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Abbrechen
          </button>
          <button type="button" className="btn btn-primary" onClick={bestaetigen}>
            {modus === 'korrektur' ? 'Als Korrektur wieder öffnen' : 'Erneut bearbeiten'}
          </button>
        </>
      }
    >
      <div className="stack" style={{ gap: 14 }}>
        {moeglich === 'korrektur' ? (
          <Field label="Wie soll der Schritt wieder geöffnet werden?">
            <div className="stack" style={{ gap: 10 }}>
              <label className="checkbox" style={{ alignItems: 'flex-start' }}>
                <input type="radio" name="wiederoeffnen" checked={modus === 'korrektur'} onChange={() => setModus('korrektur')} />
                <span>
                  <strong>Korrektur</strong> – etwa nach einer Fehlbedienung: Das Ist-Datum wird entfernt, der Schritt
                  läuft wieder, die nachfolgenden Schritte warten erneut auf ihn. Es entsteht kein neuer Durchlauf.
                  Das geht, solange kein nachfolgender Schritt ein Ist-Datum hat und keiner nach einem Rücksprung neu
                  eingegangen ist.
                </span>
              </label>
              <label className="checkbox" style={{ alignItems: 'flex-start' }}>
                <input type="radio" name="wiederoeffnen" checked={modus === 'erneut'} onChange={() => setModus('erneut')} />
                <span>
                  <strong>Erneute Bearbeitung</strong> – der Schritt wird noch einmal bearbeitet: Ab hier beginnt ein
                  weiterer Durchlauf, der bisherige Stand bleibt unter „Frühere Durchläufe“ erhalten.
                </span>
              </label>
            </div>
          </Field>
        ) : mitIst.length === 0 ? (
          <Callout icon="i">
            <strong>Erneute Bearbeitung.</strong> Eine Korrektur ist nicht mehr möglich: {neuEingegangen.join(', ')};{' '}
            {neuEingegangen.length === 1 ? 'dieser Eingang ginge' : 'diese Eingänge gingen'} verloren. Ist nur das
            Ist-Datum falsch, ändern Sie es über „Schritt anpassen“. Sonst beginnt ab diesem Schritt ein weiterer
            Durchlauf; der bisherige Stand bleibt unter „Frühere Durchläufe“ erhalten.
          </Callout>
        ) : (
          <Callout icon="i">
            <strong>Erneute Bearbeitung.</strong> Eine Korrektur ist nicht mehr möglich, weil nachfolgende Schritte
            schon ein Ist-Datum haben ({namen(mitIst)}). Ab diesem Schritt beginnt deshalb ein weiterer Durchlauf; der
            bisherige Stand bleibt unter „Frühere Durchläufe“ erhalten.
          </Callout>
        )}
        {modus === 'erneut' ? (
          <>
            {betroffen.length > 0 ? (
              <p className="small muted" style={{ margin: 0 }}>
                Zurückgesetzt und neu durchlaufen werden außerdem: {namen(betroffen)}.
              </p>
            ) : null}
            <Field label="Eingang des neuen Durchlaufs" hint="Ab diesem Tag zählt die Frist des Schritts erneut.">
              <TextInput value={eingang} onChange={setEingang} type="date" />
            </Field>
          </>
        ) : null}
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */

/**
 * Workflow eines laufenden Planlaufs ändern: Workflow wählen, seine Schritte
 * für diesen Lauf anpassen und von vorn beginnen – auf Wunsch mit den bereits
 * erledigten Schritten (gleiche Bezeichnung und Funktion, siehe
 * erledigteUebernehmen). Der neue Lauf behält den Start des bisherigen; das
 * Feld „Eingang Soll“ ist mit dem des Eintrags vorbelegt und ändert ihn nur,
 * wenn man es selbst ändert. Der bisherige Lauf endet als „neu gestartet“ und
 * bleibt zum Nachschlagen erhalten. Die Kurzmeldung nennt, wer im neuen Lauf
 * offene Schritte hat, wo sich das ändert, und wie viele noch niemand hat
 * (`zustaendigkeitNachNeustart`). Vorab nennt der Dialog das bisherige und das
 * neue geplante Ende – der Verzug zählt danach gegen den neuen Basisplan – und
 * die Anpassungen des bisherigen Laufs, die der neue nicht mitbekommt
 * (`entfallendeAnpassungen`), samt den beim Anlegen entfernten Schritten, die
 * wieder im Ablauf stehen (`wiederkehrendeSchritte`).
 * Funktionen, die im Projekt umbenannt sind, stehen in Schritten und Grundlage
 * unter ihrem heutigen Namen (`vorlageMitProjektnamen`) – so behalten die Schritte
 * ihre Person und gelten nicht als Abweichung.
 */
function NeustartDialog({
  project,
  run,
  doc,
  umstellen,
  onClose,
  onNeuGestartet,
}: {
  project: Project;
  run: PlanRun;
  doc: PlanDocument | undefined;
  /** Auf die aktuelle Fassung desselben Workflows umstellen (erledigte Schritte übernehmen). */
  umstellen: boolean;
  onClose: () => void;
  onNeuGestartet: (runId: string) => void;
}) {
  const { data, planlaufNeuStarten } = useStore();
  const toast = useToast();
  const vorlagen = data.templates.filter((t) => t.projectId === null || t.projectId === project.id);
  const kontakte = data.contacts.filter((c) => c.projectId === project.id);
  const rollen = data.roles.filter((r) => r.projectId === project.id);
  const gewerk = doc?.gewerk ?? '';

  /** Der gewählte Workflow mit den heutigen Bezeichnungen der Funktionen im Projekt. */
  const grundlageVon = (id: string) => {
    const t = vorlagen.find((x) => x.id === id);
    return t ? vorlageMitProjektnamen(run, t, data.runs, rollen, gewerk) : undefined;
  };
  const anfang = vorlagen.find((t) => t.id === run.templateId) ?? vorlagen[0];
  const [templateId, setTemplateId] = useState(anfang?.id ?? '');
  const [steps, setSteps] = useState<ProcessTemplateStep[]>(() => vorlagenSchritte(grundlageVon(templateId)?.vorlage, newId));
  /** Die Schritte wurden über „Individueller Workflow“ für den neuen Lauf angepasst. */
  const [angepasst, setAngepasst] = useState(false);
  const [uebernehmen, setUebernehmen] = useState(umstellen);
  const [grund, setGrund] = useState(umstellen ? 'Auf die aktuelle Fassung des Workflows umgestellt' : '');
  // Vorbelegt mit dem Eingang Soll des Eintrags – auch wenn es zurückliegt; nur eine Änderung von Hand gilt
  const [eingangSoll, setEingangSoll] = useState(doc?.eingangSoll ?? '');

  const grundlage = useMemo(() => grundlageVon(templateId), [data, templateId]);
  const vorlage = grundlage?.vorlage;
  const umbenennungen = umbenennungsTexte(grundlage?.umbenannte ?? []);
  const fertig = run.steps.filter(istErledigt).length;
  const wechseln = (id: string) => {
    setTemplateId(id);
    setSteps(vorlagenSchritte(grundlageVon(id)?.vorlage, newId));
    setAngepasst(false);
  };

  /** Laufschritte des neuen Laufs (IDs vor dem Store-Aufruf erzeugt). */
  const laufSchritte = () => {
    const neu = laufSchritteAusVorlage(
      vorlage,
      steps,
      (rolle) => kontaktFuerRolleUndGewerk(kontakte, rollen, rolle, gewerk),
      () => newId('rs'),
    );
    return uebernehmen ? erledigteUebernehmen(run.steps, neu) : neu;
  };
  // Vorschau: wie viele Schritte übernommen würden
  const probe = laufSchritte();
  const uebernommen = uebernehmen ? probe.filter(istErledigt).length : 0;
  const entfallend = entfallendeAnpassungen(run, probe, kontakte, data.templates);
  const zurueck = wiederkehrendeSchritte(run, probe);
  // Geplantes Ende vorher und nachher: der Basisplan, den der Store beim Start festlegt (`planlaufNeuStarten`)
  // Beim Tippen des Jahres steht im Feld kurz „0002“ oder „0020“ – bis es vollständig ist, gibt es kein neues Ende
  const eingangUnfertig = eingangSoll.startsWith('0');
  const endeBisher = run.basis?.planEnde ?? null;
  const endeDanach = basisplanFestlegen(
    { start: run.start, steps: probe },
    project,
    { eingangSoll: eingangSoll || null },
    '',
  ).planEnde;

  const starten = () => {
    if (steps.length === 0 || steps.some((s) => !s.name.trim())) {
      toast('Bitte jeden Schritt der Workflow benennen.');
      return;
    }
    const name = vorlage?.name ?? 'Individuelle Kette';
    const schritte = laufSchritte();
    const zustaendigkeit = zustaendigkeitNachNeustart(data, [{ bisher: run, steps: schritte }]);
    const id = planlaufNeuStarten(run.id, {
      templateId: vorlage?.id ?? null,
      templateName: name,
      steps: schritte,
      grund,
      // Nur ein geändertes Eingang Soll wird am Eintrag nachgetragen
      eingangSoll: doc && eingangSoll !== (doc.eingangSoll ?? '') ? eingangSoll || null : undefined,
    });
    if (!id) return;
    toast(mitZustaendigkeitsText(`Planlauf mit Workflow „${vorlage ? workflowName(vorlage) : name}“ neu gestartet.`, zustaendigkeit));
    onClose();
    onNeuGestartet(id);
  };

  return (
    <Modal
      titel={umstellen ? 'Auf aktuelle Fassung umstellen' : 'Workflow ändern und neu starten'}
      sub={run.name}
      wide
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Abbrechen
          </button>
          <button type="button" className="btn btn-primary" onClick={starten}>
            Neu starten
          </button>
        </>
      }
    >
      <div className="stack" style={{ gap: 16 }}>
        <Callout ton="warn" icon="!">
          {uebernehmen
            ? `Der Planlauf beginnt mit dem gewählten Workflow neu; erledigte Schritte gleicher Bezeichnung und Funktion werden übernommen (${uebernommen} von ${fertig}) – ab dem ersten Schritt ohne Gegenstück geht es weiter.`
            : 'Der Planlauf beginnt von vorn – alle Schritte starten neu.'}{' '}
          Der bisherige Lauf mit Workflow „{laufWorkflowName(run, data.templates)}“ ({fertig} von {run.steps.length} Schritten
          abgeschlossen) bleibt zum Nachschlagen erhalten und ist über den neuen Planlauf erreichbar. {VERZUG_NACH_NEUSTART}
        </Callout>
        {endeBisher && (endeDanach || eingangUnfertig) ? (
          <p className="small">
            Geplantes Ende bisher <b>{formatDate(endeBisher)}</b>, danach <b>{eingangUnfertig ? '–' : formatDate(endeDanach)}</b>
          </p>
        ) : null}
        {entfallend.length > 0 || zurueck.length > 0 ? (
          <Callout ton="warn" icon="!">
            <strong>Diese Anpassungen übernimmt der neue Planlauf nicht:</strong>
            <ul className="pli-liste" style={{ margin: '6px 0' }}>
              {entfallend.map((e) => (
                <li key={e.stepId}>
                  „{e.name}“ – {e.was.join('; ')}
                </li>
              ))}
              {zurueck.length > 0 ? (
                <li>
                  {namenListe(zurueck, 12)} – beim Anlegen entfernt, {zurueck.length === 1 ? 'steht' : 'stehen'} wieder im Ablauf
                </li>
              ) : null}
            </ul>
            {entfallend.length > 0
              ? 'Bezeichnung, Frist und eingefügte Schritte können Sie unten über „Individueller Workflow“ wieder eintragen, Person und Soll danach am Schritt. '
              : ''}
            {zurueck.length > 0
              ? `Entfernte Schritte können Sie ${entfallend.length > 0 ? 'dort' : 'unten über „Individueller Workflow“'} erneut entfernen. `
              : ''}
            Am bisherigen Lauf bleiben sie nachlesbar.
          </Callout>
        ) : null}
        <div className="form-grid">
          <Field label="Workflow" full hint={vorlage?.beschreibung}>
            <Select value={templateId} onChange={wechseln} options={workflowOptionen(vorlagen)} />
          </Field>
          <Field
            label="Erledigte Schritte übernehmen"
            full
            hint="Entlang des neuen Ablaufs ab Beginn, solange der bisherige Lauf einen erledigten Schritt gleicher Bezeichnung und Funktion hat – mit Ist, Eingang, Antwort und Nachweis."
          >
            <label className="checkbox">
              <input type="checkbox" checked={uebernehmen} onChange={(e) => setUebernehmen(e.target.checked)} />
              Erledigte Schritte übernehmen
            </label>
          </Field>
          {doc ? (
            <Field
              label="Eingang Soll"
              hint={
                // Beginnt der Lauf von vorn, machte ein zurückliegendes Datum den ersten Schritt sofort überfällig
                eingangSoll && eingangSoll < today() && uebernommen === 0
                  ? 'Das Datum liegt in der Vergangenheit – der erste Schritt wäre sofort überfällig.'
                  : 'Soll-Termin des ersten Schritts; gilt für den Eintrag – leer: Termine ab dem Start'
              }
            >
              <TextInput value={eingangSoll} onChange={setEingangSoll} type="date" />
            </Field>
          ) : null}
          <Field label="Grund" hint="optional – steht am bisherigen und am neuen Lauf">
            <TextInput value={grund} onChange={setGrund} placeholder="z.B. Prüfstatik erforderlich" />
          </Field>
        </div>
        {umbenennungen.map((satz) => (
          <p key={satz} className="small muted">
            {satz}
          </p>
        ))}
        <LaufSchritte
          vorlage={vorlage}
          steps={steps}
          angepasst={angepasst}
          rollen={funktionenFuerGewerk(rollen, gewerk)}
          onUebernehmen={(neu) => {
            setSteps(neu);
            setAngepasst(true);
          }}
          onZuruecksetzen={() => wechseln(templateId)}
          neuerLauf
        />
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */

/** Mögliche Stelle für einen eingefügten Schritt (siehe einfuegenMoeglich). */
interface EinfuegeOrt {
  wert: string;
  label: string;
  nachId: ID | null;
  position: EinfuegePosition;
}

/**
 * Zulässige Stellen zum Einfügen: hinter jedem Schritt des Verlaufs, in einem
 * parallelen Block auch am Ende eines Zweigs bzw. nach dem Block – nur dort,
 * wo der neue Schritt nichts Erledigtes überholt.
 *
 * Hat der Eintrag ein Eingang Soll, gibt es die Stelle vor dem ersten Schritt
 * nicht: Das Eingang Soll gilt für den ersten Schritt im ersten Durchlauf
 * (recalcSollDaten) – der neue Schritt erhielte es anstelle seiner Frist und
 * wäre nach einem verstrichenen Eingang Soll vom ersten Augenblick an überfällig.
 */
function einfuegeOrte(run: PlanRun, verlauf: Verlauf<RunStep>, nummer: Map<ID, number>, mitEingangSoll: boolean): EinfuegeOrt[] {
  const orte: EinfuegeOrt[] = [];
  const dazu = (nachId: ID | null, position: EinfuegePosition, label: string) => {
    if (einfuegenMoeglich(run.steps, nachId, position)) orte.push({ wert: `${position}:${nachId ?? ''}`, label, nachId, position });
  };
  if (!mitEingangSoll) dazu(null, 'danach', '– an den Anfang –');
  for (const a of verlauf.abschnitte) {
    if (a.art === 'schritt') {
      dazu(a.step.id, 'danach', `nach ${nummer.get(a.step.id)}. ${a.step.name}`);
      continue;
    }
    for (const z of a.zweige) {
      for (const s of z.schritte) dazu(s.id, 'danach', `nach ${nummer.get(s.id)}. ${s.name} (${zweigTitel(z.name, z.zweig)})`);
      const letzter = z.schritte[z.schritte.length - 1];
      // Endet der Zweig nicht einfach mit dem letzten Schritt (Rücksprung, Ausstieg), eigens ans Zweigende
      if (letzter && (z.rueckSprungZu || z.ausstieg)) {
        dazu(letzter.id, 'zweigende', z.name ? `am Ende von „${z.name}“` : `am Ende von Zweig ${z.zweig + 1}`);
      }
    }
    const erster = a.zweige.flatMap((z) => z.schritte)[0];
    if (erster) {
      dazu(
        erster.id,
        'nach_block',
        a.name ? `nach dem parallelen Block „${a.name}“ (bevor es weitergeht)` : 'nach dem parallelen Block (bevor es weitergeht)',
      );
    }
  }
  return orte;
}

/** Antwort einer eingefügten Entscheidung im Dialog – E-Mail-Regeln entstehen erst beim Einfügen. */
type AntwortEntwurf = Pick<Antwort, 'id' | 'text' | 'ziel' | 'nacharbeit'>;

/**
 * Wohin die Antworten einer an `ort` eingefügten Entscheidung führen können:
 * jeder Schritt des Laufs, den die Ablaufregeln zulassen – nicht die Schritte
 * anderer Zweige desselben Blocks (unzulässig, siehe nachfolger). Zuerst die
 * Schritte des Verlaufs, dann die außerhalb des bisherigen Wegs (etwa
 * „Rückmeldung an Planer“ nach einem „Nein“, das bisher niemand gewählt hat).
 * `zurueckBis`: Position im Verlauf, bis zu der ein Ziel ein Rücksprung ist
 * (die Einfügestelle). `vorgabe` ist das Ziel von „Nein“ – der Schritt,
 * hinter dem eingefügt wird, sonst der letzte mögliche davor.
 */
function rueckZiele(
  run: PlanRun,
  verlauf: Verlauf<RunStep>,
  ort: EinfuegeOrt | undefined,
): { ziele: RunStep[]; vorgabe: ID | null; zurueckBis: number } {
  if (!ort || ort.nachId === null) return { ziele: [], vorgabe: null, zurueckBis: -1 };
  // Probe mit einer Entscheidung an der Stelle – welche Ziele zulässig sind, hängt nur von der Lage ab
  const neu: RunStep = {
    ...run.steps[0],
    ...neueLaufFelder(),
    id: '\u0000probe',
    typ: 'entscheidung',
    antworten: [{ id: '\u0000probe-a', text: '', ziel: null, nacharbeit: false, mails: [] }],
    naechster: null,
    parallel: null,
  };
  const probe = mitEingefuegtem(run.steps, ort.nachId, neu, ort.position);
  const i = probe.findIndex((s) => s.id === neu.id);
  if (i < 0) return { ziele: [], vorgabe: null, zurueckBis: -1 };
  const reihe = verlauf.schritte;
  const anker = reihe.findIndex((s) => s.id === ort.nachId);
  const block = ort.position === 'nach_block' ? reihe[anker]?.parallel?.block : undefined;
  // Nach dem Block: bis zu seinem letzten Schritt (Zweige stehen flach hintereinander)
  const bis = block ? reihe.reduce((m, s, k) => (s.parallel?.block === block ? k : m), anker) : anker;
  const st = strukturVon(probe);
  const zulaessig = (s: RunStep) => nachfolger(probe, i, s.id, st).art !== 'zweigende';
  const imVerlauf = new Set(reihe.map((s) => s.id));
  const ziele = [...reihe, ...run.steps.filter((s) => !imVerlauf.has(s.id))].filter(zulaessig);
  const zurueck = reihe.slice(0, bis + 1).filter(zulaessig);
  const vorgabe = zurueck.some((s) => s.id === ort.nachId) ? ort.nachId : (zurueck[zurueck.length - 1]?.id ?? null);
  return { ziele, vorgabe, zurueckBis: bis };
}

type SchrittForm = {
  name: string;
  typ: StepType;
  roleName: string;
  contactId: string | null;
  /** Person von Hand gewählt – sie bleibt trotz neuer Besetzung stehen. */
  contactManuell: boolean;
  /** Frist, wie sie im Feld steht – gelesen mit `fristLesen`. */
  frist: string;
  sollManuell: boolean;
  sollDatum: string;
  /** Freiwillig: Grund eines Solls von Hand (siehe RunStep.sollGrund). */
  sollGrund: string;
  istDatum: string;
  eingangIst: string;
  nachweisNummer: string;
  /** Freigabedatum von Hand (RunStep.freigabeDatum) – leer: wie das Ist. */
  freigabeDatum: string;
  bemerkung: string;
  nachweis: Nachweis;
  versandAnliegen: VersandAnliegen | null;
};

/** Felder des Schritts, an denen eine Meldung das Speichern sperren kann. */
type PruefFeld = 'name' | 'antworten' | 'frist' | 'eingangIst' | 'istDatum' | 'freigabeDatum' | 'sollDatum';

/** Frist aus dem Eingabefeld: ganze Arbeitstage von 0 bis 999 wie im Workflow-Editor, sonst `null` – umgerechnet wird nichts. */
function fristLesen(text: string): number | null {
  const frist = text.trim();
  return /^\d+$/.test(frist) && Number(frist) <= 999 ? Number(frist) : null;
}

/**
 * Schritt anpassen (mit `stepId`) bzw. einfügen. Kein Statusfeld – der Status
 * ändert sich nur über Erledigt, Überspringen und Wieder öffnen. Das Ist ist
 * nur bei erledigten Schritten änderbar, der Eingang bei anstehenden und
 * erledigten – außer beim offenen ersten Schritt, dessen Eingang Start und
 * Eingang Soll folgt. Ein Soll von Hand (freiwillig mit Grund) ist keine
 * Abweichung. Beim Einfügen: Antworten einer Entscheidung („Ja“ weiter, „Nein“
 * zurück mit Nacharbeit), Hinweis hinter einem Versandschritt und E-Mail-Regeln
 * wie `uebergabeRegeln`. Alles in einem Schritt über `aenderungenAnwenden` bzw.
 * `schrittImLaufEinfuegen`. Was das Speichern sperrt (`fehler`), steht am Feld;
 * Frist, Ist, Eingang und Freigabedatum nur, wenn sie geändert sind – ein älterer Bestand mit
 * einem Tag in der Zukunft bleibt so bearbeitbar.
 */
function SchrittDialog({
  project,
  run,
  stepId,
  verlauf,
  nummer,
  nw,
  onClose,
}: {
  project: Project;
  run: PlanRun;
  stepId?: ID;
  /** Verlauf des Laufs – Grundlage der Einfügeposition und der Nachfolger. */
  verlauf: Verlauf<RunStep>;
  nummer: Map<ID, number>;
  /** Terminnachweis des Laufs – wie die Ausführung dieses Schritts dort zählt. */
  nw: Terminnachweis;
  onClose: () => void;
}) {
  const { data, aenderungenAnwenden, schrittImLaufEinfuegen } = useStore();
  const toast = useToast();
  const step = stepId ? run.steps.find((s) => s.id === stepId) : undefined;
  const rollen = data.roles.filter((r) => r.projectId === project.id);
  const kontakte = data.contacts.filter((c) => c.projectId === project.id);

  const [form, setForm] = useState<SchrittForm>({
    name: step?.name ?? '',
    typ: step?.typ ?? 'aufgabe',
    roleName: step?.roleName ?? '',
    contactId: step?.contactId ?? null,
    contactManuell: step?.contactManuell ?? false,
    frist: String(step?.fristTage ?? 5),
    sollManuell: step?.sollManuell ?? false,
    sollDatum: step?.sollDatum ?? today(),
    sollGrund: step?.sollGrund ?? '',
    istDatum: step?.istDatum ?? '',
    eingangIst: step?.eingangIst ?? '',
    nachweisNummer: step?.nachweisNummer ?? '',
    freigabeDatum: step?.freigabeDatum ?? '',
    bemerkung: step?.bemerkung ?? '',
    nachweis: step?.nachweis ?? 'keine',
    versandAnliegen: step?.versandAnliegen ?? null,
  });
  /** Der Stand beim Öffnen – jede Eingabe ersetzt `form`. */
  const [formAnfang] = useState(form);
  const [frage, setFrage] = useState(false);
  /** „Zurück“ aus der Rückfrage – der Fokus geht an „Speichern“, von dem sie kam. */
  const [zurueckAusFrage, setZurueckAusFrage] = useState(false);
  /** Nach dem ersten gesperrten Speichern stehen die Meldungen an den Feldern. */
  const [geprueft, setGeprueft] = useState(false);
  const formular = useRef<HTMLDivElement>(null);
  const meldungId = useId();

  // Einfügeposition: Vorgabe direkt hinter dem (ersten) anstehenden Schritt
  const mitEingangSoll = Boolean(data.documents.find((d) => d.id === run.documentId)?.eingangSoll);
  const orte = useMemo(
    () => (step ? [] : einfuegeOrte(run, verlauf, nummer, mitEingangSoll)),
    [step, run, verlauf, nummer, mitEingangSoll],
  );
  /** Die Stelle vor dem ersten Schritt fehlt nur wegen des Eingang Soll – dann sagt es der Hinweis am Feld. */
  const anfangGesperrt = !step && mitEingangSoll && einfuegenMoeglich(run.steps, null, 'danach');
  const [ortWert, setOrtWert] = useState<string>(() => {
    if (step) return '';
    const erster = aktuelleSchritte(run)[0];
    return (
      orte.find((o) => o.position === 'danach' && erster && o.nachId === erster.id)?.wert ??
      orte[orte.length - 1]?.wert ??
      ''
    );
  });
  const ort = orte.find((o) => o.wert === ortWert);
  // Die Kennung des neuen Schritts entsteht einmal, vor dem Store-Aufruf (StrictMode)
  const [neuId] = useState(() => newId('rs'));
  /** Antworten einer eingefügten Entscheidung – wie im Workflow-Editor „Ja“ weiter, „Nein“ zurück mit Nacharbeit. */
  const [antworten, setAntworten] = useState<AntwortEntwurf[]>(() => {
    const { vorgabe } = rueckZiele(run, verlauf, orte.find((o) => o.wert === ortWert));
    return standardAntworten(newId).map((a, n) => ({ id: a.id, text: a.text, nacharbeit: a.nacharbeit, ziel: n > 0 ? vorgabe : null }));
  });
  const { ziele: rueckwege, zurueckBis } = rueckZiele(run, verlauf, ort);
  /** Ziel einer Antwort in Worten: zurück bzw. weiter im Verlauf, sonst außerhalb des bisherigen Wegs. */
  const zielLabel = (z: RunStep) => {
    const n = nummer.get(z.id);
    if (n === undefined) return `Zu „${z.name}“ (nicht im bisherigen Verlauf)`;
    return `${n - 1 <= zurueckBis ? 'Zurück zu' : 'Weiter zu'} ${n}. ${z.name}`;
  };
  /**
   * Andere Stelle: Die Vorbelegung „zurück zum Schritt, hinter dem eingefügt
   * wird“ zieht mit; andere Ziele, die dort nicht mehr gehen, weichen der
   * Vorgabe (zurück) bzw. „weiter“.
   */
  const ortWechseln = (wert: string) => {
    const bisher = rueckZiele(run, verlauf, ort).vorgabe;
    setOrtWert(wert);
    const { ziele, vorgabe } = rueckZiele(run, verlauf, orte.find((o) => o.wert === wert));
    setAntworten((alt) =>
      alt.map((a) =>
        bisher !== null && a.ziel === bisher
          ? { ...a, ziel: vorgabe }
          : a.ziel === null || a.ziel === 'ende' || ziele.some((z) => z.id === a.ziel)
            ? a
            : { ...a, ziel: a.nacharbeit ? vorgabe : null },
      ),
    );
  };
  const antwortAendern = (id: ID, patch: Partial<AntwortEntwurf>) =>
    setAntworten((alt) => alt.map((a) => (a.id === id ? { ...a, ...patch } : a)));

  // Wer die Funktion im Projekt ausfüllt – Grundlage der automatischen Zuordnung
  const gewerk = data.documents.find((d) => d.id === run.documentId)?.gewerk ?? '';
  const automatischId = kontaktFuerRolleUndGewerk(kontakte, rollen, form.roleName, gewerk);
  // Auswahl mit Suche (FunktionsAuswahl): Funktionen des Gewerks und die übergreifenden, je Name einmal, nach
  // Art gegliedert, mit den Gewerken, in denen es sie gibt. Eine bereits gesetzte Funktion bleibt wählbar, auch
  // wenn sie nicht passt.
  const rollenNamen = [
    ...new Set([...funktionenFuerGewerk(rollen, gewerk), ...(form.roleName ? [form.roleName] : [])]),
  ];
  const funktionsWahl: FunktionsWahl[] = rollenNamen.map((name) => {
    const gleiche = rollen.filter((r) => r.name.trim().toLowerCase() === name.trim().toLowerCase());
    const passende = gleiche.filter((r) => !gewerk.trim() || r.gewerk === null || rolleDesGewerks(r, gewerk));
    const gewerke = [...new Set((passende.length > 0 ? passende : gleiche).map((r) => r.gewerk))].sort(
      (a, b) => gewerkRang(a, data.gewerke) - gewerkRang(b, data.gewerke),
    );
    return {
      wert: name,
      name,
      art: (rolleFuerSchritt(rollen, name, gewerk) ?? gleiche[0])?.art ?? artVon(name, null),
      gewerke,
      suche: [...new Set(gleiche.map((r) => r.kuerzel).filter(Boolean))].join(' '),
    };
  });
  const automatischKontakt = kontakte.find((c) => c.id === automatischId);
  const automatisch = automatischKontakt ? `${automatischKontakt.vorname} ${automatischKontakt.nachname}` : '';

  const set = <K extends keyof SchrittForm>(k: K, v: SchrittForm[K]) => setForm((f) => ({ ...f, [k]: v }));

  /** Prüfende Rollen verlangen regelmäßig einen Prüfbericht. */
  const rolleWechseln = (roleName: string) =>
    setForm((f) => ({
      ...f,
      roleName,
      nachweis: f.nachweis === 'keine' && istPrueferRolle(roleName) ? 'pruefbericht' : f.nachweis,
    }));

  const erledigt = step ? istErledigt(step) : false;
  // Der Eingang des offenen ersten Schritts folgt Start und Eingang Soll (recalcSollDaten) – erst mit dem Erledigen ist er fest
  const eingangAenderbar = Boolean(step?.eingangIst) && !(step && !erledigt && istErsterSchritt(step, verlauf));
  const wieder = step ? wiedereingang(step, verlauf, run.steps) : null;
  /** „– keine Funktion –“ und keine Person von Hand: Der offene Schritt läge bei niemandem – nur ein Hinweis. */
  const ohneZustaendige = !erledigt && !form.roleName.trim() && !(form.contactManuell && form.contactId);
  /** Beim Einfügen fehlt die Funktion anfangs immer – gewarnt wird erst, wenn etwas eingegeben oder gewählt ist. */
  const ohneZustaendigeWarnen = ohneZustaendige && (Boolean(step) || form !== formAnfang);
  /** Erledigt: Die festgehaltene Person ändert nur eine Wahl hier (`zustaendigkeitBerichtigen`) – der Hinweis nennt sie. */
  const personHinweis = (() => {
    if (!step || !erledigt) return '';
    const bisher = step.abschlussInfo?.kontaktName || kontaktName(kontakte.find((c) => c.id === step.contactId));
    if (!form.contactManuell && (step.contactManuell || form.roleName !== step.roleName)) {
      if (automatisch) return `Laut Reiter „Funktion“: ${automatisch}`;
      return `Diese Funktion ist im Projekt nicht besetzt – es bleibt ${bisher ? `bei ${bisher}` : 'ohne Person'}.`;
    }
    const wobei = step.status === 'uebersprungen' ? 'Beim Überspringen' : 'Beim Erledigen';
    return `${wobei} festgehalten: ${bisher || 'keine Person'}. Eine andere Besetzung ändert daran nichts, eine Wahl hier schon.`;
  })();
  const eingangJetzt = form.eingangIst || step?.eingangIst || '';
  const istVorEingang = erledigt && Boolean(form.istDatum) && Boolean(eingangJetzt) && form.istDatum < eingangJetzt;
  // Ein Soll von Hand vor dem Eingang bleibt möglich – der Hinweis sagt es schon beim Eintragen
  const sollHinweis =
    step && form.sollManuell && form.sollDatum
      ? sollVorEingangText({
          ...step,
          sollDatum: form.sollDatum,
          eingangDatum: eingangAenderbar && form.eingangIst ? form.eingangIst : step.eingangDatum,
        })
      : '';
  // Berichtigtes Ist bzw. berichtigter Eingang eines erledigten Schritts und die Eingänge, die sich danach richten (Rückfrage)
  const istNeu = step && erledigt && form.istDatum && form.istDatum !== step.istDatum ? form.istDatum : null;
  const eingangNeu = step && eingangAenderbar && form.eingangIst && form.eingangIst !== step.eingangIst ? form.eingangIst : null;
  const folgen =
    step && (istNeu || eingangNeu)
      ? eingangNachziehen(run, step.id, { ...(istNeu ? { istDatum: istNeu } : {}), ...(eingangNeu ? { eingangIst: eingangNeu } : {}) })
      : [];

  /** Frist in Arbeitstagen – unverändert wie gespeichert, `null` bei einer ungültigen Eingabe. */
  const fristTage = step && form.frist === String(step.fristTage) ? step.fristTage : fristLesen(form.frist);

  /*
   * Was Frist und Soll von Hand im Terminnachweis bewirken (domain/nachweis.ts) – gesagt nur, wo es gilt: Eine
   * längere Frist als im Basisplan zählt beim Auftraggeber, außer in Nacharbeit (dort bei deren Ursache) und am
   * ersten Schritt mit Eingang Soll (dort zählt keine Frist). Eine kürzere ist ein Zeitgewinn, wie ein früheres Soll.
   */
  const ausfuehrung = step ? nw.ausfuehrungen.find((a) => a.schluessel === `${step.id}#${step.durchlauf ?? 1}`) : undefined;
  const erster = Boolean(step && istErsterSchritt(step, verlauf));
  const amEingangSoll = erster && Boolean(eingangSollDesLaufs(run, data.documents.find((d) => d.id === run.documentId)));
  const soweitPuffer = step?.parallel ? ', soweit der Puffer des Blocks sie nicht auffängt' : '';
  // Im Block gilt als geplant nur der Weg der ersten Antworten
  const nachPlan = ausfuehrung?.art === 'regel' && (!step?.parallel || regelwegSchritte(run.steps).some((s) => s.id === step.id));
  const fristImNachweis =
    step && run.basis && ausfuehrung && (nachPlan || ausfuehrung.art === 'planaenderung') && !amEingangSoll &&
    fristTage !== null && fristTage !== step.fristTage && fristTage > (ausfuehrung.basisFrist ?? step.fristTage)
      ? ` – die längere Frist zählt im Terminnachweis ${erster ? '' : 'als Planänderung '}beim Auftraggeber${soweitPuffer}`
      : '';
  const sollImNachweis = (() => {
    if (!step || !ausfuehrung || !form.sollManuell) return '';
    // Eine früher gespeicherte Seite gilt, solange das Soll sein Datum behält (siehe `anwenden`)
    const gewuenscht = step.sollManuell && form.sollDatum === step.sollDatum ? step.sollSeite : undefined;
    const seite =
      gewuenscht ??
      (step.abschlussInfo && form.roleName === step.roleName ? step.abschlussInfo.seite : seiteFuerSchritt(form.roleName, rollen, gewerk));
    const wo = seite
      ? `beim ${SEITE_LABEL[seite]} (${gewuenscht ? 'auf dessen Wunsch gesetzt' : 'Seite der Funktion'})`
      : 'unter „Seite fehlt“ – die Funktion hat keine Seite';
    return ` Liegt es später als ${amEingangSoll ? 'das Eingang Soll' : 'nach der Frist'}, zählen die Tage dazwischen im Terminnachweis ${wo}${soweitPuffer}.`;
  })();

  /** Texte der Antworten, die fehlen oder doppelt sind. */
  const antwortFehler = (a: AntwortEntwurf): string => {
    const text = a.text.trim().toLowerCase();
    if (!text) return 'Bitte jeder Antwort einen Text geben.';
    return antworten.some((b) => b.id !== a.id && b.text.trim().toLowerCase() === text) ? 'Zwei Antworten haben denselben Text.' : '';
  };

  // Was das Speichern sperrt – je Feld eine Meldung
  const fehler: Partial<Record<PruefFeld, string>> = {};
  if (!form.name.trim()) fehler.name = 'Bitte einen Namen angeben.';
  if (!step && form.typ === 'entscheidung') fehler.antworten = antworten.map(antwortFehler).find(Boolean);
  if (fristTage === null) fehler.frist = 'Bitte eine ganze Zahl von 0 bis 999 angeben.';
  if (step && eingangAenderbar && form.eingangIst !== step.eingangIst) {
    if (!form.eingangIst) fehler.eingangIst = 'Bitte den Eingang angeben.';
    else if (form.eingangIst > today()) fehler.eingangIst = 'Der Eingang darf nicht in der Zukunft liegen.';
  }
  if (step && erledigt) {
    if (!form.istDatum) fehler.istDatum = 'Bitte ein Ist-Datum angeben – zum Zurücknehmen „Wieder öffnen“ verwenden.';
    else if (form.istDatum !== step.istDatum && form.istDatum > today()) {
      fehler.istDatum = 'Das Ist-Datum darf nicht in der Zukunft liegen.';
    }
    if (step.nachweis === 'freigabe' && form.freigabeDatum !== (step.freigabeDatum ?? '') && form.freigabeDatum > today()) {
      fehler.freigabeDatum = 'Das Freigabedatum darf nicht in der Zukunft liegen.';
    }
  }
  if (form.sollManuell && !form.sollDatum) fehler.sollDatum = 'Bitte den Soll-Termin angeben.';

  /** Meldung unter dem Feld und die Kennzeichnung am Feld selbst (`markiert`). */
  const meldung = (feld: PruefFeld) =>
    geprueft && fehler[feld] ? (
      <span id={`${meldungId}-${feld}`} className="pll-fehlt" role="alert">
        {fehler[feld]}
      </span>
    ) : null;
  const markiert = (feld: PruefFeld) =>
    geprueft && fehler[feld] ? { 'aria-invalid': true, 'aria-describedby': `${meldungId}-${feld}` } : {};

  /**
   * Ob die Änderung vom Workflow abweicht: Bezeichnung, Frist, Funktion oder Art –
   * ein eingefügter Schritt stets. Ein Soll von Hand (samt Grund) ist keine
   * Abweichung, ebenso wenig Person, Nachweis, Bemerkung oder Ist. Danach richten sich
   * das Kennzeichen `abweichung` und die Unterzeile „(individuelle Abweichung)“.
   * Die Bezeichnung zählt wie gespeichert (ohne Leerzeichen am Rand).
   */
  const weichtAb =
    !step ||
    form.name.trim() !== step.name ||
    fristTage !== step.fristTage ||
    form.roleName !== step.roleName ||
    form.typ !== step.typ;

  const anwenden = (mitNachfolgern: boolean) => {
    if (!step || fristTage === null) return;
    const patch: Partial<RunStep> = {
      name: form.name.trim(),
      typ: form.typ,
      ...zustaendigkeitBerichtigen(
        step,
        { roleName: form.roleName, contactId: form.contactId, contactManuell: form.contactManuell },
        { rollen, kontakte, gewerk },
      ),
      fristTage,
      sollManuell: form.sollManuell,
      sollDatum: form.sollManuell ? form.sollDatum : step.sollDatum,
      sollGrund: form.sollManuell && form.sollGrund.trim() ? form.sollGrund.trim() : undefined,
      // „Auf Wunsch von“ gibt es nicht mehr; eine früher gespeicherte Seite bleibt nur, solange dieses Soll von Hand
      // sein Datum behält – ein neues Datum zählt auf der Seite der Funktion
      sollSeite: form.sollManuell && step.sollManuell && form.sollDatum === step.sollDatum ? step.sollSeite : undefined,
      bemerkung: form.bemerkung,
      nachweis: form.nachweis,
      versandAnliegen: form.versandAnliegen,
      abweichung: step.abweichung || weichtAb,
    };
    if (istNeu) patch.istDatum = istNeu;
    if (erledigt && form.nachweisNummer.trim() !== (step.nachweisNummer ?? '')) {
      patch.nachweisNummer = form.nachweisNummer.trim() || null;
    }
    // Freigabedatum: leer oder gleich dem Ist heißt keine eigene Angabe (dann gilt das Ist)
    if (erledigt && step.nachweis === 'freigabe') {
      const freigabe = form.freigabeDatum && form.freigabeDatum !== (patch.istDatum ?? step.istDatum) ? form.freigabeDatum : undefined;
      if (freigabe !== step.freigabeDatum) patch.freigabeDatum = freigabe;
    }
    if (eingangNeu) {
      patch.eingangIst = eingangNeu;
      patch.eingangGeschaetzt = false;
    }
    const aenderungen: Aenderung[] = [{ art: 'step', stepId: step.id, patch }];
    if (mitNachfolgern) {
      for (const f of folgen) {
        aenderungen.push({ art: 'step', stepId: f.stepId, patch: { eingangIst: f.neu, eingangGeschaetzt: false } });
      }
    }
    aenderungenAnwenden(run.id, aenderungen);
    toast(
      aenderungen.length > 1
        ? `Schritt angepasst – Eingang von ${aenderungen.length - 1} Nachfolger${aenderungen.length > 2 ? 'n' : ''} nachgezogen.`
        : 'Schritt angepasst.',
    );
    onClose();
  };

  /** Der einzufügende Schritt, wie ihn das Formular beschreibt (ohne E-Mail-Regeln). */
  const entwurf: RunStep = {
    ...neueLaufFelder(),
    id: neuId,
    name: form.name.trim(),
    typ: form.typ,
    roleName: form.roleName,
    contactId: form.contactId,
    contactManuell: form.contactManuell,
    // Eine ungültige Frist sperrt das Speichern – hier zählt sie nur für die Vorschau
    fristTage: fristTage ?? 0,
    bemerkung: form.bemerkung,
    abweichung: true,
    antworten: form.typ === 'entscheidung' ? antworten.map((a) => ({ ...a, text: a.text.trim(), mails: [] })) : [],
    naechster: null,
    nachweis: form.nachweis,
    mails: [],
    versandAnliegen: form.versandAnliegen,
    parallel: null,
  };
  /** Die Schritte mit dem eingefügten – Grundlage für Wege, E-Mail-Regeln und den Hinweis zum Versand. */
  const probe = !step && ort ? mitEingefuegtem(run.steps, ort.nachId, entwurf, ort.position) : run.steps;
  const imProbe = probe.find((s) => s.id === neuId);
  /**
   * E-Mail-Regel wie bei den mitgelieferten Workflows (uebergabeRegeln): an die
   * danach Zuständigen, wenn die Arbeit an eine andere Funktion als das
   * Planlaufmanagement übergeht – bei Entscheidungen je Antwort.
   */
  const neuMitRegeln: RunStep | null = (() => {
    const geregelt = imProbe ? uebergabeRegeln(probe).find((s) => s.id === neuId) : undefined;
    if (!geregelt) return null;
    return {
      ...entwurf,
      mails: geregelt.mails,
      antworten: entwurf.antworten.map((a) => ({ ...a, mails: geregelt.antworten.find((x) => x.id === a.id)?.mails ?? [] })),
    };
  })();
  const mitRegel = Boolean(neuMitRegeln && (neuMitRegeln.mails.length > 0 || neuMitRegeln.antworten.some((a) => a.mails.length > 0)));
  /** Steht der neue Schritt hinter einem Versandschritt, gilt dessen Versandmail künftig ihm. */
  const versandVor = imProbe ? versandSchrittVor({ steps: probe }, neuId) : undefined;
  const bisherNachVersand = versandVor
    ? [
        ...new Set(
          run.steps
            .filter((s) => (verlauf.vorgaenger.get(s.id) ?? []).includes(versandVor.id))
            .map((s) => s.roleName)
            .filter(Boolean),
        ),
      ]
    : [];
  /** Wohin „weiter“ führt – dorthin, wohin der Übergang an der Stelle bisher führte (Auswahl der Antworten). */
  const weiterText = (() => {
    const p = !step && ort ? mitEingefuegtem(run.steps, ort.nachId, { ...entwurf, typ: 'aufgabe', antworten: [] }, ort.position) : [];
    const n = p.find((s) => s.id === neuId);
    const text = n ? antwortWeg(p, neuId, { id: '', text: '', ziel: n.naechster, nacharbeit: false, mails: [] }) : 'weiter mit dem nächsten Schritt';
    return text.charAt(0).toUpperCase() + text.slice(1);
  })();
  const imZweig = Boolean(imProbe?.parallel);

  const einfuegen = () => {
    if (!ort) {
      toast('Bitte eine Stelle zum Einfügen wählen.');
      return;
    }
    if (form.typ === 'entscheidung' && antworten.length < 2) {
      toast('Eine Entscheidung braucht mindestens zwei Antworten.');
      return;
    }
    const neu = neuMitRegeln ?? entwurf;
    const ergebnis = schrittImLaufEinfuegen(run.id, ort.nachId, neu, ort.position);
    toast(
      ergebnis?.art === 'aenderung' && ergebnis.aenderungen.length > 0
        ? mitRegel
          ? 'Schritt eingefügt – als Abweichung markiert, mit E-Mail an die danach Zuständigen.'
          : 'Schritt eingefügt – als Abweichung markiert.'
        : ergebnis?.art === 'aenderung'
          ? ergebnis.meldung
          : 'Der Schritt ließ sich nicht einfügen.',
    );
    onClose();
  };

  const speichern = () => {
    if (Object.values(fehler).some(Boolean)) {
      // Erst zeichnen, dann an das erste gekennzeichnete Feld – in der Reihenfolge des Dialogs
      flushSync(() => setGeprueft(true));
      formular.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
      return;
    }
    if (!step) {
      einfuegen();
      return;
    }
    if (folgen.length > 0) {
      setFrage(true);
      return;
    }
    anwenden(false);
  };

  if (stepId && !step) return null;

  // Entfallen die Folgen (etwa weil ein anderes Fenster den Lauf geändert hat), ist auch die Frage erledigt –
  // sonst stünde sie bei der nächsten Eingabe ungefragt wieder da
  if (frage && folgen.length === 0) setFrage(false);

  /*
   * Frage und Formular sind zwei Dialoge (`key`): Der Fokus geht an den neuen Dialog selbst, nicht an den Knopf an
   * derselben Stelle – eine gehaltene oder zweimal gedrückte Eingabetaste beantwortet die Frage so nicht, und ihr
   * Titel wird vorgelesen. Den zweiten Klick eines Doppelklicks fängt `zweitenKlickVerwerfen` ab.
   */
  const frageSchliessen = () => {
    setFrage(false);
    setZurueckAusFrage(true);
  };
  if (frage && step && folgen.length > 0) {
    const n = folgen.length;
    const eingangSatz = `von ${formatDate(step.eingangIst)} auf ${formatDate(eingangNeu)}`;
    return (
      <Modal
        key="frage"
        titel="Eingang der Nachfolger ebenfalls anpassen?"
        sub={step.name}
        onClose={frageSchliessen}
        klickDanebenSchliesst={false}
        footer={
          <>
            <button type="button" className="btn" onClickCapture={zweitenKlickVerwerfen} onClick={frageSchliessen}>
              Zurück
            </button>
            <button type="button" className="btn btn-outline" onClick={() => anwenden(false)}>
              Nein, nur diesen Schritt
            </button>
            <button type="button" className="btn btn-primary" onClick={() => anwenden(true)}>
              Ja, Eingang anpassen
            </button>
          </>
        }
      >
        <div className="stack" style={{ gap: 10 }}>
          <p style={{ margin: 0 }}>
            {istNeu
              ? `Das Ist ändert sich von ${formatDate(step.istDatum)} auf ${formatDate(istNeu)}${eingangNeu ? `, der Eingang ${eingangSatz}` : ''}.`
              : `Der Eingang ändert sich ${eingangSatz}.`}{' '}
            Danach richtet sich der Eingang von {n} nachfolgenden {n === 1 ? 'Schritt' : 'Schritten'}:
          </p>
          <ul className="pli-liste">
            {folgen.map((f) => (
              <li key={f.stepId}>
                „{f.name}“: {formatDate(f.bisher)} → {formatDate(f.neu)}
                {f.istDavor ? ` – sein Ist (${formatDate(f.istDavor)}) liegt dann davor` : ''}
              </li>
            ))}
          </ul>
          <p style={{ margin: 0 }}>
            {n === 1 ? 'Soll er' : 'Sollen sie'} ebenfalls angepasst werden? Davon hängen Fristen und Soll-Termine ab.
          </p>
        </div>
      </Modal>
    );
  }

  return (
    <Modal
      key="formular"
      titel={step ? 'Schritt anpassen' : 'Schritt einfügen'}
      sub={`Änderungen gelten nur für diesen Planlauf${weichtAb ? ' (individuelle Abweichung)' : ''}`}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Abbrechen
          </button>
          <button
            type="button"
            className="btn btn-primary"
            autoFocus={zurueckAusFrage}
            onClickCapture={zweitenKlickVerwerfen}
            onClick={speichern}
            onKeyDown={ohneTastenwiederholung}
          >
            Speichern
          </button>
        </>
      }
    >
      <div className="form-grid" ref={formular}>
        <Field label="Bezeichnung" full>
          <TextInput value={form.name} onChange={(v) => set('name', v)} {...markiert('name')} />
          {meldung('name')}
        </Field>
        <Field label="Art">
          <Select
            value={form.typ}
            onChange={(v) => set('typ', v as StepType)}
            options={Object.entries(STEP_TYPE_LABEL).map(([value, label]) => ({ value, label }))}
          />
        </Field>
        <Field label="Verantwortlicher" hint={ohneZustaendigeWarnen ? undefined : 'Prüfer werden hier ergänzt (z.B. Erdungsprüfer)'}>
          <FunktionsAuswahl
            aria-label="Verantwortlicher"
            eintraege={funktionsWahl}
            wert={form.roleName}
            onWahl={rolleWechseln}
            ohne="– keine Funktion –"
          />
          {ohneZustaendigeWarnen ? (
            <span className="pl-soll-warnung">Ohne Funktion ist niemand zuständig – bitte eine Funktion oder eine Person wählen.</span>
          ) : null}
        </Field>
        <Field label="Nachweis bei Abschluss" hint="wird beim Erledigen abgefragt">
          <Select
            value={form.nachweis}
            onChange={(v) => set('nachweis', v as Nachweis)}
            options={Object.entries(NACHWEIS_LABEL).map(([value, label]) => ({ value, label }))}
          />
        </Field>
        <Field label="Anliegen in der Versandmail" hint="steht als {{anliegen}} in der Versandmail an die danach zuständige Person">
          <Select
            value={form.versandAnliegen ?? ''}
            onChange={(v) => set('versandAnliegen', (v || null) as VersandAnliegen | null)}
            options={ANLIEGEN_OPTIONEN}
          />
        </Field>
        {!step ? (
          <Field
            label="Einfügen"
            full
            hint={`Der Schritt wird in den laufenden Verlauf eingehängt – nicht vor Schritten, die schon erledigt sind; im parallelen Block in den Zweig des gewählten Schritts.${
              anfangGesperrt ? ' Vor dem ersten Schritt geht es nicht, solange der Eintrag ein Eingang Soll hat – es gilt für den ersten Schritt.' : ''
            }`}
          >
            {orte.length > 0 ? (
              <Select
                value={ortWert}
                onChange={ortWechseln}
                options={orte.map((o) => ({ value: o.wert, label: o.label }))}
              />
            ) : (
              <span className="small muted">Im Verlauf gibt es keine Stelle, an der sich noch ein Schritt einfügen lässt.</span>
            )}
          </Field>
        ) : null}
        {!step && form.typ === 'entscheidung' ? (
          <Field
            label="Antworten"
            full
            hint="Die erste Antwort bildet den Standardverlauf. „Nacharbeit“: Der Weg danach zählt im Terminnachweis als Nacharbeit."
          >
            <div className="pl-antworten">
              {antworten.map((a, n) => (
                <div key={a.id} className="pl-antwort">
                  <TextInput
                    value={a.text}
                    onChange={(v) => antwortAendern(a.id, { text: v })}
                    placeholder={STANDARD_ANTWORTEN[n] ?? `Antwort ${n + 1}`}
                    aria-label={`Antwort ${n + 1}`}
                    {...(antwortFehler(a) ? markiert('antworten') : null)}
                  />
                  <Select
                    value={a.ziel ?? ''}
                    onChange={(v) => antwortAendern(a.id, { ziel: v === '' ? null : v })}
                    aria-label={`Weiter nach Antwort ${n + 1}`}
                    options={[
                      { value: '', label: weiterText },
                      ...rueckwege.map((z) => ({ value: z.id, label: zielLabel(z) })),
                      { value: 'ende', label: imZweig ? 'Zweig beenden' : 'Planlauf beenden' },
                    ]}
                  />
                  <label className="checkbox">
                    <input
                      type="checkbox"
                      checked={a.nacharbeit}
                      onChange={(e) => antwortAendern(a.id, { nacharbeit: e.target.checked })}
                    />
                    Nacharbeit
                  </label>
                  <button
                    type="button"
                    className="btn-icon"
                    aria-label={`Antwort ${n + 1} entfernen`}
                    title="Antwort entfernen"
                    disabled={antworten.length <= 2}
                    onClick={() => setAntworten((alt) => alt.filter((x) => x.id !== a.id))}
                  >
                    <Icon name="schliessen" size={15} />
                  </button>
                </div>
              ))}
              {meldung('antworten')}
              <button
                type="button"
                className="btn btn-sm btn-outline"
                onClick={() =>
                  // Jede weitere Antwort führt zunächst in Nacharbeit, wie im Workflow-Editor
                  setAntworten((alt) => [...alt, { id: newId('ant'), text: '', ziel: null, nacharbeit: true }])
                }
              >
                <Icon name="plus" size={13} /> Antwort
              </button>
            </div>
          </Field>
        ) : null}
        {!step && versandVor ? (
          <div className="full">
            <Callout ton="warn" icon="!">
              „{versandVor.name}“ ist ein Versandschritt: Seine Versandmail geht dann an die Zuständigen des neuen
              Schritts{form.roleName ? ` (${form.roleName})` : ''}
              {bisherNachVersand.length > 0 ? ` statt an die bisher danach Zuständigen (${bisherNachVersand.join(', ')})` : ''}.
              {istErledigt(versandVor) ? '' : ` Soll erst danach versandt werden, den Schritt vor „${versandVor.name}“ einfügen.`}
            </Callout>
          </div>
        ) : null}
        {!step && imProbe ? (
          <p className="small muted full pl-einfuegen-mail">
            <Icon name="mail" size={13} />{' '}
            {mitRegel
              ? form.typ === 'entscheidung'
                ? `Nach ${(neuMitRegeln?.antworten ?? [])
                    .filter((x) => x.mails.length > 0)
                    .map((x) => `„${x.text || '…'}“`)
                    .join(' und ')} wird eine E-Mail an die danach Zuständigen vorgeschlagen.`
                : 'Nach dem Erledigen wird eine E-Mail an die danach Zuständigen vorgeschlagen.'
              : 'Eine E-Mail wird nicht vorgeschlagen – danach übernimmt keine andere Funktion als das Planlaufmanagement.'}
          </p>
        ) : null}
        <Field
          label="Zuständige Person"
          hint={
            personHinweis
              ? personHinweis
              : form.contactManuell
                ? 'Von Hand gewählt – eine andere Besetzung der Funktion wirkt hier nicht.'
                : automatisch
                  ? `Laut Reiter „Funktion“: ${automatisch}`
                  : ohneZustaendige
                    ? 'Ohne Funktion gibt es keine Person aus der Besetzung – hier eine von Hand wählen.'
                    : 'Diese Funktion ist im Projekt nicht besetzt – die Person wird übernommen, sobald sie eingetragen ist.'
          }
        >
          <Select
            value={form.contactManuell ? (form.contactId ?? '') : ''}
            onChange={(v) => setForm((f) => ({ ...f, contactId: v || null, contactManuell: Boolean(v) }))}
            placeholder="– laut Funktion –"
            options={kontakte.map((c) => ({ value: c.id, label: `${c.vorname} ${c.nachname} (${c.firma})` }))}
          />
        </Field>
        {/* Fristen zählen in Arbeitstagen (zaehlweise.ts) */}
        <Field label={`Frist (${tageEinheit()})`} hint={`ab dem tatsächlichen Eingang${fristImNachweis}`}>
          <TextInput
            value={form.frist}
            onChange={(v) => set('frist', v)}
            inputMode="numeric"
            {...markiert('frist')}
          />
          {meldung('frist')}
        </Field>
        {step && eingangAenderbar ? (
          <Field
            label={
              wieder === 'ruecksprung'
                ? 'Wiedereingang (aus Rücksprung)'
                : wieder === 'wieder_geoeffnet'
                  ? 'Wiedereingang (wieder geöffnet)'
                  : 'Eingang'
            }
            hint={
              wieder
                ? `Wiedereingang am ${formatDate(step.eingangIst)} (${wieder === 'ruecksprung' ? 'aus Rücksprung' : 'wieder geöffnet'}) – ab hier zählt die Frist des neuen Durchlaufs.`
                : step.eingangGeschaetzt
                  ? 'Bei der Umstellung geschätzt – bitte prüfen. Ab hier zählt die Frist.'
                  : 'Tatsächlicher Eingang – ab hier zählt die Frist.'
            }
          >
            <TextInput
              value={form.eingangIst}
              onChange={(v) => set('eingangIst', v)}
              type="date"
              max={today()}
              {...markiert('eingangIst')}
            />
            {meldung('eingangIst')}
          </Field>
        ) : null}
        {step && erledigt ? (
          <Field label="Ist-Termin" hint="Tag der Erledigung – höchstens heute">
            <TextInput
              value={form.istDatum}
              onChange={(v) => set('istDatum', v)}
              type="date"
              max={today()}
              {...markiert('istDatum')}
            />
            {meldung('istDatum')}
          </Field>
        ) : null}
        {step && erledigt && step.nachweis !== 'keine' ? (
          <Field label={NACHWEIS_LABEL[step.nachweis]}>
            <TextInput value={form.nachweisNummer} onChange={(v) => set('nachweisNummer', v)} />
          </Field>
        ) : null}
        {step && erledigt && step.nachweis === 'freigabe' ? (
          <Field label="Freigabedatum" hint="Datum auf der Freigabe – leer: das Ist; ändert nichts am Ablauf">
            <TextInput
              value={form.freigabeDatum}
              onChange={(v) => set('freigabeDatum', v)}
              type="date"
              max={today()}
              {...markiert('freigabeDatum')}
            />
            {meldung('freigabeDatum')}
          </Field>
        ) : null}
        {istVorEingang ? (
          <div className="full">
            <Callout ton="warn" icon="!">
              Das Ist ({formatDate(form.istDatum)}) liegt vor dem Eingang ({formatDate(eingangJetzt)}). Für die
              Nachfolger zählt dann der Eingang als Abschluss.
            </Callout>
          </div>
        ) : null}
        {step ? (
          <Field
            label="Soll-Termin festsetzen"
            full
            hint={`Überschreibt die Fristenrechnung ab diesem Schritt – keine Abweichung vom Workflow.${sollImNachweis}`}
          >
            <label className="checkbox">
              <input
                type="checkbox"
                checked={form.sollManuell}
                onChange={(e) => set('sollManuell', e.target.checked)}
              />
              Soll-Termin manuell vorgeben
            </label>
            {form.sollManuell ? (
              <div style={{ marginTop: 8 }}>
                <TextInput
                  value={form.sollDatum ?? ''}
                  onChange={(v) => set('sollDatum', v)}
                  type="date"
                  aria-label="Soll-Termin"
                  {...markiert('sollDatum')}
                />
                {meldung('sollDatum')}
                {sollHinweis ? <div className="pl-soll-warnung" style={{ marginTop: 6 }}>{sollHinweis}</div> : null}
              </div>
            ) : null}
          </Field>
        ) : null}
        {step && form.sollManuell ? (
          <Field label="Grund (freiwillig)" hint="steht im Änderungsprotokoll und im Terminnachweis">
            <TextInput
              value={form.sollGrund}
              onChange={(v) => set('sollGrund', v)}
              placeholder="z. B. Fristverlängerung vereinbart"
              aria-label="Grund des Solls von Hand"
            />
          </Field>
        ) : null}
        <Field label="Bemerkung" full>
          <TextArea value={form.bemerkung} onChange={(v) => set('bemerkung', v)} rows={2} />
        </Field>
      </div>
    </Modal>
  );
}
