/**
 * Neuer Index bzw. neue Ausgabe eines Eintrags – für den laufenden und, als
 * Planänderung, für den abgeschlossenen Lauf (`neuerIndexStarten`); nach einem
 * ersatzlosen Abbruch auch für den abgebrochenen (`ersatzlosAbgebrochenerLauf`),
 * erreichbar über die Rückfrage zum geänderten Index im Eintragsdialog.
 *
 * Ein laufender Lauf endet dabei als „abgebrochen“ (neuer Index), ein
 * abgeschlossener bleibt abgeschlossen mit seinem Ist und erhält den Vermerk
 * „ersetzt durch …“, ein ersatzlos abgebrochener bleibt, wie er ist. Der neue
 * Index durchläuft in der Regel den ganzen
 * Workflow: Vorgabe sind dieselben Schritte wie im bisherigen Lauf, wählbar ist
 * jeder Workflow des Projekts. Das Eingang Soll des neuen Index wird abgefragt
 * – liegt das bisherige schon zurück, bleibt das Feld leer, sonst wäre der neue
 * Lauf vom ersten Tag an überfällig und sein Basisplan falsch.
 *
 * `useNeuerIndexFormular` hält die Felder (Index, Eingang Soll, Workflow) – auch
 * für „Neuer Index“ im Dialog „Planlauf abbrechen“ (AbbruchDialog.tsx). Bei der
 * neuen Ausgabe eines gebündelten Planverzeichnisses listet es dessen
 * mitlaufende Pläne mit je einem Feld „Neuer Index“ (leer: der Index bleibt);
 * sie übernehmen das neue Eingang Soll des Verzeichnisses. Herausgelöste Pläne
 * mit eigenem Planlauf nennt es nur – ihren neuen Index erfasst man einzeln.
 * Welche Pläne mit welchem Index zur bisherigen Ausgabe gehörten, vermerkt
 * `neuerIndexStarten` im Protokoll des bisherigen Laufs. Die Kurzmeldung nach
 * dem Start nennt, wer im neuen Lauf offene Schritte hat, wo sich das ändert
 * (`zustaendigkeitNeuerLaeufe`).
 * Derselbe Index in anderer Schreibweise („b“ bei „B“, `gleicherIndex`) ist
 * kein neuer – am Eintrag steht das als Meldung am Feld und sperrt den Start,
 * an einem mitlaufenden Plan nur als Hinweis: sein Index bleibt. Ein niedrigerer
 * bekommt nur einen Hinweis (alles `IndexHinweis`), es gibt berechtigte Fälle.
 * Das gilt auch für die Sammelaktion der Planliste.
 * `NeuerIndexDialog` steht im Kopf des Planlaufs („Neuer Index …“) und im
 * Eintragsdialog der Planliste (Knopf und Rückfrage zum geänderten Index).
 *
 * `IndexFrage` ist diese Rückfrage: Ändert sich im Eintragsdialog der Index
 * eines Eintrags mit aktuellem eigenem Planlauf – oder mit ersatzlos
 * abgebrochenem, wie im Planlisten-Import –, entscheidet man beim Speichern
 * zwischen „Nur berichtigen“ (Name und Index eines aktuellen Laufs gehen mit,
 * `eintragBerichtigen`; ein abgebrochener bleibt) und „Neuer Index – neuer
 * Planlauf …“ (dieser Dialog).
 */
import { useId, useRef, useState, type ReactNode } from 'react';
import {
  INDEX_LABEL,
  hatEigenenPlanlauf,
  type ID,
  type PlanDocument,
  type PlanRun,
} from '../domain/types';
import {
  kontaktFuerRolleUndGewerk,
  laufSchritteAusVorlage,
  planlaufName,
  schritteFuerNeuenLauf,
  vorlagenSchritte,
} from '../domain/engine';
import { mitZustaendigkeitsText, zustaendigkeitNeuerLaeufe } from '../domain/zustaendigkeitsMeldung';
import { naechsterIndex } from '../domain/planlisteAktionen';
import { gleicherIndex, indexVergleich } from '../domain/planlisteImport';
import { newId, useStore } from '../store/store';
import { laufWorkflowName, workflowOptionen } from './workflowAuswahl';
import { useToast } from '../../../shared/toast';
import { formatDate, today } from '../../../shared/dates';
import { Callout, Field, Modal, Select, TextArea, TextInput } from '../../../shared/ui';

