import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import PitchDetector from '../components/PitchDetector'
import TunerDisplay from '../components/TunerDisplay'
import { getNearestEqualTemperamentNote } from '../utils/notes'

const IN_TUNE_CENTS = 10
const DISPLAY_HOLD_MS = 180
const SAMPLE_WINDOW_MS = 260
const MAX_JUMP_RATIO = 1.12
const VISUAL_DISPLAY_HOLD_MS = 520
const VISUAL_IGNORE_CENTS = 2.5
const VISUAL_SAME_NOTE_SMOOTHING = 0.12
const VISUAL_MAX_STEP_CENTS = 6
const NOTE_CHANGE_CONFIRM_FRAMES = 4
const STATUS_CONFIRM_FRAMES = 5
const IN_TUNE_ENTER_CENTS = 10
const IN_TUNE_EXIT_CENTS = 16
const REFERENCE_DURATION = 1.3
const NOTE_NAMES_BY_ACCIDENTAL = {
  sharps: ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'],
  flats: ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'],
}

function getCorrectionText(cents) {
  if (cents === null || cents === undefined) return 'Manten una nota sostenida.'
  const absCents = Math.abs(cents)
  if (absCents <= IN_TUNE_CENTS) return 'Muy bien: manten esa altura.'
  if (absCents <= 15) return cents < 0 ? 'Sube apenas la nota.' : 'Baja apenas la nota.'
  if (absCents <= 35) return cents < 0 ? 'Sube un poco la nota.' : 'Baja un poco la nota.'
  return cents < 0 ? 'Sube claramente la nota.' : 'Baja claramente la nota.'
}

function median(values) {
  if (!values.length) return null
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.floor(sorted.length / 2)]
}

function frequencyToMidi(frequency) {
  return Math.round(69 + 12 * Math.log2(frequency / 440))
}

function formatTunerNote(note, accidentalMode) {
  if (!note) return null
  const midi = frequencyToMidi(note.frequency)
  const pitchClass = ((midi % 12) + 12) % 12
  return `${NOTE_NAMES_BY_ACCIDENTAL[accidentalMode][pitchClass]}${note.octave}`
}

function formatPitchClass(pitchClass, accidentalMode) {
  return NOTE_NAMES_BY_ACCIDENTAL[accidentalMode][pitchClass] || NOTE_NAMES_BY_ACCIDENTAL.flats[pitchClass]
}

function pitchClassToFrequency(pitchClass) {
  const midi = 60 + pitchClass
  return 440 * 2 ** ((midi - 69) / 12)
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
  if (currentState?.label === 'Afinado' && absCents <= IN_TUNE_EXIT_CENTS) {
    return currentState
  }
  if (absCents <= IN_TUNE_ENTER_CENTS) return { label: 'Afinado', className: 'tuner-state-in' }
  if (cents < 0) return { label: 'Grave', className: 'tuner-state-low' }
  return { label: 'Agudo', className: 'tuner-state-high' }
}

function getNeedleTuningState(cents) {
  if (cents === null || cents === undefined) return null
  if (Math.abs(cents) <= IN_TUNE_ENTER_CENTS) return { label: 'Afinado', className: 'tuner-state-in' }
  if (cents < 0) return { label: 'Grave', className: 'tuner-state-low' }
  return { label: 'Agudo', className: 'tuner-state-high' }
}

