export const RHYTHM_METERS = ['2/4', '3/4', '4/4', '5/8', '6/8', '7/8']

export const RHYTHM_FAMILIES = [
  { id: 'whole', label: 'redondas' },
  { id: 'half', label: 'blancas' },
  { id: 'quarter', label: 'negras' },
  { id: 'eighth', label: 'corcheas' },
  { id: 'sixteenth', label: 'semicorcheas' },
  { id: 'mixed', label: 'mixto' },
]

export const RHYTHM_LEVELS = [
  { id: 'basic', label: 'basico' },
  { id: 'intermediate', label: 'intermedio' },
]

export const RHYTHM_DURATIONS = [1, 2, 3, 4]

export const FIGURES = {
  whole: { id: 'whole', label: 'redonda', symbol: '𝅝', beats: 4 },
  half: { id: 'half', label: 'blanca', symbol: '𝅗𝅥', beats: 2 },
  dottedHalf: { id: 'dottedHalf', label: 'blanca con puntillo', symbol: '𝅗𝅥.', beats: 3 },
  quarter: { id: 'quarter', label: 'negra', symbol: '♩', beats: 1 },
  dottedQuarter: { id: 'dottedQuarter', label: 'negra con puntillo', symbol: '♩.', beats: 1.5 },
  eighth: { id: 'eighth', label: 'corchea', symbol: '♪', beats: 0.5 },
  dottedEighth: { id: 'dottedEighth', label: 'corchea con puntillo', symbol: '♪.', beats: 0.75 },
  sixteenth: { id: 'sixteenth', label: 'semicorchea', symbol: '♬', beats: 0.25 },
}

const REST_SYMBOLS = {
  whole: '𝄻',
  half: '𝄼',
  dottedHalf: '𝄼.',
  quarter: '𝄽',
  dottedQuarter: '𝄽.',
  eighth: '𝄾',
  dottedEighth: '𝄾.',
  sixteenth: '𝄿',
}

const FAMILY_FIGURES = {
  whole: ['whole'],
  half: ['half'],
  quarter: ['quarter'],
  eighth: ['eighth'],
  sixteenth: ['sixteenth'],
  mixed: ['whole', 'half', 'quarter', 'eighth'],
}

const BASIC_FIGURE_IDS = ['whole', 'half', 'quarter', 'eighth']
const INTERMEDIATE_MIXED_FIGURE_IDS = ['whole', 'half', 'dottedHalf', 'quarter', 'dottedQuarter', 'eighth', 'dottedEighth', 'sixteenth']

const INTERMEDIATE_CELL_POOL = [
  { weight: 1, minBeats: 4, events: ['whole'] },
  { weight: 2, minBeats: 3, events: ['dottedHalf'] },
  { weight: 7, minBeats: 1, events: ['quarter'] },
  { weight: 8, minBeats: 1, events: ['eighth', 'eighth'] },
  { weight: 9, minBeats: 1, events: ['sixteenth', 'sixteenth', 'eighth'] },
  { weight: 9, minBeats: 1, events: ['eighth', 'sixteenth', 'sixteenth'] },
  { weight: 8, minBeats: 1, events: ['sixteenth', 'eighth', 'sixteenth'] },
  { weight: 7, minBeats: 1, events: ['dottedEighth', 'sixteenth'] },
  { weight: 6, minBeats: 1, events: ['sixteenth', 'dottedEighth'] },
  { weight: 6, minBeats: 1.5, events: ['dottedQuarter'] },
  { weight: 5, minBeats: 1.5, events: ['eighth', 'quarter'] },
  { weight: 5, minBeats: 1.5, events: ['quarter', 'eighth'] },
  { weight: 5, minBeats: 2, events: ['eighth', 'quarter', 'eighth'] },
  { weight: 4, minBeats: 2, events: ['dottedQuarter', 'eighth'] },
  { weight: 4, minBeats: 2, events: ['eighth', 'dottedQuarter'] },
  { weight: 3, minBeats: 2, events: ['half'] },
]

function weightedRandomItem(items) {
  const totalWeight = items.reduce((total, item) => total + (item.weight || 1), 0)
  let cursor = Math.random() * totalWeight

  for (const item of items) {
    cursor -= item.weight || 1
    if (cursor <= 0) return item
  }

  return items[items.length - 1]
}

function roundBeat(value) {
  return Math.round(value * 1000) / 1000
}

