import { useEffect, useMemo, useRef, useState } from 'react'
import * as Tone from 'tone'
import {
  RHYTHM_DURATIONS,
  RHYTHM_FAMILIES,
  RHYTHM_LEVELS,
  RHYTHM_METERS,
  compareRhythmAttempt,
  generateRhythmPattern,
  getMeterInfo,
  getTotalBeats,
  quantizeRhythmEvents,
} from '../utils/rhythmPatterns'
import { createMetronomeSounds } from '../utils/metronomeSounds'
import { startVoiceRhythmCapture, stopVoiceRhythmCapture } from '../utils/rhythmVoiceDetection'

const DEFAULT_BPM = 88
const BPM_MIN = 48
const BPM_MAX = 150
const DEFAULT_METRONOME_VOLUME = 78
const RHYTHM_QUANTIZATION_LABEL = 'Correccion pedagogica'
const NOTE_SEQUENCE = ['C4', 'E4', 'G4', 'A4', 'C5', 'G4', 'E4']
const AUDIO_SCHEDULE_AHEAD_SECONDS = 0.14
const RHYTHM_TIMING_OFFSETS_MS = {
  audioOutputOffsetMs: 0,
  tapInputOffsetMs: 0,
  pointerInputOffsetMs: 110,
  voiceInputOffsetMs: 25,
  visualOffsetMs: 0,
}

const STATUS_LABELS = {
  ready: 'listo',
  audio: 'cargando motor de audio...',
  listening: 'reproduciendo',
  preparing: 'escuchando',
  responding: 'respondiendo',
  finished: 'intento finalizado',
}

const VOICE_STATUS_LABELS = {
  off: 'Microfono apagado',
  preparing: 'Preparando microfono',
  listening: 'Escuchando respuesta',
  finished: 'Intento finalizado',
  error: 'Microfono no disponible',
}

const FIGURE_SHORT_LABELS = {
  whole: 'R',
  half: 'B',
  dottedHalf: 'B.',
  quarter: 'N',
  dottedQuarter: 'N.',
  eighth: 'C',
  dottedEighth: 'C.',
  sixteenth: 'S',
}

function PlayIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M8 5v14l11-7Z" />
    </svg>
  )
}

function StopIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M7 7h10v10H7z" />
    </svg>
  )
}

function NewPatternIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M4 7h10a4 4 0 0 1 0 8H8" />
      <path d="M8 11l-4 4 4 4" />
      <path d="M18 5v4" />
      <path d="M20 7h-4" />
    </svg>
  )
}

function PracticeIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M12 3v18" />
      <path d="M8 7h8" />
      <path d="M9 12h6" />
      <path d="M7 17h10" />
    </svg>
  )
}

function SelectField({ label, value, onChange, children, title }) {
  return (
    <label title={title}>
      <span>{label}</span>
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        {children}
      </select>
    </label>
  )
}

function getInputEventTime(event) {
  return typeof event?.timeStamp === 'number' && event.timeStamp > 0
    ? event.timeStamp
    : performance.now()
}

function Timeline({ pattern, revealed = false, activeBeat = null, eventResults = [], resultLabel = '', title = 'Linea de tiempo' }) {
  const info = getMeterInfo(pattern.meter)
  const measureBeats = info.measureBeats || 1
  const measureRows = Array.from({ length: pattern.measures }, (_, index) => {
    const start = index * measureBeats
    const end = start + measureBeats
    const pulseCount = Math.floor(measureBeats / info.countUnitBeats)
    return {
      index,
      start,
      end,
      pulseMarks: Array.from({ length: pulseCount + 1 }, (_, pulseIndex) => pulseIndex * info.countUnitBeats),
      events: pattern.events.filter((event) => event.start < end - 0.0001 && event.end > start + 0.0001),
    }
  })
  function getEventLabel(event) {
    if (!revealed) return event.type === 'rest' ? 'sil' : FIGURE_SHORT_LABELS[event.figure] || 'tap'
    const figure = FIGURE_SHORT_LABELS[event.figure] || event.figure
    return event.type === 'rest' ? `sil ${figure}` : figure
  }

  function getEventClass(event) {
    if (resultLabel === 'Correcto' && event.type === 'note') return 'is-correct'
    const result = eventResults.find((item) => item.eventId === event.id)
    if (!result) return ''
    return result.status === 'correct' ? 'is-correct' : 'needs-work'
  }

  return (
    <section className="rhythm-timeline-panel" aria-label={title}>
      <div className="rhythm-timeline-head">
        <p className="rhythm-kicker">{title}</p>
        <span>{pattern.measures} compas{pattern.measures > 1 ? 'es' : ''} · {pattern.meter}</span>
      </div>
      <div className="rhythm-measure-stack">
        {measureRows.map((measure) => {
          const activeInMeasure = activeBeat !== null && activeBeat >= measure.start && activeBeat <= measure.end
          return (
            <div className="rhythm-measure-row" key={`measure-row-${measure.index}`}>
              <span className="rhythm-measure-number">{measure.index + 1}</span>
              <div className="rhythm-timeline">
                {measure.pulseMarks.map((beat) => (
                  <span
                    key={`pulse-line-${measure.index}-${beat}`}
                    className="rhythm-pulse-line"
                    style={{ left: `${Math.min(100, (beat / measureBeats) * 100)}%` }}
                  />
                ))}
                <span className="rhythm-measure-line" style={{ left: 0 }}>
                  <em>{measure.index + 1}</em>
                </span>
                <span className="rhythm-measure-line rhythm-measure-line-end" style={{ left: '100%' }} />
                {activeInMeasure && (
                  <span className="rhythm-playhead" style={{ left: `${Math.min(100, Math.max(0, ((activeBeat - measure.start) / measureBeats) * 100))}%` }} />
                )}
                {measure.events.map((event) => {
                  const localStart = Math.max(0, event.start - measure.start)
                  const localEnd = Math.min(measureBeats, event.end - measure.start)
                  return (
                    <div
                      key={event.id}
                      className={`rhythm-event rhythm-event-${event.type} ${getEventClass(event)}`.trim()}
                      style={{
                        left: `${(localStart / measureBeats) * 100}%`,
                        width: `${Math.max(4, ((localEnd - localStart) / measureBeats) * 100)}%`,
                      }}
                      title={`${event.label}: ${event.duration} beat(s)`}
                    >
                      <strong>{getEventLabel(event)}</strong>
                    </div>
                  )
                })}
              </div>
            </div>
          )
        })}
      </div>
    </section>
  )
}

