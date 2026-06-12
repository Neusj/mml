import { useEffect, useMemo, useRef, useState } from 'react'
import * as Tone from 'tone'
import {
  CHORD_ROOTS,
  CHORD_TYPES,
  buildChord,
  getAvailableInversions,
  getMaxInversion,
} from '../utils/chords'
import {
  SCALE_ROOTS,
  SCALE_TYPES,
  buildScale,
} from '../utils/scales'
import PianoKeyboard from '../components/PianoKeyboard'
import {
  createBassSynth,
  createOrganSynth,
  createPianoSampler,
  getBassNote,
} from '../utils/audioInstruments'
import {
  DISPLAY_MODES,
  formatChordDisplay,
  formatNotesForDisplay,
  formatScaleDisplay,
  getChordDegreeInfo,
  getScaleDegrees,
} from '../utils/musicalNotation'

function randomItem(items) {
  return items[Math.floor(Math.random() * items.length)]
}

function PlayIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M8 5v14l11-7Z" />
    </svg>
  )
}

function ArpeggioUpIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M5 17h4v-4h4V9h4" />
      <path d="M14 6h5v5" />
      <path d="M13.5 11.5 19 6" />
    </svg>
  )
}

function ArpeggioDownIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M5 7h4v4h4v4h4" />
      <path d="M14 18h5v-5" />
      <path d="M13.5 12.5 19 18" />
    </svg>
  )
}

function RandomChordIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M4 7h3c2.5 0 4.1 10 6.6 10H20" />
      <path d="M17 14l3 3-3 3" />
      <path d="M4 17h3c1 0 1.9-1.4 2.8-3.1" />
      <path d="M13.6 7H20" />
      <path d="M17 4l3 3-3 3" />
    </svg>
  )
}

function SpeedHelpIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M12 19a7 7 0 1 0-7-7" />
      <path d="M12 12l4-4" />
      <path d="M8 12h.01" />
      <path d="M12 8h.01" />
      <path d="M16 12h.01" />
      <path d="M5 19h14" />
    </svg>
  )
}

function PlaybackButtons({ onPlay, onUp, onDown, labels }) {
  return (
    <>
      <button className="btn btn-primary chord-audio-icon chord-audio-icon-play" onClick={onPlay} aria-label={labels.play}>
        <PlayIcon />
      </button>
      <span className="chord-audio-separator" aria-hidden="true" />
      <button className="btn btn-secondary chord-audio-icon chord-audio-icon-arp" onClick={onUp} aria-label={labels.up}>
        <ArpeggioUpIcon />
      </button>
      <button className="btn btn-secondary chord-audio-icon chord-audio-icon-arp" onClick={onDown} aria-label={labels.down}>
        <ArpeggioDownIcon />
      </button>
    </>
  )
}

const PLAYBACK_SPEEDS = [
  { id: 'slow', label: 'Lento', step: 0.32 },
  { id: 'normal', label: 'Normal', step: 0.24 },
  { id: 'fast', label: 'Rapido', step: 0.16 },
]

function ChordSummary({ chord, muted = false, displayMode = 'notes', referenceKey = 'C' }) {
  if (muted) {
    return (
      <div className="chord-summary chord-summary-hidden">
        <p className="chord-summary-kicker">Respuesta oculta</p>
        <p className="chord-summary-title">Escucha primero, revela después</p>
        <p className="chord-summary-text">La respuesta y el teclado se muestran solo al presionar Mostrar respuesta.</p>
      </div>
    )
  }

  const degreeInfo = getChordDegreeInfo(chord, referenceKey)
  const notesLabel = formatNotesForDisplay(chord.notes, displayMode, referenceKey).join(' - ')

  return (
    <div className="chord-summary">
      <p className="chord-summary-kicker">{chord.inversionLabel}</p>
      <p className="chord-summary-title">{formatChordDisplay(chord, displayMode, referenceKey)}</p>
      <p className="chord-summary-symbol">{displayMode === 'degrees' ? degreeInfo.functionLabel : formatChordDisplay(chord, 'symbols')}</p>
      <div className="chord-summary-grid">
        <div>
          <span>{displayMode === 'degrees' ? 'Grados / notas' : 'Notas'}</span>
          <strong>{notesLabel}</strong>
        </div>
        <div>
          <span>Fórmula</span>
          <strong>{chord.type.formula}</strong>
        </div>
      </div>
      <p className="chord-summary-text">{chord.type.description}</p>
    </div>
  )
}