export default function Tuner({ onBack }) {
  const [micActive, setMicActive] = useState(false)
  const [detectedFreq, setDetectedFreq] = useState(null)
  const [isDetected, setIsDetected] = useState(false)
  const [visualFreq, setVisualFreq] = useState(null)
  const [visualDetected, setVisualDetected] = useState(false)
  const [visualTuningState, setVisualTuningState] = useState(null)
  const [needleCents, setNeedleCents] = useState(null)
  const [detectorStatus, setDetectorStatus] = useState('idle')
  const [accidentalMode, setAccidentalMode] = useState('flats')
  const [referencePitchClass, setReferencePitchClass] = useState(0)
  const samplesRef = useRef([])
  const lastDetectedAtRef = useRef(0)
  const lastStableFreqRef = useRef(null)
  const visualFreqRef = useRef(null)
  const visualLastDetectedAtRef = useRef(0)
  const visualCandidateMidiRef = useRef({ midi: null, frames: 0 })
  const visualTuningStateRef = useRef(null)
  const visualTuningCandidateRef = useRef({ label: null, frames: 0 })
  const referenceAudioRef = useRef({ audioCtx: null, timeout: null })

  const note = useMemo(
    () => (visualDetected ? getNearestEqualTemperamentNote(visualFreq) : null),
    [visualFreq, visualDetected],
  )
  const correctionText = getCorrectionText(note?.cents)
  const noteLabel = formatTunerNote(note, accidentalMode)
  const chromaticOptions = useMemo(
    () => NOTE_NAMES_BY_ACCIDENTAL.flats.map((_, pitchClass) => ({
      pitchClass,
      label: formatPitchClass(pitchClass, accidentalMode),
    })),
    [accidentalMode],
  )

  useEffect(() => () => {
    const ref = referenceAudioRef.current
    if (ref.timeout) clearTimeout(ref.timeout)
    ref.audioCtx?.close().catch(() => {})
  }, [])

  const handleVisualCents = useCallback((cents) => {
    setNeedleCents(cents)
  }, [])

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
        const initialNote = getNearestEqualTemperamentNote(frequency)
        updateVisualTuningState(initialNote?.cents)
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
        updateVisualTuningState(getNearestEqualTemperamentNote(current)?.cents)
        return current
      }

      if (noteChanged) {
        visualFreqRef.current = frequency
        updateVisualTuningState(getNearestEqualTemperamentNote(frequency)?.cents)
        return frequency
      }

      const smoothing = VISUAL_SAME_NOTE_SMOOTHING
      const maxStep = VISUAL_MAX_STEP_CENTS
      const limitedCentsDelta = Math.max(-maxStep, Math.min(maxStep, centsDelta * smoothing))
      const next = current * 2 ** (limitedCentsDelta / 1200)
      visualFreqRef.current = next
      updateVisualTuningState(getNearestEqualTemperamentNote(next)?.cents)
      return next
    })

    setVisualDetected(true)
  }

  const handlePitch = useCallback(({ frequency, isDetected: detected }) => {
    const now = performance.now()

    if (!detected || !frequency) {
      samplesRef.current = samplesRef.current.filter((sample) => now - sample.time <= SAMPLE_WINDOW_MS)
      if (lastDetectedAtRef.current && now - lastDetectedAtRef.current <= DISPLAY_HOLD_MS) {
        setIsDetected(true)
        if (visualLastDetectedAtRef.current && now - visualLastDetectedAtRef.current <= VISUAL_DISPLAY_HOLD_MS) {
          setVisualDetected(true)
        }
        return
      }
      setDetectedFreq(null)
      setIsDetected(false)
      if (!visualLastDetectedAtRef.current || now - visualLastDetectedAtRef.current > VISUAL_DISPLAY_HOLD_MS) {
        setVisualFreq(null)
        setVisualDetected(false)
        updateVisualTuningState(null)
      }
      return
    }

    const previous = lastStableFreqRef.current
    const ratio = previous ? Math.max(frequency / previous, previous / frequency) : 1
    if (previous && ratio > MAX_JUMP_RATIO) {
      samplesRef.current = [{ frequency, time: now }]
    } else {
      samplesRef.current = [
        ...samplesRef.current.filter((sample) => now - sample.time <= SAMPLE_WINDOW_MS),
        { frequency, time: now },
      ].slice(-7)
    }

    const stableFrequency = median(samplesRef.current.map((sample) => sample.frequency))
    if (!stableFrequency) return

    const smoothedFrequency = previous
      ? previous * 0.62 + stableFrequency * 0.38
      : stableFrequency

    lastDetectedAtRef.current = now
    lastStableFreqRef.current = smoothedFrequency
    setDetectedFreq(smoothedFrequency)
    setIsDetected(true)
    updateVisualFrequency(smoothedFrequency, now)
  }, [])

  function resetDetection() {
    samplesRef.current = []
    lastDetectedAtRef.current = 0
    lastStableFreqRef.current = null
    visualFreqRef.current = null
    visualLastDetectedAtRef.current = 0
    visualCandidateMidiRef.current = { midi: null, frames: 0 }
    visualTuningStateRef.current = null
    visualTuningCandidateRef.current = { label: null, frames: 0 }
    setDetectedFreq(null)
    setIsDetected(false)
    setVisualFreq(null)
    setVisualDetected(false)
    setVisualTuningState(null)
    setNeedleCents(null)
  }

  function toggleMic() {
    setMicActive((current) => {
      const next = !current
      if (!next) resetDetection()
      return next
    })
  }

  async function playReference() {
    const ref = referenceAudioRef.current
    if (ref.timeout) {
      clearTimeout(ref.timeout)
      ref.timeout = null
    }
    if (ref.audioCtx) {
      await ref.audioCtx.close().catch(() => {})
      ref.audioCtx = null
    }

    const AudioContextClass = window.AudioContext || window.webkitAudioContext
    if (!AudioContextClass) return

    const audioCtx = new AudioContextClass({ latencyHint: 'interactive' })
    ref.audioCtx = audioCtx
    if (audioCtx.state === 'suspended') await audioCtx.resume()

    const now = audioCtx.currentTime
    const oscillator = audioCtx.createOscillator()
    const gain = audioCtx.createGain()
    oscillator.type = 'sine'
    oscillator.frequency.value = pitchClassToFrequency(referencePitchClass)
    gain.gain.setValueAtTime(0.0001, now)
    gain.gain.exponentialRampToValueAtTime(0.14, now + 0.04)
    gain.gain.setValueAtTime(0.14, now + REFERENCE_DURATION - 0.08)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + REFERENCE_DURATION)
    oscillator.connect(gain)
    gain.connect(audioCtx.destination)
    oscillator.start(now)
    oscillator.stop(now + REFERENCE_DURATION)

    ref.timeout = setTimeout(() => {
      ref.audioCtx?.close().catch(() => {})
      ref.audioCtx = null
      ref.timeout = null
    }, (REFERENCE_DURATION + 0.08) * 1000)
  }

  const helperText = detectorStatus === 'error'
    ? 'No se pudo acceder al microfono. Revisa los permisos del navegador.'
    : micActive && !visualDetected
      ? 'Escuchando: canta o toca una nota sostenida.'
      : !micActive
        ? 'Activa el microfono para comenzar.'
        : correctionText
  const needleTuningState = getNeedleTuningState(needleCents)

  return (
    <div className="sac-page tuner-page">
      <div className="sac-header">
        <button className="back-link" onClick={onBack}>Volver</button>
        <h1 className="sac-title">Afinador</h1>
        <p className="sac-subtitle">Afina tu voz o instrumento en tiempo real</p>
      </div>

      <div className="sac-container tuner-container">
        <section className="tuner-hero-panel">
          <div className="tuner-current-note">
            <span className="tuner-current-kicker">Nota detectada</span>
            <strong>{noteLabel || '--'}</strong>
            <span>{visualDetected && visualFreq ? `${Math.round(visualFreq)} Hz` : 'Sin senal'}</span>
          </div>

          <TunerDisplay
            detectedFrequency={visualFreq}
            isDetected={visualDetected}
            accidentalMode={accidentalMode}
            onVisualCents={handleVisualCents}
          />

          <div className="tuner-state-row">
            <span className={`tuner-state-pill ${needleTuningState?.className || ''}`}>
              {needleTuningState?.label || 'Esperando nota'}
            </span>
            <span className="tuner-cents-pill">
              {formatDisplayCents(needleCents)}
            </span>
          </div>
        </section>

        <PitchDetector active={micActive} onPitch={handlePitch} onStatus={setDetectorStatus} />

        <div className="tuner-control-panel">
          <div className="tuner-reference-row">
            <select
              value={referencePitchClass}
              onChange={(event) => setReferencePitchClass(Number(event.target.value))}
              aria-label="Nota de referencia"
            >
              {chromaticOptions.map((option) => (
                <option key={option.pitchClass} value={option.pitchClass}>
                  {option.label}
                </option>
              ))}
            </select>
            <button type="button" className="tuner-reference-btn" onClick={playReference}>
              ▶ Referencia
            </button>
          </div>

          <div className="tuner-accidental-toggle" aria-label="Preferencia de nombres de notas">
            <button
              type="button"
              className={accidentalMode === 'flats' ? 'is-active' : ''}
              onClick={() => setAccidentalMode('flats')}
            >
              Mostrar bemoles
            </button>
            <button
              type="button"
              className={accidentalMode === 'sharps' ? 'is-active' : ''}
              onClick={() => setAccidentalMode('sharps')}
            >
              Mostrar sostenidos
            </button>
          </div>
          <button
            className={`btn sac-mic-btn ${micActive ? 'sac-mic-btn-active' : 'btn-primary'}`}
            onClick={toggleMic}
          >
            {micActive ? 'Detener microfono' : 'Iniciar microfono'}
          </button>
          <p className={`tuner-helper${detectorStatus === 'error' ? ' tuner-helper-error' : ''}`}>
            {helperText}
          </p>
        </div>
      </div>
    </div>
  )
}