/** Sonderwert der Workflow-Auswahl: dieselben Schritte wie im bisherigen Lauf. */
const WIE_BISHER = '';

/** „Index“ bzw. „Ausgabe“ – mit „neuer Index“ / „neue Ausgabe“. */
export function indexWorte(doc: Pick<PlanDocument, 'kind'> | undefined) {
  const verzeichnis = doc?.kind === 'verzeichnis';
  return {
    label: doc ? INDEX_LABEL[doc.kind] : 'Index',
    neu: verzeichnis ? 'Neue Ausgabe' : 'Neuer Index',
    neuKlein: verzeichnis ? 'neue Ausgabe' : 'neuer Index',
    anlegen: verzeichnis ? 'Neue Ausgabe anlegen' : 'Neuen Index anlegen',
  };
}

/** Beispiel im leeren Feld: der nächste Index nach dem bisherigen, ohne bisherigen „A“ – ohne Vorschlag keines. */
export function indexBeispiel(bisher: string): string | undefined {
  const naechster = bisher.trim() ? naechsterIndex(bisher) : 'A';
  return naechster ? `z.B. ${naechster}` : undefined;
}

/** Ist der eingegebene Index der bisherige, auch in anderer Schreibweise? Ein leeres Feld nicht. */
export const giltSchon = (neu: string, bisher: string) => Boolean(neu.trim()) && gleicherIndex(neu, bisher);

/** Kennzeichnet das Feld eines Eintrags, dessen Index schon gilt – `id` ist die der Meldung (`IndexHinweis`). */
export const indexFehler = (neu: string, bisher: string, id: string) =>
  giltSchon(neu, bisher) ? { 'aria-invalid': true, 'aria-describedby': id } : {};

/**
 * Meldung unter dem Feld: Der Index gilt schon – mit `label` („Index“, „Ausgabe“) am Feld eines
 * Eintrags, dort sperrt das den Start; ohne am Feld eines mitlaufenden Plans, dessen Index dann
 * bleibt. Oder er liegt vor dem bisherigen – das sperrt nichts.
 */
export function IndexHinweis({ bisher, neu, label, id }: { bisher: string; neu: string; label?: string; id?: string }) {
  if (giltSchon(neu, bisher)) {
    return label ? (
      <div id={id} className="pll-fehlt w-full" role="status">
        {label} „{bisher.trim()}“ gilt schon – bitte {label === INDEX_LABEL.verzeichnis ? 'die neue' : 'den neuen'} angeben.
      </div>
    ) : (
      <div id={id} className="w-full text-[12.5px] text-orange-text" role="status">
        „{neu.trim()}“ ist kein neuer Index – der Plan behält „{bisher.trim()}“.
      </div>
    );
  }
  if ((indexVergleich(neu, bisher) ?? 0) >= 0) return null;
  return (
    <div className="w-full text-[12.5px] text-orange-text">
      „{neu.trim()}“ liegt vor dem bisherigen „{bisher.trim()}“ – bitte prüfen.
    </div>
  );
}

/**
 * Mitlaufende Pläne, die mit der neuen Ausgabe wirklich einen neuen Index
 * erhalten – ohne leere Felder und ohne den bisherigen in anderer Schreibweise.
 */
export function neuePlanIndizes(plaene: readonly PlanDocument[], eingaben: Record<ID, string>): Record<ID, string> {
  return Object.fromEntries(
    plaene.flatMap((x) => {
      const neu = (eingaben[x.id] ?? '').trim();
      return neu && !giltSchon(neu, x.index) ? [[x.id, neu]] : [];
    }),
  );
}

/**
 * Felder und Start eines neuen Index. `vorschlag` füllt Index und Eingang Soll
 * vor (etwa aus dem Eintragsdialog); ohne Eingang Soll gilt das bisherige,
 * solange es nicht zurückliegt.
 */
