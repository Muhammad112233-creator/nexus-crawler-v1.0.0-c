/**
 * Country centre points for the bubble map. These are approximate centres, not borders: a bubble says "leads
 * whose country field names this country", not where they are inside it. Country names come from the pages
 * themselves, so spelling varies; common aliases and two-letter codes are matched, anything else is reported
 * as "not placed" instead of being guessed.
 */

type Point = readonly [lat: number, lon: number]

const COUNTRIES: ReadonlyArray<readonly [name: string, point: Point, aliases?: readonly string[]]> = [
  ['Afghanistan', [33.9, 67.7], ['af']], ['Albania', [41.2, 20.2], ['al']], ['Algeria', [28.0, 1.7], ['dz']],
  ['Argentina', [-38.4, -63.6], ['ar']], ['Armenia', [40.1, 45.0], ['am']], ['Australia', [-25.3, 133.8], ['au']],
  ['Austria', [47.5, 14.6], ['at']], ['Azerbaijan', [40.1, 47.6], ['az']], ['Bahrain', [26.0, 50.6], ['bh']],
  ['Bangladesh', [23.7, 90.4], ['bd']], ['Belarus', [53.7, 27.9], ['by']], ['Belgium', [50.5, 4.5], ['be']],
  ['Bolivia', [-16.3, -63.6], ['bo']], ['Bosnia and Herzegovina', [43.9, 17.7], ['ba', 'bosnia']], ['Brazil', [-14.2, -51.9], ['br', 'brasil']],
  ['Bulgaria', [42.7, 25.5], ['bg']], ['Cambodia', [12.6, 104.9], ['kh']], ['Cameroon', [7.4, 12.4], ['cm']],
  ['Canada', [56.1, -106.3], ['ca']], ['Chile', [-35.7, -71.5], ['cl']], ['China', [35.9, 104.2], ['cn', "people's republic of china", 'prc']],
  ['Colombia', [4.6, -74.3], ['co']], ['Costa Rica', [9.7, -83.8], ['cr']], ['Croatia', [45.1, 15.2], ['hr']],
  ['Cuba', [21.5, -77.8], ['cu']], ['Cyprus', [35.1, 33.4], ['cy']], ['Czech Republic', [49.8, 15.5], ['cz', 'czechia']],
  ['Denmark', [56.3, 9.5], ['dk']], ['Dominican Republic', [18.7, -70.2], ['do']], ['Ecuador', [-1.8, -78.2], ['ec']],
  ['Egypt', [26.8, 30.8], ['eg']], ['El Salvador', [13.8, -88.9], ['sv']], ['Estonia', [58.6, 25.0], ['ee']],
  ['Ethiopia', [9.1, 40.5], ['et']], ['Finland', [61.9, 25.7], ['fi']], ['France', [46.2, 2.2], ['fr']],
  ['Georgia', [42.3, 43.4], ['ge']], ['Germany', [51.2, 10.5], ['de', 'deutschland']], ['Ghana', [7.9, -1.0], ['gh']],
  ['Greece', [39.1, 21.8], ['gr']], ['Guatemala', [15.8, -90.2], ['gt']], ['Honduras', [15.2, -86.2], ['hn']],
  ['Hong Kong', [22.3, 114.2], ['hk']], ['Hungary', [47.2, 19.5], ['hu']], ['Iceland', [64.96, -19.0], ['is']],
  ['India', [20.6, 78.96], ['in', 'bharat']], ['Indonesia', [-0.8, 113.9], ['id']], ['Iran', [32.4, 53.7], ['ir']],
  ['Iraq', [33.2, 43.7], ['iq']], ['Ireland', [53.4, -8.2], ['ie']], ['Israel', [31.0, 34.9], ['il']],
  ['Italy', [41.9, 12.6], ['it', 'italia']], ['Ivory Coast', [7.5, -5.5], ['ci', "cote d'ivoire", "côte d'ivoire"]], ['Jamaica', [18.1, -77.3], ['jm']],
  ['Japan', [36.2, 138.3], ['jp']], ['Jordan', [30.6, 36.2], ['jo']], ['Kazakhstan', [48.0, 66.9], ['kz']],
  ['Kenya', [-0.02, 37.9], ['ke']], ['Kuwait', [29.3, 47.5], ['kw']], ['Kyrgyzstan', [41.2, 74.8], ['kg']],
  ['Laos', [19.9, 102.5], ['la']], ['Latvia', [56.9, 24.6], ['lv']], ['Lebanon', [33.9, 35.9], ['lb']],
  ['Libya', [26.3, 17.2], ['ly']], ['Lithuania', [55.2, 23.9], ['lt']], ['Luxembourg', [49.8, 6.1], ['lu']],
  ['Malaysia', [4.2, 101.98], ['my']], ['Maldives', [3.2, 73.2], ['mv']], ['Mexico', [23.6, -102.6], ['mx', 'méxico']],
  ['Moldova', [47.4, 28.4], ['md']], ['Mongolia', [46.9, 103.8], ['mn']], ['Morocco', [31.8, -7.1], ['ma']],
  ['Myanmar', [21.9, 95.96], ['mm', 'burma']], ['Nepal', [28.4, 84.1], ['np']], ['Netherlands', [52.1, 5.3], ['nl', 'holland', 'the netherlands']],
  ['New Zealand', [-40.9, 174.9], ['nz']], ['Nicaragua', [12.9, -85.2], ['ni']], ['Nigeria', [9.1, 8.7], ['ng']],
  ['North Macedonia', [41.6, 21.7], ['mk', 'macedonia']], ['Norway', [60.5, 8.5], ['no']], ['Oman', [21.5, 55.9], ['om']],
  ['Pakistan', [30.4, 69.3], ['pk']], ['Palestine', [31.95, 35.2], ['ps']], ['Panama', [8.5, -80.8], ['pa']],
  ['Paraguay', [-23.4, -58.4], ['py']], ['Peru', [-9.2, -75.0], ['pe']], ['Philippines', [12.9, 121.8], ['ph']],
  ['Poland', [51.9, 19.1], ['pl']], ['Portugal', [39.4, -8.2], ['pt']], ['Qatar', [25.4, 51.2], ['qa']],
  ['Romania', [45.9, 24.97], ['ro']], ['Russia', [61.5, 105.3], ['ru', 'russian federation']], ['Rwanda', [-1.9, 29.9], ['rw']],
  ['Saudi Arabia', [23.9, 45.1], ['sa', 'ksa']], ['Senegal', [14.5, -14.5], ['sn']], ['Serbia', [44.0, 21.0], ['rs']],
  ['Singapore', [1.35, 103.8], ['sg']], ['Slovakia', [48.7, 19.7], ['sk']], ['Slovenia', [46.2, 14.99], ['si']],
  ['Somalia', [5.2, 46.2], ['so']], ['South Africa', [-30.6, 22.9], ['za']], ['South Korea', [35.9, 127.8], ['kr', 'korea', 'republic of korea']],
  ['Spain', [40.5, -3.7], ['es', 'españa']], ['Sri Lanka', [7.9, 80.8], ['lk']], ['Sudan', [12.9, 30.2], ['sd']],
  ['Sweden', [60.1, 18.6], ['se']], ['Switzerland', [46.8, 8.2], ['ch']], ['Syria', [34.8, 38.99], ['sy']],
  ['Taiwan', [23.7, 121.0], ['tw']], ['Tajikistan', [38.9, 71.3], ['tj']], ['Tanzania', [-6.4, 34.9], ['tz']],
  ['Thailand', [15.9, 101.0], ['th']], ['Tunisia', [33.9, 9.5], ['tn']], ['Turkey', [38.96, 35.2], ['tr', 'türkiye', 'turkiye']],
  ['Turkmenistan', [38.97, 59.6], ['tm']], ['Uganda', [1.4, 32.3], ['ug']], ['Ukraine', [48.4, 31.2], ['ua']],
  ['United Arab Emirates', [23.4, 53.8], ['ae', 'uae', 'u.a.e.', 'emirates']], ['United Kingdom', [55.4, -3.4], ['gb', 'uk', 'u.k.', 'great britain', 'britain', 'england', 'scotland', 'wales']],
  ['United States', [37.1, -95.7], ['us', 'usa', 'u.s.', 'u.s.a.', 'united states of america', 'america']], ['Uruguay', [-32.5, -55.8], ['uy']],
  ['Uzbekistan', [41.4, 64.6], ['uz']], ['Venezuela', [6.4, -66.6], ['ve']], ['Vietnam', [14.1, 108.3], ['vn', 'viet nam']],
  ['Yemen', [15.6, 48.5], ['ye']], ['Zambia', [-13.1, 27.8], ['zm']], ['Zimbabwe', [-19.0, 29.2], ['zw']],
]

