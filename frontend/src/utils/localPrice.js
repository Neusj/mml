const BASE_PRICE_USD = 49
const FALLBACK_PRICE_LABEL = 'USD 49'

const CURRENCY_BY_LOCALE = {
  'es-cl': 'CLP',
  'es-co': 'COP',
  'es-ar': 'ARS',
  'es-do': 'DOP',
  'es-mx': 'MXN',
  'es-es': 'EUR',
  'en-us': 'USD',
}

const CURRENCY_BY_REGION = {
  AR: 'ARS',
  CL: 'CLP',
  CO: 'COP',
  DO: 'DOP',
  ES: 'EUR',
  MX: 'MXN',
  US: 'USD',
}

const CURRENCY_BY_TIME_ZONE = {
  'America/Argentina/Buenos_Aires': 'ARS',
  'America/Argentina/Catamarca': 'ARS',
  'America/Argentina/Cordoba': 'ARS',
  'America/Argentina/Jujuy': 'ARS',
  'America/Argentina/La_Rioja': 'ARS',
  'America/Argentina/Mendoza': 'ARS',
  'America/Argentina/Rio_Gallegos': 'ARS',
  'America/Argentina/Salta': 'ARS',
  'America/Argentina/San_Juan': 'ARS',
  'America/Argentina/San_Luis': 'ARS',
  'America/Argentina/Tucuman': 'ARS',
  'America/Argentina/Ushuaia': 'ARS',
  'America/Bogota': 'COP',
  'America/Chicago': 'USD',
  'America/Denver': 'USD',
  'America/Detroit': 'USD',
  'America/Indiana/Indianapolis': 'USD',
  'America/Los_Angeles': 'USD',
  'America/Mexico_City': 'MXN',
  'America/Monterrey': 'MXN',
  'America/New_York': 'USD',
  'America/Phoenix': 'USD',
  'America/Santiago': 'CLP',
  'America/Santo_Domingo': 'DOP',
  'Europe/Madrid': 'EUR',
}

export function getDefaultCoursePriceLabel() {
  return FALLBACK_PRICE_LABEL
}

export function getBrowserLocale() {
  try {
    const intlLocale = Intl.NumberFormat().resolvedOptions().locale
    if (intlLocale) return intlLocale
  } catch {
    // Fall through to navigator locales.
  }

  if (typeof navigator !== 'undefined') {
    return navigator.languages?.[0] || navigator.language || 'en-US'
  }

  return 'en-US'
}

export function getBrowserTimeZone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || ''
  } catch {
    return ''
  }
}

export function getCurrencyForLocale(locale = getBrowserLocale(), timeZone = getBrowserTimeZone()) {
  if (CURRENCY_BY_TIME_ZONE[timeZone]) return CURRENCY_BY_TIME_ZONE[timeZone]

  const normalizedLocale = String(locale || '').replace('_', '-').toLowerCase()
  if (CURRENCY_BY_LOCALE[normalizedLocale]) return CURRENCY_BY_LOCALE[normalizedLocale]

  const region = normalizedLocale.split('-')[1]?.toUpperCase()
  return CURRENCY_BY_REGION[region] || 'USD'
}

export async function getLocalizedCoursePriceLabel(apiBaseUrl, locale = getBrowserLocale(), timeZone = getBrowserTimeZone()) {
  try {
    const currency = getCurrencyForLocale(locale, timeZone)
    if (currency === 'USD') return FALLBACK_PRICE_LABEL
    if (!apiBaseUrl) throw new Error('API base URL is required')

    const response = await fetch(`${apiBaseUrl}/public/exchange-rate/?currency=${encodeURIComponent(currency)}`)
    if (!response.ok) throw new Error('Local exchange rate request failed')

    const data = await response.json()
    const label = typeof data?.formatted_display === 'string' && data.formatted_display.trim()
      ? data.formatted_display
      : FALLBACK_PRICE_LABEL

    return label
  } catch {
    return FALLBACK_PRICE_LABEL
  }
}
