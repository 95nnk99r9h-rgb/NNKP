/**
 * Reiter „Pflichtenheft“ im Projekt: Ein Assistent (`PflichtenheftAssistent`)
 * erstellt das Pflichtenheft aus der Vorlage des Geschäftsbereichs; danach
 * lassen sich Deckblatt, Kapitel und Anlagen bearbeiten. „Als PDF ausgeben“
 * vermerkt die Ausgabe (`AusgabeDialog`) – „Zuletzt geändert“ und der
 * Änderungsindex entstehen daraus, nicht von Hand.
 * Ansprechpartner kommen aus den Funktionen des Projekts (Reiter „Funktion“),
 * Projekt- und Stammdaten aus den Einstellungen des Projekts; im Text stehen
 * sie als farbige Platzhalter. „Vorschau“ zeigt das Dokument so, wie es
 * gedruckt wird – nach Änderungen als „Entwurf“ statt mit der letzten Ausgabe;
 * „Als PDF ausgeben“ öffnet den Druckdialog (domain/pflichtenheft.ts). Welche
 * Ausgabe gilt und wie viele Änderungen es seither gab, steht oben neben
 * „Bearbeiten/Vorschau“ (`ausgabeZeile`).
 *
 * Oben steht die Liste „Vor der Ausgabe prüfen“ (`PruefListe`, Punkte aus
 * `pflichtenheftPruefen`): zuerst Verweise auf entfallene Kapitel (gedruckt
 * „?“) und unbekannte Platzhalter, dann Kapitel ohne Text und verwendete
 * Workflows ohne Anlage, leere Stammdaten im Text, Abschnitte ohne Person,
 * Ansprechpartner ohne Telefon und E-Mail, entfallene Workflows, der Code des
 * Projekts in der Plancodierung und besetzte Funktionen ohne Abschnitt – jede
 * Zeile springt zur Stelle (`springen`).
 * Im Abschnitt „Ansprechpartner“ sind die Funktionen nach Art gegliedert,
 * besetzte nennen ihre Personen.
 *
 * Kapitel tragen feste Schlüssel; Verweise auf sie stehen als Platzhalter im
 * Text („Kapitel …“ in der Leiste) und folgen ihrer Nummer. Wer ein Kapitel
 * entfernt, auf das verwiesen wird, erfährt es in der Rückfrage. Ein Kapitel
 * verschiebt sich mit seinen Unterkapiteln (`abschnittVerschieben`); beim
 * Entfernen fragt `KapitelEntfernen`, ob sie mitgehen. „Aus der
 * Vorlage einfügen …“ holt einen entfernten Abschnitt der Vorlage zurück,
 * „Text der Vorlage wiederherstellen“ setzt einen überschriebenen Text zurück.
 *
 * „Letzte Ausgabe zurücknehmen“ (Karte „Ausgaben und Änderungsindex“, mit
 * Rückfrage) behebt einen abgebrochenen Druck oder einen Fehlklick: Die
 * jüngste Ausgabe entfällt, ihr vorheriger Stand gilt wieder.
 *
 * Ganz unten löscht „Pflichtenheft löschen“ (mit Rückfrage, die die verlorenen
 * Ausgaben nennt) das Pflichtenheft; danach lässt sich mit dem Assistenten ein
 * neues erstellen.
 *
 * Längere Eingaben speichert die Seite verzögert (`useEntwurf`), damit nicht
 * jeder Tastendruck den ganzen Bestand schreibt.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  PFLICHTENHEFT_LOGO,
  PFLICHTENHEFT_STIL,
  abschnittVerschieben,
  ansprechpartnerEinfuegen,
  ansprechpartnerZeilen,
  ausVorlageEinfuegen,
  ausgabeText,
  auswahlAngepasst,
  eigenerKontakt,
  eigenerSchluessel,
  fehlendeVorlageAbschnitte,
  kapitelNummern,
  kapitelVor,
  letzteAenderung,
  offeneAenderungen,
  pflichtenheftAufbereiten,
  pflichtenheftHtml,
  pflichtenheftPruefen,
  platzhalterWerte,
  unterkapitelVon,
  unterschriftVorgabe,
  unterschriftWert,
  UNTERSCHRIFT_LABEL,
  verweiseAuf,
  verwendeteWorkflows,
  vorlageText,
  waehlbareWorkflows,
  type PruefZiel,
} from '../../../domain/pflichtenheft';
import { projektCodeFehlt } from '../../../domain/plancodierung';
import {
  GESCHAEFTSBEREICHE,
  funktionsName,
  geschaeftsbereichVon,
  type Contact,
  type GeschaeftsbereichId,
  type Pflichtenheft,
  type PflichtenheftAbschnitt,
  type Project,
} from '../../../domain/types';
import type { ProjektTab } from '../../../lib/router';
import { artVon, funktionenVergleich, nachArt } from '../../../../../gemeinsam/funktionskatalog';
import { angemeldetAlsOeffnen } from '../../../../../gemeinsam/AngemeldetAls';
import { newId, useStore } from '../../../store/store';
import { bildAlsDatenUrl, htmlDokument, querformatImDruck } from '../../../../../shared/print';
import { Icon } from '../../../../../shared/icons';
import { listenEintrag } from '../../../../../shared/bewegung';
import { formatDate } from '../../../../../shared/dates';
import { fokusInListeHalten } from '../../../../../shared/fokus';
import { AufklappMenue } from '../../../../../shared/menue';
import type { BausteinVerzeichnis } from '../../../../../shared/bausteinEditor';
import { Badge, Callout, Card, CardHeader, ConfirmDialog, EmptyState, Field, Modal, Segmented } from '../../../../../shared/ui';
import { useToast } from '../../../../../shared/toast';
import { PlancodierungKarte } from './PlancodierungKarte';
import { PflichtenheftAssistent } from './Assistent';
import { AusgabeDialog } from './AusgabeDialog';
import { PruefListe } from './Pruefliste';
import { ART_LABEL, BildWahl, EntwurfFeld, PlatzhalterText, UnterschriftFelder, kapitelZiele, usePlatzhalterBausteine, type KapitelZiel } from './bausteine';
import './pflichtenheft.css';

type Ansicht = 'bearbeiten' | 'vorschau';

export function PflichtenheftSeite({ project, gotoTab }: { project: Project; gotoTab: (t: ProjektTab) => void }) {
  const { data, pflichtenheftAendern, pflichtenheftLoeschen } = useStore();
  const toast = useToast();
  const [loeschen, setLoeschen] = useState(false);
  // Nach dem Löschen verschwindet der Knopf – der Fokus geht an „Pflichtenheft erstellen“
  const [geloescht, setGeloescht] = useState(false);
  const erstellenKnopf = useRef<HTMLButtonElement>(null);
  const [ansicht, setAnsicht] = useState<Ansicht>('bearbeiten');
  const [assistent, setAssistent] = useState(false);
  const [ausgabe, setAusgabe] = useState(false);
  // Aufgeklappter Abschnitt – hier, damit die Prüfliste ihn öffnen kann
  const [offen, setOffen] = useState<string | null>(null);
  // Logo der Seiten – für die Vorschau; so liegt es auch beim Druck schon bereit
  const [logo, setLogo] = useState('');
  useEffect(() => {
    let aktiv = true;
    void bildAlsDatenUrl(PFLICHTENHEFT_LOGO).then((url) => aktiv && setLogo(url));
    return () => {
      aktiv = false;
    };
  }, []);
  const ph = useMemo(() => (project.pflichtenheft ? pflichtenheftAufbereiten(project.pflichtenheft) : null), [project.pflichtenheft]);
  const aendern = (fn: (p: Pflichtenheft) => Pflichtenheft) => pflichtenheftAendern(project.id, fn);

  useEffect(() => {
    if (geloescht && !ph) {
      erstellenKnopf.current?.focus();
      setGeloescht(false);
    }
  }, [geloescht, ph]);

  const werte = useMemo(() => (ph ? platzhalterWerte(data, project, ph) : {}), [data, project, ph]);
  const bausteine = usePlatzhalterBausteine(werte, ph);
  const punkte = useMemo(() => (ph ? pflichtenheftPruefen(data, project, ph) : []), [data, project, ph]);
  // Was sich seit der letzten Ausgabe geändert hat – für die Zeile oben, die Vorschau und die Karte der Ausgaben
  const aenderungen = useMemo(() => (ph ? offeneAenderungen(data, project, ph) : []), [data, project, ph]);
  const gb = GESCHAEFTSBEREICHE.find((g) => g.id === geschaeftsbereichVon(project.stammdaten?.geschaeftsbereich ?? ''))!;

  if (!ph) {
    return (
      <>
        <Card>
          <EmptyState
            icon="pflichtenheft"
            titel="Noch kein Pflichtenheft"
            text="Ein Assistent führt in wenigen Schritten durch das Erstellen – Geschäftsbereich, Stammdaten, Deckblatt, Ansprechpartner und Planläufe, vorausgefüllt aus dem Projekt. Texte und Anlagen lassen sich danach hier anpassen."
            action={
              <button type="button" className="btn btn-primary" ref={erstellenKnopf} onClick={() => setAssistent(true)}>
                <Icon name="plus" size={14} /> Pflichtenheft erstellen
              </button>
            }
          />
        </Card>
        {assistent ? <PflichtenheftAssistent project={project} onClose={() => setAssistent(false)} /> : null}
      </>
    );
  }

  const ohneCode = projektCodeFehlt(ph.plancodierung);
  /** Zur Kategorie „Projekt“ der Plancodierung: wählen, hinscrollen, Fokus auf ihr Glied. */
  const zumProjektCode = () => {
    if (!ohneCode) return;
    setAnsicht('bearbeiten');
    requestAnimationFrame(() => {
      const glied = document.querySelector<HTMLElement>(`[data-pc-kategorie="${ohneCode.kategorie.id}"]`);
      if (!glied) return;
      glied.click();
      glied.closest('.card')?.scrollIntoView({ block: 'start', behavior: 'smooth' });
      glied.focus({ preventScroll: true });
    });
  };
  /** Sprung aus der Prüfliste an die Stelle, an der die Angabe nachzutragen ist. */
  const springen = (ziel: PruefZiel) => {
    switch (ziel.art) {
      case 'stammdaten':
        gotoTab('einstellungen');
        zuElement('#projekt-stammdaten', FOKUSSIERBAR);
        return;
      case 'projektdaten':
        gotoTab('einstellungen');
        zuElement('#projekt-projektdaten', 'button');
        return;
      case 'funktionen':
        gotoTab('rollen');
        return;
      case 'angemeldet':
        angemeldetAlsOeffnen();
        return;
      case 'plancodierung':
        zumProjektCode();
        return;
      case 'abschnitt':
        setAnsicht('bearbeiten');
        setOffen(ziel.id);
        zuElement(`[data-phe-abschnitt="${ziel.id}"]`, '.phe-kapitel-titel');
        return;
      case 'deckblatt':
        setAnsicht('bearbeiten');
        zuElement('#phe-deckblatt', FOKUSSIERBAR);
        return;
      case 'anlagen':
        setAnsicht('bearbeiten');
        zuElement('#phe-anlagen', FOKUSSIERBAR);
        return;
      case 'luecke':
        zuElement(`[data-phe-luecke="${CSS.escape(ziel.name)}"]`, '.phe-pruef-knopf');
        return;
    }
  };
  /** A-21: Eine besetzte Funktion in einen Abschnitt „Ansprechpartner“ aufnehmen – ohne Abschnitt in einen neuen hinter den übrigen. */
  const aufnehmen = (name: string, abschnittId: string | null) => {
    if (abschnittId) {
      const ziel = ph.abschnitte.find((a) => a.id === abschnittId);
      aendern((p) => ({
        ...p,
        abschnitte: p.abschnitte.map((a) => (a.id === abschnittId ? { ...a, funktionen: [...a.funktionen, name] } : a)),
      }));
      toast(`„${name}“ in „${ziel?.titel.trim() || 'Ansprechpartner'}“ aufgenommen.`);
      return;
    }
    const id = newId('phab');
    aendern((p) => ansprechpartnerEinfuegen(p, id, name, [name]));
    toast(`Abschnitt „${name}“ angelegt.`);
  };
  const nummern = kapitelNummern(ph.abschnitte);
  const ansprechpartner = ph.abschnitte
    .filter((a) => a.art === 'ansprechpartner')
    .map((a) => ({ id: a.id, nummer: nummern.get(a.id)!, titel: a.titel.trim() || 'Ohne Titel' }));

  return (
    <div className="stack">
      <div className="row-between wrap" style={{ gap: 10 }}>
        <div className="row wrap max-sm:w-full" style={{ gap: '6px 12px' }}>
          <Segmented<Ansicht>
            value={ansicht}
            onChange={setAnsicht}
            options={[
              { value: 'bearbeiten', label: 'Bearbeiten' },
              { value: 'vorschau', label: 'Vorschau' },
            ]}
          />
          <span className="small muted">{ausgabeZeile(ph, aenderungen.length)}</span>
        </div>
        <div className="row wrap" style={{ gap: 8 }}>
          <button type="button" className="btn btn-primary" onClick={() => setAusgabe(true)}>
            <Icon name="drucken" size={14} /> Als PDF ausgeben
          </button>
        </div>
      </div>

      {!querformatImDruck() ? (
        <Callout icon="!" ton="warn">
          Dieser Browser kann im Druck nicht zwischen Hoch- und Querformat wechseln – Ablaufdiagramme und Plancodierung
          stünden im Hochformat. Für die PDF-Ausgabe bitte Microsoft Edge oder Google Chrome verwenden.
        </Callout>
      ) : null}

      <PruefListe punkte={punkte} onSpringen={springen} zuordnen={{ abschnitte: ansprechpartner, aufnehmen }} />

      {ansicht === 'vorschau' ? (
        <Card>
          <iframe
            className="phe-vorschau"
            title="Vorschau des Pflichtenhefts"
            srcDoc={htmlDokument('Pflichtenheft', pflichtenheftHtml(data, project, ph, { logo, entwurf: aenderungen.length > 0 }), PFLICHTENHEFT_STIL)}
          />
        </Card>
      ) : (
        <>
          <DeckblattKarte project={project} ph={ph} aendern={aendern} bausteine={bausteine} />
          <KapitelKarte
            project={project}
            ph={ph}
            aendern={aendern}
            bausteine={bausteine}
            gotoTab={gotoTab}
            gb={gb.id}
            offen={offen}
            setOffen={setOffen}
          />
          <AnlagenKarte project={project} ph={ph} aendern={aendern} bausteine={bausteine} />
          <PlancodierungKarte project={project} ph={ph} aendern={aendern} />
          <AusgabenKarte project={project} ph={ph} aendern={aendern} offen={aenderungen} />
          <Card>
            <CardHeader
              titel="Pflichtenheft löschen"
              sub="Entfernt Texte, Plancodierung, Ausgaben und Änderungsindex – G-Nummer und Stammdaten bleiben am Projekt"
            />
            <div className="card-pad">
              <button type="button" className="btn btn-danger" onClick={() => setLoeschen(true)}>
                <Icon name="loeschen" size={14} /> Pflichtenheft löschen
              </button>
            </div>
          </Card>
        </>
      )}

      {ausgabe ? <AusgabeDialog project={project} ph={ph} punkte={punkte} onSpringen={springen} onClose={() => setAusgabe(false)} /> : null}
      {loeschen ? (
        <ConfirmDialog
          titel="Pflichtenheft löschen?"
          text={`${loeschUmfang(project.name, ph)} G-Nummer und Stammdaten bleiben am Projekt; ein neues Pflichtenheft lässt sich danach wieder erstellen.`}
          onConfirm={() => {
            pflichtenheftLoeschen(project.id);
            setGeloescht(true);
            toast('Pflichtenheft gelöscht.');
          }}
          onClose={() => setLoeschen(false)}
        />
      ) : null}
    </div>
  );
}

