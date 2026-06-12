import { formatNoteLabel } from './notes'

export const SCALE_ROOTS = [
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

export const SCALE_TYPES = [
  {
    id: 'major',
    label: 'mayor',
    intervals: [0, 2, 4, 5, 7, 9, 11, 12],
    formula: '1 - 2 - 3 - 4 - 5 - 6 - 7 - 8',
    description: 'Escala estable y luminosa, base del modo mayor y de mucha musica tonal.',
  },
  {
    id: 'naturalMinor',
    label: 'menor natural',
    intervals: [0, 2, 3, 5, 7, 8, 10, 12],
    formula: '1 - 2 - b3 - 4 - 5 - b6 - b7 - 8',
    description: 'Color menor clasico, mas oscuro por la tercera, sexta y septima menores.',
  },
  {
    id: 'harmonicMinor',
    label: 'menor armonica',
    intervals: [0, 2, 3, 5, 7, 8, 11, 12],
    formula: '1 - 2 - b3 - 4 - 5 - b6 - 7 - 8',
    description: 'Menor con septima mayor, genera una tension fuerte hacia la tonica.',
  },
  {
    id: 'melodicMinor',
    label: 'menor melodica',
    intervals: [0, 2, 3, 5, 7, 9, 11, 12],
    formula: '1 - 2 - b3 - 4 - 5 - 6 - 7 - 8',
    description: 'Menor con sexta y septima mayores, de sonido flexible y moderno.',
  },
  {
    id: 'majorPentatonic',
    label: 'pentatonica mayor',
    intervals: [0, 2, 4, 7, 9, 12],
    formula: '1 - 2 - 3 - 5 - 6 - 8',
    description: 'Escala mayor de cinco notas, abierta y directa, sin semitonos internos.',
  },
  {
    id: 'minorPentatonic',
    label: 'pentatonica menor',
    intervals: [0, 3, 5, 7, 10, 12],
    formula: '1 - b3 - 4 - 5 - b7 - 8',
    description: 'Escala menor de cinco notas, muy usada en rock, pop, blues y solos.',
  },
  {
    id: 'blues',
    label: 'blues',
    intervals: [0, 3, 5, 6, 7, 10, 12],
    formula: '1 - b3 - 4 - b5 - 5 - b7 - 8',
    description: 'Pentatonica menor con blue note, aporta tension expresiva y caracter blues.',
  },
  {
    id: 'dorian',
    label: 'dorico',
    intervals: [0, 2, 3, 5, 7, 9, 10, 12],
    formula: '1 - 2 - b3 - 4 - 5 - 6 - b7 - 8',
    description: 'Modo menor con sexta mayor, combina color menor con una sensacion mas abierta.',
  },
  {
    id: 'phrygian',
    label: 'frigio',
    intervals: [0, 1, 3, 5, 7, 8, 10, 12],
    formula: '1 - b2 - b3 - 4 - 5 - b6 - b7 - 8',
    description: 'Modo menor con segunda menor, de color tenso y reconocible.',
  },
  {
    id: 'lydian',
    label: 'lidio',
    intervals: [0, 2, 4, 6, 7, 9, 11, 12],
    formula: '1 - 2 - 3 - #4 - 5 - 6 - 7 - 8',
    description: 'Modo mayor con cuarta aumentada, brillante y suspendido.',
  },
  {
    id: 'mixolydian',
    label: 'mixolidio',
    intervals: [0, 2, 4, 5, 7, 9, 10, 12],
    formula: '1 - 2 - 3 - 4 - 5 - 6 - b7 - 8',
    description: 'Modo mayor con septima menor, comun en dominantes, rock y folk.',
  },
  {
    id: 'aeolian',
    label: 'eolico',
    intervals: [0, 2, 3, 5, 7, 8, 10, 12],
    formula: '1 - 2 - b3 - 4 - 5 - b6 - b7 - 8',
    description: 'Modo menor natural, con color estable dentro del universo menor.',
  },
  {
    id: 'locrian',
    label: 'locrio',
    intervals: [0, 1, 3, 5, 6, 8, 10, 12],
    formula: '1 - b2 - b3 - 4 - b5 - b6 - b7 - 8',
    description: 'Modo disminuido e inestable por su quinta disminuida.',
  },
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

export function getScaleType(typeId) {
  return SCALE_TYPES.find((type) => type.id === typeId) || SCALE_TYPES[0]
}

export function getScaleRoot(rootId) {
  return SCALE_ROOTS.find((root) => root.id === rootId) || SCALE_ROOTS[0]
}

export function buildScale({ rootId = 'C', typeId = 'major' } = {}) {
  const root = getScaleRoot(rootId)
  const type = getScaleType(typeId)
  const rootMidi = 60 + root.pitchClass

  return {
    root,
    type,
    name: `${root.label} ${type.label}`,
    notes: type.intervals.map((interval) => midiToNote(rootMidi + interval)),
  }
}