export function getMeterInfo(meter) {
  const [beatsPerMeasure, denominator] = meter.split('/').map(Number)
  const measureBeats = beatsPerMeasure * (4 / denominator)
  return {
    meter,
    beatsPerMeasure,
    denominator,
    measureBeats,
    countUnitBeats: 4 / denominator,
  }
}

export function getTotalBeats(meter, measures) {
  return roundBeat(getMeterInfo(meter).measureBeats * measures)
}

export function getFigureDuration(figureId) {
  return FIGURES[figureId]?.beats || 1
}

function normalizeFamilies({ family, families }) {
  const source = Array.isArray(families) && families.length > 0 ? families : [family || 'mixed']
  const expanded = source.includes('mixed')
    ? FAMILY_FIGURES.mixed
    : source.flatMap((item) => FAMILY_FIGURES[item] || [])
  return Array.from(new Set(expanded.length ? expanded : FAMILY_FIGURES.mixed))
}

function getAllowedFigureIds({ family, families, level }) {
  const source = Array.isArray(families) && families.length > 0 ? families : [family || 'mixed']
  if (source.includes('mixed')) {
    return level === 'intermediate'
      ? INTERMEDIATE_MIXED_FIGURE_IDS
      : BASIC_FIGURE_IDS
  }

  const allowed = normalizeFamilies({ family, families })
    .filter((figureId) => level === 'intermediate' || BASIC_FIGURE_IDS.includes(figureId))
    .filter((figureId) => level === 'intermediate' || figureId !== 'sixteenth')
  return allowed.length ? allowed : ['quarter']
}

function getFamilyMaxSubdivision({ family, families, level }) {
  const normalized = getAllowedFigureIds({ family, families, level })
  if (level === 'intermediate' && normalized.includes('sixteenth')) return 0.25
  if (normalized.includes('eighth') || normalized.includes('dottedEighth')) return 0.5
  return 1
}

function createEvent({ events, figureId, type, start }) {
  const figure = FIGURES[figureId]
  return {
    id: `${events.length}-${figure.id}-${type}`,
    type,
    figure: figure.id,
    label: type === 'rest' ? `silencio de ${figure.label}` : figure.label,
    symbol: type === 'rest' ? REST_SYMBOLS[figure.id] : figure.symbol,
    start: roundBeat(start),
    duration: roundBeat(figure.beats),
    end: roundBeat(start + figure.beats),
  }
}

function canUseBasicLongFigure({ figureId, cursor, remaining, measureBeats }) {
  const duration = FIGURES[figureId].beats
  const positionInMeasure = roundBeat(cursor % measureBeats)
  return duration <= remaining + 0.0001 && Math.abs(positionInMeasure) < 0.0001
}

function cellDuration(events) {
  return events.reduce((total, item) => {
    const figureId = item.replace('rest:', '')
    return total + FIGURES[figureId].beats
  }, 0)
}

function addBasicCandidate({ candidates, allowedFigures, figureId, weight, events, remaining, includeRests }) {
  if (!events.every((item) => allowedFigures.includes(item.replace('rest:', '')))) return
  if (cellDuration(events) > remaining + 0.0001) return
  candidates.push({ weight, events })

  if (includeRests && events.length === 1) {
    candidates.push({ weight: Math.max(1, Math.round(weight * 0.35)), events: [`rest:${figureId}`] })
  }
}

function getBasicCell({ cursor, remaining, measureBeats, maxSubdivision, includeRests, allowedFigures }) {
  const candidates = []

  if (allowedFigures.includes('whole') && canUseBasicLongFigure({ figureId: 'whole', cursor, remaining, measureBeats }) && measureBeats >= 4 && Math.random() < 0.16) {
    addBasicCandidate({ candidates, allowedFigures, figureId: 'whole', weight: 1, events: ['whole'], remaining, includeRests })
  }

  if (allowedFigures.includes('half') && canUseBasicLongFigure({ figureId: 'half', cursor, remaining, measureBeats }) && remaining >= 2 && Math.random() < 0.32) {
    addBasicCandidate({ candidates, allowedFigures, figureId: 'half', weight: 2, events: ['half'], remaining, includeRests })
  }

  if (allowedFigures.includes('quarter') && remaining >= 1) {
    addBasicCandidate({ candidates, allowedFigures, figureId: 'quarter', weight: maxSubdivision <= 0.5 ? 5 : 8, events: ['quarter'], remaining, includeRests })
  }

  if (allowedFigures.includes('eighth') && maxSubdivision <= 0.5 && remaining >= 1) {
    candidates.push({ weight: 5, events: ['eighth', 'eighth'] })
    if (includeRests) {
      candidates.push({ weight: 2, events: ['eighth', 'rest:eighth'] })
    }
  }

  if (allowedFigures.includes('eighth') && remaining >= 0.5 && maxSubdivision <= 0.5) {
    addBasicCandidate({ candidates, allowedFigures, figureId: 'eighth', weight: 2, events: ['eighth'], remaining, includeRests })
  }

  return candidates.length ? weightedRandomItem(candidates) : null
}