function ScaleSummary({ scale, muted = false, displayMode = 'notes', referenceKey = 'C' }) {
  if (muted) {
    return (
      <div className="chord-summary chord-summary-hidden">
        <p className="chord-summary-kicker">Respuesta oculta</p>
        <p className="chord-summary-title">Escucha primero, revela después</p>
        <p className="chord-summary-text">La respuesta y el teclado se muestran solo al presionar Mostrar respuesta.</p>
      </div>
    )
  }

  const notesLabel = formatNotesForDisplay(scale.notes, displayMode, referenceKey).join(' - ')
  const degreesLabel = getScaleDegrees(scale, referenceKey).join(' - ')

  return (
    <div className="chord-summary">
      <p className="chord-summary-kicker">Escala</p>
      <p className="chord-summary-title">{formatScaleDisplay(scale, displayMode, referenceKey)}</p>
      <div className="chord-summary-grid">
        <div>
          <span>{displayMode === 'degrees' ? 'Grados' : 'Notas'}</span>
          <strong>{displayMode === 'degrees' ? degreesLabel : notesLabel}</strong>
        </div>
        <div>
          <span>Fórmula</span>
          <strong>{scale.type.formula}</strong>
        </div>
      </div>
      <p className="chord-summary-text">{scale.type.description}</p>
    </div>
  )
}