function DiagnosticTimeline({ pattern, layers }) {
  const total = pattern.totalBeats || 1
  return (
    <div className="rhythm-diagnostic-timeline">
      {layers.map((layer) => (
        <div className="rhythm-diagnostic-track" key={layer.id}>
          <span className="rhythm-diagnostic-track-label">
            <i style={{ background: layer.color }} />
            {layer.label}
          </span>
          <div className="rhythm-diagnostic-track-line">
            {layer.events.map((event, index) => {
              const start = Math.max(0, Math.min(total, event.start))
              const end = Math.max(start + 0.035, Math.min(total, event.end ?? start + 0.05))
              return (
                <span
                  key={`${layer.id}-${event.id || index}`}
                  className="rhythm-diagnostic-hit"
                  style={{
                    left: `${(start / total) * 100}%`,
                    width: `${Math.max(1.2, ((end - start) / total) * 100)}%`,
                    background: layer.color,
                  }}
                  title={`${layer.label}: ${Math.round(start * 1000) / 1000} beat`}
                />
              )
            })}
          </div>
        </div>
      ))}
    </div>
  )
}

export default function RhythmTrainer({ onBack }) {
  const [meter, setMeter] = useState('4/4')
  const [selectedFamilies, setSelectedFamilies] = useState(['quarter', 'eighth'])
  const [includeRests, setIncludeRests] = useState(true)
  const [level, setLevel] = useState('basic')
  const [measures, setMeasures] = useState(1)
  const [bpm, setBpm] = useState(DEFAULT_BPM)
  const [bpmInput, setBpmInput] = useState(String(DEFAULT_BPM))
  const [metronomeVolume, setMetronomeVolume] = useState(DEFAULT_METRONOME_VOLUME)
  const [loopPlayback, setLoopPlayback] = useState(false)
  const responseMode = 'tap'
  const [diagnosticEnabled, setDiagnosticEnabled] = useState(false)
  const [diagnosticCopyLabel, setDiagnosticCopyLabel] = useState('Copiar diagnostico')
  const [pattern, setPattern] = useState(() => generateRhythmPattern({ meter: '4/4', families: ['quarter', 'eighth'], includeRests: true, level: 'basic', measures: 1 }))
  const [configOpen, setConfigOpen] = useState(false)
  const [answerVisible, setAnswerVisible] = useState(false)
  const [status, setStatus] = useState('ready')
  const [audioReady, setAudioReady] = useState(false)
  const [attempt, setAttempt] = useState([])
  const [feedback, setFeedback] = useState(null)
  const [activeBeat, setActiveBeat] = useState(null)
  const [currentPulse, setCurrentPulse] = useState(null)
  const [isPressing, setIsPressing] = useState(false)
  const [voiceLevel, setVoiceLevel] = useState(0)
  const [voiceActive, setVoiceActive] = useState(false)
  const [voiceStatus, setVoiceStatus] = useState('off')
  const [voiceError, setVoiceError] = useState('')
  const synthRef = useRef(null)
  const countRef = useRef(null)
  const timersRef = useRef([])
  const voiceCaptureRef = useRef(null)
  const audioStartPromiseRef = useRef(null)
  const responseStartRef = useRef(0)
  const responseAudioStartTimeRef = useRef(0)
  const timingOriginRef = useRef({ perfMs: 0, audioSec: 0 })
  const pressStartRef = useRef(null)
  const pressRawStartRef = useRef(null)
  const pressInputSourceRef = useRef('keyboard')
  const attemptRef = useRef([])
  const rawAttemptRef = useRef([])
  const attemptPatternRef = useRef(null)
  const attemptIdRef = useRef(0)
  const playbackTokenRef = useRef(0)
  const statusRef = useRef(status)
  const isPressingRef = useRef(isPressing)

  const totalSeconds = useMemo(() => (getTotalBeats(meter, measures) * 60) / bpm, [meter, measures, bpm])
  const statusLabel = STATUS_LABELS[status] || STATUS_LABELS.ready
  const inputInstruction = responseMode === 'voice'
    ? status === 'responding'
      ? 'Responde vocalizando el ritmo con ta, pa, tum o cualquier silaba corta.'
      : 'Al iniciar, el microfono escuchara solo actividad sonora durante tu respuesta.'
    : status === 'responding'
    ? 'Manten presionada la barra espaciadora segun la duracion de cada figura.'
    : 'Desktop: manten presionada la barra espaciadora. Mobile: manten presionado el TAP.'
  const meterInfo = getMeterInfo(meter)
  const availableFamilies = level === 'basic'
    ? selectedFamilies.filter((item) => item !== 'sixteenth')
    : selectedFamilies
  const familySummary = availableFamilies.includes('mixed')
    ? 'mixto'
    : availableFamilies.map((id) => RHYTHM_FAMILIES.find((item) => item.id === id)?.label || id).join(', ')
  const playButtonLabel = status === 'audio'
    ? 'Cargando motor de audio'
    : audioReady
      ? 'Reproducir'
      : 'Comenzar'

  function getPatternFamilySummary(targetPattern = pattern) {
    const families = Array.isArray(targetPattern.families) && targetPattern.families.length
      ? targetPattern.families
      : [targetPattern.family || 'mixed']
    const safeFamilies = targetPattern.level === 'basic'
      ? families.filter((item) => item !== 'sixteenth')
      : families
    return safeFamilies.includes('mixed')
      ? 'mixto'
      : safeFamilies.map((id) => RHYTHM_FAMILIES.find((item) => item.id === id)?.label || id).join(', ')
  }

  useEffect(() => {
    statusRef.current = status
  }, [status])

  useEffect(() => {
    isPressingRef.current = isPressing
  }, [isPressing])

  useEffect(() => {
    synthRef.current = new Tone.PolySynth(Tone.Synth, {
      oscillator: { type: 'triangle8' },
      envelope: { attack: 0.01, decay: 0.08, sustain: 0.48, release: 0.18 },
      volume: -11,
    }).toDestination()
    countRef.current = createMetronomeSounds({ volume: DEFAULT_METRONOME_VOLUME / 100, sound: 'classic' })

    return () => {
      resetRhythmTransport()
      clearTimers()
      stopVoiceCapture()
      synthRef.current?.dispose()
      countRef.current?.dispose()
    }
  }, [])

  useEffect(() => {
    if (countRef.current) {
      countRef.current.setVolume(metronomeVolume / 100)
    }
  }, [metronomeVolume])

  useEffect(() => {
    if (level !== 'basic' || !selectedFamilies.includes('sixteenth')) return
    setSelectedFamilies((current) => {
      const next = current.filter((item) => item !== 'sixteenth')
      return next.length ? next : ['quarter']
    })
  }, [level, selectedFamilies])

  useEffect(() => {
    function handleKeyDown(event) {
      if (responseMode !== 'tap' || event.code !== 'Space' || event.repeat || statusRef.current !== 'responding') return
      const inputTime = getInputEventTime(event)
      event.preventDefault()
      startTapGesture(inputTime)
    }

    function handleKeyUp(event) {
      if (responseMode !== 'tap' || event.code !== 'Space' || statusRef.current !== 'responding') return
      const inputTime = getInputEventTime(event)
      event.preventDefault()
      endTapGesture(inputTime)
    }

    window.addEventListener('keydown', handleKeyDown, true)
    window.addEventListener('keyup', handleKeyUp, true)
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true)
      window.removeEventListener('keyup', handleKeyUp, true)
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bpm, pattern.totalBeats, responseMode])

  useEffect(() => {
    makePattern({ nextMeter: meter, nextFamilies: selectedFamilies, nextIncludeRests: includeRests, nextLevel: level, nextMeasures: measures })
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [meter, selectedFamilies, includeRests, level, measures])

  function clearTimers() {
    timersRef.current.forEach((timer) => window.clearTimeout(timer))
    timersRef.current = []
  }

  function resetRhythmTransport() {
    Tone.Transport.stop()
    Tone.Transport.cancel()
  }

  function beginAudioClock() {
    timingOriginRef.current = {
      perfMs: performance.now(),
      audioSec: Tone.now(),
    }
    return timingOriginRef.current.audioSec + AUDIO_SCHEDULE_AHEAD_SECONDS
  }

  function getAudioOutputOffsetMs() {
    const rawContext = Tone.getContext?.()?.rawContext
    const detectedOutputLatencyMs = typeof rawContext?.outputLatency === 'number'
      ? rawContext.outputLatency * 1000
      : typeof rawContext?.baseLatency === 'number'
        ? rawContext.baseLatency * 1000
        : 0
    return detectedOutputLatencyMs + RHYTHM_TIMING_OFFSETS_MS.audioOutputOffsetMs
  }

  function isAudioContextRunning() {
    const rawContext = Tone.getContext?.()?.rawContext
    return !rawContext || rawContext.state === 'running'
  }

  function performanceTimeToAudioTime(timeMs) {
    const origin = timingOriginRef.current
    if (!origin.perfMs || !origin.audioSec) return Tone.now()
    return origin.audioSec + (timeMs - origin.perfMs) / 1000
  }

  function audioTimeToPerformanceTime(audioSec) {
    const origin = timingOriginRef.current
    if (!origin.perfMs || !origin.audioSec) return performance.now()
    return origin.perfMs + (audioSec - origin.audioSec) * 1000
  }

  function scheduleTimerAtAudioTime(audioSec, callback) {
    const delayMs = Math.max(0, audioTimeToPerformanceTime(audioSec) - performance.now())
    const timer = window.setTimeout(callback, delayMs)
    timersRef.current.push(timer)
    return timer
  }

  function getAttemptPattern() {
    return attemptPatternRef.current || pattern
  }

  function applyAttemptQuantization(rawEvents) {
    return quantizeRhythmEvents({
      pattern: getAttemptPattern(),
      events: rawEvents,
      bpm,
    })
  }

  function setRawAttemptEvents(rawEvents) {
    const quantizedEvents = applyAttemptQuantization(rawEvents)
    rawAttemptRef.current = rawEvents
    attemptRef.current = quantizedEvents
    setAttempt(quantizedEvents)
    return quantizedEvents
  }

  function stopVoiceCapture() {
    const voiceEvents = stopVoiceRhythmCapture(voiceCaptureRef.current)
    voiceCaptureRef.current = null
    setVoiceLevel(0)
    setVoiceActive(false)
    return voiceEvents
  }

  function stopPlayback() {
    playbackTokenRef.current += 1
    clearTimers()
    resetRhythmTransport()
    stopVoiceCapture()
    setStatus('ready')
    statusRef.current = 'ready'
    setActiveBeat(null)
    setCurrentPulse(null)
    isPressingRef.current = false
    setIsPressing(false)
    pressStartRef.current = null
    pressRawStartRef.current = null
    pressInputSourceRef.current = 'keyboard'
    setVoiceStatus('off')
  }

  async function prepareAudio() {
    if (audioReady && isAudioContextRunning()) return
    const previousStatus = statusRef.current
    setStatus('audio')
    statusRef.current = 'audio'
    await primeAudio()
    if (statusRef.current === 'audio') {
      setStatus(previousStatus === 'audio' ? 'ready' : previousStatus)
      statusRef.current = previousStatus === 'audio' ? 'ready' : previousStatus
    }
  }

  async function primeAudio() {
    if (audioReady && isAudioContextRunning()) return
    if (!audioStartPromiseRef.current) {
      audioStartPromiseRef.current = Tone.start().then(() => {
        const warmTime = Tone.now() + 0.02
        synthRef.current?.triggerAttackRelease('C4', 0.02, warmTime, 0.001)
      }).catch((error) => {
        audioStartPromiseRef.current = null
        throw error
      }).finally(() => {
        audioStartPromiseRef.current = null
      })
    }
    await audioStartPromiseRef.current
    setAudioReady(true)
  }

  async function ensureAudioReadyForAction() {
    if (audioReady && isAudioContextRunning()) return true
    await prepareAudio()
    return false
  }

  function makePattern({
    nextMeter = meter,
    nextFamilies = selectedFamilies,
    nextIncludeRests = includeRests,
    nextLevel = level,
    nextMeasures = measures,
  } = {}) {
    playbackTokenRef.current += 1
    clearTimers()
    resetRhythmTransport()
    stopVoiceCapture()
    const safeFamilies = nextLevel === 'basic'
      ? nextFamilies.filter((item) => item !== 'sixteenth')
      : nextFamilies
    const nextPattern = generateRhythmPattern({
      meter: nextMeter,
      families: safeFamilies.length ? safeFamilies : ['quarter'],
      includeRests: nextIncludeRests,
      level: nextLevel,
      measures: Number(nextMeasures),
    })
    setPattern(nextPattern)
    attemptPatternRef.current = nextPattern
    setAnswerVisible(false)
    setAttempt([])
    attemptRef.current = []
    rawAttemptRef.current = []
    attemptIdRef.current = 0
    responseAudioStartTimeRef.current = 0
    setFeedback(null)
    setActiveBeat(null)
    setCurrentPulse(null)
    isPressingRef.current = false
    setIsPressing(false)
    pressStartRef.current = null
    pressRawStartRef.current = null
    pressInputSourceRef.current = 'keyboard'
    setVoiceStatus('off')
    setVoiceError('')
    setStatus('ready')
    statusRef.current = 'ready'
  }

  function scheduleMetronome({ totalBeats, transportOffsetSeconds = 0, token }) {
    const info = getMeterInfo(meter)
    const beatSeconds = 60 / bpm
    const pulseSeconds = info.countUnitBeats * beatSeconds
    const totalPulses = Math.ceil(totalBeats / info.countUnitBeats)

    for (let pulse = 0; pulse < totalPulses; pulse += 1) {
      const pulseInMeasure = pulse % info.beatsPerMeasure
      const transportTime = transportOffsetSeconds + pulse * pulseSeconds
      const isDownbeat = pulseInMeasure === 0
      Tone.Transport.schedule((time) => {
        if (playbackTokenRef.current !== token) return
        if (isDownbeat) {
          countRef.current?.playStrong(time)
        } else {
          countRef.current?.playWeak(time)
        }
        Tone.Draw.schedule(() => {
          if (playbackTokenRef.current !== token) return
          setCurrentPulse(pulseInMeasure)
        }, time + RHYTHM_TIMING_OFFSETS_MS.visualOffsetMs / 1000)
      }, transportTime)
    }
  }

  function schedulePlaybackCycle({ includeLeadIn, leadInBeats, beatSeconds, token }) {
    const metronomeBeats = includeLeadIn ? leadInBeats + pattern.totalBeats : pattern.totalBeats
    const patternStartOffsetSeconds = (includeLeadIn ? leadInBeats : 0) * beatSeconds
    scheduleMetronome({ totalBeats: metronomeBeats, token })
    scheduleExercisePlayhead({ transportOffsetSeconds: patternStartOffsetSeconds, token })
    schedulePatternNotes({ transportOffsetSeconds: patternStartOffsetSeconds, token })
  }

  function scheduleExercisePlayhead({ transportOffsetSeconds = 0, token }) {
    const info = getMeterInfo(meter)
    const beatSeconds = 60 / bpm
    const pulseBeats = info.countUnitBeats
    const totalPulses = Math.ceil(pattern.totalBeats / pulseBeats)

    for (let pulse = 0; pulse <= totalPulses; pulse += 1) {
      const beat = Math.min(pattern.totalBeats, pulse * pulseBeats)
      const transportTime = transportOffsetSeconds + beat * beatSeconds
      Tone.Transport.schedule((time) => {
        if (playbackTokenRef.current !== token) return
        Tone.Draw.schedule(() => {
          if (playbackTokenRef.current !== token) return
          setActiveBeat(beat)
        }, time + RHYTHM_TIMING_OFFSETS_MS.visualOffsetMs / 1000)
      }, transportTime)
    }
  }

  function schedulePatternNotes({ transportOffsetSeconds = 0, token }) {
    const beatSeconds = 60 / bpm

    pattern.events.forEach((event, index) => {
      const duration = Math.max(0.08, event.duration * beatSeconds * 0.86)
      const transportTime = transportOffsetSeconds + event.start * beatSeconds
      Tone.Transport.schedule((time) => {
        if (playbackTokenRef.current !== token) return
        if (event.type === 'note') {
          synthRef.current?.triggerAttackRelease(NOTE_SEQUENCE[index % NOTE_SEQUENCE.length], duration, time, 0.74)
        }
      }, transportTime)
    })
  }

  async function playPattern() {
    const canPlay = await ensureAudioReadyForAction()
    if (!canPlay) return
    clearTimers()
    resetRhythmTransport()
    const token = playbackTokenRef.current + 1
    playbackTokenRef.current = token
    setStatus('listening')
    statusRef.current = 'listening'
    setActiveBeat(null)
    setCurrentPulse(null)
    const info = getMeterInfo(meter)
    const beatSeconds = 60 / bpm
    const leadInBeats = info.beatsPerMeasure * info.countUnitBeats

    function runCycle(includeLeadIn = false) {
      if (playbackTokenRef.current !== token) return
      resetRhythmTransport()
      const transportAudioStartTime = beginAudioClock()
      schedulePlaybackCycle({ includeLeadIn, leadInBeats, beatSeconds, token })
      Tone.Transport.start(transportAudioStartTime, 0)
      const cycleDurationMs = (includeLeadIn ? leadInBeats + pattern.totalBeats : pattern.totalBeats) * beatSeconds * 1000
      scheduleTimerAtAudioTime(transportAudioStartTime + cycleDurationMs / 1000 + (loopPlayback ? 0 : 0.18), () => {
        if (playbackTokenRef.current !== token) return
        if (loopPlayback && statusRef.current === 'listening') {
          runCycle(false)
          return
        }
        setStatus('ready')
        statusRef.current = 'ready'
        setActiveBeat(null)
        setCurrentPulse(null)
        resetRhythmTransport()
      })
    }

    runCycle(true)
  }

  async function startResponse() {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur()
    }
    const canStart = await ensureAudioReadyForAction()
    if (!canStart) return
    clearTimers()
    resetRhythmTransport()
    const token = playbackTokenRef.current + 1
    playbackTokenRef.current = token
    stopVoiceCapture()
    attemptPatternRef.current = pattern
    setAttempt([])
    attemptRef.current = []
    rawAttemptRef.current = []
    attemptIdRef.current = 0
    setFeedback(null)
    setAnswerVisible(false)
    setIsPressing(false)
    responseStartRef.current = 0
    responseAudioStartTimeRef.current = 0
    setVoiceLevel(0)
    setVoiceActive(false)
    setVoiceError('')
    setStatus('preparing')
    statusRef.current = 'preparing'
    setActiveBeat(null)
    setCurrentPulse(null)

    const info = getMeterInfo(meter)
    const beatSeconds = 60 / bpm
    const leadInBeats = info.beatsPerMeasure * info.countUnitBeats
    const leadInSeconds = leadInBeats * beatSeconds

    if (responseMode === 'voice') {
      setVoiceStatus('preparing')
      try {
        voiceCaptureRef.current = await startVoiceRhythmCapture({
          responseStartMs: () => responseStartRef.current || Number.POSITIVE_INFINITY,
          getRelativeBeat: (timeMs) => getRelativeBeat(timeMs, 'voice'),
          getRawRelativeBeat: (timeMs) => getRawRelativeBeat(timeMs),
          bpm,
          totalBeats: pattern.totalBeats,
          onUpdate: (voiceEvents) => {
            setRawAttemptEvents(voiceEvents)
          },
          onLevel: ({ level, active }) => {
            setVoiceLevel(level)
            setVoiceActive(active)
          },
          onError: () => {
            setVoiceError('No se pudo acceder al microfono. Revisa permisos o usa modo TAP.')
            setVoiceStatus('error')
          },
        })
      } catch (error) {
        setVoiceError('No se pudo acceder al microfono. Revisa permisos o usa modo TAP.')
        setVoiceStatus('error')
        setStatus('ready')
        statusRef.current = 'ready'
        return
      }
    } else {
      setVoiceStatus('off')
    }

    const transportAudioStartTime = beginAudioClock()
    responseAudioStartTimeRef.current = transportAudioStartTime + leadInSeconds
    scheduleMetronome({ totalBeats: leadInBeats + pattern.totalBeats, token })
    scheduleExercisePlayhead({ transportOffsetSeconds: leadInSeconds, token })
    Tone.Transport.start(transportAudioStartTime, 0)

    scheduleTimerAtAudioTime(responseAudioStartTimeRef.current + RHYTHM_TIMING_OFFSETS_MS.visualOffsetMs / 1000, () => {
      if (playbackTokenRef.current !== token) return
      responseStartRef.current = audioTimeToPerformanceTime(responseAudioStartTimeRef.current + getAudioOutputOffsetMs() / 1000)
      setStatus('responding')
      statusRef.current = 'responding'
      if (responseMode === 'voice') setVoiceStatus('listening')
      setActiveBeat(0)
    })

    scheduleTimerAtAudioTime(responseAudioStartTimeRef.current + totalSeconds + 0.12, () => {
      if (playbackTokenRef.current !== token) return
      finishResponse()
    })
  }

  function finishResponse() {
    const activeAttemptPattern = getAttemptPattern()
    if (responseMode === 'voice') {
      const voiceEvents = stopVoiceCapture()
      setRawAttemptEvents(voiceEvents)
      setVoiceStatus('finished')
    } else if (pressStartRef.current !== null) {
      const end = activeAttemptPattern.totalBeats
      const heldTap = {
        id: `tap-${attemptIdRef.current}`,
        source: pressInputSourceRef.current || 'keyboard',
        start: pressStartRef.current,
        end,
        duration: Math.max(0.05, end - pressStartRef.current),
        rawStart: pressRawStartRef.current ?? pressStartRef.current,
        rawEnd: activeAttemptPattern.totalBeats,
      }
      attemptIdRef.current += 1
      setRawAttemptEvents([...rawAttemptRef.current, heldTap])
    }
    setStatus('finished')
    statusRef.current = 'finished'
    isPressingRef.current = false
    setIsPressing(false)
    setActiveBeat(null)
    setCurrentPulse(null)
    pressStartRef.current = null
    pressRawStartRef.current = null
    pressInputSourceRef.current = 'keyboard'
    resetRhythmTransport()
    logRhythmTimingDiagnostics()
    const result = compareRhythmAttempt({ pattern: activeAttemptPattern, attempt: attemptRef.current, bpm })
    setFeedback(result)
    setAnswerVisible(true)
  }

  function getInputOffsetMs(mode, source = 'keyboard') {
    return mode === 'voice'
      ? RHYTHM_TIMING_OFFSETS_MS.voiceInputOffsetMs
      : RHYTHM_TIMING_OFFSETS_MS.tapInputOffsetMs + (source === 'pointer' ? RHYTHM_TIMING_OFFSETS_MS.pointerInputOffsetMs : 0)
  }

  function getRelativeBeat(timeMs, mode = 'tap', source = 'keyboard') {
    const inputAudioTime = performanceTimeToAudioTime(timeMs)
    const responseAudioTime = responseAudioStartTimeRef.current
      + (getAudioOutputOffsetMs() + getInputOffsetMs(mode, source)) / 1000
    return ((inputAudioTime - responseAudioTime) / (60 / bpm))
  }

  function getRawRelativeBeat(timeMs) {
    const inputAudioTime = performanceTimeToAudioTime(timeMs)
    return ((inputAudioTime - responseAudioStartTimeRef.current) / (60 / bpm))
  }

  function getNearestDeltas(expectedOnsets, userOnsets) {
    const remaining = [...userOnsets]
    return expectedOnsets.map((expected) => {
      if (!remaining.length) return null
      let bestIndex = 0
      let bestDistance = Math.abs(remaining[0] - expected)
      for (let index = 1; index < remaining.length; index += 1) {
        const distance = Math.abs(remaining[index] - expected)
        if (distance < bestDistance) {
          bestDistance = distance
          bestIndex = index
        }
      }
      const [match] = remaining.splice(bestIndex, 1)
      return Math.round((match - expected) * 1000) / 1000
    })
  }

  function roundMs(value) {
    return typeof value === 'number' && Number.isFinite(value)
      ? Math.round(value)
      : null
  }

  function getExpectedDiagnosticEvents() {
    return getAttemptPattern().events
      .filter((event) => event.type === 'note')
      .map((event, index) => ({
        ...event,
        diagnosticIndex: index,
      }))
  }

  function getDiagnosticAttemptEvents() {
    return rawAttemptRef.current.map((rawEvent, index) => {
      const quantizedEvent = attemptRef.current[index]
      return {
        id: rawEvent.id || `attempt-${index}`,
        index,
        source: rawEvent.source || 'unknown',
        rawStart: rawEvent.rawStart ?? rawEvent.start,
        rawEnd: rawEvent.rawEnd ?? rawEvent.end,
        compensatedStart: rawEvent.start,
        compensatedEnd: rawEvent.end,
        quantizedStart: quantizedEvent?.start ?? rawEvent.start,
        quantizedEnd: quantizedEvent?.end ?? rawEvent.end,
        expectedEventId: quantizedEvent?.expectedEventId || null,
        expectedIndex: quantizedEvent?.expectedIndex ?? null,
        expectedStart: quantizedEvent?.expectedStart ?? null,
        matchingStatus: quantizedEvent?.matchingStatus || 'unmatched',
        correctedTowardExpected: Boolean(quantizedEvent?.correctedTowardExpected),
        quantizationReason: quantizedEvent?.quantizationReason || 'none',
      }
    })
  }

  function buildDiagnosticRows() {
    const beatMs = 60000 / bpm
    const expected = getExpectedDiagnosticEvents()
    const attempts = getDiagnosticAttemptEvents()
    const rows = expected.map((event, expectedIndex) => {
      const matched = attempts.find((attemptEvent) => attemptEvent.expectedIndex === expectedIndex) || null

      return {
        index: expectedIndex + 1,
        expectedEventId: event.id,
        inputIndex: matched ? matched.index + 1 : null,
        expectedMs: roundMs(event.start * beatMs),
        rawMs: matched ? roundMs(matched.rawStart * beatMs) : null,
        compensatedMs: matched ? roundMs(matched.compensatedStart * beatMs) : null,
        quantizedMs: matched ? roundMs(matched.quantizedStart * beatMs) : null,
        deltaRawMs: matched ? roundMs((matched.rawStart - event.start) * beatMs) : null,
        deltaQuantizedMs: matched ? roundMs((matched.quantizedStart - event.start) * beatMs) : null,
        assignedExpected: matched?.expectedEventId || '--',
        correctedTowardExpected: matched ? matched.correctedTowardExpected : false,
        quantizationReason: matched?.quantizationReason || 'missing',
        source: matched?.source || '--',
        status: matched ? 'matched' : 'missing',
      }
    })

    attempts.forEach((attemptEvent, attemptIndex) => {
      if (attemptEvent.expectedIndex !== null) return
      rows.push({
        index: `extra ${attemptIndex + 1}`,
        expectedEventId: null,
        inputIndex: attemptIndex + 1,
        expectedMs: null,
        rawMs: roundMs(attemptEvent.rawStart * beatMs),
        compensatedMs: roundMs(attemptEvent.compensatedStart * beatMs),
        quantizedMs: roundMs(attemptEvent.quantizedStart * beatMs),
        deltaRawMs: null,
        deltaQuantizedMs: null,
        assignedExpected: '--',
        correctedTowardExpected: false,
        quantizationReason: attemptEvent.quantizationReason || 'extra',
        source: attemptEvent.source,
        status: 'extra',
      })
    })

    return rows
  }

  function getDiagnosticLayers() {
    const expectedEvents = getExpectedDiagnosticEvents()
    const attempts = getDiagnosticAttemptEvents()
    return [
      {
        id: 'expected',
        label: 'Patron esperado',
        color: 'rgba(52, 211, 153, 0.95)',
        events: expectedEvents.map((event) => ({ ...event, end: event.start + Math.max(0.05, event.duration) })),
      },
      {
        id: 'raw',
        label: 'Input crudo',
        color: 'rgba(248, 113, 113, 0.95)',
        events: attempts.map((event) => ({ id: event.id, start: event.rawStart, end: event.rawEnd })),
      },
      {
        id: 'compensated',
        label: 'Input compensado',
        color: 'rgba(96, 165, 250, 0.95)',
        events: attempts.map((event) => ({ id: event.id, start: event.compensatedStart, end: event.compensatedEnd })),
      },
      {
        id: 'quantized',
        label: 'Input cuantizado',
        color: 'rgba(251, 191, 36, 0.96)',
        events: attempts.map((event) => ({ id: event.id, start: event.quantizedStart, end: event.quantizedEnd })),
      },
    ]
  }

  function buildDiagnosticPayload(result = feedback) {
    const diagnosticPattern = getAttemptPattern()
    const expectedEvents = getExpectedDiagnosticEvents()
    const attempts = getDiagnosticAttemptEvents()
    return {
      bpm,
      meter: diagnosticPattern.meter,
      family: getPatternFamilySummary(diagnosticPattern),
      level: diagnosticPattern.level,
      duration: diagnosticPattern.measures,
      patternId: diagnosticPattern.id,
      inputMode: responseMode,
      quantization: RHYTHM_QUANTIZATION_LABEL,
      offsetsMs: {
        ...RHYTHM_TIMING_OFFSETS_MS,
        audioOutputOffsetMs: getAudioOutputOffsetMs(),
      },
      responseAudioStartTime: responseAudioStartTimeRef.current,
      expectedEvents,
      rawEvents: attempts.map((event) => ({
        id: event.id,
        source: event.source,
        start: event.rawStart,
        end: event.rawEnd,
      })),
      compensatedEvents: attempts.map((event) => ({
        id: event.id,
        source: event.source,
        start: event.compensatedStart,
        end: event.compensatedEnd,
      })),
      quantizedEvents: attempts.map((event) => ({
        id: event.id,
        source: event.source,
        start: event.quantizedStart,
        end: event.quantizedEnd,
        expectedEventId: event.expectedEventId,
        expectedIndex: event.expectedIndex,
        correctedTowardExpected: event.correctedTowardExpected,
        quantizationReason: event.quantizationReason,
      })),
      rows: buildDiagnosticRows(),
      result,
    }
  }

  async function copyDiagnostic() {
    const payload = buildDiagnosticPayload()
    const text = JSON.stringify(payload, null, 2)
    try {
      await navigator.clipboard.writeText(text)
      setDiagnosticCopyLabel('Copiado')
      window.setTimeout(() => setDiagnosticCopyLabel('Copiar diagnostico'), 1200)
    } catch (error) {
      console.warn('No se pudo copiar el diagnostico', error)
      setDiagnosticCopyLabel('No copiado')
      window.setTimeout(() => setDiagnosticCopyLabel('Copiar diagnostico'), 1200)
    }
  }

  function logRhythmTimingDiagnostics() {
    if (typeof import.meta === 'undefined' || !import.meta.env?.DEV) return
    const diagnosticPattern = getAttemptPattern()
    const expectedOnsets = diagnosticPattern.events.filter((event) => event.type === 'note').map((event) => event.start)
    const rawUserOnsets = rawAttemptRef.current.map((tap) => tap.rawStart ?? tap.start)
    const compensatedUserOnsets = rawAttemptRef.current.map((tap) => tap.start)
    const quantizedUserOnsets = attemptRef.current.map((tap) => tap.start)
    const diagnostic = {
      responseAudioStartTime: responseAudioStartTimeRef.current,
      patternId: diagnosticPattern.id,
      audioOutputOffsetMs: getAudioOutputOffsetMs(),
      tapInputOffsetMs: RHYTHM_TIMING_OFFSETS_MS.tapInputOffsetMs,
      voiceInputOffsetMs: RHYTHM_TIMING_OFFSETS_MS.voiceInputOffsetMs,
      visualOffsetMs: RHYTHM_TIMING_OFFSETS_MS.visualOffsetMs,
      quantization: RHYTHM_QUANTIZATION_LABEL,
      matching: buildDiagnosticRows().map((row) => ({
        expected: row.expectedEventId,
        input: row.inputIndex,
        assignedExpected: row.assignedExpected,
        correctedTowardExpected: row.correctedTowardExpected,
        reason: row.quantizationReason,
      })),
      inputMode: responseMode,
      inputSources: rawAttemptRef.current.map((tap) => tap.source || 'unknown'),
      expectedOnsets,
      rawUserOnsets,
      compensatedUserOnsets,
      quantizedUserOnsets,
      deltasBefore: getNearestDeltas(expectedOnsets, rawUserOnsets),
      deltasAfter: getNearestDeltas(expectedOnsets, quantizedUserOnsets),
    }
    console.debug('RhythmTrainer timing', diagnostic)
    console.table([diagnostic])
    console.table(buildDiagnosticRows())
  }

  function startTapGesture(timeMs = performance.now(), source = 'keyboard') {
    if (statusRef.current !== 'responding' || isPressingRef.current) return
    const start = Math.max(0, getRelativeBeat(timeMs, 'tap', source))
    const rawStart = Math.max(0, getRawRelativeBeat(timeMs))
    pressStartRef.current = start
    pressRawStartRef.current = rawStart
    pressInputSourceRef.current = source
    isPressingRef.current = true
    setIsPressing(true)
  }

  function endTapGesture(timeMs = performance.now(), source = pressInputSourceRef.current) {
    if (statusRef.current !== 'responding' || !isPressingRef.current || pressStartRef.current === null) return
    const inputSource = source || pressInputSourceRef.current || 'keyboard'
    const end = Math.min(pattern.totalBeats, Math.max(pressStartRef.current + 0.05, getRelativeBeat(timeMs, 'tap', inputSource)))
    const rawStart = pressRawStartRef.current ?? Math.max(0, getRawRelativeBeat(timeMs) - (end - pressStartRef.current))
    const rawEnd = Math.min(pattern.totalBeats, Math.max(rawStart + 0.05, getRawRelativeBeat(timeMs)))
    const nextTap = {
      id: `tap-${attemptIdRef.current}`,
      source: inputSource,
      start: pressStartRef.current,
      end,
      duration: end - pressStartRef.current,
      rawStart,
      rawEnd,
    }
    attemptIdRef.current += 1
    setRawAttemptEvents([...rawAttemptRef.current, nextTap])
    isPressingRef.current = false
    setIsPressing(false)
    pressStartRef.current = null
    pressRawStartRef.current = null
    pressInputSourceRef.current = 'keyboard'
  }

  function handleTapDown(event) {
    if (responseMode !== 'tap' || statusRef.current !== 'responding') return
    const inputTime = getInputEventTime(event)
    event.preventDefault()
    event.currentTarget.classList.add('is-touch-pressing')
    event.currentTarget.setPointerCapture?.(event.pointerId)
    startTapGesture(inputTime, 'pointer')
  }

  function handleTapUp(event) {
    event.currentTarget.classList.remove('is-touch-pressing')
    if (responseMode !== 'tap' || statusRef.current !== 'responding') return
    const inputTime = getInputEventTime(event)
    event.preventDefault()
    event.currentTarget.releasePointerCapture?.(event.pointerId)
    endTapGesture(inputTime, 'pointer')
  }

  function updateMeter(value) {
    setMeter(value)
  }

  function updateBpmInput(value) {
    setBpmInput(value)
    if (value.trim() === '') return

    const nextBpm = Number(value)
    if (Number.isFinite(nextBpm) && nextBpm >= BPM_MIN && nextBpm <= BPM_MAX) {
      setBpm(nextBpm)
    }
  }

  function commitBpmInput() {
    if (bpmInput.trim() === '') {
      setBpmInput(String(bpm))
      return
    }

    const nextBpm = Number(bpmInput)
    const safeBpm = Number.isFinite(nextBpm)
      ? Math.min(BPM_MAX, Math.max(BPM_MIN, nextBpm))
      : bpm
    setBpm(safeBpm)
    setBpmInput(String(safeBpm))
  }

  function toggleFamily(familyId) {
    if (level === 'basic' && familyId === 'sixteenth') return
    setSelectedFamilies((current) => {
      if (familyId === 'mixed') return ['mixed']
      const withoutMixed = current.filter((item) => item !== 'mixed')
      const next = withoutMixed.includes(familyId)
        ? withoutMixed.filter((item) => item !== familyId)
        : [...withoutMixed, familyId]
      return next.length ? next : [familyId]
    })
  }

  return (
    <div className="sac-page chord-page rhythm-page">
      <div className="sac-header">
        <button className="back-link chord-back-link" onClick={() => { stopPlayback(); onBack() }}>Volver</button>
        <h1 className="sac-title">Entrenador Ritmico</h1>
        <p className="sac-subtitle">Escucha el patron con pulso de referencia. Cuando estes listo, presiona Responder y reproduce el ritmo sobre el metronomo.</p>
      </div>

      <div className="sac-container chord-container rhythm-container">
        <section className={`chord-panel rhythm-config-panel ${configOpen ? 'is-open' : ''}`.trim()}>
          <button
            className="rhythm-config-toggle"
            type="button"
            onClick={() => setConfigOpen((current) => !current)}
            aria-expanded={configOpen}
          >
            <span>Configuracion del ejercicio</span>
          </button>
          {configOpen && (
          <div className="chord-field-grid rhythm-field-grid">
            <SelectField label="Compas" value={meter} onChange={updateMeter} title="Define la cantidad y unidad de pulso del patron.">
              {RHYTHM_METERS.map((item) => <option key={item} value={item}>{item}</option>)}
            </SelectField>
            <div className="rhythm-family-checks" title="Elige una o varias familias ritmicas para generar el ejercicio.">
              <span>Familia ritmica</span>
              <div>
                {RHYTHM_FAMILIES.map((item) => (
                  <label
                    key={item.id}
                    className={level === 'basic' && item.id === 'sixteenth' ? 'is-disabled' : ''}
                    title={level === 'basic' && item.id === 'sixteenth' ? 'Las semicorcheas se habilitan en nivel intermedio.' : undefined}
                  >
                    <input
                      type="checkbox"
                      checked={selectedFamilies.includes(item.id)}
                      disabled={level === 'basic' && item.id === 'sixteenth'}
                      onChange={() => toggleFamily(item.id)}
                    />
                    <small>{item.label}</small>
                  </label>
                ))}
              </div>
            </div>
            <SelectField label="Nivel" value={level} onChange={setLevel} title="Intermedio agrega puntillos, semicorcheas y silencios mas variados.">
              {RHYTHM_LEVELS.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
            </SelectField>
            <SelectField label="Duracion" value={measures} onChange={(value) => setMeasures(Number(value))} title="Cantidad de compases del dictado.">
              {RHYTHM_DURATIONS.map((item) => <option key={item} value={item}>{item} compas{item > 1 ? 'es' : ''}</option>)}
            </SelectField>
            <label className="rhythm-bpm-inline" title="Ajusta la velocidad del ejercicio y la tolerancia de comparacion.">
              <span>BPM</span>
              <input
                type="number"
                min={BPM_MIN}
                max={BPM_MAX}
                value={bpmInput}
                onChange={(event) => updateBpmInput(event.target.value)}
                onBlur={commitBpmInput}
              />
            </label>
            <label className="rhythm-volume-inline" title="Ajusta el volumen del metronomo acompanante.">
              <span>Volumen metronomo</span>
              <input
                type="range"
                min="0"
                max="100"
                value={metronomeVolume}
                onChange={(event) => setMetronomeVolume(Number(event.target.value))}
              />
              <strong>{metronomeVolume}%</strong>
            </label>
            <label className="rhythm-rest-switch" title="Incluye o excluye silencios en los patrones generados.">
              <input
                type="checkbox"
                checked={includeRests}
                onChange={(event) => setIncludeRests(event.target.checked)}
              />
              <span>Incluir silencios</span>
            </label>
            <label className="rhythm-rest-switch" title="Repite el ejemplo hasta presionar Stop.">
              <input
                type="checkbox"
                checked={loopPlayback}
                onChange={(event) => setLoopPlayback(event.target.checked)}
              />
              <span>Reproducir en bucle</span>
            </label>
            <details className="rhythm-legend-dropdown">
              <summary>Leyenda</summary>
              <div>
                <span>R redonda</span>
                <span>B blanca</span>
                <span>N negra</span>
                <span>C corchea</span>
                <span>S semicorchea</span>
                <span>sil silencio</span>
                <span>. puntillo</span>
              </div>
            </details>
          </div>
          )}
        </section>

        <section className="rhythm-status-panel">
          <div>
            <p className="rhythm-kicker">Estado actual</p>
            <strong>{statusLabel}</strong>
          </div>
          <div className={`rhythm-pulse-meter ${status === 'preparing' || status === 'responding' || status === 'listening' ? 'is-active' : ''}`} aria-label="Pulso actual del metronomo">
            {Array.from({ length: meterInfo.beatsPerMeasure }).map((_, index) => (
              <span key={`pulse-${index}`} className={currentPulse === index ? 'active' : ''}>
                {index + 1}
              </span>
            ))}
          </div>
          <div className="rhythm-current-config">
            <span>{meter}</span>
            <span>{familySummary}</span>
            <span>{RHYTHM_LEVELS.find((item) => item.id === level)?.label}</span>
            <span>tap</span>
            <span>{includeRests ? 'con silencios' : 'sin silencios'}</span>
            <span>{measures} compas{measures > 1 ? 'es' : ''}</span>
          </div>
        </section>

        {/*
        <section className="rhythm-response-mode-panel" aria-label="Modo de respuesta">
          <div>
            <p className="rhythm-kicker">Modo de respuesta</p>
            <div className="rhythm-mode-tabs">
              <button
                type="button"
                className="is-active"
                disabled={status === 'audio' || status === 'preparing' || status === 'responding'}
              >
                TAP
              </button>
            </div>
          </div>
          <label className="rhythm-diagnostic-toggle">
            <input
              type="checkbox"
              checked={diagnosticEnabled}
              onChange={(event) => setDiagnosticEnabled(event.target.checked)}
            />
            <span>Diagnostico</span>
          </label>
          <span>Usa barra espaciadora o boton tactil.</span>
        </section>
        */}

        <div className="rhythm-actions">
          <button className={`btn ${audioReady ? 'btn-primary' : 'btn-start-audio'} rhythm-icon-action`.trim()} onClick={playPattern} disabled={status === 'audio' || status === 'preparing' || status === 'responding'} title={audioReady ? 'Reproducir patron' : 'Cargar motor de audio'} aria-label={audioReady ? 'Reproducir patron' : 'Cargar motor de audio'}>
            {audioReady && <PlayIcon />}
            <span>{playButtonLabel}</span>
          </button>
          <button className="btn btn-secondary rhythm-icon-action" onClick={stopPlayback} disabled={status === 'audio' || status === 'ready' || status === 'finished'} title="Detener" aria-label="Detener">
            <StopIcon />
            <span>Stop</span>
          </button>
          <button className="btn btn-secondary rhythm-icon-action" onClick={() => makePattern()} disabled={status === 'audio' || status === 'preparing' || status === 'responding'} title="Nuevo patron" aria-label="Nuevo patron">
            <NewPatternIcon />
            <span>Nuevo</span>
          </button>
          <button className="btn btn-primary rhythm-icon-action" onClick={startResponse} disabled={!audioReady || status === 'audio' || status === 'preparing' || status === 'responding'} title={audioReady ? 'Iniciar intento' : 'Carga primero el motor de audio'} aria-label="Iniciar intento">
            <PracticeIcon />
            <span>Iniciar intento</span>
          </button>
        </div>

        <Timeline pattern={pattern} revealed={answerVisible} activeBeat={activeBeat} eventResults={feedback?.eventResults || []} resultLabel={feedback?.label || ''} title="Linea de tiempo del patron" />

        {diagnosticEnabled && (
          <section className="rhythm-diagnostic-panel">
            <div className="rhythm-diagnostic-head">
              <div>
                <p className="rhythm-kicker">Diagnostico</p>
                <strong>{responseMode.toUpperCase()} · {RHYTHM_QUANTIZATION_LABEL}</strong>
              </div>
              <button className="btn btn-secondary rhythm-diagnostic-copy" type="button" onClick={copyDiagnostic}>
                {diagnosticCopyLabel}
              </button>
            </div>
            <DiagnosticTimeline pattern={getAttemptPattern()} layers={getDiagnosticLayers()} />
            <div className="rhythm-diagnostic-table-wrap">
              <table className="rhythm-diagnostic-table">
                <thead>
                  <tr>
                    <th>Indice</th>
                    <th>Input</th>
                    <th>Expected ms</th>
                    <th>Raw ms</th>
                    <th>Comp ms</th>
                    <th>Quant ms</th>
                    <th>Delta raw</th>
                    <th>Delta quant</th>
                    <th>Asignado</th>
                    <th>Corregido</th>
                    <th>Source</th>
                    <th>Estado</th>
                  </tr>
                </thead>
                <tbody>
                  {buildDiagnosticRows().map((row) => (
                    <tr key={`${row.index}-${row.status}`}>
                      <td>{row.index}</td>
                      <td>{row.inputIndex ?? '--'}</td>
                      <td>{row.expectedMs ?? '--'}</td>
                      <td>{row.rawMs ?? '--'}</td>
                      <td>{row.compensatedMs ?? '--'}</td>
      <td>{row.quantizedMs ?? '--'}</td>
      <td>{row.deltaRawMs ?? '--'}</td>
      <td>{row.deltaQuantizedMs ?? '--'}</td>
      <td>{row.assignedExpected}</td>
      <td>{row.correctedTowardExpected ? 'si' : 'no'}</td>
      <td>{row.source}</td>
      <td>{row.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        <section className={`rhythm-tap-panel ${status === 'responding' ? 'is-input-active' : ''} ${isPressing ? 'is-pressing' : ''}`.trim()}>
          <button
            type="button"
            className="rhythm-tap-pad"
            onPointerDown={handleTapDown}
            onPointerUp={handleTapUp}
            onPointerCancel={handleTapUp}
            onPointerLeave={handleTapUp}
            aria-disabled={status !== 'responding'}
            tabIndex={-1}
            aria-label="TAP con duracion"
            title="Mantener presionado inicia la nota; soltar termina su duracion."
          >
            TAP
          </button>
          <div className="rhythm-tap-copy">
            <p className="rhythm-kicker">Tu ejecucion</p>
            <strong>
              {status === 'responding'
                ? 'Ventana de respuesta activa'
                : `${attempt.length} nota(s) registradas`}
            </strong>
            <span>{inputInstruction}</span>
          </div>
        </section>

        {feedback && (
          <section className="rhythm-feedback-panel rhythm-feedback-panel-simple">
            <div>
              <p className="rhythm-kicker">Comparacion local</p>
              <h2>{feedback.label}</h2>
            </div>
          </section>
        )}
      </div>
    </div>
  )
}
