// Browser-Werkzeug der Testagenten (nicht Teil der Anwendung).
//
//   const { oeffnen } = require('<Pfad>/browser.cjs');
//   const { seite, bild, fehler, schliessen } = await oeffnen({ profil: '/…/profil-a' });
//
// `profil` ist ein Ordner für den localStorage: Derselbe Ordner führt den Bestand über mehrere
// Skripte weiter, ein neuer Ordner beginnt mit den Demodaten. Jeder Agent nimmt einen eigenen.
//
// `bild('name')` legt das Bild unter `<profil>-bilder/` ab, `bild('name', { ganz: true })` nimmt auch
// den Inhalt unterhalb des Fensters auf. Um im nächsten Skript an derselben Stelle weiterzumachen,
// den Teil ab `#` aus `seite.url()` als `adresse` übergeben (Kennungen sind zufällig).
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');

const BASIS = process.env.KAPLAN_URL || 'http://localhost:4173/';

async function oeffnen({ profil, adresse = '#/planlauf', breite = 1366, hoehe = 850, dunkel = false } = {}) {
  if (!profil) throw new Error('profil fehlt: eigener Ordner im Scratchpad');
  const kontext = await chromium.launchPersistentContext(profil, {
    viewport: { width: breite, height: hoehe },
    colorScheme: dunkel ? 'dark' : 'light',
    locale: 'de-DE',
    args: ['--lang=de-DE'],
    env: { ...process.env, LANG: 'de_DE.UTF-8', LANGUAGE: 'de' },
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
    bild: async (name, { ganz = false } = {}) => {
      const ordner = `${profil.replace(/\/+$/, '')}-bilder`;
      fs.mkdirSync(ordner, { recursive: true });
      const datei = path.join(ordner, `${name}.png`);
      if (ganz) {
        // Der Inhalt scrollt unter Umständen in `.content`, nicht im Fenster: Fenster so hoch machen
        const noetig = await seite.evaluate(() =>
          Math.max(document.documentElement.scrollHeight, ...[...document.querySelectorAll('.content')].map((e) => e.scrollHeight + e.getBoundingClientRect().top + 40)));
        await seite.setViewportSize({ width: breite, height: Math.min(Math.max(hoehe, Math.ceil(noetig)), 6000) });
      }
      await seite.screenshot({ path: datei });
      if (ganz) await seite.setViewportSize({ width: breite, height: hoehe });
      return datei;
    },
    schliessen: () => kontext.close(),
  };
}

module.exports = { oeffnen, BASIS };