const norm = (value: string): string =>
  value.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/^the\s+/, '').replace(/\s+/g, ' ').trim()

const INDEX = new Map<string, { name: string; point: Point }>()
for (const [name, point, aliases] of COUNTRIES) {
  const entry = { name, point }
  INDEX.set(norm(name), entry)
  for (const alias of aliases ?? []) INDEX.set(norm(alias), entry)
}

export interface Place {
  /** The standard country name. */
  name: string
  lat: number
  lon: number
}

/** Finds a country from the text a page used. Returns null when it is not recognised; it never guesses. */
export function locateCountry(text: string | null | undefined): Place | null {
  if (!text) return null
  const hit = INDEX.get(norm(text))
  return hit ? { name: hit.name, lat: hit.point[0], lon: hit.point[1] } : null
}

/** Equirectangular projection to a width x height box: x from longitude, y from latitude (north up). */
export function project(lat: number, lon: number, width: number, height: number): { x: number; y: number } {
  return { x: ((lon + 180) / 360) * width, y: ((90 - lat) / 180) * height }
}

export interface CountryBubble extends Place {
  count: number
}

/** Leads per recognised country, largest first, plus how many leads could not be placed. */
export function countryBubbles(countries: ReadonlyArray<string | null>): { bubbles: CountryBubble[]; notPlaced: number; noCountry: number } {
  const counts = new Map<string, CountryBubble>()
  let notPlaced = 0
  let noCountry = 0
  for (const country of countries) {
    if (country === null || country.trim() === '') {
      noCountry += 1
      continue
    }
    const place = locateCountry(country)
    if (!place) {
      notPlaced += 1
      continue
    }
    const existing = counts.get(place.name)
    if (existing) existing.count += 1
    else counts.set(place.name, { ...place, count: 1 })
  }
  return { bubbles: [...counts.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)), notPlaced, noCountry }
}

export const KNOWN_COUNTRY_COUNT = COUNTRIES.length
