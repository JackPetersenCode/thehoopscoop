import ReactDOM from 'react-dom/client'
import App from './App.tsx'
import './index.css'
import { installAxiosAuth } from './auth/ProAuth'

installAxiosAuth()

ReactDOM.createRoot(document.getElementById('root')!).render(
    <App />
)
