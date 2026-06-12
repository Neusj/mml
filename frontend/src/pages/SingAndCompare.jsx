import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import * as Tone from 'tone'
import PitchDetector from '../components/PitchDetector'
import TunerDisplay from '../components/TunerDisplay'
import { createPianoSampler } from '../utils/audioInstruments'
import { dispatchSimpleConfetti } from '../utils/confetti'
import { formatNoteLabel, formatNoteRange } from '../utils/notes'

const SAC_RANGE_KEY = 'mml-sac-vocal-range'
const REFERENCE_DURATION = 1.35
const SAMPLE_WINDOW_MS = 260
const DISPLAY_HOLD_MS = 180
const VISUAL_DISPLAY_HOLD_MS = 520
const VISUAL_IGNORE_CENTS = 2.5
const VISUAL_SAME_NOTE_SMOOTHING = 0.12
const VISUAL_MAX_STEP_CENTS = 6
const NOTE_CHANGE_CONFIRM_FRAMES = 3
const STATUS_CONFIRM_FRAMES = 4
const MAX_JUMP_RATIO = 1.12
const EMA_ALPHA = 0.38
const IN_TUNE_ENTER_CENTS = 24
const IN_TUNE_EXIT_CENTS = 38
const HIT_MS = 380
const DROPOUT_TOLERANCE_MS = 260

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B']
const LETTER_PITCH_CLASS = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }
const FLAT_MAJOR_KEYS = new Set(['F', 'Bb', 'Eb', 'Ab', 'Db'])
const FLAT_MINOR_KEYS = new Set(['D', 'G', 'C', 'F', 'Bb'])

const VOCAL_RANGES = {
  grave: {
    id: 'grave',
    label: 'Grave/Bajo',
    sublabel: 'Registro comodo bajo',
    baseNote: 'C3',
    rangeLabel: 'A2-F3',
    minMidi: 45,
    maxMidi: 61,
    anchorMidi: 48,
  },
  medio: {
    id: 'medio',
    label: 'Medio/Tenor-Baritono',
    sublabel: 'Registro central',
    baseNote: 'G3',
    rangeLabel: 'D3-D4',
    minMidi: 50,
    maxMidi: 66,
    anchorMidi: 55,
  },
  agudo: {
    id: 'agudo',
    label: 'Agudo/Alto',
    sublabel: 'Registro alto comodo',
    baseNote: 'C4',
    rangeLabel: 'G3-G4',
    minMidi: 55,
    maxMidi: 72,
    anchorMidi: 60,
  },
}

const MODES = [
  { id: 'scales', label: 'Escalas', title: 'Cantar escalas' },
  { id: 'intervals', label: 'Intervalos', title: 'Cantar intervalos' },
  { id: 'arpeggios', label: 'Arpegios', title: 'Cantar arpegios' },
]

const ROOTS = [
  { id: 'C', label: 'Do' },
  { id: 'Db', label: 'Reb' },
  { id: 'D', label: 'Re' },
  { id: 'Eb', label: 'Mib' },
  { id: 'E', label: 'Mi' },
  { id: 'F', label: 'Fa' },
  { id: 'F#', label: 'Fa#' },
  { id: 'G', label: 'Sol' },
  { id: 'Ab', label: 'Lab' },
  { id: 'A', label: 'La' },
  { id: 'Bb', label: 'Sib' },
  { id: 'B', label: 'Si' },
]

const SCALES = [
  { id: 'major', label: 'Mayor', intervals: [0, 2, 4, 5, 7, 9, 11, 12], degreeLetters: [0, 1, 2, 3, 4, 5, 6, 0], spelling: 'major' },
  { id: 'minor', label: 'Menor natural', intervals: [0, 2, 3, 5, 7, 8, 10, 12], degreeLetters: [0, 1, 2, 3, 4, 5, 6, 0], spelling: 'minor' },
  { id: 'harmonic_minor', label: 'Menor armonica', intervals: [0, 2, 3, 5, 7, 8, 11, 12], degreeLetters: [0, 1, 2, 3, 4, 5, 6, 0], spelling: 'minor' },
  { id: 'melodic_minor', label: 'Menor melodica', intervals: [0, 2, 3, 5, 7, 9, 11, 12], degreeLetters: [0, 1, 2, 3, 4, 5, 6, 0], spelling: 'minor' },
  { id: 'dorian', label: 'Dorica', intervals: [0, 2, 3, 5, 7, 9, 10, 12], degreeLetters: [0, 1, 2, 3, 4, 5, 6, 0], spelling: 'minor' },
  { id: 'phrygian', label: 'Frigia', intervals: [0, 1, 3, 5, 7, 8, 10, 12], degreeLetters: [0, 1, 2, 3, 4, 5, 6, 0], spelling: 'minor' },
  { id: 'lydian', label: 'Lidia', intervals: [0, 2, 4, 6, 7, 9, 11, 12], degreeLetters: [0, 1, 2, 3, 4, 5, 6, 0], spelling: 'major' },
  { id: 'mixolydian', label: 'Mixolidia', intervals: [0, 2, 4, 5, 7, 9, 10, 12], degreeLetters: [0, 1, 2, 3, 4, 5, 6, 0], spelling: 'major' },
  { id: 'locrian', label: 'Locria', intervals: [0, 1, 3, 5, 6, 8, 10, 12], degreeLetters: [0, 1, 2, 3, 4, 5, 6, 0], spelling: 'minor' },
  { id: 'major_pentatonic', label: 'Pentatonica mayor', intervals: [0, 2, 4, 7, 9, 12], degreeLetters: [0, 1, 2, 4, 5, 0], spelling: 'major' },
  { id: 'minor_pentatonic', label: 'Pentatonica menor', intervals: [0, 3, 5, 7, 10, 12], degreeLetters: [0, 2, 3, 4, 6, 0], spelling: 'minor' },
  { id: 'blues_minor', label: 'Blues menor', intervals: [0, 3, 5, 6, 7, 10, 12], chromatic: true, spelling: 'minor' },
  { id: 'chromatic', label: 'Cromatica', intervals: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], chromatic: true },
]

