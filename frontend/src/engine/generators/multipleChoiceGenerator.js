const REGISTER_NOTE_POOLS = {
  easy: {
    grave: ['C3', 'E3', 'G3'],
    medio: ['B3', 'C4', 'C#4'],
    agudo: ['E4', 'G4', 'A4', 'C5'],
  },
  medium: {
    grave: ['G3', 'A3'],
    medio: ['B3', 'C4', 'C#4'],
    agudo: ['D4', 'E4', 'F4', 'G4'],
  },
  hard: {
    grave: ['A3'],
    medio: ['B3', 'C4', 'C#4'],
    agudo: ['D4', 'E4'],
  },
}

const NOTE_SEMITONES_FROM_A4 = {
  C3: -21,
  E3: -17,
  G3: -14,
  A3: -12,
  B3: -10,
  C4: -9,
  'C#4': -8,
  D4: -7,
  E4: -5,
  F4: -4,
  G4: -2,
  A4: 0,
  C5: 3,
}

const REGISTER_TO_OPTION = {
  grave: 'A',
  medio: 'B',
  agudo: 'C',
}

const REGISTER_TO_KIND = {
  grave: 'grave',
  medio: 'medio',
  agudo: 'agudo',
}

function pick(items) {
  return items[Math.floor(Math.random() * items.length)]
}

function noteToFrequency(note) {
  return Number((440 * Math.pow(2, (NOTE_SEMITONES_FROM_A4[note] || 0) / 12)).toFixed(2))
}

function pickRegisterByDifficulty(difficulty) {
  if (difficulty === 'hard') {
    return Math.random() < 0.55 ? 'medio' : (Math.random() < 0.5 ? 'grave' : 'agudo')
  }
  return pick(['grave', 'medio', 'agudo'])
}

export function multipleChoiceGenerator({ id, difficulty, concept }) {
  const register = pickRegisterByDifficulty(difficulty)
  const pools = REGISTER_NOTE_POOLS[difficulty] || REGISTER_NOTE_POOLS.medium
  const note = pick(pools[register])
  const frequency = noteToFrequency(note)

  return {
    id,
    type: 'multiple_choice',
    question: 'A = Grave, B = Medio, C = Agudo',
    audio: [frequency],
    options: [
      { value: 'A', label: 'A' },
      { value: 'B', label: 'B' },
      { value: 'C', label: 'C' },
    ],
    correctAnswer: REGISTER_TO_OPTION[register],
    audioData: {
      mode: 'single',
      tones: [{ frequency, kind: REGISTER_TO_KIND[register], note }],
    },
    meta: {
      difficulty,
      concept: concept || 'clasificacion_registro',
    },
  }
}