function getFallbackCell({ remaining, allowedFigures }) {
  const candidates = allowedFigures
    .filter((figureId) => FIGURES[figureId]?.beats <= remaining + 0.0001)
    .sort((a, b) => FIGURES[b].beats - FIGURES[a].beats)

  if (!candidates.length) return null
  return { weight: 1, events: [candidates[0]] }
}

function getIntermediateCell({ remaining, maxSubdivision, allowedFigures }) {
  const pool = INTERMEDIATE_CELL_POOL
    .filter((cell) => cell.minBeats <= remaining + 0.0001)
    .filter((cell) => maxSubdivision <= 0.25 || !cell.events.some((item) => item.includes('sixteenth') || item.includes('dottedEighth')))
    .filter((cell) => cell.events.every((item) => allowedFigures.includes(item.replace('rest:', ''))))
    .filter((cell) => cell.events.reduce((total, item) => {
      const figureId = item.replace('rest:', '')
      return total + FIGURES[figureId].beats
    }, 0) <= remaining + 0.0001)

  return pool.length ? weightedRandomItem(pool) : getFallbackCell({ remaining, allowedFigures })
}

function maybeRestEvent({ cellItem, includeRests, level, eventIndex, eventStart }) {
  if (cellItem.startsWith('rest:')) return true
  if (!includeRests || eventIndex === 0) return false
  if (level === 'basic') return false

  const isOnBeat = Math.abs(eventStart - Math.round(eventStart)) < 0.0001
  const chance = isOnBeat ? 0.18 : 0.09
  return Math.random() < chance
}

function appendCell({ events, cell, cursor, includeRests, level }) {
  let nextCursor = cursor

  cell.events.forEach((cellItem) => {
    const figureId = cellItem.replace('rest:', '')
    const isRest = maybeRestEvent({
      cellItem,
      includeRests,
      level,
      eventIndex: events.length,
      eventStart: nextCursor,
    })
    events.push(createEvent({ events, figureId, type: isRest ? 'rest' : 'note', start: nextCursor }))
    nextCursor = roundBeat(nextCursor + FIGURES[figureId].beats)
  })

  return nextCursor
}

function getRemainingInMeasure({ cursor, totalBeats, measureBeats }) {
  const positionInMeasure = roundBeat(cursor % measureBeats)
  const remainingInMeasure = Math.abs(positionInMeasure) < 0.0001
    ? measureBeats
    : measureBeats - positionInMeasure
  return roundBeat(Math.min(totalBeats - cursor, remainingInMeasure))
}

function getPatternStats(events) {
  return {
    notes: events.filter((event) => event.type === 'note').length,
    sixteenths: events.filter((event) => event.figure === 'sixteenth').length,
    dotted: events.filter((event) => event.figure.toLowerCase().includes('dotted')).length,
    syncopated: events.filter((event) => event.type === 'note' && Math.abs(event.start - Math.round(event.start)) > 0.0001 && event.duration >= 0.5).length,
  }
}

function generateBasicEvents({ meter, family, families, measures, includeRests }) {
  const totalBeats = getTotalBeats(meter, measures)
  const { measureBeats } = getMeterInfo(meter)
  const maxSubdivision = getFamilyMaxSubdivision({ family, families, level: 'basic' })
  const allowedFigures = getAllowedFigureIds({ family, families, level: 'basic' })
  const events = []
  let cursor = 0
  let guard = 0

  while (cursor < totalBeats - 0.0001 && guard < 96) {
    const remaining = getRemainingInMeasure({ cursor, totalBeats, measureBeats })
    const cell = getBasicCell({ cursor, remaining, measureBeats, maxSubdivision, includeRests, allowedFigures })
    if (!cell) break
    cursor = appendCell({ events, cell, cursor, includeRests, level: 'basic' })
    guard += 1
  }

  return events.filter((event) => allowedFigures.includes(event.figure) && BASIC_FIGURE_IDS.includes(event.figure))
}

