import { formatNoteLabel } from '../utils/notes'
import { createKeyboardRange } from '../utils/chords'

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
const SOUND_OPTIONS = [
  { id: 'piano', label: 'Piano' },
  { id: 'organ', label: 'Órgano' },
  { id: 'bass', label: 'Bajo' },
]

function noteToMidi(noteName) {
  const match = String(noteName || '').match(/^([A-G]#?)(-?\d+)$/)
  if (!match) return null

  const [, note, octave] = match
  const pitchClass = NOTE_NAMES.indexOf(note)
  if (pitchClass < 0) return null

  return (Number(octave) + 1) * 12 + pitchClass
}

function normalizeKeys(notes) {
  if (!Array.isArray(notes) || notes.length === 0) return createKeyboardRange()

  return notes
    .map((noteName) => {
      const toneNote = typeof noteName === 'string' ? noteName : noteName?.toneNote
      const midi = typeof noteName === 'object' && Number.isInteger(noteName?.midi)
        ? noteName.midi
        : noteToMidi(toneNote)
      if (!toneNote || midi === null) return null

      const note = toneNote.replace(/-?\d+$/, '')
      return {
        midi,
        note,
        toneNote,
        label: formatNoteLabel(toneNote, { showOctave: true }),
        isBlack: note.includes('#'),
      }
    })
    .filter(Boolean)
}

function normalizeActiveNotes(activeNotes) {
  return activeNotes.reduce((sets, item) => {
    if (typeof item === 'string') {
      sets.toneNotes.add(item)
      const midi = noteToMidi(item)
      if (midi !== null) sets.midi.add(midi)
      return sets
    }

    if (Number.isInteger(item?.midi)) sets.midi.add(item.midi)
    if (item?.toneNote) sets.toneNotes.add(item.toneNote)
    return sets
  }, { midi: new Set(), toneNotes: new Set() })
}

export function PianoSoundIcon({ mode }) {
  if (mode === 'organ') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <path d="M5 10h14v9H5z" />
        <path d="M7 10V5h2v5" />
        <path d="M11 10V3h2v7" />
        <path d="M15 10V6h2v4" />
        <path d="M7 15h10" />
        <path d="M8 15v4" />
        <path d="M11 15v4" />
        <path d="M14 15v4" />
      </svg>
    )
  }

  if (mode === 'bass') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <path d="M15 3h4" />
        <path d="M17 3v11" />
        <path d="M17 6h2" />
        <path d="M17 9h2" />
        <path d="M7 14c-2.3.5-3.5 2-3 3.8.5 2.1 3.4 3.1 5.6 1.4 1.1-.8 1.8-.9 3-.7 1.6.3 3-.6 3.2-2 .2-1.5-1-2.7-2.8-2.9" />
        <path d="M10 13.5 17 7" />
        <path d="M7.5 17.2h.1" />
      </svg>
    )
  }

  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M4 7h16v10H4z" />
      <path d="M6 17v-6" />
      <path d="M9 17v-6" />
      <path d="M12 17v-6" />
      <path d="M15 17v-6" />
      <path d="M18 17v-6" />
      <path d="M7.5 7v5" />
      <path d="M10.5 7v5" />
      <path d="M16.5 7v5" />
    </svg>
  )
}

export default function PianoKeyboard({
  notes,
  activeNotes = [],
  draggedNote = '',
  draggable = false,
  dragDisabled = false,
  className = '',
  ariaLabel = 'Piano virtual',
  soundMode = 'piano',
  noteSystem = 'latin',
  onSoundModeChange,
  onPlayNote,
  onDragStartNote,
  onDragEndNote,
}) {
  const keys = normalizeKeys(notes)
  const active = normalizeActiveNotes(activeNotes)
  const whiteKeys = keys.filter((key) => !key.isBlack)
  const blackKeys = keys
    .filter((key) => key.isBlack)
    .map((key) => ({
      ...key,
      offset: whiteKeys.findIndex((whiteKey) => whiteKey.midi > key.midi),
    }))
  const canDrag = draggable && !dragDisabled

  function getKeyClass(key, color) {
    return [
      'piano-key',
      `piano-key-${color}`,
      active.midi.has(key.midi) || active.toneNotes.has(key.toneNote) ? 'piano-key-active' : '',
      draggedNote === key.toneNote ? 'piano-key-dragging' : '',
      canDrag ? 'piano-key-draggable' : '',
    ].filter(Boolean).join(' ')
  }

  function handleDragStart(event, key) {
    if (!canDrag) {
      event.preventDefault()
      return
    }
    event.dataTransfer.setData('text/plain', key.toneNote)
    event.dataTransfer.effectAllowed = 'copy'
    onDragStartNote?.(key.toneNote)
  }

  function renderKey(key, color) {
    return (
      <button
        key={key.midi}
        type="button"
        className={getKeyClass(key, color)}
        style={color === 'black' ? { left: `calc(${key.offset} * (100% / ${whiteKeys.length}))` } : undefined}
        title={formatNoteLabel(key.toneNote, { showOctave: true, system: noteSystem })}
        aria-label={formatNoteLabel(key.toneNote, { showOctave: true, system: noteSystem })}
        draggable={draggable}
        onClick={() => onPlayNote?.(key.toneNote)}
        onDoubleClick={() => onPlayNote?.(key.toneNote)}
        onDragStart={(event) => handleDragStart(event, key)}
        onDragEnd={() => onDragEndNote?.()}
      >
        {color === 'white' && <span>{formatNoteLabel(key.toneNote, { system: noteSystem })}</span>}
      </button>
    )
  }

  return (
    <div
      className={`piano-keyboard ${className}`.trim()}
      style={{ '--piano-white-count': whiteKeys.length }}
      role="group"
      aria-label={ariaLabel}
    >
      {onSoundModeChange && (
        <div className="piano-sound-selector" aria-label="Sonido del piano">
          {SOUND_OPTIONS.map((option) => (
            <button
              key={option.id}
              type="button"
              className={`piano-sound-button piano-sound-${option.id} ${soundMode === option.id ? 'active' : ''}`.trim()}
              title={option.label}
              aria-label={option.label}
              aria-pressed={soundMode === option.id}
              onClick={() => onSoundModeChange(option.id)}
            >
              <PianoSoundIcon mode={option.id} />
            </button>
          ))}
        </div>
      )}
      <div className="piano-white-keys">
        {whiteKeys.map((key) => renderKey(key, 'white'))}
      </div>
      <div className="piano-black-keys">
        {blackKeys.map((key) => renderKey(key, 'black'))}
      </div>
    </div>
  )
}
