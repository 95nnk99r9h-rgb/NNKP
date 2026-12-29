/**
 * „Abgleichen und auswählen“: zeigt die Unterschiede zwischen Bestand und
 * Sicherung als Baum mit Kästchen (domain/abgleich.ts) und übernimmt die
 * gewählten Elemente samt Abhängigkeiten über store.datenAbgleichen.
 *
 * Ein breiter `Modal` (src/shared/ui.tsx) mit Fokus, Tab-Reihenfolge, Escape
 * und Fokus zurück wie jeder Dialog. Er schließt bewusst nicht per Klick auf
 * den Hintergrund (`klickDanebenSchliesst={false}`), damit eine aufwendige
 * Auswahl nicht versehentlich verloren geht. Er löst „Sicherung einspielen“ ab:
 * Der Fokus landet dabei in ihm und geht nach dem Schließen an „Einspielen“
 * zurück (die Kandidaten des abgelösten Dialogs, `fokusVorDemOeffnen`).
 *
 * Je Zeile steht, was die Übernahme ändert und was im Bestand verloren ginge.
 * Ist ein Element mit Verlust gewählt oder der Bestand neuer, fragt
 * `VerlustRueckfrage` vor der Übernahme nach (`rueckfrageElemente`) – mit allen
 * Änderungen des Elements und dem Angebot, vorher zu sichern. Die Kurzmeldung
 * danach nennt auch offene Schritte, die dabei ihre Person verloren haben.
 *
 * Ein im Bestand gelöschtes Projekt ist nicht vorgewählt: „Ganzes Projekt
 * wiederherstellen“ wählt alles auf einmal, die einzelnen Elemente stehen
 * zugeklappt unter „Einzeln auswählen“. Kommt ein Projekt, das der Bestand nicht
 * führt, nur teilweise mit, steht dort und in der Fußzeile, was fehlt – die
 * Abhängigkeiten reichen nur von einem Eintrag zu seinem Projekt, nicht umgekehrt.
 */
import { useMemo, useState } from 'react';
import {
  ZUSTAND_LABEL,
  abgleichAnwenden,
  abgleichErmitteln,
  besetzungNachAuswahl,
  mitAbhaengigkeiten,
  rueckfrageElemente,
  vorbelegung,
  type AbgleichAuswahl,
  type AbgleichElement,
  type AbgleichGruppe,
  type AbgleichProjekt,
  type BesetzungsFolge,
} from '../domain/abgleich';
import type { ID } from '../domain/types';
import { neuOhnePerson } from '../domain/zustaendigkeitsMeldung';
import { exportiereDaten } from '../store/storage';
import { newId, useStore } from '../store/store';
import { useToast } from '../../../shared/toast';
import { Icon } from '../../../shared/icons';
import { Callout, EmptyState, Modal } from '../../../shared/ui';
import { formatDate, today } from '../../../shared/dates';
import { zweitenKlickVerwerfen } from './SchrittStatus';
import type { Sicherung } from './SicherungEinspielen';
import './abgleich.css';

const ZUSTAND_FARBE: Record<AbgleichElement['zustand'], string> = {
  neu: 'blue',
  geaendert: 'orange',
  gleich: 'green',
  nur_bestand: '',
  geloescht: 'red',
};

