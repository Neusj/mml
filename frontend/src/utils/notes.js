export const NOTE_NAMES_ES = {
  C: 'do',
  D: 're',
  E: 'mi',
  F: 'fa',
  G: 'sol',
  A: 'la',
  B: 'si',
}

const CHROMATIC_NOTES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']

export function formatNoteLabel(note, { showOctave = false, system = 'latin' } = {}) {
  const value = String(note || '').trim()
  const match = value.match(/^([A-G])([#b]?)(-?\d*)$/)
  if (!match) return value

  const [, letter, accidental, octave] = match
  const noteName = system === 'international' ? letter : NOTE_NAMES_ES[letter]
  return `${noteName}${accidental}${showOctave ? octave : ''}`
}

export function formatNoteSequence(value, separator = ' - ', options) {
  return String(value || '')
    .split('-')
    .filter(Boolean)
    .map((note) => formatNoteLabel(note, options))
    .join(separator)
}

export function formatNoteRange(value, options) {
  return formatNoteSequence(value, '-', options)
}

export function getNearestEqualTemperamentNote(frequency) {
  const freq = Number(frequency)
  if (!Number.isFinite(freq) || freq <= 0) return null

  const midi = 69 + 12 * Math.log2(freq / 440)
  const midiRounded = Math.round(midi)
  const noteName = CHROMATIC_NOTES[((midiRounded % 12) + 12) % 12]
  const octave = Math.floor(midiRounded / 12) - 1
  const targetFrequency = 440 * 2 ** ((midiRounded - 69) / 12)
  const cents = 1200 * Math.log2(freq / targetFrequency)

  return {
    note: noteName,
    label: formatNoteLabel(`${noteName}${octave}`, { showOctave: true }),
    name: formatNoteLabel(noteName),
    octave,
    frequency: targetFrequency,
    cents,
  }
}
