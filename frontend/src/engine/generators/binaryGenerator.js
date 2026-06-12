const NOTE_POOLS = {
  easy: {
    grave: ['C3', 'D3', 'E3'],
    agudo: ['G4', 'A4', 'B4', 'C5'],
  },
  medium: {
    grave: ['G3', 'A3', 'B3'],
    agudo: ['E4', 'F4', 'G4', 'A4'],
  },
  hard: {
    grave: ['A3', 'B3'],
    agudo: ['D4', 'E4', 'F4'],
  },
}

const NOTE_SEMITONES_FROM_A4 = {
  C3: -21,
  D3: -19,
  E3: -17,
  G3: -14,
  A3: -12,
  B3: -10,
  D4: -7,
  E4: -5,
  F4: -4,
  G4: -2,
  A4: 0,
  B4: 2,
  C5: 3,
}

function pick(items) {
  return items[Math.floor(Math.random() * items.length)]
}

function noteToFrequency(note) {
  return Number((440 * Math.pow(2, (NOTE_SEMITONES_FROM_A4[note] || 0) / 12)).toFixed(2))
}

export function binaryGenerator({ id, difficulty, concept }) {
  const pools = NOTE_POOLS[difficulty] || NOTE_POOLS.medium
  const answer = Math.random() >= 0.5 ? 'grave' : 'agudo'
  const note = pick(pools[answer])
  const frequency = noteToFrequency(note)

  return {
    id,
    type: 'binary',
    question: '¿Es grave o agudo?',
    audio: [frequency],
    options: [
      { value: 'grave', label: 'Grave' },
      { value: 'agudo', label: 'Agudo' },
    ],
    correctAnswer: answer,
    audioData: {
      mode: 'single',
      tones: [{ frequency, kind: answer, note }],
    },
    meta: {
      difficulty,
      concept: concept || 'altura_basica',
    },
  }
}
