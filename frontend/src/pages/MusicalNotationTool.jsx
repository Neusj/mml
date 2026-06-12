import { useEffect, useMemo, useRef, useState } from 'react'
import * as Tone from 'tone'
import { CHORD_ROOTS, buildChord } from '../utils/chords'
import PianoKeyboard from '../components/PianoKeyboard'
import {
  createBassSynth,
  createOrganSynth,
  createPianoSampler,
  getBassNote,
} from '../utils/audioInstruments'
import {
  MAJOR_KEY_CHORDS,
  TONAL_FUNCTIONS,
  buildInternationalChordSymbol,
  buildLatinChordName,
  formatNotesForDisplay,
  getMajorScaleNoteIds,
} from '../utils/musicalNotation'

const PLAYBACK_SPEEDS = [
  { id: 'slow', label: 'Lento', step: 0.32 },
  { id: 'normal', label: 'Normal', step: 0.24 },
  { id: 'fast', label: 'Rapido', step: 0.16 },
]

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

function PlaybackButtons({ onPlay, onUp, onDown }) {
  return (
    <>
      <button className="btn btn-primary chord-audio-icon chord-audio-icon-play" onClick={onPlay} aria-label="Reproducir acorde">
        <PlayIcon />
      </button>
      <span className="chord-audio-separator" aria-hidden="true" />
      <button className="btn btn-secondary chord-audio-icon chord-audio-icon-arp" onClick={onUp} aria-label="Reproducir arpegio ascendente">
        <ArpeggioUpIcon />
      </button>
      <button className="btn btn-secondary chord-audio-icon chord-audio-icon-arp" onClick={onDown} aria-label="Reproducir arpegio descendente">
        <ArpeggioDownIcon />
      </button>
    </>
  )
}

function buildDiatonicChord(keyId, degreeItem) {
  const scaleNotes = getMajorScaleNoteIds(keyId)
  const rootId = scaleNotes[degreeItem.scaleDegreeIndex] || keyId
  return buildChord({ rootId, typeId: degreeItem.typeId, inversion: 0 })
}

function NotationSummary({ chord, degreeItem }) {
  const functionLabel = TONAL_FUNCTIONS[degreeItem.functionId] || TONAL_FUNCTIONS.color
  return (
    <div className="chord-summary notation-summary">
      <p className="chord-summary-kicker">{functionLabel}</p>
      <p className="chord-summary-title">{buildInternationalChordSymbol(chord.root.id, chord.type)}</p>
      <p className="chord-summary-symbol">{buildLatinChordName(chord.root, chord.type)}</p>
      <div className="chord-summary-grid notation-summary-grid">
        <div>
          <span>Notas</span>
          <strong>{formatNotesForDisplay(chord.notes.map((note) => ({ ...note, toneNote: '' })), 'notes').join(' - ')}</strong>
        </div>
        <div>
          <span>Cifrado</span>
          <strong>{buildInternationalChordSymbol(chord.root.id, chord.type)}</strong>
        </div>
        <div>
          <span>Grado</span>
          <strong>{degreeItem.degree}</strong>
        </div>
        <div>
          <span>Funcion tonal</span>
          <strong>{functionLabel}</strong>
        </div>
        <div>
          <span>Formula intervalar</span>
          <strong>{chord.type.formula}</strong>
        </div>
        <div>
          <span>Notas del acorde</span>
          <strong>{formatNotesForDisplay(chord.notes.map((note) => ({ ...note, toneNote: '' })), 'symbols').join(' - ')}</strong>
        </div>
      </div>
      <p className="chord-summary-text">{chord.type.description}</p>
    </div>
  )
}

