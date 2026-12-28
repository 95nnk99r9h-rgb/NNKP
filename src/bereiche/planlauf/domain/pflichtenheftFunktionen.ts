/**
 * Umbenannte Funktionen im Pflichtenheft eines Projekts nachziehen: Die
 * Abschnitte „Ansprechpartner“ nennen Funktionen beim Namen, abweichende
 * Zeilennamen und der Stand der Ausgaben hängen an ihrem Schlüssel. Zwei Wege
 * führen hierher – die Umstellung eines Bestands auf den Funktionskatalog
 * (store/katalogUmstellung.ts) und das Umbenennen von Hand (`funktionAendern`
 * in bestand.ts über `funktionenNachziehen` in pflichtenheft.ts); worin sie
 * sich unterscheiden, sagt die `UmstellRegel`.
 */
import { funktionsSchluessel } from '../../../gemeinsam/register';
import type { Pflichtenheft, Role } from './types';

const norm = (s: string | null | undefined) => (s ?? '').trim().toLowerCase();

/** Entfernt Doppelte (ohne Groß-/Kleinschreibung), die erste Nennung bleibt. */
export function ohneDoppelte(namen: string[]): string[] {
  const gesehen = new Set<string>();
  return namen.filter((n) => {
    const k = norm(n);
    if (gesehen.has(k)) return false;
    gesehen.add(k);
    return true;
  });
}

/** Worin sich Katalogumstellung und Umbenennen von Hand unterscheiden. */
export interface UmstellRegel {
  /** Heutige Bezeichnung für eine Nennung, zu der das Projekt keine Funktion führt; ohne Umbenennung sie selbst. */
  nennungOhneFunktion: (name: string) => string;
  /** Dasselbe für einen Schlüssel (Bezeichnung und Gewerk), zu dem es keine Funktion gibt. */
  schluesselOhneFunktion: (name: string, gewerk: string | null) => string;
  /**
   * Behält eine der Funktionen ihre Bezeichnung: Steht die neue vor der
   * bisherigen? Die vorderste Bezeichnung eines Abschnitts beschriftet ihre
   * Zeilen allein mit dem Gewerk – was vorn bleibt, behält seine Beschriftung.
   */
  neueZuerst: boolean;
  /**
   * Nur beim Umbenennen von Hand: Galt die neue Bezeichnung im Projekt schon
   * vorher – für eine andere Funktion oder als Nennung in einem Abschnitt? Dann
   * kommt sie in keinen Abschnitt hinzu: Sie brächte die Personen der anderen
   * Funktionen mit. Die umbenannte Funktion wechselt dorthin, wo die Bezeichnung steht.
   */
  vergeben?: (name: string) => boolean;
}

/**
 * Stellt die Schlüssel `<Präfix><Abschnitt>|<bezeichnung>|<gewerk>` eines
 * Verzeichnisses um (abweichende Zeilennamen, Stand der letzten Ausgabe).
 * `umstellen` liefert zum Schlüssel der Funktion (`bezeichnung|gewerk`) den
 * neuen und ob er einem schon vorhandenen Eintrag vorgeht – je `abschnitt`, wie
 * ihn der Schlüssel nennt (Kennung bzw. fester Schlüssel). Schlüssel anderen
 * Aufbaus (etwa `ap:<Abschnitt>|<Kontakt>`, `ab:…`) bleiben.
 */