/** Was den Fokus nehmen kann – das erste davon erhält ihn nach einem Sprung in eine Karte. */
const FOKUSSIERBAR = 'input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [contenteditable="true"], button:not([disabled])';

/**
 * Lage eines Elements ohne laufende Verschiebungen (`transform`): Klappt über
 * dem Ziel ein Abschnitt zu, gleitet es noch an seinen Platz (`listenEintrag`)
 * – `scrollIntoView` rollte dorthin, wo es gerade zu sehen ist.
 */
function lageOben(el: HTMLElement): number {
  let y = 0;
  for (let e: HTMLElement | null = el; e; e = e.offsetParent as HTMLElement | null) y += e.offsetTop;
  return y;
}

/**
 * Sprungziel suchen, hinrollen und den Fokus setzen – erst im nächsten Bild
 * (ein Dialog gibt den Fokus beim Schließen noch an seinen Öffner zurück) und
 * bis zu 20 Bilder lang, solange sich die Ansicht noch aufbaut. Mit
 * `markieren` ist der Text des Felds markiert: Lostippen ersetzt ihn.
 */
function zuElement(selektor: string, fokus?: string, markieren = false, versuche = 20) {
  requestAnimationFrame(() => {
    const el = document.querySelector<HTMLElement>(selektor);
    if (!el) {
      if (versuche > 0) zuElement(selektor, fokus, markieren, versuche - 1);
      return;
    }
    const rahmen = el.closest<HTMLElement>('.content');
    if (rahmen) rahmen.scrollTo({ top: lageOben(el) - lageOben(rahmen), behavior: 'smooth' });
    else el.scrollIntoView({ block: 'start', behavior: 'smooth' });
    const ziel = fokus ? el.querySelector<HTMLElement>(fokus) : el;
    ziel?.focus({ preventScroll: true });
    if (markieren && ziel instanceof HTMLInputElement) ziel.select();
  });
}

