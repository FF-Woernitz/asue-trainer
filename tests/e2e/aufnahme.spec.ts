import { expect, test, type Page } from '@playwright/test'

// Künstliches Mikrofon von Chromium: piept regelmäßig, fragt nicht nach Erlaubnis
test.use({ launchOptions: { args: ['--autoplay-policy=no-user-gesture-required', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] } })

const uebe = async (page: Page, adresse: string, aufnehmen = true) => {
  await page.goto(adresse)
  if (aufnehmen) await page.getByRole('button', { name: 'Aufnehmen fürs Ergebnis' }).click()
  await page.getByRole('button', { name: 'Einsatz starten' }).click()
  await page.getByRole('button', { name: 'Überwachung übernehmen' }).click()
  await expect(page.locator('.funklog')).toContainText('Berger 300, Kern 300', { timeout: 20000 })
  // Ist der Kanal belegt, kommt der Sperrton. Dann noch einmal, wie im echten Funk.
  await expect(async () => {
    await expect(page.locator('.sprechtaste')).toContainText('Sprechen', { timeout: 15000 })
    await page.keyboard.down('Space'); await page.waitForTimeout(1600); await page.keyboard.up('Space')
    await expect(page.locator('.funklog')).toContainText('Du Angriffstrupp von', { timeout: 1500 })
  }).toPass({ timeout: 40000 })
  await page.waitForTimeout(700)
}
const zurAuswertung = async (page: Page) => {
  await page.getByRole('button', { name: 'Übung beenden' }).click()
  const ja = page.getByRole('dialog').getByRole('button', { name: /beenden|Auswertung/i })
  if (await ja.first().isVisible().catch(() => false)) await ja.first().click()
}

test('Eigener Funkspruch lässt sich in der Auswertung anhören und speichern', async ({ page, baseURL }, info) => {
  await uebe(page, baseURL! + '?tempo=2'); await zurAuswertung(page)
  const teil = page.locator('.deinfunk')
  await expect(teil).toContainText('Dein Funk im Wortlaut'); await expect(teil.locator('tbody tr')).toHaveCount(1)
  await expect(teil).toContainText('start-mit-transkription.bat')
  await teil.getByRole('button', { name: /anhören/ }).click(); await expect(teil.locator('tr.spielt')).toHaveCount(1)
  await page.screenshot({ path: info.outputPath('deinfunk.png'), fullPage: true })
  const warte = page.waitForEvent('download'); await teil.getByRole('button', { name: 'Aufnahmen speichern' }).click()
  expect((await warte).suggestedFilename()).toBe('asue-funk-zimmerbrand-ruhig.zip')
})

test('Ohne Aufnahme bleibt das Mikrofon aus', async ({ page, baseURL }) => {
  await page.addInitScript(() => { const w = window as unknown as { mikro: number }; w.mikro = 0; const m = navigator.mediaDevices; if (m) { const alt = m.getUserMedia.bind(m); m.getUserMedia = (x) => { w.mikro++; return alt(x) } } })
  await uebe(page, baseURL! + '?tempo=2', false); await zurAuswertung(page)
  await expect(page.locator('.urteil')).toBeVisible(); await expect(page.locator('.deinfunk')).toHaveCount(0)
  expect(await page.evaluate(() => (window as unknown as { mikro: number }).mikro)).toBe(0)
})

test('Mitschrift erscheint erst in der Auswertung', async ({ page, baseURL }) => {
  test.skip(!baseURL!.startsWith('http'), 'Das Transkriptionsprogramm liefert die Seite immer über http aus')
  const anfragen: number[] = []
  await page.route('**/erkennen', async (r) => { anfragen.push(r.request().postDataBuffer()?.length ?? 0); await r.fulfill({ json: { text: ' Angriffstrupp, wie ist euer Druck? 190 Bar.' } }) })
  await uebe(page, baseURL! + '?tempo=2&transkription=1')
  await expect.poll(() => anfragen.length).toBe(1)
  // Mindestens 1,6 s Ton, 16.000 Werte je Sekunde zu 4 Byte
  expect(anfragen[0]).toBeGreaterThan(1.6 * 16000 * 4); expect(anfragen[0]! % 4).toBe(0)
  expect(await page.content()).not.toContain('wie ist euer Druck')
  await zurAuswertung(page)
  await expect(page.locator('.deinfunk')).toContainText('Angriffstrupp, wie ist euer Druck? 190 bar.')
})
