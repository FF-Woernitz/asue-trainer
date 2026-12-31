import { createRoot } from 'react-dom/client'
import '@fontsource/lato/latin-400.css'
import '@fontsource/lato/latin-700.css'
import './ui/thema.css'
import './ui/stil.css'
import { App } from './ui/App'

createRoot(document.getElementById('wurzel')!).render(<App />)
