import { COURSE_DAYS, getModuleForDay } from '../data/courseDays.js'
import { binaryGenerator } from './generators/binaryGenerator.js'
import { multipleChoiceGenerator } from './generators/multipleChoiceGenerator.js'
import { comparisonGenerator } from './generators/comparisonGenerator.js'

const NOTE_FREQUENCIES = {
  C4: 261.63,
  'C#4': 277.18,
  D4: 293.66,
  'D#4': 311.13,
  E4: 329.63,
  F4: 349.23,
  'F#4': 369.99,
  G4: 392,
  'G#4': 415.3,
  A4: 440,
  'A#4': 466.16,
  B4: 493.88,
  C5: 523.25,
}

const SCALE_NOTES = ['C4', 'D4', 'E4', 'F4', 'G4', 'A4', 'B4', 'C5']
const PIANO_VISIBLE_NOTES = ['C4', 'C#4', 'D4', 'D#4', 'E4', 'F4', 'F#4', 'G4', 'G#4', 'A4', 'A#4', 'B4', 'C5']
const INTERVALS = [
  { label: '2a', semitones: 2 },
  { label: '3a', semitones: 4 },
  { label: '4a', semitones: 5 },
  { label: '5a', semitones: 7 },
  { label: '6a', semitones: 9 },
  { label: '7a', semitones: 11 },
  { label: '8a', semitones: 12 },
]
const CHORDS = {
  mayor: [0, 4, 7],
  menor: [0, 3, 7],
  disminuido: [0, 3, 6],
  aumentado: [0, 4, 8],
}

export const ALL_TYPES = [
  'binary',
  'comparison',
  'multiple_choice',
  'sequence',
  'piano_answer',
  'melodic_blocks',
  'rhythm_tap',
  'chord_quality',
  'boss_battle',
]

function shuffle(items) {
  const copy = [...items]
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1))
    ;[copy[index], copy[swapIndex]] = [copy[swapIndex], copy[index]]
  }
  return copy
}

function pick(items) {
  return items[Math.floor(Math.random() * items.length)]
}

function noteToFrequency(note) {
  return NOTE_FREQUENCIES[note] || NOTE_FREQUENCIES.C4
}

function transposeFrequency(rootFrequency, semitones) {
  return Number((rootFrequency * Math.pow(2, semitones / 12)).toFixed(2))
}

function buildConcept(type) {
  const concepts = {
    binary: 'grave_vs_agudo',
    comparison: 'comparacion',
    multiple_choice: 'seleccion_auditiva',
    sequence: 'memoria_auditiva',
    piano_answer: 'piano_virtual',
    melodic_blocks: 'bloques_melodicos',
    rhythm_tap: 'ritmo',
    chord_quality: 'acordes',
    boss_battle: 'integracion',
  }
  return concepts[type] || 'general'
}

