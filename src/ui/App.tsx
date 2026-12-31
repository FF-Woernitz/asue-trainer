import { useEffect } from 'react'
import { useLaden } from '../app/laden'
import { Auswertung } from './Auswertung'
import { Einsatz } from './Einsatz'
import { Lage } from './Lage'
import { Start } from './Start'

export function App() {
  const ansicht = useLaden((z) => z.ansicht), thema = useLaden((z) => z.thema)
  useEffect(() => { document.documentElement.dataset.thema = thema }, [thema])
  useEffect(() => { window.scrollTo(0, 0) }, [ansicht])
  return ansicht === 'start' ? <Start /> : ansicht === 'lage' ? <Lage /> : ansicht === 'einsatz' ? <Einsatz /> : <Auswertung />
}