const INTERVALS = [
  { id: 'm2', label: 'Segunda menor', semitones: 1, degreeLetter: 1 },
  { id: 'M2', label: 'Segunda mayor', semitones: 2, degreeLetter: 1 },
  { id: 'm3', label: 'Tercera menor', semitones: 3, degreeLetter: 2 },
  { id: 'M3', label: 'Tercera mayor', semitones: 4, degreeLetter: 2 },
  { id: 'P4', label: 'Cuarta justa', semitones: 5, degreeLetter: 3 },
  { id: 'P5', label: 'Quinta justa', semitones: 7, degreeLetter: 4 },
  { id: 'm6', label: 'Sexta menor', semitones: 8, degreeLetter: 5 },
  { id: 'M6', label: 'Sexta mayor', semitones: 9, degreeLetter: 5 },
  { id: 'P8', label: 'Octava', semitones: 12, degreeLetter: 0 },
]

const ARPEGGIOS = [
  { id: 'major', label: 'Mayor', intervals: [0, 4, 7, 12], degreeLetters: [0, 2, 4, 0] },
  { id: 'minor', label: 'Menor', intervals: [0, 3, 7, 12], degreeLetters: [0, 2, 4, 0] },
  { id: 'dim', label: 'Disminuido', intervals: [0, 3, 6, 12], degreeLetters: [0, 2, 4, 0] },
  { id: 'aug', label: 'Aumentado', intervals: [0, 4, 8, 12], degreeLetters: [0, 2, 4, 0] },
  { id: 'maj7', label: 'Mayor 7', intervals: [0, 4, 7, 11], degreeLetters: [0, 2, 4, 6] },
  { id: 'dom7', label: 'Dominante 7', intervals: [0, 4, 7, 10], degreeLetters: [0, 2, 4, 6] },
  { id: 'min7', label: 'Menor 7', intervals: [0, 3, 7, 10], degreeLetters: [0, 2, 4, 6] },
  { id: 'm7b5', label: 'Semidisminuido', intervals: [0, 3, 6, 10], degreeLetters: [0, 2, 4, 6] },
  { id: 'maj9', label: 'Mayor 9', intervals: [0, 4, 7, 11, 14], degreeLetters: [0, 2, 4, 6, 1] },
  { id: 'dom9', label: 'Dominante 9', intervals: [0, 4, 7, 10, 14], degreeLetters: [0, 2, 4, 6, 1] },
  { id: 'min9', label: 'Menor 9', intervals: [0, 3, 7, 10, 14], degreeLetters: [0, 2, 4, 6, 1] },
]

function loadStoredRange() {
  try {
    const val = sessionStorage.getItem(SAC_RANGE_KEY) ?? localStorage.getItem(SAC_RANGE_KEY)
    return val && Object.keys(VOCAL_RANGES).includes(val) ? val : null
  } catch {
    return null
  }
}

function saveRange(rangeId) {
  try {
    sessionStorage.setItem(SAC_RANGE_KEY, rangeId)
    localStorage.setItem(SAC_RANGE_KEY, rangeId)
  } catch {}
}

function median(values) {
  if (!values.length) return null
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.floor(sorted.length / 2)]
}