export function useNeuerIndexFormular(
  run: PlanRun,
  doc: PlanDocument | undefined,
  vorschlag: { index?: string; eingangSoll?: string } = {},
): {
  felder: ReactNode;
  /** Darf der neue Lauf beginnen? Wenn nicht, steht der Grund am Feld (Fokus dort) bzw. in der Kurzmeldung. */
  pruefen: () => boolean;
  /** Beginnt den neuen Lauf; liefert seine Kennung (null, wenn der Store ablehnt). */
  starten: (grund: string, eintrag?: Partial<PlanDocument>) => ID | null;
  index: string;
  /**
   * Kurzmeldung nach dem Start – mit der Zahl der Pläne, die einen neuen Index
   * erhalten, und wer im neuen Lauf offene Schritte hat, wo sich das ändert.
   */
  meldung: () => string;
} {
  const { data, neuerIndexStarten } = useStore();
  const toast = useToast();
  const worte = indexWorte(doc);
  const feldId = useId();
  const [index, setIndex] = useState(vorschlag.index ?? '');
  // Ein vergangenes Eingang Soll machte den neuen Lauf sofort überfällig – dann leer lassen
  const [eingangSoll, setEingangSoll] = useState(
    vorschlag.eingangSoll ?? (doc?.eingangSoll && doc.eingangSoll >= today() ? doc.eingangSoll : ''),
  );
  const [workflow, setWorkflow] = useState(WIE_BISHER);
  /** Neue Ausgabe: neuer Index je mitlaufendem Plan (leer = bleibt). */
  const [planIndex, setPlanIndex] = useState<Record<ID, string>>({});

  const vorlagen = data.templates.filter((t) => t.projectId === null || t.projectId === run.projectId);
  const vorlage = vorlagen.find((t) => t.id === workflow);
  const kontakte = data.contacts.filter((c) => c.projectId === run.projectId);
  const rollen = data.roles.filter((r) => r.projectId === run.projectId);
  const bisherIndex = (doc?.index ?? run.index).trim();
  // Pläne eines gebündelten Verzeichnisses: mitlaufende (neuer Index wählbar) und herausgelöste
  const plaene =
    doc?.kind === 'verzeichnis'
      ? data.documents
          .filter((x) => x.kind === 'plan' && x.parentId === doc.id)
          .sort((a, b) => (a.nummer || a.titel).localeCompare(b.nummer || b.titel, 'de', { numeric: true }))
      : [];
  const mitlaufend = plaene.filter((x) => !hatEigenenPlanlauf(x, data.documents));
  const herausgeloest = plaene.filter((x) => hatEigenenPlanlauf(x, data.documents));
  const planIndizes = neuePlanIndizes(mitlaufend, planIndex);
  const planIndizesZahl = Object.keys(planIndizes).length;
  const planName = (x: PlanDocument) => x.nummer || x.titel;

  const pruefen = () => {
    const fehlt = !index.trim();
    if (!fehlt && !giltSchon(index, bisherIndex)) return true;
    if (fehlt) toast(`Bitte ${worte.label} angeben.`);
    document.getElementById(feldId)?.focus();
    return false;
  };

  /** Wechsel der Zuständigkeit im zuletzt gestarteten Lauf – für die Kurzmeldung. */
  const zustaendigkeit = useRef('');

  const starten = (grund: string, eintrag?: Partial<PlanDocument>) => {
    // Gewählter Workflow: Schritte mit den Zuständigen nach der Besetzung für das Gewerk des Eintrags;
    // sonst dieselben Schritte wie bisher. Kennungen vor dem Store – dieselben für Meldung und Start.
    const steps = vorlage
      ? laufSchritteAusVorlage(
          vorlage,
          vorlagenSchritte(vorlage, newId),
          (rolle) => kontaktFuerRolleUndGewerk(kontakte, rollen, rolle, eintrag?.gewerk ?? doc?.gewerk ?? ''),
          () => newId('rs'),
        )
      : schritteFuerNeuenLauf(run.steps, newId);
    const ablauf = {
      templateId: vorlage ? vorlage.id : run.templateId,
      templateName: vorlage ? vorlage.name : run.templateName,
      steps,
      wieBisher: !vorlage,
    };
    // Mit den Stammdaten, die mit dem neuen Index gelten (etwa ein anderes Gewerk)
    const daten =
      eintrag && doc ? { ...data, documents: data.documents.map((x) => (x.id === doc.id ? { ...x, ...eintrag } : x)) } : data;
    zustaendigkeit.current = zustaendigkeitNeuerLaeufe(daten, [{ bisher: run, steps }]);
    return neuerIndexStarten(run.id, {
      index,
      grund,
      eingangSoll: eingangSoll || null,
      ablauf,
      eintrag,
      plaene: mitlaufend.length > 0 ? planIndizes : undefined,
    });
  };

  const eingangHinweis = [
    doc?.eingangSoll ? `Bisher ${formatDate(doc.eingangSoll)}.` : '',
    'Soll-Termin des ersten Schritts im neuen Planlauf; gilt fortan für den Eintrag – leer: Termine ab heute.',
    mitlaufend.length > 0 ? 'Die mitlaufenden Pläne übernehmen es.' : '',
    eingangSoll && eingangSoll < today()
      ? 'Das Datum liegt in der Vergangenheit – der erste Schritt wäre sofort überfällig.'
      : '',
  ]
    .filter(Boolean)
    .join(' ');

  const felder = (
    <>
      <Field
        label={`${worte.label} des neuen Planlaufs`}
        hint={`Der Eintrag erhält ${worte.label} „${index.trim() || '…'}“; der neue Planlauf beginnt von vorn.${
          bisherIndex ? ` Bisher ${bisherIndex}.` : ''
        }`}
      >
        <TextInput
          id={feldId}
          value={index}
          onChange={setIndex}
          autoFocus
          placeholder={indexBeispiel(bisherIndex)}
          {...indexFehler(index, bisherIndex, `${feldId}-meldung`)}
        />
        <IndexHinweis bisher={bisherIndex} neu={index} label={worte.label} id={`${feldId}-meldung`} />
      </Field>
      {doc ? (
        <Field
          label={doc.kind === 'verzeichnis' ? 'Eingang Soll der neuen Ausgabe' : 'Eingang Soll des neuen Index'}
          hint={eingangHinweis}
        >
          <TextInput value={eingangSoll} onChange={setEingangSoll} type="date" />
        </Field>
      ) : null}
      {mitlaufend.length > 0 ? (
        <Field
          label={`Pläne der Ausgabe (${mitlaufend.length})`}
          hint="Sie laufen im Planlauf des Verzeichnisses mit. Neuer Index leer: Der Index des Plans bleibt."
        >
          <div className="divide-y divide-linie rounded-2xl bg-flaeche px-4">
            {mitlaufend.map((x) => (
              <div key={x.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2">
                <div className="min-w-0 flex-1">
                  <div className="font-medium [overflow-wrap:anywhere]">{planName(x)}</div>
                  {x.nummer && x.titel ? (
                    <div className="text-[12.5px] text-zweitrangig [overflow-wrap:anywhere]">{x.titel}</div>
                  ) : null}
                </div>
                {/* text-tinte: der getippte Index in Schriftfarbe – sonst erbte das Feld das Grau von `.field label` */}
                <label className="flex items-center gap-2 text-[12.5px] text-tinte">
                  <span className="text-gedaempft">Neuer Index</span>
                  <TextInput
                    value={planIndex[x.id] ?? ''}
                    onChange={(v) => setPlanIndex((alt) => ({ ...alt, [x.id]: v }))}
                    vorschlag={x.index.trim() || undefined}
                    placeholder={x.index.trim() ? undefined : 'ohne'}
                    aria-label={`Neuer Index für ${planName(x)}`}
                    style={{ width: 96 }}
                  />
                </label>
                <IndexHinweis bisher={x.index} neu={planIndex[x.id] ?? ''} />
              </div>
            ))}
          </div>
        </Field>
      ) : null}
      {herausgeloest.length > 0 ? (
        <Callout icon="i">
          Mit eigenem Planlauf herausgelöst:{' '}
          {herausgeloest.map((x) => `${planName(x)} (${x.index.trim() ? `Index ${x.index.trim()}` : 'ohne Index'})`).join(', ')}.
          Ihren neuen Index erfassen Sie einzeln über „Neuer Index …“.
        </Callout>
      ) : null}
      <Field
        label="Workflow des neuen Planlaufs"
        hint={
          vorlage
            ? vorlage.beschreibung || `Alle ${vorlage.steps.length} Schritte von vorn.`
            : 'In der Regel durchläuft der neue Index den ganzen Workflow – dieselben Schritte wie bisher, samt den Anpassungen dieses Planlaufs.'
        }
      >
        <Select
          value={workflow}
          onChange={setWorkflow}
          options={[
            { value: WIE_BISHER, label: `Wie bisher: „${laufWorkflowName(run, data.templates)}“ (${run.steps.length} Schritte)` },
            // Projektvarianten zuerst und gekennzeichnet – wie im Eintragsdialog
            ...workflowOptionen(vorlagen),
          ]}
        />
      </Field>
    </>
  );

  const meldung = () =>
    mitZustaendigkeitsText(
      `Neuer Planlauf mit ${worte.label} ${index.trim()} gestartet${
        planIndizesZahl > 0 ? ` – ${planIndizesZahl} ${planIndizesZahl === 1 ? 'Plan' : 'Pläne'} mit neuem Index` : ''
      }.`,
      zustaendigkeit.current,
    );

  return { felder, pruefen, starten, index: index.trim(), meldung };
}

export function NeuerIndexDialog({
  run,
  doc,
  vorschlag,
  eintrag,
  onClose,
  onNeuerLauf,
}: {
  /** Der aktuelle Lauf des Eintrags – laufend oder abgeschlossen – bzw. sein ersatzlos abgebrochener. */
  run: PlanRun;
  doc: PlanDocument;
  /** Vorbelegung aus dem Eintragsdialog (geänderter Index, Eingang Soll). */
  vorschlag?: { index?: string; eingangSoll?: string };
  /** Weitere geänderte Stammdaten aus dem Eintragsdialog – gelten mit dem neuen Index. */
  eintrag?: Partial<PlanDocument>;
  onClose: () => void;
  /** Nach dem Start: öffnet den neuen Planlauf. */
  onNeuerLauf: (runId: ID) => void;
}) {
  const toast = useToast();
  const formular = useNeuerIndexFormular(run, doc, vorschlag);
  const worte = indexWorte(doc);
  const laufend = run.status === 'laufend';
  const [grund, setGrund] = useState('');

  const starten = () => {
    if (!formular.pruefen()) return;
    if (laufend && !grund.trim()) {
      toast('Bitte einen Grund angeben – der laufende Planlauf wird abgebrochen.');
      return;
    }
    const id = formular.starten(grund, eintrag);
    if (!id) return;
    toast(formular.meldung());
    onClose();
    onNeuerLauf(id);
  };

  return (
    <Modal
      titel={worte.neu}
      sub={run.name}
      onClose={onClose}
      klickDanebenSchliesst={false}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Abbrechen
          </button>
          <button type="button" className="btn btn-primary" onClick={starten}>
            Neuen Planlauf starten
          </button>
        </>
      }
    >
      <div className="stack" style={{ gap: 14 }}>
        <Callout icon="i">
          {laufend
            ? `Der laufende Planlauf „${run.name}“ wird abgebrochen (${worte.neuKlein}) und bleibt zum Nachschlagen erhalten.`
            : run.status === 'abgebrochen'
              ? `Der Planlauf „${run.name}“ bleibt ersatzlos abgebrochen und zum Nachschlagen erhalten.`
              : `Der Planlauf „${run.name}“ bleibt abgeschlossen – mit seinem Ist und Terminnachweis – und erhält den Vermerk „ersetzt durch ${worte.label} ${formular.index || '…'}“.`}{' '}
          Für {worte.label} {formular.index || '…'} beginnt ein neuer Planlauf; beide stehen unter „Indexstände“ am
          Eintrag.
        </Callout>
        {formular.felder}
        <Field
          label={laufend ? 'Grund des Abbruchs' : 'Anlass der Änderung'}
          hint={
            laufend
              ? 'Pflicht – steht am bisherigen und am neuen Planlauf'
              : run.status === 'abgebrochen'
                ? // Der ersatzlos abgebrochene Lauf bleibt, wie er ist
                  'optional – steht am neuen Planlauf'
                : 'optional – steht am bisherigen und am neuen Planlauf'
          }
        >
          <TextArea
            value={grund}
            onChange={setGrund}
            rows={2}
            placeholder={laufend ? 'z.B. Planinhalt geändert, Neuvorlage erforderlich' : 'z.B. Planänderung nach Genehmigung'}
          />
        </Field>
      </div>
    </Modal>
  );
}

