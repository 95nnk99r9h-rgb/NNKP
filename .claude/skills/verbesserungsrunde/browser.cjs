// Browser-Werkzeug der Testagenten (nicht Teil der Anwendung).
//
//   const { oeffnen } = require('<Pfad>/browser.cjs');
//   const { seite, bild, fehler, schliessen } = await oeffnen({ profil: '/…/profil-a' });
//
// `profil` ist ein Ordner für den localStorage: Derselbe Ordner führt den Bestand über mehrere
// Skripte weiter, ein neuer Ordner beginnt mit den Demodaten. Jeder Agent nimmt einen eigenen.
const { chromium } = require('playwright');
const path = require('node:path');

const BASIS = process.env.KAPLAN_URL || 'http://localhost:4173/';

async function oeffnen({ profil, adresse = '#/planlauf', breite = 1366, hoehe = 850, dunkel = false } = {}) {
  if (!profil) throw new Error('profil fehlt: eigener Ordner im Scratchpad');
  const kontext = await chromium.launchPersistentContext(profil, {
    viewport: { width: breite, height: hoehe },
    colorScheme: dunkel ? 'dark' : 'light',
    locale: 'de-DE',
    timezoneId: 'Europe/Berlin',
    reducedMotion: 'reduce',
    acceptDownloads: true,
  });
  const seite = kontext.pages()[0] || (await kontext.newPage());
  seite.setDefaultTimeout(8000);
  const fehler = [];
  seite.on('pageerror', (e) => fehler.push(`Ausnahme: ${e.message}`));
  seite.on('console', (m) => m.type() === 'error' && fehler.push(`Konsole: ${m.text()}`));
  await seite.goto(new URL(adresse, BASIS).href);
  await seite.locator('.content').first().waitFor();
  return {
    seite,
    fehler,
    bild: async (name) => {
      const datei = path.join(profil, `${name}.png`);
      await seite.screenshot({ path: datei });
      return datei;
    },
    schliessen: () => kontext.close(),
  };
}

module.exports = { oeffnen, BASIS };