function schluesselUmstellen<W>(
  verzeichnis: Record<string, W>,
  praefix: string,
  umstellen: (funktion: string, abschnitt: string) => { schluessel: string; vorrang: boolean } | null,
): Record<string, W> {
  const bleibt: [string, W][] = [];
  const nachrangig: [string, W][] = [];
  const vorrangig: [string, W][] = [];
  for (const [k, wert] of Object.entries(verzeichnis)) {
    const rest = k.startsWith(praefix) ? k.slice(praefix.length) : null;
    const trenner = rest === null ? -1 : rest.indexOf('|');
    const funktion = trenner === -1 ? '' : rest!.slice(trenner + 1);
    // Nur Zeilen der Ansprechpartner tragen Bezeichnung und Gewerk
    const neu = funktion.includes('|') ? umstellen(funktion, rest!.slice(0, trenner)) : null;
    if (!neu) bleibt.push([k, wert]);
    else (neu.vorrang ? vorrangig : nachrangig).push([`${praefix}${rest!.slice(0, trenner)}|${neu.schluessel}`, wert]);
  }
  if (nachrangig.length === 0 && vorrangig.length === 0) return verzeichnis;
  const ergebnis: Record<string, W> = Object.fromEntries(bleibt);
  for (const [k, wert] of nachrangig) if (!(k in ergebnis)) ergebnis[k] = wert;
  for (const [k, wert] of vorrangig) ergebnis[k] = wert;
  return ergebnis;
}

/**
 * Pflichtenheft eines Projekts: Die Abschnitte „Ansprechpartner“ nennen
 * Funktionen beim Namen (in allen Gewerken), abweichende Zeilennamen und der
 * Stand der letzten Ausgabe hängen am Schlüssel der Funktion.
 *
 * * `funktionen`: Jede Nennung deckt danach dieselben Funktionen des Projekts
 *   wie vorher – in der Regel ist das die neue Bezeichnung. Behält eine der
 *   Funktionen ihre Bezeichnung (die übergreifende „Bauüberwachung“ neben
 *   „Bauüberwacher KIB“; eine besetzte Funktion, deren neue Bezeichnung schon
 *   vergeben ist), steht sie zusätzlich dabei – davor oder dahinter
 *   (`UmstellRegel.neueZuerst`). Beim Umbenennen von Hand auf eine schon
 *   vergebene Bezeichnung bleiben die Nennungen stehen (`UmstellRegel.vergeben`),
 *   auch ohne Funktion – sie nehmen sie beim Zurückbenennen wieder auf.
 * * `zeilenNamen`, `stand` (auch `standVorher` der letzten Ausgabe): Der
 *   Schlüssel folgt der Funktion, die umbenannt wurde – so bleibt die
 *   abweichende Bezeichnung an ihrer Zeile, und die nächste Ausgabe (bzw.
 *   „Letzte Ausgabe zurücknehmen“) meldet die Zeile nicht als entfallen und neu.
 *   Von Hand nur in den Abschnitten, in denen die Zeile danach noch steht.
 *
 * `vorher`/`nachher`: die Funktionen des Projekts vor und nach dem Umbenennen.
 * Ohne Treffer kommt dasselbe Objekt zurück.
 */
