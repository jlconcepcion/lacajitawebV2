import React from 'react'
import ReactDOM from 'react-dom/client'
import LaCajitaTV from './src/App.jsx'
import { initAnalytics } from './src/utils/analytics.js'

initAnalytics()

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <LaCajitaTV />
  </React.StrictMode>
)