const MODULE_1_SEQUENCE_PATTERNS = {
  6: [
    ['C4', 'D4'],
    ['C4', 'E4'],
    ['D4', 'E4'],
    ['F4', 'G4'],
    ['F4', 'A4'],
    ['B4', 'A4'],
    ['B4', 'C5'],
    ['G4', 'E4'],
    ['E4', 'F4'],
    ['A4', 'G4'],
    ['D4', 'F4'],
  ],
  7: [
    ['C4', 'D4', 'E4'],
    ['D4', 'E4', 'F4'],
    ['F4', 'G4', 'A4'],
    ['G4', 'A4', 'B4'],
    ['A4', 'B4', 'C5'],
    ['C4', 'E4', 'G4'],
    ['D4', 'F4', 'G4'],
    ['E4', 'G4', 'A4'],
  ],
  8: [
    ['C5', 'B4', 'A4'],
    ['B4', 'A4', 'G4'],
    ['G4', 'F4', 'E4'],
    ['A4', 'G4', 'E4'],
    ['G4', 'E4', 'C4'],
    ['F4', 'E4', 'D4'],
    ['A4', 'F4', 'E4'],
    ['C5', 'A4', 'G4'],
  ],
  11: [
    ['C4', 'E4', 'G4'],
    ['C4', 'D4', 'F4'],
    ['B4', 'G4', 'A4'],
    ['C5', 'B4', 'A4'],
    ['F4', 'G4', 'E4'],
    ['D4', 'F4', 'E4'],
    ['E4', 'G4', 'F4'],
    ['A4', 'G4', 'B4'],
  ],
  12: [
    ['C4', 'D4', 'E4'],
    ['F4', 'G4', 'A4'],
    ['G4', 'E4', 'F4'],
    ['B4', 'C5', 'A4'],
    ['C4', 'E4', 'G4'],
    ['D4', 'F4', 'E4'],
    ['A4', 'G4', 'E4'],
  ],
  13: [
    ['C4', 'D4', 'E4', 'G4'],
    ['D4', 'E4', 'F4', 'A4'],
    ['F4', 'G4', 'A4', 'G4'],
    ['B4', 'G4', 'A4', 'C5'],
    ['C5', 'B4', 'A4', 'G4'],
    ['C4', 'E4', 'G4', 'A4'],
    ['E4', 'F4', 'G4', 'E4'],
    ['A4', 'G4', 'E4', 'F4'],
  ],
  14: [
    ['C4', 'D4', 'E4', 'G4', 'A4'],
    ['D4', 'E4', 'F4', 'G4', 'A4'],
    ['G4', 'E4', 'F4', 'A4', 'G4'],
    ['C5', 'B4', 'A4', 'G4', 'E4'],
    ['B4', 'C5', 'B4', 'A4', 'G4'],
    ['C4', 'E4', 'G4', 'F4', 'D4'],
    ['F4', 'A4', 'G4', 'E4', 'F4'],
    ['A4', 'G4', 'E4', 'D4', 'F4'],
  ],
  15: [
    ['C4', 'D4', 'E4', 'G4'],
    ['F4', 'G4', 'A4', 'C5'],
    ['C5', 'B4', 'A4', 'G4'],
    ['B4', 'G4', 'A4', 'C5'],
    ['C4', 'E4', 'G4', 'A4', 'G4'],
    ['D4', 'F4', 'E4', 'G4'],
    ['A4', 'G4', 'E4', 'F4', 'D4'],
  ],
}

function getModule1SequencePatterns(day, difficulty) {
  if (MODULE_1_SEQUENCE_PATTERNS[day]) return MODULE_1_SEQUENCE_PATTERNS[day]
  if (difficulty === 'easy') {
    return [
      ['C4', 'D4'],
      ['E4', 'D4'],
      ['F4', 'G4'],
      ['G4', 'E4'],
    ]
  }
  if (difficulty === 'hard') {
    return MODULE_1_SEQUENCE_PATTERNS[14]
  }
  return MODULE_1_SEQUENCE_PATTERNS[11]
}

function sequenceGenerator({ id, difficulty, day, month, concept }) {
  const patterns = month === 1
    ? getModule1SequencePatterns(day, difficulty)
    : difficulty === 'easy'
      ? [
          ['C4', 'D4'],
          ['E4', 'D4'],
        ]
      : difficulty === 'hard'
        ? [
            ['C4', 'E4', 'G4', 'C5', 'B4'],
            ['G4', 'F4', 'E4', 'D4', 'C4'],
            ['C4', 'D4', 'F4', 'E4', 'G4'],
            ['E4', 'G4', 'F4', 'A4', 'G4'],
          ]
        : [
          ['C4', 'D4', 'E4'],
          ['E4', 'D4', 'C4'],
          ['C4', 'E4', 'G4'],
        ]
  const answerPattern = pick(patterns)
  const answer = answerPattern.join('-')
  const options = shuffle(patterns).map((pattern) => ({
    value: pattern.join('-'),
    label: pattern.map((note) => note.replace('4', '').replace('5', "'")).join(' - '),
  }))

  return {
    id,
    type: 'sequence',
    question: 'Escucha la secuencia y elige el patrón correcto.',
    options,
    correctAnswer: answer,
    audioData: {
      mode: 'sequence',
      gapMs: difficulty === 'hard' ? 190 : difficulty === 'easy' ? 380 : 300,
      tones: answerPattern.map((note) => ({ frequency: noteToFrequency(note), note })),
    },
    meta: { difficulty, day, month, concept: concept || 'secuencia' },
  }
}