/** Zeitpunkt für „zuletzt geändert“ – ohne Angabe „unbekannt“. */
export function zeitText(iso: string | null): string {
  if (!iso) return 'unbekannt';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'unbekannt';
  return d.toLocaleString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

/** Text der Quelle für Protokoll und Abbruchgrund, z. B. „Sicherung vom 12.10.2026“. */
export function quelleText(sicherung: Sicherung): string {
  return sicherung.stand ? `Sicherung vom ${formatDate(sicherung.stand)}` : `Sicherung „${sicherung.datei}“`;
}

const anzahl = (n: number, eins: string, mehr: string) => `${n} ${n === 1 ? eins : mehr}`;

/** „Bestand: 28.12.2026, 10:12 (neuer) · Sicherung: …“ – was es nur auf einer Seite gibt, ohne die andere. */
function zuletztText(e: AbgleichElement): string {
  const teile: string[] = [];
  if ((e.zustand !== 'neu' && e.zustand !== 'geloescht') || e.zuletztBestand) {
    teile.push(`Bestand: ${zeitText(e.zuletztBestand)}${e.bestandNeuer ? ' (neuer)' : ''}`);
  }
  if (e.zustand !== 'nur_bestand') teile.push(`Sicherung: ${zeitText(e.zuletztSicherung)}`);
  return teile.join(' · ');
}

/** So viele Sätze zeigt die Zeile eines Elements – alle nennt die Rückfrage. */
const VERLUST_IN_ZEILE = 5;

/** Elemente eines Projekts nach Gruppen in Worten: „141 Funktionen, 11 Kontakte, 8 Einträge“ – leere Gruppen entfallen. */
function umfangText(p: AbgleichProjekt, zaehlt: (e: AbgleichElement) => boolean): string {
  const eins: Record<string, string> = { Funktionen: 'Funktion', Kontakte: 'Kontakt', Workflows: 'Workflow', Einträge: 'Eintrag' };
  return p.gruppen
    .map((g) => ({ g, n: g.elemente.filter((e) => e.waehlbar && zaehlt(e)).length }))
    .filter(({ n }) => n > 0)
    .map(({ g, n }) => anzahl(n, eins[g.titel] ?? g.titel, g.titel))
    .join(', ');
}

/** Kästchen „Ganzes Projekt wiederherstellen“ – ist nur ein Teil gewählt, zeigt es den Zwischenzustand. */
function GanzesProjekt({ stand, umfang, onChange }: { stand: 'alles' | 'teil' | 'nichts'; umfang: string; onChange: (an: boolean) => void }) {
  return (
    <label className="ab-wahl ab-ganzes">
      <input
        type="checkbox"
        ref={(el) => {
          if (el) el.indeterminate = stand === 'teil';
        }}
        checked={stand === 'alles'}
        onChange={(ev) => onChange(ev.target.checked)}
      />
      <span className="ab-name">
        <strong>Ganzes Projekt wiederherstellen</strong>
        <span className="ab-zusatz"> · {umfang}</span>
      </span>
    </label>
  );
}

/** Was im Bestand verloren ginge, als Liste. */
function VerlustListe({ verlust, hoechstens = Infinity }: { verlust: string[]; hoechstens?: number }) {
  // Ein einzelner letzter Satz steht lieber da als „und 1 weiterer“
  const gezeigt = verlust.length > hoechstens + 1 ? verlust.slice(0, hoechstens) : verlust;
  return (
    <>
      <div>Im Bestand ginge verloren:</div>
      <ul>
        {gezeigt.map((v, i) => (
          <li key={i}>{v}</li>
        ))}
        {gezeigt.length < verlust.length ? <li>… und {verlust.length - gezeigt.length} weitere Angaben</li> : null}
      </ul>
    </>
  );
}

const KEINE_FOLGE: BesetzungsFolge = { uebernimmt: [], kommtHinzu: [], ohne: [] };

const uebernimmtText = (l: BesetzungsFolge['uebernimmt']) => `übernimmt ${l.map((u) => `„${u.funktion}“ von ${u.von}`).join(', ')}`;

/** Was aus den Funktionen einer Person wird. */
function FunktionsFolge({ folge }: { folge: BesetzungsFolge }) {
  return (
    <>
      {folge.uebernimmt.length ? <div className="ab-hinweis">{uebernimmtText(folge.uebernimmt)}</div> : null}
      {folge.ohne.map((o) => (
        <div className="ab-hinweis" key={o.funktion}>
          Kommt ohne „{o.funktion}“ – die Funktion hat dann {o.bei}.
        </div>
      ))}
    </>
  );
}

/** Was die Übernahme außer dem Verlust ändert – mit den Funktionen, die eine Person im Bestand noch nicht hat. */
const aenderungen = (e: AbgleichElement, folge: BesetzungsFolge): string[] => [
  ...e.unterschiede,
  ...folge.kommtHinzu.map((f) => `Funktion „${f}“ kommt hinzu`),
];

/**
 * Rückfrage vor „Übernehmen“: nennt je gewähltem Element alles, was sich im
 * Bestand ändert – zuerst, was verloren ginge. Schließen führt zur Auswahl
 * zurück – sie bleibt, übernommen ist dann nichts.
 */
function VerlustRueckfrage({
  elemente,
  folgeVon,
  projektVon,
  onSichern,
  onUebernehmen,
  onClose,
}: {
  elemente: AbgleichElement[];
  /** Was aus den Funktionen einer gewählten Person wird. */
  folgeVon: (e: AbgleichElement) => BesetzungsFolge;
  /** Bezeichnung des Projekts – leer, wenn sie nichts unterscheidet. */
  projektVon: (e: AbgleichElement) => string;
  onSichern: () => void;
  onUebernehmen: () => void;
  onClose: () => void;
}) {
  return (
    <Modal
      titel="Neueres im Bestand überschreiben?"
      sub={`${anzahl(elemente.length, 'gewähltes Element', 'gewählte Elemente')}`}
      onClose={onClose}
      klickDanebenSchliesst={false}
      footer={
        <>
          <button type="button" className="btn btn-outline" onClick={onSichern} title="Den jetzigen Bestand vorher als JSON sichern">
            <Icon name="export" size={14} /> Aktuellen Stand sichern
          </button>
          <span className="spacer" />
          <button type="button" className="btn" onClick={onClose}>
            Zurück zur Auswahl
          </button>
          <button type="button" className="btn btn-primary btn-rot" onClick={onUebernehmen}>
            Trotzdem übernehmen
          </button>
        </>
      }
    >
      <p>
        Hier ersetzt die Sicherung Angaben, die im Bestand neuer sind oder nur dort stehen. Das lässt sich nicht rückgängig
        machen – wer sie noch braucht, sichert den jetzigen Stand vorher oder nimmt das Element aus der Auswahl.
      </p>
      <ul className="ab-liste ab-rueckfrage">
        {elemente.map((e) => {
          const folge = folgeVon(e);
          const anders = aenderungen(e, folge);
          return (
            <li className="ab-zeile" key={e.schluessel}>
              <span className="ab-name">
                {e.bezeichnung}
                {[e.zusatz, projektVon(e)].filter(Boolean).map((t) => (
                  <span className="ab-zusatz" key={t}>
                    {' '}
                    · {t}
                  </span>
                ))}
              </span>
              <div className="ab-details">
                <div>zuletzt geändert – {zuletztText(e)}</div>
                {e.verlust.length ? (
                  <div className="ab-verlust">
                    <VerlustListe verlust={e.verlust} />
                  </div>
                ) : null}
                {anders.length ? (
                  <div className="ab-anders">
                    <div>{e.verlust.length ? 'Außerdem ändert sich:' : 'Es ändert sich:'}</div>
                    <ul>
                      {anders.map((u, i) => (
                        <li key={i}>{u}</li>
                      ))}
                    </ul>
                  </div>
                ) : null}
                <FunktionsFolge folge={folge} />
                {e.hinweise.map((h) => (
                  <div className="ab-hinweis" key={h}>
                    {h}
                  </div>
                ))}
              </div>
            </li>
          );
        })}
      </ul>
    </Modal>
  );
}

export function AbgleichDialog({
  sicherung,
  onClose,
  onUebernommen,
}: {
  sicherung: Sicherung;
  onClose: () => void;
  onUebernommen?: () => void;
}) {
  const { data, datenAbgleichen } = useStore();
  const toast = useToast();
  const [getrennt, setGetrennt] = useState<ID[]>([]);
  const [kopien, setKopien] = useState<ID[]>([]);
  const [nurUnterschiede, setNurUnterschiede] = useState(true);
  const [fehler, setFehler] = useState<string[]>([]);
  const [rueckfrage, setRueckfrage] = useState(false);
  /** Im Bestand gelöschte Projekte, deren Elemente zum einzelnen Auswählen aufgeklappt sind. */
  const [aufgeklappt, setAufgeklappt] = useState<ID[]>([]);
  const abgleich = useMemo(() => abgleichErmitteln(data, sicherung.daten, getrennt), [data, sicherung.daten, getrennt]);
  const [gewaehlt, setGewaehlt] = useState<Set<string>>(() => new Set(vorbelegung(abgleich)));

  // Auswahl samt Abhängigkeiten; Elemente eines Projekts, das als Kopie kommt, entfallen
  const alle = useMemo(() => {
    const kopie = new Set(kopien);
    return new Set(
      [...mitAbhaengigkeiten(abgleich, gewaehlt)].filter((k) => {
        const e = abgleich.elemente[k];
        return !(e.projectId !== null && kopie.has(e.projectId));
      }),
    );
  }, [abgleich, gewaehlt, kopien]);
  const direkt = [...alle].filter((k) => gewaehlt.has(k)).length;
  const mitgenommen = alle.size - direkt;
  const zuFragen = useMemo(() => rueckfrageElemente(abgleich, alle), [abgleich, alle]);
  /** Folgen für die Funktionen einer Person bei der jetzigen Auswahl – mit oder ohne eigenen Haken, ohne Angabe wie gewählt. */
  const folgeVon = (e: AbgleichElement, mitHaken = gewaehlt.has(e.schluessel)): BesetzungsFolge => {
    if (e.art !== 'kontakt') return KEINE_FOLGE;
    const haken = new Set(gewaehlt);
    if (mitHaken) haken.add(e.schluessel);
    else haken.delete(e.schluessel);
    return besetzungNachAuswahl(abgleich.besetzung, e, new Set(alle).add(e.schluessel), haken);
  };
  /** Im Bestand gelöscht – die Kopfzeile nennt sie beim Namen, statt ihre Elemente zu zählen. */
  const geloeschte = abgleich.projekte.filter((p) => p.projekt.zustand === 'geloescht');
  // Ohne Projekte, die als Kopie kommen – dort gibt es nichts zu wählen
  const nichtVorgewaehlt = Object.values(abgleich.elemente).filter(
    (e) =>
      e.waehlbar &&
      !e.vorbelegt &&
      !(e.projectId !== null && (kopien.includes(e.projectId) || geloeschte.some((p) => p.projectId === e.projectId))),
  ).length;
  /** Alle wählbaren Elemente eines Projekts samt Projektdaten. */
  const wahlVon = (p: AbgleichProjekt) => [p.projekt, ...p.gruppen.flatMap((g) => g.elemente)].filter((e) => e.waehlbar);
  /**
   * Kommt ein Projekt, das der Bestand nicht führt, nur teilweise mit, bliebe es
   * unvollständig: was fehlt, nach Gruppen – leer, wenn nichts oder alles kommt.
   */
  const fehltVon = (p: AbgleichProjekt) =>
    (p.projekt.zustand === 'geloescht' || p.projekt.zustand === 'neu') && alle.has(p.projekt.schluessel)
      ? umfangText(p, (e) => !alle.has(e.schluessel))
      : '';
  const unvollstaendigText = (p: AbgleichProjekt, fehlt: string) =>
    `unvollständig ${p.projekt.zustand === 'geloescht' ? 'zurück' : 'in den Bestand'} – nicht gewählt: ${fehlt}.`;

  const sichtbar = (e: AbgleichElement) => !nurUnterschiede || e.waehlbar;
  const gruppeSichtbar = (g: AbgleichGruppe) => g.elemente.some(sichtbar);
  const projektSichtbar = (p: AbgleichProjekt) =>
    sichtbar(p.projekt) || p.andereNummer !== null || p.gruppen.some(gruppeSichtbar);
  const nichtsZuZeigen = !abgleich.global.some(gruppeSichtbar) && !abgleich.projekte.some(projektSichtbar);

  // Was der Sicherung fehlt, bleibt: nichts zu übernehmen, aber auch nicht „Keine Unterschiede“
  const nurBestand = Object.values(abgleich.elemente).filter((e) => e.zustand === 'nur_bestand').length;

  const umschalten = (schluessel: string, an: boolean) => {
    setFehler([]);
    setGewaehlt((g) => {
      const neu = new Set(g);
      if (an) neu.add(schluessel);
      else neu.delete(schluessel);
      return neu;
    });
  };

  const elementeUmschalten = (elemente: AbgleichElement[], an: boolean) => {
    setFehler([]);
    setGewaehlt((alt) => {
      const neu = new Set(alt);
      for (const e of elemente) {
        if (!e.waehlbar) continue;
        if (an) neu.add(e.schluessel);
        else neu.delete(e.schluessel);
      }
      return neu;
    });
  };

  /** Eintrag „vermutlich dasselbe“: zusammenführen oder getrennt übernehmen – die Auswahl wandert mit. */
  const trennen = (e: AbgleichElement, trennenJa: boolean) => {
    const v = e.vermutlichDasselbe;
    if (!v || v.getrennt === trennenJa) return;
    setFehler([]);
    const von = `eintrag:${trennenJa ? v.bestandId : v.sicherungId}`;
    const nach = `eintrag:${trennenJa ? v.sicherungId : v.bestandId}`;
    setGewaehlt((g) => {
      const neu = new Set(g);
      if (trennenJa || neu.has(von)) neu.add(nach);
      neu.delete(von);
      return neu;
    });
    setGetrennt((g) => (trennenJa ? [...g, v.sicherungId] : g.filter((id) => id !== v.sicherungId)));
  };

  const kopieUmschalten = (projectId: ID, an: boolean) => {
    setFehler([]);
    setKopien((k) => (an ? [...k, projectId] : k.filter((id) => id !== projectId)));
  };

  /** `bestaetigt`: Die Rückfrage zu dem, was im Bestand verloren ginge, ist beantwortet. */
  const uebernehmen = (bestaetigt: boolean) => {
    const auswahl: AbgleichAuswahl = {
      elemente: [...gewaehlt],
      kopien,
      getrennt,
      quelle: quelleText(sicherung),
      zeitpunkt: new Date().toISOString(),
      bearbeiter: data.bearbeiter.name,
      heute: today(),
    };
    // Erst auf dem angezeigten Stand prüfen – bei einem Verstoß wird nichts übernommen
    const probe = abgleichAnwenden(data, sicherung.daten, auswahl, newId);
    if (!probe.ok) {
      setRueckfrage(false);
      setFehler(probe.fehler);
      return;
    }
    if (zuFragen.length > 0 && !bestaetigt) {
      setRueckfrage(true);
      return;
    }
    datenAbgleichen((d) => {
      const ergebnis = abgleichAnwenden(d, sicherung.daten, auswahl, newId);
      return ergebnis.ok ? ergebnis.daten : d;
    });
    const teile = [anzahl(probe.uebernommen, 'Element übernommen', 'Elemente übernommen')];
    if (probe.mitgenommen) teile.push(`${probe.mitgenommen} als Abhängigkeit mitgenommen`);
    if (probe.kopien) teile.push(anzahl(probe.kopien, 'Projekt als Kopie', 'Projekte als Kopie'));
    if (probe.beendet) teile.push(`${anzahl(probe.beendet, 'Planlauf', 'Planläufe')} durch die Sicherung ersetzt`);
    const ohne = neuOhnePerson(data, probe.daten);
    toast(
      `Abgleich übernommen – ${teile.join(', ')}${ohne ? `; ${anzahl(ohne, 'offener Schritt', 'offene Schritte')} jetzt ohne zuständige Person` : ''}.`,
    );
    onClose();
    onUebernommen?.();
  };

  const zeile = (e: AbgleichElement, gesperrt = false) => {
    const direktGewaehlt = gewaehlt.has(e.schluessel);
    const imErgebnis = alle.has(e.schluessel);
    const nurMitgenommen = imErgebnis && !direktGewaehlt;
    const v = e.vermutlichDasselbe;
    // Kommt die Person auch ohne eigenen Haken mit, entscheidet ein zweites Kästchen über ihre Funktionen
    const auchOhneHaken =
      e.uebernimmt.length > 0 &&
      imErgebnis &&
      !gesperrt &&
      (nurMitgenommen || mitAbhaengigkeiten(abgleich, [...gewaehlt].filter((k) => k !== e.schluessel)).has(e.schluessel));
    const [mitHaken, ohneHaken] = [folgeVon(e, true), folgeVon(e, false)];
    // Zur Wahl steht, was erst der Haken bringt – eine Funktion, die ohnehin frei wird, kommt auch so mit
    const zurWahl = auchOhneHaken ? mitHaken.uebernimmt.filter((u) => ohneHaken.ohne.some((o) => o.funktion === u.funktion)) : [];
    const jetzt = nurMitgenommen ? ohneHaken : mitHaken;
    const folge = { ...jetzt, uebernimmt: jetzt.uebernimmt.filter((u) => !zurWahl.includes(u)) };
    const anders = aenderungen(e, folge);
    return (
      <li className={`ab-zeile ab-${e.zustand}`} key={e.schluessel}>
        <label className="ab-wahl">
          <input
            type="checkbox"
            checked={e.waehlbar && !gesperrt && imErgebnis}
            disabled={!e.waehlbar || gesperrt || nurMitgenommen}
            onChange={(ev) => umschalten(e.schluessel, ev.target.checked)}
          />
          <span className="ab-name">
            {e.bezeichnung}
            {e.zusatz ? <span className="ab-zusatz"> · {e.zusatz}</span> : null}
          </span>
        </label>
        <span className="ab-kennzeichen">
          <span className={`badge ${ZUSTAND_FARBE[e.zustand]}`}>
            {e.zustand === 'geloescht' && e.geloescht
              ? `im Bestand gelöscht am ${formatDate(e.geloescht.am.slice(0, 10))}`
              : ZUSTAND_LABEL[e.zustand]}
          </span>
          {nurMitgenommen && !gesperrt ? <span className="badge purple">wird mitgenommen</span> : null}
          {v ? <span className="badge gelb">vermutlich dasselbe</span> : null}
        </span>
        {e.zustand !== 'gleich' || e.hinweise.length || v ? (
          <div className="ab-details">
            <div>zuletzt geändert – {zuletztText(e)}</div>
            {e.zustand === 'geloescht' && e.geloescht ? (
              <div className="ab-hinweis">
                Im Bestand von {e.geloescht.bearbeiter || 'unbekannt'} gelöscht ({zeitText(e.geloescht.am)}) – nur auf
                ausdrücklichen Wunsch wieder übernehmen.
              </div>
            ) : null}
            {e.zustand === 'nur_bestand' ? <div>Bleibt unverändert.</div> : null}
            {anders.length ? <div className="ab-unterschiede">{anders.join(' · ')}</div> : null}
            {e.waehlbar && e.verlust.length ? (
              <div className="ab-verlust">
                <VerlustListe verlust={e.verlust} hoechstens={VERLUST_IN_ZEILE} />
              </div>
            ) : null}
            {e.waehlbar && !gesperrt ? <FunktionsFolge folge={folge} /> : null}
            {zurWahl.length ? (
              <label className="checkbox ab-funktionen">
                <input
                  type="checkbox"
                  checked={direktGewaehlt}
                  onChange={(ev) => umschalten(e.schluessel, ev.target.checked)}
                />
                {uebernimmtText(zurWahl)}
              </label>
            ) : null}
            {e.hinweise.map((h) => (
              <div className="ab-hinweis" key={h}>
                {h}
              </div>
            ))}
            {v ? (
              <div className="ab-optionen" role="radiogroup" aria-label="Vermutlich derselbe Eintrag">
                <span>Im Bestand: {v.bestandBezeichnung}</span>
                <label className="checkbox">
                  <input type="radio" checked={!v.getrennt} onChange={() => trennen(e, false)} /> zusammenführen
                </label>
                <label className="checkbox">
                  <input type="radio" checked={v.getrennt} onChange={() => trennen(e, true)} /> getrennt übernehmen
                </label>
              </div>
            ) : null}
          </div>
        ) : null}
      </li>
    );
  };

  const gruppe = (g: AbgleichGruppe, schluessel: string, gesperrt = false) => {
    const elemente = g.elemente.filter(sichtbar);
    if (elemente.length === 0) return null;
    const waehlbar = g.elemente.filter((e) => e.waehlbar);
    const alleAn = waehlbar.length > 0 && waehlbar.every((e) => alle.has(e.schluessel));
    return (
      <div className="ab-gruppe" key={schluessel}>
        <div className="ab-gruppe-kopf">
          {waehlbar.length > 1 && !gesperrt ? (
            <input
              type="checkbox"
              aria-label={`${g.titel}: alle wählen`}
              checked={alleAn}
              onChange={(ev) => elementeUmschalten(g.elemente, ev.target.checked)}
            />
          ) : null}
          <span>
            {g.titel} ({elemente.length})
          </span>
        </div>
        <ul className="ab-liste">{elemente.map((e) => zeile(e, gesperrt))}</ul>
      </div>
    );
  };

  const projekt = (p: AbgleichProjekt) => {
    if (!projektSichtbar(p)) return null;
    const alsKopie = kopien.includes(p.projectId);
    const geloescht = p.projekt.zustand === 'geloescht';
    const wahl = wahlVon(p);
    const dabei = wahl.filter((e) => alle.has(e.schluessel)).length;
    const fehlt = fehltVon(p);
    // Bei einem gelöschten Projekt stehen die Elemente erst auf Wunsch da – oft weit über hundert
    const einzeln = geloescht && wahl.length > 1;
    const offen = !einzeln || aufgeklappt.includes(p.projectId);
    const listeId = `ab-einzeln-${p.projectId}`;
    return (
      <section className="ab-projekt" key={p.projectId}>
        <ul className="ab-liste ab-projekt-kopf">{zeile(p.projekt, alsKopie)}</ul>
        {p.andereNummer ? (
          <Callout ton="warn" icon="!">
            Gleiche Kennung, aber andere Projektnummer: im Bestand „{p.andereNummer.bestand}“, in der Sicherung „
            {p.andereNummer.sicherung}“ – vermutlich ein anderes Projekt.
            <div style={{ marginTop: 6 }}>
              <label className="checkbox">
                <input type="checkbox" checked={alsKopie} onChange={(ev) => kopieUmschalten(p.projectId, ev.target.checked)} />
                Als Kopie übernehmen (Projekt samt Inhalt mit neuen Kennungen)
              </label>
            </div>
          </Callout>
        ) : null}
        {alsKopie ? (
          <div className="ab-kopie-hinweis">
            Das Projekt der Sicherung wird mit Funktionen, Kontakten, Workflows, Einträgen und Planläufen als neues Projekt
            übernommen; das Projekt im Bestand bleibt unverändert.
            {p.kopieHinweise.map((h) => (
              <div className="ab-hinweis" key={h}>
                {h}
              </div>
            ))}
          </div>
        ) : (
          <>
            {einzeln ? (
              <GanzesProjekt
                stand={dabei === wahl.length ? 'alles' : dabei > 0 ? 'teil' : 'nichts'}
                umfang={umfangText(p, () => true)}
                onChange={(an) => elementeUmschalten(wahl, an)}
              />
            ) : null}
            {fehlt ? <div className="ab-hinweis ab-unvollstaendig">Kommt {unvollstaendigText(p, fehlt)}</div> : null}
            {einzeln ? (
              <button
                type="button"
                className="btn btn-sm btn-ghost ab-einzeln"
                aria-expanded={offen}
                aria-controls={listeId}
                onClick={() =>
                  setAufgeklappt((alt) => (offen ? alt.filter((id) => id !== p.projectId) : [...alt, p.projectId]))
                }
              >
                <Icon name="chevron" size={13} /> Einzeln auswählen
              </button>
            ) : null}
            <div id={listeId}>{offen ? p.gruppen.map((g) => gruppe(g, `${p.projectId}-${g.titel}`)) : null}</div>
          </>
        )}
      </section>
    );
  };

  return (
    <>
      <Modal
        titel="Sicherung abgleichen"
        sub={sicherung.datei}
        onClose={onClose}
        wide
        klasse="ab-modal"
        klickDanebenSchliesst={false}
        footer={
          <>
            {/* Auch hier – das Projekt selbst ist womöglich weit weggerollt */}
            {abgleich.projekte.map((p) => {
              const fehlt = fehltVon(p);
              return fehlt ? (
                <span className="ab-kopf-hinweis" role="status" key={p.projectId}>
                  „{p.bezeichnung}“ kommt {unvollstaendigText(p, fehlt)}
                </span>
              ) : null;
            })}
            <span className="ab-zahl">
              {anzahl(direkt, 'Element', 'Elemente')} gewählt
              {mitgenommen ? `, ${mitgenommen} mitgenommen` : ''}
              {kopien.length ? `, ${anzahl(kopien.length, 'Projekt', 'Projekte')} als Kopie` : ''}
            </span>
            <span className="spacer" />
            <button type="button" className="btn" onClick={onClose}>
              Abbrechen
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={alle.size === 0 && kopien.length === 0}
              onClickCapture={zweitenKlickVerwerfen}
              onClick={() => uebernehmen(false)}
            >
              Übernehmen
            </button>
          </>
        }
      >
        <div className="ab-kopf">
          <label className="checkbox">
            <input type="checkbox" checked={nurUnterschiede} onChange={(e) => setNurUnterschiede(e.target.checked)} />
            Nur Unterschiede
          </label>
          <span className="ab-zahl">
            {abgleich.unterschiede
              ? anzahl(abgleich.unterschiede, 'Unterschied', 'Unterschiede')
              : nurBestand
                ? `${anzahl(nurBestand, 'Element', 'Elemente')} nur im Bestand`
                : 'Keine Unterschiede'}
          </span>
          <span className="spacer" />
          <button type="button" className="btn btn-sm btn-outline" onClick={() => setGewaehlt(new Set(vorbelegung(abgleich)))}>
            Vorbelegung
          </button>
          <button type="button" className="btn btn-sm btn-outline" onClick={() => setGewaehlt(new Set())}>
            Nichts wählen
          </button>
          {geloeschte.length ? (
            <span className="ab-kopf-hinweis">
              Im Bestand gelöscht: {geloeschte.map((p) => `„${p.bezeichnung}“`).join(', ')} – zum Zurückholen beim Projekt „Ganzes
              Projekt wiederherstellen“ wählen.
            </span>
          ) : null}
          {nichtVorgewaehlt ? (
            <span className="ab-kopf-hinweis">
              {nichtVorgewaehlt === 1
                ? '1 Element ist nicht vorgewählt – bitte prüfen.'
                : `${nichtVorgewaehlt} Elemente sind nicht vorgewählt – bitte einzeln prüfen.`}
            </span>
          ) : null}
        </div>

        {fehler.length ? (
          <div style={{ marginBottom: 14 }}>
            <Callout ton="error" icon="!">
              Nichts übernommen – der Stand nach dem Abgleich wäre nicht stimmig:
              <ul className="ab-fehler">
                {fehler.slice(0, 8).map((f) => (
                  <li key={f}>{f}</li>
                ))}
              </ul>
              {fehler.length > 8 ? `… und ${fehler.length - 8} weitere.` : null}
            </Callout>
          </div>
        ) : null}

        {nichtsZuZeigen ? (
          <EmptyState
            icon="check"
            titel={nurBestand ? 'Nichts zu übernehmen' : 'Keine Unterschiede'}
            text={
              nurBestand
                ? `${nurBestand === 1 ? '1 Element gibt es nur im Bestand – es bleibt' : `${nurBestand} Elemente gibt es nur im Bestand – sie bleiben`} unverändert. Zum Ansehen „Nur Unterschiede“ ausschalten.`
                : 'Die Sicherung enthält nichts, was vom Bestand in diesem Browser abweicht.'
            }
          />
        ) : (
          <>
            {abgleich.global.some(gruppeSichtbar) ? (
              <section className="ab-abschnitt">
                <div className="ab-abschnitt-titel">Übergreifend</div>
                {abgleich.global.map((g) => gruppe(g, `global-${g.titel}`))}
              </section>
            ) : null}
            {abgleich.projekte.some(projektSichtbar) ? (
              <section className="ab-abschnitt">
                <div className="ab-abschnitt-titel">Projekte</div>
                {abgleich.projekte.map(projekt)}
              </section>
            ) : null}
          </>
        )}
      </Modal>
      {rueckfrage ? (
        <VerlustRueckfrage
          elemente={zuFragen}
          folgeVon={(e) => folgeVon(e)}
          projektVon={(e) =>
            abgleich.projekte.length > 1 && e.projectId !== null && e.art !== 'projekt'
              ? (abgleich.projekte.find((p) => p.projectId === e.projectId)?.bezeichnung ?? '')
              : ''
          }
          onSichern={() => exportiereDaten(data)}
          onUebernehmen={() => uebernehmen(true)}
          onClose={() => setRueckfrage(false)}
        />
      ) : null}
    </>
  );
}
