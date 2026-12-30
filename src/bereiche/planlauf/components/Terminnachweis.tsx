/**
 * Karte „Terminnachweis“ eines Planlaufs (domain/nachweis.ts): Verzug gegenüber
 * dem Basisplan, je Ausführung aufgeschlüsselt und den Seiten zugerechnet.
 * Dazu die Zuordnung von Hand (Tage je Seite mit Grund), die Ursache der
 * Nacharbeit je Entscheidung, „Zuordnung aufheben“ an der Warnung zu einer
 * Zuordnung, deren Ausführung nichts mehr zählt, „Basis neu festlegen …“ und der Nachweis als
 * Excel-Datei (Blätter Ausführungen, Verzug je Seite, Erinnerungen, Protokoll)
 * oder als PDF über den Druckdialog (`nachweisHtml`:
 * Kennzahlen, Verzug je Ausführung und Ursache der Nacharbeit wie in der
 * Karte, dazu die Tabellen der Ausführungen, Erinnerungen und des Protokolls –
 * Gestaltung wie der Export der Planläufe, `EXPORT_STIL`, mit dem Logo von
 * Mailänder Consult oben rechts). Welche Kapitel die PDF enthält, kreuzt man
 * vorher im Dialog an (`NachweisPdfDialog`). „Kalender geändert“ (geänderte
 * freie Tage) zählt zum Auftraggeber und steht in Karte, Excel und PDF als
 * Erklärung: als eigene Zeile über den Ausführungen mit der Seite
 * Auftraggeber (`kalenderLauf`, ein negativer Wert als Zeitgewinn) und
 * gegebenenfalls als Posten einer Ausführung im Block. Hinter dem Namen einer
 * Person steht die Firma in Klammern (`personMitFirma`).
 *
 * Dialoge merken sich nur Schlüssel bzw. IDs und lesen nach jedem Store-Update
 * frisch aus dem übergebenen Nachweis bzw. Lauf.
 */
import { useEffect, useId, useMemo, useRef, useState, type MouseEvent } from 'react';
import { flushSync } from 'react-dom';
import {
  AUSFUEHRUNGS_ART_LABEL,
  ausfuehrungsStand,
  KALENDER_LAUF_TEXT,
  personMitFirma,
  POSTEN_ART_LABEL,
  terminnachweis,
  unterscheidungBeiGleichemNamen,
  verzugVerteilen,
  type AusfuehrungsZustand,
  type NachweisAusfuehrung,
  type NachweisPosten,
  type Terminnachweis,
  type Verteilung,
} from '../domain/nachweis';
import { basisVerzugText, tageText } from '../domain/zaehlweise';
import { basisplanFestlegen, eingangSollDesBasisplans } from '../domain/simulation';
import {
  EMAIL_ANLASS_LABEL,
  SEITE_LABEL,
  istAktuellerLauf,
  type Basisplan,
  type Contact,
  type Erinnerung,
  type PlanDocument,
  type PlanRun,
  type Seite,
} from '../domain/types';
import { EXPORT_STIL } from '../domain/export';
import { useStore } from '../store/store';
import { useToast } from '../../../shared/toast';
import { DRUCK_LOGO, bildAlsDatenUrl, druckeHtml, html, logoImSeitenrand } from '../../../shared/print';
import { formatDate, toISO, today } from '../../../shared/dates';
import { fokusInListeHalten } from '../../../shared/fokus';
import { dateiLaden, xlsxErzeugen, type Blatt, type Zelle } from '../../../shared/xlsx';
import { Badge, Callout, Card, CardHeader, Field, Modal, Select, TextArea, TextInput } from '../../../shared/ui';
import { Icon } from '../../../shared/icons';
import { Kennzahl, SeiteBadge, WEG_LABEL, zeitpunktText } from './common';
import { ohneTastenwiederholung, zweitenKlickVerwerfen } from './SchrittStatus';
import './planlauf.css';

/** Sprungziel der Kennzahl „Verzug gegenüber Basis“ im Kopf des Planlaufs. */
export const KARTE_TERMINNACHWEIS = 'pl-terminnachweis';

/** Kurzmeldung nach „Zuordnung aufheben“ – im Dialog und an der Warnung der Karte. */
const AUFGEHOBEN_TEXT = 'Zuordnung von Hand aufgehoben – es gilt wieder die Vorbelegung.';

const SEITEN = Object.keys(SEITE_LABEL) as Seite[];

const ZUSTAND_LABEL: Record<AusfuehrungsZustand, string> = {
  erledigt: 'erledigt',
  uebersprungen: 'übersprungen',
  laufend: 'läuft – Ende voraussichtlich',
  prognose: 'Prognose',
  offen_bei_abbruch: 'offen bei Abbruch',
};

/** Kennzeichen einer Ausführung ohne Abschluss in „Verzug je Ausführung“ (Karte und PDF); null = abgeschlossen. */
function offenText(a: Pick<NachweisAusfuehrung, 'zustand'>): string | null {
  if (a.zustand === 'offen_bei_abbruch') return ZUSTAND_LABEL.offen_bei_abbruch;
  return a.zustand === 'prognose' || a.zustand === 'laufend' ? 'voraussichtlich' : null;
}

/** Ein Ist vor dem Eingang zählt ab dem Eingang – der Hinweis an der Ausführung (Karte und PDF); null = keiner. */
function istVorEingangText(a: Pick<NachweisAusfuehrung, 'ist' | 'eingang' | 'istVorEingang'>): string | null {
  return a.istVorEingang ? `Ist ${formatDate(a.ist)} vor dem Eingang ${formatDate(a.eingang)} – gezählt ab dem Eingang` : null;
}

/** Zustand in der Tabelle der Ausführungen (Excel und PDF) – mit demselben Hinweis, kürzer: Ist und Eingang stehen daneben. */
const zustandText = (a: Pick<NachweisAusfuehrung, 'zustand' | 'istVorEingang'>) =>
  `${ZUSTAND_LABEL[a.zustand]}${a.istVorEingang ? ' – gezählt ab dem Eingang' : ''}`;

/** Kurzform der Einheit: Arbeitstage. */
const AT = 'AT';

/** Zahl mit echtem Minuszeichen („−8“), in Karte und PDF. */
const mitMinus = (n: number) => `${n < 0 ? '−' : ''}${Math.abs(n)}`;
const tageKurz = (n: number) => `${mitMinus(n)} ${AT}`;

/** Endet der Planlauf früher als im Basisplan? (Ein abgebrochener hat keinen Gesamtverzug.) */
const istFrueher = (nw: Terminnachweis) => nw.gesamtverzug !== null && nw.gesamtverzug < 0;

const zaehltAlsVerzug = (p: NachweisPosten) => p.art !== 'zeitgewinn' && p.gezaehlt > 0;

/**
 * Posten je Ausführung in der Reihenfolge der Ausführungen (Karte und PDF).
 * `wichtig` steht ohne Aufklappen da: alle Ausführungen mit einem gezählten
 * Posten, Verzug wie Zeitgewinn – sonst ließe sich der Gesamtverzug nicht nachrechnen.
 */
function postenGruppen(nw: Terminnachweis) {
  const gruppen = nw.ausfuehrungen
    .map((a) => ({ a, posten: nw.posten.filter((p) => p.schluessel === a.schluessel) }))
    .filter((g) => g.posten.length > 0);
  const wichtig = gruppen.filter((g) => g.posten.some((p) => p.gezaehlt > 0));
  return { gruppen, wichtig };
}

/** Beschriftung für das Einblenden der übrigen Posten (Karte und PDF-Dialog). */
const uebrigePostenText = (anzahl: number) => `Auch aufgefangene Posten und nicht gezählte Zeitgewinne (${anzahl})`;

/**
 * Satz über „Verzug je Ausführung“ (Karte und PDF): stets, wenn der Planlauf
 * früher endet als geplant, sonst nur als Leerzustand (`leer`); null = keiner.
 */
function keinVerzugText(run: Pick<PlanRun, 'status'>, nw: Terminnachweis, leer: boolean): string | null {
  if (istFrueher(nw)) {
    const mitVerzug = nw.kalenderLauf > 0 || nw.posten.some(zaehltAlsVerzug);
    return `${mitVerzug ? 'Insgesamt kein' : 'Kein'} Verzug – der Planlauf ${nw.endeIstPrognose ? 'endet' : 'endete'} ${basisVerzugText(
      nw.gesamtverzug,
    )} als geplant.`;
  }
  if (!leer) return null;
  if (run.status === 'abgebrochen') return 'Bis zum Abbruch kein Verzug.';
  // Ohne Basisplan oder mit einem nicht erklärten Verzug steht nicht fest, dass das Ende im Plan liegt
  return nw.gesamtverzug === 0 ? 'Kein Verzug – der Planlauf liegt im Basisplan.' : 'Keine Ausführung mit gezähltem Verzug.';
}

/** Warum ein Teil eines Postens nicht zählt – im Nachlauf eines Blocks gibt es keinen Puffer (restGrund). */
function restText(p: NachweisPosten): string {
  switch (p.restGrund) {
    case 'parallel':
      return p.prognose ? 'läuft parallel' : 'lief parallel';
    case 'zeitgewinn':
      return 'durch Zeitgewinn ausgeglichen';
    case 'kalender':
      return 'durch geänderte freie Tage entfallen';
    case 'ohne_wirkung':
      return 'nicht terminwirksam';
    default:
      return 'durch Puffer aufgefangen';
  }
}