function generateIntermediateEvents({ meter, family, families, measures, includeRests }) {
  const totalBeats = getTotalBeats(meter, measures)
  const { measureBeats } = getMeterInfo(meter)
  const maxSubdivision = getFamilyMaxSubdivision({ family, families, level: 'intermediate' })
  const allowedFigures = getAllowedFigureIds({ family, families, level: 'intermediate' })
  const isMixed = (Array.isArray(families) && families.includes('mixed')) || (!Array.isArray(families) && family === 'mixed')
  const minNotes = Math.max(3, Math.ceil(totalBeats * (maxSubdivision <= 0.25 ? 1.35 : 1.05)))
  let bestEvents = []

  for (let attempt = 0; attempt < 12; attempt += 1) {
    const events = []
    let cursor = 0
    let guard = 0

    while (cursor < totalBeats - 0.0001 && guard < 96) {
      const remaining = getRemainingInMeasure({ cursor, totalBeats, measureBeats })
      const cell = getIntermediateCell({ remaining, maxSubdivision, allowedFigures })
      if (!cell) break
      cursor = appendCell({ events, cell, cursor, includeRests, level: 'intermediate' })
      guard += 1
    }

    const stats = getPatternStats(events)
    if (isMixed && events.some((event) => ['whole', 'dottedHalf', 'half'].includes(event.figure)) && Math.random() < 0.35) return events
    const complexity = stats.notes + stats.sixteenths * 0.6 + stats.dotted * 0.8 + stats.syncopated * 1.1
    const bestStats = getPatternStats(bestEvents)
    const bestComplexity = bestStats.notes + bestStats.sixteenths * 0.6 + bestStats.dotted * 0.8 + bestStats.syncopated * 1.1
    if (!bestEvents.length || complexity > bestComplexity) bestEvents = events
    if (stats.notes >= minNotes && (maxSubdivision > 0.25 || stats.sixteenths + stats.dotted + stats.syncopated >= 1)) return events
  }

  return bestEvents
}

export function generateRhythmPattern({ meter = '4/4', family = 'mixed', families, level = 'basic', measures = 1, includeRests = true } = {}) {
  const totalBeats = getTotalBeats(meter, measures)
  const events = level === 'intermediate'
    ? generateIntermediateEvents({ meter, family, families, measures, includeRests })
    : generateBasicEvents({ meter, family, families, measures, includeRests })

  return {
    id: `${meter}-${family}-${level}-${measures}-${Date.now()}-${Math.random().toString(16).slice(2)}`,
    meter,
    family,
    families: Array.isArray(families) ? families : [family],
    includeRests,
    level,
    measures,
    totalBeats,
    events,
  }
}

export function getExpectedNotes(pattern) {
  return pattern.events.filter((event) => event.type === 'note')
}

function isInsideImportantRest({ pattern, onset, guardBeats }) {
  return getImportantRests(pattern).some((rest) => (
    onset >= rest.start + guardBeats && onset <= rest.end - guardBeats
  ))
}

function getPedagogicalQuantizationConfig({ pattern, bpm }) {
  const beatMs = 60000 / bpm
  return {
    strength: 0.94,
    windowBeats: Math.max(195, beatMs * 0.32) / beatMs,
    restGuardBeats: Math.min(0.04, getOnsetTolerance({ pattern, bpm }).early * 0.2),
  }
}

