import { formatNoteLabel } from './notes'

export const DISPLAY_MODES = [
  { id: 'notes', label: 'Notas' },
  { id: 'symbols', label: 'Cifrado' },
  { id: 'degrees', label: 'Grados' },
]

export const TONAL_FUNCTIONS = {
  tonic: 'Tonica',
  subdominant: 'Subdominante',
  dominant: 'Dominante',
  leading: 'Sensible',
  color: 'Color modal',
}

export const MAJOR_KEY_CHORDS = [
  { degree: 'I', scaleDegreeIndex: 0, typeId: 'major', functionId: 'tonic' },
  { degree: 'ii', scaleDegreeIndex: 1, typeId: 'minor', functionId: 'subdominant' },
  { degree: 'iii', scaleDegreeIndex: 2, typeId: 'minor', functionId: 'tonic' },
  { degree: 'IV', scaleDegreeIndex: 3, typeId: 'major', functionId: 'subdominant' },
  { degree: 'V', scaleDegreeIndex: 4, typeId: 'major', functionId: 'dominant' },
  { degree: 'vi', scaleDegreeIndex: 5, typeId: 'minor', functionId: 'tonic' },
  { degree: 'vii dim', scaleDegreeIndex: 6, typeId: 'diminished', functionId: 'leading' },
  { degree: 'Imaj7', scaleDegreeIndex: 0, typeId: 'major7', functionId: 'tonic' },
  { degree: 'ii7', scaleDegreeIndex: 1, typeId: 'minor7', functionId: 'subdominant' },
  { degree: 'V7', scaleDegreeIndex: 4, typeId: 'dominant7', functionId: 'dominant' },
  { degree: 'IVmaj7', scaleDegreeIndex: 3, typeId: 'major7', functionId: 'subdominant' },
  { degree: 'vi7', scaleDegreeIndex: 5, typeId: 'minor7', functionId: 'tonic' },
  { degree: 'V9', scaleDegreeIndex: 4, typeId: 'dominant9', functionId: 'dominant' },
]

const CHROMATIC_IDS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
const MAJOR_SCALE_INTERVALS = [0, 2, 4, 5, 7, 9, 11]
const ROMAN_MAJOR = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII']
const ROMAN_MINOR = ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii']
const FUNCTION_BY_MAJOR_SCALE_INDEX = ['tonic', 'subdominant', 'tonic', 'subdominant', 'dominant', 'tonic', 'leading']

function pitchClassFromId(noteId) {
  return CHROMATIC_IDS.indexOf(noteId)
}

function normalizePitchClass(value) {
  return ((value % 12) + 12) % 12
}

function getRelativeAlteredDegree(pitchClass, keyId = 'C') {
  const rootPitchClass = pitchClassFromId(keyId)
  const safeRoot = rootPitchClass >= 0 ? rootPitchClass : 0
  const relative = normalizePitchClass(pitchClass - safeRoot)
  const alteredDegrees = {
    1: 'bII',
    3: 'bIII',
    6: '#IV',
    8: 'bVI',
    10: 'bVII',
  }
  return alteredDegrees[relative] || '#'
}

export function getNoteIdFromPitchClass(pitchClass) {
  return CHROMATIC_IDS[normalizePitchClass(pitchClass)] || 'C'
}

export function getMajorScaleNoteIds(keyId = 'C') {
  const rootPitchClass = pitchClassFromId(keyId)
  const safeRoot = rootPitchClass >= 0 ? rootPitchClass : 0
  return MAJOR_SCALE_INTERVALS.map((interval) => getNoteIdFromPitchClass(safeRoot + interval))
}

export function buildInternationalChordSymbol(rootId, chordType) {
  return `${rootId || 'C'}${chordType?.symbol || ''}`
}

export function buildLatinChordName(root, chordType) {
  const rootLabel = root?.label || formatNoteLabel(root?.id || 'C')
  return `${rootLabel} ${chordType?.label || ''}`.trim()
}