function noteToPitchClass(note) {
  const match = String(note || '').match(/^([A-G])([#b]?)$/)
  if (!match) return NOTE_NAMES.indexOf(note)
  const [, letter, accidental] = match
  const base = LETTER_PITCH_CLASS[letter]
  if (base === undefined) return -1
  if (accidental === '#') return (base + 1) % 12
  if (accidental === 'b') return (base + 11) % 12
  return base
}

function midiToNote(midi) {
  const pitchClass = ((midi % 12) + 12) % 12
  const octave = Math.floor(midi / 12) - 1
  return `${NOTE_NAMES[pitchClass]}${octave}`
}

function midiToFrequency(midi) {
  return 440 * 2 ** ((midi - 69) / 12)
}

function normalizePitchClass(value) {
  return ((value % 12) + 12) % 12
}

function rootLetter(root) {
  return String(root || 'C').match(/^([A-G])/)?.[1] || 'C'
}

function accidentalForPitchClass(letter, pitchClass) {
  const diff = normalizePitchClass(pitchClass - LETTER_PITCH_CLASS[letter])
  if (diff === 0) return ''
  if (diff === 1) return '#'
  if (diff === 11) return 'b'
  if (diff === 2) return '##'
  if (diff === 10) return 'bb'
  return NOTE_NAMES[pitchClass].replace(/[A-G]/, '')
}

function formatMusicalNoteLabel(note) {
  if (!note) return ''
  return formatNoteLabel(String(note))
}

function shouldPreferFlats(root, scaleDef) {
  if (scaleDef?.spelling === 'minor') return FLAT_MINOR_KEYS.has(root) || root.includes('b')
  return FLAT_MAJOR_KEYS.has(root) || root.includes('b')
}

function getChromaticNoteName(pitchClass, preferFlats) {
  const sharps = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
  const flats = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B']
  return (preferFlats ? flats : sharps)[normalizePitchClass(pitchClass)]
}

function frequencyToMidi(frequency) {
  return Math.round(69 + 12 * Math.log2(frequency / 440))
}

function foldFrequencyToTargetOctave(frequency, targetFrequency) {
  if (!frequency || !targetFrequency) return frequency
  let folded = frequency
  while (folded > targetFrequency * Math.SQRT2) folded /= 2
  while (folded < targetFrequency / Math.SQRT2) folded *= 2
  return folded
}

function formatDisplayCents(cents) {
  if (cents === null || cents === undefined) return '-- cents'
  if (Math.abs(cents) <= IN_TUNE_ENTER_CENTS) return '0 cents'
  const rounded = Math.round(cents / 2) * 2
  return `${rounded >= 0 ? '+' : ''}${rounded} cents`
}

function getConfirmedTuningState(cents, currentState) {
  if (cents === null || cents === undefined) return null
  const absCents = Math.abs(cents)
  if (currentState?.label === 'Afinado' && absCents <= IN_TUNE_EXIT_CENTS) return currentState
  if (absCents <= IN_TUNE_ENTER_CENTS) return { label: 'Afinado', className: 'tuner-state-in' }
  if (cents < 0) return { label: 'Grave', className: 'tuner-state-low' }
  return { label: 'Agudo', className: 'tuner-state-high' }
}

function getRootMidi(root, range, span) {
  const pitchClass = noteToPitchClass(root)
  let best = null
  for (let octave = 2; octave <= 5; octave += 1) {
    const midi = (octave + 1) * 12 + pitchClass
    const maxNote = midi + span
    if (midi >= range.minMidi && maxNote <= range.maxMidi + 5) {
      const score = Math.abs(midi - range.anchorMidi)
      if (!best || score < best.score) best = { midi, score }
    }
  }
  return best?.midi ?? (Math.floor(range.anchorMidi / 12) * 12 + pitchClass)
}

function makeNote(midi) {
  const label = midiToNote(midi)
  return {
    label,
    name: formatMusicalNoteLabel(label),
    frequency: midiToFrequency(midi),
  }
}

function makeSpelledNote(midi, noteName) {
  const octave = Math.floor(midi / 12) - 1
  const label = `${noteName}${octave}`
  return {
    label,
    name: formatMusicalNoteLabel(label),
    frequency: midiToFrequency(midi),
  }
}

function makeScaleNotes(root, rootMidi, scaleDef) {
  const preferFlats = shouldPreferFlats(root, scaleDef)
  if (scaleDef.chromatic) {
    return scaleDef.intervals.map((offset) => {
      const midi = rootMidi + offset
      return makeSpelledNote(midi, getChromaticNoteName(noteToPitchClass(root) + offset, preferFlats))
    })
  }

  const startLetterIndex = LETTERS.indexOf(rootLetter(root))
  return scaleDef.intervals.map((offset, index) => {
    const degreeOffset = scaleDef.degreeLetters[index] ?? index
    const letter = LETTERS[(startLetterIndex + degreeOffset) % LETTERS.length]
    const pitchClass = normalizePitchClass(noteToPitchClass(root) + offset)
    return makeSpelledNote(rootMidi + offset, `${letter}${accidentalForPitchClass(letter, pitchClass)}`)
  })
}

function makeSpelledPatternNotes(root, rootMidi, patternDef) {
  const startLetterIndex = LETTERS.indexOf(rootLetter(root))
  return patternDef.intervals.map((offset, index) => {
    const degreeOffset = patternDef.degreeLetters[index] ?? index
    const letter = LETTERS[(startLetterIndex + degreeOffset) % LETTERS.length]
    const pitchClass = normalizePitchClass(noteToPitchClass(root) + offset)
    return makeSpelledNote(rootMidi + offset, `${letter}${accidentalForPitchClass(letter, pitchClass)}`)
  })
}

function buildPractice({ mode, root, scale, interval, arpeggio, vocalRange }) {
  const range = VOCAL_RANGES[vocalRange] || VOCAL_RANGES.medio
  const rootLabel = ROOTS.find((item) => item.id === root)?.label || root

  if (mode === 'intervals') {
    const selected = INTERVALS.find((item) => item.id === interval) || INTERVALS[3]
    const rootMidi = getRootMidi(root, range, selected.semitones)
    const notes = makeSpelledPatternNotes(root, rootMidi, {
      intervals: [0, selected.semitones],
      degreeLetters: [0, selected.degreeLetter],
    })
    const [baseNote, targetNote] = notes
    return {
      title: `${rootLabel} - ${selected.label}`,
      description: `Canta ${formatMusicalNoteLabel(baseNote.label)} y luego ${formatMusicalNoteLabel(targetNote.label)}.`,
      notes,
      referenceNote: baseNote,
      sequenceLabel: `${formatMusicalNoteLabel(baseNote.label)} -> ${formatMusicalNoteLabel(targetNote.label)}`,
      modeLabel: 'Intervalo',
    }
  }

  if (mode === 'arpeggios') {
    const selected = ARPEGGIOS.find((item) => item.id === arpeggio) || ARPEGGIOS[0]
    const rootMidi = getRootMidi(root, range, Math.max(...selected.intervals))
    const notes = makeSpelledPatternNotes(root, rootMidi, selected)
    return {
      title: `${rootLabel} ${selected.label}`,
      description: `Canta el arpegio ${selected.label.toLowerCase()} una nota a la vez.`,
      notes,
      referenceNote: notes[0],
      sequenceLabel: notes.map((note) => formatMusicalNoteLabel(note.label)).join(' - '),
      modeLabel: 'Arpegio',
    }
  }

  const selected = SCALES.find((item) => item.id === scale) || SCALES[0]
  const rootMidi = getRootMidi(root, range, Math.max(...selected.intervals))
  const notes = makeScaleNotes(root, rootMidi, selected)
  return {
    title: `${rootLabel} ${selected.label}`,
    description: `Canta la escala ${selected.label.toLowerCase()} desde la tonica.`,
    notes,
    referenceNote: notes[0],
    sequenceLabel: notes.map((note) => formatMusicalNoteLabel(note.label)).join(' - '),
    modeLabel: 'Escala',
  }
}

function HitsBar({ hits, total }) {
  return (
    <div className="sac-hits-bar">
      {Array.from({ length: total }).map((_, i) => (
        <span key={i} className={`sac-hit-dot ${i < hits ? 'sac-hit-dot-filled' : ''}`} />
      ))}
    </div>
  )
}

export default function SingAndCompare({ onBack }) {
  const [vocalRange, setVocalRange] = useState(() => loadStoredRange())
  const [view, setView] = useState(() => loadStoredRange() ? 'trainer' : 'range-selector')
  const [rangeHelpOpen, setRangeHelpOpen] = useState(false)
  const [mode, setMode] = useState('scales')
  const [root, setRoot] = useState('C')
  const [scale, setScale] = useState('major')
  const [interval, setInterval] = useState('M3')
  const [arpeggio, setArpeggio] = useState('major')
  const [micActive, setMicActive] = useState(false)
  const [hits, setHits] = useState(0)
  const [currentNoteIdx, setCurrentNoteIdx] = useState(0)
  const [smoothedFreq, setSmoothedFreq] = useState(null)
  const [isDetected, setIsDetected] = useState(false)
  const [visualFreq, setVisualFreq] = useState(null)
  const [visualDetected, setVisualDetected] = useState(false)
  const [visualTuningState, setVisualTuningState] = useState(null)
  const [needleCents, setNeedleCents] = useState(null)
  const [done, setDone] = useState(false)
  const [holdProgress, setHoldProgress] = useState(0)
  const [detectorStatus, setDetectorStatus] = useState('idle')
  const [recentHitIndex, setRecentHitIndex] = useState(null)

  const currentNoteIdxRef = useRef(0)
  const hitStateRef = useRef('idle')
  const hitStartRef = useRef(0)
  const hitTimerRef = useRef(null)
  const recentHitTimerRef = useRef(null)
  const progressRafRef = useRef(null)
  const micActiveRef = useRef(false)
  const referenceAudioRef = useRef({ sampler: null, timeout: null })
  const samplesRef = useRef([])
  const lastDetectedAtRef = useRef(0)
  const lastSmoothedRef = useRef(null)
  const visualFreqRef = useRef(null)
  const visualLastDetectedAtRef = useRef(0)
  const visualCandidateMidiRef = useRef({ midi: null, frames: 0 })
  const visualTuningStateRef = useRef(null)
  const visualTuningCandidateRef = useRef({ label: null, frames: 0 })

  const practice = useMemo(
    () => buildPractice({ mode, root, scale, interval, arpeggio, vocalRange }),
    [mode, root, scale, interval, arpeggio, vocalRange],
  )
  const targetNote = practice.notes[currentNoteIdx]
  const totalNotes = practice.notes.length
  const visibleNotes = practice.notes.map((note) => ({ ...note, role: 'target' }))

  function clearHitTimer() {
    if (hitTimerRef.current) {
      clearTimeout(hitTimerRef.current)
      hitTimerRef.current = null
    }
  }

  function clearRecentHitTimer() {
    if (recentHitTimerRef.current) {
      clearTimeout(recentHitTimerRef.current)
      recentHitTimerRef.current = null
    }
  }

  function clearProgressRaf() {
    if (progressRafRef.current) {
      cancelAnimationFrame(progressRafRef.current)
      progressRafRef.current = null
    }
  }

  function startProgressRaf() {
    clearProgressRaf()
    const tick = () => {
      if (hitStateRef.current !== 'counting') {
        setHoldProgress(0)
        progressRafRef.current = null
        return
      }
      setHoldProgress(Math.max(0, Math.min(1, (performance.now() - hitStartRef.current) / HIT_MS)))
      progressRafRef.current = requestAnimationFrame(tick)
    }
    progressRafRef.current = requestAnimationFrame(tick)
  }

  function resetDetectionBuffers() {
    samplesRef.current = []
    lastDetectedAtRef.current = 0
    lastSmoothedRef.current = null
    visualFreqRef.current = null
    visualLastDetectedAtRef.current = 0
    visualCandidateMidiRef.current = { midi: null, frames: 0 }
    visualTuningStateRef.current = null
    visualTuningCandidateRef.current = { label: null, frames: 0 }
    setSmoothedFreq(null)
    setIsDetected(false)
    setVisualFreq(null)
    setVisualDetected(false)
    setVisualTuningState(null)
    setNeedleCents(null)
  }

  function resetRun() {
    hitStateRef.current = 'idle'
    currentNoteIdxRef.current = 0
    clearHitTimer()
    clearRecentHitTimer()
    clearProgressRaf()
    setCurrentNoteIdx(0)
    setHits(0)
    setDone(false)
    setRecentHitIndex(null)
    setHoldProgress(0)
    resetDetectionBuffers()
  }

  function stopMic() {
    micActiveRef.current = false
    setMicActive(false)
    hitStateRef.current = 'idle'
    clearHitTimer()
    clearProgressRaf()
    setHoldProgress(0)
    resetDetectionBuffers()
  }

  function selectVocalRange(rangeId) {
    setVocalRange(rangeId)
    saveRange(rangeId)
    stopMic()
    resetRun()
    setRangeHelpOpen(false)
    setView('trainer')
  }

  function changeSetting(updater) {
    updater()
    stopMic()
    resetRun()
  }

  function toggleMic() {
    if (done) return
    const next = !micActiveRef.current
    micActiveRef.current = next
    setMicActive(next)
    if (!next) stopMic()
  }

  async function getPianoSampler() {
    const ref = referenceAudioRef.current
    if (Tone.start) await Tone.start()
    if (!ref.sampler) {
      ref.sampler = createPianoSampler(Tone)
      await Tone.loaded()
    }
    return ref.sampler
  }

  async function playRefTone(note, duration = REFERENCE_DURATION) {
    if (micActiveRef.current) stopMic()
    const ref = referenceAudioRef.current
    if (ref.timeout) {
      clearTimeout(ref.timeout)
      ref.timeout = null
    }
    try {
      const sampler = await getPianoSampler()
      const playbackValue = typeof note === 'object' ? note.frequency : note
      sampler?.triggerAttackRelease(playbackValue, duration)
      ref.timeout = setTimeout(() => {
        ref.sampler?.releaseAll?.()
        ref.timeout = null
      }, (duration + 0.08) * 1000)
    } catch {}
  }

  async function playExercise() {
    if (micActiveRef.current) stopMic()
    const ref = referenceAudioRef.current
    if (ref.timeout) {
      clearTimeout(ref.timeout)
      ref.timeout = null
    }

    try {
      const sampler = await getPianoSampler()
      const notes = practice.notes
      const now = Tone.now() + 0.04
      notes.forEach((note, index) => {
        sampler?.triggerAttackRelease(note.frequency, '8n', now + index * 0.5)
      })
      ref.timeout = setTimeout(() => {
        ref.sampler?.releaseAll?.()
        ref.timeout = null
      }, (notes.length * 0.5 + 0.7) * 1000)
    } catch {}
  }

  function stabilize(rawFrequency, now) {
    if (!rawFrequency) {
      samplesRef.current = samplesRef.current.filter((sample) => now - sample.time <= SAMPLE_WINDOW_MS)
      if (lastDetectedAtRef.current && now - lastDetectedAtRef.current <= DROPOUT_TOLERANCE_MS) {
        return lastSmoothedRef.current
      }
      lastSmoothedRef.current = null
      return null
    }

    const previous = lastSmoothedRef.current
    const ratio = previous ? Math.max(rawFrequency / previous, previous / rawFrequency) : 1
    if (previous && ratio > MAX_JUMP_RATIO) {
      samplesRef.current = [{ frequency: rawFrequency, time: now }]
    } else {
      samplesRef.current = [
        ...samplesRef.current.filter((sample) => now - sample.time <= SAMPLE_WINDOW_MS),
        { frequency: rawFrequency, time: now },
      ].slice(-7)
    }

    const stableFrequency = median(samplesRef.current.map((sample) => sample.frequency))
    if (!stableFrequency) return null
    const smoothed = previous ? previous * (1 - EMA_ALPHA) + stableFrequency * EMA_ALPHA : stableFrequency
    lastSmoothedRef.current = smoothed
    lastDetectedAtRef.current = now
    return smoothed
  }

  function updateVisualTuningState(cents) {
    const nextState = getConfirmedTuningState(cents, visualTuningStateRef.current)
    if (!nextState) {
      visualTuningStateRef.current = null
      visualTuningCandidateRef.current = { label: null, frames: 0 }
      setVisualTuningState(null)
      return
    }

    if (nextState.label === visualTuningStateRef.current?.label) return
    const candidate = visualTuningCandidateRef.current
    const frames = candidate.label === nextState.label ? candidate.frames + 1 : 1
    visualTuningCandidateRef.current = { label: nextState.label, frames }
    if (frames < STATUS_CONFIRM_FRAMES && visualTuningStateRef.current) return
    visualTuningStateRef.current = nextState
    visualTuningCandidateRef.current = { label: null, frames: 0 }
    setVisualTuningState(nextState)
  }

  function updateVisualFrequency(frequency, now) {
    visualLastDetectedAtRef.current = now
    setVisualFreq((current) => {
      if (!current) {
        visualFreqRef.current = frequency
        return frequency
      }

      const currentMidi = frequencyToMidi(current)
      const incomingMidi = frequencyToMidi(frequency)
      const noteChanged = incomingMidi !== currentMidi
      const candidate = visualCandidateMidiRef.current

      if (noteChanged) {
        const frames = candidate.midi === incomingMidi ? candidate.frames + 1 : 1
        visualCandidateMidiRef.current = { midi: incomingMidi, frames }
        if (frames < NOTE_CHANGE_CONFIRM_FRAMES) {
          visualFreqRef.current = current
          return current
        }
      } else {
        visualCandidateMidiRef.current = { midi: null, frames: 0 }
      }

      const centsDelta = 1200 * Math.log2(frequency / current)
      if (!noteChanged && Math.abs(centsDelta) <= VISUAL_IGNORE_CENTS) {
        visualFreqRef.current = current
        return current
      }

      if (noteChanged) {
        visualFreqRef.current = frequency
        return frequency
      }

      const limitedCentsDelta = Math.max(
        -VISUAL_MAX_STEP_CENTS,
        Math.min(VISUAL_MAX_STEP_CENTS, centsDelta * VISUAL_SAME_NOTE_SMOOTHING),
      )
      const next = current * 2 ** (limitedCentsDelta / 1200)
      visualFreqRef.current = next
      return next
    })
    setVisualDetected(true)
  }

  const handleVisualCents = useCallback((cents) => {
    setNeedleCents(cents)
    updateVisualTuningState(cents)
  }, [])

  const handlePitch = useCallback(({ frequency, isDetected: detected }) => {
    const now = performance.now()
    const stable = stabilize(detected ? frequency : null, now)
    const haveSignal = stable !== null
    const note = practice.notes[currentNoteIdxRef.current]
    const targetStable = note ? foldFrequencyToTargetOctave(stable, note.frequency) : stable

    setSmoothedFreq(stable)
    setIsDetected(haveSignal)

    if (!detected || !frequency) {
      if (lastDetectedAtRef.current && now - lastDetectedAtRef.current <= DISPLAY_HOLD_MS) {
        setIsDetected(true)
        if (visualLastDetectedAtRef.current && now - visualLastDetectedAtRef.current <= VISUAL_DISPLAY_HOLD_MS) {
          setVisualDetected(true)
        }
      } else if (!visualLastDetectedAtRef.current || now - visualLastDetectedAtRef.current > VISUAL_DISPLAY_HOLD_MS) {
        setVisualFreq(null)
        setVisualDetected(false)
        setNeedleCents(null)
        updateVisualTuningState(null)
      }
      return
    }

    if (haveSignal) updateVisualFrequency(targetStable, now)
    if (!micActiveRef.current || !note || !haveSignal) return

    const cents = 1200 * Math.log2(targetStable / note.frequency)
    const absCents = Math.abs(cents)

    if (hitStateRef.current === 'waiting-exit') {
      if (absCents > IN_TUNE_EXIT_CENTS) hitStateRef.current = 'idle'
      return
    }

    if (hitStateRef.current === 'counting') {
      if (absCents > IN_TUNE_EXIT_CENTS) {
        hitStateRef.current = 'idle'
        clearHitTimer()
        clearProgressRaf()
        setHoldProgress(0)
      }
      return
    }

    if (absCents <= IN_TUNE_ENTER_CENTS) {
      hitStateRef.current = 'counting'
      hitStartRef.current = now
      startProgressRaf()
      hitTimerRef.current = setTimeout(() => {
        hitTimerRef.current = null
        hitStateRef.current = 'waiting-exit'
        clearProgressRaf()
        setHoldProgress(0)
        countHit()
      }, HIT_MS)
    }
  }, [practice])

  function countHit() {
    const nextHits = currentNoteIdxRef.current + 1
    const hitIndex = currentNoteIdxRef.current
    setHits(nextHits)
    setRecentHitIndex(hitIndex)
    clearRecentHitTimer()
    recentHitTimerRef.current = setTimeout(() => {
      setRecentHitIndex(null)
      recentHitTimerRef.current = null
    }, 720)

    if (nextHits >= totalNotes) {
      micActiveRef.current = false
      setMicActive(false)
      setDone(true)
      dispatchSimpleConfetti()
      return
    }

    const nextIdx = currentNoteIdxRef.current + 1
    currentNoteIdxRef.current = nextIdx
    setCurrentNoteIdx(nextIdx)
    hitStateRef.current = 'idle'
    resetDetectionBuffers()
  }

  useEffect(() => {
    resetRun()
  }, [practice.title])

  useEffect(() => () => {
    clearHitTimer()
    clearRecentHitTimer()
    clearProgressRaf()
    const ref = referenceAudioRef.current
    if (ref.timeout) clearTimeout(ref.timeout)
    ref.sampler?.releaseAll?.()
    ref.sampler?.dispose?.()
  }, [])

  if (view === 'range-selector') {
    return (
      <div className="sac-page">
        <div className="sac-header">
          {vocalRange && <button className="back-link" onClick={() => setView('trainer')}>Volver</button>}
          <h1 className="sac-title">Rango vocal</h1>
          <p className="sac-subtitle">Define tu tesitura base para ubicar escalas, intervalos y arpegios en un registro cantable.</p>
        </div>

        <div className="sac-container">
          <p className="sac-range-question">Elige tu registro principal</p>
          <div className="sac-range-options">
            {Object.values(VOCAL_RANGES).map((range) => (
              <button
                key={range.id}
                className={`sac-range-option${vocalRange === range.id ? ' sac-range-option-selected' : ''}`}
                onClick={() => selectVocalRange(range.id)}
              >
                <div className="sac-range-option-body">
                  <p className="sac-range-option-label">{range.label}</p>
                  <p className="sac-range-option-sub">{range.sublabel}</p>
                  <p className="sac-range-option-range">
                    Rango: {formatNoteRange(range.rangeLabel)} · Base: {formatNoteLabel(range.baseNote)}
                  </p>
                </div>
                {vocalRange === range.id && <span className="sac-range-check">OK</span>}
              </button>
            ))}
          </div>

          <div className="sac-range-help">
            <button className="sac-range-help-toggle" onClick={() => setRangeHelpOpen((value) => !value)}>
              {rangeHelpOpen ? 'Ocultar' : 'Ver'} criterio de tesitura
            </button>
            {rangeHelpOpen && (
              <div className="sac-range-help-panel">
                <p className="sac-range-help-text">
                  La tesitura no bloquea tu voz: solo mueve las practicas a una octava mas comoda para empezar.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    )
  }

  const helperText = detectorStatus === 'error'
    ? 'No se pudo acceder al microfono. Revisa los permisos del navegador.'
    : done
      ? 'Practica completada.'
      : !micActive
        ? 'Toca una nota para escucharla en piano y luego inicia el microfono.'
        : !isDetected
          ? 'Escuchando: canta una vocal sostenida.'
          : hitStateRef.current === 'counting'
            ? 'Mantener afinado...'
            : 'Ajusta la altura hasta centrar la aguja.'

  return (
    <div className="sac-page sac-training-page">
      <div className="sac-header">
        <button className="back-link" onClick={onBack}>Volver</button>
        <h1 className="sac-title">Canta y Compara</h1>
        <p className="sac-subtitle">Practica afinacion vocal con escalas, intervalos y arpegios sobre referencia de piano.</p>
      </div>

      <div className="sac-container">
        <div className="sac-range-badge">
          <div className="sac-range-badge-info">
            <span className="sac-range-badge-label">Tesitura</span>
            <span className="sac-range-badge-value">{VOCAL_RANGES[vocalRange]?.label}</span>
            <span className="sac-range-badge-range">{formatNoteRange(VOCAL_RANGES[vocalRange]?.rangeLabel)}</span>
          </div>
          <button className="sac-range-change-btn" onClick={() => setView('range-selector')}>Cambiar</button>
        </div>

        <div className="sac-mode-tabs" aria-label="Modo de practica">
          {MODES.map((item) => (
            <button
              key={item.id}
              type="button"
              className={mode === item.id ? 'is-active' : ''}
              onClick={() => changeSetting(() => setMode(item.id))}
            >
              {item.label}
            </button>
          ))}
        </div>

        <section className="sac-config-panel">
          <label>
            <span>{mode === 'scales' ? 'Tonalidad' : 'Nota base'}</span>
            <select value={root} onChange={(event) => changeSetting(() => setRoot(event.target.value))}>
              {ROOTS.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
            </select>
          </label>

          {mode === 'scales' && (
            <label>
              <span>Escala</span>
              <select value={scale} onChange={(event) => changeSetting(() => setScale(event.target.value))}>
                {SCALES.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
              </select>
            </label>
          )}

          {mode === 'intervals' && (
            <label>
              <span>Intervalo</span>
              <select value={interval} onChange={(event) => changeSetting(() => setInterval(event.target.value))}>
                {INTERVALS.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
              </select>
            </label>
          )}

          {mode === 'arpeggios' && (
            <label>
              <span>Tipo</span>
              <select value={arpeggio} onChange={(event) => changeSetting(() => setArpeggio(event.target.value))}>
                {ARPEGGIOS.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
              </select>
            </label>
          )}
        </section>

        <section className="sac-target-note sac-practice-summary">
          <div>
            <span className="sac-practice-kicker">{practice.modeLabel}</span>
            <p className="sac-note-name">{practice.title}</p>
            <p className="sac-note-freq">{practice.description}</p>
          </div>
          <div className="sac-sequence-pills">
            {visibleNotes.map((note, index) => {
              const targetIndex = index
              const stateClass = note.role === 'reference'
                ? 'sac-pill-reference'
                : targetIndex === recentHitIndex
                  ? 'sac-pill-hit'
                  : targetIndex === currentNoteIdx && !done
                  ? 'sac-pill-active'
                  : targetIndex < currentNoteIdx || done
                    ? 'sac-pill-done'
                    : 'sac-pill-pending'
              return (
              <button
                key={`${note.label}-${index}`}
                type="button"
                className={`sac-pill ${stateClass}`}
                onClick={() => playRefTone(note)}
                title={`Escuchar ${formatMusicalNoteLabel(note.label)} en piano`}
              >
                {formatMusicalNoteLabel(note.label)}
                {(targetIndex < currentNoteIdx || done || targetIndex === recentHitIndex) && (
                  <span className="sac-pill-check" aria-hidden="true">✓</span>
                )}
              </button>
              )
            })}
          </div>
        </section>

        <div className="sac-controls">
          <button
            className="sac-action-btn sac-action-btn-secondary"
            onClick={playExercise}
            title="Escuchar ejercicio"
            aria-label="Escuchar ejercicio"
          >
            <span aria-hidden="true">▶</span>
          </button>
          <button
            className={`sac-action-btn ${micActive ? 'sac-action-btn-danger' : 'sac-action-btn-primary'}`}
            onClick={toggleMic}
            title={micActive ? 'Detener microfono' : 'Iniciar microfono'}
            aria-label={micActive ? 'Detener microfono' : 'Iniciar microfono'}
          >
            <span aria-hidden="true">{micActive ? '■' : '●'}</span>
          </button>
          <button
            className="sac-action-btn sac-action-btn-secondary"
            onClick={resetRun}
            title="Reiniciar"
            aria-label="Reiniciar"
          >
            <span aria-hidden="true">↺</span>
          </button>
        </div>

        <section className="tuner-hero-panel sac-tuner-panel">
          <div className="tuner-current-note sac-current-note">
            <span className="tuner-current-kicker">Nota a cantar</span>
            <strong>{targetNote ? formatMusicalNoteLabel(targetNote.label) : '--'}</strong>
            <span>{visualDetected && visualFreq ? `Detectada: ${Math.round(visualFreq)} Hz` : 'Sin senal'}</span>
          </div>

          <TunerDisplay
            detectedFrequency={visualFreq}
            targetFrequency={targetNote?.frequency}
            isDetected={visualDetected}
            onVisualCents={handleVisualCents}
            inTuneCents={IN_TUNE_ENTER_CENTS}
            nearCents={IN_TUNE_EXIT_CENTS}
          />

          <div className="tuner-state-row">
            <span className={`tuner-state-pill ${visualTuningState?.className || ''}`}>
              {visualTuningState?.label || 'Esperando nota'}
            </span>
            <span className="tuner-cents-pill">{formatDisplayCents(needleCents)}</span>
          </div>
        </section>

        <div className="sac-hold-bar" aria-hidden="true">
          <div className="sac-hold-bar-fill" style={{ width: `${Math.round(holdProgress * 100)}%` }} />
        </div>

        <PitchDetector
          active={micActive}
          onPitch={handlePitch}
          onStatus={setDetectorStatus}
          preferFirstPeak
        />

        <div className="sac-hits">
          <p className="sac-hits-label">
            Progreso: <strong>{hits}</strong> / {totalNotes}
          </p>
          <HitsBar hits={hits} total={totalNotes} />
        </div>

        {done && (
          <div className="sac-done-panel">
            <p className="sac-done-title">Practica completada</p>
            <p className="sac-done-sub">{practice.sequenceLabel}</p>
          </div>
        )}

        <p className="sac-hint">{helperText}</p>
      </div>
    </div>
  )
}
