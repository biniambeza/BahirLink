import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'  // This imports all your styles
import App from './App.jsx'
import { installGlobalAuth } from './config/api'

// Every axios call to the backend carries the bearer token.
installGlobalAuth()

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
