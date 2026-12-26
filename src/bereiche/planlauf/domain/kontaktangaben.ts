/**
 * Angaben an Kontakten für Anzeige und E-Mail aufbereiten – gespeichert bleibt,
 * was eingetragen oder importiert wurde.
 */

/** Rechnername mit Punkt und Endung (auch „host.de:443“), danach Pfad, Abfrage oder nichts. */
const HOST = /^[\p{L}\p{N}-]+(\.[\p{L}\p{N}-]+)*\.(\p{L}{2,}|xn--[a-z0-9-]+)(:\d+)?([/?#]|$)/iu;

/**
 * Webadresse zu einem eingetragenen Link: mit http:// oder https:// unverändert,
 * ohne Protokoll („firma.sharepoint.com/sites/x“, „//firma.de/x“) mit https:// –
 * sonst öffnete der Browser eine Adresse unterhalb von KaPlan. Alles andere
 * (javascript:, file:, Laufwerk, Netzpfad, freier Text) ist kein Weblink: null.
 */
export function webAdresse(text: string): string | null {
  const t = text.trim();
  if (/^https?:\/\/\S/i.test(t)) return t;
  const ohneProtokoll = t.replace(/^\/\//, '');
  return HOST.test(ohneProtokoll) ? `https://${ohneProtokoll}` : null;
}