export function pflichtenheftUmstellen(
  ph: Pflichtenheft,
  vorher: readonly Role[],
  nachher: readonly Role[],
  regel: UmstellRegel,
): Pflichtenheft {
  const nachId = new Map(nachher.map((r) => [r.id, r]));
  const funktionenNeu = (funktionen: string[]): string[] => {
    const liste = funktionen.flatMap((nennung, i) => {
      // Heutige Bezeichnungen der Funktionen, die die Nennung bisher deckte (entfallene zählen nicht)
      const heute = vorher
        .filter((r) => norm(r.name) === norm(nennung))
        .map((r) => nachId.get(r.id)?.name)
        .filter((n): n is string => n !== undefined);
      if (heute.length === 0) return [regel.nennungOhneFunktion(nennung)];
      const neue = heute.filter((n) => norm(n) !== norm(nennung));
      if (neue.length > 0 && neue.every((n) => regel.vergeben?.(n))) {
        // Unmittelbar hinter ihrer jetzigen Bezeichnung kam die Nennung beim Umbenennen hinzu (siehe unten) –
        // führt sie keine Funktion mehr, entfällt sie wieder
        const hinzugekommen = neue.length === heute.length && i > 0 && neue.some((n) => norm(n) === norm(funktionen[i - 1]));
        return hinzugekommen ? [] : [nennung];
      }
      if (heute.length === neue.length) return neue;
      // Eine der Funktionen hat die bisherige Bezeichnung behalten – sie bleibt daneben stehen
      return regel.neueZuerst ? [...neue, nennung] : [nennung, ...neue];
    });
    const ergebnis = ohneDoppelte(liste);
    return ergebnis.length === funktionen.length && ergebnis.every((n, i) => n === funktionen[i]) ? funktionen : ergebnis;
  };

  let geaendert = false;
  const abschnitte = (ph.abschnitte ?? []).map((a) => {
    if (!Array.isArray(a.funktionen) || a.funktionen.length === 0) return a;
    const funktionen = funktionenNeu(a.funktionen);
    if (funktionen === a.funktionen) return a;
    geaendert = true;
    return { ...a, funktionen };
  });
  /** Nennt der Abschnitt (Kennung oder fester Schlüssel) die Bezeichnung nach dem Umbenennen? */
  const nennt = (abschnitt: string, name: string) =>
    abschnitte.some((a) => (a.id === abschnitt || a.schluessel === abschnitt) && a.funktionen?.some((f) => norm(f) === norm(name)));

  /** Schlüssel der Funktionen, die umbenannt wurden: früher → heute. */
  const umbenannteSchluessel = new Map<string, string>();
  for (const r of vorher) {
    const n = nachId.get(r.id);
    if (n && funktionsSchluessel(n) !== funktionsSchluessel(r)) umbenannteSchluessel.set(funktionsSchluessel(r), funktionsSchluessel(n));
  }
  const vorhanden = new Set(nachher.map(funktionsSchluessel));
  const umstellen = (funktion: string, abschnitt: string): { schluessel: string; vorrang: boolean } | null => {
    const heute = umbenannteSchluessel.get(funktion);
    if (heute) {
      const name = heute.slice(0, heute.lastIndexOf('|'));
      return regel.vergeben?.(name) && !nennt(abschnitt, name) ? null : { schluessel: heute, vorrang: true };
    }
    // Die Funktion gibt es unter diesem Schlüssel weiter (nicht umbenannt oder Bezeichnung behalten)
    if (vorhanden.has(funktion)) return null;
    // Keine Funktion dazu (entfallen oder nie vorhanden): was gilt, sagt die Regel
    const trenner = funktion.lastIndexOf('|');
    const name = funktion.slice(0, trenner);
    const gewerk = funktion.slice(trenner + 1);
    const neu = norm(regel.schluesselOhneFunktion(name, gewerk ? gewerk : null));
    return neu === name ? null : { schluessel: `${neu}|${gewerk}`, vorrang: false };
  };

  const zeilenNamen = ph.zeilenNamen ? schluesselUmstellen(ph.zeilenNamen, '', umstellen) : ph.zeilenNamen;
  const stand = ph.stand ? schluesselUmstellen(ph.stand, 'ap:', umstellen) : ph.stand;
  const letzte = Array.isArray(ph.ausgaben) ? ph.ausgaben.at(-1) : undefined;
  const standVorher = letzte?.standVorher ? schluesselUmstellen(letzte.standVorher, 'ap:', umstellen) : letzte?.standVorher;
  const ausgaben =
    letzte && standVorher !== letzte.standVorher ? [...ph.ausgaben.slice(0, -1), { ...letzte, standVorher }] : ph.ausgaben;
  if (!geaendert && zeilenNamen === ph.zeilenNamen && stand === ph.stand && ausgaben === ph.ausgaben) return ph;
  return {
    ...ph,
    ...(geaendert ? { abschnitte } : {}),
    ...(zeilenNamen !== ph.zeilenNamen ? { zeilenNamen } : {}),
    ...(stand !== ph.stand ? { stand } : {}),
    ...(ausgaben !== ph.ausgaben ? { ausgaben } : {}),
  };
}