/** Zeile oben im Reiter: welche Ausgabe gilt und ob sich seither etwas geändert hat. */
function ausgabeZeile(ph: Pflichtenheft, aenderungen: number): string {
  if (ph.ausgaben.length === 0) return 'Noch nicht ausgegeben';
  // Ältere Bestände ohne festgehaltenen Stand: Änderungen sind nicht bekannt
  if (!ph.stand) return ausgabeText(ph);
  const seither = aenderungen === 0 ? 'keine Änderungen' : aenderungen === 1 ? '1 Änderung' : `${aenderungen} Änderungen`;
  return `${ausgabeText(ph)} · ${seither} seither`;
}

/** Was „Pflichtenheft löschen“ mitnimmt – mit der Zahl der vermerkten Ausgaben, die verloren gehen. */
function loeschUmfang(name: string, ph: Pflichtenheft): string {
  const n = ph.ausgaben.length;
  if (n === 0) return `Das Pflichtenheft von „${name}“ wird mit allen Texten und der Plancodierung gelöscht; ausgegeben wurde es noch nicht.`;
  if (n === 1)
    return `Das Pflichtenheft von „${name}“ wird mit allen Texten, der Plancodierung und seiner einen Ausgabe (Aufstellung vom ${formatDate(ph.ausgaben[0].datum)}) gelöscht.`;
  return `Das Pflichtenheft von „${name}“ wird mit allen Texten, der Plancodierung, allen ${n} Ausgaben und dem Änderungsindex gelöscht – zuletzt ausgegeben am ${formatDate(ph.ausgaben[n - 1].datum)}.`;
}

type KartenProps = {
  project: Project;
  ph: Pflichtenheft;
  aendern: (fn: (p: Pflichtenheft) => Pflichtenheft) => void;
  bausteine: BausteinVerzeichnis;
};

/* ------------------------------------------------------------------ */
/* Deckblatt                                                           */
/* ------------------------------------------------------------------ */

function DeckblattKarte({ project, ph, aendern, bausteine }: KartenProps) {
  const { data } = useStore();
  const geaendert = unterschriftWert(data, project, ph, 'geaendert');
  return (
    <Card id="phe-deckblatt">
      <CardHeader titel="Deckblatt" sub="Titel, Text, Bild und Unterschriften – leere Felder füllt KaPlan aus den Kontakten" />
      <div className="card-pad stack">
        <Field label="Titel" full>
          <PlatzhalterText
            wert={ph.titel}
            onChange={(v) => aendern((p) => ({ ...p, titel: v }))}
            bausteine={bausteine}
            label="Titel"
            einzeilig
            leiste={false}
          />
        </Field>
        <Field label="Text unter dem Titel" full>
          <PlatzhalterText
            wert={ph.deckblatt}
            onChange={(v) => aendern((p) => ({ ...p, deckblatt: v }))}
            bausteine={bausteine}
            label="Text unter dem Titel"
            zeilen={4}
          />
        </Field>
        <div className="field">
          <label>Bild</label>
          <BildWahl wert={ph.titelbild} onChange={(url) => aendern((p) => ({ ...p, titelbild: url }))} />
        </div>
        {(['aufgestellt', 'freigegeben'] as const).map((art) => (
          <UnterschriftFelder
            key={art}
            label={UNTERSCHRIFT_LABEL[art]}
            wert={ph[art]}
            vorgabe={unterschriftVorgabe(data, project, ph, art)}
            onChange={(patch) => aendern((p) => ({ ...p, [art]: { ...p[art], ...patch } }))}
          />
        ))}
        <div className="phe-unterschrift">
          <div className="phe-unterschrift-titel">{UNTERSCHRIFT_LABEL.geaendert}</div>
          <div className="small muted">
            {letzteAenderung(ph)
              ? `${[geaendert.ort, geaendert.datum ? formatDate(geaendert.datum) : ''].filter(Boolean).join(', ')} · ${geaendert.funktion} · ${geaendert.name}`
              : 'Erscheint, sobald das Pflichtenheft nach Änderungen erneut ausgegeben wird.'}
          </div>
        </div>
      </div>
    </Card>
  );
}


/* ------------------------------------------------------------------ */
/* Kapitel                                                             */
/* ------------------------------------------------------------------ */

