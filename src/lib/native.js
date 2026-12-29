import { Capacitor } from '@capacitor/core'
import { App as CapApp } from '@capacitor/app'
import { StatusBar, Style } from '@capacitor/status-bar'
import { SplashScreen } from '@capacitor/splash-screen'

export const AUTH_DEEP_LINK = 'savora://auth-callback'

export const isNative = () => Capacitor.isNativePlatform()

export const authRedirectUrl = () => isNative() ? AUTH_DEEP_LINK : window.location.origin

export async function syncNativeChrome() {
  if (!isNative()) return
  const sysDark = typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches
  try {
    await StatusBar.setOverlaysWebView({ overlay: false })
    await StatusBar.setStyle({ style: Style.Default })
    await StatusBar.setBackgroundColor({ color: sysDark ? '#000000' : '#FFFFFF' })
  } catch { /* abaikan pada platform yang tidak mendukung */ }
}

export async function hideNativeSplash() {
  if (!isNative()) return
  try { await SplashScreen.hide() } catch { /* abaikan */ }
}

export function extractAuthTokens(rawUrl) {
  try {
    const parsed = new URL(rawUrl)
    const params = new URLSearchParams(parsed.hash ? parsed.hash.slice(1) : parsed.search)
    const access_token = params.get('access_token')
    const refresh_token = params.get('refresh_token')
    const code = params.get('code')
    const type = params.get('type') || ''
    if (access_token && refresh_token) return { access_token, refresh_token, type }
    if (code) return { code, type }
  } catch { /* URL tidak valid */ }
  return null
}

export function bindNativeListeners({ onAuthUrl, onBack }) {
  if (!isNative()) return () => {}
  const handles = []
  if (onAuthUrl) {
    handles.push(CapApp.addListener('appUrlOpen', event => {
      if (event?.url) onAuthUrl(event.url)
    }))
  }
  if (onBack) {
    handles.push(CapApp.addListener('backButton', ({ canGoBack }) => {
      if (!onBack() && !canGoBack) CapApp.exitApp()
    }))
  }
  return () => {
    for (const h of handles) h.then(l => l.remove()).catch(() => {})
  }
}
