import { createRoot } from 'react-dom/client'
import '@fontsource-variable/manrope'
import 'leaflet/dist/leaflet.css'
import './styles/tokens.css'
import './styles/base.css'
import './styles/componentes.css'
import './styles/mapa.css'
import './styles/shell.css'
import './styles/pantallas.css'
import App from './App'

createRoot(document.getElementById('root')!).render(
  <App />,
)
