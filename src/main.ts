import { mount } from 'svelte'
import App from './App.svelte'
import { native } from './native'
import './app.css'
mount(App, { target: document.body })
if (import.meta.env.PROD && !native && 'serviceWorker' in navigator)
  navigator.serviceWorker
    .register(import.meta.env.BASE_URL + 'sw.js')
    .catch(() => window.dispatchEvent(new Event('offline-error')))