/**
 * Text einer Posten-Zeile (Karte und PDF): Beschreibung, Tage mit ihrer
 * Darstellung und Zusatz. Ein Zeitgewinn im parallelen Zweig zählt nicht für
 * sich – über das Ende entscheidet der Block als Ganzes – und steht gedämpft.
 */
function postenTeile(p: NachweisPosten): {
  text: string;
  tage: string;
  ton: 'verzug' | 'aufgefangen' | 'gewonnen' | 'ohneWirkung';
  zusatz: string;
} {
  // Nennt der Text die Art schon („Nacharbeit nach …“), entfällt die Vorsilbe
  const label = POSTEN_ART_LABEL[p.art];
  const text = p.text.startsWith(label) ? p.text : `${label}: ${p.text}`;
  if (p.art === 'zeitgewinn') {
    if (p.gezaehlt === 0) {
      return {
        text,
        tage: `${tageText(p.tage)} gewonnen`,
        ton: 'ohneWirkung',
        zusatz: !p.restGrund
          ? ' (läuft parallel – zählt nur, soweit der ganze Block früher fertig ist)'
          : p.restGrund === 'zeitgewinn'
            ? ' (mit den übrigen Tagen dieser Ausführung verrechnet)'
            : ' (nicht terminwirksam)',
      };
    }
    return { text, tage: `${tageText(p.gezaehlt)} gewonnen`, ton: 'gewonnen', zusatz: '' };
  }
  const vorgabe = p.seite ? ` · Vorgabe ${SEITE_LABEL[p.seite]}` : '';
  if (p.gezaehlt === 0 && p.tage > 0) {
    return { text, tage: tageText(p.tage), ton: 'aufgefangen', zusatz: ` (${restText(p)})${vorgabe}` };
  }
  const rest = p.gezaehlt < p.tage ? ` (von ${p.tage}, Rest ${restText(p)})` : '';
  return { text, tage: tageText(p.gezaehlt), ton: 'verzug', zusatz: `${rest}${vorgabe}` };
}

/** Gründe der Zuordnung von Hand einer Ausführung, je Seite eine Zeile (Karte und PDF). */
const zuordnungsGruende = (verteilt: Verteilung[]) =>
  verteilt.flatMap((v) => (v.hand && v.seite && v.grund ? [`Von Hand: ${SEITE_LABEL[v.seite]} ${tageKurz(v.tage)} – ${v.grund}`] : []));

/** Tage der Zeile „Kalender geändert“ des Laufs: mehr Tage zählen, weniger sind gewonnen. */
const kalenderTage = (n: number) => (n < 0 ? `${tageText(-n)} gewonnen` : tageText(n));

/** Person einer Erinnerung mit Firma (siehe personMitFirma). */
const erinnerungPerson = (er: Pick<Erinnerung, 'contactId' | 'kontaktName'>, kontakte: Contact[]) =>
  personMitFirma(er.kontaktName, er.contactId ? kontakte.find((c) => c.id === er.contactId) : undefined);

/** Gezählte Tage einer Ausführung, die sich von Hand Seiten zuordnen lassen. */
function kapazitaet(nw: Terminnachweis, schluessel: string): number {
  return nw.posten
    .filter((p) => p.schluessel === schluessel && p.art !== 'zeitgewinn')
    .reduce((s, p) => s + p.gezaehlt, 0);
}

/**
 * Schon gespeicherte Zuordnung von Hand an einer Ausführung, die noch nicht
 * begonnen hat (etwa aus einer früheren Fassung) – der Nachweis zählt sie erst,
 * sobald der Schritt ansteht; die Karte nennt sie bis dahin.
 */
function vorgemerkteZuordnung(run: PlanRun, a: NachweisAusfuehrung): string {
  const s = run.steps.find((x) => x.id === a.stepId && (x.durchlauf ?? 1) === a.durchlauf);
  return zuordnungsText(s?.verzugZuordnung ?? []);
}

/** „Planer 3 AT (Grund), Prüfer 2 AT“: eine Zuordnung von Hand, wie sie gespeichert ist. */
const zuordnungsText = (zuordnung: NachweisAusfuehrung['verzugZuordnung']) =>
  zuordnung
    .map((z) => `${SEITE_LABEL[z.seite]} ${z.tage} ${AT}${z.grund ? ` (${z.grund})` : ''}`)
    .join(', ');

/** Abgeschlossen – nur dann ist `ist` ein Ist, sonst das voraussichtliche Ende. */
const istBeendet = (a: NachweisAusfuehrung) => a.zustand === 'erledigt' || a.zustand === 'uebersprungen';

/**
 * Was eine Ausführung in der Warnung „zählt keinen Verzug“ von einer gleichnamigen im selben Durchlauf unterscheidet –
 * „Prüfung der Nachreichung“ gibt es in beiden Zweigen der Prüfung. Leer, wenn der Name genügt.
 */
function unterscheidung(nw: Terminnachweis, a: NachweisAusfuehrung): string {
  if (!unterscheidungBeiGleichemNamen(nw.ausfuehrungen, a)) return '';
  return [a.roleName || 'ohne Funktion', ausfuehrungsStand(a)].filter(Boolean).join(', ');
}

function ausfuehrungsName(a: Pick<NachweisAusfuehrung, 'name' | 'durchlauf'>): string {
  return a.durchlauf > 1 ? `${a.name} (${a.durchlauf}. Durchlauf)` : a.name;
}

/** Schritt in „Verzug je Ausführung“ (Karte, PDF, Excel) – bei gleichem Namen mit dem, was ihn unterscheidet. */
const schrittName = (nw: Terminnachweis, a: NachweisAusfuehrung) =>
  [a.name, unterscheidungBeiGleichemNamen(nw.ausfuehrungen, a)].filter(Boolean).join(' · ');