function pianoAnswerGenerator({ id, difficulty, day, month, concept }) {
  if (month === 1 && day === 10) {
    const prompts = [
      { sequence: ['C4', 'D4'], targetIndex: 1, label: 'última nota' },
      { sequence: ['D4', 'E4'], targetIndex: 1, label: 'última nota' },
      { sequence: ['F4', 'G4'], targetIndex: 1, label: 'última nota' },
      { sequence: ['B4', 'A4'], targetIndex: 1, label: 'última nota' },
      { sequence: ['F4', 'G4', 'A4'], targetIndex: 1, label: 'segunda nota' },
      { sequence: ['D4', 'F4', 'E4'], targetIndex: 1, label: 'segunda nota' },
      { sequence: ['B4', 'C5'], targetIndex: 1, label: 'última nota' },
      { sequence: ['G4', 'E4', 'F4'], targetIndex: 1, label: 'segunda nota' },
      { sequence: ['A4', 'G4', 'E4'], targetIndex: 1, label: 'segunda nota' },
      { sequence: ['C5', 'B4', 'A4'], targetIndex: 2, label: 'última nota' },
      { sequence: ['C4', 'E4', 'G4'], targetIndex: 2, label: 'última nota' },
      { sequence: ['E4', 'F4', 'G4'], targetIndex: 2, label: 'última nota' },
      { sequence: ['F4', 'A4', 'G4'], targetIndex: 2, label: 'última nota' },
      { sequence: ['B4', 'C5', 'A4'], targetIndex: 2, label: 'última nota' },
    ]
    const prompt = pick(prompts)
    const note = prompt.sequence[prompt.targetIndex]
    return {
      id,
      type: 'piano_answer',
      question: `Escucha la secuencia y toca la ${prompt.label} en el piano virtual.`,
      options: [],
      correctAnswer: note,
      piano: {
        notes: PIANO_VISIBLE_NOTES,
        targetNote: note,
      },
      audioData: {
        mode: 'sequence',
        gapMs: 300,
        tones: prompt.sequence.map((item) => ({ frequency: noteToFrequency(item), note: item })),
      },
      meta: { difficulty, day, month, concept: concept || 'eco_auditivo', sequence: prompt.sequence, targetIndex: prompt.targetIndex },
    }
  }

  const pool = difficulty === 'easy'
    ? SCALE_NOTES.slice(0, 3)
    : difficulty === 'hard'
      ? SCALE_NOTES
      : SCALE_NOTES.slice(0, 6)
  const note = pick(pool)
  return {
    id,
    type: 'piano_answer',
    question: 'Escucha la nota y tócala en el piano virtual.',
    options: [],
    correctAnswer: note,
    piano: {
      notes: PIANO_VISIBLE_NOTES,
      targetNote: note,
    },
    audioData: {
      mode: 'single',
      tones: [{ frequency: noteToFrequency(note), note }],
    },
    meta: { difficulty, day, month, concept: concept || 'piano' },
  }
}

function melodicBlocksGenerator({ id, difficulty, day, month, concept }) {
  const easyBlocks = [
    { id: 'A', label: 'Bloque A', notes: ['C4', 'D4'] },
    { id: 'B', label: 'Bloque B', notes: ['E4', 'D4'] },
    { id: 'C', label: 'Bloque C', notes: ['C4', 'E4'] },
  ]
  const mediumBlocks = [
    { id: 'A', label: 'Do-Re-Mi', notes: ['C4', 'D4', 'E4'] },
    { id: 'B', label: 'Mi-Re-Do', notes: ['E4', 'D4', 'C4'] },
    { id: 'C', label: 'Do-Mi-Sol', notes: ['C4', 'E4', 'G4'] },
    { id: 'D', label: 'Sol-Mi-Do', notes: ['G4', 'E4', 'C4'] },
  ]
  const hardBlocks = [
    ...mediumBlocks,
    { id: 'E', label: 'Bloque E', notes: ['D4', 'F4', 'E4'] },
    { id: 'F', label: 'Bloque F', notes: ['A4', 'G4', 'E4'] },
  ]
  const blocks = difficulty === 'easy' ? easyBlocks : difficulty === 'hard' ? hardBlocks : mediumBlocks
  const targetLength = difficulty === 'easy' ? 1 : difficulty === 'hard' ? 3 : 2
  const targetBlocks = shuffle(blocks).slice(0, targetLength)
  const answer = targetBlocks.map((block) => block.id).join('-')
  return {
    id,
    type: 'melodic_blocks',
    question: targetLength > 1 ? 'Escucha cada bloque y ordénalos según la frase.' : 'Escucha cada bloque y elige el fragmento que coincide.',
    options: blocks.map((block) => ({ value: block.id, label: block.label })),
    correctAnswer: answer,
    melodicBlocks: {
      blocks,
      targetLength,
    },
    audioData: {
      mode: 'sequence',
      gapMs: difficulty === 'hard' ? 180 : 240,
      tones: targetBlocks.flatMap((block) => block.notes.map((note) => ({ frequency: noteToFrequency(note), note }))),
    },
    meta: { difficulty, day, month, concept: concept || 'bloques_melódicos' },
  }
}

