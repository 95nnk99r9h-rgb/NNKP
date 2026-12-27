/**
 * Hinweis und Wahl für Pläne in einem gebündelten Planverzeichnis, dessen
 * Planlauf schon abgeschlossen ist (`abgeschlossenerVerzeichnislauf`): eigener
 * Planlauf (vorgewählt) oder im Verzeichnis mitlaufen – etwa für
 * Nachgetragenes. Im Eintragsdialog und in „Planverzeichnis zuordnen …“.
 */
import type { ReactNode } from 'react';
import { Callout } from '../../../shared/ui';

/** `eigen` = eigener Planlauf, `mit` = gilt mit dem Verzeichnis als abgeschlossen. */
export type PlanlaufWahl = 'eigen' | 'mit';

export function AbgeschlossenesVerzeichnis({
  hinweis,
  wahl,
  onWahl,
  eigen,
  mit,
}: {
  hinweis: string;
  wahl: PlanlaufWahl;
  onWahl: (wahl: PlanlaufWahl) => void;
  /** Beschriftungen der beiden Möglichkeiten. */
  eigen: ReactNode;
  mit: ReactNode;
}) {
  return (
    <Callout ton="warn" icon="!">
      <div className="stack" style={{ gap: 10 }} role="radiogroup" aria-label="Planlauf des Plans">
        <span>{hinweis}</span>
        {([['eigen', eigen], ['mit', mit]] as const).map(([wert, text]) => (
          <label key={wert} className="checkbox" style={{ alignItems: 'flex-start' }}>
            <input
              type="radio"
              name="verzeichnis-abgeschlossen"
              className="mt-0.5 shrink-0"
              checked={wahl === wert}
              onChange={() => onWahl(wert)}
            />
            <span className="min-w-0">{text}</span>
          </label>
        ))}
      </div>
    </Callout>
  );
}