export function getChordDegreeInfo(chord, keyId = 'C') {
  const scaleNotes = getMajorScaleNoteIds(keyId)
  const rootPitchClass = chord?.root?.pitchClass ?? pitchClassFromId(chord?.root?.id)
  const scaleIndex = scaleNotes.findIndex((noteId) => pitchClassFromId(noteId) === rootPitchClass)
  const typeId = chord?.type?.id || 'major'

  if (scaleIndex < 0) {
    return {
      degree: getRelativeAlteredDegree(rootPitchClass, keyId),
      functionLabel: TONAL_FUNCTIONS.color,
    }
  }

  const base = typeId === 'minor' || typeId === 'minor6' || typeId === 'minor7' || typeId === 'minor9'
    ? ROMAN_MINOR[scaleIndex]
    : ROMAN_MAJOR[scaleIndex]
  const suffixByType = {
    diminished: ' dim',
    augmented: ' aug',
    dominant7: '7',
    major7: 'maj7',
    minor7: '7',
    major6: '6',
    minor6: '6',
    dominant9: '9',
    major9: 'maj9',
    minor9: '9',
    sus2: 'sus2',
    sus4: 'sus4',
  }

  return {
    degree: `${base}${suffixByType[typeId] || ''}`,
    functionLabel: TONAL_FUNCTIONS[FUNCTION_BY_MAJOR_SCALE_INDEX[scaleIndex]] || TONAL_FUNCTIONS.color,
  }
}

export function getScaleDegrees(scale, keyId = 'C') {
  const scaleNotes = getMajorScaleNoteIds(keyId)
  return (scale?.notes || []).map((note) => {
    const index = scaleNotes.findIndex((noteId) => pitchClassFromId(noteId) === note.pitchClass)
    return index >= 0 ? ROMAN_MAJOR[index] : getRelativeAlteredDegree(note.pitchClass, keyId)
  })
}

export function formatChordDisplay(chord, displayMode = 'notes', keyId = 'C') {
  if (!chord) return ''
  if (displayMode === 'symbols') return buildInternationalChordSymbol(chord.root?.id, chord.type)
  if (displayMode === 'degrees') return getChordDegreeInfo(chord, keyId).degree
  return buildLatinChordName(chord.root, chord.type)
}

export function formatScaleDisplay(scale, displayMode = 'notes', keyId = 'C') {
  if (!scale) return ''
  if (displayMode === 'symbols') return `${scale.root?.id || 'C'} ${scale.type?.label || ''}`.trim()
  if (displayMode === 'degrees') return getScaleDegrees(scale, keyId).join(' - ')
  return scale.name
}

export function formatNotesForDisplay(notes, displayMode = 'notes', keyId = 'C') {
  if (displayMode === 'degrees') {
    const scaleNotes = getMajorScaleNoteIds(keyId)
    return notes.map((note) => {
      const index = scaleNotes.findIndex((noteId) => pitchClassFromId(noteId) === note.pitchClass)
      return index >= 0 ? ROMAN_MAJOR[index] : getRelativeAlteredDegree(note.pitchClass, keyId)
    })
  }

  return notes.map((note) => formatNoteLabel(note.toneNote || note.note, {
    showOctave: Boolean(note.toneNote),
    system: displayMode === 'symbols' ? 'international' : 'latin',
  }))
}

export function getCourseNotationSystem(moduleNumber) {
  return Number(moduleNumber) >= 3 ? 'international' : 'latin'
}

export function formatPedagogicalNoteLabel(note, moduleNumber, options = {}) {
  return formatNoteLabel(note, {
    ...options,
    system: getCourseNotationSystem(moduleNumber),
  })
}

export function formatPedagogicalNoteSequence(value, moduleNumber, separator = ' - ', options = {}) {
  return String(value || '')
    .split('-')
    .filter(Boolean)
    .map((note) => formatPedagogicalNoteLabel(note, moduleNumber, options))
    .join(separator)
}
