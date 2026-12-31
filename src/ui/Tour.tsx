import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useLaden } from '../app/laden'
import { TOUR } from '../app/tour'

export function Tour() {
  const { tour, tourSchritt, sitzung, eingabe, blatt, funk } = useLaden()
  const nr = tour!, st = TOUR[nr]!, erledigt = !st.fertig || st.fertig(sitzung!), letzter = nr === TOUR.length - 1
  // Ist die Meldung gewählt, wandert die Markierung weiter zur Sprechtaste
  const ziel = blatt.art === 'trupp' ? 'truppseite' : (st.ziel === 'wiederholen' || st.ziel === 'verstanden') && (funk.art === st.ziel || erledigt) ? 'taste' : st.ziel
  const [loch, setLoch] = useState<DOMRect | null>(null)
  const knopf = useRef<HTMLButtonElement>(null)
  useLayoutEffect(() => {
    const miss = () => setLoch(ziel ? document.querySelector(`[data-tour="${ziel}"]`)?.getBoundingClientRect() ?? null : null)
    miss(); window.addEventListener('resize', miss); return () => window.removeEventListener('resize', miss)
  }, [ziel, eingabe])
  useEffect(() => { if (!st.tun) knopf.current?.focus() }, [nr, st.tun])
  const war = useRef(erledigt)
  // Mitmach-Schritt geschafft: kurz stehen lassen, dann weiter
  useEffect(() => {
    if (st.fertig && erledigt && !war.current) { const h = setTimeout(() => tourSchritt(nr + 1), 900); war.current = true; return () => clearTimeout(h) }
    war.current = erledigt
  }, [erledigt, nr, st.fertig, tourSchritt])

  const B = 360, H = st.tun ? 300 : 280, W = window.innerWidth, HO = window.innerHeight
  let x = (W - B) / 2, y = (HO - H) / 2
  if (loch) {
    if (loch.right + B + 24 < W) { x = loch.right + 16; y = loch.top }
    else if (loch.left - B - 24 > 0) { x = loch.left - B - 16; y = loch.top }
    else { x = Math.min(W - B - 16, Math.max(16, loch.left)); y = loch.top - H - 16 }
    // Auf der Seite des Trupps rechts unten, damit die Drucktasten frei bleiben
    if (ziel === 'truppseite') { x = W - B - 16; y = HO }
    // Am Funkgerät darüber, damit alle Tasten frei bleiben
    if (ziel === 'taste' || ziel === 'wiederholen' || ziel === 'verstanden') { x = Math.max(16, Math.min(W - B - 16, loch.left + loch.width / 2 - B / 2)); y = (document.querySelector('[data-tour="funk"]')?.getBoundingClientRect().top ?? loch.top) - H - 12 }
    y = Math.max(12, Math.min(HO - H - 12, y))
  }
  return (
    <>
      {loch ? <div className="loch" aria-hidden="true" style={{ left: loch.left - 5, top: loch.top - 5, width: loch.width + 10, height: loch.height + 10 }} /> : <div className="loch voll" aria-hidden="true" />}
      <section className="tourkarte" role="dialog" aria-label="Tour" style={{ left: x, top: y, width: B }}>
        <small>Schritt {nr + 1} von {TOUR.length}</small>
        <h2>{st.titel}</h2>
        <p aria-live="polite">{st.text}</p>
        {st.tun && <p className={`tun ${erledigt ? 'geschafft' : ''}`}>{erledigt ? 'Geschafft.' : st.tun}</p>}
        <div className="knoepfe">
          <button type="button" className="knopf rand" onClick={() => tourSchritt(letzter ? 0 : !erledigt ? nr + 1 : null)}>{letzter ? 'Von vorn' : !erledigt ? 'Schritt überspringen' : 'Tour beenden'}</button>
          <button ref={knopf} type="button" className="knopf blau" disabled={!erledigt} onClick={() => tourSchritt(letzter ? null : nr + 1)}>{letzter ? 'Fertig' : 'Weiter'}</button>
        </div>
      </section>
    </>
  )
}