function rhythmTapGenerator({ id, difficulty, day, month, concept }) {
  const patterns = difficulty === 'easy'
    ? [
        { id: 'steady', label: '4 pulsos iguales', beats: [1, 1, 1, 1] },
        { id: 'half', label: 'Largo - largo', beats: [1, 0, 1, 0] },
      ]
    : difficulty === 'hard'
      ? [
        { id: 'sync', label: 'Pulso con silencio', beats: [1, 0, 1, 1, 0.5, 0.5] },
        { id: 'eighths', label: 'Corcheas al centro', beats: [1, 1, 0.5, 0.5, 1, 0] },
        { id: 'gap', label: 'Silencio interno', beats: [1, 1, 0, 1, 0.5, 1] },
        { id: 'turn', label: 'Variacion final', beats: [1, 0.5, 0.5, 0, 1, 1] },
      ]
      : [
        { id: 'sync', label: 'Pulso con silencio', beats: [1, 0, 1, 1] },
        { id: 'eighths', label: 'Corcheas al centro', beats: [1, 1, 0.5, 0.5, 1] },
        { id: 'gap', label: 'Silencio interno', beats: [1, 1, 0, 1] },
      ]
  const pattern = pick(patterns)
  return {
    id,
    type: 'rhythm_tap',
    question: 'Escucha el patrón y marca la opción rítmica correcta.',
    options: patterns.map((item) => ({ value: item.id, label: item.label })),
    correctAnswer: pattern.id,
    rhythm: pattern,
    audioData: {
      mode: 'rhythm',
      gapMs: 180,
      tones: pattern.beats.map((beat) => ({
        frequency: beat === 0 ? 0 : beat === 0.5 ? 880 : 440,
        duration: beat === 0.5 ? '8n' : '16n',
        rest: beat === 0,
      })),
    },
    meta: { difficulty, day, month, concept: concept || 'ritmo' },
  }
}

function chordQualityGenerator({ id, difficulty, day, month, concept }) {
  const qualities = difficulty === 'easy'
    ? ['mayor', 'menor']
    : difficulty === 'hard'
      ? Object.keys(CHORDS)
      : ['mayor', 'menor', 'disminuido']
  const quality = pick(qualities)
  const root = pick(['C4', 'D4', 'E4', 'F4'])
  const rootFrequency = noteToFrequency(root)
  return {
    id,
    type: 'chord_quality',
    question: '¿Qué cualidad de acorde escuchas?',
    options: qualities.map((item) => ({ value: item, label: item[0].toUpperCase() + item.slice(1) })),
    correctAnswer: quality,
    audioData: {
      mode: 'chord',
      gapMs: 120,
      tones: CHORDS[quality].map((semitones) => ({ frequency: transposeFrequency(rootFrequency, semitones) })),
    },
    meta: { difficulty, day, month, concept: concept || 'acordes', root, quality },
  }
}

function intervalChoiceGenerator({ id, difficulty, day, month, concept }) {
  const activeIntervals = difficulty === 'easy'
    ? INTERVALS.slice(0, 3)
    : difficulty === 'hard'
      ? INTERVALS
      : INTERVALS.slice(0, 5)
  const interval = pick(activeIntervals)
  const rootFrequency = noteToFrequency(pick(['C4', 'D4', 'E4']))
  const harmonic = month === 2 && difficulty === 'hard' && Math.random() > 0.5
  return {
    id,
    type: 'multiple_choice',
    question: harmonic ? '¿Qué intervalo armónico escuchas?' : '¿Qué intervalo melódico escuchas?',
    options: activeIntervals.map((item) => ({ value: item.label, label: item.label })),
    correctAnswer: interval.label,
    audioData: {
      mode: harmonic ? 'chord' : 'pair',
      gapMs: 320,
      tones: [
        { frequency: rootFrequency },
        { frequency: transposeFrequency(rootFrequency, interval.semitones) },
      ],
    },
    meta: { difficulty, day, month, concept: concept || 'intervalos' },
  }
}

