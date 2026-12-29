/**
 * Hinweis der Excel-Importe (Planliste, Funktionen): Zeilen der Datei, denen
 * die Pflichtangabe fehlt – sie werden nicht übernommen, die Vorschau nennt sie
 * mit ihrer Nummer in der Datei (`GeleseneTabelle.zeilenNummern`) und dem, was
 * sonst in ihnen steht. Ganz leere Zeilen liefert schon der Leser nicht.
 */
import { Callout } from '../../../shared/ui';

export interface UebersprungeneZeile {
  /** Nummer der Zeile, wie Excel sie zeigt. */
  nummer: number;
  /** Woran man die Zeile wiederfindet („Planprüfer LST“); leer = nichts Lesbares. */
  angabe: string;
}

/** So viele Zeilen nennt der Hinweis einzeln, wenn es mehr sind als `ALLE_BIS`. */
const EINZELN = 5;
const ALLE_BIS = 6;
const ANGABE_LAENGE = 50;

/**
 * Woran man eine übersprungene Zeile wiederfindet: höchstens drei der genannten
 * Angaben, ohne solche die erste Zelle mit einem Wort (nicht die bloße Zahl –
 * ein Datum stünde dort als Tageszahl von Excel).
 */
export function angabeDerZeile(zeile: readonly string[], angaben: readonly string[]): string {
  const genannt = angaben.map((a) => a.trim()).filter(Boolean).slice(0, 3).join(', ');
  const text = (genannt || (zeile.find((z) => /\p{L}/u.test(z ?? '')) ?? '').trim()).replace(/\s+/g, ' ');
  return text.length > ANGABE_LAENGE ? `${text.slice(0, ANGABE_LAENGE).trimEnd()} …` : text;
}

export function UebersprungeneZeilen({
  zeilen,
  fehlt,
  keineUebrig,
}: {
  zeilen: readonly UebersprungeneZeile[];
  /** Was den Zeilen fehlt, nach „ohne“ („Namen“, „Codierung und Titel“). */
  fehlt: string;
  /** Die Datei nennt keine Zeile, die sich übernehmen ließe. */
  keineUebrig: boolean;
}) {
  if (zeilen.length === 0) return null;
  const einzeln = zeilen.length > ALLE_BIS ? zeilen.slice(0, EINZELN) : zeilen;
  const teile = einzeln.map((z) => `${z.nummer}${z.angabe ? ` (${z.angabe})` : ''}`);
  if (zeilen.length > einzeln.length) teile.push(`${zeilen.length - einzeln.length} weitere`);
  const liste = teile.length > 1 ? `${teile.slice(0, -1).join(', ')} und ${teile[teile.length - 1]}` : teile[0];
  return (
    <Callout ton="warn" icon="!">
      {keineUebrig ? 'Die Datei enthält keine Zeile, die sich übernehmen lässt. ' : ''}
      {zeilen.length === 1
        ? `Eine Zeile ohne ${fehlt} wird nicht übernommen: Zeile ${liste}.`
        : `${zeilen.length} Zeilen ohne ${fehlt} werden nicht übernommen: Zeilen ${liste}.`}
    </Callout>
  );
}