export default function MusicalNotationTool({ soundMode = 'piano', onSoundModeChange, onBack }) {
  const [keyId, setKeyId] = useState('C')
  const [degreeIndex, setDegreeIndex] = useState(0)
  const [playbackSpeedId, setPlaybackSpeedId] = useState('normal')
  const synthsRef = useRef({})
  const audioStartPromiseRef = useRef(null)

  const visibleDegree = MAJOR_KEY_CHORDS[degreeIndex] || MAJOR_KEY_CHORDS[0]
  const visibleChord = useMemo(
    () => buildDiatonicChord(keyId, visibleDegree),
    [keyId, visibleDegree],
  )
  const activeNotes = visibleChord.notes
  const playbackStep = PLAYBACK_SPEEDS.find((speed) => speed.id === playbackSpeedId)?.step ?? 0.24

  useEffect(() => () => {
    Object.values(synthsRef.current).forEach((synth) => synth?.dispose())
    synthsRef.current = {}
  }, [])

  useEffect(() => {
    getSynthForMode(soundMode)
    Tone.loaded().catch(() => {})
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [soundMode])

  function getSynthForMode(modeName) {
    if (synthsRef.current[modeName]) return synthsRef.current[modeName]
    if (modeName === 'bass') synthsRef.current[modeName] = createBassSynth(Tone)
    else if (modeName === 'organ') synthsRef.current[modeName] = createOrganSynth(Tone)
    else synthsRef.current[modeName] = createPianoSampler(Tone)
    return synthsRef.current[modeName]
  }

  function getSinglePlaybackNote(noteName) {
    return soundMode === 'bass' ? getBassNote(Tone, noteName) : noteName
  }

  function getChordPlaybackNotes(chord) {
    const notes = chord.notes.map((note) => note.toneNote)
    return soundMode === 'bass' ? notes.map((note) => getBassNote(Tone, note)) : notes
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
    const synth = getSynthForMode(soundMode)
    await ensureSynthReady(synth)
    synth.triggerAttackRelease(getChordPlaybackNotes(chord), '1.2n')
  }

  async function playArpeggio(chord = visibleChord, direction = 'up') {
    const notes = direction === 'down' ? [...chord.notes].reverse() : chord.notes
    const synth = getSynthForMode(soundMode)
    await ensureSynthReady(synth)
    const now = Tone.now()
    notes.forEach((note, index) => {
      synth.triggerAttackRelease(getSinglePlaybackNote(note.toneNote), '8n', now + index * playbackStep)
    })
  }

  async function playSingleNote(noteName) {
    const synth = getSynthForMode(soundMode)
    await ensureSynthReady(synth)
    synth.triggerAttackRelease(getSinglePlaybackNote(noteName), soundMode === 'organ' ? 0.38 : '8n')
  }

  return (
    <div className="sac-page chord-page">
      <div className="sac-header">
        <button className="back-link chord-back-link" onClick={onBack}>Volver</button>
        <h1 className="sac-title">Cifrado Musical</h1>
        <p className="sac-subtitle">Relaciona notas, cifrado internacional, grados armonicos y funcion tonal.</p>
      </div>

      <div className="sac-container chord-container">
        <div className="chord-control-bar notation-control-bar">
          <div className="chord-speed-control">
            <select value={playbackSpeedId} onChange={(event) => setPlaybackSpeedId(event.target.value)}>
              {PLAYBACK_SPEEDS.map((speed) => (
                <option key={speed.id} value={speed.id}>{speed.label}</option>
              ))}
            </select>
            <span
              className="chord-speed-help"
              data-tooltip="Controla arpegios: Lento separa mas las notas, Normal mantiene el pulso base y Rapido las acerca."
              aria-label="Controla la velocidad de arpegios."
              tabIndex="0"
            >
              <SpeedHelpIcon />
            </span>
          </div>
          <span className="chord-control-spacer" aria-hidden="true" />
        </div>

        <section className="chord-panel">
          <div className="chord-field-grid chord-field-grid-notation">
            <label>
              <span>Tonalidad</span>
              <select value={keyId} onChange={(event) => setKeyId(event.target.value)}>
                {CHORD_ROOTS.map((root) => (
                  <option key={root.id} value={root.id}>{root.label} / {root.id}</option>
                ))}
              </select>
            </label>
            <label>
              <span>Acorde</span>
              <select value={degreeIndex} onChange={(event) => setDegreeIndex(Number(event.target.value))}>
                {MAJOR_KEY_CHORDS.map((item, index) => {
                  const chord = buildDiatonicChord(keyId, item)
                  return (
                    <option key={`${item.degree}-${index}`} value={index}>
                      {item.degree} - {buildInternationalChordSymbol(chord.root.id, chord.type)}
                    </option>
                  )
                })}
              </select>
            </label>
          </div>
          <div className="chord-explore-actions">
            <div className="chord-train-audio-actions">
              <PlaybackButtons
                onPlay={() => playChord(visibleChord)}
                onUp={() => playArpeggio(visibleChord, 'up')}
                onDown={() => playArpeggio(visibleChord, 'down')}
              />
            </div>
          </div>
        </section>

        <NotationSummary
          chord={visibleChord}
          degreeItem={visibleDegree}
        />
        <PianoKeyboard
          className="chord-keyboard"
          activeNotes={activeNotes}
          soundMode={soundMode}
          noteSystem="international"
          onSoundModeChange={onSoundModeChange}
          onPlayNote={playSingleNote}
          ariaLabel="Teclado visual"
        />
      </div>
    </div>
  )
}