function KapitelKarte({
  project,
  ph,
  aendern,
  bausteine,
  gotoTab,
  gb,
  offen,
  setOffen,
}: KartenProps & {
  gotoTab: (t: ProjektTab) => void;
  gb: GeschaeftsbereichId;
  offen: string | null;
  setOffen: (id: string | null) => void;
}) {
  const toast = useToast();
  const [loeschenId, setLoeschenId] = useState<string | null>(null);
  const vorlageKnopf = useRef<HTMLButtonElement>(null);
  const kapitelListe = useRef<HTMLDivElement>(null);
  const [vorlageMenue, setVorlageMenue] = useState(false);
  const nummern = kapitelNummern(ph.abschnitte);
  const kapitel = kapitelZiele(ph);
  const fehlend = fehlendeVorlageAbschnitte(ph, gb);
  const ausVorlage = (schluessel: string, titel: string) => {
    const id = newId('phab');
    aendern((p) => ausVorlageEinfuegen(p, gb, schluessel, id));
    setOffen(id);
    zuElement(`[data-phe-abschnitt="${id}"]`, '.phe-kapitel-titel');
    toast(`„${titel}“ aus der Vorlage eingefügt.`);
  };

  /** Der zu entfernende Abschnitt, ein Kapitel mit seinen Unterkapiteln. */
  const loeschen = ph.abschnitte.find((a) => a.id === loeschenId);
  const zuLoeschen = loeschen ? [loeschen, ...unterkapitelVon(ph.abschnitte, ph.abschnitte.indexOf(loeschen))] : [];

  const abschnittAendern = (id: string, patch: Partial<PflichtenheftAbschnitt>) =>
    aendern((p) => ({ ...p, abschnitte: p.abschnitte.map((a) => (a.id === id ? { ...a, ...patch } : a)) }));
  const verschieben = (id: string, richtung: -1 | 1, pfeil: HTMLButtonElement) => {
    aendern((p) => ({ ...p, abschnitte: abschnittVerschieben(p.abschnitte, id, richtung) }));
    pfeilFokusHalten(pfeil);
  };
  const gesperrt = (id: string, richtung: -1 | 1) => abschnittVerschieben(ph.abschnitte, id, richtung) === ph.abschnitte;
  const entfernen = (ids: string[]) => {
    // Die Zeile verschwindet mit ihrem Knopf – der Fokus geht an den der nächsten, die bleibt
    fokusInListeHalten(kapitelListe.current?.querySelector<HTMLElement>(`[data-phe-abschnitt="${loeschenId}"] [data-entfernen]`) ?? null, '[data-entfernen]');
    aendern((p) => ({ ...p, abschnitte: p.abschnitte.filter((x) => !ids.includes(x.id)) }));
  };
  const hinzufuegen = (art: 'text' | 'ansprechpartner') => {
    const id = newId('phab');
    if (art === 'ansprechpartner') aendern((p) => ansprechpartnerEinfuegen(p, id, 'Ansprechpartner', []));
    else {
      const neu: PflichtenheftAbschnitt = {
        id,
        art,
        ebene: 1,
        schluessel: eigenerSchluessel(id),
        titel: 'Neues Kapitel',
        text: '',
        funktionen: [],
        kontaktIds: [],
      };
      // Vor das Anlagenverzeichnis, das am Ende bleibt
      aendern((p) => {
        const anlagen = p.abschnitte.findIndex((a) => a.art === 'anlagen');
        const liste = [...p.abschnitte];
        liste.splice(anlagen < 0 ? liste.length : anlagen, 0, neu);
        return { ...p, abschnitte: liste };
      });
    }
    setOffen(id);
    // Der neue Abschnitt steht meist weit unter dem Knopf – hinrollen, Lostippen ersetzt den Vorgabetitel
    zuElement(`[data-phe-abschnitt="${id}"]`, '.phe-abschnitt input', true);
  };

  return (
    <Card>
      <CardHeader
        titel="Kapitel"
        sub="Nummern entstehen aus der Reihenfolge – Ansprechpartner aus den Funktionen des Projekts"
        actions={
          <div className="row wrap" style={{ gap: 6 }}>
            <button type="button" className="btn btn-outline btn-sm" onClick={() => hinzufuegen('text')}>
              <Icon name="plus" size={13} /> Kapitel
            </button>
            <button type="button" className="btn btn-outline btn-sm" onClick={() => hinzufuegen('ansprechpartner')}>
              <Icon name="plus" size={13} /> Ansprechpartner
            </button>
            {fehlend.length > 0 ? (
              <button
                ref={vorlageKnopf}
                type="button"
                className="btn btn-outline btn-sm"
                aria-haspopup="menu"
                aria-expanded={vorlageMenue}
                title="Einen entfernten Abschnitt der Vorlage an seiner Stelle wieder einfügen"
                onClick={() => setVorlageMenue((o) => !o)}
              >
                <Icon name="einfuegen" size={13} /> Aus der Vorlage einfügen …
              </button>
            ) : null}
            {vorlageMenue ? (
              <AufklappMenue
                anker={vorlageKnopf}
                titel="Abschnitte der Vorlage, die fehlen"
                eintraege={fehlend.map((v) => ({
                  key: v.schluessel,
                  inhalt: <span className={v.ebene === 2 ? 'pl-4' : ''}>{v.titel}</span>,
                  onWaehle: () => {
                    setVorlageMenue(false);
                    ausVorlage(v.schluessel, v.titel);
                  },
                }))}
                onSchliessen={(fokusZurueck) => {
                  setVorlageMenue(false);
                  if (fokusZurueck) vorlageKnopf.current?.focus();
                }}
              />
            ) : null}
          </div>
        }
      />
      <div className="phe-kapitel-liste" ref={kapitelListe} data-fokus-liste>
        <AnimatePresence initial={false}>
          {ph.abschnitte.map((a) => {
            const ist = offen === a.id;
            return (
              <motion.div key={a.id} {...listenEintrag} className={`phe-kapitel ${ist ? 'offen' : ''} ebene${a.ebene}`} data-phe-abschnitt={a.id}>
                <div className="phe-kapitel-kopf">
                  <button
                    type="button"
                    className="phe-kapitel-titel"
                    aria-expanded={ist}
                    onClick={() => setOffen(ist ? null : a.id)}
                  >
                    <span className="phe-nr num">{nummern.get(a.id)}</span>
                    <span className="truncate">{a.titel || 'Ohne Titel'}</span>
                    {a.art !== 'text' ? <Badge ton="blue">{ART_LABEL[a.art]}</Badge> : null}
                  </button>
                  <div className="row" style={{ gap: 2 }}>
                    <button
                      type="button"
                      className="btn-icon"
                      data-pfeil
                      disabled={gesperrt(a.id, -1)}
                      onClick={(e) => verschieben(a.id, -1, e.currentTarget)}
                      aria-label={`„${a.titel}“ nach oben`}
                      title="Nach oben"
                    >
                      <Icon name="hoch" size={14} />
                    </button>
                    <button
                      type="button"
                      className="btn-icon"
                      data-pfeil
                      disabled={gesperrt(a.id, 1)}
                      onClick={(e) => verschieben(a.id, 1, e.currentTarget)}
                      aria-label={`„${a.titel}“ nach unten`}
                      title="Nach unten"
                    >
                      <Icon name="runter" size={14} />
                    </button>
                    <button
                      type="button"
                      className="btn-icon"
                      data-entfernen
                      onClick={() => setLoeschenId(a.id)}
                      aria-label={`„${a.titel}“ entfernen`}
                      title="Entfernen"
                    >
                      <Icon name="loeschen" size={14} />
                    </button>
                  </div>
                </div>
                {ist ? (
                  <AbschnittEditor
                    project={project}
                    ph={ph}
                    abschnitt={a}
                    aendern={(patch) => abschnittAendern(a.id, patch)}
                    aendernPh={aendern}
                    bausteine={bausteine}
                    kapitel={kapitel}
                    gb={gb}
                    gotoTab={gotoTab}
                  />
                ) : null}
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
      <GewerkNamen ph={ph} aendern={aendern} />
      {loeschen && zuLoeschen.length > 1 ? (
        <KapitelEntfernen ph={ph} abschnitte={zuLoeschen} gb={gb} onEntfernen={entfernen} onClose={() => setLoeschenId(null)} />
      ) : loeschen ? (
        <ConfirmDialog
          titel="Abschnitt entfernen?"
          text={`„${loeschen.titel.trim() || 'Ohne Titel'}“ wird aus dem Pflichtenheft entfernt; die Nummern der folgenden Kapitel rücken auf. ${folgenText(ph, [loeschen], gb)}`.trim()}
          bestaetigenLabel="Entfernen"
          onConfirm={() => entfernen([loeschen.id])}
          onClose={() => setLoeschenId(null)}
        />
      ) : null}
    </Card>
  );
}

/**
 * Hält den Tastaturfokus nach dem Verschieben am Pfeil. Ist er danach gesperrt
 * (der Abschnitt steht am Rand), geht der Fokus an den anderen Pfeil der Zeile,
 * sonst an ihren Titel – nicht an die Seite.
 */
function pfeilFokusHalten(pfeil: HTMLButtonElement) {
  requestAnimationFrame(() => {
    const aktiv = document.activeElement;
    if (aktiv && aktiv !== document.body && aktiv !== pfeil) return;
    const ziel = pfeil.disabled
      ? (pfeil.parentElement?.querySelector<HTMLElement>('[data-pfeil]:not(:disabled)') ??
        pfeil.closest('.phe-kapitel-kopf')?.querySelector<HTMLElement>('.phe-kapitel-titel'))
      : pfeil;
    ziel?.focus({ preventScroll: true });
  });
}

/**
 * Was das Entfernen sonst nach sich zieht: Stellen, die auf Entfallendes
 * verweisen – dort stünde danach „Kapitel ?“ –, und was „Aus der Vorlage
 * einfügen …“ zurückbringt und was nicht.
 */
function folgenText(ph: Pflichtenheft, entfallende: PflichtenheftAbschnitt[], gb: GeschaeftsbereichId): string {
  const mehrere = entfallende.length > 1;
  const verweise = verweiseAuf(ph, entfallende);
  const ausVorlage = entfallende.filter((a) => vorlageText(gb, a) !== null);
  const eigenerText = ausVorlage.filter((a) => vorlageText(gb, a) !== a.text);
  const eigeneAuswahl = ausVorlage.filter((a) => auswahlAngepasst(gb, ph, a));
  const namen = (liste: PflichtenheftAbschnitt[]) => liste.map((a) => `„${a.titel.trim() || 'Ohne Titel'}“`).join(', ');
  const zurueck = !mehrere
    ? 'holt den Abschnitt bei Bedarf zurück; Verweise gelten dann wieder.'
    : ausVorlage.length === entfallende.length
      ? 'holt die Abschnitte bei Bedarf einzeln zurück; Verweise gelten dann wieder.'
      : 'holt die Abschnitte der Vorlage bei Bedarf einzeln zurück, selbst angelegte nicht; Verweise gelten dann wieder.';
  return [
    verweise.length > 0
      ? `Darauf verweisen noch: ${verweise.map((v) => v.stelle).join(', ')}. Dort stünde danach „Kapitel ?“ – bitte die Verweise anpassen.`
      : '',
    ausVorlage.length > 0 ? `„Aus der Vorlage einfügen …“ ${zurueck}` : '',
    eigenerText.length === 0
      ? ''
      : mehrere
        ? `Zurück kommt der Text der Vorlage, Ihr eigener in ${namen(eigenerText)} geht verloren.`
        : 'Zurück kommt der Text der Vorlage, Ihr eigener geht verloren.',
    eigeneAuswahl.length === 0
      ? ''
      : `Funktionen, Personen und Bezeichnungen, die Sie ${mehrere ? `in ${namen(eigeneAuswahl)}` : 'hier'} angepasst haben, gehen verloren.`,
  ]
    .filter(Boolean)
    .join(' ');
}

/**
 * Rückfrage beim Entfernen eines Kapitels mit Unterkapiteln (`abschnitte`: das
 * Kapitel und seine Unterkapitel): alles zusammen oder nur das Kapitel – dann
 * stehen die Unterkapitel unter dem Kapitel davor. Vor dem ersten Kapitel steht
 * keines, dort bleibt nur die erste Wahl.
 */
function KapitelEntfernen({
  ph,
  abschnitte,
  gb,
  onEntfernen,
  onClose,
}: {
  ph: Pflichtenheft;
  abschnitte: PflichtenheftAbschnitt[];
  gb: GeschaeftsbereichId;
  onEntfernen: (ids: string[]) => void;
  onClose: () => void;
}) {
  const [nurKapitel, setNurKapitel] = useState(false);
  const [kapitel, ...unter] = abschnitte;
  const nummern = kapitelNummern(ph.abschnitte);
  const davor = kapitelVor(ph.abschnitte, ph.abschnitte.indexOf(kapitel));
  const nr = (a: PflichtenheftAbschnitt) => nummern.get(a.id)!;
  const titel = (a: PflichtenheftAbschnitt) => `„${a.titel.trim() || 'Ohne Titel'}“`;
  const spanne = unter.length === 1 ? nr(unter[0]) : `${nr(unter[0])} bis ${nr(unter[unter.length - 1])}`;
  const beide = `Kapitel und ${unter.length} Unterkapitel`;
  const folgen = folgenText(ph, nurKapitel ? [kapitel] : abschnitte, gb);
  return (
    <Modal
      titel="Kapitel entfernen?"
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Abbrechen
          </button>
          <button
            type="button"
            className="btn btn-primary btn-rot"
            onClick={() => {
              onEntfernen((nurKapitel ? [kapitel] : abschnitte).map((a) => a.id));
              onClose();
            }}
          >
            {nurKapitel ? 'Nur das Kapitel entfernen' : `${beide} entfernen`}
          </button>
        </>
      }
    >
      <div className="stack" style={{ gap: 14 }}>
        <p className="muted">
          Kapitel {nr(kapitel)} {titel(kapitel)} hat {unter.length} Unterkapitel: {unter.map((a) => `${nr(a)} ${titel(a)}`).join(', ')}.
          {davor ? ' Was soll entfernt werden?' : unter.length === 1 ? ' Es wird mit entfernt.' : ' Sie werden mit entfernt.'} Die Nummern der folgenden Kapitel rücken auf.
        </p>
        {davor ? (
          <div className="stack" style={{ gap: 10 }} role="radiogroup" aria-label="Was entfernt wird">
            {(
              [
                [false, beide, ''],
                [
                  true,
                  'Nur das Kapitel',
                  `${spanne} ${unter.length === 1 ? 'steht' : 'stehen'} danach unter Kapitel ${nr(davor)} ${titel(davor)}.`,
                ],
              ] as const
            ).map(([wert, text, folge]) => (
              <label key={text} className="checkbox" style={{ alignItems: 'flex-start' }}>
                <input
                  type="radio"
                  name="kapitel-entfernen"
                  className="mt-0.5 shrink-0"
                  checked={nurKapitel === wert}
                  onChange={() => setNurKapitel(wert)}
                />
                <span className="min-w-0">
                  {text}
                  {folge ? <span className="muted"> – {folge}</span> : null}
                </span>
              </label>
            ))}
          </div>
        ) : null}
        {folgen ? <p className="muted">{folgen}</p> : null}
      </div>
    </Modal>
  );
}

function AbschnittEditor({
  project,
  ph,
  abschnitt: a,
  aendern,
  aendernPh,
  bausteine,
  kapitel,
  gb,
  gotoTab,
}: {
  project: Project;
  ph: Pflichtenheft;
  abschnitt: PflichtenheftAbschnitt;
  aendern: (patch: Partial<PflichtenheftAbschnitt>) => void;
  aendernPh: (fn: (p: Pflichtenheft) => Pflichtenheft) => void;
  bausteine: BausteinVerzeichnis;
  kapitel: KapitelZiel[];
  gb: GeschaeftsbereichId;
  gotoTab: (t: ProjektTab) => void;
}) {
  const { data } = useStore();
  const toast = useToast();
  const [wiederherstellen, setWiederherstellen] = useState(false);
  const textDerVorlage = vorlageText(gb, a);
  // Funktionen des Projekts je Bezeichnung (alle Gewerke) mit den Personen, die sie ausfüllen – nach Art gegliedert
  const nachName = new Map<string, { name: string; art: string; personen: Contact[]; unbekannt: boolean }>();
  for (const r of data.roles.filter((x) => x.projectId === project.id).sort(funktionenVergleich(data.gewerke))) {
    const k = r.name.trim().toLowerCase();
    const eintrag = nachName.get(k) ?? { name: r.name.trim(), art: r.art, personen: [], unbekannt: false };
    for (const c of data.contacts) {
      if (c.projectId === project.id && c.zuordnungen.some((z) => z.roleId === r.id) && !eintrag.personen.includes(c)) eintrag.personen.push(c);
    }
    nachName.set(k, eintrag);
  }
  for (const f of a.funktionen) {
    const k = f.trim().toLowerCase();
    if (k && !nachName.has(k)) nachName.set(k, { name: f.trim(), art: artVon(f, null), personen: [], unbekannt: true });
  }
  const gruppen = nachArt([...nachName.values()]);

  return (
    <div className="phe-abschnitt stack">
      <div className="form-grid">
        <Field label="Titel">
          <EntwurfFeld wert={a.titel} onChange={(v) => aendern({ titel: v })} />
        </Field>
        <Field label="Gliederung">
          <Segmented<'1' | '2'>
            value={String(a.ebene) as '1' | '2'}
            onChange={(v) => aendern({ ebene: v === '2' ? 2 : 1 })}
            options={[
              { value: '1', label: 'Kapitel' },
              { value: '2', label: 'Unterkapitel' },
            ]}
          />
        </Field>
      </div>

      <Field label={a.art === 'text' ? 'Text' : 'Text vor der Aufstellung (optional)'} full>
        <PlatzhalterText
          wert={a.text}
          onChange={(v) => aendern({ text: v })}
          bausteine={bausteine}
          label={a.titel || 'Text'}
          zeilen={a.art === 'text' ? 8 : 3}
          kapitel={kapitel.filter((k) => k.schluessel !== a.schluessel)}
        />
      </Field>
      {textDerVorlage !== null && textDerVorlage !== a.text ? (
        <div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setWiederherstellen(true)}>
            <Icon name="rueckgaengig" size={13} /> Text der Vorlage wiederherstellen
          </button>
        </div>
      ) : null}
      {wiederherstellen && textDerVorlage !== null ? (
        <ConfirmDialog
          titel="Text der Vorlage wiederherstellen?"
          text={`Der Text von „${a.titel.trim() || 'Ohne Titel'}“ wird durch den Text der mitgelieferten Vorlage ersetzt; der bisherige Text geht verloren. Titel, Gliederung und Funktionen bleiben.`}
          bestaetigenLabel="Wiederherstellen"
          ton="blau"
          onConfirm={() => {
            aendern({ text: textDerVorlage });
            toast('Text der Vorlage wiederhergestellt.');
          }}
          onClose={() => setWiederherstellen(false)}
        />
      ) : null}

      {a.art === 'ansprechpartner' ? (
        <>
          <Field label="Funktionen (in allen Gewerken)" full hint="Besetzte Funktionen nennen ihre Personen; gestrichelt: im Projekt nicht besetzt.">
            <div className="phe-funktionen">
              {gruppen.map((g) => (
                <div key={g.art.id} className="phe-funktionen-zeile">
                  <span className="phe-funktionen-art">{g.art.name}</span>
                  <div className="row wrap" style={{ gap: 6 }}>
                    {g.eintraege.map((f) => {
                      const an = a.funktionen.some((x) => x.trim().toLowerCase() === f.name.toLowerCase());
                      const namen = f.personen.map((c) => `${c.vorname} ${c.nachname}`.trim() || c.firma);
                      return (
                        <button
                          key={f.name}
                          type="button"
                          className={`phe-chip ${an ? 'an' : ''} ${namen.length === 0 ? 'unbesetzt' : ''}`}
                          aria-pressed={an}
                          onClick={() =>
                            aendern({
                              funktionen: an
                                ? a.funktionen.filter((x) => x.trim().toLowerCase() !== f.name.toLowerCase())
                                : [...a.funktionen, f.name],
                            })
                          }
                          title={
                            f.unbekannt
                              ? 'Im Projekt gibt es keine Funktion dieser Bezeichnung'
                              : namen.length > 0
                                ? `Besetzt: ${namen.join(', ')}`
                                : 'Im Projekt nicht besetzt'
                          }
                        >
                          {an ? <Icon name="check" size={12} /> : null}
                          {f.name}
                          {namen.length > 0 ? (
                            <span className="phe-chip-person">
                              {namen.length > 2 ? `${namen.slice(0, 2).join(', ')} +${namen.length - 2}` : namen.join(', ')}
                            </span>
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </Field>
          <AnsprechpartnerVorschau project={project} ph={ph} abschnitt={a} aendernPh={aendernPh} gotoTab={gotoTab} />
        </>
      ) : null}

      {a.art === 'plm' ? <PlmAuswahl project={project} abschnitt={a} aendern={aendern} /> : null}

      {a.art === 'anlagen' ? (
        <p className="small muted">Das Verzeichnis entsteht aus den Anlagen: Planläufe (je gewähltem Workflow), Plancodierung und Änderungsindex.</p>
      ) : null}
    </div>
  );
}

function AnsprechpartnerVorschau({
  project,
  ph,
  abschnitt,
  aendernPh,
  gotoTab,
}: {
  project: Project;
  ph: Pflichtenheft;
  abschnitt: PflichtenheftAbschnitt;
  aendernPh: (fn: (p: Pflichtenheft) => Pflichtenheft) => void;
  gotoTab: (t: ProjektTab) => void;
}) {
  const { data } = useStore();
  const { zeilen, offen } = ansprechpartnerZeilen(data, project, abschnitt, ph);
  return (
    <div className="stack" style={{ gap: 8 }}>
      {zeilen.length === 0 ? (
        <p className="small muted">Keine Person füllt eine der gewählten Funktionen aus.</p>
      ) : (
        <div className="phe-zeilen">
          {zeilen.map((z) => (
            <div key={z.schluessel} className="phe-zeile">
              <EntwurfFeld
                wert={ph.zeilenNamen[z.schluessel] ?? ''}
                onChange={(v) =>
                  aendernPh((p) => {
                    const namen = { ...p.zeilenNamen };
                    if (v.trim()) namen[z.schluessel] = v;
                    else delete namen[z.schluessel];
                    return { ...p, zeilenNamen: namen };
                  })
                }
                vorschlag={z.vorgabe}
                aria-label={`Bezeichnung der Zeile ${z.vorgabe}`}
              />
              <div className="small">
                {z.kontakte.map((c) => (
                  <div key={c.id}>
                    <strong>{`${c.vorname} ${c.nachname}`.trim() || c.firma}</strong>
                    {c.firma ? <span className="muted">, {c.firma}</span> : null}
                    {c.oe ? <span className="muted">, {c.oe}</span> : null}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
      {offen.length > 0 ? (
        <Callout icon="!" ton="warn">
          Ohne Person (erscheinen nicht im Pflichtenheft): {offen.join(', ')}.{' '}
          <button type="button" className="link-btn phe-link" onClick={() => gotoTab('rollen')}>
            Zu den Funktionen
          </button>
        </Callout>
      ) : null}
    </div>
  );
}

function PlmAuswahl({
  project,
  abschnitt: a,
  aendern,
}: {
  project: Project;
  abschnitt: PflichtenheftAbschnitt;
  aendern: (patch: Partial<PflichtenheftAbschnitt>) => void;
}) {
  const { data } = useStore();
  const eigen = eigenerKontakt(data, project);
  const andere = data.contacts
    .filter((c) => c.projectId === project.id && !c.eigen)
    .sort((x, y) => `${x.nachname} ${x.vorname}`.localeCompare(`${y.nachname} ${y.vorname}`, 'de'));
  return (
    <Field label="Personen" full hint="Die angemeldete Person steht immer zuerst; dazu etwa die Vertretung.">
      <div className="stack" style={{ gap: 6 }}>
        <div className="small">
          <strong>{eigen ? `${eigen.vorname} ${eigen.nachname}`.trim() : 'Angemeldete Person'}</strong>
          <span className="muted"> – angemeldet{eigen?.firma ? `, ${eigen.firma}` : ''}</span>
        </div>
        <div className="row wrap" style={{ gap: 6 }}>
          {andere.map((c) => {
            const an = a.kontaktIds.includes(c.id);
            const rollen = data.roles.filter((r) => c.zuordnungen.some((z) => z.roleId === r.id)).map(funktionsName);
            return (
              <button
                key={c.id}
                type="button"
                className={`phe-chip ${an ? 'an' : ''}`}
                aria-pressed={an}
                title={rollen.join(', ') || undefined}
                onClick={() => aendern({ kontaktIds: an ? a.kontaktIds.filter((x) => x !== c.id) : [...a.kontaktIds, c.id] })}
              >
                {an ? <Icon name="check" size={12} /> : null}
                {`${c.vorname} ${c.nachname}`.trim() || c.firma}
              </button>
            );
          })}
        </div>
      </div>
    </Field>
  );
}

function GewerkNamen({ ph, aendern }: { ph: Pflichtenheft; aendern: (fn: (p: Pflichtenheft) => Pflichtenheft) => void }) {
  const { data } = useStore();
  return (
    <div className="card-pad phe-gewerke">
      <h3 className="phe-unterueberschrift">Bezeichnung der Gewerke</h3>
      <p className="small muted">So heißen die Gewerke in den Ansprechpartnern; einzelne Zeilen lassen sich im Kapitel abweichend benennen.</p>
      <div className="phe-gewerke-raster">
        {data.gewerke.map((g) => (
          <label key={g} className="phe-gewerk">
            <span className="phe-gewerk-kuerzel">{g}</span>
            <EntwurfFeld
              wert={ph.gewerkNamen[g] ?? ''}
              onChange={(v) =>
                aendern((p) => {
                  const namen = { ...p.gewerkNamen };
                  if (v.trim()) namen[g] = v;
                  else delete namen[g];
                  return { ...p, gewerkNamen: namen };
                })
              }
              vorschlag={g}
            />
          </label>
        ))}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Anlage Planläufe                                                    */
/* ------------------------------------------------------------------ */

function AnlagenKarte({ project, ph, aendern, bausteine }: KartenProps) {
  const { data } = useStore();
  const verwendet = new Set(verwendeteWorkflows(data, project).map((t) => t.id));
  const gewaehlt = new Set(ph.workflows.map((w) => w.workflowId));
  const nichtGewaehlt = waehlbareWorkflows(data, project).filter((t) => !gewaehlt.has(t.id));
  const setzen = (workflows: Pflichtenheft['workflows']) => aendern((p) => ({ ...p, workflows }));
  const verschieben = (i: number, r: -1 | 1) => {
    const liste = [...ph.workflows];
    [liste[i], liste[i + r]] = [liste[i + r], liste[i]];
    setzen(liste);
  };
  /** Unter dem Titel; weicht er vom Namen des Workflows ab (eigener Titel, umbenannter Workflow), steht der Name dabei. */
  const herkunft = (id: string, titel?: string) => {
    const t = data.templates.find((x) => x.id === id);
    if (!t) return 'Workflow nicht mehr vorhanden – erscheint nicht im Pflichtenheft';
    const name = titel !== undefined && titel.trim() !== t.name.trim() ? `Workflow „${t.name}“` : '';
    return [name, t.projectId ? 'Projektvariante' : 'projektübergreifend', verwendet.has(t.id) ? 'im Projekt verwendet' : '', `${t.steps.length} Schritte`]
      .filter(Boolean)
      .join(' · ');
  };

  return (
    <Card id="phe-anlagen">
      <CardHeader
        titel="Planläufe und Ablaufdiagramme"
        sub="Per Klick in das Pflichtenheft aufnehmen – je Workflow eine Anlage mit dem Ablaufdiagramm auf A3 quer und der Tabelle der Schritte"
      />
      <div className="card-pad stack">
        <div className="phe-workflows">
          <AnimatePresence initial={false}>
            {ph.workflows.map((w, i) => (
              <motion.div key={w.workflowId} {...listenEintrag} className="phe-workflow an">
                <input
                  type="checkbox"
                  className="phe-wf-haken"
                  checked
                  onChange={() => setzen(ph.workflows.filter((x) => x.workflowId !== w.workflowId))}
                  aria-label={`„${w.titel}“ aus dem Pflichtenheft nehmen`}
                />
                <span className="phe-nr num">{i + 1}</span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <EntwurfFeld
                    wert={w.titel}
                    onChange={(v) => setzen(ph.workflows.map((x) => (x.workflowId === w.workflowId ? { ...x, titel: v } : x)))}
                    aria-label={`Titel der Anlage ${i + 1}`}
                  />
                  <div className="small tertiary">{herkunft(w.workflowId, w.titel)}</div>
                </div>
                <div className="row" style={{ gap: 2 }}>
                  <button type="button" className="btn-icon" disabled={i === 0} onClick={() => verschieben(i, -1)} aria-label="Nach oben" title="Nach oben">
                    <Icon name="hoch" size={14} />
                  </button>
                  <button
                    type="button"
                    className="btn-icon"
                    disabled={i === ph.workflows.length - 1}
                    onClick={() => verschieben(i, 1)}
                    aria-label="Nach unten"
                    title="Nach unten"
                  >
                    <Icon name="runter" size={14} />
                  </button>
                </div>
              </motion.div>
            ))}
            {nichtGewaehlt.map((t) => (
              <motion.label key={t.id} {...listenEintrag} className="phe-workflow aus">
                <input
                  type="checkbox"
                  className="phe-wf-haken"
                  checked={false}
                  onChange={() => setzen([...ph.workflows, { workflowId: t.id, titel: t.name }])}
                />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="truncate">{t.name}</div>
                  <div className="small tertiary">{herkunft(t.id)}</div>
                </div>
              </motion.label>
            ))}
          </AnimatePresence>
        </div>
        <Field label="Hinweis unter jedem Ablaufdiagramm" full>
          <PlatzhalterText
            wert={ph.workflowHinweis}
            onChange={(v) => aendern((p) => ({ ...p, workflowHinweis: v }))}
            bausteine={bausteine}
            label="Hinweis unter jedem Ablaufdiagramm"
            zeilen={4}
            leiste={false}
          />
        </Field>
      </div>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* Ausgaben und Änderungsindex                                         */
/* ------------------------------------------------------------------ */

function AusgabenKarte({
  project,
  ph,
  aendern,
  offen,
}: {
  project: Project;
  ph: Pflichtenheft;
  aendern: (fn: (p: Pflichtenheft) => Pflichtenheft) => void;
  /** Änderungen seit der letzten Ausgabe (`offeneAenderungen`). */
  offen: { stelle: string; text: string }[];
}) {
  const { pflichtenheftAusgabeZuruecknehmen } = useStore();
  const toast = useToast();
  const [zuruecknehmen, setZuruecknehmen] = useState(false);
  const eintragAendern = (ausgabeId: string, id: string, text: string | null) =>
    aendern((p) => ({
      ...p,
      ausgaben: p.ausgaben.map((a) =>
        a.id !== ausgabeId
          ? a
          : {
              ...a,
              aenderungen:
                text === null ? a.aenderungen.filter((x) => x.id !== id) : a.aenderungen.map((x) => (x.id === id ? { ...x, text } : x)),
            },
      ),
    }));
  const letzte = ph.ausgaben[ph.ausgaben.length - 1];
  // Zurücknehmen lässt sich nur die jüngste Ausgabe, und nur, wenn sie ihren vorigen Stand trägt
  const ruecknehmbar = letzte !== undefined && letzte.standVorher !== undefined;
  const zurueckgenommen = () => {
    pflichtenheftAusgabeZuruecknehmen(project.id);
    toast('Ausgabe zurückgenommen.');
    // Der Knopf verschwindet meist mit der Ausgabe – dann geht der Fokus an den Titel der Karte
    requestAnimationFrame(() => {
      if (document.activeElement && document.activeElement !== document.body) return;
      const titel = document.querySelector<HTMLElement>('#phe-ausgaben h2');
      if (!titel) return;
      titel.setAttribute('tabindex', '-1');
      titel.addEventListener('blur', () => titel.removeAttribute('tabindex'), { once: true });
      titel.focus();
    });
  };

  return (
    <Card id="phe-ausgaben">
      <CardHeader
        titel="Ausgaben und Änderungsindex"
        sub="KaPlan vermerkt jede Ausgabe und erkennt, was sich seit der letzten geändert hat"
        actions={
          ruecknehmbar ? (
            <button type="button" className="btn btn-outline btn-sm" onClick={() => setZuruecknehmen(true)}>
              <Icon name="rueckgaengig" size={13} /> Letzte Ausgabe zurücknehmen
            </button>
          ) : undefined
        }
      />
      <div className="card-pad stack">
        {ph.ausgaben.length === 0 ? (
          <Callout icon="i">Noch nicht ausgegeben. Die erste Ausgabe über „Als PDF ausgeben“ gilt als Aufstellung.</Callout>
        ) : offen.length === 0 ? (
          <p className="small muted">Keine Änderungen seit der Ausgabe vom {formatDate(letzte.datum)}.</p>
        ) : (
          <Callout icon="!" ton="warn">
            Seit der Ausgabe vom {formatDate(letzte.datum)} geändert – wird bei der nächsten Ausgabe vermerkt:
            <ul className="phe-offen">
              {offen.map((x, i) => (
                <li key={i}>
                  <span className="phe-stelle">{x.stelle}</span> {x.text}
                </li>
              ))}
            </ul>
          </Callout>
        )}
        {[...ph.ausgaben].reverse().map((a, i) => {
          const nr = ph.ausgaben.length - i;
          return (
            <div key={a.id} className="phe-ausgabe">
              <div className="phe-ausgabe-kopf">
                <strong>{nr === 1 ? 'Aufgestellt' : `Ausgabe ${nr}`}</strong>
                <span className="small muted">
                  {formatDate(a.datum)}
                  {a.von ? ` · ${a.von}` : ''}
                </span>
              </div>
              {nr === 1 ? null : a.aenderungen.length === 0 ? (
                <p className="small tertiary">Keine Einträge.</p>
              ) : (
                <div className="phe-aenderungen">
                  {a.aenderungen.map((x) => (
                    <div key={x.id} className="phe-aenderung">
                      <span className="phe-stelle">{x.stelle}</span>
                      <EntwurfFeld wert={x.text} onChange={(v) => eintragAendern(a.id, x.id, v)} aria-label={`Änderung ${x.stelle}`} />
                      <button
                        type="button"
                        className="btn-icon"
                        onClick={() => eintragAendern(a.id, x.id, null)}
                        aria-label={`Eintrag „${x.text}“ entfernen`}
                        title="Aus dem Änderungsindex entfernen"
                      >
                        <Icon name="loeschen" size={14} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
      {zuruecknehmen && ruecknehmbar ? (
        <ConfirmDialog
          titel="Letzte Ausgabe zurücknehmen?"
          text={zuruecknehmenText(ph)}
          bestaetigenLabel="Zurücknehmen"
          onConfirm={zurueckgenommen}
          onClose={() => setZuruecknehmen(false)}
        />
      ) : null}
    </Card>
  );
}

/** Rückfrage zu „Letzte Ausgabe zurücknehmen“: was entfällt und was danach gilt. */
function zuruecknehmenText(ph: Pflichtenheft): string {
  const nr = ph.ausgaben.length;
  const letzte = ph.ausgaben[nr - 1];
  const n = letzte.aenderungen.length;
  if (nr === 1) {
    return `Die erste Ausgabe (Aufstellung vom ${formatDate(letzte.datum)}) wird zurückgenommen – etwa nach einem abgebrochenen Druck oder einem Fehlklick. Das Pflichtenheft gilt danach als noch nicht ausgegeben. Ein schon gedrucktes oder verteiltes Exemplar bleibt davon unberührt.`;
  }
  return `Ausgabe ${nr} vom ${formatDate(letzte.datum)} wird zurückgenommen – etwa nach einem abgebrochenen Druck oder einem Fehlklick. ${
    n === 0 ? 'Sie hat keinen Eintrag im Änderungsindex.' : n === 1 ? 'Ihr Eintrag im Änderungsindex entfällt.' : `Ihre ${n} Einträge im Änderungsindex entfallen.`
  } Zählung der Ausgaben, „Zuletzt geändert“ und Änderungsindex sind danach wie vor dieser Ausgabe; ihre Änderungen schlägt die nächste Ausgabe wieder vor. Ein schon gedrucktes oder verteiltes Exemplar bleibt davon unberührt.`;
}