export default function ChordTool({ soundMode = 'piano', onSoundModeChange, onBack }) {
  const [toolMode, setToolMode] = useState('chords')
  const [mode, setMode] = useState('explore')
  const [rootId, setRootId] = useState('C')
  const [typeId, setTypeId] = useState('major')
  const [inversion, setInversion] = useState(0)
  const [includedTypes, setIncludedTypes] = useState(() => CHORD_TYPES.map((type) => type.id))
  const [typesOpen, setTypesOpen] = useState(false)
  const [includeInversions, setIncludeInversions] = useState(false)
  const [trainingChord, setTrainingChord] = useState(() => buildChord({ rootId: 'C', typeId: 'major' }))
  const [showAnswer, setShowAnswer] = useState(false)
  const [scaleRootId, setScaleRootId] = useState('C')
  const [scaleTypeId, setScaleTypeId] = useState('major')
  const [includedScaleTypes, setIncludedScaleTypes] = useState(() => SCALE_TYPES.map((type) => type.id))
  const [scaleTypesOpen, setScaleTypesOpen] = useState(false)
  const [trainingScale, setTrainingScale] = useState(() => buildScale({ rootId: 'C', typeId: 'major' }))
  const [showScaleAnswer, setShowScaleAnswer] = useState(false)
  const [playbackSpeedId, setPlaybackSpeedId] = useState('normal')
  const [displayMode, setDisplayMode] = useState('notes')
  const [referenceKey, setReferenceKey] = useState('C')
  const synthsRef = useRef({})
  const audioStartPromiseRef = useRef(null)

  const availableInversions = useMemo(() => getAvailableInversions(typeId), [typeId])
  const exploreChord = useMemo(
    () => buildChord({ rootId, typeId, inversion }),
    [rootId, typeId, inversion],
  )
  const exploreScale = useMemo(
    () => buildScale({ rootId: scaleRootId, typeId: scaleTypeId }),
    [scaleRootId, scaleTypeId],
  )
  const includedTypesSummary = includedTypes.length === CHORD_TYPES.length
    ? 'Todos los tipos'
    : includedTypes.length === 0
      ? 'Ningún tipo seleccionado'
      : `${includedTypes.length} seleccionados`
  const includedScaleTypesSummary = includedScaleTypes.length === SCALE_TYPES.length
    ? 'Todos los tipos'
    : includedScaleTypes.length === 0
      ? 'Ningún tipo seleccionado'
      : `${includedScaleTypes.length} seleccionados`
  const isScaleMode = toolMode === 'scales'
  const playbackStep = PLAYBACK_SPEEDS.find((speed) => speed.id === playbackSpeedId)?.step ?? 0.24
  const visibleChord = mode === 'explore' ? exploreChord : trainingChord
  const visibleScale = mode === 'explore' ? exploreScale : trainingScale
  const activeNotes = isScaleMode
    ? (mode === 'explore' || showScaleAnswer ? visibleScale.notes : [])
    : (mode === 'explore' || showAnswer ? visibleChord.notes : [])

  useEffect(() => {
    if (inversion > availableInversions.length - 1) setInversion(0)
  }, [availableInversions.length, inversion])

  useEffect(() => () => {
    Object.values(synthsRef.current).forEach((synth) => synth?.dispose())
    synthsRef.current = {}
  }, [])

  useEffect(() => {
    getSynthForMode(soundMode)
    Tone.loaded().catch(() => {})
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [soundMode])

  function getChordPlaybackNotes(chord) {
    const notes = chord.notes.map((note) => note.toneNote)
    if (soundMode !== 'bass') return notes
    return notes.map((note) => getBassNote(Tone, note))
  }

  function getSinglePlaybackNote(noteName) {
    if (soundMode !== 'bass') return noteName
    return getBassNote(Tone, noteName)
  }

  function getSynthForMode(modeName) {
    if (synthsRef.current[modeName]) return synthsRef.current[modeName]
    if (modeName === 'bass') {
      synthsRef.current[modeName] = createBassSynth(Tone)
    } else if (modeName === 'organ') {
      synthsRef.current[modeName] = createOrganSynth(Tone)
    } else {
      synthsRef.current[modeName] = createPianoSampler(Tone)
    }
    return synthsRef.current[modeName]
  }

  function getChordSynth() {
    return getSynthForMode(soundMode)
  }

  function getNoteSynth() {
    return getChordSynth()
  }

  async function startAudioContext() {
    if (!audioStartPromiseRef.current) {
      audioStartPromiseRef.current = Tone.start().catch((error) => {
        audioStartPromiseRef.current = null
        throw error
      })
    }
    return audioStartPromiseRef.current
  }

  async function ensureSynthReady(synth) {
    await startAudioContext()
    if (synth?.loaded === false) await Tone.loaded()
  }

  async function playChord(chord = visibleChord) {
    const synth = getChordSynth()
    await ensureSynthReady(synth)
    synth.triggerAttackRelease(getChordPlaybackNotes(chord), '1.2n')
  }

  async function playArpeggio(chord = visibleChord, direction = 'up') {
    const notes = direction === 'down' ? [...chord.notes].reverse() : chord.notes
    const synth = getChordSynth()
    await ensureSynthReady(synth)
    const now = Tone.now()
    notes.forEach((note, index) => {
      synth.triggerAttackRelease(getSinglePlaybackNote(note.toneNote), '8n', now + index * playbackStep)
    })
  }

  async function playScale(scale = visibleScale, direction = 'both') {
    const notes = direction === 'up'
      ? scale.notes
      : direction === 'down'
        ? [...scale.notes].reverse()
        : [...scale.notes, ...[...scale.notes].reverse().slice(1)]
    const synth = getChordSynth()
    await ensureSynthReady(synth)
    const now = Tone.now()
    notes.forEach((note, index) => {
      synth.triggerAttackRelease(getSinglePlaybackNote(note.toneNote), '8n', now + index * playbackStep)
    })
  }

  async function playSingleNote(noteName) {
    const synth = getNoteSynth()
    await ensureSynthReady(synth)
    synth.triggerAttackRelease(getSinglePlaybackNote(noteName), soundMode === 'organ' ? 0.38 : '8n')
  }

  function toggleIncludedType(type) {
    setIncludedTypes((current) => {
      if (current.includes(type.id)) return current.filter((item) => item !== type.id)
      return [...current, type.id]
    })
  }

  function toggleIncludedScaleType(type) {
    setIncludedScaleTypes((current) => {
      if (current.includes(type.id)) return current.filter((item) => item !== type.id)
      return [...current, type.id]
    })
  }

  function createRandomChord({ play = false } = {}) {
    const availableTypes = CHORD_TYPES.filter((type) => includedTypes.includes(type.id))
    if (availableTypes.length === 0) return
    const nextRoot = randomItem(CHORD_ROOTS)
    const nextType = randomItem(availableTypes)
    const maxInversion = includeInversions ? getMaxInversion(nextType) : 0
    const nextInversion = Math.floor(Math.random() * (maxInversion + 1))
    const nextChord = buildChord({
      rootId: nextRoot.id,
      typeId: nextType.id,
      inversion: nextInversion,
    })
    setTrainingChord(nextChord)
    setShowAnswer(false)
    if (play) playChord(nextChord)
  }

  function createRandomScale({ play = false } = {}) {
    const availableTypes = SCALE_TYPES.filter((type) => includedScaleTypes.includes(type.id))
    if (availableTypes.length === 0) return
    const nextRoot = randomItem(SCALE_ROOTS)
    const nextType = randomItem(availableTypes)
    const nextScale = buildScale({
      rootId: nextRoot.id,
      typeId: nextType.id,
    })
    setTrainingScale(nextScale)
    setShowScaleAnswer(false)
    if (play) playScale(nextScale, 'both')
  }

  return (
    <div className="sac-page chord-page">
      <div className="sac-header">
        <button className="back-link chord-back-link" onClick={onBack}>Volver</button>
        <h1 className="sac-title">Acordes y Escalas</h1>
        <p className="sac-subtitle">Explora colores armónicos y entrena reconocimiento sin puntaje.</p>
      </div>

      <div className="sac-container chord-container">
        <div className="chord-control-bar">
          <div className="chord-speed-control">
            <select value={playbackSpeedId} onChange={(event) => setPlaybackSpeedId(event.target.value)}>
              {PLAYBACK_SPEEDS.map((speed) => (
                <option key={speed.id} value={speed.id}>{speed.label}</option>
              ))}
            </select>
            <span
              className="chord-speed-help"
              data-tooltip="Controla arpegios y escalas: Lento separa mas las notas, Normal mantiene el pulso base y Rapido las acerca."
              aria-label="Controla la velocidad de arpegios y escalas: lento separa mas las notas, normal mantiene el pulso base y rapido las reproduce mas cerca."
              tabIndex="0"
            >
              <SpeedHelpIcon />
            </span>
          </div>
          <div className="chord-tab-stack">
            <div className="chord-display-tabs" aria-label="Visualizacion musical">
              {DISPLAY_MODES.map((item) => (
                <button
                  key={item.id}
                  className={displayMode === item.id ? 'chord-mode-active' : ''}
                  onClick={() => setDisplayMode(item.id)}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <div className="chord-tool-tabs">
              <button
                className={toolMode === 'chords' ? 'chord-mode-active' : ''}
                onClick={() => setToolMode('chords')}
              >
                Acordes
              </button>
              <button
                className={toolMode === 'scales' ? 'chord-mode-active' : ''}
                onClick={() => setToolMode('scales')}
              >
                Escalas
              </button>
            </div>

            <div className="chord-mode-tabs">
              <button
                className={mode === 'explore' ? 'chord-mode-active' : ''}
                onClick={() => setMode('explore')}
              >
                Explorar
              </button>
              <button
                className={mode === 'train' ? 'chord-mode-active' : ''}
                onClick={() => setMode('train')}
              >
                Entrenar libre
              </button>
            </div>
          </div>
          <span className="chord-control-spacer" aria-hidden="true" />
        </div>

        {displayMode === 'degrees' && (
          <section className="chord-panel chord-reference-panel">
            <div className="chord-field-grid chord-field-grid-reference">
              <label>
                <span>Tonalidad de referencia</span>
                <select value={referenceKey} onChange={(event) => setReferenceKey(event.target.value)}>
                  {CHORD_ROOTS.map((root) => (
                    <option key={root.id} value={root.id}>{root.label}</option>
                  ))}
                </select>
              </label>
            </div>
          </section>
        )}

        {!isScaleMode && mode === 'explore' && (
          <section className="chord-panel">
            <div className="chord-field-grid">
              <label>
                <span>Raíz</span>
                <select value={rootId} onChange={(event) => setRootId(event.target.value)}>
                  {CHORD_ROOTS.map((root) => (
                    <option key={root.id} value={root.id}>{displayMode === 'symbols' ? root.id : root.label}</option>
                  ))}
                </select>
              </label>
              <label>
                <span>Tipo</span>
                <select value={typeId} onChange={(event) => setTypeId(event.target.value)}>
                  {CHORD_TYPES.map((type) => (
                    <option key={type.id} value={type.id}>{type.label}</option>
                  ))}
                </select>
              </label>
              <label>
                <span>Inversión</span>
                <select value={inversion} onChange={(event) => setInversion(Number(event.target.value))}>
                  {availableInversions.map((item) => (
                    <option key={item.id} value={item.id}>{item.label}</option>
                  ))}
                </select>
              </label>
            </div>
            <div className="chord-explore-actions">
              <PlaybackButtons
                onPlay={() => playChord(exploreChord)}
                onUp={() => playArpeggio(exploreChord, 'up')}
                onDown={() => playArpeggio(exploreChord, 'down')}
                labels={{
                  play: 'Reproducir acorde',
                  up: 'Reproducir arpegio ascendente',
                  down: 'Reproducir arpegio descendente',
                }}
              />
            </div>
          </section>
        )}

        {!isScaleMode && mode === 'train' && (
          <section className="chord-panel">
            <div className="chord-dropdown">
              <button
                className="chord-dropdown-trigger"
                onClick={() => setTypesOpen((current) => !current)}
                aria-expanded={typesOpen}
              >
                <span>
                  <strong>Tipos incluidos</strong>
                  <small>{includedTypesSummary}</small>
                </span>
                <span className={`chord-dropdown-chevron${typesOpen ? ' chord-dropdown-chevron-open' : ''}`}>v</span>
              </button>
              {typesOpen && (
                <div className="chord-check-grid">
                  {CHORD_TYPES.map((type) => (
                    <label key={type.id} className="chord-check">
                      <input
                        type="checkbox"
                        checked={includedTypes.includes(type.id)}
                        onChange={() => toggleIncludedType(type)}
                      />
                      <span>{type.label}</span>
                    </label>
                  ))}
                </div>
              )}
            </div>
            <label className="chord-switch">
              <input
                type="checkbox"
                checked={includeInversions}
                onChange={(event) => setIncludeInversions(event.target.checked)}
              />
              <span>Incluir inversiones</span>
            </label>
            <div className="chord-actions">
              <div className="chord-train-audio-actions">
                <button
                  className="btn btn-primary chord-audio-icon chord-audio-icon-random"
                  onClick={() => createRandomChord({ play: true })}
                  disabled={includedTypes.length === 0}
                  aria-label="Cambiar acorde aleatoriamente"
                >
                  <RandomChordIcon />
                </button>
                <PlaybackButtons
                  onPlay={() => playChord(trainingChord)}
                  onUp={() => playArpeggio(trainingChord, 'up')}
                  onDown={() => playArpeggio(trainingChord, 'down')}
                  labels={{
                    play: 'Reproducir acorde',
                    up: 'Reproducir arpegio ascendente',
                    down: 'Reproducir arpegio descendente',
                  }}
                />
              </div>
              <button className="btn btn-secondary" onClick={() => setShowAnswer(true)}>
                Mostrar respuesta
              </button>
            </div>
          </section>
        )}

        {isScaleMode && mode === 'explore' && (
          <section className="chord-panel">
            <div className="chord-field-grid chord-field-grid-scales">
              <label>
                <span>Tónica</span>
                <select value={scaleRootId} onChange={(event) => setScaleRootId(event.target.value)}>
                  {SCALE_ROOTS.map((root) => (
                    <option key={root.id} value={root.id}>{displayMode === 'symbols' ? root.id : root.label}</option>
                  ))}
                </select>
              </label>
              <label>
                <span>Tipo de escala</span>
                <select value={scaleTypeId} onChange={(event) => setScaleTypeId(event.target.value)}>
                  {SCALE_TYPES.map((type) => (
                    <option key={type.id} value={type.id}>{type.label}</option>
                  ))}
                </select>
              </label>
            </div>
            <div className="chord-explore-actions">
              <PlaybackButtons
                onPlay={() => playScale(exploreScale, 'both')}
                onUp={() => playScale(exploreScale, 'up')}
                onDown={() => playScale(exploreScale, 'down')}
                labels={{
                  play: 'Reproducir escala ascendente y descendente',
                  up: 'Reproducir escala ascendente',
                  down: 'Reproducir escala descendente',
                }}
              />
            </div>
          </section>
        )}

        {isScaleMode && mode === 'train' && (
          <section className="chord-panel">
            <div className="chord-dropdown">
              <button
                className="chord-dropdown-trigger"
                onClick={() => setScaleTypesOpen((current) => !current)}
                aria-expanded={scaleTypesOpen}
              >
                <span>
                  <strong>Tipos de escalas incluidos</strong>
                  <small>{includedScaleTypesSummary}</small>
                </span>
                <span className={`chord-dropdown-chevron${scaleTypesOpen ? ' chord-dropdown-chevron-open' : ''}`}>v</span>
              </button>
              {scaleTypesOpen && (
                <div className="chord-check-grid">
                  {SCALE_TYPES.map((type) => (
                    <label key={type.id} className="chord-check">
                      <input
                        type="checkbox"
                        checked={includedScaleTypes.includes(type.id)}
                        onChange={() => toggleIncludedScaleType(type)}
                      />
                      <span>{type.label}</span>
                    </label>
                  ))}
                </div>
              )}
            </div>
            <div className="chord-actions">
              <button
                className="btn btn-primary chord-random-text-btn"
                onClick={() => createRandomScale({ play: true })}
                disabled={includedScaleTypes.length === 0}
              >
                Reproducir aleatorio
              </button>
              <button className="btn btn-secondary" onClick={() => setShowScaleAnswer(true)}>
                Mostrar respuesta
              </button>
            </div>
            {showScaleAnswer && (
              <div className="chord-replay-actions">
                <PlaybackButtons
                  onPlay={() => playScale(trainingScale, 'both')}
                  onUp={() => playScale(trainingScale, 'up')}
                  onDown={() => playScale(trainingScale, 'down')}
                  labels={{
                    play: 'Reproducir escala ascendente y descendente',
                    up: 'Reproducir escala ascendente',
                    down: 'Reproducir escala descendente',
                  }}
                />
              </div>
            )}
          </section>
        )}

        {isScaleMode ? (
          <ScaleSummary
            scale={visibleScale}
            muted={mode === 'train' && !showScaleAnswer}
            displayMode={displayMode}
            referenceKey={referenceKey}
          />
        ) : (
          <ChordSummary
            chord={visibleChord}
            muted={mode === 'train' && !showAnswer}
            displayMode={displayMode}
            referenceKey={referenceKey}
          />
        )}
        <PianoKeyboard
          className="chord-keyboard"
          activeNotes={activeNotes}
          soundMode={soundMode}
          noteSystem={displayMode === 'symbols' ? 'international' : 'latin'}
          onSoundModeChange={onSoundModeChange}
          onPlayNote={playSingleNote}
          ariaLabel="Teclado visual"
        />
      </div>
    </div>
  )
}