function bossBattleGenerator(params) {
  const dayTypes = getAllowedExerciseTypesByDay(params.day, params.month).filter((type) => type !== 'boss_battle')
  const type = pick(dayTypes.length > 0 ? dayTypes : ['binary', 'comparison', 'multiple_choice'])
  const exercise = generateByType(type, { ...params, type })
  return {
    ...exercise,
    id: params.id,
    type: exercise.type,
    bossBattle: true,
    prompt: 'Boss Battle: responde con precisión para mantener tu racha.',
    meta: {
      ...(exercise.meta || {}),
      concept: 'boss_battle',
      sourceType: type,
    },
  }
}

const ACTIVE_GENERATORS = {
  binary: binaryGenerator,
  comparison: comparisonGenerator,
  multiple_choice: intervalChoiceGenerator,
  sequence: sequenceGenerator,
  piano_answer: pianoAnswerGenerator,
  melodic_blocks: melodicBlocksGenerator,
  rhythm_tap: rhythmTapGenerator,
  chord_quality: chordQualityGenerator,
  boss_battle: bossBattleGenerator,
}

function generateByType(type, params) {
  if (type === 'multiple_choice' && params.month === 1) {
    return multipleChoiceGenerator(params)
  }
  const generator = ACTIVE_GENERATORS[type] || ACTIVE_GENERATORS.binary
  return generator(params)
}

function getDayInModule(day) {
  const moduleData = getModuleForDay(day)
  return day - moduleData.startDay + 1
}

export function getBlock(day) {
  const dayInModule = getDayInModule(day)
  if (dayInModule <= 5) return 1
  if (dayInModule <= 10) return 2
  return 3
}

export function getDifficulty(day) {
  const dayData = COURSE_DAYS.find((item) => item.day === day)
  if (dayData?.difficulty) return dayData.difficulty
  const block = getBlock(day)
  if (block === 1) return 'easy'
  if (block === 2) return 'medium'
  return 'hard'
}

export function getAllowedExerciseTypesByDay(day, month) {
  const dayData = COURSE_DAYS.find((item) => item.day === day)
  if (Array.isArray(dayData?.allowedExerciseTypes) && dayData.allowedExerciseTypes.length > 0) {
    return dayData.allowedExerciseTypes
  }
  if (dayData?.exerciseType) return [dayData.exerciseType]
  const moduleData = getModuleForDay(day)
  return moduleData?.types || ['binary', 'comparison']
}

export function getAllowedExerciseTypes(block) {
  if (block === 1) return ['binary', 'comparison', 'piano_answer']
  if (block === 2) return ['comparison', 'sequence', 'piano_answer']
  return ['sequence', 'piano_answer', 'boss_battle']
}

export function getDayLearningPlan({ day, month }) {
  const dayData = COURSE_DAYS.find((item) => item.day === day)
  const moduleData = getModuleForDay(day)
  const type = dayData?.type || 'practice'
  const isTestLike = type === 'test' || type === 'final_test'
  return {
    type,
    day,
    month: month || moduleData.module,
    module: moduleData.module,
    moduleTitle: moduleData.title,
    block: getBlock(day),
    difficulty: dayData?.difficulty || getDifficulty(day),
    allowedExerciseTypes: getAllowedExerciseTypesByDay(day, month),
    title: dayData?.title,
    subtitle: dayData?.moduleObjective,
    intro: dayData?.explanation || dayData?.practice,
    sections: dayData?.sections,
    examples: dayData?.examples,
    tenDayPlan: dayData?.tenDayPlan,
    motivation: dayData?.motivation,
    summary: dayData?.summary,
    completionText: dayData?.completionText,
    metadata: {
      isTest: isTestLike,
      module: moduleData.module,
      exerciseType: dayData?.exerciseType,
    },
  }
}