export function quantizeRhythmEvents({ pattern, events = [], bpm = 88 }) {
  const expected = getExpectedNotes(pattern)
  const config = getPedagogicalQuantizationConfig({ pattern, bpm })

  return events.map((event, index) => {
    const expectedEvent = expected[index] || null
    const distance = expectedEvent ? Math.abs(event.start - expectedEvent.start) : Number.POSITIVE_INFINITY
    const insideImportantRest = isInsideImportantRest({
      pattern,
      onset: event.start,
      guardBeats: config.restGuardBeats,
    })
    const canQuantize = Boolean(
      expectedEvent
      && !insideImportantRest
      && distance <= config.windowBeats,
    )
    const adjustedStart = canQuantize
      ? roundBeat(event.start + (expectedEvent.start - event.start) * config.strength)
      : event.start
    const wasQuantized = canQuantize && adjustedStart !== event.start

    const duration = Math.max(0.05, event.end - event.start)
    const adjustedEnd = Math.max(adjustedStart + 0.05, adjustedStart + duration)

    return {
      ...event,
      start: roundBeat(adjustedStart),
      end: roundBeat(Math.min(pattern.totalBeats, adjustedEnd)),
      duration: roundBeat(Math.min(pattern.totalBeats, adjustedEnd) - adjustedStart),
      quantizedStart: roundBeat(adjustedStart),
      quantizedEnd: roundBeat(Math.min(pattern.totalBeats, adjustedEnd)),
      expectedEventId: expectedEvent?.id || null,
      expectedIndex: expectedEvent ? index : null,
      expectedStart: expectedEvent?.start ?? null,
      matchingStatus: expectedEvent ? 'assigned-by-order' : 'extra',
      correctedTowardExpected: wasQuantized,
      quantizationTarget: wasQuantized ? expectedEvent.start : null,
      quantizationReason: !expectedEvent
        ? 'extra'
        : insideImportantRest
          ? 'structure-mismatch'
          : distance > config.windowBeats
            ? 'too-far'
            : wasQuantized
              ? 'pedagogical-correction'
              : 'already-aligned',
      preQuantizedStart: event.start,
      preQuantizedEnd: event.end,
    }
  })
}

function getOnsetTolerance({ pattern, bpm }) {
  const beatMs = 60000 / bpm
  const isBasic = pattern.level === 'basic'
  const shortestNote = Math.min(...pattern.events.filter((event) => event.type === 'note').map((event) => event.duration), 1)
  const baseMs = isBasic ? 200 : 175
  const lateMs = isBasic ? 232 : 208
  const subdivisionCap = shortestNote <= 0.25 ? 0.24 : shortestNote <= 0.5 ? 0.31 : 0.35
  return {
    early: Math.max(0.14, Math.min(subdivisionCap, baseMs / beatMs)),
    late: Math.max(0.16, Math.min(subdivisionCap + 0.05, lateMs / beatMs)),
  }
}

function shouldEvaluateDuration(expectedNotes, index) {
  const event = expectedNotes[index]
  const next = expectedNotes[index + 1]
  if (!event || event.duration < 1.5) return false
  if (!next) return true
  return next.start - event.start > event.duration + 0.001
}

function getImportantRests(pattern) {
  const unit = getMeterInfo(pattern.meter).countUnitBeats
  return pattern.events.filter((event) => event.type === 'rest' && event.duration > unit)
}

function matchOnsetsByNearest({ expected, attempt, tolerance }) {
  const candidates = []
  expected.forEach((event, expectedIndex) => {
    attempt.forEach((tap, tapIndex) => {
      const delta = tap.start - event.start
      const distance = Math.abs(delta)
      const window = delta > 0 ? tolerance.late * 1.45 : tolerance.early * 1.35
      if (distance <= window) {
        candidates.push({ event, tap, expectedIndex, tapIndex, delta, distance })
      }
    })
  })

  candidates.sort((a, b) => a.distance - b.distance)

  const usedExpected = new Set()
  const usedTaps = new Set()
  const matches = []

  candidates.forEach((candidate) => {
    if (usedExpected.has(candidate.expectedIndex) || usedTaps.has(candidate.tapIndex)) return
    usedExpected.add(candidate.expectedIndex)
    usedTaps.add(candidate.tapIndex)
    matches.push(candidate)
  })

  return {
    matches: matches.sort((a, b) => a.expectedIndex - b.expectedIndex),
    missing: expected.filter((_, index) => !usedExpected.has(index)),
    extras: attempt.filter((_, index) => !usedTaps.has(index)),
  }
}

function getPreQuantizedStart(tap) {
  return typeof tap.preQuantizedStart === 'number' ? tap.preQuantizedStart : tap.start
}

