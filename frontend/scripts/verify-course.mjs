import assert from 'node:assert/strict'
import { COURSE_DAYS, COURSE_MODULES, COURSE_TESTS, TOTAL_DAYS } from '../src/data/courseDays.js'
import { generateExercises } from '../src/engine/exerciseEngine.js'

const REQUIRED_TYPES = new Set([
  'binary',
  'comparison',
  'multiple_choice',
  'sequence',
  'piano_answer',
  'melodic_blocks',
  'rhythm_tap',
  'chord_quality',
  'boss_battle',
])

assert.equal(TOTAL_DAYS, 90, 'course must expose 90 days')
assert.equal(COURSE_DAYS.length, 90, 'COURSE_DAYS must contain 90 entries')
assert.equal(COURSE_MODULES.length, 6, 'course must expose 6 modules')

for (const moduleData of COURSE_MODULES) {
  const days = COURSE_DAYS.filter((day) => day.module === moduleData.module)
  assert.equal(days.length, 15, `module ${moduleData.module} must contain 15 days`)
  assert.equal(days[0].day, moduleData.startDay, `module ${moduleData.module} start day mismatch`)
  assert.equal(days.at(-1).day, moduleData.endDay, `module ${moduleData.module} end day mismatch`)
}

const declaredTypes = new Set([
  ...COURSE_DAYS.map((day) => day.exerciseType),
  ...COURSE_TESTS.flatMap((test) => test.allowedExerciseTypes || []),
])
for (const type of REQUIRED_TYPES) {
  assert.ok(declaredTypes.has(type), `missing declared exercise type: ${type}`)
}

for (const day of COURSE_DAYS) {
  assert.ok(day.title, `day ${day.day} missing title`)
  assert.ok(day.objective, `day ${day.day} missing objective`)
  assert.ok(day.explanation, `day ${day.day} missing explanation`)
  assert.ok(day.exerciseType, `day ${day.day} missing exerciseType`)
  assert.ok(day.difficulty, `day ${day.day} missing difficulty`)
  assert.ok(day.module, `day ${day.day} missing module`)
}

for (const type of REQUIRED_TYPES) {
  const sampleDay = COURSE_DAYS.find((day) => day.exerciseType === type)
  const sampleTest = COURSE_TESTS.find((test) => (test.allowedExerciseTypes || []).includes(type))
  const source = sampleDay || sampleTest
  const [exercise] = generateExercises({
    day: source.day,
    month: source.module,
    count: 1,
    difficulty: source.difficulty,
    allowedExerciseTypes: [type],
    dayType: source.type,
    isTest: source.type === 'test' || source.type === 'final_test',
  })
  assert.ok(exercise, `generator did not return an exercise for ${type}`)
  if (type === 'boss_battle') {
    assert.equal(exercise.bossBattle, true, 'boss battle exercise must be flagged')
  } else {
    assert.equal(exercise.type, type, `unexpected type for ${type}`)
  }
  assert.ok(exercise.correctAnswer, `exercise ${type} missing correctAnswer`)
}

console.log('Course verification passed: 90 days, 6 modules, required exercise types available.')