function buildTypePool({ allowedTypes, isTest }) {
  const activeTypes = (Array.isArray(allowedTypes) && allowedTypes.length > 0 ? allowedTypes : ALL_TYPES)
    .filter((type) => Boolean(ACTIVE_GENERATORS[type]))
  if (!isTest) return activeTypes
  return activeTypes.flatMap((type) => (type === 'boss_battle' ? [type, type, type] : [type, type]))
}

function getExerciseSignature(exercise) {
  if (!exercise) return ''
  if (exercise.type === 'sequence') {
    return `sequence:${exercise.correctAnswer}`
  }
  if (exercise.type === 'piano_answer' && Array.isArray(exercise.meta?.sequence)) {
    return `piano_echo:${exercise.meta.sequence.join('-')}:${exercise.meta.targetIndex}`
  }
  if (exercise.type === 'comparison') {
    const tones = exercise.audioData?.tones || []
    const direction = tones[0]?.frequency >= tones[1]?.frequency ? 'down' : 'up'
    return `comparison:${exercise.meta?.intervalSemitones ?? exercise.meta?.gap ?? 'x'}:${direction}`
  }
  if (exercise.type === 'rhythm_tap') {
    return `rhythm:${exercise.rhythm?.id || exercise.correctAnswer}`
  }
  if (exercise.type === 'melodic_blocks') {
    return `melodic:${exercise.correctAnswer}`
  }
  if (exercise.type === 'chord_quality') {
    return `chord:${exercise.meta?.quality || exercise.correctAnswer}:${exercise.meta?.root || ''}`
  }
  const tones = exercise.audioData?.tones || []
  const toneSignature = tones.map((tone) => tone.note || Math.round((tone.frequency || 0) * 100) / 100).join(',')
  return `${exercise.type}:${exercise.correctAnswer}:${toneSignature}`
}

function countTrailingSignature(items, signature) {
  let count = 0
  for (let index = items.length - 1; index >= 0; index -= 1) {
    if (getExerciseSignature(items[index]) !== signature) break
    count += 1
  }
  return count
}

function wouldCreateExcessiveRepeat(items, exercise) {
  return countTrailingSignature(items, getExerciseSignature(exercise)) >= 2
}

function orderWithoutExcessiveRepeats(exercises) {
  const groups = new Map()
  for (const exercise of shuffle(exercises)) {
    const signature = getExerciseSignature(exercise)
    if (!groups.has(signature)) groups.set(signature, [])
    groups.get(signature).push(exercise)
  }
  const ordered = []

  while (groups.size > 0) {
    const candidates = Array.from(groups.entries()).sort((a, b) => b[1].length - a[1].length)
    const selected = candidates.find(([, items]) => !wouldCreateExcessiveRepeat(ordered, items[0])) || candidates[0]
    const [signature, items] = selected
    ordered.push(items.shift())
    if (items.length === 0) groups.delete(signature)
  }

  return ordered
}

export function generateExercises({
  day,
  month,
  count = 30,
  block,
  difficulty,
  allowedExerciseTypes,
  dayType = 'practice',
  isTest = false,
}) {
  const safeCount = Math.max(1, count)
  const safeDifficulty = difficulty || getDifficulty(day)
  const allowedTypes = allowedExerciseTypes || getAllowedExerciseTypesByDay(day, month)
  const typePool = buildTypePool({ allowedTypes, isTest })
  const exercises = []

  for (let index = 0; index < safeCount; index += 1) {
    let exercise = null
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const type = pick(typePool)
      const nextExercise = generateByType(type, {
        id: `d${day}-m${month}-${type}-${index + 1}`,
        type,
        day,
        month,
        block,
        difficulty: safeDifficulty,
        dayType,
        isTest,
        concept: buildConcept(type),
      })
      exercise = nextExercise
      if (!wouldCreateExcessiveRepeat(exercises, nextExercise)) break
    }
    exercises.push(exercise)
  }

  return orderWithoutExcessiveRepeats(exercises)
}

export function createLessonBlocks({ day, month, count = 30 }) {
  const exercises = generateExercises({ day, month, count })
  const perBlock = Math.floor(count / 3)
  return {
    easy: exercises.slice(0, perBlock),
    medium: exercises.slice(perBlock, perBlock * 2),
    hard: exercises.slice(perBlock * 2),
  }
}

export function pitchToHz(pitch) {
  const baseFreq = 130.81
  const semitones = (pitch - 1) * 2.4
  return baseFreq * Math.pow(2, semitones / 12)
}