export function TerminnachweisKarte({
  project,
  run,
  doc,
  nw,
  kontakte,
}: {
  project: { name: string; nummer?: string };
  run: PlanRun;
  doc: PlanDocument | undefined;
  nw: Terminnachweis;
  /** Kontakte des Projekts – für die Firma hinter dem Namen in den Erinnerungen. */
  kontakte: Contact[];
}) {
  const { nacharbeitSeiteSetzen, verzugZuordnen } = useStore();
  const toast = useToast();
  const [zuordnen, setZuordnen] = useState<string | null>(null);
  const [basis, setBasis] = useState(false);
  const [alle, setAlle] = useState(false);
  const [pdfDialog, setPdfDialog] = useState(false);
  const e = AT;

  const { gruppen, wichtig } = postenGruppen(nw);
  const sichtbar = alle ? gruppen : wichtig;
  const keinVerzug = keinVerzugText(run, nw, sichtbar.length === 0 && !nw.kalenderLauf);
  const nacharbeit = nw.ausfuehrungen.filter(
    (a) => a.antwortNacharbeit && (a.zustand === 'erledigt' || a.zustand === 'uebersprungen'),
  );
  const offenZuordnen = zuordnen ? nw.ausfuehrungen.find((a) => a.schluessel === zuordnen) : undefined;

  const dateiname = `Terminnachweis ${doc?.nummer || run.name} ${today()}`.replace(/[\\/:*?"<>|]/g, '-');
  const excel = () => {
    const blob = xlsxErzeugen(nachweisBlaetter(project, run, doc, nw, kontakte));
    dateiLaden(blob, `${dateiname}.xlsx`);
    toast('Terminnachweis als Excel-Datei erstellt.');
  };

  const allgemeineWarnungen = nw.warnungen.filter((w) => !nw.zuordnungsWarnungen.some((z) => z.text === w));
  // Je Ausführung eine Stelle: Aufgehoben wird ihre ganze Zuordnung, auch wenn mehrere Seiten darüber liegen
  const ueberzogen = nw.ausfuehrungen.flatMap((a) => {
    const texte = nw.zuordnungsWarnungen.filter((z) => z.schluessel === a.schluessel).map((z) => z.text);
    if (texte.length === 0) return [];
    // Zählt sie nichts, ist die ganze Zuordnung ohne Wirkung – ein Satz statt einem je Seite
    const wirkungslos = kapazitaet(nw, a.schluessel) === 0;
    // „derzeit“ nur, solange sich daran noch etwas ändern kann – nicht nach dem Abbruch
    const derzeit = istBeendet(a) || a.zustand === 'offen_bei_abbruch' ? '' : 'derzeit ';
    const satz = wirkungslos
      ? `„${a.name}“ (Durchlauf ${a.durchlauf}) zählt ${derzeit}keinen Verzug – die Zuordnung von Hand bleibt ohne Wirkung.`
      : `${texte.join(' ').replace(/\.$/, '')} – anpassen über „Zuordnen …“ an der Zeile.`;
    return [{ a, satz, wirkungslos }];
  });
  const zuordnungAufheben = (a: NachweisAusfuehrung, klick: MouseEvent<HTMLButtonElement>) => {
    // Die Warnung verschwindet, die nächste rückt unter den Mauszeiger
    fokusInListeHalten(klick.currentTarget, '[data-zuordnung-aufheben]');
    zweitenKlickVerwerfen(klick);
    verzugZuordnen(run.id, a.stepId, a.durchlauf, []);
    toast(AUFGEHOBEN_TEXT);
  };

  return (
    <Card id={KARTE_TERMINNACHWEIS} data-fokus-liste>
      <CardHeader
        titel="Terminnachweis"
        sub="Verzug gegenüber dem Basisplan – und welcher Seite er zuzurechnen ist"
        actions={
          <span className="row wrap" style={{ gap: 6 }}>
            {istAktuellerLauf(run) ? (
              <button type="button" className="btn btn-sm btn-outline" onClick={() => setBasis(true)}>
                Basis neu festlegen …
              </button>
            ) : null}
            <button type="button" className="btn btn-sm btn-outline" onClick={() => setPdfDialog(true)}>
              <Icon name="export" size={13} /> Nachweis als PDF
            </button>
            <button type="button" className="btn btn-sm btn-outline" onClick={excel}>
              <Icon name="export" size={13} /> Nachweis als Excel
            </button>
          </span>
        }
      />

      <div className="pl-nachweis-abschnitt">
        <div className="pl-summen">
          <Kennzahl label="Geplantes Ende (Basis)" wert={formatDate(nw.basisEnde)} />
          <Kennzahl
            label={nw.endeIstPrognose ? 'Ende voraussichtlich' : 'Ende'}
            wert={nw.ende ? formatDate(nw.ende) : '–'}
          />
          <Kennzahl
            label="Gesamtverzug"
            wert={nw.gesamtverzug === null ? '–' : tageKurz(nw.gesamtverzug)}
            ton={nw.gesamtverzug !== null && nw.gesamtverzug > 0 ? 'rot' : nw.gesamtverzug !== null && nw.gesamtverzug < 0 ? 'gruen' : ''}
          />
          {SEITEN.map((s) => (
            <Kennzahl key={s} label={SEITE_LABEL[s]} wert={`${nw.summen[s]} ${e}`} />
          ))}
          {nw.seiteFehlt > 0 ? <Kennzahl label="Seite fehlt" wert={`${nw.seiteFehlt} ${e}`} ton="orange" /> : null}
          {nw.zeitgewinn > 0 ? <Kennzahl label="Zeitgewinn" wert={tageKurz(-nw.zeitgewinn)} ton="gruen" /> : null}
          {nw.nichtErklaert ? <Kennzahl label="Nicht erklärt" wert={tageKurz(nw.nichtErklaert)} ton="orange" /> : null}
        </div>
        {nw.warnungen.length > 0 ? (
          <Callout ton="warn" icon="!">
            {allgemeineWarnungen.map((w) => (
              <div key={w}>{w}</div>
            ))}
            {ueberzogen.map(({ a, satz, wirkungslos }) => {
              const zusatz = unterscheidung(nw, a);
              return (
                <div key={a.schluessel} className="not-first:mt-2.5">
                  <div>{satz}</div>
                  {/* Zählt die Ausführung noch Verzug, steht „Zuordnen …“ an ihrer Zeile */}
                  {wirkungslos ? (
                    <div className="row wrap" style={{ gap: '4px 10px' }}>
                      <span className="wrap-anywhere">
                        {zusatz ? `${zusatz} – ` : ''}Zugeordnet: {zuordnungsText(a.verzugZuordnung)}
                      </span>
                      <button
                        type="button"
                        className="btn btn-sm"
                        data-zuordnung-aufheben
                        aria-label={`Zuordnung aufheben: ${[ausfuehrungsName(a), zusatz].filter(Boolean).join(', ')}`}
                        onKeyDown={ohneTastenwiederholung}
                        onClick={(klick) => zuordnungAufheben(a, klick)}
                      >
                        Zuordnung aufheben
                      </button>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </Callout>
        ) : null}
      </div>

      <div className="pl-nachweis-abschnitt">
        <div className="row-between wrap" style={{ gap: 8 }}>
          <h4>Verzug je Ausführung</h4>
          {gruppen.length > wichtig.length ? (
            <button type="button" className="pl-link" onClick={() => setAlle((a) => !a)}>
              {alle ? 'Nur Gezähltes zeigen' : uebrigePostenText(gruppen.length - wichtig.length)}
            </button>
          ) : null}
        </div>
        {keinVerzug ? <p className="small muted">{keinVerzug}</p> : null}
        {sichtbar.length === 0 && !nw.kalenderLauf ? null : (
          <div>
            {nw.kalenderLauf ? (
              <div className="pl-posten-zeile">
                <div className="pl-posten-text">
                  <strong>{POSTEN_ART_LABEL.kalender}</strong>
                  <span>
                    {KALENDER_LAUF_TEXT} –{' '}
                    {nw.kalenderLauf < 0 ? (
                      <span className="pl-frueher">{kalenderTage(nw.kalenderLauf)}</span>
                    ) : (
                      <b>{kalenderTage(nw.kalenderLauf)}</b>
                    )}
                  </span>
                </div>
                <span className="pl-seiten">
                  {nw.kalenderLauf > 0 ? (
                    <Badge>
                      {SEITE_LABEL.auftraggeber} {nw.kalenderLauf} {e}
                    </Badge>
                  ) : null}
                </span>
              </div>
            ) : null}
            {sichtbar.map(({ a, posten }) => {
              const verteilt = nw.verteilung.filter((v) => v.schluessel === a.schluessel);
              const zuordenbar = kapazitaet(nw, a.schluessel) > 0;
              // Noch nicht begonnen: Der Durchlauf besteht noch nicht bzw. zählt keine Zuordnung
              const nochNicht = a.zustand === 'prognose';
              const vorgemerkt = zuordenbar && nochNicht ? vorgemerkteZuordnung(run, a) : '';
              return (
                <div className="pl-posten-zeile" key={a.schluessel}>
                  <div className="pl-posten-text">
                    <span className="row wrap" style={{ gap: 6 }}>
                      <strong>{ausfuehrungsName({ ...a, name: schrittName(nw, a) })}</strong>
                      {a.art !== 'regel' ? <Badge ton={a.art === 'nacharbeit' ? 'purple' : 'orange'}>{AUSFUEHRUNGS_ART_LABEL[a.art]}</Badge> : null}
                      {offenText(a) ? <Badge>{offenText(a)}</Badge> : null}
                    </span>
                    {posten.map((p, i) => (
                      <PostenZeile key={i} p={p} />
                    ))}
                    {a.istVorEingang ? <span>{istVorEingangText(a)}</span> : null}
                    {zuordnungsGruende(verteilt).map((g, i) => (
                      <span key={i} className="wrap-anywhere">
                        {g}
                      </span>
                    ))}
                    {a.ausloeser ? (
                      <span>
                        ausgelöst durch „{a.ausloeser.name}“{a.ausloeser.antwort ? ` (Antwort „${a.ausloeser.antwort}“)` : ''}
                      </span>
                    ) : null}
                  </div>
                  <div className="stack" style={{ gap: 6, alignItems: 'flex-end' }}>
                    <span className="pl-seiten">
                      {verteilt.map((v, i) =>
                        v.seite ? (
                          <Badge key={i} ton={v.hand ? 'blue' : ''}>
                            {SEITE_LABEL[v.seite]} {v.tage} {e}
                            {v.hand ? ' · von Hand' : ''}
                          </Badge>
                        ) : (
                          <Badge key={i} ton="gelb">
                            Seite fehlt {v.tage} {e}
                          </Badge>
                        ),
                      )}
                    </span>
                    {zuordenbar && nochNicht ? (
                      <span className="small tertiary max-w-60 text-right">
                        {vorgemerkt ? `Gespeichert: ${vorgemerkt} – gilt, sobald der Schritt ansteht` : 'Zuordnen, sobald der Schritt ansteht'}
                      </span>
                    ) : zuordenbar ? (
                      <button type="button" className="btn btn-sm" onClick={() => setZuordnen(a.schluessel)}>
                        Zuordnen …
                      </button>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {nacharbeit.length > 0 ? (
        <div className="pl-nachweis-abschnitt">
          <h4>Ursache der Nacharbeit</h4>
          <p className="small muted" style={{ margin: 0 }}>
            Wer die Nacharbeit nach einer Entscheidung verursacht hat – ihr Verzug wird dieser Seite zugerechnet.
          </p>
          {nacharbeit.map((a) => (
            <div className="pl-posten-zeile" key={a.schluessel}>
              <div className="pl-posten-text">
                <strong>{ausfuehrungsName(a)}</strong>
                <span>
                  Antwort „{a.antwort ?? '–'}“{a.ist ? ` am ${formatDate(a.ist)}` : ''}
                </span>
              </div>
              {/* Nicht festgelegt zählt als Planer und heißt so (siehe domain/nachweis.ts) */}
              <Select
                value={a.nacharbeitSeite ?? 'planer'}
                onChange={(v) => nacharbeitSeiteSetzen(run.id, a.stepId, a.durchlauf, v as Seite)}
                options={SEITEN.map((s) => ({ value: s, label: SEITE_LABEL[s] }))}
              />
            </div>
          ))}
        </div>
      ) : null}

      <div className="pl-nachweis-abschnitt">
        <h4>Basisplan</h4>
        {run.basis ? (
          <p className="small muted" style={{ margin: 0 }}>
            Festgelegt am {zeitpunktText(run.basis.festgelegtAm)} ({run.basis.grund || 'ohne Grund'}) · Beginn{' '}
            {formatDate(run.basis.anker)} · geplantes Ende {formatDate(run.basis.planEnde)} · Fristen in{' '}
            {run.basis.arbeitstage ? 'Arbeitstagen' : 'Kalendertagen'}
          </p>
        ) : (
          <p className="small muted" style={{ margin: 0 }}>
            Für diesen Planlauf ist noch kein Basisplan festgelegt.
          </p>
        )}
      </div>

      {offenZuordnen ? (
        <ZuordnenDialog
          run={run}
          a={offenZuordnen}
          name={ausfuehrungsName({ ...offenZuordnen, name: schrittName(nw, offenZuordnen) })}
          kapazitaet={kapazitaet(nw, offenZuordnen.schluessel)}
          posten={nw.posten}
          onClose={() => setZuordnen(null)}
        />
      ) : null}
      {basis ? <BasisDialog run={run} nw={nw} onClose={() => setBasis(false)} /> : null}
      {pdfDialog ? (
        <NachweisPdfDialog
          project={project}
          run={run}
          doc={doc}
          nw={nw}
          kontakte={kontakte}
          dateiname={dateiname}
          alleVorgabe={alle}
          onClose={() => setPdfDialog(false)}
        />
      ) : null}
    </Card>
  );
}

function PostenZeile({ p }: { p: NachweisPosten }) {
  const { text, tage, ton, zusatz } = postenTeile(p);
  return (
    <span>
      {text} –{' '}
      {ton === 'verzug' ? (
        <b>{tage}</b>
      ) : ton === 'aufgefangen' ? (
        <span className="pl-aufgefangen" title={p.restGrund ? 'nicht terminwirksam' : 'durch Puffer aufgefangen bzw. nicht terminwirksam'}>
          {tage}
        </span>
      ) : (
        <span className={ton === 'gewonnen' ? 'pl-frueher' : 'text-gedaempft'}>{tage}</span>
      )}
      {zusatz}
    </span>
  );
}

/* ------------------------------------------------------------------ */

/** Tage einer Zuordnung aus dem Eingabefeld: ganze Tage, leer = 0, sonst `null` – umgerechnet wird nichts. */
function zuordnungsTageLesen(text: string): number | null {
  const tage = text.trim();
  if (!tage) return 0;
  return /^\d+$/.test(tage) && Number(tage) <= 999 ? Number(tage) : null;
}

/** „Planer 3 AT · Prüfer 2 AT“: Tage je Seite zusammengefasst, wie die Abzeichen der Karte. */
function seitenText(anteile: Verteilung[]): string {
  return [...SEITEN, null]
    .map((s) => ({ name: s ? SEITE_LABEL[s] : 'Seite fehlt', tage: anteile.reduce((n, v) => (v.seite === s ? n + v.tage : n), 0) }))
    .filter((z) => z.tage > 0)
    .map((z) => `${z.name} ${z.tage} ${AT}`)
    .join(' · ');
}

interface ZuordnenFehler {
  feld: 'tage' | 'grund';
  text: string;
}

/**
 * Verzug einer Ausführung von Hand Seiten zuordnen – Tage je Seite mit
 * Pflicht-Grund. „Vorbelegt“ (ohne Zuordnung von Hand) und „Danach“ (mit der
 * Eingabe) rechnet `verzugVerteilen` wie der Nachweis. Was das Speichern
 * sperrt, steht am Feld; alles leer stellt die Vorbelegung wieder her.
 */
function ZuordnenDialog({
  run,
  a,
  name,
  kapazitaet: max,
  posten,
  onClose,
}: {
  run: PlanRun;
  a: NachweisAusfuehrung;
  /** Bezeichnung wie in „Verzug je Ausführung“. */
  name: string;
  kapazitaet: number;
  posten: NachweisPosten[];
  onClose: () => void;
}) {
  const { verzugZuordnen } = useStore();
  const toast = useToast();
  // Ohne Zuordnung von Hand schlägt der Grund eines Solls von Hand den Grund seiner Seite vor
  const [vorschlag] = useState(() => {
    const seite = a.sollSeite ?? a.seite;
    return a.verzugZuordnung.length === 0 && a.sollManuell && a.sollGrund && seite ? { seite, grund: a.sollGrund } : null;
  });
  const [werte, setWerte] = useState<Record<Seite, { tage: string; grund: string }>>(() => {
    const start = Object.fromEntries(SEITEN.map((s) => [s, { tage: '', grund: '' }])) as Record<
      Seite,
      { tage: string; grund: string }
    >;
    for (const z of a.verzugZuordnung) start[z.seite] = { tage: String(z.tage), grund: z.grund };
    if (vorschlag) start[vorschlag.seite].grund = vorschlag.grund;
    return start;
  });
  const [geprueft, setGeprueft] = useState(false);
  const formular = useRef<HTMLDivElement>(null);
  const e = AT;

  const tageVon = (s: Seite) => zuordnungsTageLesen(werte[s].tage);
  const lesbar = SEITEN.every((s) => tageVon(s) !== null);
  const anteile = SEITEN.map((s) => ({ seite: s, tage: tageVon(s) ?? 0, grund: werte[s].grund.trim() })).filter((z) => z.tage > 0);
  const summe = anteile.reduce((n, z) => n + z.tage, 0);
  const seitenMit = (zuordnung: typeof anteile) =>
    seitenText(verzugVerteilen(posten, { schluessel: a.schluessel, verzugZuordnung: zuordnung }, false).anteile);

  // In der Reihenfolge, in der `verzugVerteilen` abzieht: vom letzten Posten her
  const abzug = posten.filter((p) => p.schluessel === a.schluessel && zaehltAlsVerzug(p)).reverse();

  /** Was das Speichern sperrt – je Seite höchstens eine Meldung, mit dem Feld, zu dem sie gehört. */
  const fehlerVon = (s: Seite): ZuordnenFehler | null => {
    const tage = tageVon(s);
    const grund = werte[s].grund.trim();
    // Unlesbare Tage meldet das Feld sofort – solange fehlt auch die Zeile „Danach“
    if (tage === null) return { feld: 'tage', text: 'Bitte ganze Tage von 0 bis 999 angeben.' };
    if (tage > 0 && !grund) return { feld: 'grund', text: `Bitte einen Grund für ${SEITE_LABEL[s]} angeben.` };
    // Der vorgeschlagene Grund allein ist keine Eingabe
    if (tage === 0 && grund && !(s === vorschlag?.seite && grund === vorschlag.grund.trim())) {
      return { feld: 'tage', text: `Bitte mindestens 1 Tag für ${SEITE_LABEL[s]} eintragen oder den Grund leeren.` };
    }
    return null;
  };

  const setze = (s: Seite, feld: 'tage' | 'grund', v: string) =>
    setWerte((alt) => ({ ...alt, [s]: { ...alt[s], [feld]: v } }));

  const speichern = () => {
    if (SEITEN.some((s) => fehlerVon(s))) {
      // Erst zeichnen, dann an das erste gekennzeichnete Feld
      flushSync(() => setGeprueft(true));
      formular.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
      return;
    }
    if (anteile.length === 0) {
      aufheben();
      return;
    }
    verzugZuordnen(run.id, a.stepId, a.durchlauf, anteile);
    toast('Zuordnung gespeichert.');
    onClose();
  };

  const aufheben = () => {
    if (a.verzugZuordnung.length > 0) {
      verzugZuordnen(run.id, a.stepId, a.durchlauf, []);
      toast(AUFGEHOBEN_TEXT);
    } else {
      toast('Nichts zugeordnet – es gilt die Vorbelegung.');
    }
    onClose();
  };

  return (
    <Modal
      titel="Verzug zuordnen"
      sub={`${name} · ${max} ${e} gezählter Verzug`}
      onClose={onClose}
      footer={
        <>
          {a.verzugZuordnung.length > 0 ? (
            <button type="button" className="btn" onClick={aufheben} style={{ marginRight: 'auto' }}>
              Zuordnung aufheben
            </button>
          ) : null}
          <button type="button" className="btn" onClick={onClose}>
            Abbrechen
          </button>
          <button type="button" className="btn btn-primary" onClick={speichern}>
            Speichern
          </button>
        </>
      }
    >
      <div className="stack" style={{ gap: 12 }} ref={formular}>
        <p className="small muted" style={{ margin: 0 }}>
          Vorbelegt: {seitenMit([]) || '–'}. Von Hand eingetragene Tage kommen bei ihrer Seite hinzu; ebenso viele gehen dafür
          von der Vorbelegung ab. Was sich ergibt, steht dann unten bei „Danach“.
        </p>
        {abzug.length > 1 ? (
          <p className="small muted" style={{ margin: 0 }}>
            Abgezogen wird vom letzten Posten her, in dieser Reihenfolge:{' '}
            {abzug
              .map((p) => `${POSTEN_ART_LABEL[p.art]} ${p.gezaehlt} ${e}${p.gezaehlt < p.tage ? ` (gezählt von ${p.tage})` : ''}`)
              .join(', dann ')}
            .
          </p>
        ) : null}
        <div className="pl-zuordnen">
          <span className="pl-zuordnen-kopf">Seite</span>
          <span className="pl-zuordnen-kopf">Tage ({e})</span>
          <span className="pl-zuordnen-kopf pl-zuordnen-grund">Grund</span>
          {SEITEN.map((s) => (
            <ZuordnenZeile
              key={s}
              seite={s}
              tage={werte[s].tage}
              grund={werte[s].grund}
              fehler={geprueft || tageVon(s) === null ? fehlerVon(s) : null}
              onTage={(v) => setze(s, 'tage', v)}
              onGrund={(v) => setze(s, 'grund', v)}
            />
          ))}
        </div>
        {summe > max ? (
          <Callout ton="warn" icon="!">
            Zugeordnet sind {summe} {e}, gezählt werden aber nur {max} {e} – der Überschuss von {summe - max} {e}{' '}
            bleibt unberücksichtigt.
          </Callout>
        ) : null}
        <div className="small" role="status">
          {lesbar && summe > 0 ? <>Danach: {seitenMit(anteile)}</> : null}
        </div>
      </div>
    </Modal>
  );
}

function ZuordnenZeile({
  seite,
  tage,
  grund,
  fehler,
  onTage,
  onGrund,
}: {
  seite: Seite;
  tage: string;
  grund: string;
  fehler: ZuordnenFehler | null;
  onTage: (v: string) => void;
  onGrund: (v: string) => void;
}) {
  const meldungId = useId();
  const markiert = (feld: ZuordnenFehler['feld']) =>
    fehler?.feld === feld ? { 'aria-invalid': true, 'aria-describedby': meldungId } : {};
  return (
    <>
      <span>
        <SeiteBadge seite={seite} />
      </span>
      <TextInput
        value={tage}
        onChange={onTage}
        inputMode="numeric"
        vorschlag="0"
        aria-label={`Tage ${SEITE_LABEL[seite]}`}
        {...markiert('tage')}
      />
      <span className="pl-zuordnen-grund">
        <TextInput
          value={grund}
          onChange={onGrund}
          placeholder={tage ? 'Grund (Pflicht)' : 'Grund'}
          aria-label={`Grund ${SEITE_LABEL[seite]}`}
          {...markiert('grund')}
        />
      </span>
      {fehler ? (
        <span id={meldungId} className="pll-fehlt col-span-full" role="alert">
          {fehler.text}
        </span>
      ) : null}
    </>
  );
}

/**
 * Gleicher Basisplan: Beginn, Eingang Soll, geplantes Ende und Fristen stimmen
 * überein (ein Basisplan in Kalendertagen gilt als verschieden).
 */
function gleicherBasisplan(alt: Basisplan, neu: Basisplan, run: Pick<PlanRun, 'start'>): boolean {
  const fristenAlt = Object.entries(alt.fristen);
  return (
    alt.anker === neu.anker &&
    eingangSollDesBasisplans(alt, run) === neu.eingangSoll &&
    alt.planEnde === neu.planEnde &&
    alt.arbeitstage !== false &&
    fristenAlt.length === Object.keys(neu.fristen).length &&
    fristenAlt.every(([id, frist]) => neu.fristen[id] === frist)
  );
}

/**
 * Legt den Basisplan neu fest – nur mit Grund, protokolliert. Gerechnet wird
 * wie beim Speichern (`basisplanFestlegen` mit dem heutigen Stand); vorher
 * zeigt der Dialog, wie sich geplantes Ende und Verzug gegenüber der Basis
 * ändern (`terminnachweis` mit dem neuen Basisplan). Bliebe der Basisplan
 * gleich, gibt es nichts zu speichern.
 */
function BasisDialog({ run, nw, onClose }: { run: PlanRun; nw: Terminnachweis; onClose: () => void }) {
  const { data, basisNeuFestlegen } = useStore();
  const toast = useToast();
  const [grund, setGrund] = useState('');
  // Einmal je Stand gerechnet, nicht bei jedem Tastendruck im Feld „Grund“
  const { unveraendert, nachher } = useMemo(() => {
    const project = data.projects.find((p) => p.id === run.projectId);
    const doc = data.documents.find((d) => d.id === run.documentId);
    const neu = basisplanFestlegen(run, project, doc, '');
    if (run.basis && gleicherBasisplan(run.basis, neu, run)) return { unveraendert: true, nachher: nw };
    const rollen = data.roles.filter((r) => r.projectId === run.projectId);
    const kontakte = data.contacts.filter((c) => c.projectId === run.projectId);
    return { unveraendert: false, nachher: terminnachweis({ ...run, basis: neu }, project, rollen, kontakte, doc) };
  }, [run, nw, data.projects, data.documents, data.roles, data.contacts]);
  return (
    <Modal
      titel="Basis neu festlegen"
      sub={run.name}
      onClose={onClose}
      footer={
        unveraendert ? (
          <button type="button" className="btn" onClick={onClose}>
            Schließen
          </button>
        ) : (
          <>
            <button type="button" className="btn" onClick={onClose}>
              Abbrechen
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                if (!grund.trim()) {
                  toast('Bitte einen Grund angeben.');
                  return;
                }
                basisNeuFestlegen(run.id, grund);
                toast('Basisplan neu festgelegt.');
                onClose();
              }}
            >
              Neu festlegen
            </button>
          </>
        )
      }
    >
      <div className="stack" style={{ gap: 12 }}>
        <Callout ton="warn" icon="!">
          Der Basisplan ist der Maßstab des Terminnachweises. Neu festgelegt, wird er mit dem heutigen Stand berechnet:
          Beginn am Eingang Soll des Eintrags (ohne Eingang Soll am Start des Planlaufs), mit den heutigen{' '}
          {run.status === 'laufend'
            ? 'Schritten, Fristen und freien Tagen'
            : 'Schritten und Fristen und den freien Tagen beim Abschluss des Planlaufs'}
          . Geänderte Fristen, zusätzliche Schritte, ein verschobenes Eingang Soll und geänderte freie Tage zählen danach
          nicht mehr als Verzug. Überschrittene Fristen, Nacharbeit und Soll von Hand bleiben im Terminnachweis. Der
          Vorgang wird mit Grund protokolliert.
        </Callout>
        {unveraendert ? (
          <p className="small" style={{ margin: 0 }}>
            Der Basisplan bliebe unverändert – es wird nichts gespeichert.
          </p>
        ) : (
          <>
            <div className="stack small" style={{ gap: 4 }}>
              <span>
                Geplantes Ende: {formatDate(nw.basisEnde)} → <strong>{formatDate(nachher.basisEnde)}</strong>
              </span>
              <span>
                Verzug gegenüber Basis: {basisVerzugText(nw.gesamtverzug)} →{' '}
                <strong>{basisVerzugText(nachher.gesamtverzug)}</strong>
              </span>
            </div>
            {run.basis ? (
              <p className="small muted" style={{ margin: 0 }}>
                Bisher festgelegt am {zeitpunktText(run.basis.festgelegtAm)} ({run.basis.grund || 'ohne Grund'}).
              </p>
            ) : null}
            <Field label="Grund" full>
              <TextArea value={grund} onChange={setGrund} rows={3} placeholder="z.B. Frist im Lauf berichtigt" />
            </Field>
          </>
        )}
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* Excel                                                               */
/* ------------------------------------------------------------------ */

const fett = (wert: string): Zelle => ({ wert, stil: { fett: true } });
const datum = (iso: string | null | undefined): Zelle => (iso ? { wert: iso, datum: true } : '');

/** Die Blätter des Terminnachweises: Ausführungen, Verzug je Seite, Erinnerungen, Protokoll. */
export function nachweisBlaetter(
  project: { name: string; nummer?: string },
  run: PlanRun,
  doc: PlanDocument | undefined,
  nw: Terminnachweis,
  kontakte: Contact[],
): Blatt[] {
  const e = AT;
  const nameVon = (schluessel: string) => {
    const a = nw.ausfuehrungen.find((x) => x.schluessel === schluessel);
    return a ? [schrittName(nw, a), a.durchlauf] : ['', ''];
  };

  const ausfuehrungen: Blatt = {
    name: 'Ausführungen',
    fixierteZeilen: 1,
    querformat: true,
    zeilen: [
      [
        'Schritt',
        'Funktion',
        'Person',
        'Seite',
        'Durchlauf',
        'Art',
        'Zustand',
        'Eingang',
        'Eingang geschätzt',
        `Frist (${e})`,
        `Frist Basis (${e})`,
        'Soll',
        'Soll von Hand',
        'Ist bzw. voraussichtlich',
        `Dauer (${e})`,
        `Abweichung (${e})`,
        'Antwort',
        'Ursache der Nacharbeit',
        'Terminwirksam',
      ],
      ...nw.ausfuehrungen.map((a): Zelle[] => [
        a.name,
        a.roleName,
        a.kontaktName,
        a.seite ? SEITE_LABEL[a.seite] : 'Seite fehlt',
        a.durchlauf,
        AUSFUEHRUNGS_ART_LABEL[a.art],
        zustandText(a),
        datum(a.eingang),
        a.eingangGeschaetzt ? 'ja' : '',
        a.frist,
        a.basisFrist ?? 'nicht im Basisplan',
        datum(a.soll),
        a.sollManuell ? (a.sollGrund ? `ja – ${a.sollGrund}` : 'ja') : '',
        datum(a.ist),
        a.dauer ?? '',
        a.abweichung,
        a.antwort ?? '',
        a.nacharbeitSeite ? SEITE_LABEL[a.nacharbeitSeite] : '',
        a.terminwirksam ? 'ja' : 'nein',
      ]),
    ],
  };

  const verzug: Blatt = {
    name: 'Verzug je Seite',
    kopfzeileFett: false,
    zeilen: [
      [fett('Terminnachweis'), run.name],
      ['Projekt', [project.nummer, project.name].filter(Boolean).join(' · ')],
      ['Eintrag', doc ? [doc.nummer, doc.titel].filter(Boolean).join(' · ') : ''],
      ['Stand', datum(today())],
      ['Geplantes Ende (Basis)', datum(nw.basisEnde)],
      [nw.endeIstPrognose ? 'Ende voraussichtlich' : 'Ende', datum(nw.ende)],
      [`Gesamtverzug (${e})`, nw.gesamtverzug ?? ''],
      [],
      [fett('Seite'), fett(`Tage (${e})`)],
      ...SEITEN.map((s): Zelle[] => [SEITE_LABEL[s], nw.summen[s]]),
      ['Seite fehlt', nw.seiteFehlt],
      ['Zeitgewinn', nw.zeitgewinn ? -nw.zeitgewinn : 0],
      ['Nicht erklärt', nw.nichtErklaert ?? ''],
      [],
      [fett('Posten')],
      [fett('Schritt'), fett('Durchlauf'), fett('Art'), fett('Beschreibung'), fett(`Tage (${e})`), fett('davon gezählt'), fett('Seite (Vorgabe)'), fett('voraussichtlich')],
      // „Kalender geändert“ des Laufs: mehr Tage beim Auftraggeber, weniger als Zeitgewinn (negativ, ohne Seite)
      ...(nw.kalenderLauf
        ? [
            [
              '',
              '',
              POSTEN_ART_LABEL.kalender,
              KALENDER_LAUF_TEXT,
              nw.kalenderLauf,
              nw.kalenderLauf,
              nw.kalenderLauf > 0 ? SEITE_LABEL.auftraggeber : '',
              '',
            ] as Zelle[],
          ]
        : []),
      ...nw.posten.map((p): Zelle[] => [
        ...nameVon(p.schluessel),
        POSTEN_ART_LABEL[p.art],
        p.text,
        p.art === 'zeitgewinn' ? -p.tage : p.tage,
        p.art === 'zeitgewinn' ? -p.gezaehlt : p.gezaehlt,
        p.seite ? SEITE_LABEL[p.seite] : p.art === 'zeitgewinn' ? '' : 'Seite fehlt',
        p.prognose ? 'ja' : '',
      ]),
      [],
      [fett('Zurechnung')],
      [fett('Schritt'), fett('Durchlauf'), fett('Seite'), fett(`Tage (${e})`), fett('von Hand'), fett('Grund')],
      // „Kalender geändert“ des Laufs gehört keiner Ausführung, zählt aber zum Auftraggeber
      ...(nw.kalenderLauf > 0
        ? [[POSTEN_ART_LABEL.kalender, '', SEITE_LABEL.auftraggeber, nw.kalenderLauf, '', ''] as Zelle[]]
        : []),
      ...nw.verteilung.map((v): Zelle[] => [
        ...nameVon(v.schluessel),
        v.seite ? SEITE_LABEL[v.seite] : 'Seite fehlt',
        v.tage,
        v.hand ? 'ja' : '',
        v.grund ?? '',
      ]),
      ...(nw.warnungen.length > 0 ? [[], [fett('Hinweise')], ...nw.warnungen.map((w): Zelle[] => [w])] : []),
    ],
  };

  const erinnerungen: Blatt = {
    name: 'Erinnerungen',
    fixierteZeilen: 1,
    zeilen: [
      ['Schritt', 'Durchlauf', 'Zeitpunkt', 'Person', 'An', 'Betreff', 'Anlass', 'Weg'],
      ...run.steps
        .flatMap((s) => (s.erinnerungen ?? []).map((er) => ({ s, er })))
        .sort((x, y) => x.er.zeitpunkt.localeCompare(y.er.zeitpunkt))
        .map(({ s, er }): Zelle[] => [
          s.name,
          er.durchlauf ?? '',
          zeitpunktText(er.zeitpunkt),
          erinnerungPerson(er, kontakte),
          er.an,
          er.betreff,
          er.anlass ? EMAIL_ANLASS_LABEL[er.anlass] : '',
          WEG_LABEL[er.weg] ?? er.weg,
        ]),
    ],
  };

  const protokoll: Blatt = {
    name: 'Protokoll',
    fixierteZeilen: 1,
    zeilen: [
      ['Zeitpunkt', 'Bearbeiter', 'Schritt', 'Eintrag'],
      ...(run.protokoll ?? []).map((p): Zelle[] => [
        zeitpunktText(p.zeitpunkt),
        p.bearbeiter,
        p.stepId ? (run.steps.find((s) => s.id === p.stepId)?.name ?? '') : '',
        p.text,
      ]),
    ],
  };

  return [ausfuehrungen, verzug, erinnerungen, protokoll];
}

/* ------------------------------------------------------------------ */
/* PDF                                                                 */
/* ------------------------------------------------------------------ */

/** Kapitel der PDF-Fassung, im Dialog vor der Ausgabe einzeln wählbar. Kopf und Fuß stehen immer darin. */
export type NachweisKapitel = 'uebersicht' | 'verzug' | 'nacharbeit' | 'basis' | 'ausfuehrungen' | 'erinnerungen' | 'protokoll';

const ALLE_KAPITEL: NachweisKapitel[] = ['uebersicht', 'verzug', 'nacharbeit', 'basis', 'ausfuehrungen', 'erinnerungen', 'protokoll'];

/** Zuletzt abgewählte Kapitel – gelten für die nächste Ausgabe, solange die Seite offen ist. */
let abgewaehlt = new Set<NachweisKapitel>();

const nacharbeitVon = (nw: Terminnachweis) =>
  nw.ausfuehrungen.filter((a) => a.antwortNacharbeit && (a.zustand === 'erledigt' || a.zustand === 'uebersprungen'));
const erinnerungenVon = (run: PlanRun) =>
  run.steps
    .flatMap((s) => (s.erinnerungen ?? []).map((er) => ({ s, er })))
    .sort((x, y) => x.er.zeitpunkt.localeCompare(y.er.zeitpunkt));

/** „Nachweis als PDF“: Kapitel ankreuzen, dann den Druckdialog öffnen. */
function NachweisPdfDialog({
  project,
  run,
  doc,
  nw,
  kontakte,
  dateiname,
  alleVorgabe,
  onClose,
}: {
  project: { name: string; nummer?: string };
  run: PlanRun;
  doc: PlanDocument | undefined;
  nw: Terminnachweis;
  kontakte: Contact[];
  dateiname: string;
  /** Aufgefangene Posten und nicht gezählte Zeitgewinne – vorgewählt, wenn sie in der Karte aufgeklappt sind. */
  alleVorgabe: boolean;
  onClose: () => void;
}) {
  const toast = useToast();
  const { gruppen, wichtig } = postenGruppen(nw);
  const anzahl: Partial<Record<NachweisKapitel, number>> = {
    nacharbeit: nacharbeitVon(nw).length,
    ausfuehrungen: nw.ausfuehrungen.length,
    erinnerungen: erinnerungenVon(run).length,
    protokoll: (run.protokoll ?? []).length,
  };
  // Leere Kapitel sind nicht wählbar
  const verfuegbar = ALLE_KAPITEL.filter((k) => anzahl[k] === undefined || anzahl[k]! > 0);
  const [wahl, setWahl] = useState<Set<NachweisKapitel>>(() => new Set(verfuegbar.filter((k) => !abgewaehlt.has(k))));
  const [alle, setAlle] = useState(alleVorgabe);
  const [logo, setLogo] = useState('');
  useEffect(() => {
    let aktiv = true;
    void bildAlsDatenUrl(DRUCK_LOGO).then((url) => aktiv && setLogo(url));
    return () => {
      aktiv = false;
    };
  }, []);

  const KAPITEL: { id: NachweisKapitel; label: string; hinweis: string }[] = [
    { id: 'uebersicht', label: 'Übersicht', hinweis: 'Geplantes Ende, Ende, Gesamtverzug, Verzug je Seite und Hinweise' },
    { id: 'verzug', label: 'Verzug je Ausführung', hinweis: 'Posten mit Seiten und Tagen' },
    { id: 'nacharbeit', label: 'Ursache der Nacharbeit', hinweis: 'Seite je Entscheidung' },
    { id: 'basis', label: 'Basisplan', hinweis: 'Festgelegt am, Beginn, geplantes Ende' },
    { id: 'ausfuehrungen', label: 'Ausführungen', hinweis: 'Tabelle aller Schritte und Durchläufe' },
    { id: 'erinnerungen', label: 'Erinnerungen', hinweis: 'Versandte Erinnerungen' },
    { id: 'protokoll', label: 'Protokoll', hinweis: 'Änderungsprotokoll des Planlaufs' },
  ];

  const umschalten = (k: NachweisKapitel) =>
    setWahl((alt) => {
      const neu = new Set(alt);
      if (neu.has(k)) neu.delete(k);
      else neu.add(k);
      return neu;
    });

  const drucken = () => {
    abgewaehlt = new Set(verfuegbar.filter((k) => !wahl.has(k)));
    druckeHtml(dateiname, nachweisHtml(project, run, doc, nw, { kapitel: wahl, alle, logo, kontakte }), NACHWEIS_STIL, {
      titelAlsDateiname: true,
    });
    toast('Druckdialog geöffnet – dort „Als PDF sichern“ wählen.');
    onClose();
  };

  const haken = { width: 15, height: 15, accentColor: 'var(--accent)', flex: 'none' } as const;

  return (
    <Modal
      titel="Terminnachweis als PDF"
      sub={run.name}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Abbrechen
          </button>
          <button type="button" className="btn btn-primary" onClick={drucken} disabled={wahl.size === 0}>
            <Icon name="export" size={14} /> PDF erstellen
          </button>
        </>
      }
    >
      <div className="stack" style={{ gap: 12 }}>
        <p className="small muted" style={{ margin: 0 }}>
          Welche Kapitel soll die PDF enthalten? Der Kopf mit Projekt, Stand, Basisplan, Ende und Gesamtverzug steht immer darin.
        </p>
        <div className="card">
          {KAPITEL.filter((k) => verfuegbar.includes(k.id)).map((k) => (
            <div key={k.id}>
              <label className="list-row clickable" style={{ cursor: 'pointer' }}>
                <input type="checkbox" checked={wahl.has(k.id)} onChange={() => umschalten(k.id)} style={haken} />
                <span style={{ flex: 1, minWidth: 0 }}>
                  <strong>{k.label}</strong>
                  {anzahl[k.id] !== undefined ? <span className="small tertiary"> · {anzahl[k.id]}</span> : null}
                  <span className="small tertiary" style={{ display: 'block' }}>
                    {k.hinweis}
                  </span>
                </span>
              </label>
              {k.id === 'verzug' && wahl.has('verzug') && gruppen.length > wichtig.length ? (
                <label className="list-row clickable" style={{ cursor: 'pointer', paddingLeft: 46 }}>
                  <input type="checkbox" checked={alle} onChange={() => setAlle((a) => !a)} style={haken} />
                  <span className="small" style={{ flex: 1, minWidth: 0 }}>
                    {uebrigePostenText(gruppen.length - wichtig.length)}
                  </span>
                </label>
              ) : null}
            </div>
          ))}
        </div>
      </div>
    </Modal>
  );
}

/**
 * Gestaltung der PDF-Fassung: die des Exports der Planläufe (`EXPORT_STIL`,
 * Badges in den Farben der Oberfläche) und dazu Kennzahlen und Zeilen wie in
 * der Karte „Terminnachweis“. Ein Dokument mit fester, heller Gestaltung.
 */
export const NACHWEIS_STIL = `${EXPORT_STIL}
  @page { margin-top: 18mm; }
  .badge.purple { background: rgba(155,81,224,.14); color: #7b3fb8; }
  h2.abschnitt { font-size: 11pt; margin: 6mm 0 2mm; page-break-after: avoid; break-after: avoid; }
  .kennzahlen { display: grid; grid-template-columns: repeat(auto-fit, minmax(32mm, 1fr)); gap: 3mm 5mm;
    padding: 3mm 0 1mm; }
  .kennzahl { display: flex; flex-direction: column; gap: .6mm; }
  .kennzahl-label { font-size: 8pt; color: #8e8e93; }
  .kennzahl-wert { font-size: 14pt; font-weight: 600; letter-spacing: -0.02em; font-variant-numeric: tabular-nums; }
  .kennzahl.rot .kennzahl-wert { color: #c9261c; }
  .kennzahl.orange .kennzahl-wert { color: #b26a00; }
  .kennzahl.gruen .kennzahl-wert { color: #1f7a37; }
  .hinweise { margin: 3mm 0 0; padding: 2.5mm 3.5mm; border-radius: 3mm; background: rgba(255,149,0,.1); color: #8a5300; }
  .posten { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 1.5mm 5mm; padding: 2.5mm 0;
    border-bottom: 1px solid rgba(0,0,0,.08); break-inside: avoid; page-break-inside: avoid; }
  .posten:last-child { border-bottom: none; }
  .posten-text { display: flex; flex-direction: column; gap: .8mm; color: #3a3a3c; }
  .posten-text .name { display: flex; flex-wrap: wrap; align-items: center; gap: 1.5mm; color: #1d1d1f; }
  .seiten { display: flex; flex-wrap: wrap; gap: 1.2mm; justify-content: flex-end; align-items: flex-start; }
  .aufgefangen { color: #8e8e93; text-decoration: line-through; }
  .frueher { color: #1f7a37; }
  .grund { overflow-wrap: anywhere; }
  table.tabelle { font-size: 8pt; }
  table.tabelle th { font-size: 7.5pt; font-weight: 600; color: #8e8e93; text-transform: none; letter-spacing: 0;
    border-bottom: 1px solid rgba(0,0,0,.12); padding: 1.5mm 2mm; white-space: nowrap; }
  table.tabelle td { padding: 1.5mm 2mm; border-bottom: 1px solid rgba(0,0,0,.08); vertical-align: top; }
  table.tabelle td.zahl { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
  table.tabelle td.schritt { min-width: 34mm; }
  table.tabelle td.person { min-width: 24mm; }
  tr.prognose td { color: #8e8e93; }
`;

const badgeHtml = (text: string, ton = '') => `<span class="badge ${ton}">${html(text)}</span>`;
const datumHtml = (iso: string | null | undefined) => (iso ? formatDate(iso) : '–');

/** Eine Posten-Zeile wie `PostenZeile` in der Karte. */
function postenHtml(p: NachweisPosten): string {
  const { text, tage, ton, zusatz } = postenTeile(p);
  const klasse = { aufgefangen: 'aufgefangen', gewonnen: 'frueher', ohneWirkung: 'grau' };
  const wert = ton === 'verzug' ? `<b>${html(tage)}</b>` : `<span class="${klasse[ton]}">${html(tage)}</span>`;
  return `<span>${html(text)} – ${wert}${html(zusatz)}</span>`;
}

/**
 * Der Terminnachweis als HTML für den Druckdialog – oben wie die Karte
 * (Kennzahlen, Verzug je Ausführung, Ursache der Nacharbeit, Basisplan),
 * darunter die Tabellen der Excel-Fassung (Ausführungen, Erinnerungen,
 * Protokoll). `kapitel`: die gewählten (ohne Angabe alle); `alle`: auch
 * aufgefangene Posten und nicht gezählte Zeitgewinne; `logo`: Logo oben rechts auf jeder
 * Seite als `data:`-Adresse (`bildAlsDatenUrl(DRUCK_LOGO)`); `kontakte`: die
 * des Projekts, für die Firma hinter dem Namen in den Erinnerungen.
 */
export function nachweisHtml(
  project: { name: string; nummer?: string },
  run: PlanRun,
  doc: PlanDocument | undefined,
  nw: Terminnachweis,
  {
    kapitel,
    alle = false,
    logo = '',
    kontakte = [],
  }: { kapitel?: Set<NachweisKapitel>; alle?: boolean; logo?: string; kontakte?: Contact[] } = {},
): string {
  const mit = (k: NachweisKapitel) => !kapitel || kapitel.has(k);
  const e = AT;
  const kennzahl = (label: string, wert: string, ton = '') =>
    `<div class="kennzahl ${ton}"><span class="kennzahl-label">${html(label)}</span><span class="kennzahl-wert">${html(wert)}</span></div>`;

  // Der Kopf steht immer darin: Plan, Basis und Ende – auch ohne das Kapitel „Übersicht“.
  // Der Tag der Festlegung in Ortszeit wie in Karte und Excel (der Zeitstempel ist UTC)
  const basisZeile = run.basis
    ? `Basisplan vom ${formatDate(toISO(new Date(run.basis.festgelegtAm)))} · geplantes Ende ${datumHtml(nw.basisEnde)}`
    : 'Ohne Basisplan';
  const kopf = `<div class="kopf">
    <h1>Terminnachweis · ${html(run.name)}</h1>
    <div class="meta">${html([project.nummer, project.name].filter(Boolean).join(' · '))}${
      doc ? ` · ${html([doc.nummer, doc.titel].filter(Boolean).join(' · '))}` : ''
    } · Stand: ${formatDate(today())}</div>
    <div class="meta">${html(
      `${basisZeile} · ${nw.endeIstPrognose ? 'Ende voraussichtlich' : 'Ende'} ${datumHtml(nw.ende)}${
        nw.gesamtverzug === null ? '' : ` · Gesamtverzug ${tageKurz(nw.gesamtverzug)}`
      }`,
    )}</div>
  </div>`;

  const summen = `<div class="kennzahlen">${[
    kennzahl('Geplantes Ende (Basis)', datumHtml(nw.basisEnde)),
    kennzahl(nw.endeIstPrognose ? 'Ende voraussichtlich' : 'Ende', datumHtml(nw.ende)),
    kennzahl(
      'Gesamtverzug',
      nw.gesamtverzug === null ? '–' : tageKurz(nw.gesamtverzug),
      nw.gesamtverzug !== null && nw.gesamtverzug > 0 ? 'rot' : nw.gesamtverzug !== null && nw.gesamtverzug < 0 ? 'gruen' : '',
    ),
    ...SEITEN.map((s) => kennzahl(SEITE_LABEL[s], `${nw.summen[s]} ${e}`)),
    nw.seiteFehlt > 0 ? kennzahl('Seite fehlt', `${nw.seiteFehlt} ${e}`, 'orange') : '',
    nw.zeitgewinn > 0 ? kennzahl('Zeitgewinn', tageKurz(-nw.zeitgewinn), 'gruen') : '',
    nw.nichtErklaert ? kennzahl('Nicht erklärt', tageKurz(nw.nichtErklaert), 'orange') : '',
  ].join('')}</div>${
    nw.warnungen.length > 0 ? `<div class="hinweise">${nw.warnungen.map((w) => `<div>${html(w)}</div>`).join('')}</div>` : ''
  }`;

  // Verzug je Ausführung – dieselbe Auswahl wie in der Karte
  const { gruppen, wichtig } = postenGruppen(nw);
  const sichtbar = alle ? gruppen : wichtig;
  // „Kalender geändert“ für den Lauf als Ganzes – keiner Ausführung zugeordnet, beim Auftraggeber (weniger Tage: gewonnen)
  const kalenderZeile = nw.kalenderLauf
    ? `<div class="posten"><div class="posten-text"><strong>${html(POSTEN_ART_LABEL.kalender)}</strong><span>${html(
        KALENDER_LAUF_TEXT,
      )} – ${
        nw.kalenderLauf < 0
          ? `<span class="frueher">${html(kalenderTage(nw.kalenderLauf))}</span>`
          : `<b>${html(kalenderTage(nw.kalenderLauf))}</b>`
      }</span></div><div class="seiten">${
        nw.kalenderLauf > 0 ? badgeHtml(`${SEITE_LABEL.auftraggeber} ${nw.kalenderLauf} ${e}`) : ''
      }</div></div>`
    : '';
  const keinVerzug = keinVerzugText(run, nw, sichtbar.length === 0 && !kalenderZeile);
  const verzug =
    (keinVerzug ? `<p class="grau">${html(keinVerzug)}</p>` : '') +
    kalenderZeile +
    sichtbar
      .map(({ a, posten }) => {
        const verteilt = nw.verteilung.filter((v) => v.schluessel === a.schluessel);
        const seiten = verteilt
          .map((v) =>
            v.seite
              ? badgeHtml(`${SEITE_LABEL[v.seite]} ${v.tage} ${e}${v.hand ? ' · von Hand' : ''}`, v.hand ? 'blue' : '')
              : badgeHtml(`Seite fehlt ${v.tage} ${e}`, 'gelb'),
          )
          .join('');
        return `<div class="posten"><div class="posten-text">
          <span class="name"><strong>${html(ausfuehrungsName({ ...a, name: schrittName(nw, a) }))}</strong>${
            a.art !== 'regel' ? badgeHtml(AUSFUEHRUNGS_ART_LABEL[a.art], a.art === 'nacharbeit' ? 'purple' : 'orange') : ''
          }${offenText(a) ? badgeHtml(offenText(a)!) : ''}</span>
          ${posten.map((p) => postenHtml(p)).join('')}${a.istVorEingang ? `<span>${html(istVorEingangText(a)!)}</span>` : ''}
          ${zuordnungsGruende(verteilt).map((g) => `<span class="grund">${html(g)}</span>`).join('')}
          ${
            a.ausloeser
              ? `<span>ausgelöst durch „${html(a.ausloeser.name)}“${a.ausloeser.antwort ? ` (Antwort „${html(a.ausloeser.antwort)}“)` : ''}</span>`
              : ''
          }
        </div><div class="seiten">${seiten}</div></div>`;
      })
      .join('');

  const nacharbeit = nacharbeitVon(nw);
  const ursache =
    nacharbeit.length === 0
      ? ''
      : `<h2 class="abschnitt">Ursache der Nacharbeit</h2>${nacharbeit
          .map(
            (a) => `<div class="posten"><div class="posten-text"><strong>${html(ausfuehrungsName(a))}</strong><span>Antwort „${html(
              a.antwort ?? '–',
            )}“${a.ist ? ` am ${formatDate(a.ist)}` : ''}</span></div><div class="seiten">${badgeHtml(
              SEITE_LABEL[a.nacharbeitSeite ?? 'planer'],
            )}</div></div>`,
          )
          .join('')}`;

  const basis = `<h2 class="abschnitt">Basisplan</h2><p class="mittel">${
    run.basis
      ? html(
          `Festgelegt am ${zeitpunktText(run.basis.festgelegtAm)} (${run.basis.grund || 'ohne Grund'}) · Beginn ${formatDate(
            run.basis.anker,
          )} · geplantes Ende ${formatDate(run.basis.planEnde)} · Fristen in ${run.basis.arbeitstage ? 'Arbeitstagen' : 'Kalendertagen'}`,
        )
      : 'Für diesen Planlauf ist noch kein Basisplan festgelegt.'
  }</p>`;

  const ausfuehrungen = `<h2 class="abschnitt">Ausführungen</h2><table class="tabelle"><thead><tr>
    <th>Schritt</th><th title="Durchlauf">Dl.</th><th>Art</th><th>Zustand</th><th>Funktion</th><th>Person</th><th>Seite</th>
    <th>Eingang</th><th>Frist (${e})</th><th>Basis (${e})</th><th>Soll</th><th>Ist bzw. voraussichtlich</th>
    <th>Dauer (${e})</th><th>Abweichung (${e})</th><th>Antwort</th></tr></thead><tbody>${nw.ausfuehrungen
    .map(
      (a) => `<tr${a.zustand === 'prognose' ? ' class="prognose"' : ''}>
        <td class="schritt">${html(a.name)}</td><td class="zahl">${a.durchlauf}</td><td>${html(AUSFUEHRUNGS_ART_LABEL[a.art])}</td>
        <td>${html(zustandText(a))}</td><td>${html(a.roleName)}</td><td class="person">${html(a.kontaktName || '–')}</td>
        <td>${a.seite ? html(SEITE_LABEL[a.seite]) : badgeHtml('Seite fehlt', 'gelb')}</td>
        <td class="zahl">${datumHtml(a.eingang)}${a.eingangGeschaetzt ? ' <span class="grau">(geschätzt)</span>' : ''}</td>
        <td class="zahl">${a.frist}</td><td class="zahl">${a.basisFrist ?? '–'}</td>
        <td class="zahl">${datumHtml(a.soll)}${a.sollManuell ? ' <span class="grau">(von Hand)</span>' : ''}</td>
        <td class="zahl">${datumHtml(a.ist)}</td><td class="zahl">${a.dauer ?? '–'}</td>
        <td class="zahl${a.abweichung > 0 ? ' ueberfaellig' : a.abweichung < 0 ? ' erledigt' : ''}">${mitMinus(a.abweichung)}</td>
        <td>${html(a.antwort ?? '')}</td></tr>`,
    )
    .join('')}</tbody></table>`;

  const erinnerungenListe = erinnerungenVon(run);
  const erinnerungen =
    erinnerungenListe.length === 0
      ? ''
      : `<h2 class="abschnitt">Erinnerungen</h2><table class="tabelle"><thead><tr><th>Schritt</th><th title="Durchlauf">Dl.</th>
        <th>Zeitpunkt</th><th>Person</th><th>An</th><th>Betreff</th><th>Anlass</th><th>Weg</th></tr></thead><tbody>${erinnerungenListe
          .map(
            ({ s, er }) => `<tr><td>${html(s.name)}</td><td class="zahl">${er.durchlauf ?? ''}</td><td>${html(
              zeitpunktText(er.zeitpunkt),
            )}</td><td>${html(erinnerungPerson(er, kontakte))}</td><td>${html(er.an)}</td><td>${html(er.betreff)}</td><td>${html(
              er.anlass ? EMAIL_ANLASS_LABEL[er.anlass] : '',
            )}</td><td>${html(WEG_LABEL[er.weg] ?? er.weg)}</td></tr>`,
          )
          .join('')}</tbody></table>`;

  const protokollListe = run.protokoll ?? [];
  const protokoll =
    protokollListe.length === 0
      ? ''
      : `<h2 class="abschnitt">Protokoll</h2><table class="tabelle"><thead><tr><th>Zeitpunkt</th><th>Bearbeiter</th>
        <th>Schritt</th><th>Eintrag</th></tr></thead><tbody>${protokollListe
          .map(
            (p) => `<tr><td style="white-space:nowrap">${html(zeitpunktText(p.zeitpunkt))}</td><td>${html(p.bearbeiter)}</td><td>${html(
              p.stepId ? (run.steps.find((s) => s.id === p.stepId)?.name ?? '') : '',
            )}</td><td>${html(p.text)}</td></tr>`,
          )
          .join('')}</tbody></table>`;

  const fuss = `<p class="fuss">Erzeugt mit KaPlan am ${formatDate(today())}. Verzug gegenüber dem Basisplan in Arbeitstagen; Termine künftiger Schritte sind voraussichtlich (grau).${
    alle || !mit('verzug') ? '' : ' „Verzug je Ausführung“ ohne Ausführungen, von denen nichts gezählt wird.'
  }</p>`;

  return [
    logo ? `<style>${logoImSeitenrand(logo)}</style>` : '',
    kopf,
    mit('uebersicht') ? summen : '',
    mit('verzug') ? `<h2 class="abschnitt">Verzug je Ausführung</h2>${verzug}` : '',
    mit('nacharbeit') ? ursache : '',
    mit('basis') ? basis : '',
    mit('ausfuehrungen') ? ausfuehrungen : '',
    mit('erinnerungen') ? erinnerungen : '',
    mit('protokoll') ? protokoll : '',
    fuss,
  ].join('');
}
