import { createRoot } from 'react-dom/client'
import '@fontsource-variable/wix-madefor-display'
import '@fontsource-variable/wix-madefor-text'
import './style.css'
import App from './App'
import { boot } from './store'
void boot()
createRoot(document.getElementById('root')!).render(<App />)
