import { useEffect } from 'react'
import { Capacitor } from '@capacitor/core'
import { App as CapApp } from '@capacitor/app'
import { observatory } from '../store/useObservatory'

/**
 * Android Back button / back gesture: close the top-most UI (settings, tip, tour,
 * planet detail card), then leave the system view back to the intro, and only
 * exit the app from the intro (top-level) screen.
 */
export function BackButtonHandler() {
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return
    const handle = CapApp.addListener('backButton', () => {
      const handled = observatory.handleBack()
      if (!handled) {
        void CapApp.exitApp()
      }
    })
    return () => {
      void handle.then((h) => h.remove())
    }
  }, [])
  return null
}
