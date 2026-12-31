import { expect, test, type Page } from '@playwright/test'

const fehler = new WeakMap<Page, string[]>()
const oeffne = async (page: Page, basis: string, frage = '') => {
  const liste: string[] = []; fehler.set(page, liste)
  page.on('pageerror', (e) => liste.push(e.message))
  page.on('console', (m) => { if (m.type() === 'error') liste.push(m.text()) })
  // Keine Aufrufe zu fremden Hosts (CLAUDE.md)
  page.on('request', (r) => { if (!/^(file|data|blob):|^http:\/\/localhost:4173\//.test(r.url())) liste.push(`Netz: ${r.url()}`) })
  await page.goto(basis + frage)
}
test.afterEach(({ page }) => { expect(fehler.get(page)).toEqual([]) })

const sprich = async (page: Page, ms: number) => {
  const taste = page.locator('.sprechtaste')
  await expect(taste).toContainText('Sprechen', { timeout: 15000 })
  await taste.dispatchEvent('pointerdown', { pointerId: 1 }).catch(() => {})
  await page.waitForTimeout(ms)
  await taste.dispatchEvent('pointerup', { pointerId: 1 })
}
/** Antwortet mit „Verstanden“, bis niemand mehr auf Antwort wartet. */
const verstanden = async (page: Page, wer: string, ms = 200) => {
  await page.getByRole('button', { name: wer, exact: true }).click(); await page.getByRole('button', { name: 'Verstanden', exact: true }).click()
  await expect(async () => { await sprich(page, ms); await expect(page.locator('.kanal')).not.toContainText(`${wer} wartet auf Antwort`, { timeout: 300 }); await expect(page.locator('.funklog')).toContainText('Du Verstanden', { timeout: 300 }) }).toPass({ timeout: 20000 })
}
const leertaste = async (page: Page, ms: number) => { await expect(page.locator('.sprechtaste')).toContainText('Sprechen', { timeout: 15000 }); await page.keyboard.down('Space'); await page.waitForTimeout(ms); await page.keyboard.up('Space') }

test('Tour: Mitmach-Schritte gehen erst nach der Aufgabe weiter', async ({ page, baseURL }, info) => {
  await oeffne(page, baseURL!)
  await page.getByRole('button', { name: /Tour starten/ }).click()
  const karte = page.getByRole('dialog', { name: 'Tour' }), weiter = karte.getByRole('button', { name: 'Weiter' })
  for (let i = 0; i < 4; i++) await weiter.click()
  await expect(karte).toContainText('Schritt 5 von 10'); await expect(weiter).toBeDisabled()
  const uhr = await page.locator('.uhr').textContent()
  await leertaste(page, 1000)
  await expect(page.locator('.funklog')).toContainText(/Adler 200, Lindner … bar/, { timeout: 15000 })
  await expect(karte).toContainText('Schritt 6 von 10', { timeout: 20000 })
  // Markiert ist genau die Taste, die dran ist, und die Tourkarte verdeckt das Funkgerät nicht
  const markiert = async (name: string) => {
    const taste = page.getByRole('button', { name }), mitte = async (l: typeof taste) => { const b = (await l.boundingBox())!; return [Math.round(b.x + b.width / 2), Math.round(b.y + b.height / 2)] }
    await expect(async () => { const [a, b] = [await mitte(page.locator('.loch')), await mitte(taste)]; expect(Math.abs(a[0]! - b[0]!) + Math.abs(a[1]! - b[1]!)).toBeLessThan(3) }).toPass({ timeout: 3000 })
    const k = (await karte.boundingBox())!, f = (await page.getByRole('contentinfo', { name: 'Funkgerät' }).boundingBox())!
    expect(k.y + k.height).toBeLessThanOrEqual(f.y)
  }
  await markiert('Bitte wiederholen'); await page.screenshot({ path: info.outputPath('tour6.png') })
  await page.getByRole('button', { name: 'Bitte wiederholen' }).click(); await markiert('Sprechen'); await page.screenshot({ path: info.outputPath('tour6b.png') }); await leertaste(page, 1000)
  await expect(page.locator('.funklog')).toContainText('Lindner eins-neun-null', { timeout: 15000 })
  await expect(karte).toContainText('Schritt 7 von 10', { timeout: 20000 })
  await expect(page.locator('.kanal')).toContainText('Wassertrupp wartet auf Antwort')
  await markiert('Verstanden'); await page.screenshot({ path: info.outputPath('tour7a.png') })
  await page.getByRole('button', { name: 'Verstanden', exact: true }).click(); await markiert('Sprechen'); await leertaste(page, 1000)
  await expect(page.locator('.kanal')).toContainText('Kanal frei')
  await expect(karte).toContainText('Schritt 8 von 10', { timeout: 20000 })
  await page.locator('[data-tour="karte-2"]').getByRole('button', { name: 'Abfrage' }).click()
  await page.screenshot({ path: info.outputPath('tour7.png') })
  await page.getByRole('button', { name: 'Periodische Abfrage' }).click(); await page.screenshot({ path: info.outputPath('tour7b.png') })
  await page.getByRole('button', { name: '190', exact: true }).click()
  await expect(karte).toContainText('Schritt 9 von 10'); await weiter.click(); await karte.getByRole('button', { name: 'Fertig' }).click()
  expect(uhr).toBe('09:35:00')
  await expect(page.getByRole('button', { name: 'Einsatz starten' })).toBeVisible()
})

test('Szenario 1 komplett über die Oberfläche bis zur Auswertung', async ({ page, baseURL }, info) => {
  await oeffne(page, baseURL!, '?tempo=25')
  await page.getByRole('button', { name: 'Einsatz starten' }).click()
  await page.getByRole('button', { name: 'Überwachung übernehmen' }).click()
  const log = page.locator('.funklog'), karte = (n: number) => page.locator(`[data-tour="karte-${n}"]`)
  const lege = async (n: number, ruf: string, namen: string[], druck: string, si: boolean) => {
    await page.getByRole('button', { name: 'Trupp anlegen', exact: true }).click()
    const feld = (name: string) => page.getByRole('combobox', { name, exact: true })
    // Rufname getippt (Schreibweise egal), Fahrzeug und Truppführer aus der Liste, Truppmann getippt
    await feld('Funkrufname').fill(ruf.toLowerCase())
    await feld('Fahrzeug').click(); await page.getByRole('option', { name: '40/1' }).click()
    await feld('Truppführer').fill(namen[0]!.slice(0, 3)); await page.getByRole('option', { name: namen[0]!, exact: true }).click()
    await feld('Truppmann').fill(namen[1]!)
    await expect(page.getByLabel('Anfangsdruck in bar')).toHaveValue('300')
    for (let d = 300; d > Number(druck); d -= 10) await page.getByRole('button', { name: '10 bar weniger' }).click()
    if (si) await page.locator('.reiterzeile .schalter').click()
    await page.screenshot({ path: info.outputPath(`truppdaten${n}.png`) })
    await page.getByRole('button', { name: 'Übersicht', exact: true }).click(); await expect(karte(n)).toContainText(`${ruf} - 40/1`)
  }
  await expect(log).toContainText('Berger 300, Kern 300')
  await expect(page.locator('.kanal')).toContainText('Angriffstrupp wartet auf Antwort')
  await verstanden(page, 'Angriffstrupp')
  await expect(log).toContainText('Voss', { timeout: 20000 }); await verstanden(page, 'Sicherheitstrupp')
  await lege(1, 'Angriffstrupp', ['Berger', 'Kern'], '300', false)
  await lege(2, 'Sicherheitstrupp', ['Voss', 'Haas'], '290', true)
  await expect(log).toContainText('Angeschlossen', { timeout: 20000 }); await karte(1).getByRole('button', { name: 'Start' }).click(); await verstanden(page, 'Angriffstrupp')
  await expect(karte(1)).toContainText('Im Einsatz')
  await expect(log).toContainText('Einsatzziel erreicht', { timeout: 30000 })
  const ziel = Math.min(...(await log.textContent())!.match(/erreicht\. \w+ (\d+), \w+ (\d+)/)!.slice(1).map(Number))
  const trage = async (art: string, druck: number) => { await karte(1).getByRole('button', { name: 'Abfrage' }).click(); await page.getByRole('button', { name: art, exact: true }).click(); await page.getByRole('button', { name: String(druck), exact: true }).click(); const t = page.getByRole('button', { name: 'Trotzdem übernehmen' }); if (await t.isVisible()) await t.click(); await expect(page.getByRole('list', { name: 'Historie' }).locator('li').first()).toContainText(`${druck} bar`) }
  await trage('Einsatzziel erreicht', ziel); await expect(karte(1)).toContainText('Rückzug bei'); await verstanden(page, 'Angriffstrupp')
  await page.getByRole('button', { name: 'Angriffstrupp', exact: true }).click()
  const alarm = page.getByRole('alertdialog').filter({ hasText: 'Eine Abfrage des Trupps 1 ist fällig!' })
  await expect(alarm).toBeVisible({ timeout: 30000 })
  await page.screenshot({ path: info.outputPath('alarm.png') })
  await expect(alarm).toContainText('Übung, kein echter Einsatz')
  await alarm.getByRole('button', { name: 'OK' }).click(); await expect(alarm).toHaveCount(0); await expect(karte(1)).toContainText('JETZT')
  await page.getByRole('button', { name: 'Druckabfrage' }).click(); await sprich(page, 200)
  await expect(log).toContainText(/Hier Angriffstrupp\. Berger \d+/, { timeout: 15000 })
  const zweiter = Math.min(...(await log.textContent())!.match(/Hier Angriffstrupp\. \w+ (\d+), \w+ (\d+)/)!.slice(1).map(Number))
  await trage('Periodische Abfrage', zweiter)
  await page.getByRole('button', { name: 'Rückzug antreten' }).click(); await sprich(page, 200)
  await expect(log).toContainText('treten den Rückzug an', { timeout: 15000 })
  const r = Math.min(...(await log.textContent())!.match(/Rückzug an\. \w+ (\d+), \w+ (\d+)/)!.slice(1).map(Number))
  await verstanden(page, 'Angriffstrupp'); await trage('Rückzug angetreten', r); await expect(karte(1)).toContainText('Im Rückzug')
  await expect(log).toContainText('legen ab', { timeout: 30000 })
  const e = Math.min(...(await log.textContent())!.match(/legen ab\. \w+ (\d+), \w+ (\d+)/)!.slice(1).map(Number))
  await verstanden(page, 'Angriffstrupp')
  await page.getByRole('button', { name: 'Trupp beenden' }).click(); await page.getByRole('dialog').getByRole('button', { name: 'Beenden' }).click(); await page.getByRole('button', { name: String(e), exact: true }).click()
  await page.getByRole('button', { name: 'Zur Auswertung' }).click({ timeout: 30000 })
  await expect(page.locator('.urteil')).toContainText('Bestanden'); await expect(page.locator('.punkte')).toContainText('5 von 5')
  await page.screenshot({ path: info.outputPath('auswertung.png'), fullPage: true })
})

test('Ohne Funktext steht der Funkspruch nicht im DOM, in der Prüfung fehlen Pause und Umschalter', async ({ page, baseURL }) => {
  await oeffne(page, baseURL!)
  await page.getByRole('button', { name: 'Einsatznah' }).click(); await page.getByRole('button', { name: 'Prüfung' }).click()
  await page.getByRole('button', { name: 'Einsatz starten' }).click(); await page.getByRole('button', { name: 'Überwachung übernehmen' }).click()
  await expect(page.locator('.kanal')).toContainText('Angriffstrupp spricht', { timeout: 20000 })
  expect(await page.content()).not.toMatch(/melden uns an|300 bar/)
  await expect(page.getByRole('button', { name: 'Pause' })).toHaveCount(0); await expect(page.locator('.kanal .schalter')).toHaveCount(0)
  await expect(page.getByRole('group', { name: 'Tempo der Uhr' })).toHaveCount(0)
  await expect(page.getByText('Übung, kein echter Einsatz')).toBeVisible()
})

test('Passt ohne Scrollen auf 1366 × 768', async ({ page, baseURL }, info) => {
  await page.setViewportSize({ width: 1366, height: 768 }); await oeffne(page, baseURL!)
  const passt = () => page.evaluate(() => document.documentElement.scrollHeight <= innerHeight && document.documentElement.scrollWidth <= innerWidth)
  await page.screenshot({ path: info.outputPath('start.png') }); expect(await passt()).toBe(true)
  await page.getByRole('button', { name: /Tour starten/ }).click(); expect(await passt()).toBe(true)
  const zuHoch = await page.evaluate(() => [...document.querySelectorAll('.inhalt')].map((x) => x.scrollHeight - x.clientHeight))
  await page.screenshot({ path: info.outputPath('tafel.png') }); expect(Math.max(...zuHoch)).toBeLessThanOrEqual(1)
})

test('Tempo: ruhige Zeiten laufen schneller, bei Funk und beim Eintragen läuft die Uhr normal', async ({ page, baseURL }, info) => {
  test.setTimeout(120000)
  await page.setViewportSize({ width: 1366, height: 768 }); await oeffne(page, baseURL!)
  await page.getByRole('button', { name: 'Einsatz starten' }).click(); await page.getByRole('button', { name: 'Überwachung übernehmen' }).click()
  const log = page.locator('.funklog'), uhr = page.locator('.uhr')
  const sek = async () => { const [h, m, s] = (await uhr.textContent())!.split(':').map(Number); return h! * 3600 + m! * 60 + s! }
  const messe = async (ms: number) => { const a = await sek(), t = Date.now(); await page.waitForTimeout(ms); return ((await sek()) - a) / ((Date.now() - t) / 1000) }
  await page.getByRole('button', { name: '10-faches Tempo' }).click()
  await expect(log).toContainText('Berger 300, Kern 300', { timeout: 8000 })
  await expect(uhr).not.toHaveClass(/schnell/); expect(await messe(3000)).toBeLessThan(1.6)
  await verstanden(page, 'Angriffstrupp', 900)
  // Offene Eingabe hält die Uhr normal
  await expect(log).toContainText('Voss', { timeout: 30000 })
  // Solange jemand auf Antwort wartet, wird nicht vorgespult
  await page.waitForTimeout(13000); await expect(uhr).not.toHaveClass(/schnell/); await expect(page.getByRole('button', { name: 'Sicherheitstrupp', exact: true })).toHaveClass(/ruft/)
  await page.screenshot({ path: info.outputPath('ruft.png') }); await verstanden(page, 'Sicherheitstrupp', 900)
  await page.getByRole('button', { name: 'Trupp anlegen', exact: true }).click(); await page.waitForTimeout(13000)
  await expect(uhr).not.toHaveClass(/schnell/); expect(await messe(3000)).toBeLessThan(1.6)
  await page.getByRole('button', { name: 'Löschen' }).click(); await page.getByRole('button', { name: 'Trupp löschen' }).click()
  await expect(uhr).toHaveClass(/schnell/, { timeout: 12000 }); expect(await messe(2000)).toBeGreaterThan(6)
  await page.screenshot({ path: info.outputPath('tempo.png') })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await expect(log).toContainText('Angeschlossen', { timeout: 15000 }); await expect(uhr).not.toHaveClass(/schnell/)
})

test('Zu wenig Startdruck: Die Tafel nennt die Funktaste, und die Taste ist ganz lesbar', async ({ page, baseURL }, info) => {
  await page.setViewportSize({ width: 1366, height: 768 }); await oeffne(page, baseURL!)
  await page.getByRole('button', { name: 'Einsatz starten' }).click(); await page.getByRole('button', { name: 'Überwachung übernehmen' }).click()
  const taste = page.getByRole('button', { name: 'Startdruck zu niedrig: Flaschen tauschen' })
  expect(await taste.evaluate((x) => x.scrollWidth <= x.clientWidth && x.scrollHeight <= x.clientHeight)).toBe(true)
  await page.getByRole('button', { name: 'Trupp anlegen', exact: true }).click()
  const k = page.locator('[data-tour="karte-1"]')
  await page.getByRole('combobox', { name: 'Truppführer' }).fill('Berger'); await page.getByRole('combobox', { name: 'Truppmann' }).fill('Kern'); await page.getByLabel('Anfangsdruck in bar').fill('250')
  await k.getByRole('button', { name: 'Start' }).click({ force: true }) // grau, erklärt beim Drücken aber den Grund
  await expect(k.getByRole('alert')).toContainText('250 bar sind zu wenig, mindestens 270 bar sind nötig. Sende „Startdruck zu niedrig: Flaschen tauschen“.')
  await taste.click(); await page.screenshot({ path: info.outputPath('tauschen.png') })
  // Zwei Zeilen, auch fett ausgewählt: nicht breiter als die Taste, nicht höher als die Nachbarn
  const mass = await taste.evaluate((x) => { const r = document.createRange(); r.selectNodeContents(x); return { text: r.getBoundingClientRect().width, taste: x.clientWidth, hoch: x.getBoundingClientRect().height, oben: x.parentElement!.children[0]!.getBoundingClientRect().height } })
  expect(mass.text).toBeLessThanOrEqual(mass.taste); expect(mass.hoch).toBeLessThanOrEqual(mass.oben + 1)
})

test('Seite des Trupps: Reiter, Schnellauswahl, weitere Person und Seiten ohne Funktion', async ({ page, baseURL }, info) => {
  await page.setViewportSize({ width: 1366, height: 768 }); await oeffne(page, baseURL!)
  await page.getByRole('button', { name: 'Einsatz starten' }).click(); await page.getByRole('button', { name: 'Überwachung übernehmen' }).click()
  await page.getByRole('button', { name: 'Ersten Trupp anlegen' }).click()
  const k = page.locator('[data-tour="karte-1"]')
  // Nichts darf abgeschnitten sein
  expect(await page.locator('.reiterinhalt').evaluate((x) => x.scrollHeight - x.clientHeight)).toBeLessThanOrEqual(1)
  await page.screenshot({ path: info.outputPath('truppdaten.png') })
  await page.getByRole('button', { name: 'Person', exact: true }).click(); await expect(page.getByRole('combobox', { name: 'Truppmann 2' })).toBeVisible()
  await page.getByRole('button', { name: 'Truppmann 2 entfernen' }).click(); await expect(page.getByRole('combobox', { name: 'Truppmann 2' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Fahrzeug von Hand eingeben' }).click(); await page.getByRole('combobox', { name: 'Fahrzeug' }).fill('LF 8'); await expect(k).toContainText('LF 8')
  await page.getByRole('button', { name: 'Fahrzeug leeren' }).click(); await expect(k).not.toContainText('LF 8')
  await page.getByRole('tab', { name: 'Einsatzdaten' }).click()
  await page.getByRole('button', { name: '1. OG' }).click(); await page.getByRole('button', { name: 'Brandbekämpfung' }).click()
  await expect(page.getByLabel('Einsatzort')).toHaveValue('1. OG'); await expect(page.getByLabel('Auftrag')).toHaveValue('Brandbekämpfung')
  await page.screenshot({ path: info.outputPath('einsatzdaten.png') })
  await page.getByRole('tab', { name: 'Historie' }).click(); await expect(page.getByText('Noch keine Daten vorhanden')).toBeVisible()
  await page.getByLabel('Neue Meldung eingeben').fill('Tür gekühlt'); await page.getByRole('button', { name: 'Meldung eintragen' }).click()
  await expect(page.getByRole('list', { name: 'Historie' })).toContainText('Tür gekühlt'); await page.screenshot({ path: info.outputPath('historie.png') })
  await page.getByRole('button', { name: /Tagebuch/ }).click(); await expect(page.locator('.notiz')).toContainText('gibt es im Trainer nicht')
  await page.getByRole('button', { name: 'Mannschaft' }).click(); await expect(page.getByRole('dialog', { name: 'Namensschilder' })).toContainText('Berger')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.documentElement.scrollHeight <= innerHeight)).toBe(true)
})