function countRhythmicSpacingMismatches(matches) {
  const mismatches = []
  const ordered = [...matches].sort((a, b) => a.expectedIndex - b.expectedIndex)

  for (let index = 0; index < ordered.length - 1; index += 1) {
    const current = ordered[index]
    const next = ordered[index + 1]
    const expectedGap = next.event.start - current.event.start
    const performedGap = getPreQuantizedStart(next.tap) - getPreQuantizedStart(current.tap)
    if (expectedGap < 0.25 || performedGap <= 0) continue

    const minimumGap = expectedGap <= 0.25 ? expectedGap * 0.58 : expectedGap * 0.68
    const maximumGap = expectedGap <= 0.25 ? expectedGap * 1.55 : expectedGap * 1.38
    if (performedGap < minimumGap || performedGap > maximumGap) {
      mismatches.push(current.expectedIndex, next.expectedIndex)
    }
  }

  return new Set(mismatches)
}

function getStructurallyImpactedExpectedIndexes({ expected, extras, spacingMismatchIndexes }) {
  const impacted = new Set(spacingMismatchIndexes)

  extras.forEach((tap) => {
    const tapStart = getPreQuantizedStart(tap)
    let bestIndex = -1
    let bestDistance = Number.POSITIVE_INFINITY

    expected.forEach((event, index) => {
      const insideEvent = tapStart >= event.start - 0.001 && tapStart <= event.end + 0.001
      const distance = insideEvent ? 0 : Math.min(Math.abs(tapStart - event.start), Math.abs(tapStart - event.end))
      if (distance < bestDistance) {
        bestDistance = distance
        bestIndex = index
      }
    })

    if (bestIndex >= 0 && bestDistance <= Math.max(0.16, expected[bestIndex].duration * 0.55)) {
      impacted.add(bestIndex)
    }
  })

  return impacted
}

