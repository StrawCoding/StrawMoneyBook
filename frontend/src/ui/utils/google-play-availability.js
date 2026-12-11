import { Capacitor } from '@capacitor/core'

/**
 * Google Play UI (subscriptions, promo codes, Play update prompts, Play store links, Play debug traces)
 * exists only in the Android app. Web and every other runtime must not render or trigger these.
 */
export function isGooglePlayUiAvailable() {
  return Capacitor.getPlatform() === 'android'
}

/** Store/download link shown to users: Play for Android, the web app for web. */
export function appDownloadUrl() {
  return isGooglePlayUiAvailable()
    ? 'https://play.google.com/store/apps/details?id=com.strawcoding.strawmoneybook'
    : 'https://www.strawmb.com/app/'
}
