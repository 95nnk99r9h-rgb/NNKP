/**
 * Schützt eine Ansicht, die über der Seite liegt und keine eigene Adresse hat
 * (der Workflow-Editor), vor dem Verlassen mit „Zurück“ und Neuladen.
 *
 * „Zurück“: Der Browser wechselt die Adresse darunter, die Seite würde mit
 * allen Eingaben ausgehängt. Solange die Ansicht offen ist, wird die Adresse
 * deshalb sofort wiederhergestellt und stattdessen `onZurueck` ausgeführt.
 * `popstate` kommt vor `hashchange` – die Router (lib/router.ts, shell/router.ts)
 * lesen danach schon wieder die bisherige Adresse. Der neue Eintrag ersetzt den,
 * den „Zurück“ verlassen hat: Der Verlauf wird nicht länger, und nach dem
 * Schließen führt „Zurück“ wie gewohnt auf die vorige Seite.
 * Bei „Vorwärts“ und einer von Hand geänderten Adresse kommt er dagegen hinzu:
 * Nach dem Schließen führt „Zurück“ dann auf die Seite, die dort geöffnet wurde.
 *
 * Neuladen und Schließen des Fensters: Mit `geaendert` fragt der Browser nach
 * (`beforeunload`; den Text dazu bestimmt er). Das greift auch, wenn „Zurück“
 * KaPlan ganz verlässt.
 */
import { useEffect, useRef } from 'react';

export function useVerlassenAbfangen(geaendert: boolean, onZurueck: () => void): void {
  // Der Hörer bleibt über die ganze Zeit derselbe – mit der Adresse beim Öffnen
  const zurueck = useRef(onZurueck);
  useEffect(() => {
    zurueck.current = onZurueck;
  });

  useEffect(() => {
    const adresse = window.location.href;
    const abfangen = () => {
      if (window.location.href === adresse) return;
      window.history.pushState(null, '', adresse);
      zurueck.current();
    };
    window.addEventListener('popstate', abfangen);
    return () => window.removeEventListener('popstate', abfangen);
  }, []);

  useEffect(() => {
    if (!geaendert) return;
    const fragen = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      // Ältere Browser fragen nur mit gesetztem `returnValue`
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', fragen);
    return () => window.removeEventListener('beforeunload', fragen);
  }, [geaendert]);
}
