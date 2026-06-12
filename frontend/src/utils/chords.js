import { formatNoteLabel } from './notes'

export const CHORD_ROOTS = [
  { id: 'C', label: 'do', pitchClass: 0 },
  { id: 'C#', label: 'do#', pitchClass: 1 },
  { id: 'D', label: 're', pitchClass: 2 },
  { id: 'D#', label: 're#', pitchClass: 3 },
  { id: 'E', label: 'mi', pitchClass: 4 },
  { id: 'F', label: 'fa', pitchClass: 5 },
  { id: 'F#', label: 'fa#', pitchClass: 6 },
  { id: 'G', label: 'sol', pitchClass: 7 },
  { id: 'G#', label: 'sol#', pitchClass: 8 },
  { id: 'A', label: 'la', pitchClass: 9 },
  { id: 'A#', label: 'la#', pitchClass: 10 },
  { id: 'B', label: 'si', pitchClass: 11 },
]

export const CHORD_TYPES = [
  {
    id: 'major',
    label: 'mayor',
    symbol: '',
    intervals: [0, 4, 7],
    formula: '1 - 3 - 5',
    description: 'Sonido estable y luminoso. Es el acorde base de muchas tonalidades mayores.',
  },
  {
    id: 'minor',
    label: 'menor',
    symbol: 'm',
    intervals: [0, 3, 7],
    formula: '1 - b3 - 5',
    description: 'Color más oscuro o introspectivo por su tercera menor.',
  },
  {
    id: 'diminished',
    label: 'disminuido',
    symbol: 'dim',
    intervals: [0, 3, 6],
    formula: '1 - b3 - b5',
    description: 'Acorde tenso e inestable, útil para reconocer sensación de cierre pendiente.',
  },
  {
    id: 'augmented',
    label: 'aumentado',
    symbol: 'aug',
    intervals: [0, 4, 8],
    formula: '1 - 3 - #5',
    description: 'Acorde brillante y suspendido, con quinta aumentada.',
  },
  {
    id: 'dominant7',
    label: 'séptima dominante',
    symbol: '7',
    intervals: [0, 4, 7, 10],
    formula: '1 - 3 - 5 - b7',
    description: 'Acorde con empuje fuerte hacia resolución, típico de dominantes.',
  },
  {
    id: 'major7',
    label: 'mayor séptima',
    symbol: 'maj7',
    intervals: [0, 4, 7, 11],
    formula: '1 - 3 - 5 - 7',
    description: 'Sonido amplio y suave, frecuente en pop, jazz y armonías abiertas.',
  },
  {
    id: 'minor7',
    label: 'menor séptima',
    symbol: 'm7',
    intervals: [0, 3, 7, 10],
    formula: '1 - b3 - 5 - b7',
    description: 'Color menor más redondo y flexible por la séptima menor.',
  },
  {
    id: 'major6',
    label: 'sexta mayor',
    symbol: '6',
    intervals: [0, 4, 7, 9],
    formula: '1 - 3 - 5 - 6',
    description: 'Acorde mayor con sexta agregada, de color estable y más abierto.',
  },
  {
    id: 'minor6',
    label: 'menor sexta',
    symbol: 'm6',
    intervals: [0, 3, 7, 9],
    formula: '1 - b3 - 5 - 6',
    description: 'Acorde menor con sexta mayor, mezcla color menor con una tensión suave.',
  },
  {
    id: 'dominant9',
    label: 'novena dominante',
    symbol: '9',
    intervals: [0, 4, 7, 10, 14],
    formula: '1 - 3 - 5 - b7 - 9',
    description: 'Dominante con novena, más rica y brillante que la séptima dominante.',
    maxInversion: 3,
  },
  {
    id: 'major9',
    label: 'mayor novena',
    symbol: 'Maj9',
    intervals: [0, 4, 7, 11, 14],
    formula: '1 - 3 - 5 - 7 - 9',
    description: 'Acorde mayor amplio y luminoso con séptima mayor y novena.',
    maxInversion: 3,
  },
  {
    id: 'minor9',
    label: 'menor novena',
    symbol: 'm9',
    intervals: [0, 3, 7, 10, 14],
    formula: '1 - b3 - 5 - b7 - 9',
    description: 'Acorde menor con séptima y novena, de color profundo y moderno.',
    maxInversion: 3,
  },
  {
    id: 'sus2',
    label: 'suspendido 2',
    symbol: 'sus2',
    intervals: [0, 2, 7],
    formula: '1 - 2 - 5',
    description: 'Acorde suspendido sin tercera, con sonido abierto y sin modo mayor o menor claro.',
  },
  {
    id: 'sus4',
    label: 'suspendido 4',
    symbol: 'sus4',
    intervals: [0, 5, 7],
    formula: '1 - 4 - 5',
    description: 'Acorde suspendido sin tercera, con tensión que suele resolver hacia la tercera.',
  },
]

export const INVERSION_LABELS = [
  'fundamental',
  'primera inversión',
  'segunda inversión',
  'tercera inversión',
]

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']

function midiToNote(midi) {
  const name = NOTE_NAMES[((midi % 12) + 12) % 12]
  const octave = Math.floor(midi / 12) - 1
  return {
    midi,
    note: name,
    label: formatNoteLabel(`${name}${octave}`, { showOctave: true }),
    pitchClass: ((midi % 12) + 12) % 12,
    toneNote: `${name}${octave}`,
  }
}

export function getChordType(typeId) {
  return CHORD_TYPES.find((type) => type.id === typeId) || CHORD_TYPES[0]
}

export function getRoot(rootId) {
  return CHORD_ROOTS.find((root) => root.id === rootId) || CHORD_ROOTS[0]
}

export function getAvailableInversions(typeId) {
  const type = getChordType(typeId)
  const maxInversion = getMaxInversion(type)
  return Array.from({ length: maxInversion + 1 }, (_, index) => ({
    id: index,
    label: INVERSION_LABELS[index],
  }))
}

export function getMaxInversion(chordType) {
  const type = typeof chordType === 'string' ? getChordType(chordType) : chordType
  return Math.min(type?.maxInversion ?? type.intervals.length - 1, INVERSION_LABELS.length - 1)
}

export function buildChord({ rootId = 'C', typeId = 'major', inversion = 0 } = {}) {
  const root = getRoot(rootId)
  const type = getChordType(typeId)
  const safeInversion = Math.min(Math.max(Number(inversion) || 0, 0), getMaxInversion(type))
  const rootMidi = 60 + root.pitchClass
  const midiNotes = type.intervals.map((interval) => rootMidi + interval)

  for (let i = 0; i < safeInversion; i += 1) {
    midiNotes[i] += 12
  }

  midiNotes.sort((a, b) => a - b)

  return {
    root,
    type,
    inversion: safeInversion,
    inversionLabel: INVERSION_LABELS[safeInversion],
    name: `${root.label} ${type.label}`,
    symbol: `${root.label}${type.symbol}`,
    notes: midiNotes.map(midiToNote),
  }
}

export function createKeyboardRange(startMidi = 60, endMidi = 95) {
  const keys = []
  for (let midi = startMidi; midi <= endMidi; midi += 1) {
    const note = midiToNote(midi)
    keys.push({
      ...note,
      isBlack: note.note.includes('#'),
    })
  }
  return keys
}
