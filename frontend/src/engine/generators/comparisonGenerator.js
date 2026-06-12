const CHROMATIC_NOTES = [
  { note: 'C4', semitone: 0 },
  { note: 'C#4', semitone: 1 },
  { note: 'D4', semitone: 2 },
  { note: 'D#4', semitone: 3 },
  { note: 'E4', semitone: 4 },
  { note: 'F4', semitone: 5 },
  { note: 'F#4', semitone: 6 },
  { note: 'G4', semitone: 7 },
  { note: 'G#4', semitone: 8 },
  { note: 'A4', semitone: 9 },
  { note: 'A#4', semitone: 10 },
  { note: 'B4', semitone: 11 },
  { note: 'C5', semitone: 12 },
]

function randomInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min
}

function noteToFrequency(noteInfo) {
  return Number((440 * Math.pow(2, (noteInfo.semitone - 9) / 12)).toFixed(2))
}

function noteToKind(noteInfo) {
  if (noteInfo.semitone <= 4) return 'grave'
  if (noteInfo.semitone >= 9) return 'agudo'
  return 'medio'
}

function pickNotePair(difficulty, options = {}) {
  const gap = options.gap ?? (difficulty === 'hard' ? randomInt(0, 2) : difficulty === 'medium' ? randomInt(1, 3) : randomInt(2, 4))
  const minIndex = Math.max(options.minIndex || 0, 0)
  const maxIndex = Math.min(options.maxIndex || CHROMATIC_NOTES.length - 1, CHROMATIC_NOTES.length - 1)

  if (gap === 0) {
    const index = randomInt(minIndex, maxIndex)
    return [CHROMATIC_NOTES[index], CHROMATIC_NOTES[index], gap]
  }

  const direction = Math.random() >= 0.5 ? 1 : -1
  const firstMin = direction > 0 ? minIndex : minIndex + gap
  const firstMax = direction > 0 ? maxIndex - gap : maxIndex
  const firstIndex = randomInt(firstMin, firstMax)
  const secondIndex = firstIndex + direction * gap
  return [CHROMATIC_NOTES[firstIndex], CHROMATIC_NOTES[secondIndex], gap]
}

function getPairOptions({ day, difficulty }) {
  if (day === 3) {
    return Math.random() < 0.45
      ? { gap: 0, minIndex: 2, maxIndex: 9 }
      : { gap: difficulty === 'easy' ? randomInt(2, 4) : randomInt(1, 3), minIndex: 1, maxIndex: 10 }
  }
  if (day === 9) return { gap: randomInt(1, 4), minIndex: 0, maxIndex: 12 }
  if (day === 12 || day === 15) return { gap: difficulty === 'hard' ? randomInt(1, 3) : randomInt(1, 2), minIndex: 1, maxIndex: 11 }
  return {}
}

function getComparisonMode({ day, gap }) {
  if (day === 3) return 'same_or_different'
  if (day === 4 || day === 9) return 'higher'
  if (gap === 0) return 'same_or_different'
  return Math.random() < 0.35 ? 'same_or_different' : 'higher'
}

function buildTone(noteInfo) {
  return {
    frequency: noteToFrequency(noteInfo),
    kind: noteToKind(noteInfo),
    note: noteInfo.note,
  }
}

export function comparisonGenerator({ id, difficulty, day, concept }) {
  const [firstNote, secondNote, gap] = pickNotePair(difficulty, getPairOptions({ day, difficulty }))
  const mode = getComparisonMode({ day, gap })

  if (mode === 'same_or_different') {
    const isSame = firstNote.semitone === secondNote.semitone
    return {
      id,
      type: 'comparison',
      question: '¿Son iguales o distintos?',
      audio: [firstNote.semitone, secondNote.semitone],
      options: [
        { value: 'Iguales', label: 'Iguales' },
        { value: 'Distintos', label: 'Distintos' },
      ],
      correctAnswer: isSame ? 'Iguales' : 'Distintos',
      audioData: {
        mode: 'pair',
        gapMs: 320,
        tones: [buildTone(firstNote), buildTone(secondNote)],
      },
      meta: {
        difficulty,
        concept: concept || 'comparacion_altura',
        gap,
        intervalSemitones: gap,
      },
    }
  }

  return {
    id,
    type: 'comparison',
    question: day === 9 ? '¿Cuál de las dos notas cercanas es más aguda?' : '¿Cuál es más agudo?',
    audio: [firstNote.semitone, secondNote.semitone],
    options: [
      { value: 'Primero', label: 'Primero' },
      { value: 'Segundo', label: 'Segundo' },
    ],
    correctAnswer: firstNote.semitone >= secondNote.semitone ? 'Primero' : 'Segundo',
    audioData: {
      mode: 'pair',
      gapMs: day === 9 ? 420 : 320,
      tones: [buildTone(firstNote), buildTone(secondNote)],
    },
    meta: {
      difficulty,
      concept: concept || 'comparacion_altura',
      gap,
      intervalSemitones: gap,
    },
  }
}