/**
 * Rückfrage beim Speichern des Eintragsdialogs, wenn sich der Index eines
 * Eintrags mit aktuellem eigenem Planlauf – oder mit ersatzlos abgebrochenem
 * (dieselbe Regel wie im Planlisten-Import) – geändert hat: nur berichtigen
 * (etwa ein Schreibfehler) oder neuer Index mit neuem Planlauf
 * (NeuerIndexDialog). Ohne Index gibt es keinen neuen Planlauf – dann bleibt
 * nur das Berichtigen.
 */
export function IndexFrage({
  run,
  doc,
  eintrag,
  onClose,
  onBerichtigen,
  onNeuerIndex,
}: {
  /** Der aktuelle eigene Lauf des Eintrags bzw. sein ersatzlos abgebrochener. */
  run: PlanRun;
  doc: PlanDocument;
  /** Nummer, Titel und Index, wie sie im Eintragsdialog stehen. */
  eintrag: { nummer: string; titel: string; index: string };
  onClose: () => void;
  onBerichtigen: () => void;
  onNeuerIndex: () => void;
}) {
  const worte = indexWorte(doc);
  const laufend = run.status === 'laufend';
  const abgebrochen = run.status === 'abgebrochen';
  const bisher = (doc.index ?? '').trim();
  const neu = eintrag.index.trim();
  const neuerName = planlaufName({ ...eintrag, kind: doc.kind, index: neu });

  return (
    <Modal
      titel={`${worte.label} geändert`}
      sub={run.name}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Zurück
          </button>
          <button type="button" className={neu ? 'btn btn-outline' : 'btn btn-primary'} onClick={onBerichtigen}>
            Nur berichtigen
          </button>
          {neu ? (
            <button type="button" className="btn btn-primary" onClick={onNeuerIndex}>
              {worte.neu} – neuer Planlauf …
            </button>
          ) : null}
        </>
      }
    >
      <div className="stack" style={{ gap: 12 }}>
        <p>
          {worte.label} {bisher || 'ohne'} → {neu || 'ohne'}. Zum Eintrag gehört der{' '}
          {laufend ? 'laufende' : abgebrochen ? 'ersatzlos abgebrochene' : 'abgeschlossene'} Planlauf „{run.name}“.
          Wie soll die Änderung gelten?
        </p>
        <div className="rounded-2xl bg-flaeche px-4 py-3">
          <div className="font-semibold">Nur berichtigen</div>
          <div className="text-[12.5px] text-zweitrangig">
            {abgebrochen
              ? 'Etwa ein Schreibfehler: Nur der Eintrag ändert sich, der abgebrochene Planlauf bleibt, wie er ist.'
              : `${
                  laufend
                    ? 'Etwa ein Schreibfehler: Der Planlauf läuft unverändert weiter'
                    : 'Etwa ein Schreibfehler: Der Planlauf bleibt unverändert abgeschlossen'
                } und heißt künftig „${neuerName}“.`}
          </div>
        </div>
        {neu ? (
          <div className="rounded-2xl bg-flaeche px-4 py-3">
            <div className="font-semibold">{worte.neu} – neuer Planlauf</div>
            <div className="text-[12.5px] text-zweitrangig">
              {laufend
                ? `Der Plan wurde geändert: Der laufende Planlauf wird abgebrochen (${worte.neuKlein}) und bleibt zum Nachschlagen erhalten.`
                : abgebrochen
                  ? 'Der Plan wird wieder verfolgt: Der abgebrochene Planlauf bleibt zum Nachschlagen erhalten.'
                  : `Der Plan wurde geändert: Der abgeschlossene Planlauf bleibt mit seinem Ist erhalten und erhält den Vermerk „ersetzt durch ${worte.label} ${neu}“.`}{' '}
              Für {worte.label} {neu} beginnt ein neuer Planlauf – Eingang Soll und Workflow im nächsten Schritt.
            </div>
          </div>
        ) : (
          <div className="text-[12.5px] text-gedaempft">
            Ohne {worte.label} gibt es keinen neuen Planlauf – dafür im Eintrag {worte.label === 'Index' ? 'den neuen' : 'die neue'}{' '}
            {worte.label} angeben.
          </div>
        )}
      </div>
    </Modal>
  );
}
