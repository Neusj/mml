import { useEffect, useMemo, useRef, useState } from 'react'
import * as Tone from 'tone'
import { createMetronomeSounds } from '../utils/metronomeSounds'

const BPM_MIN = 20
const BPM_MAX = 300
const DEFAULT_BPM = 96
const METERS = [
  { label: '2/4', beats: 2, denominator: 4 },
  { label: '3/4', beats: 3, denominator: 4 },
  { label: '4/4', beats: 4, denominator: 4 },
  { label: '5/8', beats: 5, denominator: 8 },
  { label: '6/8', beats: 6, denominator: 8 },
  { label: '7/8', beats: 7, denominator: 8 },
]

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

function clampBpm(value) {
  return Math.min(BPM_MAX, Math.max(BPM_MIN, Number(value) || DEFAULT_BPM))
}

export default function Metronome({ onBack }) {
  const [bpm, setBpm] = useState(DEFAULT_BPM)
  const [bpmInput, setBpmInput] = useState(String(DEFAULT_BPM))
  const [meterLabel, setMeterLabel] = useState('4/4')
  const [volume, setVolume] = useState(0.75)
  const [sound, setSound] = useState('classic')
  const [activeBeat, setActiveBeat] = useState(0)
  const [customAccents, setCustomAccents] = useState([])
  const [isPlaying, setIsPlaying] = useState(false)
  const soundsRef = useRef(null)
  const beatRef = useRef(0)
  const customAccentsRef = useRef([])
  const audioStartPromiseRef = useRef(null)

  const meter = useMemo(
    () => METERS.find((item) => item.label === meterLabel) || METERS[2],
    [meterLabel],
  )

  useEffect(() => {
    soundsRef.current?.dispose()
    soundsRef.current = createMetronomeSounds({ volume, sound })

    return () => {
      soundsRef.current?.dispose()
      soundsRef.current = null
    }
  }, [sound])

  useEffect(() => {
    soundsRef.current?.setVolume(volume)
  }, [volume])

  useEffect(() => {
    customAccentsRef.current = customAccents
  }, [customAccents])

  useEffect(() => {
    if (isPlaying) scheduleMetronome({ keepBeat: true })
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bpm, meterLabel])

  useEffect(() => {
    return () => {
      stopMetronome()
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function startAudioContext() {
    if (!audioStartPromiseRef.current) {
      audioStartPromiseRef.current = Tone.start().catch((error) => {
        audioStartPromiseRef.current = null
        throw error
      })
    }
    return audioStartPromiseRef.current
  }

  function resetTransport() {
    Tone.Transport.stop()
    Tone.Transport.cancel()
  }

  function scheduleMetronome({ keepBeat = false } = {}) {
    resetTransport()
    const nextBeat = keepBeat ? beatRef.current % meter.beats : 0
    beatRef.current = nextBeat
    setActiveBeat(nextBeat)

    Tone.Transport.bpm.value = bpm * (4 / meter.denominator)
    Tone.Transport.scheduleRepeat((time) => {
      const beat = beatRef.current % meter.beats
      Tone.Draw.schedule(() => setActiveBeat(beat), time)
      if (beat === 0) {
        soundsRef.current?.playStrong(time)
      } else if (customAccentsRef.current.includes(beat)) {
        soundsRef.current?.playAccent(time)
      } else {
        soundsRef.current?.playWeak(time)
      }
      beatRef.current = (beat + 1) % meter.beats
    }, `${meter.denominator}n`, 0)

    Tone.Transport.start('+0.01', 0)
    setIsPlaying(true)
  }

  async function startMetronome() {
    await startAudioContext()
    scheduleMetronome()
  }

  function stopMetronome() {
    resetTransport()
    setIsPlaying(false)
  }

  function resetMetronome() {
    resetTransport()
    beatRef.current = 0
    setActiveBeat(0)
    setIsPlaying(false)
  }

  function updateBpm(value) {
    setBpmInput(value)
    if (String(value).trim() === '') return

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
    const safeBpm = Number.isFinite(nextBpm) ? clampBpm(nextBpm) : bpm
    setBpm(safeBpm)
    setBpmInput(String(safeBpm))
  }

  function nudgeBpm(delta) {
    setBpm((current) => {
      const nextBpm = clampBpm(current + delta)
      setBpmInput(String(nextBpm))
      return nextBpm
    })
  }

  function updateMeter(nextMeterLabel) {
    resetMetronome()
    const nextMeter = METERS.find((item) => item.label === nextMeterLabel) || METERS[2]
    setMeterLabel(nextMeterLabel)
    setCustomAccents((current) => current.filter((beat) => beat > 0 && beat < nextMeter.beats))
  }

  function toggleAccent(beat) {
    if (beat === 0) return
    setCustomAccents((current) => (
      current.includes(beat)
        ? current.filter((item) => item !== beat)
        : [...current, beat].sort((a, b) => a - b)
    ))
  }

  return (
    <div className="sac-page chord-page metronome-page">
      <div className="sac-header">
        <button className="back-link chord-back-link" onClick={() => { stopMetronome(); onBack() }}>Volver</button>
        <h1 className="sac-title">Metrónomo</h1>
        <p className="sac-subtitle">Pulso profesional para estudio diario, ensayos y clases.</p>
      </div>

      <div className="sac-container chord-container metronome-container">
        <section className="metronome-panel metronome-stage" aria-label="Pulso y acentos">
          <div className="metronome-panel-head">
            <span>Beat actual: {activeBeat + 1}</span>
            <small>Marca beats para agregar acentos personalizados</small>
          </div>

          <div className="metronome-beat-strip" aria-label={`Secuencia del compás ${meter.label}`}>
            {Array.from({ length: meter.beats }).map((_, index) => {
              const isCustomAccent = customAccents.includes(index)
              return (
                <label
                  key={`${meter.label}-${index}`}
                  className={[
                    'metronome-beat-cell',
                    index === activeBeat ? 'active' : '',
                    index === 0 ? 'strong' : '',
                    isCustomAccent ? 'custom-accent' : '',
                  ].filter(Boolean).join(' ')}
                  title={index === 0 ? 'Primer tiempo fuerte fijo' : 'Agregar acento personalizado'}
                >
                  <strong>{index + 1}</strong>
                  <input
                    type="checkbox"
                    checked={index === 0 || isCustomAccent}
                    disabled={index === 0}
                    onChange={() => toggleAccent(index)}
                    aria-label={index === 0 ? 'Primer tiempo fuerte fijo' : `Acentuar beat ${index + 1}`}
                  />
                </label>
              )
            })}
          </div>
        </section>

        <section className="metronome-panel metronome-bpm-panel" aria-label="Controles de BPM">
          <div className="metronome-bpm-head">
            <button type="button" onClick={() => nudgeBpm(-1)} aria-label="Bajar BPM">-</button>
            <label>
              <span>BPM</span>
              <input
                type="number"
                min={BPM_MIN}
                max={BPM_MAX}
                value={bpmInput}
                onChange={(event) => updateBpm(event.target.value)}
                onBlur={commitBpmInput}
              />
            </label>
            <button type="button" onClick={() => nudgeBpm(1)} aria-label="Subir BPM">+</button>
          </div>
          <input
            className="metronome-slider"
            type="range"
            min={BPM_MIN}
            max={BPM_MAX}
            value={bpm}
            onChange={(event) => {
              const nextBpm = clampBpm(event.target.value)
              setBpm(nextBpm)
              setBpmInput(String(nextBpm))
            }}
            aria-label="Ajustar BPM"
          />
        </section>

        <section className="metronome-panel metronome-settings" aria-label="Configuración del metrónomo">
          <div className="chord-field-grid metronome-field-grid">
            <label>
              <span>Compás</span>
              <select value={meterLabel} onChange={(event) => updateMeter(event.target.value)}>
                {METERS.map((item) => <option key={item.label} value={item.label}>{item.label}</option>)}
              </select>
            </label>
            <label>
              <span>Sonido</span>
              <select value={sound} onChange={(event) => setSound(event.target.value)}>
                <option value="classic">Clásico</option>
                <option value="warm">Madera suave</option>
              </select>
            </label>
            <label>
              <span>Volumen</span>
              <input
                className="metronome-volume"
                type="range"
                min="0"
                max="1"
                step="0.01"
                value={volume}
                onChange={(event) => setVolume(Number(event.target.value))}
              />
            </label>
          </div>
        </section>

        <section className="metronome-panel metronome-transport" aria-label="Transporte">
          <button className="btn btn-primary chord-audio-icon chord-audio-icon-play" onClick={startMetronome} aria-label="Iniciar metrónomo" title="Iniciar">
            <PlayIcon />
          </button>
          <button className="btn btn-secondary chord-audio-icon chord-audio-icon-arp" onClick={stopMetronome} aria-label="Detener metrónomo" title="Detener">
            <StopIcon />
          </button>
        </section>
      </div>
    </div>
  )
}