export function compareRhythmAttempt({ pattern, attempt = [], bpm = 88 }) {
  const onsetTolerance = getOnsetTolerance({ pattern, bpm })
  const expected = getExpectedNotes(pattern)
  const observations = []
  const { matches, missing, extras } = matchOnsetsByNearest({ expected, attempt, tolerance: onsetTolerance })
  let onsetScore = 0
  let durationChecks = 0
  let durationScore = 0

  matches.forEach((match) => {
    const { event, tap, delta, distance, expectedIndex } = match
    onsetScore += Math.max(0, 1 - distance / ((delta > 0 ? onsetTolerance.late : onsetTolerance.early) * 2.35))

    if (shouldEvaluateDuration(expected, expectedIndex)) {
      const durationTolerance = Math.max(0.65, event.duration * 0.45)
      const durationRatio = Math.min(tap.duration, event.duration) / Math.max(event.duration, 0.001)
      durationChecks += 1
      durationScore += durationRatio >= 0.45
        ? 1
        : Math.max(0, 1 - Math.abs(event.duration - tap.duration) / durationTolerance)
    }
  })

  const restHits = pattern.events
    .filter((event) => event.type === 'rest')
    .filter((rest) => extras.some((tap) => tap.start >= rest.start + onsetTolerance.early * 0.4 && tap.start <= rest.end - onsetTolerance.early * 0.4))
  const importantRestHits = getImportantRests(pattern)
    .filter((rest) => {
      const restGrace = Math.min(0.04, onsetTolerance.early * 0.2)
      return attempt.some((tap) => tap.start >= rest.start + restGrace && tap.start <= rest.end - restGrace)
    })

  const missingHits = missing.length
  const extraHits = extras.length
  const structuralExtraHits = Math.max(extraHits, importantRestHits.length)
  const expectedHitDelta = Math.abs(attempt.length - expected.length)
  const missedLongHits = missing.filter((event) => event.duration >= 1).length
  const weakMatches = matches.filter((match) => {
    const tolerance = match.delta > 0 ? onsetTolerance.late : onsetTolerance.early
    return match.distance > tolerance * 0.65
  }).length
  const structurallyLateLongHits = matches.filter((match) => {
    const tolerance = match.delta > 0 ? onsetTolerance.late : onsetTolerance.early
    return match.event.duration >= 1.5 && match.distance > tolerance * 0.82
  }).length
  const spacingMismatchIndexes = countRhythmicSpacingMismatches(matches)
  const spacingMismatches = spacingMismatchIndexes.size
  const structurallyImpactedExpectedIndexes = getStructurallyImpactedExpectedIndexes({
    expected,
    extras,
    spacingMismatchIndexes,
  })

  if (missingHits > 0) {
    observations.push('Faltaron algunos golpes.')
  }

  if (structuralExtraHits > 0) {
    observations.push('Hay golpes de mas.')
  }

  if (weakMatches > 0 && missingHits === 0 && structuralExtraHits === 0) {
    observations.push('Revisa el pulso: algunos golpes estan adelantados o atrasados.')
  }

  if (spacingMismatches > 0 && missingHits === 0 && structuralExtraHits === 0) {
    observations.push('La separacion entre algunos golpes cambia la celula ritmica.')
  }

  if (durationChecks > 0 && durationScore / durationChecks < 0.65) {
    observations.push('En las figuras largas, intenta sostener un poco mas el TAP.')
  }

  const onsetCoverage = expected.length ? matches.length / expected.length : 0
  const averageOnset = matches.length ? onsetScore / matches.length : 0
  const missingPenalty = expected.length ? (missingHits / expected.length) * 0.58 : 0
  const extraPenalty = expected.length ? Math.min(0.4, (structuralExtraHits / expected.length) * 0.45) : Math.min(0.5, structuralExtraHits * 0.2)
  const durationComponent = durationChecks ? durationScore / durationChecks : 1
  const score = Math.round(Math.max(0, (onsetCoverage * 0.58 + averageOnset * 0.32 + durationComponent * 0.1 - missingPenalty - extraPenalty) * 100))
  const allowedCorrectWeakMatches = expected.length <= 2 ? 1 : expected.length <= 4 ? 2 : Math.ceil(expected.length * 0.35)
  const allowedLightErrors = expected.length <= 4 ? 0 : 1
  const lightErrors = missingHits + structuralExtraHits + weakMatches + structurallyLateLongHits + spacingMismatches
  const hasStructuralMismatch = missingHits > 0 || structuralExtraHits > 0 || expectedHitDelta > 0 || structurallyLateLongHits > 0 || spacingMismatches > 0
  const manyMissingHits = expected.length <= 3 ? missingHits >= 2 : missingHits / expected.length >= 0.4
  const manyExtraHits = expected.length <= 3 ? structuralExtraHits >= 2 : structuralExtraHits / expected.length >= 0.4
  const hardStructuralMismatch = manyMissingHits || manyExtraHits || (expected.length <= 4 && (expectedHitDelta > 0 || spacingMismatches > 0)) || (importantRestHits.length > 0 && onsetCoverage < 0.85) || (missedLongHits > 0 && onsetCoverage < 0.75)
  const label = !hasStructuralMismatch && weakMatches <= allowedCorrectWeakMatches && score >= 82
    ? 'Correcto'
    : missingHits === 0 && structuralExtraHits <= allowedLightErrors && expectedHitDelta === 0 && structurallyLateLongHits === 0 && spacingMismatches === 0 && lightErrors <= Math.max(1, allowedLightErrors) && score >= 68
      ? 'Muy cercano'
      : hardStructuralMismatch
        ? 'Intenta de nuevo'
        : score >= 34 && matches.length > 0
        ? 'Cerca, revisa algunos golpes'
        : 'Intenta de nuevo'
  const helpfulObservations = label === 'Correcto'
    ? ['Excelente, patron reconocido correctamente.']
    : label === 'Muy cercano'
      ? (observations.length ? observations.slice(0, 2) : ['Entradas bastante cercanas.'])
      : observations.length
        ? observations.slice(0, 3)
        : ['Buen ritmo general.']
  const eventResults = expected.map((event, index) => {
    if (structurallyImpactedExpectedIndexes.has(index)) return { eventId: event.id, status: 'needs-work' }
    const match = matches.find((item) => item.expectedIndex === index)
    if (!match) return { eventId: event.id, status: 'needs-work' }
    const tolerance = match.delta > 0 ? onsetTolerance.late : onsetTolerance.early
    return {
      eventId: event.id,
      status: match.distance > tolerance * 0.65 ? 'needs-work' : 'correct',
    }
  })

  if (typeof import.meta !== 'undefined' && import.meta.env?.DEV) {
    console.debug('RhythmTrainer evaluation', {
      expectedOnsets: expected.map((event) => event.start),
      userOnsets: attempt.map((tap) => tap.start),
      deltas: matches.map((match) => roundBeat(match.delta)),
      missingHits,
      extraHits: structuralExtraHits,
      importantRestHits: importantRestHits.length,
      missedLongHits,
      structurallyLateLongHits,
      spacingMismatches,
      score,
      label,
    })
  }

  return {
    score,
    label,
    differences: helpfulObservations,
    eventResults,
  }
}

export function formatBeat(value) {
  return `${roundBeat(value + 1)}`.replace('.', ',')
}
