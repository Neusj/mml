import { useEffect, useRef, useState } from 'react'
import * as Tone from 'tone'
import { COURSE_DAYS, COURSE_MONTHS, COURSE_TESTS, MONTH_TESTS, FINAL_TEST, TOTAL_DAYS } from './data/courseDays'
import { generateExercises, getDayLearningPlan } from './engine/exerciseEngine'
import ChordTool from './pages/ChordTool'
import Metronome from './pages/Metronome'
import MusicalNotationTool from './pages/MusicalNotationTool'
import RhythmTrainer from './pages/RhythmTrainer'
import SingAndCompare from './pages/SingAndCompare'
import Tuner from './pages/Tuner'
import PianoKeyboard, { PianoSoundIcon } from './components/PianoKeyboard'
import { dispatchConfetti } from './utils/confetti'
import { getDefaultCoursePriceLabel, getLocalizedCoursePriceLabel } from './utils/localPrice'
import { formatPedagogicalNoteLabel, formatPedagogicalNoteSequence, getCourseNotationSystem } from './utils/musicalNotation'
import {
  DEFAULT_PIANO_SOUND_MODE,
  PIANO_SOUND_MODES,
  createBassSynth,
  createOrganSynth,
  createPianoSampler,
  getBassPlaybackValue,
} from './utils/audioInstruments'

const DISPLAY_TOTAL_DAYS = TOTAL_DAYS
const STORAGE_KEY = 'mml-course-progress-v1'
const UI_STORAGE_KEY = 'mml-course-ui-v2'
const DASHBOARD_STORAGE_KEY = 'mml-dashboard-stats-v1'
const PASSING_SCORE = 70
const TEST_MODE = true
const BLOCK_ORDER = ['easy', 'medium', 'hard']
const EXERCISES_PER_BLOCK = 8
const TOTAL_EXERCISES = BLOCK_ORDER.length * EXERCISES_PER_BLOCK
const INTEGRAL_BLOCK_KEY = 'integral'
const INTEGRAL_EXERCISES_PER_GROUP = 5
const INTEGRAL_TOTAL_EXERCISES = 15
const ANSWER_ADVANCE_DELAY_MS = 550
const TESTS_TAB_ID = 'tests'
const CONFIGURED_API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:82/api').replace(/\/$/, '')
const API_BASE_URL = resolveApiBaseUrl(CONFIGURED_API_BASE_URL)
const COURSE_PRODUCT_SLUG = 'entrena-tu-oido-90-dias'
const PROTECTED_SCREENS = new Set(['days', 'lesson', 'sing-and-compare', 'tuner', 'metronome', 'chords', 'musical-notation', 'rhythm-trainer'])

const COURSE_MONTH_TABS = [
  ...COURSE_MONTHS.map((monthData, index) => ({
    id: monthData.month,
    label: monthData.title,
    rangeLabel: `${monthData.startDay}-${monthData.endDay}`,
    startDay: monthData.startDay,
    endDay: monthData.endDay,
    locked: index > 0,
  })),
  {
    id: TESTS_TAB_ID,
    label: 'Desafíos finales',
    rangeLabel: 'Modulos y final',
    startDay: null,
    endDay: null,
    locked: false,
  },
]

const MODULE_INTEGRAL_GROUPS = {
  1: [['binary'], ['comparison'], ['sequence']],
  2: [['comparison'], ['multiple_choice'], ['sequence', 'piano_answer']],
  3: [['multiple_choice'], ['sequence', 'piano_answer'], ['melodic_blocks']],
  4: [['chord_quality'], ['comparison', 'multiple_choice'], ['sequence', 'melodic_blocks']],
  5: [['rhythm_tap'], ['comparison'], ['sequence']],
  6: [['melodic_blocks'], ['piano_answer', 'sequence'], ['chord_quality', 'rhythm_tap']],
}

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

function resolveApiBaseUrl(configuredUrl) {
  if (typeof window === 'undefined') return configuredUrl

  try {
    const apiUrl = new URL(configuredUrl)
    const appHost = window.location.hostname
    const localHosts = new Set(['localhost', '127.0.0.1'])
    if (localHosts.has(appHost) && localHosts.has(apiUrl.hostname) && appHost !== apiUrl.hostname) {
      apiUrl.hostname = appHost
      return apiUrl.toString().replace(/\/$/, '')
    }
  } catch {
    return configuredUrl
  }

  return configuredUrl
}


function emptyLessonBlocks() {
  return { easy: [], medium: [], hard: [], integral: [] }
}

function getTotalExercisesForCourseDay(day) {
  const dayData = COURSE_DAYS.find((item) => item.day === day) || COURSE_DAYS[0]
  const plan = getDayLearningPlan({ day, month: dayData.month })
  const resolvedType = dayData.type || plan.type || 'practice'
  return resolvedType === 'review' || resolvedType === 'test' || resolvedType === 'final_test'
    ? INTEGRAL_TOTAL_EXERCISES
    : TOTAL_EXERCISES
}

function getDefaultProgress() {
  return {
    completedDays: [],
    unlockedDay: 1,
    currentDay: 1,
  }
}

function loadStoredProgress() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return getDefaultProgress()

    const parsed = JSON.parse(raw)
    const completedDays = Array.isArray(parsed.completedDays)
      ? parsed.completedDays.filter(
          (day) => Number.isInteger(day) && day >= 1 && day <= DISPLAY_TOTAL_DAYS,
        )
      : []

    const unlockedDay = Math.min(
      DISPLAY_TOTAL_DAYS,
      Math.max(1, Number.isInteger(parsed.unlockedDay) ? parsed.unlockedDay : 1),
    )

    const currentDay = Math.min(
      unlockedDay,
      Math.max(1, Number.isInteger(parsed.currentDay) ? parsed.currentDay : 1),
    )

    return {
      completedDays: Array.from(new Set(completedDays)).sort((a, b) => a - b),
      unlockedDay,
      currentDay,
    }
  } catch {
    return getDefaultProgress()
  }
}

function saveProgress(progress) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(progress))
  } catch {
    // localStorage can be blocked
  }
}

function normalizeProgressRecord(record) {
  const completedDays = Array.isArray(record?.completed_days)
    ? record.completed_days.filter((day) => Number.isInteger(day) && day >= 1 && day <= DISPLAY_TOTAL_DAYS)
    : []
  const unlockedDay = Math.min(
    DISPLAY_TOTAL_DAYS,
    Math.max(1, Number.isInteger(record?.unlocked_day) ? record.unlocked_day : 1),
  )
  const currentDay = Math.min(
    unlockedDay,
    Math.max(1, Number.isInteger(record?.current_day) ? record.current_day : 1),
  )

  return {
    completedDays: Array.from(new Set(completedDays)).sort((a, b) => a - b),
    unlockedDay,
    currentDay,
    day: Number.isInteger(record?.day) ? record.day : null,
    completed: Boolean(record?.completed),
    attemptsCount: Number.isInteger(record?.attempts_count) ? record.attempts_count : 0,
    correctCount: Number.isInteger(record?.correct_count) ? record.correct_count : 0,
    wrongCount: Number.isInteger(record?.wrong_count) ? record.wrong_count : 0,
    lastScore: typeof record?.last_score === 'number' ? record.last_score : 0,
    bestScore: typeof record?.best_score === 'number' ? record.best_score : 0,
    stats: record?.stats && typeof record.stats === 'object' ? record.stats : {},
  }
}

function normalizeProgressRecords(records) {
  const productRecords = records.filter((item) => item?.product?.slug === COURSE_PRODUCT_SLUG)
  if (productRecords.length === 0) return null

  const progressByDay = {}
  for (const item of productRecords) {
    if (!Number.isInteger(item?.day) || item.day < 1 || item.day > DISPLAY_TOTAL_DAYS) continue
    const current = progressByDay[item.day]
    const itemTime = Date.parse(item?.updated_at || item?.last_activity_at || item?.created_at || 0) || 0
    const currentTime = current ? (Date.parse(current.updated_at || current.last_activity_at || current.created_at || 0) || 0) : -1
    if (!current || itemTime >= currentTime) {
      progressByDay[item.day] = item
    }
  }

  const completedDays = productRecords
    .filter((item) => item?.completed)
    .map((item) => item.day)
    .filter((day) => Number.isInteger(day) && day >= 1 && day <= DISPLAY_TOTAL_DAYS)

  const partialDays = productRecords
    .filter((item) => {
      if (!Number.isInteger(item?.day)) return false
      const totalForDay = getTotalExercisesForCourseDay(item.day)
      const attempts = Number.isInteger(item?.attempts_count) ? item.attempts_count : 0
      const completedExercises = getCompletedExerciseCountFromRecord(item, totalForDay)
      return (attempts > 0 || completedExercises > 0) && completedExercises < totalForDay
    })
    .map((item) => item.day)
    .filter((day) => Number.isInteger(day) && day >= 1 && day <= DISPLAY_TOTAL_DAYS)
    .sort((a, b) => a - b)

  const newestRecord = [...productRecords].sort((a, b) => {
    const aTime = Date.parse(a?.updated_at || a?.last_activity_at || a?.created_at || 0)
    const bTime = Date.parse(b?.updated_at || b?.last_activity_at || b?.created_at || 0)
    return bTime - aTime
  })[0]

  const maxUnlockedSaved = productRecords.reduce((max, item) => {
    if (!Number.isInteger(item?.unlocked_day)) return max
    return Math.max(max, item.unlocked_day)
  }, 1)
  const unlockedFromCompleted = completedDays.length > 0
    ? Math.min(DISPLAY_TOTAL_DAYS, Math.max(...completedDays) + 1)
    : 1
  const unlockedDay = Math.min(DISPLAY_TOTAL_DAYS, Math.max(unlockedFromCompleted, maxUnlockedSaved))

  const fallbackCurrentFromRecord = Number.isInteger(newestRecord?.current_day)
    ? newestRecord.current_day
    : Number.isInteger(newestRecord?.day)
      ? newestRecord.day
      : 1
  const activeDay = Math.min(
    DISPLAY_TOTAL_DAYS,
    Math.max(
      1,
      partialDays[0] || fallbackCurrentFromRecord || unlockedDay || 1,
    ),
  )

  return {
    completedDays: Array.from(new Set(completedDays)).sort((a, b) => a - b),
    unlockedDay,
    currentDay: activeDay,
    activeDay,
    progressByDay,
    stats: newestRecord?.stats && typeof newestRecord.stats === 'object' ? newestRecord.stats : {},
  }
}

function getCompletedExerciseCountFromRecord(record, totalExercises) {
  const savedCompleted = record?.stats?.completed_exercises
  if (Number.isInteger(savedCompleted)) {
    return Math.max(0, Math.min(savedCompleted, totalExercises))
  }
  const attempts = Number.isInteger(record?.attempts_count) ? record.attempts_count : 0
  return Math.max(0, Math.min(attempts, totalExercises))
}

function loadStoredUI() {
  try {
    const raw = window.localStorage.getItem(UI_STORAGE_KEY)
    if (!raw) {
      return {
        screen: 'home',
        selectedMonth: 1,
        lessonStage: 'intro',
        lessonBlocks: emptyLessonBlocks(),
        currentBlockIndex: 0,
        currentExerciseIndex: 0,
        totalCorrect: 0,
        finalScore: 0,
        readyToShowResult: false,
        feedback: '',
        answerStatus: null,
        activeLessonDay: 1,
      }
    }

    const parsed = JSON.parse(raw)
    const safeScreens = new Set(['home', 'days', 'lesson', 'sing-and-compare', 'tuner', 'metronome', 'chords', 'musical-notation', 'rhythm-trainer'])
    const safeScreen = safeScreens.has(parsed?.screen) ? parsed.screen : 'home'
    const validMonthIds = COURSE_MONTH_TABS.map((month) => month.id)
    const safeMonth = validMonthIds.includes(parsed?.selectedMonth) ? parsed.selectedMonth : 1
    const safeLessonStage = parsed?.lessonStage === 'practice' ? 'practice' : 'intro'
    const safeBlocks = {
      easy: Array.isArray(parsed?.lessonBlocks?.easy) ? parsed.lessonBlocks.easy : [],
      medium: Array.isArray(parsed?.lessonBlocks?.medium) ? parsed.lessonBlocks.medium : [],
      hard: Array.isArray(parsed?.lessonBlocks?.hard) ? parsed.lessonBlocks.hard : [],
      integral: Array.isArray(parsed?.lessonBlocks?.integral) ? parsed.lessonBlocks.integral : [],
    }
    const safeBlockIndex =
      Number.isInteger(parsed?.currentBlockIndex) && parsed.currentBlockIndex >= 0 && parsed.currentBlockIndex <= 2
        ? parsed.currentBlockIndex
        : 0
    const safeExerciseIndex =
      Number.isInteger(parsed?.currentExerciseIndex) &&
      parsed.currentExerciseIndex >= 0 &&
      parsed.currentExerciseIndex < EXERCISES_PER_BLOCK
        ? parsed.currentExerciseIndex
        : 0
    const safeTotalCorrect =
      Number.isInteger(parsed?.totalCorrect) && parsed.totalCorrect >= 0 && parsed.totalCorrect <= TOTAL_EXERCISES
        ? parsed.totalCorrect
        : 0
    const safeFinalScore =
      Number.isInteger(parsed?.finalScore) && parsed.finalScore >= 0 && parsed.finalScore <= 100
        ? parsed.finalScore
        : 0
    const safeReadyToShowResult = Boolean(parsed?.readyToShowResult)
    const safeFeedback = typeof parsed?.feedback === 'string' ? parsed.feedback : ''
    const safeAnswerStatus =
      parsed?.answerStatus === 'correct' || parsed?.answerStatus === 'incorrect' ? parsed.answerStatus : null
    const safeActiveLessonDay =
      Number.isInteger(parsed?.activeLessonDay) && parsed.activeLessonDay >= 1 && parsed.activeLessonDay <= DISPLAY_TOTAL_DAYS
        ? parsed.activeLessonDay
        : 1

    return {
      screen: safeScreen,
      selectedMonth: safeMonth,
      lessonStage: safeLessonStage,
      activeLessonDay: safeActiveLessonDay,
      lessonBlocks: safeBlocks,
      currentBlockIndex: safeBlockIndex,
      currentExerciseIndex: safeExerciseIndex,
      totalCorrect: safeTotalCorrect,
      finalScore: safeFinalScore,
      readyToShowResult: safeReadyToShowResult,
      feedback: safeFeedback,
      answerStatus: safeAnswerStatus,
    }
  } catch {
    return {
      screen: 'home',
      selectedMonth: 1,
      lessonStage: 'intro',
      lessonBlocks: emptyLessonBlocks(),
      currentBlockIndex: 0,
      currentExerciseIndex: 0,
      totalCorrect: 0,
      finalScore: 0,
      readyToShowResult: false,
      feedback: '',
      answerStatus: null,
      activeLessonDay: 1,
    }
  }
}

function saveUI(uiState) {
  try {
    window.localStorage.setItem(UI_STORAGE_KEY, JSON.stringify(uiState))
  } catch {
    // localStorage can be blocked
  }
}

function getCookie(name) {
  if (typeof document === 'undefined') return ''
  return document.cookie
    .split(';')
    .map((cookie) => cookie.trim())
    .find((cookie) => cookie.startsWith(`${name}=`))
    ?.slice(name.length + 1) || ''
}

async function apiRequest(path, options = {}) {
  const method = (options.method || 'GET').toUpperCase()
  const csrfToken = getCookie('csrftoken')
  const csrfHeader = csrfToken && !['GET', 'HEAD', 'OPTIONS', 'TRACE'].includes(method)
    ? { 'X-CSRFToken': csrfToken }
    : {}

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...csrfHeader,
      ...(options.headers || {}),
    },
    credentials: 'include',
  })

  if (response.status === 204) return null

  let data = null
  try {
    data = await response.json()
  } catch {
    data = null
  }

  if (!response.ok) {
    const firstFieldError = data && typeof data === 'object'
      ? Object.values(data).flat().find((item) => typeof item === 'string')
      : null
    const detail = data?.detail || data?.non_field_errors?.[0] || firstFieldError || 'No se pudo completar la solicitud.'
    throw new Error(detail)
  }

  return data
}

function getTodayIsoDate() {
  return new Date().toISOString().slice(0, 10)
}

function formatSessionDateTime(value) {
  if (!value) return 'Sin sesiones recientes'
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) return 'Sin sesiones recientes'
  return parsed.toLocaleString('es-CL', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function getDefaultDashboardStats() {
  return {
    lastSessionAt: null,
    lastModule: null,
    dailyPractice: {},
  }
}

function AuthPage({ mode, loading, error, onSubmit, onSwitch, onForgotPassword, onBack }) {
  const isRegister = mode === 'register'
  const [form, setForm] = useState({
    username: '',
    email: '',
    password: '',
    first_name: '',
    last_name: '',
  })

  function updateField(field, value) {
    setForm((prev) => ({ ...prev, [field]: value }))
  }

  function handleSubmit(event) {
    event.preventDefault()
    onSubmit(form)
  }

  return (
    <>
      <button className="back-link auth-back" onClick={onBack}>Volver</button>
      <h1 className="title">{isRegister ? 'Crear cuenta' : 'Iniciar sesión'}</h1>
      <p className="subtitle">
        {isRegister
          ? 'Crea tu acceso para guardar compras, progreso y futuras actualizaciones.'
          : 'Accede a tu cuenta de My Musical Learning.'}
      </p>

      <form className="auth-form" onSubmit={handleSubmit}>
        <label className="auth-field">
          <span>Email</span>
          <input
            type="email"
            value={form.email}
            onChange={(event) => updateField('email', event.target.value)}
            autoComplete="email"
            required
          />
        </label>

        {isRegister && (
          <>
            <div className="auth-name-grid">
              <label className="auth-field">
                <span>Nombre</span>
                <input
                  value={form.first_name}
                  onChange={(event) => updateField('first_name', event.target.value)}
                  autoComplete="given-name"
                />
              </label>
              <label className="auth-field">
                <span>Apellido</span>
                <input
                  value={form.last_name}
                  onChange={(event) => updateField('last_name', event.target.value)}
                  autoComplete="family-name"
                />
              </label>
            </div>
          </>
        )}

        <label className="auth-field">
          <span>Contraseña</span>
          <input
            type="password"
            value={form.password}
            onChange={(event) => updateField('password', event.target.value)}
            autoComplete={isRegister ? 'new-password' : 'current-password'}
            minLength={8}
            required
          />
        </label>

        {error && <div className="feedback feedback-incorrect">{error}</div>}

        <button className="btn btn-primary" type="submit" disabled={loading}>
          {loading ? 'Procesando...' : isRegister ? 'Crear cuenta' : 'Entrar'}
        </button>
      </form>

      <button className="auth-switch" onClick={onSwitch}>
        {isRegister ? 'Ya tengo cuenta' : 'Crear cuenta nueva'}
      </button>
      {!isRegister && (
        <button className="auth-switch auth-link-secondary" onClick={onForgotPassword}>
          Olvidé mi contraseña
        </button>
      )}
    </>
  )
}

function PasswordResetRequestPage({ loading, error, success, onSubmit, onBack }) {
  const [email, setEmail] = useState('')

  function handleSubmit(event) {
    event.preventDefault()
    onSubmit({ email })
  }

  return (
    <>
      <button className="back-link auth-back" onClick={onBack}>Volver</button>
      <h1 className="title">Restablecer contraseña</h1>
      <p className="subtitle">Ingresa el correo asociado a tu cuenta y te enviaremos un enlace seguro.</p>

      <form className="auth-form" onSubmit={handleSubmit}>
        <label className="auth-field">
          <span>Email</span>
          <input
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            autoComplete="email"
            required
          />
        </label>
        {error && <div className="feedback feedback-incorrect">{error}</div>}
        {success && <div className="feedback feedback-correct">{success}</div>}
        <button className="btn btn-primary" type="submit" disabled={loading}>
          {loading ? 'Enviando...' : 'Enviar enlace'}
        </button>
      </form>
    </>
  )
}

function PasswordResetConfirmPage({ loading, error, success, onSubmit, onLogin, onBack }) {
  const params = new URLSearchParams(typeof window !== 'undefined' ? window.location.search : '')
  const uid = params.get('uid') || ''
  const token = params.get('token') || ''
  const [form, setForm] = useState({ new_password: '', confirm_password: '' })
  const linkIsValidShape = uid.length > 0 && token.length > 0

  function updateField(field, value) {
    setForm((prev) => ({ ...prev, [field]: value }))
  }

  function handleSubmit(event) {
    event.preventDefault()
    onSubmit({ uid, token, ...form })
  }

  return (
    <>
      <button className="back-link auth-back" onClick={onBack}>Volver</button>
      <h1 className="title">Crear contraseña nueva</h1>
      <p className="subtitle">Usa al menos 8 caracteres. Evita contraseñas comunes o similares a tus datos.</p>

      {!linkIsValidShape ? (
        <div className="feedback feedback-incorrect">El enlace de restablecimiento está incompleto.</div>
      ) : (
        <form className="auth-form" onSubmit={handleSubmit}>
          <label className="auth-field">
            <span>Nueva contraseña</span>
            <input
              type="password"
              value={form.new_password}
              onChange={(event) => updateField('new_password', event.target.value)}
              autoComplete="new-password"
              minLength={8}
              required
            />
          </label>
          <label className="auth-field">
            <span>Confirmar contraseña</span>
            <input
              type="password"
              value={form.confirm_password}
              onChange={(event) => updateField('confirm_password', event.target.value)}
              autoComplete="new-password"
              minLength={8}
              required
            />
          </label>
          {error && <div className="feedback feedback-incorrect">{error}</div>}
          {success && <div className="feedback feedback-correct">{success}</div>}
          <button className="btn btn-primary" type="submit" disabled={loading || !linkIsValidShape}>
            {loading ? 'Guardando...' : 'Actualizar contraseña'}
          </button>
        </form>
      )}

      {success && (
        <button className="auth-switch" onClick={onLogin}>
          Iniciar sesión
        </button>
      )}
    </>
  )
}

function AccountPage({ user, entitlements, loading, error, profileLoading, profileError, profileSuccess, onSaveProfile, onLogin, onRegister, onLogout, onBack }) {
  const [editing, setEditing] = useState(false)
  const [form, setForm] = useState({
    first_name: user?.first_name || '',
    last_name: user?.last_name || '',
    email: user?.email || '',
  })

  if (!user) {
    return null
  }

  function updateField(field, value) {
    setForm((prev) => ({ ...prev, [field]: value }))
  }

  async function handleProfileSubmit(event) {
    event.preventDefault()
    const saved = await onSaveProfile(form)
    if (saved) setEditing(false)
  }

  function startEditing() {
    setForm({
      first_name: user.first_name || '',
      last_name: user.last_name || '',
      email: user.email || '',
    })
    setEditing(true)
  }

  return (
    <>
      <button className="back-link auth-back" onClick={onBack}>Volver</button>
      <h1 className="title">Mi cuenta</h1>
      <p className="subtitle">Sesión activa como {user.username}.</p>

      <div className="account-panel">
        <p><strong>Usuario:</strong> {user.username}</p>
        <p><strong>Email:</strong> {user.email || 'Sin email registrado'}</p>
        <p><strong>Nombre:</strong> {[user.first_name, user.last_name].filter(Boolean).join(' ') || 'Sin nombre registrado'}</p>
        {!editing && (
          <button className="btn btn-secondary btn-small" type="button" onClick={startEditing}>
            Editar datos
          </button>
        )}
      </div>
      {!editing && profileSuccess && <div className="feedback feedback-correct">{profileSuccess}</div>}

      {editing && (
        <form className="account-panel auth-form" onSubmit={handleProfileSubmit}>
          <p className="account-panel-title">Datos personales</p>
          <label className="auth-field">
            <span>Nombre</span>
            <input
              value={form.first_name}
              onChange={(event) => updateField('first_name', event.target.value)}
              autoComplete="given-name"
            />
          </label>
          <label className="auth-field">
            <span>Apellido</span>
            <input
              value={form.last_name}
              onChange={(event) => updateField('last_name', event.target.value)}
              autoComplete="family-name"
            />
          </label>
          <label className="auth-field">
            <span>Email</span>
            <input
              type="email"
              value={form.email}
              onChange={(event) => updateField('email', event.target.value)}
              autoComplete="email"
            />
          </label>
          {profileError && <div className="feedback feedback-incorrect">{profileError}</div>}
          {profileSuccess && <div className="feedback feedback-correct">{profileSuccess}</div>}
          <div className="actions">
            <button className="btn btn-primary" type="submit" disabled={profileLoading}>
              {profileLoading ? 'Guardando...' : 'Guardar cambios'}
            </button>
            <button className="btn btn-secondary" type="button" onClick={() => setEditing(false)} disabled={profileLoading}>
              Cancelar
            </button>
          </div>
        </form>
      )}

      <div className="account-panel">
        <p className="account-panel-title">Accesos activos</p>
        {loading && <p className="account-muted">Cargando accesos...</p>}
        {error && <div className="feedback feedback-incorrect">{error}</div>}
        {!loading && entitlements.length === 0 && (
          <p className="account-muted">Todavía no tienes productos premium activos.</p>
        )}
        {entitlements.map((item) => (
          <div className="entitlement-row" key={item.id}>
            <span>{item.product?.name || 'Producto'}</span>
            <span>{item.is_active ? 'Activo' : item.status}</span>
          </div>
        ))}
      </div>

      <div className="actions">
        <button className="btn btn-secondary" onClick={onLogout}>Cerrar sesión</button>
      </div>
    </>
  )
}

function PublicHome({ authLoading, onLogin, onBuy, onPlayHeroNote }) {
  const [activeHeroNote, setActiveHeroNote] = useState('')
  const [coursePriceLabel, setCoursePriceLabel] = useState(getDefaultCoursePriceLabel)
  const includedItems = [
    ['Entrenamiento auditivo progresivo', '90 días organizados para avanzar de sonidos simples a relaciones musicales.'],
    ['Canta y Compara', 'Practica afinación vocal con referencias claras y comparación inmediata.'],
    ['Afinador / referencia vocal', 'Herramientas para ubicar alturas y usar do, re, mi, fa, sol, la, si.'],
    ['Ritmo', 'Ejercicios para reconocer pulso, duraciones y patrones básicos.'],
    ['Acordes', 'Práctica gradual para empezar a identificar colores armónicos.'],
    ['Progreso personal', 'Avance visible para saber qué practicar y qué ya completaste.'],
  ]
  const audienceItems = [
    'Personas que están empezando desde cero',
    'Personas que cantan y desean mejorar su afinación',
    'Instrumentistas',
    'Cantantes',
    'Músicos autodidactas',
    'Estudiantes de música',
    'Personas que desean desarrollar su oído musical',
    'Personas que quieren entender mejor lo que escuchan',
  ]
  const faqItems = [
    ['¿Necesito saber teoría musical?', 'No. El programa está pensado para empezar desde cero y usa nombres simples como do, re, mi, fa, sol, la, si.'],
    ['¿Sirve si nunca he estudiado música?', 'Sí. La ruta parte con escucha básica y avanza de forma progresiva.'],
    ['¿Cuánto tiempo debo practicar al día?', 'La idea es practicar en sesiones cortas y constantes. Entre 10 y 20 minutos suele ser un punto de partida razonable.'],
    ['¿El acceso es de por vida?', 'No. El acceso incluido es por 12 meses.'],
    ['¿Qué pasa después de pagar?', 'Cuando Stripe esté implementado, después de comprar recibirás acceso e instrucciones por correo. Por ahora el flujo de pago real no está activo.'],
  ]
  const heroNotes = [
    ['do', NOTE_FREQUENCIES.C4],
    ['re', NOTE_FREQUENCIES.D4],
    ['mi', NOTE_FREQUENCIES.E4],
    ['fa', NOTE_FREQUENCIES.F4],
    ['sol', NOTE_FREQUENCIES.G4],
    ['la', NOTE_FREQUENCIES.A4],
    ['si', NOTE_FREQUENCIES.B4],
  ]

  function scrollToHowItWorks() {
    document.getElementById('landing-how-it-works')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  function scrollToTop() {
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  useEffect(() => {
    let active = true

    getLocalizedCoursePriceLabel(API_BASE_URL).then((label) => {
      if (active) setCoursePriceLabel(label)
    })

    return () => {
      active = false
    }
  }, [])

  async function playHeroNote(note, frequency) {
    setActiveHeroNote(note)
    await onPlayHeroNote(frequency)
    window.setTimeout(() => {
      setActiveHeroNote((current) => (current === note ? '' : current))
    }, 360)
  }

  return (
    <div className="landing-page">
      <header className="landing-nav">
        <span className="landing-brand">
          <img src="/mml-logo.png" alt="" aria-hidden="true" />
          My Musical Learning
        </span>
        <button className="landing-login" onClick={onLogin}>Iniciar sesión</button>
      </header>

      <section className="landing-hero">
        <div className="landing-hero-copy">
          <div className="landing-pill">{authLoading ? 'Comprobando sesión...' : 'Programa premium'}</div>
          <h1 className="landing-title">Entrena tu oído musical en 90 días</h1>
          <p className="landing-subtitle">
            Un programa práctico y progresivo para aprender a reconocer sonidos, afinar tu voz y desarrollar una base musical real desde cero.
          </p>
          <div className="landing-actions">
            <button className="btn btn-primary" onClick={onBuy}>Comenzar ahora</button>
            <button className="btn btn-secondary" onClick={scrollToHowItWorks}>Ver cómo funciona</button>
          </div>
        </div>
        <div className="landing-visual">
          <img className="landing-logo-art" src="/mml-logo.png" alt="Logo de My Musical Learning" />
          <div className="landing-note-grid">
            {heroNotes.map(([note, frequency], index) => (
              <button
                className={`landing-note-button ${activeHeroNote === note ? 'is-playing' : ''}`.trim()}
                key={note}
                onClick={() => playHeroNote(note, frequency)}
                style={{ '--delay': `${index * 0.08}s` }}
                type="button"
              >
                {note}
              </button>
            ))}
          </div>
        </div>
      </section>

      <section className="landing-section landing-problem">
        <p className="landing-kicker">El problema</p>
        <h2>Querer hacer música no siempre significa escuchar con claridad.</h2>
        <p>
          Muchas personas quieren cantar, tocar o estudiar música, pero no reconocen sonidos con precisión.
          El problema no suele ser falta de talento, sino falta de entrenamiento auditivo progresivo.
        </p>
      </section>

      <section className="landing-section" id="landing-how-it-works">
        <p className="landing-kicker">La solución</p>
        <div className="landing-split">
          <div>
            <h2>Un programa guiado, no una lista de ejercicios sueltos.</h2>
            <p>
              Entrena tu oído en 90 días guía al usuario día por día con 6 módulos progresivos,
              ejercicios interactivos y progreso visible para mantener una práctica clara.
            </p>
          </div>
          <div className="landing-metrics">
            <div><strong>90</strong><span>días de práctica</span></div>
            <div><strong>6</strong><span>módulos progresivos</span></div>
            <div><strong>12</strong><span>meses de acceso</span></div>
          </div>
        </div>
      </section>

      <section className="landing-section">
        <p className="landing-kicker">Qué incluye</p>
        <div className="landing-card-grid">
          {includedItems.map(([title, text]) => (
            <article className="landing-feature-card" key={title}>
              <span className="landing-feature-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" focusable="false">
                  <path d="M5 12h3l2-5 4 10 2-5h3" />
                  <path d="M4 19h16" />
                </svg>
              </span>
              <h3>{title}</h3>
              <p>{text}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="landing-section">
        <p className="landing-kicker">Para quién es</p>
        <div className="landing-audience-list">
          {audienceItems.map((item) => <span key={item}>{item}</span>)}
        </div>
      </section>

      <section className="landing-section">
        <p className="landing-kicker">Metodología</p>
        <p>
          El programa se apoya en prácticas reconocidas de entrenamiento auditivo: comparación de alturas,
          reconocimiento de relaciones, repetición progresiva, memoria auditiva, práctica rítmica y reconocimiento armónico.
        </p>
      </section>

      <section className="landing-section landing-pricing">
        <div>
          <p className="landing-kicker">Precio</p>
          <h2>Entrena tu oído en 90 días</h2>
          <p>Programa progresivo de entrenamiento auditivo para desarrollar una base musical desde cero.</p>
        </div>
        <div className="landing-price-card">
          <span>Precio</span>
          <strong>{coursePriceLabel}</strong>
          <p>Acceso por 12 meses</p>
          <button className="btn btn-primary" onClick={onBuy}>Comprar acceso</button>
          <small>Pago real pendiente de implementación con Stripe.</small>
        </div>
      </section>

      <section className="landing-section landing-faq">
        <p className="landing-kicker">FAQ</p>
        {faqItems.map(([question, answer]) => (
          <details key={question}>
            <summary>{question}</summary>
            <p>{answer}</p>
          </details>
        ))}
      </section>

      <footer className="landing-footer">
        <div className="landing-footer-inner">
          <button className="landing-footer-brand" type="button" onClick={scrollToTop}>
            My Musical Learning
          </button>
          <a
            className="landing-social-link"
            href="https://www.instagram.com/mymusicallearning?igsh=OHFleXl5aWR3NnFp"
            target="_blank"
            rel="noreferrer"
            aria-label="Instagram de My Musical Learning"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
              <rect x="3" y="3" width="18" height="18" rx="5" />
              <circle cx="12" cy="12" r="4" />
              <circle cx="17.5" cy="6.5" r="1" />
            </svg>
            @mymusicallearning
          </a>
          <a
            className="landing-social-link"
            href="https://www.tiktok.com/@mymusicallearning?_r=1&_t=ZS-96RsUMJ5V7R"
            target="_blank"
            rel="noreferrer"
            aria-label="TikTok de My Musical Learning"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
              <path d="M14 3v11.2a4.4 4.4 0 1 1-4.4-4.4" />
              <path d="M14 6.5c1.2 2.1 2.8 3.2 5 3.4" />
            </svg>
            @mymusicallearning
          </a>
          <small>© {new Date().getFullYear()} My Musical Learning. Todos los derechos reservados.</small>
        </div>
      </footer>
    </div>
  )
}

function PremiumLock({ authenticated, onLogin, onBuy, onBack }) {
  return (
    <>
      <button className="back-link auth-back" onClick={onBack}>Volver</button>
      <h1 className="title">{authenticated ? 'Acceso premium requerido' : 'Contenido premium'}</h1>
      <p className="subtitle">
        {authenticated
          ? 'Tu cuenta no tiene un entitlement activo para este curso.'
          : 'Inicia sesión o compra acceso para entrar al curso.'}
      </p>
      <div className="account-panel">
        <p className="account-panel-title">Entrena tu oído en 90 días</p>
        <p>Todo el curso, el dashboard interno, los ejercicios, el progreso y Canta y Compara están protegidos.</p>
      </div>
      <div className="actions">
        {!authenticated && <button className="btn btn-primary" onClick={onLogin}>Iniciar sesión</button>}
        <button className="btn btn-primary" onClick={onBuy}>Comprar acceso</button>
      </div>
    </>
  )
}

function PricingPage({ user, onLogin, onBack }) {
  return (
    <>
      <button className="back-link auth-back" onClick={onBack}>Volver</button>
      <h1 className="title">Comprar acceso</h1>
      <p className="subtitle">Flujo visual preparado. Stripe todavía no está habilitado y no se ejecutará ningún pago real.</p>
      <div className="account-panel pricing-summary">
        <p className="account-panel-title">Entrena tu oído en 90 días</p>
        <p><strong>Precio:</strong> USD 49</p>
        <p><strong>Acceso:</strong> 12 meses</p>
        <p><strong>Producto:</strong> {COURSE_PRODUCT_SLUG}</p>
        <p>Cuando Stripe esté implementado, después de comprar recibirás acceso e instrucciones por correo.</p>
      </div>
      <div className="actions">
        {!user && <button className="btn btn-primary" onClick={onLogin}>Iniciar sesión</button>}
        <button className="btn btn-secondary" disabled>Comprar acceso</button>
      </div>
    </>
  )
}

function loadDashboardStats() {
  try {
    const raw = window.localStorage.getItem(DASHBOARD_STORAGE_KEY)
    if (!raw) return getDefaultDashboardStats()
    const parsed = JSON.parse(raw)
    return {
      lastSessionAt: typeof parsed?.lastSessionAt === 'string' ? parsed.lastSessionAt : null,
      lastModule: typeof parsed?.lastModule === 'string' ? parsed.lastModule : null,
      dailyPractice: parsed?.dailyPractice && typeof parsed.dailyPractice === 'object' ? parsed.dailyPractice : {},
    }
  } catch {
    return getDefaultDashboardStats()
  }
}

function saveDashboardStats(stats) {
  try {
    window.localStorage.setItem(DASHBOARD_STORAGE_KEY, JSON.stringify(stats))
  } catch {
    // localStorage can be blocked
  }
}

function getMotivationText(completedCount) {
  if (completedCount === 0) return 'Buen comienzo: hoy empiezas tu entrenamiento.'
  if (completedCount < 5) return 'Sigue así, vas construyendo una base sólida.'
  if (completedCount < 15) return 'Excelente ritmo. Tu oído ya está mejorando.'
  if (completedCount < 30) return 'Gran progreso. Ya estás en la recta final.'
  return 'Curso completado. Oído entrenado.'
}

function getBlockLabel(blockKey) {
  if (blockKey === 'easy') return 'Fácil'
  if (blockKey === 'medium') return 'Intermedio'
  return 'Difícil'
}

function getDifficultyLabel(difficulty) {
  if (difficulty === 'easy') return 'Fácil'
  if (difficulty === 'medium' || difficulty === 'intermediate') return 'Intermedio'
  if (difficulty === 'hard' || difficulty === 'difficult') return 'Difícil'
  return difficulty || 'Intermedio'
}

function shuffleItems(items) {
  const copy = [...items]
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1))
    ;[copy[index], copy[swapIndex]] = [copy[swapIndex], copy[index]]
  }
  return copy
}

function getDayTypeBadgeText(type) {
  if (type === 'lesson') return '📚 CLASE'
  if (type === 'test') return '🧩 REPASO GENERAL'
  if (type === 'final_test') return '🧩 REPASO GENERAL'
  if (type === 'review') return '🔄 REPASO'
  return '🎵 PRÁCTICA'
}

function getDayTypeBadgeStyle(type) {
  const base = {
    display: 'inline-block',
    padding: '4px 12px',
    borderRadius: '12px',
    fontSize: '12px',
    fontWeight: '700',
    letterSpacing: '0.06em',
    marginBottom: '12px',
    marginLeft: '8px',
    border: '1px solid',
  }
  if (type === 'lesson') return { ...base, background: 'rgba(139,92,246,0.25)', borderColor: 'rgba(139,92,246,0.8)', color: '#c4b5fd' }
  if (type === 'test') return { ...base, background: 'rgba(56,189,248,0.2)', borderColor: 'rgba(56,189,248,0.65)', color: '#bae6fd' }
  if (type === 'final_test') return { ...base, background: 'rgba(251,191,36,0.25)', borderColor: 'rgba(251,191,36,0.9)', color: '#fde68a' }
  if (type === 'review') return { ...base, background: 'rgba(251,191,36,0.2)', borderColor: 'rgba(251,191,36,0.65)', color: '#fde68a' }
  return { ...base, background: 'rgba(16,185,129,0.2)', borderColor: 'rgba(52,211,153,0.7)', color: '#6ee7b7' }
}

function getDayTypeCardStyle(type) {
  const base = { position: 'relative', overflow: 'hidden' }
  if (type === 'lesson') return { ...base, background: 'linear-gradient(145deg, rgba(139,92,246,0.18), rgba(11,15,26,0.97))', boxShadow: '0 0 0 1px rgba(139,92,246,0.3)' }
  if (type === 'test') return { ...base, background: 'linear-gradient(145deg, rgba(56,189,248,0.12), rgba(7,14,30,0.99))', boxShadow: '0 0 0 1px rgba(56,189,248,0.35)' }
  if (type === 'final_test') return { ...base, background: 'linear-gradient(145deg, rgba(251,191,36,0.15), rgba(7,5,15,0.99))', boxShadow: '0 0 0 1px rgba(251,191,36,0.4)' }
  if (type === 'review') return { ...base, background: 'linear-gradient(145deg, rgba(251,191,36,0.1), rgba(11,15,26,0.97))', boxShadow: '0 0 0 1px rgba(251,191,36,0.25)' }
  return { ...base }
}

function getDayTypeStripeStyle(type) {
  const base = { position: 'absolute', left: 0, top: 0, bottom: 0, width: '4px', borderRadius: '4px 0 0 4px' }
  if (type === 'lesson') return { ...base, background: 'linear-gradient(to bottom, #8b5cf6, #6d28d9)' }
  if (type === 'test') return { ...base, background: 'linear-gradient(to bottom, #38bdf8, #0284c7)' }
  if (type === 'final_test') return { ...base, background: 'linear-gradient(to bottom, #f59e0b, #fbbf24)' }
  if (type === 'review') return { ...base, background: 'linear-gradient(to bottom, #f59e0b, #d97706)' }
  return { ...base, background: 'linear-gradient(to bottom, #10b981, #059669)' }
}

function getDayTypeTitleColor(type) {
  if (type === 'lesson') return '#c4b5fd'
  if (type === 'test') return '#bae6fd'
  if (type === 'final_test') return '#fde68a'
  if (type === 'review') return '#fde68a'
  return '#e6edf7'
}

const S_BTN_PLAY   = { padding: '8px 18px',  fontSize: '0.85rem', borderRadius: '10px' }
const S_BTN_ANSWER = { padding: '8px 14px',  fontSize: '0.82rem', borderRadius: '10px', minHeight: '40px' }
const S_BTN_BACK   = { padding: '5px 12px',  fontSize: '0.78rem' }
const S_BTN_START  = { padding: '9px 22px',  fontSize: '0.88rem' }
const S_BTN_SEC    = { padding: '8px 16px',  fontSize: '0.85rem' }

const EXERCISE_TYPE_LABELS = {
  binary: 'Altura grave y aguda',
  comparison: 'Comparación auditiva',
  multiple_choice: 'Selección auditiva',
  sequence: 'Secuencia de notas',
  piano_answer: 'Piano virtual',
  melodic_blocks: 'Bloques melódicos',
  rhythm_tap: 'Patrón rítmico',
  chord_quality: 'Reconocimiento de acordes',
  boss_battle: 'Evaluación integral',
}

const MODULE_1_DAY_TIPS = {
  1: ['Escucha si el sonido se siente abajo o arriba.', 'No respondas por volumen: piensa en altura.'],
  2: ['Usa el do central como punto de referencia.', 'Pregunta si la nota queda por debajo o por encima.'],
  3: ['Compara el segundo sonido con el primero.', 'Si cambió aunque sea poco, marca distinto.'],
  4: ['Sigue la dirección entre las dos notas.', 'No importa el nombre: solo si sube o baja.'],
  5: ['Escucha la nota y búscala con calma en el piano.', 'Toca una tecla solo cuando la reconozcas.'],
  6: ['Recuerda el recorrido completo antes de responder.', 'No te quedes solo con la primera nota.'],
  7: ['Todas las secuencias suben.', 'Escucha cuánto avanza cada nota.'],
  8: ['Todas las secuencias bajan.', 'Sigue el descenso hasta la última nota.'],
  9: ['Las diferencias pequeñas piden más atención.', 'Escucha cuál nota queda apenas más arriba.'],
  10: ['Concéntrate en la nota pedida antes de tocar.', 'Canta mentalmente la secuencia si te ayuda.'],
  11: ['Agrupa las tres notas como un recorrido.', 'Primero escucha, después elige.'],
  12: ['Cambia de formato sin perder el foco.', 'Busca una sola pista clara en cada ejercicio.'],
  13: ['Mantén las cuatro notas en orden.', 'Imagina la forma de la melodía completa.'],
  14: ['Escucha la frase completa antes de decidir.', 'La última nota confirma el recorrido.'],
  15: ['Repasa con calma: altura, dirección y memoria.', 'Usa el piano como apoyo, no como adivinanza.'],
}

const EXERCISE_TYPE_TIPS = {
  binary: ['Escucha si el sonido queda abajo o arriba.', 'La altura importa más que el volumen.'],
  comparison: ['Compara el segundo sonido con el primero.', 'Decide si cambia, sube o baja.'],
  multiple_choice: ['Ubica la nota en una zona general.', 'Grave, medio o agudo: no busques exactitud perfecta.'],
  sequence: ['Escucha el movimiento de las notas.', 'Intenta recordar el recorrido completo.'],
  piano_answer: ['Escucha primero y toca después.', 'Busca la tecla que coincide con lo que oíste.'],
  melodic_blocks: ['Escucha cada bloque como una pequeña frase.', 'Elige por forma, no por una sola nota.'],
  rhythm_tap: ['Siente el pulso antes de responder.', 'Mantén el tiempo aunque haya silencio.'],
  chord_quality: ['Escucha el color general del acorde.', 'Responde por sensación sonora, no por teoría.'],
}

const SOUND_MODE_LABELS = {
  piano: 'Piano',
  organ: 'Órgano',
  bass: 'Bajo',
}

const SOUND_MODE_OPTIONS = [
  { id: 'piano', label: SOUND_MODE_LABELS.piano },
  { id: 'organ', label: SOUND_MODE_LABELS.organ },
  { id: 'bass', label: SOUND_MODE_LABELS.bass },
]

function getExerciseTypeLabel(type) {
  return EXERCISE_TYPE_LABELS[type] || 'Ejercicio auditivo'
}

function getPracticeTips({ day, moduleNumber, exerciseType }) {
  if (moduleNumber === 1 && MODULE_1_DAY_TIPS[day]) return MODULE_1_DAY_TIPS[day]
  return EXERCISE_TYPE_TIPS[exerciseType] || ['Escucha una vez con calma.', 'Responde cuando tengas una pista clara.']
}

function getDayTypeStartLabel(type, shouldContinue) {
  if (shouldContinue) return 'Continuar'
  if (type === 'test' || type === 'final_test') return 'Iniciar desafío final'
  if (type === 'review') return 'Repasar'
  return 'Practicar'
}

function getGameBadge({ streak, correct, attempts }) {
  if (streak >= 6) return 'Oído de oro'
  if (streak >= 3) return 'Racha sólida'
  if (attempts > 0 && correct / attempts >= 0.8) return 'Precisión alta'
  return 'En entrenamiento'
}

function getGameBadgeClass(label) {
  if (label === 'Oído de oro') return 'game-stat-badge game-stat-gold'
  if (label === 'Racha sólida') return 'game-stat-badge game-stat-streak'
  if (label === 'Precisión alta') return 'game-stat-badge game-stat-precision'
  return 'game-stat-badge game-stat-training'
}

function shouldShowMiddleCButton(exercise) {
  return exercise?.type === 'binary'
}

function CompactSoundSelector({ value, onChange }) {
  return (
    <div className="compact-sound-selector" role="group" aria-label="Sonido del ejercicio">
      <span className="compact-sound-label">Sonido</span>
      <div className="compact-sound-options">
        {SOUND_MODE_OPTIONS.map((option) => (
          <button
            key={option.id}
            type="button"
            className={`compact-sound-button compact-sound-${option.id} ${value === option.id ? 'active' : ''}`.trim()}
            aria-pressed={value === option.id}
            onClick={() => onChange(option.id)}
          >
            <PianoSoundIcon mode={option.id} />
            <span className="sr-only">{option.label}</span>
          </button>
        ))}
      </div>
    </div>
  )
}

function PianoAnswer({ exercise, disabled, soundMode, moduleNumber, onSoundModeChange, onAnswer, onPreview }) {
  const notes = exercise?.piano?.notes || ['C4', 'C#4', 'D4', 'D#4', 'E4', 'F4', 'F#4', 'G4', 'G#4', 'A4', 'A#4', 'B4', 'C5']
  const [selectedNote, setSelectedNote] = useState('')
  const [draggedNote, setDraggedNote] = useState('')
  const [dropActive, setDropActive] = useState(false)

  useEffect(() => {
    setSelectedNote('')
    setDraggedNote('')
    setDropActive(false)
  }, [exercise?.id])

  function submitAnswer(note = selectedNote) {
    if (disabled || !note) return
    onAnswer(note)
  }

  function handleDrop(event) {
    event.preventDefault()
    setDraggedNote('')
    if (disabled) {
      setDropActive(false)
      return
    }
    const note = event.dataTransfer.getData('text/plain') || selectedNote
    setDropActive(false)
    setSelectedNote(note)
    submitAnswer(note)
  }

  return (
    <div className="interactive-panel piano-answer-panel">
      <PianoKeyboard
        notes={notes}
        className="virtual-piano"
        draggedNote={draggedNote}
        draggable
        dragDisabled={disabled}
        soundMode={soundMode}
        noteSystem={getCourseNotationSystem(moduleNumber)}
        onSoundModeChange={onSoundModeChange}
        onPlayNote={onPreview}
        onDragStartNote={setDraggedNote}
        onDragEndNote={() => {
          setDraggedNote('')
          setDropActive(false)
        }}
      />
      <div
        className={`piano-answer-drop-zone ${dropActive ? 'active' : ''} ${selectedNote ? 'filled' : ''} ${disabled ? 'locked' : ''}`.trim()}
        onDragOver={(event) => {
          if (disabled) return
          event.preventDefault()
          setDropActive(true)
        }}
        onDragLeave={() => setDropActive(false)}
        onDrop={handleDrop}
        onClick={() => {}}
        role="button"
        tabIndex={disabled ? -1 : 0}
        aria-disabled={disabled}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
          }
        }}
      >
        <span className="piano-drop-title">Respuesta</span>
        <span className="piano-drop-selection">{selectedNote ? formatPedagogicalNoteLabel(selectedNote, moduleNumber) : 'Arrastra una tecla aquí'}</span>
        <span className="piano-drop-help">Reproduce sonido para poder arrastrar.</span>
      </div>
    </div>
  )
}

function MelodicBlocksAnswer({ exercise, disabled, moduleNumber, onAnswer, onPreviewBlock }) {
  const blocks = exercise?.melodicBlocks?.blocks || []
  const targetLength = exercise?.melodicBlocks?.targetLength || 1
  const [selected, setSelected] = useState([])
  const [draggedId, setDraggedId] = useState(null)
  const [dropActive, setDropActive] = useState(false)

  useEffect(() => {
    setSelected([])
    setDraggedId(null)
    setDropActive(false)
  }, [exercise?.id])

  useEffect(() => {
    if (disabled) return
    setSelected([])
    setDraggedId(null)
    setDropActive(false)
  }, [disabled])

  function preview(blockId) {
    if (disabled) return
    const block = blocks.find((item) => item.id === blockId)
    if (block) onPreviewBlock(block)
  }

  function addToAnswer(blockId) {
    if (disabled || !blockId || selected.length >= targetLength) return
    const blockExists = blocks.some((item) => item.id === blockId)
    if (!blockExists) return
    const next = targetLength <= 1
      ? [blockId]
      : [...selected, blockId].slice(0, targetLength)
    setSelected(next)
    if (next.length >= targetLength) onAnswer(next.join('-'))
  }

  function handleDrop(event) {
    event.preventDefault()
    if (disabled) return
    const droppedId = event.dataTransfer.getData('text/plain') || draggedId
    setDropActive(false)
    setDraggedId(null)
    addToAnswer(droppedId)
  }

  return (
    <div className="interactive-panel">
      <div className="melodic-blocks">
        {blocks.map((block) => (
          <button
            key={block.id}
            type="button"
            className={`melodic-block ${draggedId === block.id ? 'dragging' : ''}`}
            onClick={() => preview(block.id)}
            draggable={!disabled}
            onDragStart={(event) => {
              event.dataTransfer.setData('text/plain', block.id)
              setDraggedId(block.id)
            }}
            onDragEnd={() => {
              setDraggedId(null)
              setDropActive(false)
            }}
            disabled={disabled}
          >
            <strong>{block.id}</strong>
            <span>{Array.isArray(block.notes) ? formatPedagogicalNoteSequence(block.notes.join('-'), moduleNumber) : block.label}</span>
          </button>
        ))}
      </div>
      <div
        className={`melodic-drop-zone ${dropActive ? 'active' : ''} ${selected.length >= targetLength ? 'filled' : ''}`.trim()}
        onDragEnter={(event) => {
          event.preventDefault()
          if (!disabled) setDropActive(true)
        }}
        onDragOver={(event) => event.preventDefault()}
        onDragLeave={() => setDropActive(false)}
        onDrop={handleDrop}
        aria-label="Zona de respuesta"
      >
        <span className="melodic-drop-title">Respuesta</span>
        <span className="melodic-drop-selection">{selected.join(' - ') || 'Arrastra aquí'}</span>
        <span className="melodic-drop-count">{selected.length}/{targetLength}</span>
      </div>
      <p className="interactive-hint">Click/touch reproduce cada bloque. Arrastra al centro para responder.</p>
    </div>
  )
}

function SequenceAnswer({ exercise, disabled, moduleNumber, onAnswer, onPreviewOption }) {
  const options = Array.isArray(exercise?.options) ? exercise.options : []
  const [selected, setSelected] = useState('')
  const [draggedValue, setDraggedValue] = useState('')
  const [dropActive, setDropActive] = useState(false)

  useEffect(() => {
    setSelected('')
    setDraggedValue('')
    setDropActive(false)
  }, [exercise?.id])

  useEffect(() => {
    if (disabled) return
    setSelected('')
    setDraggedValue('')
    setDropActive(false)
  }, [disabled])

  function preview(option) {
    if (disabled) return
    onPreviewOption(option)
  }

  function submit(value) {
    if (disabled || !value) return
    setSelected(value)
    onAnswer(value)
  }

  function handleDrop(event) {
    event.preventDefault()
    if (disabled) return
    const droppedValue = event.dataTransfer.getData('text/plain') || draggedValue
    setDropActive(false)
    setDraggedValue('')
    submit(droppedValue)
  }

  return (
    <div className="interactive-panel">
      <div className={`sequence-options ${options.length === 3 ? 'sequence-options-three' : ''}`.trim()}>
        {options.map((option) => (
          <button
            key={(exercise?.id || 'sequence') + '-' + option.value}
            type="button"
            className={`sequence-option ${draggedValue === option.value ? 'dragging' : ''}`.trim()}
            onClick={() => preview(option)}
            draggable={!disabled}
            onDragStart={(event) => {
              if (disabled) {
                event.preventDefault()
                return
              }
              event.dataTransfer.setData('text/plain', option.value)
              event.dataTransfer.effectAllowed = 'copy'
              setDraggedValue(option.value)
            }}
            onDragEnd={() => {
              setDraggedValue('')
              setDropActive(false)
            }}
            disabled={disabled}
          >
            {formatPedagogicalNoteSequence(option.value, moduleNumber)}
          </button>
        ))}
      </div>
      <div
        className={`sequence-drop-zone ${dropActive ? 'active' : ''} ${selected ? 'filled' : ''}`.trim()}
        onDragEnter={(event) => {
          event.preventDefault()
          if (!disabled) setDropActive(true)
        }}
        onDragOver={(event) => {
          if (disabled) return
          event.preventDefault()
          setDropActive(true)
        }}
        onDragLeave={() => setDropActive(false)}
        onDrop={handleDrop}
        aria-label="Zona de respuesta"
      >
        <span className="sequence-drop-title">Respuesta</span>
        <span className="sequence-drop-selection">
          {selected ? formatPedagogicalNoteSequence(selected, moduleNumber) : 'Arrastra aquí'}
        </span>
      </div>
      <p className="interactive-hint">Click/touch reproduce cada opción. Arrastra al centro para responder.</p>
    </div>
  )
}

function RhythmTapAnswer({ exercise, disabled, onAnswer }) {
  const [taps, setTaps] = useState(0)

  useEffect(() => {
    setTaps(0)
  }, [exercise?.id])

  function tap() {
    if (disabled) return
    setTaps((prev) => prev + 1)
  }

  return (
    <div className="interactive-panel">
      <button className="tap-pad" onClick={tap} disabled={disabled}>Tap</button>
      <p className="interactive-hint">{taps} taps registrados. Luego elige el patrón.</p>
    </div>
  )
}

function App() {
  const initialProgress = getDefaultProgress()
  const initialUI = loadStoredUI()
  const [screen, setScreen] = useState(initialUI.screen)
  const [lessonStage, setLessonStage] = useState(initialUI.lessonStage)
  const [feedback, setFeedback] = useState(initialUI.feedback)
  const [answerStatus, setAnswerStatus] = useState(initialUI.answerStatus)
  const [helpOpen, setHelpOpen] = useState('')
  const [activeLessonSectionIndex, setActiveLessonSectionIndex] = useState(0)
  const [blockAlert, setBlockAlert] = useState('')
  const [blockAlertType, setBlockAlertType] = useState('')

  const [completedDays, setCompletedDays] = useState(initialProgress.completedDays)
  const [unlockedDay, setUnlockedDay] = useState(initialProgress.unlockedDay)
  const [currentDay, setCurrentDay] = useState(initialProgress.currentDay)
  const [activeLessonDay, setActiveLessonDay] = useState(initialUI.activeLessonDay || initialProgress.currentDay)
  const [activeEvaluation, setActiveEvaluation] = useState(null)
  const [justUnlockedDay, setJustUnlockedDay] = useState(null)
  const [selectedMonth, setSelectedMonth] = useState(initialUI.selectedMonth)

  const [lessonBlocks, setLessonBlocks] = useState(initialUI.lessonBlocks)
  const [currentBlockIndex, setCurrentBlockIndex] = useState(initialUI.currentBlockIndex)
  const [currentExerciseIndex, setCurrentExerciseIndex] = useState(initialUI.currentExerciseIndex)
  const [totalCorrect, setTotalCorrect] = useState(initialUI.totalCorrect)
  const [finalScore, setFinalScore] = useState(initialUI.finalScore)
  const [readyToShowResult, setReadyToShowResult] = useState(initialUI.readyToShowResult)

  const [pianoSoundMode, setPianoSoundMode] = useState(DEFAULT_PIANO_SOUND_MODE)
  const [exerciseTimer, setExerciseTimer] = useState(null)
  const [timerStarted, setTimerStarted] = useState(false)
  const exerciseTimerIntervalRef = useRef(null)
  const synthRef = useRef(null)
  const organSynthRef = useRef(null)
  const bassSynthRef = useRef(null)
  const audioWarmupStartedRef = useRef(false)
  const audioStartPromiseRef = useRef(null)
  const exerciseAudioPrepareKeyRef = useRef('')
  const playbackTokenRef = useRef(0)
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [dashboardStats, setDashboardStats] = useState(() => loadDashboardStats())
  const [authUser, setAuthUser] = useState(null)
  const [authLoading, setAuthLoading] = useState(true)
  const [authSubmitting, setAuthSubmitting] = useState(false)
  const [authError, setAuthError] = useState('')
  const [passwordResetLoading, setPasswordResetLoading] = useState(false)
  const [passwordResetError, setPasswordResetError] = useState('')
  const [passwordResetSuccess, setPasswordResetSuccess] = useState('')
  const [profileLoading, setProfileLoading] = useState(false)
  const [profileError, setProfileError] = useState('')
  const [profileSuccess, setProfileSuccess] = useState('')
  const [entitlements, setEntitlements] = useState([])
  const [entitlementsLoading, setEntitlementsLoading] = useState(false)
  const [entitlementsError, setEntitlementsError] = useState('')
  const [progressLoading, setProgressLoading] = useState(false)
  const [progressError, setProgressError] = useState('')
  const [progressByDay, setProgressByDay] = useState({})
  const [activeProgressDay, setActiveProgressDay] = useState(1)
  const [dayAttemptsCount, setDayAttemptsCount] = useState(0)
  const [dayCompletedExerciseCount, setDayCompletedExerciseCount] = useState(0)
  const [dayCorrectCount, setDayCorrectCount] = useState(0)
  const [dayWrongCount, setDayWrongCount] = useState(0)
  const [currentStreak, setCurrentStreak] = useState(0)
  const [bestStreak, setBestStreak] = useState(0)
  const answerLockedRef = useRef(false)
  const currentExerciseHadMistakeRef = useRef(false)
  const answerAdvanceTimeoutRef = useRef(null)
  const [answerLocked, setAnswerLocked] = useState(false)
  const [currentExercisePlayed, setCurrentExercisePlayed] = useState(false)
  const [exerciseAudioPlaying, setExerciseAudioPlaying] = useState(false)
  const [sessionAudioReady, setSessionAudioReady] = useState(false)
  const [practiceProgressLoading, setPracticeProgressLoading] = useState(false)
  const practiceHydrationKeyRef = useRef('')

  const lessonDay = screen === 'lesson' ? activeLessonDay : currentDay
  const baseDayData = COURSE_DAYS.find((item) => item.day === lessonDay) || COURSE_DAYS[0]
  const currentDayData = activeEvaluation || baseDayData
  const baseDayPlan = getDayLearningPlan({
    day: lessonDay,
    month: baseDayData.month,
  })
  const currentDayPlan = activeEvaluation
    ? {
        type: activeEvaluation.type,
        day: activeEvaluation.sourceDay,
        month: activeEvaluation.month,
        module: activeEvaluation.module,
        moduleTitle: activeEvaluation.title,
        block: 3,
        difficulty: activeEvaluation.difficulty || 'hard',
        allowedExerciseTypes: activeEvaluation.allowedExerciseTypes,
        title: activeEvaluation.title,
        subtitle: activeEvaluation.objective,
        intro: activeEvaluation.practice,
        metadata: {
          isTest: true,
          module: activeEvaluation.module,
          exerciseType: 'boss_battle',
          isEvaluation: true,
        },
      }
    : baseDayPlan
  const dayType = currentDayData.type || currentDayPlan.type || 'practice'
  const isLessonOnlyDay = dayType === 'lesson'
  const isTestDay = dayType === 'test' || dayType === 'final_test'
  const isReviewDay = dayType === 'review'
  const isFinalTestDay = dayType === 'final_test'
  const isIntegralMixedDay = isReviewDay || isTestDay
  const timerDuration = isReviewDay ? 20 : isTestDay ? 10 : null
  const timerIsActive = timerStarted && exerciseTimer !== null && exerciseTimer > 0
  const hasActiveEntitlement = entitlements.some(
    (item) => item?.is_active && item?.product?.slug === COURSE_PRODUCT_SLUG,
  )
  const hasPremiumAccess = Boolean(
    authUser?.has_premium_access || authUser?.is_staff || authUser?.is_superuser || hasActiveEntitlement,
  )

  useEffect(() => {
    getPianoSynth()
    Tone.loaded().catch(() => {})
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => () => {
    synthRef.current?.dispose()
    synthRef.current = null
    organSynthRef.current?.dispose()
    organSynthRef.current = null
    bassSynthRef.current?.dispose()
    bassSynthRef.current = null
    if (answerAdvanceTimeoutRef.current) {
      window.clearTimeout(answerAdvanceTimeoutRef.current)
      answerAdvanceTimeoutRef.current = null
    }
  }, [])

  useEffect(() => {
    function warmOnFirstGesture() {
      warmAudioInstruments(pianoSoundMode)
      window.removeEventListener('pointerdown', warmOnFirstGesture)
      window.removeEventListener('keydown', warmOnFirstGesture)
    }

    window.addEventListener('pointerdown', warmOnFirstGesture, { passive: true })
    window.addEventListener('keydown', warmOnFirstGesture)
    return () => {
      window.removeEventListener('pointerdown', warmOnFirstGesture)
      window.removeEventListener('keydown', warmOnFirstGesture)
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pianoSoundMode])

  // Reset timer when exercise changes or practice starts/ends — timer waits for first Reproducir click
  useEffect(() => {
    answerLockedRef.current = false
    currentExerciseHadMistakeRef.current = false
    setAnswerLocked(false)
    setCurrentExercisePlayed(false)
    setExerciseAudioPlaying(false)
    if (timerDuration === null || lessonStage !== 'practice') {
      setExerciseTimer(null)
      setTimerStarted(false)
      return
    }
    setExerciseTimer(timerDuration)
    setTimerStarted(false)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentExerciseIndex, currentBlockIndex, lessonStage, timerDuration])

  // Countdown interval — only runs after timerStarted becomes true
  useEffect(() => {
    if (!timerIsActive || answerStatus !== null || readyToShowResult) {
      if (exerciseTimerIntervalRef.current) {
        clearInterval(exerciseTimerIntervalRef.current)
        exerciseTimerIntervalRef.current = null
      }
      return
    }
    exerciseTimerIntervalRef.current = setInterval(() => {
      setExerciseTimer((prev) => (prev !== null && prev > 0 ? prev - 1 : 0))
    }, 1000)
    return () => {
      clearInterval(exerciseTimerIntervalRef.current)
      exerciseTimerIntervalRef.current = null
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timerIsActive, answerStatus, readyToShowResult])

  // Timer expiry: show message, block play button, wait for user to answer (no auto-advance)
  useEffect(() => {
    if (exerciseTimer !== 0 || !timerStarted || timerDuration === null || answerStatus !== null || readyToShowResult || lessonStage !== 'practice') return
    setFeedback('⏱ Tiempo agotado')
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exerciseTimer, lessonStage, timerStarted])

  useEffect(() => {
    saveUI({
      screen,
      selectedMonth,
      lessonStage,
      activeLessonDay,
      lessonBlocks,
      currentBlockIndex,
      currentExerciseIndex,
      totalCorrect,
      finalScore,
      readyToShowResult,
      feedback,
      answerStatus,
    })
  }, [
    screen,
    selectedMonth,
    lessonStage,
    activeLessonDay,
    lessonBlocks,
    currentBlockIndex,
    currentExerciseIndex,
    totalCorrect,
    finalScore,
    readyToShowResult,
    feedback,
    answerStatus,
  ])

  useEffect(() => {
    saveDashboardStats(dashboardStats)
  }, [dashboardStats])

  useEffect(() => {
    let active = true
    if (typeof window !== 'undefined' && window.location.pathname === '/reset-password') {
      setScreen('reset-password-confirm')
    }
    async function loadCurrentUser() {
      try {
        const user = await apiRequest('/me/')
        if (active) setAuthUser(user)
      } catch {
        if (active) setAuthUser(null)
      } finally {
        if (active) setAuthLoading(false)
      }
    }
    loadCurrentUser()
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    if (!authUser) {
      setEntitlements([])
      return
    }
    let active = true
    async function loadEntitlements() {
      setEntitlementsLoading(true)
      setEntitlementsError('')
      try {
        const data = await apiRequest('/entitlements/')
        if (active) setEntitlements(Array.isArray(data) ? data : data?.results || [])
      } catch (error) {
        if (active) setEntitlementsError(error.message)
      } finally {
        if (active) setEntitlementsLoading(false)
      }
    }
    loadEntitlements()
    return () => {
      active = false
    }
  }, [authUser])

  useEffect(() => {
    if (authLoading) return

    if (PROTECTED_SCREENS.has(screen) && !authUser) {
      resetPracticeState()
      setScreen('login')
      return
    }

    if (PROTECTED_SCREENS.has(screen) && authUser && !hasPremiumAccess && !entitlementsLoading) {
      resetPracticeState()
      setScreen('premium-lock')
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authLoading, authUser, entitlementsLoading, hasPremiumAccess, screen])

  useEffect(() => {
    if (!authUser || !hasPremiumAccess) {
      setProgressError('')
      return
    }

    let active = true
    async function loadProgress() {
      setProgressLoading(true)
      setProgressError('')
      try {
        console.info('[MML progress GET]', {
          action: 'load',
          activeLessonDay,
          currentDay,
          payloadDay: null,
          attempts_count: null,
          correct_count: null,
          wrong_count: null,
        })
        const data = await apiRequest('/progress/')
        const records = Array.isArray(data) ? data : data?.results || []
        const record = normalizeProgressRecords(records)
        if (!active) return

        if (record) {
          const next = record
          setCompletedDays(next.completedDays)
          setUnlockedDay(next.unlockedDay)
          if (screen !== 'lesson') {
            setCurrentDay(next.currentDay)
          }
          setActiveProgressDay(next.activeDay || next.currentDay || 1)
          setProgressByDay(next.progressByDay || {})
          return
        }

        setCompletedDays([])
        setUnlockedDay(1)
        if (screen !== 'lesson') {
          setCurrentDay(1)
        }
        setActiveProgressDay(1)
        setProgressByDay({})
      } catch (error) {
        if (active) setProgressError(error.message)
      } finally {
        if (active) setProgressLoading(false)
      }
    }
    loadProgress()
    return () => {
      active = false
    }
  }, [authUser, hasPremiumAccess, screen])

  useEffect(() => {
    if (!authUser || !hasPremiumAccess) return
    if (screen !== 'home' && screen !== 'account') return
    let active = true
    async function refreshProgressForScreen() {
      try {
        const data = await apiRequest('/progress/')
        const records = Array.isArray(data) ? data : data?.results || []
        const record = normalizeProgressRecords(records)
        if (!active || !record) return
        setCompletedDays(record.completedDays)
        setUnlockedDay(record.unlockedDay)
        setCurrentDay(record.currentDay)
        setActiveProgressDay(record.activeDay || record.currentDay || 1)
        setProgressByDay(record.progressByDay || {})
      } catch {
        // main loader already handles UI errors
      }
    }
    refreshProgressForScreen()
    return () => {
      active = false
    }
  }, [screen, authUser, hasPremiumAccess])

  useEffect(() => {
    if (!authUser || !hasPremiumAccess) return
    if (screen !== 'lesson' || lessonStage !== 'practice') return
    const hydrationKey = `${activeLessonDay}:${isIntegralMixedDay ? 'integral' : 'blocks'}`
    if (practiceHydrationKeyRef.current === hydrationKey) return

    let active = true
    async function hydratePracticeProgress() {
      setPracticeProgressLoading(true)
      try {
        console.info('[MML progress GET]', {
          action: 'load',
          activeLessonDay,
          currentDay,
          payloadDay: activeLessonDay,
          attempts_count: null,
          correct_count: null,
          wrong_count: null,
        })
        const data = await apiRequest('/progress/')
        const records = Array.isArray(data) ? data : data?.results || []
        const dayRecords = records
          .filter((item) => item?.product?.slug === COURSE_PRODUCT_SLUG && item?.day === activeLessonDay)
          .sort((a, b) => {
            const aTime = Date.parse(a?.updated_at || a?.last_activity_at || a?.created_at || 0) || 0
            const bTime = Date.parse(b?.updated_at || b?.last_activity_at || b?.created_at || 0) || 0
            return bTime - aTime
          })
        if (!active) return

        const dayRecord = dayRecords[0] || null
        const totalExercisesForDay = getTotalExercisesCount()
        const dayAlreadyCompleted = Boolean(dayRecord?.completed) || completedDays.includes(activeLessonDay)
        const restoredAttempts = Number.isInteger(dayRecord?.attempts_count) ? dayRecord.attempts_count : 0
        const restoredCompletedExercises = getCompletedExerciseCountFromRecord(dayRecord, totalExercisesForDay)
        const restoredCorrect = Math.max(
          0,
          Math.min(Number.isInteger(dayRecord?.correct_count) ? dayRecord.correct_count : 0, restoredCompletedExercises),
        )
        const restoredWrong = Math.max(
          0,
          Math.min(
            Number.isInteger(dayRecord?.wrong_count) ? dayRecord.wrong_count : 0,
            totalExercisesForDay - restoredCorrect,
          ),
        )
        currentExerciseHadMistakeRef.current = restoredCorrect + restoredWrong > restoredCompletedExercises
        const hasSavedPartial = restoredCompletedExercises > 0 && restoredCompletedExercises < totalExercisesForDay
        if (dayAlreadyCompleted && !hasSavedPartial) {
          setDayAttemptsCount(0)
          setDayCompletedExerciseCount(0)
          setDayCorrectCount(0)
          setDayWrongCount(0)
          setTotalCorrect(0)
          setCurrentStreak(0)
          setBestStreak(0)
          return
        }
        setDayAttemptsCount(restoredAttempts)
        setDayCompletedExerciseCount(restoredCompletedExercises)
        setDayCorrectCount(restoredCorrect)
        setDayWrongCount(restoredWrong)
        setTotalCorrect(restoredCorrect)
        if (dayRecord && Number.isInteger(dayRecord.day)) {
          setProgressByDay((prev) => ({ ...prev, [dayRecord.day]: dayRecord }))
        }
        if (restoredCompletedExercises >= totalExercisesForDay) {
          if (!dayAlreadyCompleted) {
            finalizePracticeFromCounts({
              attemptsCount: restoredAttempts,
              completedExerciseCount: restoredCompletedExercises,
              correctCount: restoredCorrect,
              wrongCount: restoredWrong,
            })
          }
          return
        }
        const clampedCompletedExercises = Math.max(0, Math.min(restoredCompletedExercises, totalExercisesForDay - 1))
        if (isIntegralMixedDay) {
          setCurrentBlockIndex(0)
          setCurrentExerciseIndex(clampedCompletedExercises)
        } else {
          setCurrentBlockIndex(Math.floor(clampedCompletedExercises / EXERCISES_PER_BLOCK))
          setCurrentExerciseIndex(clampedCompletedExercises % EXERCISES_PER_BLOCK)
        }
      } catch (error) {
        if (active) setProgressError(error.message)
      } finally {
        if (active) {
          practiceHydrationKeyRef.current = hydrationKey
          setPracticeProgressLoading(false)
        }
      }
    }
    hydratePracticeProgress()
    return () => {
      active = false
    }
  }, [screen, lessonStage, activeLessonDay, authUser, hasPremiumAccess, isIntegralMixedDay, completedDays])

  useEffect(() => {
    if (!authUser || !hasPremiumAccess) return
    if (screen !== 'lesson' || lessonStage !== 'intro' || activeEvaluation) return

    let active = true
    async function hydrateIntroProgress() {
      try {
        const data = await apiRequest('/progress/')
        const records = Array.isArray(data) ? data : data?.results || []
        const dayRecords = records
          .filter((item) => item?.product?.slug === COURSE_PRODUCT_SLUG && item?.day === activeLessonDay)
          .sort((a, b) => {
            const aTime = Date.parse(a?.updated_at || a?.last_activity_at || a?.created_at || 0) || 0
            const bTime = Date.parse(b?.updated_at || b?.last_activity_at || b?.created_at || 0) || 0
            return bTime - aTime
          })
        if (!active) return

        const dayRecord = dayRecords[0] || null
        if (dayRecord && Number.isInteger(dayRecord.day)) {
          setProgressByDay((prev) => ({ ...prev, [dayRecord.day]: dayRecord }))
        }

        const restoredAttempts = Number.isInteger(dayRecord?.attempts_count) ? dayRecord.attempts_count : 0
        const totalForIntro = isIntegralMixedDay ? INTEGRAL_TOTAL_EXERCISES : TOTAL_EXERCISES
        const restoredCompletedExercises = getCompletedExerciseCountFromRecord(dayRecord, totalForIntro)
        const restoredCorrect = Math.max(
          0,
          Math.min(Number.isInteger(dayRecord?.correct_count) ? dayRecord.correct_count : 0, restoredCompletedExercises),
        )
        const restoredWrong = Math.max(
          0,
          Math.min(
            Number.isInteger(dayRecord?.wrong_count) ? dayRecord.wrong_count : 0,
            totalForIntro - restoredCorrect,
          ),
        )
        const hasLocalPartial =
          (dayAttemptsCount > 0 || dayCompletedExerciseCount > 0) && dayCompletedExerciseCount < totalForIntro
        if (hasLocalPartial) return
        const hasSavedPartial =
          (restoredAttempts > 0 || restoredCompletedExercises > 0) && restoredCompletedExercises < totalForIntro

        if (hasSavedPartial) {
          setDayAttemptsCount(restoredAttempts)
          setDayCompletedExerciseCount(restoredCompletedExercises)
          setDayCorrectCount(restoredCorrect)
          setDayWrongCount(restoredWrong)
          setTotalCorrect(restoredCorrect)
          return
        }

        if (restoredAttempts === 0 || dayRecord?.completed || completedDays.includes(activeLessonDay) || restoredCompletedExercises >= totalForIntro) {
          setDayAttemptsCount(0)
          setDayCompletedExerciseCount(0)
          setDayCorrectCount(0)
          setDayWrongCount(0)
          setTotalCorrect(0)
        }
      } catch {
        // The full progress loader owns user-facing progress errors.
      }
    }
    hydrateIntroProgress()
    return () => {
      active = false
    }
  }, [screen, lessonStage, activeLessonDay, authUser, hasPremiumAccess, activeEvaluation, isIntegralMixedDay, dayAttemptsCount, dayCompletedExerciseCount, completedDays])

  function markSession(moduleName) {
    let nextStats = dashboardStats
    setDashboardStats((prev) => ({
      ...prev,
      lastSessionAt: new Date().toISOString(),
      lastModule: moduleName,
    }))
    nextStats = {
      ...dashboardStats,
      lastSessionAt: new Date().toISOString(),
      lastModule: moduleName,
    }
    return nextStats
  }

  function openLogin() {
    setAuthError('')
    setPasswordResetError('')
    setPasswordResetSuccess('')
    setSidebarOpen(false)
    setScreen('login')
  }

  function openRegister() {
    setAuthError('')
    setPasswordResetError('')
    setPasswordResetSuccess('')
    setSidebarOpen(false)
    setScreen('register')
  }

  function openAccount() {
    setAuthError('')
    setProfileError('')
    setProfileSuccess('')
    setSidebarOpen(false)
    setScreen(authUser ? 'account' : 'login')
  }

  function openPasswordResetRequest() {
    setAuthError('')
    setPasswordResetError('')
    setPasswordResetSuccess('')
    setSidebarOpen(false)
    setScreen('reset-password-request')
  }

  function openDashboard() {
    setSidebarOpen(false)
    setScreen('home')
  }

  function openProgress() {
    setSidebarOpen(false)
    setScreen('days')
  }

  async function submitAuth(mode, form) {
    setAuthSubmitting(true)
    setAuthError('')
    try {
      const path = mode === 'register' ? '/auth/register/' : '/auth/login/'
      const payload = mode === 'register'
        ? form
        : { email: form.email, password: form.password }
      await apiRequest(path, {
        method: 'POST',
        body: JSON.stringify(payload),
      })
      const user = await apiRequest('/me/')
      setAuthUser(user)
      setScreen('home')
    } catch (error) {
      setAuthError(error.message)
    } finally {
      setAuthSubmitting(false)
    }
  }

  async function requestPasswordReset(form) {
    setPasswordResetLoading(true)
    setPasswordResetError('')
    setPasswordResetSuccess('')
    try {
      const response = await apiRequest('/auth/password-reset/', {
        method: 'POST',
        body: JSON.stringify({ email: form.email }),
      })
      setPasswordResetSuccess(response?.detail || 'Si el correo existe, enviaremos instrucciones.')
    } catch (error) {
      setPasswordResetError(error.message)
    } finally {
      setPasswordResetLoading(false)
    }
  }

  async function confirmPasswordReset(form) {
    setPasswordResetLoading(true)
    setPasswordResetError('')
    setPasswordResetSuccess('')
    try {
      const response = await apiRequest('/auth/password-reset/confirm/', {
        method: 'POST',
        body: JSON.stringify(form),
      })
      setPasswordResetSuccess(response?.detail || 'Contraseña actualizada correctamente.')
      if (typeof window !== 'undefined') {
        window.history.replaceState({}, '', '/')
      }
    } catch (error) {
      setPasswordResetError(error.message)
    } finally {
      setPasswordResetLoading(false)
    }
  }

  async function saveProfile(form) {
    setProfileLoading(true)
    setProfileError('')
    setProfileSuccess('')
    try {
      const user = await apiRequest('/me/', {
        method: 'PATCH',
        body: JSON.stringify({
          first_name: form.first_name,
          last_name: form.last_name,
          email: form.email,
        }),
      })
      setAuthUser(user)
      setProfileSuccess('Perfil actualizado correctamente.')
      return true
    } catch (error) {
      setProfileError(error.message)
      return false
    } finally {
      setProfileLoading(false)
    }
  }

  async function handleLogout() {
    setAuthError('')
    try {
      await apiRequest('/auth/logout/', { method: 'POST' })
    } catch {
      // If the session is already gone, clear local auth state anyway.
    }
    setAuthUser(null)
    setEntitlements([])
    setCompletedDays([])
    setUnlockedDay(1)
    setCurrentDay(1)
    resetPracticeState()
    setScreen('home')
  }

  function registerPracticeAnswer(isCorrect) {
    const today = getTodayIsoDate()
    let nextStats = dashboardStats
    setDashboardStats((prev) => {
      const currentDayStats = prev.dailyPractice[today] || { attempts: 0, correct: 0 }
      const nextDayStats = {
        attempts: currentDayStats.attempts + 1,
        correct: currentDayStats.correct + (isCorrect ? 1 : 0),
      }
      nextStats = {
        ...prev,
        dailyPractice: {
          ...prev.dailyPractice,
          [today]: nextDayStats,
        },
      }
      return nextStats
    })
    return nextStats
  }

  async function persistProgress(nextCompletedDays, nextUnlockedDay, nextCurrentDay, statsOverride = dashboardStats, lessonResult = {}, action = 'save') {
    const progressPayload = {
      completedDays: nextCompletedDays,
      unlockedDay: nextUnlockedDay,
      currentDay: nextCurrentDay,
    }

    saveProgress(progressPayload)

    if (!authUser || !hasPremiumAccess) return null

    try {
      const payloadDay = Number.isInteger(lessonResult.day) ? lessonResult.day : (activeLessonDay || nextCurrentDay)
      const body = {
        product_slug: COURSE_PRODUCT_SLUG,
        day: payloadDay,
        completed: Boolean(lessonResult.completed),
        last_score: lessonResult.lastScore ?? null,
        attempts_count: lessonResult.attemptsCount ?? 0,
        correct_count: lessonResult.correctCount ?? 0,
        wrong_count: lessonResult.wrongCount ?? 0,
        current_day: nextCurrentDay,
        unlocked_day: nextUnlockedDay,
        completed_days: nextCompletedDays,
        stats: {
          ...(lessonResult.stats && typeof lessonResult.stats === 'object' ? lessonResult.stats : {}),
          ...(Number.isInteger(lessonResult.completedExerciseCount)
            ? { completed_exercises: lessonResult.completedExerciseCount }
            : {}),
        },
        total_exercises: getTotalExercisesCount(),
      }
      if (Object.prototype.hasOwnProperty.call(lessonResult, 'completedAt')) {
        body.completed_at = lessonResult.completedAt
      }
      const optimisticRecord = {
        product: { slug: COURSE_PRODUCT_SLUG },
        day: body.day,
        completed: body.completed,
        last_score: body.last_score,
        best_score: progressByDay[body.day]?.best_score ?? body.last_score ?? 0,
        attempts_count: body.attempts_count,
        correct_count: body.correct_count,
        wrong_count: body.wrong_count,
        current_day: body.current_day,
        unlocked_day: body.unlocked_day,
        completed_days: body.completed_days,
        stats: body.stats,
        updated_at: new Date().toISOString(),
      }
      setProgressByDay((prev) => ({ ...prev, [body.day]: { ...(prev[body.day] || {}), ...optimisticRecord } }))
      console.info('[MML progress POST]', {
        action,
        activeLessonDay,
        currentDay,
        payloadDay: body.day,
        attempts_count: body.attempts_count,
        correct_count: body.correct_count,
        wrong_count: body.wrong_count,
      })
      const savedRecord = await apiRequest('/progress/', {
        method: 'POST',
        body: JSON.stringify(body),
      })
      if (savedRecord && typeof savedRecord === 'object') {
        const reconciled = normalizeProgressRecord(savedRecord)
        if (Number.isInteger(reconciled.day)) {
          setProgressByDay((prev) => ({ ...prev, [reconciled.day]: savedRecord }))
        }
        setCompletedDays(reconciled.completedDays)
        setUnlockedDay(reconciled.unlockedDay)
        setCurrentDay(reconciled.currentDay)
        setActiveProgressDay(reconciled.currentDay || nextCurrentDay || 1)
      }
      setProgressError('')
      return savedRecord
    } catch (error) {
      console.error('Error saving progress to backend:', error)
      setProgressError(error.message)
      return null
    }
  }

  function resetPracticeState() {
    setLessonBlocks(emptyLessonBlocks())
    setCurrentBlockIndex(0)
    setCurrentExerciseIndex(0)
    setTotalCorrect(0)
    setFinalScore(0)
    setReadyToShowResult(false)
    setAnswerStatus(null)
    setFeedback('')
    setHelpOpen('')
    setActiveLessonSectionIndex(0)
    setBlockAlert('')
    setBlockAlertType('')
    setDayAttemptsCount(0)
    setDayCompletedExerciseCount(0)
    setDayCorrectCount(0)
    setDayWrongCount(0)
    setCurrentStreak(0)
    setBestStreak(0)
    answerLockedRef.current = false
    currentExerciseHadMistakeRef.current = false
    if (answerAdvanceTimeoutRef.current) {
      window.clearTimeout(answerAdvanceTimeoutRef.current)
      answerAdvanceTimeoutRef.current = null
    }
    setAnswerLocked(false)
    setCurrentExercisePlayed(false)
    setExerciseAudioPlaying(false)
    setSessionAudioReady(false)
  }

  function getTotalExercisesForDay(day, dayDataOverride = null) {
    if (!dayDataOverride) return getTotalExercisesForCourseDay(day)
    const plan = getDayLearningPlan({ day, month: dayDataOverride.month })
    const resolvedType = dayDataOverride.type || plan.type || 'practice'
    return resolvedType === 'review' || resolvedType === 'test' || resolvedType === 'final_test'
      ? INTEGRAL_TOTAL_EXERCISES
      : TOTAL_EXERCISES
  }

  function getSavedDayRecord(day) {
    return progressByDay[day] || null
  }

  function getSavedLessonSnapshot(day, dayDataOverride = null) {
    const dayRecord = getSavedDayRecord(day)
    const totalForDay = getTotalExercisesForDay(day, dayDataOverride)
    const attempts = Number.isInteger(dayRecord?.attempts_count) ? dayRecord.attempts_count : 0
    const completedExercises = getCompletedExerciseCountFromRecord(dayRecord, totalForDay)
    const correct = Math.max(0, Math.min(Number.isInteger(dayRecord?.correct_count) ? dayRecord.correct_count : 0, completedExercises))
    const wrong = Math.max(
      0,
      Math.min(Number.isInteger(dayRecord?.wrong_count) ? dayRecord.wrong_count : 0, totalForDay - correct),
    )
    const hasPartial = (attempts > 0 || completedExercises > 0) && completedExercises < totalForDay
    const hasResult =
      dayRecord &&
      (typeof dayRecord.last_score === 'number' ||
        typeof dayRecord.best_score === 'number' ||
        attempts >= totalForDay ||
        Boolean(dayRecord.completed))

    return {
      record: dayRecord,
      total: totalForDay,
      attempts,
      completedExercises,
      correct,
      wrong,
      hasPartial,
      hasResult,
    }
  }

  function getDayStatus(day) {
    if (completedDays.includes(day)) return 'completed'
    const savedSnapshot = getSavedLessonSnapshot(day)
    if (savedSnapshot.hasPartial) return 'in-progress'
    if (TEST_MODE || day <= unlockedDay) return 'available'
    return 'locked'
  }

  function enterLesson(day) {
    if (!authUser) {
      setScreen('login')
      return
    }
    if (!hasPremiumAccess) {
      setScreen('premium-lock')
      return
    }
    if (!TEST_MODE && day > unlockedDay) return
    const targetDayData = COURSE_DAYS.find((item) => item.day === day) || COURSE_DAYS[0]
    const totalBeforeReset = getTotalExercisesForDay(day, targetDayData)
    const localPartialSnapshot =
      activeLessonDay === day &&
      (dayAttemptsCount > 0 || dayCompletedExerciseCount > 0) &&
      dayCompletedExerciseCount < totalBeforeReset
        ? {
            attempts: dayAttemptsCount,
            completedExercises: dayCompletedExerciseCount,
            correct: dayCorrectCount,
            wrong: dayWrongCount,
            totalCorrect,
          }
        : null
    setActiveEvaluation(null)
    setCurrentDay(day)
    setActiveLessonDay(day)
    setScreen('lesson')
    setSidebarOpen(false)
    setLessonStage('intro')
    setJustUnlockedDay(null)
    resetPracticeState()
    const savedSnapshot = getSavedLessonSnapshot(day, targetDayData)
    if (localPartialSnapshot) {
      setDayAttemptsCount(localPartialSnapshot.attempts)
      setDayCompletedExerciseCount(localPartialSnapshot.completedExercises)
      setDayCorrectCount(localPartialSnapshot.correct)
      setDayWrongCount(localPartialSnapshot.wrong)
      setTotalCorrect(localPartialSnapshot.totalCorrect)
    } else if (savedSnapshot.hasPartial) {
      setDayAttemptsCount(savedSnapshot.attempts)
      setDayCompletedExerciseCount(savedSnapshot.completedExercises)
      setDayCorrectCount(savedSnapshot.correct)
      setDayWrongCount(savedSnapshot.wrong)
      setTotalCorrect(savedSnapshot.correct)
    }
    markSession('Entrenamiento Intuitivo')
  }

  function enterEvaluation(evaluation) {
    if (!authUser) {
      setScreen('login')
      return
    }
    if (!hasPremiumAccess) {
      setScreen('premium-lock')
      return
    }
    if (!evaluation) return
    setActiveEvaluation(evaluation)
    setCurrentDay(evaluation.sourceDay)
    setActiveLessonDay(evaluation.sourceDay)
    setScreen('lesson')
    setSidebarOpen(false)
    setLessonStage('intro')
    setJustUnlockedDay(null)
    resetPracticeState()
    markSession('Desafío final')
  }

  function openNextAvailableLesson() {
    const availableDayLimit = TEST_MODE ? DISPLAY_TOTAL_DAYS : unlockedDay
    const desiredDay = Math.min(
      availableDayLimit,
      Math.max(1, activeProgressDay || currentDay || 1),
    )
    const nextOpenDay = desiredDay

    enterLesson(nextOpenDay)
  }

  function isMonthUnlocked(month) {
    if (TEST_MODE) return true
    return !month.locked
  }

  function isMonthTestUnlocked(monthId) {
    if (TEST_MODE) return true
    const month = COURSE_MONTH_TABS.find((item) => item.id === monthId)
    if (!month) return false
    return completedDays.includes(month.endDay)
  }

  function isFinalTestUnlocked() {
    if (TEST_MODE) return true
    return completedDays.includes(DISPLAY_TOTAL_DAYS)
  }

  function openMonthTest(monthTest) {
    if (!isMonthTestUnlocked(monthTest.month)) return
    enterEvaluation(monthTest)
  }

  function openFinalTest() {
    if (!isFinalTestUnlocked()) return
    enterEvaluation(FINAL_TEST)
  }

  async function restartCurrentLesson() {
    const resetDay = activeLessonDay
    const wasCompleted = completedDays.includes(resetDay)
    resetPracticeState()
    setLessonStage('intro')
    setJustUnlockedDay(null)

    const savedRecord = await persistProgress(wasCompleted ? completedDays : completedDays.filter((day) => day !== resetDay), unlockedDay, resetDay, dashboardStats, {
      day: resetDay,
      completed: wasCompleted,
      ...(wasCompleted ? {} : { completedAt: null }),
      lastScore: 0,
      attemptsCount: 0,
      completedExerciseCount: 0,
      correctCount: 0,
      wrongCount: 0,
    }, 'reset')
    if (savedRecord && typeof savedRecord === 'object') {
      const reconciled = normalizeProgressRecord(savedRecord)
      setDayAttemptsCount(reconciled.attemptsCount)
      setDayCompletedExerciseCount(getCompletedExerciseCountFromRecord(savedRecord, getTotalExercisesCount()))
      setDayCorrectCount(reconciled.correctCount)
      setDayWrongCount(reconciled.wrongCount)
      setTotalCorrect(reconciled.correctCount)
    }
  }

  function backToDays() {
    if (screen === 'lesson' && lessonStage !== 'intro') {
      setLessonStage('intro')
      setAnswerStatus(null)
      setFeedback('')
      setHelpOpen('')
      setBlockAlert('')
      setBlockAlertType('')
      return
    }

    setScreen('days')
    setLessonStage('intro')
    setAnswerStatus(null)
    setFeedback('')
    setHelpOpen('')
    setBlockAlert('')
    setBlockAlertType('')
  }

  function goToSingAndCompare() {
    if (!authUser) {
      setScreen('login')
      setSidebarOpen(false)
      return
    }
    if (!hasPremiumAccess) {
      setScreen('premium-lock')
      setSidebarOpen(false)
      return
    }
    setSidebarOpen(false)
    markSession('Canta y Compara')
    setScreen('sing-and-compare')
  }

  function goToTuner() {
    if (!authUser) {
      setScreen('login')
      setSidebarOpen(false)
      return
    }
    if (!hasPremiumAccess) {
      setScreen('premium-lock')
      setSidebarOpen(false)
      return
    }
    setSidebarOpen(false)
    markSession('Afinador')
    setScreen('tuner')
  }

  function goToMetronome() {
    if (!authUser) {
      setScreen('login')
      setSidebarOpen(false)
      return
    }
    if (!hasPremiumAccess) {
      setScreen('premium-lock')
      setSidebarOpen(false)
      return
    }
    setSidebarOpen(false)
    markSession('Metrónomo')
    setScreen('metronome')
  }

  function goToChords() {
    if (!authUser) {
      setScreen('login')
      setSidebarOpen(false)
      return
    }
    if (!hasPremiumAccess) {
      setScreen('premium-lock')
      setSidebarOpen(false)
      return
    }
    setSidebarOpen(false)
    markSession('Acordes')
    setScreen('chords')
  }

  function goToRhythmTrainer() {
    if (!authUser) {
      setScreen('login')
      setSidebarOpen(false)
      return
    }
    if (!hasPremiumAccess) {
      setScreen('premium-lock')
      setSidebarOpen(false)
      return
    }
    setSidebarOpen(false)
    markSession('Entrenador Rítmico')
    setScreen('rhythm-trainer')
  }

  function goToMusicalNotation() {
    if (!authUser) {
      setScreen('login')
      setSidebarOpen(false)
      return
    }
    if (!hasPremiumAccess) {
      setScreen('premium-lock')
      setSidebarOpen(false)
      return
    }
    setSidebarOpen(false)
    markSession('Cifrado Musical')
    setScreen('musical-notation')
  }

  function goToIntuitiveTraining() {
    setSelectedMonth(1)
    enterLesson(Math.max(1, activeProgressDay || currentDay || 1))
  }

  function startPractice(resumeFromProgress = false) {
    const isEvaluation = Boolean(currentDayPlan.metadata?.isEvaluation)
    const isIntegralMode = isReviewDay || isEvaluation
    const integralGroups = MODULE_INTEGRAL_GROUPS[currentDayData.module || currentDayPlan.module] || [
      ['binary'],
      ['comparison'],
      ['sequence'],
    ]
    if (isIntegralMode) {
      const reviewDifficultyCycle = ['easy', 'medium', 'hard', 'medium', 'hard']
      const bossDifficultyCycle = ['medium', 'hard', 'hard', 'medium', 'hard']
      const difficultyCycle = isEvaluation ? bossDifficultyCycle : reviewDifficultyCycle
      const mixedExercises = shuffleItems(
        integralGroups.flatMap((groupTypes, groupIndex) => (
          difficultyCycle.slice(0, INTEGRAL_EXERCISES_PER_GROUP).map((difficulty, exerciseIndex) => (
            generateExercises({
              day: activeLessonDay,
              month: currentDayData.month,
              count: 1,
              block: groupIndex + 1,
              difficulty,
              allowedExerciseTypes: groupTypes,
              dayType: currentDayPlan.type,
              isTest: Boolean(currentDayPlan.metadata?.isTest),
            })[0]
          ))
        )).filter(Boolean),
      ).slice(0, INTEGRAL_TOTAL_EXERCISES)

      setLessonBlocks({
        ...emptyLessonBlocks(),
        [INTEGRAL_BLOCK_KEY]: mixedExercises,
      })
      if (resumeFromProgress && (dayAttemptsCount > 0 || dayCompletedExerciseCount > 0) && dayCompletedExerciseCount < INTEGRAL_TOTAL_EXERCISES) {
        const clampedCompletedExercises = Math.max(0, Math.min(dayCompletedExerciseCount, INTEGRAL_TOTAL_EXERCISES - 1))
        setCurrentBlockIndex(0)
        setCurrentExerciseIndex(clampedCompletedExercises)
        setTotalCorrect(dayCorrectCount)
      } else {
        setCurrentBlockIndex(0)
        setCurrentExerciseIndex(0)
        setTotalCorrect(0)
        setDayAttemptsCount(0)
        setDayCompletedExerciseCount(0)
        setDayCorrectCount(0)
        setDayWrongCount(0)
        setCurrentStreak(0)
        setBestStreak(0)
      }
      setFinalScore(0)
      setReadyToShowResult(false)
      setAnswerStatus(null)
      setFeedback('')
      setHelpOpen('')
      setBlockAlert('')
      setBlockAlertType('')
      setJustUnlockedDay(null)
      setLessonStage('practice')
      return
    }

    const generatedExercisesByBlock = BLOCK_ORDER.reduce((acc, blockKey, blockIndex) => {
      acc[blockKey] = generateExercises({
        day: activeLessonDay,
        month: currentDayData.month,
        count: EXERCISES_PER_BLOCK,
        block: blockIndex + 1,
        difficulty: isEvaluation ? (currentDayPlan.difficulty || 'hard') : blockKey,
        allowedExerciseTypes: currentDayPlan.allowedExerciseTypes,
        dayType: currentDayPlan.type,
        isTest: Boolean(currentDayPlan.metadata?.isTest),
      })
      return acc
    }, emptyLessonBlocks())

    setLessonBlocks(generatedExercisesByBlock)
    if (resumeFromProgress && (dayAttemptsCount > 0 || dayCompletedExerciseCount > 0) && dayCompletedExerciseCount < TOTAL_EXERCISES) {
      const clampedCompletedExercises = Math.max(0, Math.min(dayCompletedExerciseCount, TOTAL_EXERCISES - 1))
      setCurrentBlockIndex(Math.floor(clampedCompletedExercises / EXERCISES_PER_BLOCK))
      setCurrentExerciseIndex(clampedCompletedExercises % EXERCISES_PER_BLOCK)
      setTotalCorrect(dayCorrectCount)
    } else {
      setCurrentBlockIndex(0)
      setCurrentExerciseIndex(0)
      setTotalCorrect(0)
      setDayAttemptsCount(0)
      setDayCompletedExerciseCount(0)
      setDayCorrectCount(0)
      setDayWrongCount(0)
      setCurrentStreak(0)
      setBestStreak(0)
    }
    setFinalScore(0)
    setReadyToShowResult(false)
    setAnswerStatus(null)
    setFeedback('')
    setHelpOpen('')
    setBlockAlert('')
    setBlockAlertType('')
    setJustUnlockedDay(null)
    setLessonStage('practice')
  }

  function showBlockAlert(message, alertType) {
    setBlockAlert(message)
    setBlockAlertType(alertType)
  }

  function getPianoSynth() {
    if (!synthRef.current) {
      synthRef.current = createPianoSampler(Tone)
    }
    return synthRef.current
  }

  async function startAudioContext() {
    if (!audioStartPromiseRef.current) {
      audioStartPromiseRef.current = Tone.start().then(() => {
        const warmTime = Tone.now() + 0.02
        getPianoSynth()?.triggerAttackRelease('C4', 0.02, warmTime, 0.001)
      }).catch((error) => {
        audioStartPromiseRef.current = null
        throw error
      }).finally(() => {
        audioStartPromiseRef.current = null
      })
    }
    return audioStartPromiseRef.current
  }

  function prepareAudioInstrumentsForExercise(exercise = null) {
    getPianoSynth()
    if (pianoSoundMode === 'organ') getOrganSynth()
    if (pianoSoundMode === 'bass') getBassSynth()
    if (exercise?.audioData?.mode === 'chord') {
      getOrganSynth()
      getBassSynth()
    }
    Tone.loaded().catch(() => {})
  }

  async function prepareExerciseAudio(exercise = null, { unlock = false } = {}) {
    prepareAudioInstrumentsForExercise(exercise)
    if (!unlock) return false
    try {
      await startAudioContext()
      const target = getPlaybackTarget()
      if (target?.loaded === false) await Tone.loaded()
      return true
    } catch (error) {
      console.error('Error al preparar audio:', error)
      return false
    }
  }

  async function warmAudioInstruments(mode = pianoSoundMode) {
    if (audioWarmupStartedRef.current) return
    audioWarmupStartedRef.current = true
    try {
      await startAudioContext()
      if (mode === 'organ') getOrganSynth()
      else if (mode === 'bass') getBassSynth()
      else getPianoSynth()
      Tone.loaded().catch(() => {})
    } catch (error) {
      console.error('Error al preparar audio:', error)
    }
  }

  function updatePianoSoundMode(nextMode) {
    if (!PIANO_SOUND_MODES.has(nextMode)) return
    setPianoSoundMode(nextMode)
    if (nextMode === 'organ') getOrganSynth()
    else if (nextMode === 'bass') getBassSynth()
    else getPianoSynth()
    Tone.loaded().catch(() => {})
  }

  function getOrganSynth() {
    if (!organSynthRef.current) {
      organSynthRef.current = createOrganSynth(Tone)
    }
    return organSynthRef.current
  }

  function getBassSynth() {
    if (!bassSynthRef.current) {
      bassSynthRef.current = createBassSynth(Tone)
    }
    return bassSynthRef.current
  }

  function getPlaybackTarget() {
    if (pianoSoundMode === 'organ') return getOrganSynth()
    if (pianoSoundMode === 'bass') return getBassSynth()
    return getPianoSynth()
  }

  function getPlaybackValue(value) {
    if (pianoSoundMode !== 'bass') return value
    return getBassPlaybackValue(value)
  }

  async function playTone(frequency, duration = '1') {
    const playbackTarget = getPlaybackTarget()
    if (!playbackTarget) return
    try {
      await prepareExerciseAudio(null, { unlock: true })
      if (playbackTarget.loaded === false) await Tone.loaded()
      playbackTarget.triggerAttackRelease(getPlaybackValue(frequency), duration)
    } catch (error) {
      console.error('Error al reproducir sonido:', error)
    }
  }

  async function playFrequencies(frequencies, duration = '1') {
    const playbackTarget = getPlaybackTarget()
    if (!playbackTarget) return
    try {
      await prepareExerciseAudio(null, { unlock: true })
      if (playbackTarget.loaded === false) await Tone.loaded()
      playbackTarget.triggerAttackRelease(getPlaybackValue(frequencies), duration)
    } catch (error) {
      console.error('Error al reproducir acorde:', error)
    }
  }

  function wait(milliseconds) {
    return new Promise((resolve) => {
      window.setTimeout(resolve, milliseconds)
    })
  }

  async function playExerciseAudio(exercise) {
    if (!exercise) return
    const token = playbackTokenRef.current + 1
    playbackTokenRef.current = token
    const ready = await prepareExerciseAudio(exercise, { unlock: true })
    if (!ready || playbackTokenRef.current !== token) return
    const playbackTarget = getPlaybackTarget()
    if (!playbackTarget) return
    if (playbackTarget.loaded === false) await Tone.loaded()

    if (exercise.audioData?.tones?.length) {
      const tones = exercise.audioData.tones
      const gapMs = exercise.audioData.gapMs ?? 320

      if (exercise.audioData.mode === 'chord') {
        playbackTarget.triggerAttackRelease(
          getPlaybackValue(tones.map((tone) => tone.frequency).filter((frequency) => frequency > 0)),
          '1.2',
        )
        await wait(1200)
        return
      }

      for (let index = 0; index < tones.length; index += 1) {
        if (playbackTokenRef.current !== token) return
        const tone = tones[index]
        const duration = tone.duration || '0.65'
        if (!tone.rest && tone.frequency > 0) {
          playbackTarget.triggerAttackRelease(
            getPlaybackValue(tone.frequency),
            duration,
          )
        }
        if (index + 1 < tones.length) {
          await wait(gapMs)
        }
      }
      return
    }

    // Backward compatibility for previously stored fixed exercises.
    if (exercise.audio) {
      await playTone(exercise.audio.frequency, exercise.audio.kind)
    }
  }

  async function playLessonExample(example) {
    if (!example?.audioData?.tones?.length) return
    await playExerciseAudio({ audioData: example.audioData })
  }

  async function playCentralDoReference() {
    await playTone(261.63)
  }

  async function previewPianoNote(note) {
    await playTone(NOTE_FREQUENCIES[note] || 261.63, pianoSoundMode === 'organ' ? 0.38 : '8n')
  }

  async function previewMelodicBlock(block) {
    if (!Array.isArray(block?.notes) || block.notes.length === 0) return
    await playExerciseAudio({
      audioData: {
        mode: 'sequence',
        gapMs: 170,
        tones: block.notes.map((note) => ({ frequency: NOTE_FREQUENCIES[note] || 261.63, note })),
      },
    })
  }

  async function previewSequenceOption(option) {
    const notes = String(option?.value || '').split('-').filter(Boolean)
    if (notes.length === 0) return
    const exercise = getCurrentExercise()
    await playExerciseAudio({
      audioData: {
        mode: 'sequence',
        gapMs: exercise?.audioData?.gapMs ?? 260,
        tones: notes.map((note) => ({ frequency: NOTE_FREQUENCIES[note] || 261.63, note })),
      },
    })
  }

  function getCurrentExercise() {
    const activeBlockOrder = isIntegralMixedDay ? [INTEGRAL_BLOCK_KEY] : BLOCK_ORDER
    const blockKey = activeBlockOrder[currentBlockIndex] || activeBlockOrder[0]
    const blockExercises = lessonBlocks[blockKey] || []
    const exerciseIndex = blockExercises.length > 0
      ? Math.max(0, Math.min(currentExerciseIndex, blockExercises.length - 1))
      : currentExerciseIndex
    return blockExercises[exerciseIndex] || null
  }

  function getExerciseOptions(exercise) {
    if (Array.isArray(exercise?.options) && exercise.options.length > 0) return exercise.options
    return [
      { value: 'grave', label: 'Grave' },
      { value: 'agudo', label: 'Agudo' },
    ]
  }

  async function playCurrentExercise() {
    if (exerciseAudioPlaying) return
    if (dayCompletedExerciseCount >= getTotalExercisesCount()) {
      finishLesson()
      return
    }
    let exercise = getCurrentExercise()
    if (!exercise) return
    answerLockedRef.current = false
    setAnswerLocked(false)

    if (answerStatus === 'correct') {
      const { isLastExerciseInBlock, isLastBlock } = getNextProgressState()
      if (isLastExerciseInBlock && isLastBlock) {
        setReadyToShowResult(true)
        setAnswerStatus(null)
        setFeedback('')
        return
      }

      const activeBlockOrder = isIntegralMixedDay ? [INTEGRAL_BLOCK_KEY] : BLOCK_ORDER
      if (!isLastExerciseInBlock) {
        const nextExerciseIndex = currentExerciseIndex + 1
        setCurrentExerciseIndex(nextExerciseIndex)
        exercise = lessonBlocks[activeBlockOrder[currentBlockIndex]]?.[nextExerciseIndex]
      } else if (isIntegralMixedDay) {
        setReadyToShowResult(true)
        setAnswerStatus(null)
        setFeedback('')
        return
      } else {
        const nextBlockIndex = currentBlockIndex + 1
        const nextBlockKey = activeBlockOrder[nextBlockIndex]
        setCurrentBlockIndex(nextBlockIndex)
        setCurrentExerciseIndex(0)
        showBlockAlert(`Pasaste al bloque ${getBlockLabel(nextBlockKey)}`, nextBlockKey)
        exercise = lessonBlocks[nextBlockKey]?.[0]
      }
    }

    if (answerStatus === 'incorrect' || answerStatus === 'correct') {
      setAnswerStatus(null)
      setFeedback('')
    }
    if (blockAlert) {
      setBlockAlert('')
      setBlockAlertType('')
    }
    if (timerDuration !== null && !timerStarted) {
      setExerciseTimer((prev) => (prev === null ? timerDuration : prev))
      setTimerStarted(true)
    }
    if (!exercise) return
    setExerciseAudioPlaying(true)
    try {
      await playExerciseAudio(exercise)
      setCurrentExercisePlayed(true)
    } finally {
      setExerciseAudioPlaying(false)
    }
  }

  async function handlePracticeAudioButton() {
    if (readyToShowResult) {
      finishLesson()
      return
    }
    if (exerciseAudioPlaying) return
    const exercise = getCurrentExercise()
    if (!exercise) return
    if (!sessionAudioReady) {
      setExerciseAudioPlaying(true)
      try {
        const ready = await prepareExerciseAudio(exercise, { unlock: true })
        if (ready) setSessionAudioReady(true)
      } finally {
        setExerciseAudioPlaying(false)
      }
      return
    }
    await playCurrentExercise()
  }

  function moveToNextExerciseAfterAnswer() {
    const { isLastExerciseInBlock, isLastBlock } = getNextProgressState()
    if (isLastExerciseInBlock && isLastBlock) {
      finishLesson()
      return
    }

    const activeBlockOrder = isIntegralMixedDay ? [INTEGRAL_BLOCK_KEY] : BLOCK_ORDER
    if (!isLastExerciseInBlock) {
      setCurrentExerciseIndex((prev) => prev + 1)
    } else if (!isIntegralMixedDay) {
      const nextBlockIndex = currentBlockIndex + 1
      const nextBlockKey = activeBlockOrder[nextBlockIndex]
      setCurrentBlockIndex(nextBlockIndex)
      setCurrentExerciseIndex(0)
      showBlockAlert(`Pasaste al bloque ${getBlockLabel(nextBlockKey)}`, nextBlockKey)
    } else {
      setReadyToShowResult(true)
    }

    answerLockedRef.current = false
    currentExerciseHadMistakeRef.current = false
    setAnswerLocked(false)
    setAnswerStatus(null)
    setFeedback('')
    setCurrentExercisePlayed(false)
  }

  function scheduleNextExerciseAfterAnswer() {
    if (answerAdvanceTimeoutRef.current) {
      window.clearTimeout(answerAdvanceTimeoutRef.current)
    }
    answerAdvanceTimeoutRef.current = window.setTimeout(() => {
      answerAdvanceTimeoutRef.current = null
      moveToNextExerciseAfterAnswer()
    }, ANSWER_ADVANCE_DELAY_MS)
  }

  function handlePracticeAnswer(option) {
    if (practiceProgressLoading) return
    if (dayCompletedExerciseCount >= getTotalExercisesCount()) {
      finishLesson()
      return
    }

    const exercise = getCurrentExercise()
    if (!exercise) return
    if (lessonStage !== 'practice' || readyToShowResult || answerStatus !== null) return
    if (answerLockedRef.current) return
    answerLockedRef.current = true
    setAnswerLocked(true)

    const correctAnswer = exercise.correctAnswer ?? exercise.correct_answer
    const isCorrect = option === correctAnswer
    registerPracticeAnswer(isCorrect)
    setCurrentExercisePlayed(false)
    const nextAttemptsCount = dayAttemptsCount + 1
    const nextCompletedExerciseCount = dayCompletedExerciseCount + 1
    const alreadyMarkedWrong = currentExerciseHadMistakeRef.current
    const nextCorrectCount = dayCorrectCount + (isCorrect && !alreadyMarkedWrong ? 1 : 0)
    const nextWrongCount = dayWrongCount + (!isCorrect && !alreadyMarkedWrong ? 1 : 0)
    if (!isCorrect && !alreadyMarkedWrong) {
      currentExerciseHadMistakeRef.current = true
    }
    setDayAttemptsCount(nextAttemptsCount)
    setDayCompletedExerciseCount(nextCompletedExerciseCount)
    setDayCorrectCount(nextCorrectCount)
    setDayWrongCount(nextWrongCount)

    if (isCorrect) {
      setCurrentStreak((prev) => {
        const next = prev + 1
        setBestStreak((currentBest) => Math.max(currentBest, next))
        return next
      })
    } else {
      setCurrentStreak(0)
    }

    if (!activeEvaluation) {
      persistProgress(completedDays, unlockedDay, activeLessonDay, dashboardStats, {
        day: activeLessonDay,
        completed: completedDays.includes(activeLessonDay),
        attemptsCount: nextAttemptsCount,
        completedExerciseCount: nextCompletedExerciseCount,
        correctCount: nextCorrectCount,
        wrongCount: nextWrongCount,
      }, 'answer')
    }

    if (isCorrect) {
      setTotalCorrect(nextCorrectCount)
      if (nextCompletedExerciseCount >= getTotalExercisesCount()) {
        finalizePracticeFromCounts({
          attemptsCount: nextAttemptsCount,
          completedExerciseCount: nextCompletedExerciseCount,
          correctCount: nextCorrectCount,
          wrongCount: nextWrongCount,
        })
        return
      }
      setFeedback('Correcto')
      setAnswerStatus('correct')
      scheduleNextExerciseAfterAnswer()
      return
    }

    if (nextCompletedExerciseCount >= getTotalExercisesCount()) {
      finalizePracticeFromCounts({
        attemptsCount: nextAttemptsCount,
        completedExerciseCount: nextCompletedExerciseCount,
        correctCount: nextCorrectCount,
        wrongCount: nextWrongCount,
      })
      return
    }

    setFeedback('Incorrecto')
    setAnswerStatus('incorrect')
    scheduleNextExerciseAfterAnswer()
  }

  function getNextProgressState() {
    const activeBlockOrder = isIntegralMixedDay ? [INTEGRAL_BLOCK_KEY] : BLOCK_ORDER
    const blockKey = activeBlockOrder[currentBlockIndex] || activeBlockOrder[0]
    const blockExercises = lessonBlocks[blockKey] || []
    const isLastExerciseInBlock = currentExerciseIndex + 1 >= blockExercises.length
    const isLastBlock = currentBlockIndex + 1 >= activeBlockOrder.length
    return { isLastExerciseInBlock, isLastBlock }
  }

  function getTotalExercisesCount() {
    const activeBlockOrder = isIntegralMixedDay ? [INTEGRAL_BLOCK_KEY] : BLOCK_ORDER
    const fallbackTotal = isIntegralMixedDay ? INTEGRAL_TOTAL_EXERCISES : TOTAL_EXERCISES
    const total = activeBlockOrder.reduce((count, blockKey) => count + (lessonBlocks[blockKey]?.length || 0), 0)
    return total || fallbackTotal
  }

  function finalizePracticeFromCounts({ attemptsCount, completedExerciseCount, correctCount, wrongCount, shouldPersist = true }) {
    const totalExercisesForDay = getTotalExercisesCount()
    const safeCorrectCount = Math.max(0, Math.min(correctCount, totalExercisesForDay))
    const safeCompletedExerciseCount = Math.max(0, Math.min(completedExerciseCount ?? safeCorrectCount, totalExercisesForDay))
    const safeWrongCount = Math.max(0, safeCompletedExerciseCount - safeCorrectCount)
    const safeAttemptsCount = Math.max(
      0,
      Math.max(attemptsCount, safeCorrectCount + safeWrongCount),
    )
    const scorePercent = totalExercisesForDay > 0
      ? Number(((safeCorrectCount / totalExercisesForDay) * 100).toFixed(2))
      : 0
    const passed = scorePercent >= PASSING_SCORE

    setDayAttemptsCount(safeAttemptsCount)
    setDayCompletedExerciseCount(safeCompletedExerciseCount)
    setDayCorrectCount(safeCorrectCount)
    setDayWrongCount(safeWrongCount)
    setTotalCorrect(safeCorrectCount)
    setFinalScore(scorePercent)
    setLessonStage('result')
    setReadyToShowResult(false)
    setAnswerStatus(null)
    setFeedback('')
    setBlockAlert('')
    setBlockAlertType('')

    if (!shouldPersist) {
      setJustUnlockedDay(null)
      return
    }

    const resultStats = {
      day: activeLessonDay,
      completed: passed,
      lastScore: scorePercent,
      attemptsCount: safeAttemptsCount,
      completedExerciseCount: safeCompletedExerciseCount,
      correctCount: safeCorrectCount,
      wrongCount: safeWrongCount,
    }

    if (!passed) {
      setJustUnlockedDay(null)
      if (!activeEvaluation) {
        persistProgress(completedDays, unlockedDay, activeLessonDay, dashboardStats, {
          ...resultStats,
          completed: completedDays.includes(activeLessonDay),
        }, 'complete')
      }
      return
    }

    dispatchConfetti('special-achievement')
    if (activeEvaluation) {
      setJustUnlockedDay(null)
      return
    }
    const nextCompletedDays = completedDays.includes(activeLessonDay)
      ? completedDays
      : [...completedDays, activeLessonDay].sort((a, b) => a - b)
    const nextUnlockedDay = Math.min(DISPLAY_TOTAL_DAYS, Math.max(unlockedDay, activeLessonDay + 1))
    setCompletedDays(nextCompletedDays)
    setUnlockedDay(nextUnlockedDay)
    setJustUnlockedDay(nextUnlockedDay > unlockedDay ? nextUnlockedDay : null)
    persistProgress(nextCompletedDays, nextUnlockedDay, activeLessonDay, dashboardStats, resultStats, 'complete')
  }

  function finishLesson() {
    finalizePracticeFromCounts({
      attemptsCount: dayAttemptsCount,
      completedExerciseCount: dayCompletedExerciseCount,
      correctCount: dayCorrectCount,
      wrongCount: dayWrongCount,
    })
  }

  function completeLessonWithoutPractice() {
    const nextCompletedDays = completedDays.includes(activeLessonDay)
      ? completedDays
      : [...completedDays, activeLessonDay].sort((a, b) => a - b)
    const nextUnlockedDay = Math.min(DISPLAY_TOTAL_DAYS, Math.max(unlockedDay, activeLessonDay + 1))

    setLessonBlocks(emptyLessonBlocks())
    setCurrentBlockIndex(0)
    setCurrentExerciseIndex(0)
    setTotalCorrect(0)
    setFinalScore(100)
    setReadyToShowResult(false)
    setAnswerStatus(null)
    setFeedback('')
    setLessonStage('intro')
    setCompletedDays(nextCompletedDays)
    setUnlockedDay(nextUnlockedDay)
    setJustUnlockedDay(nextUnlockedDay > unlockedDay ? nextUnlockedDay : null)
    persistProgress(nextCompletedDays, nextUnlockedDay, activeLessonDay, dashboardStats, {
      day: activeLessonDay,
      completed: true,
      lastScore: 0,
      attemptsCount: 0,
      completedExerciseCount: 0,
      correctCount: 0,
      wrongCount: 0,
    }, 'complete')
  }

  function goToNextUnlockedContent() {
    if (!justUnlockedDay || justUnlockedDay > DISPLAY_TOTAL_DAYS) return
    enterLesson(justUnlockedDay)
  }

  function continueAfterPassedResult() {
    if (activeLessonDay >= DISPLAY_TOTAL_DAYS) {
      backToDays()
      return
    }
    if (isReviewDay) {
      const moduleTest = COURSE_TESTS.find((item) => item.module === (currentDayData.module || currentDayPlan.module))
      if (moduleTest) {
        enterEvaluation(moduleTest)
        return
      }
    }
    const nextDay = justUnlockedDay || Math.min(DISPLAY_TOTAL_DAYS, activeLessonDay + 1)
    enterLesson(nextDay)
  }

  const isCurrentDayCompleted = completedDays.includes(activeLessonDay)
  const hasNextUnlockedContent = Boolean(justUnlockedDay && justUnlockedDay <= DISPLAY_TOTAL_DAYS)
  const hasPartialProgressForCurrentDay =
    (dayAttemptsCount > 0 || dayCompletedExerciseCount > 0) &&
    dayCompletedExerciseCount < getTotalExercisesCount() &&
    lessonStage === 'intro'
  const shouldContinueCurrentDay = hasPartialProgressForCurrentDay
  const completedCount = completedDays.length
  const progressPercent = Math.round((completedCount / DISPLAY_TOTAL_DAYS) * 100)
  const selectedMonthData = COURSE_MONTH_TABS.find((month) => month.id === selectedMonth) || COURSE_MONTH_TABS[0]
  const isTestsTab = selectedMonth === TESTS_TAB_ID
  const visibleDays = isTestsTab
    ? []
    : COURSE_DAYS.filter(
        (item) => item.day >= selectedMonthData.startDay && item.day <= selectedMonthData.endDay,
      )
  const monthTestDays = isTestsTab
    ? COURSE_TESTS
    : []

  const feedbackClass = answerStatus === 'correct'
    ? 'feedback feedback-correct'
    : answerStatus === 'incorrect'
      ? 'feedback feedback-incorrect'
      : 'feedback feedback-neutral'

  const currentExercise = getCurrentExercise()
  const currentExerciseOptions = getExerciseOptions(currentExercise)
  const currentQuestionText = currentExercise?.question || ''
  const isRegisterLegendQuestion = currentQuestionText.trim() === 'A = Grave, B = Medio, C = Agudo'
  const visibleExerciseType = getExerciseTypeLabel(currentExercise?.type || currentDayData.exerciseType)
  const visibleDayTitle = currentDayPlan.title || currentDayData.title || 'Entrenamiento auditivo'
  const visibleLessonContext = `Día ${lessonDay} — ${visibleDayTitle}`
  const practiceTips = getPracticeTips({
    day: lessonDay,
    moduleNumber: currentDayData.module || currentDayPlan.module,
    exerciseType: currentExercise?.type || currentDayData.exerciseType,
  })
  const scoreDenominator = getTotalExercisesCount()
  const dayProgressPercent = scoreDenominator > 0
    ? Number((Math.min(dayCompletedExerciseCount, scoreDenominator) / scoreDenominator * 100).toFixed(2))
    : 0
  const dayCurrentScorePercent = scoreDenominator > 0
    ? Number(((dayCorrectCount / scoreDenominator) * 100).toFixed(2))
    : 0
  const answerControlsDisabled = practiceProgressLoading || readyToShowResult || answerLocked || answerStatus !== null || !currentExercisePlayed
  const activeBlockOrder = isIntegralMixedDay ? [INTEGRAL_BLOCK_KEY] : BLOCK_ORDER
  const currentBlockKey = activeBlockOrder[currentBlockIndex] || activeBlockOrder[0]
  const currentBlockExercises = lessonBlocks[currentBlockKey] || []
  const currentBlockExerciseCount = currentBlockExercises.length || (isIntegralMixedDay ? INTEGRAL_TOTAL_EXERCISES : EXERCISES_PER_BLOCK)
  const displayExerciseIndex = Math.max(1, Math.min(currentExerciseIndex + 1, currentBlockExerciseCount))
  const blockLabel = isIntegralMixedDay ? 'Evaluación integral' : getBlockLabel(currentBlockKey)
  const blockProgress = isIntegralMixedDay ? '1 de 1' : `${currentBlockIndex + 1} de ${activeBlockOrder.length}`
  const exerciseProgress = `${displayExerciseIndex} de ${currentBlockExerciseCount}`
  const gameBadge = getGameBadge({ streak: currentStreak, correct: dayCorrectCount, attempts: dayAttemptsCount })
  const lessonSections = Array.isArray(currentDayPlan.sections) ? currentDayPlan.sections : []
  const safeActiveLessonSectionIndex =
    lessonSections.length > 0 ? Math.min(activeLessonSectionIndex, lessonSections.length - 1) : 0
  const activeLessonSection = lessonSections[safeActiveLessonSectionIndex] || null
  const isWideIntroLesson = screen === 'lesson' && lessonStage === 'intro' && isLessonOnlyDay

  useEffect(() => {
    if (screen !== 'lesson' || lessonStage !== 'practice' || !currentExercise) return
    const prepareKey = [
      activeLessonDay,
      currentBlockIndex,
      currentExerciseIndex,
      currentExercise.id,
      pianoSoundMode,
    ].join(':')
    if (exerciseAudioPrepareKeyRef.current === prepareKey) return
    exerciseAudioPrepareKeyRef.current = prepareKey
    prepareExerciseAudio(currentExercise, { unlock: false })
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [screen, lessonStage, activeLessonDay, currentBlockIndex, currentExerciseIndex, currentExercise?.id, pianoSoundMode])

  return (
    <div className="app-layout">
      {authUser && (
      <aside className={`sidebar${sidebarOpen ? ' sidebar-open' : ''}`}>
        <div className="sidebar-inner">
          <div className="sidebar-header">
            <p className="sidebar-title">Menú</p>
            <button className="sidebar-close" onClick={() => setSidebarOpen(false)} aria-label="Cerrar menú">✕</button>
          </div>
          <nav className="sidebar-nav">
            <div className="sidebar-section">
              <p className="sidebar-section-label">Principal</p>
              <ul className="sidebar-items">
                <li>
                  <button className="sidebar-item" onClick={openDashboard}>
                    <span>Dashboard</span>
                  </button>
                </li>
                <li>
                  <button className="sidebar-item" onClick={goToIntuitiveTraining}>
                    <span>Entrena tu oído en 90 días</span>
                  </button>
                </li>
                <li>
                  <button className="sidebar-item" onClick={openProgress}>
                    <span>Progreso</span>
                  </button>
                </li>
              </ul>
            </div>

            <div className="sidebar-section">
              <p className="sidebar-section-label">Herramientas</p>
              <ul className="sidebar-items">
                <li>
                  <button className="sidebar-item" onClick={goToSingAndCompare}>
                    <span>Canta y Compara</span>
                  </button>
                </li>
                <li>
                  <button className="sidebar-item" onClick={goToTuner}>
                    <span>Afinador</span>
                  </button>
                </li>
                <li>
                  <button className="sidebar-item" onClick={goToMetronome}>
                    <span>Metrónomo</span>
                  </button>
                </li>
                <li>
                  <button className="sidebar-item" onClick={goToRhythmTrainer}>
                    <span>Entrenador Rítmico</span>
                  </button>
                </li>
                <li>
                  <button className="sidebar-item" onClick={goToChords}>
                    <span>Acordes y Escalas</span>
                  </button>
                </li>
                <li>
                  <button className="sidebar-item" onClick={goToMusicalNotation}>
                    <span>Cifrado Musical</span>
                  </button>
                </li>
              </ul>
            </div>

            <div className="sidebar-section">
              <p className="sidebar-section-label">Cuenta</p>
              <ul className="sidebar-items">
                <li>
                  <button className="sidebar-item" onClick={openAccount}>
                    <span>Mi cuenta</span>
                  </button>
                </li>
                {authUser ? (
                  <li>
                    <button className="sidebar-item" onClick={handleLogout}>
                      <span>Cerrar sesión</span>
                    </button>
                  </li>
                ) : (
                  <li>
                    <button className="sidebar-item" onClick={openLogin}>
                      <span>Iniciar sesión</span>
                    </button>
                  </li>
                )}
              </ul>
            </div>
          </nav>
        </div>
      </aside>
      )}
      {authUser && sidebarOpen && (
        <div className="sidebar-overlay" onClick={() => setSidebarOpen(false)} />
      )}
      <div className="app">
        {authUser && !sidebarOpen && (
          <button
            className="sidebar-toggle"
            onClick={() => setSidebarOpen(true)}
            aria-label="Abrir menú"
          >
            <span /><span /><span />
          </button>
        )}

        {(screen === 'sing-and-compare' || screen === 'tuner' || screen === 'metronome' || screen === 'chords' || screen === 'musical-notation' || screen === 'rhythm-trainer') && authUser && hasPremiumAccess ? (
          screen === 'sing-and-compare' ? (
            <SingAndCompare onBack={() => setScreen('home')} />
          ) : screen === 'tuner' ? (
            <Tuner onBack={() => setScreen('home')} />
          ) : screen === 'metronome' ? (
            <Metronome onBack={() => setScreen('home')} />
          ) : screen === 'rhythm-trainer' ? (
            <RhythmTrainer onBack={() => setScreen('home')} />
          ) : screen === 'musical-notation' ? (
            <MusicalNotationTool
              soundMode={pianoSoundMode}
              onSoundModeChange={updatePianoSoundMode}
              onBack={() => setScreen('home')}
            />
          ) : (
            <ChordTool
              soundMode={pianoSoundMode}
              onSoundModeChange={updatePianoSoundMode}
              onBack={() => setScreen('home')}
            />
          )
        ) : (
        <div
          className={`card ${screen === 'days' || screen === 'home' ? 'card-wide' : ''} ${screen === 'home' && !authUser ? 'card-landing' : ''} ${isWideIntroLesson ? 'card-lesson-wide' : ''} ${screen === 'account' ? 'card-wide' : ''} ${screen === 'lesson' && lessonStage === 'practice' ? 'card-practice-wide' : ''}`.trim()}
          style={screen === 'lesson' ? getDayTypeCardStyle(dayType) : undefined}
        >
        {screen === 'lesson' && (
          <div style={getDayTypeStripeStyle(dayType)} aria-hidden="true" />
        )}
        {screen === 'lesson' && progressError && (
          <div className="feedback feedback-incorrect">{progressError}</div>
        )}
        {screen === 'home' && !authUser && (
          <PublicHome
            authLoading={authLoading}
            onLogin={openLogin}
            onBuy={() => setScreen('pricing')}
            onPlayHeroNote={(frequency) => playTone(frequency, '8n')}
          />
        )}

        {screen === 'home' && authUser && entitlementsLoading && !hasPremiumAccess && (
          <>
            <h1 className="title">Verificando acceso</h1>
            <p className="subtitle">Estamos comprobando tu sesión y tus entitlements activos.</p>
            <div className="feedback feedback-neutral">Cargando accesos...</div>
          </>
        )}

        {screen === 'home' && authUser && !hasPremiumAccess && !entitlementsLoading && (
          <PremiumLock
            authenticated
            onLogin={openLogin}
            onBuy={() => setScreen('pricing')}
            onBack={() => setScreen('home')}
          />
        )}

        {screen === 'home' && authUser && hasPremiumAccess && (
          <>
            <h1 className="title">Dashboard de Entrenamiento</h1>
            <p className="subtitle">Controla tu progreso y entra rápido a tus módulos activos.</p>
            <div className={`session-pill ${authUser ? 'session-pill-active' : ''}`}>
              {authLoading
                ? 'Comprobando sesión...'
                  : authUser
                    ? `Sesión iniciada: ${authUser.username}`
                    : 'Sesión no iniciada'}
            </div>
            {progressLoading && <div className="feedback feedback-neutral">Cargando progreso guardado...</div>}
            {progressError && <div className="feedback feedback-incorrect">{progressError}</div>}

            <div className="dashboard-grid">
              <section className="dashboard-panel dashboard-panel-progress">
                <p className="dashboard-kicker">Progreso general</p>
                <div className="progress-bar">
                  <div className="progress-bar-fill" style={{ width: `${progressPercent}%` }} />
                </div>
                <div className="progress-meta">
                  <span>{completedCount} de {DISPLAY_TOTAL_DAYS} días completados</span>
                  <span>{progressPercent}%</span>
                </div>
                <p className="motivation">{getMotivationText(completedCount)}</p>
              </section>

              <section className="dashboard-panel dashboard-panel-full">
                <p className="dashboard-kicker">Accesos rápidos</p>
                <div className="dashboard-module-grid">
                  <button
                    className="dashboard-module-card"
                    onClick={goToIntuitiveTraining}
                  >
                    <span
                      className="dashboard-module-info"
                      tabIndex={0}
                      aria-label="Programa progresivo para desarrollar tu oído musical desde cero."
                      onClick={(event) => event.stopPropagation()}
                    >
                      i
                      <span className="dashboard-module-tooltip">Programa progresivo para desarrollar tu oído musical desde cero.</span>
                    </span>
                    <span className="dashboard-module-icon" aria-hidden="true">
                      <svg viewBox="0 0 24 24" focusable="false">
                        <path d="M7 10.5C7 6.9 9.2 4.5 12.2 4.5s5.1 2.2 5.1 5.2c0 2.5-1.2 3.9-2.8 5.2-1.2 1-1.9 1.7-1.9 3.2 0 1.4-1 2.4-2.5 2.4-1 0-1.8-.4-2.4-1.2" />
                        <path d="M10 10.4c0-1.5.8-2.4 2.1-2.4 1.2 0 2 .9 2 2.1 0 1.5-.8 2.1-1.8 2.9-.8.6-1.3 1.1-1.4 2" />
                      </svg>
                    </span>
                    <p className="dashboard-module-title">Entrena tu oído en 90 días</p>
                  </button>
                  <button
                    className="dashboard-module-card"
                    onClick={goToSingAndCompare}
                  >
                    <span
                      className="dashboard-module-info"
                      tabIndex={0}
                      aria-label="Afinación en tiempo real con análisis de tu voz."
                      onClick={(event) => event.stopPropagation()}
                    >
                      i
                      <span className="dashboard-module-tooltip">Afinación en tiempo real con análisis de tu voz.</span>
                    </span>
                    <span className="dashboard-module-icon" aria-hidden="true">
                      <svg viewBox="0 0 24 24" focusable="false">
                        <path d="M12 14.5a3 3 0 0 0 3-3v-4a3 3 0 0 0-6 0v4a3 3 0 0 0 3 3Z" />
                        <path d="M6.5 11.5a5.5 5.5 0 0 0 11 0" />
                        <path d="M12 17v3" />
                        <path d="M9 20h6" />
                      </svg>
                    </span>
                    <p className="dashboard-module-title">Canta y Compara</p>
                  </button>
                  <button
                    className="dashboard-module-card"
                    onClick={goToRhythmTrainer}
                  >
                    <span
                      className="dashboard-module-info"
                      tabIndex={0}
                      aria-label="Practica pulso, acentos y coordinacion ritmica."
                      onClick={(event) => event.stopPropagation()}
                    >
                      i
                      <span className="dashboard-module-tooltip">Practica pulso, acentos y coordinacion ritmica.</span>
                    </span>
                    <span className="dashboard-module-icon" aria-hidden="true">
                      <svg viewBox="0 0 24 24" focusable="false">
                        <path d="M12 4l-5 16h10L12 4Z" />
                        <path d="M12 4v5" />
                        <path d="M9.5 20h5" />
                        <path d="M12 9l3 4" />
                      </svg>
                    </span>
                    <p className="dashboard-module-title">Entrenador Rítmico</p>
                  </button>
                  <button
                    className="dashboard-module-card"
                    onClick={goToMetronome}
                  >
                    <span
                      className="dashboard-module-info"
                      tabIndex={0}
                      aria-label="Metrónomo profesional con pulso visual, compases y acentos."
                      onClick={(event) => event.stopPropagation()}
                    >
                      i
                      <span className="dashboard-module-tooltip">Metrónomo profesional con pulso visual, compases y acentos.</span>
                    </span>
                    <span className="dashboard-module-icon" aria-hidden="true">
                      <svg viewBox="0 0 24 24" focusable="false">
                        <path d="M12 4l-5 16h10L12 4Z" />
                        <path d="M12 4v5" />
                        <path d="M9.5 20h5" />
                        <path d="M10 13h4" />
                        <path d="M8 7l-2-2" />
                        <path d="M16 7l2-2" />
                      </svg>
                    </span>
                    <p className="dashboard-module-title">Metrónomo</p>
                  </button>
                  <button
                    className="dashboard-module-card"
                    onClick={goToChords}
                  >
                    <span
                      className="dashboard-module-info"
                      tabIndex={0}
                      aria-label="Aprende a reconocer y comprender acordes musicales."
                      onClick={(event) => event.stopPropagation()}
                    >
                      i
                      <span className="dashboard-module-tooltip">Aprende a reconocer y comprender acordes musicales.</span>
                    </span>
                    <span className="dashboard-module-icon" aria-hidden="true">
                      <svg viewBox="0 0 24 24" focusable="false">
                        <path d="M5 5h14v14H5z" />
                        <path d="M9 5v14" />
                        <path d="M13 5v14" />
                        <path d="M17 5v14" />
                        <path d="M7 5v8" />
                        <path d="M11 5v8" />
                        <path d="M15 5v8" />
                      </svg>
                    </span>
                    <p className="dashboard-module-title">Acordes</p>
                  </button>
                  <button
                    className="dashboard-module-card"
                    onClick={goToMusicalNotation}
                  >
                    <span
                      className="dashboard-module-info"
                      tabIndex={0}
                      aria-label="Relaciona notas, cifrado musical, grados y funciones tonales."
                      onClick={(event) => event.stopPropagation()}
                    >
                      i
                      <span className="dashboard-module-tooltip">Relaciona notas, cifrado musical, grados y funciones tonales.</span>
                    </span>
                    <span className="dashboard-module-icon" aria-hidden="true">
                      <svg viewBox="0 0 24 24" focusable="false">
                        <path d="M4 6h16" />
                        <path d="M4 12h16" />
                        <path d="M4 18h16" />
                        <path d="M8 4v16" />
                        <path d="M16 4v16" />
                      </svg>
                    </span>
                    <p className="dashboard-module-title">Cifrado Musical</p>
                  </button>
                </div>
              </section>
            </div>

            <div className="course-progress-wrap">
              <div className="actions">
                <button className="btn btn-primary" style={S_BTN_START} onClick={openNextAvailableLesson}>
                  Continuar entrenamiento
                </button>
                <button className="btn btn-secondary" style={S_BTN_SEC} onClick={() => setScreen('days')}>
                  Ver todos los días
                </button>
              </div>
            </div>
          </>
        )}

        {screen === 'login' && (
          <AuthPage
            mode="login"
            loading={authSubmitting}
            error={authError}
            onSubmit={(form) => submitAuth('login', form)}
            onSwitch={openRegister}
            onForgotPassword={openPasswordResetRequest}
            onBack={() => setScreen('home')}
          />
        )}

        {screen === 'register' && (
          <AuthPage
            mode="register"
            loading={authSubmitting}
            error={authError}
            onSubmit={(form) => submitAuth('register', form)}
            onSwitch={openLogin}
            onForgotPassword={openPasswordResetRequest}
            onBack={() => setScreen('home')}
          />
        )}

        {screen === 'reset-password-request' && (
          <PasswordResetRequestPage
            loading={passwordResetLoading}
            error={passwordResetError}
            success={passwordResetSuccess}
            onSubmit={requestPasswordReset}
            onBack={openLogin}
          />
        )}

        {screen === 'reset-password-confirm' && (
          <PasswordResetConfirmPage
            loading={passwordResetLoading}
            error={passwordResetError}
            success={passwordResetSuccess}
            onSubmit={confirmPasswordReset}
            onLogin={openLogin}
            onBack={openLogin}
          />
        )}

        {screen === 'pricing' && (
          <PricingPage
            user={authUser}
            onLogin={openLogin}
            onBack={() => setScreen('home')}
          />
        )}

        {screen === 'premium-lock' && (
          <PremiumLock
            authenticated={Boolean(authUser)}
            onLogin={openLogin}
            onBuy={() => setScreen('pricing')}
            onBack={() => setScreen('home')}
          />
        )}

        {screen === 'account' && (
          authUser ? (
            <AccountPage
              user={authUser}
              entitlements={entitlements}
              loading={entitlementsLoading}
              error={entitlementsError}
              profileLoading={profileLoading}
              profileError={profileError}
              profileSuccess={profileSuccess}
              onSaveProfile={saveProfile}
              onLogin={openLogin}
              onRegister={openRegister}
              onLogout={handleLogout}
              onBack={() => setScreen('home')}
            />
          ) : (
            <AuthPage
              mode="login"
              loading={authSubmitting}
              error={authError}
              onSubmit={(form) => submitAuth('login', form)}
              onSwitch={openRegister}
              onForgotPassword={openPasswordResetRequest}
              onBack={() => setScreen('home')}
            />
          )
        )}

        {screen === 'days' && (
          <>
            <h1 className="title">Entrena tu oído en 90 días</h1>
            <p className="subtitle">6 módulos de 15 días con práctica interactiva y desafío final.</p>

            <div className="month-tabs">
              {COURSE_MONTH_TABS.map((month) => {
                const isTestsTabItem = month.id === TESTS_TAB_ID
                const isActive = selectedMonth === month.id
                const testsTabStyle = isTestsTabItem
                  ? isActive
                    ? { background: 'rgba(56,189,248,0.2)', border: '1.5px solid rgba(56,189,248,0.6)', color: '#bae6fd', boxShadow: '0 0 12px rgba(56,189,248,0.2)' }
                    : { background: 'rgba(56,189,248,0.12)', border: '1px solid rgba(56,189,248,0.32)', color: '#7dd3fc' }
                  : {}
                return (
                  <button
                    key={month.id}
                    className={`month-tab ${isTestsTabItem ? 'month-tab-tests' : ''} ${isActive ? 'active' : ''}`}
                    style={testsTabStyle}
                    onClick={() => setSelectedMonth(month.id)}
                    disabled={!isMonthUnlocked(month)}
                  >
                    <span>{month.label}</span>
                    <span className="month-range">{month.rangeLabel}</span>
                    <span className="lock-badge" aria-hidden="true">
                    {isMonthUnlocked(month) ? '\uD83D\uDD13' : '\uD83D\uDD12'}
                    </span>
                  </button>
                )
              })}
            </div>

            <div className="days-scroll">
              {!isTestsTab && (
                <>
                  <div className="days-section">
                    <p className="section-title">Días del módulo</p>
                  </div>
                  <div className="days-grid">
                    {visibleDays.map((item) => {
                      const status = getDayStatus(item.day)
                      const dayPlan = getDayLearningPlan({ day: item.day, month: item.month })
                      const resolvedType = item.type || dayPlan.type || 'practice'
                      const dayInModule = item.dayInModule || (item.day - selectedMonthData.startDay + 1)
                      const isGeneralReviewCard = resolvedType === 'test' || resolvedType === 'final_test'
                      const dayTypeLabel = isGeneralReviewCard ? 'Desafío final'
                        : resolvedType === 'lesson' ? 'Clase'
                          : resolvedType === 'review' ? 'Repaso'
                            : 'Práctica'
                      const displayDayTitle = isGeneralReviewCard
                        ? `Desafío final del módulo ${item.module}`
                        : (dayPlan.title || item.title)
                      const statusLabel =
                        status === 'completed'
                          ? 'Completado'
                          : status === 'in-progress'
                            ? 'En progreso'
                            : status === 'available'
                              ? 'Disponible'
                              : 'Bloqueado'

                      return (
                        <button
                          key={item.id}
                          className={`day-card day-card-${resolvedType} ${status}`}
                          style={getDayTypeCardStyle(resolvedType)}
                          onClick={() => enterLesson(item.day)}
                          disabled={status === 'locked'}
                        >
                          <span style={getDayTypeStripeStyle(resolvedType)} aria-hidden="true" />
                          <p className="day-label">Día {item.day}</p>
                          <p className="day-title">{displayDayTitle}</p>
                          <p className="day-status">{dayTypeLabel}</p>
                          <span className={`day-status-badge day-status-badge-${status}`}>{statusLabel}</span>
                          <span className="lock-badge" aria-hidden="true">
                            {status === 'locked' ? '\uD83D\uDD12' : '\uD83D\uDD13'}
                          </span>
                        </button>
                      )
                    })}
                  </div>
                </>
              )}

              {isTestsTab && (
                <>
                  <div className="days-section">
                    <p className="section-title">Pruebas</p>
                  </div>
                  <div className="eval-grid">
                    {monthTestDays.map((item) => {
                      const isAvailable = getDayStatus(item.day) !== 'locked'
                      return (
                        <button
                          key={item.id}
                          className={`eval-card ${isAvailable ? 'available' : 'locked'}`}
                          onClick={() => openMonthTest(item)}
                          disabled={!isAvailable}
                        >
                          <p className="day-label">Desafío final Módulo {item.module}</p>
                          <p className="day-title">{item.title}</p>
                          <span style={{ display: 'inline-block', background: 'rgba(251,191,36,0.22)', color: '#fde68a', border: '1px solid rgba(251,191,36,0.55)', borderRadius: '4px', padding: '2px 6px', fontSize: '0.7rem', fontWeight: 'bold', margin: '4px 0' }}>
                            {'🏆'} PRUEBA
                          </span>
                          <span className="day-status">{isAvailable ? 'Disponible' : 'Bloqueado'}</span>
                          <span className="lock-badge" aria-hidden="true">
                            {isAvailable ? '\uD83D\uDD13' : '\uD83D\uDD12'}
                          </span>
                        </button>
                      )
                    })}
                  </div>
                </>
              )}
            </div>

            <div className="actions">
              <button className="btn btn-secondary" style={S_BTN_SEC} onClick={() => setScreen('home')}>
                Volver al inicio
              </button>
            </div>
          </>
        )}

                {screen === 'lesson' && (
          <>
            <div className="lesson-head">
              <button className="back-link" style={S_BTN_BACK} onClick={backToDays}>
                Volver
              </button>
              <p className="lesson-kicker">Día {lessonDay}</p>
            </div>

            {lessonStage === 'intro' && (
              <>
                <div style={getDayTypeBadgeStyle(dayType)}>{getDayTypeBadgeText(dayType)}</div>
                <h1 className="title" style={{ color: getDayTypeTitleColor(dayType) }}>{currentDayPlan.title || currentDayData.title}</h1>
                <p className="subtitle">
                  {isLessonOnlyDay
                    ? (currentDayPlan.subtitle || currentDayPlan.intro)
                    : isTestDay
                      ? (currentDayData.practice || currentDayData.objective)
                      : currentDayData.objective}
                </p>

                <div className="intro-text">
                  {isLessonOnlyDay ? (
                    <>
                      <p>Módulo {currentDayData.module || currentDayData.month} · Bloque {currentDayPlan.block}.</p>
                      <div className="lesson-section lesson-section-intro">
                        <p>{currentDayPlan.intro}</p>
                      </div>

                      {lessonSections.length > 0 && (
                        <div className="lesson-pro-shell">
                          <p className="lesson-pro-label">Explora conceptos clave</p>
                          <div className="lesson-topic-grid">
                            {lessonSections.map((section, index) => (
                              <button
                                key={section.title || section.heading || index}
                                className={`lesson-topic-chip ${safeActiveLessonSectionIndex === index ? 'active' : ''}`}
                                onClick={() => setActiveLessonSectionIndex(index)}
                              >
                                <span className="lesson-topic-step">{String(index + 1).padStart(2, '0')}</span>
                                <span className="lesson-topic-title">{section.title || section.heading}</span>
                              </button>
                            ))}
                          </div>
                          {activeLessonSection && (
                            <div className="lesson-topic-panel">
                              <p className="lesson-topic-panel-title">{activeLessonSection.title || activeLessonSection.heading}</p>
                              <p>{activeLessonSection.content || activeLessonSection.body}</p>
                              {activeLessonSection.example && (
                                <p style={{ marginTop: '8px', fontStyle: 'italic', opacity: 0.8, borderLeft: '3px solid currentColor', paddingLeft: '8px', fontSize: '0.9em' }}>
                                  {activeLessonSection.example}
                                </p>
                              )}
                            </div>
                          )}
                        </div>
                      )}

                      <div className="lesson-pro-grid">
                        {lessonDay === 1 && (
                          <div className="lesson-section lesson-pro-card lesson-pro-card-full">
                            <p><strong>Referencia: do central</strong></p>
                            <p>
                              No es una ley universal, pero en esta clase tomamos el do central como punto de referencia:
                              los sonidos claramente por debajo los trataremos como graves y los claramente por encima como agudos.
                              Reprodúcelo y compáralo con los ejemplos.
                            </p>
                            <button
                              className="btn btn-secondary btn-small"
                              onClick={playCentralDoReference}
                            >
                              Reproducir do central
                            </button>
                          </div>
                        )}

                        {Array.isArray(currentDayPlan.examples) && currentDayPlan.examples.length > 0 && (
                          <div className="lesson-section lesson-pro-card lesson-pro-card-full">
                            <p><strong>Ejemplos guiados</strong></p>
                            <div className="lesson-examples-grid">
                              {currentDayPlan.examples.map((example, index) => {
                                const hasAudio = Boolean(example?.audioData?.tones?.length)
                                return (
                                  <div className="lesson-example" key={example.id || `lesson-example-${index + 1}`}>
                                    <p><strong>Ejemplo {index + 1}</strong></p>
                                    <p>{example.prompt || ''}</p>
                                    <p><strong>Respuesta guiada:</strong> {example.guidedAnswer || ''}</p>
                                    {hasAudio && (
                                      <button
                                        className="btn btn-secondary btn-small"
                                        onClick={() => playLessonExample(example)}
                                      >
                                        Reproducir ejemplo
                                      </button>
                                    )}
                                  </div>
                                )
                              })}
                            </div>
                          </div>
                        )}

                        <div className="lesson-section lesson-pro-card">
                          <p><strong>¿Qué viene ahora?</strong></p>
                          <p>{currentDayPlan.summary}</p>
                        </div>

                        {lessonDay !== 1 && Array.isArray(currentDayPlan.tenDayPlan) && currentDayPlan.tenDayPlan.length > 0 && (
                          <div className="lesson-section lesson-pro-card">
                            <p><strong>Ruta del bloque</strong></p>
                            <ul className="lesson-route-list">
                              {currentDayPlan.tenDayPlan.map((item, index) => (
                                <li key={`lesson-ten-day-${index + 1}`}>{item}</li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>
                      {currentDayPlan.motivation && (
                        <p className="lesson-closing-text" style={{ fontStyle: 'italic', opacity: 0.85 }}>
                          {currentDayPlan.motivation}
                        </p>
                      )}
                      <p className="lesson-closing-text">{currentDayPlan.completionText}</p>
                    </>
                  ) : isFinalTestDay ? (
                    <>
                      <p>Módulo {currentDayData.module || currentDayData.month} · Desafío final del curso.</p>
                      <div className="boss-intro-panel">
                        <div className="boss-medal" aria-hidden="true">🏆</div>
                        <div>
                          <p className="boss-intro-title">Evaluación final</p>
                          <p>Cubre altura, comparación, registro, ritmo y armonía para preparar la evaluación final en la sección Pruebas.</p>
                        </div>
                      </div>
                      <p>{currentDayData.practice || 'Repaso integral del curso.'}</p>
                      <p>{scoreDenominator} ejercicios · Formato tipo prueba · Temporizador por pregunta.</p>
                      <p style={{ fontStyle: 'italic', opacity: 0.8 }}>Confía en lo entrenado y úsalo como simulación antes de rendir prueba.</p>
                    </>
                  ) : isTestDay ? (
                    <>
                      <p>Módulo {currentDayData.module || currentDayData.month} · Desafío final.</p>
                      <div className="boss-intro-panel">
                        <div className="boss-medal" aria-hidden="true">🏅</div>
                        <div>
                          <p className="boss-intro-title">Prueba del módulo</p>
                          <p>Este reto valida las habilidades del módulo con ejercicios mixtos y tiempo por pregunta.</p>
                        </div>
                      </div>
                      <p>{currentDayData.practice || 'Repaso integrado del bloque.'}</p>
                      <p>{scoreDenominator} ejercicios · Formato tipo prueba · Temporizador visible por pregunta.</p>
                    </>
                  ) : isReviewDay ? (
                    <>
                      <p>Módulo {currentDayData.module || currentDayData.month} · Repaso de bloque.</p>
                      <p>{currentDayData.practice}</p>
                      {Array.isArray(currentDayData.reviewSummary) && currentDayData.reviewSummary.length > 0 && (
                        <div style={{ margin: '12px 0' }}>
                          <p style={{ fontWeight: '700', marginBottom: '6px' }}>Conceptos clave del bloque:</p>
                          <ul style={{ margin: 0, paddingLeft: '20px' }}>
                            {currentDayData.reviewSummary.map((item, i) => (
                              <li key={`review-${i}`} style={{ marginBottom: '6px' }}>{item}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                      <p>{scoreDenominator} ejercicios disponibles.</p>
                    </>
                  ) : (
                    <>
                      <p>Módulo {currentDayData.module || currentDayData.month} · {getExerciseTypeLabel(currentDayData.exerciseType)} · Dificultad {getDifficultyLabel(currentDayPlan.difficulty || currentDayData.difficulty)}.</p>
                      <p>{currentDayData.practice}</p>
                      {currentDayData.briefNote && (
                        <p style={{ fontStyle: 'italic', opacity: 0.75, fontSize: '0.9em', borderLeft: '3px solid currentColor', paddingLeft: '10px', margin: '8px 0' }}>
                          {currentDayData.briefNote}
                        </p>
                      )}
                      <p>Total por día: {scoreDenominator} ejercicios.</p>
                      <p>Necesitas al menos 70% para desbloquear el siguiente día.</p>
                      {lessonDay === 1 && (
                        <div style={{ marginTop: '14px', padding: '10px 14px', background: 'rgba(139,92,246,0.12)', border: '1px solid rgba(139,92,246,0.35)', borderRadius: '10px' }}>
                          <p style={{ margin: '0 0 8px', fontWeight: '600', fontSize: '0.87rem', color: '#c4b5fd' }}>Módulo especial disponible</p>
                          <button className="btn btn-secondary btn-small" style={{ fontSize: '0.82rem' }} onClick={goToSingAndCompare}>
                            Ir a Canta y Compara
                          </button>
                        </div>
                      )}
                    </>
                  )}
                </div>

                <div className={`actions ${isLessonOnlyDay ? 'actions-lesson-intro' : ''}`.trim()}>
                  {isLessonOnlyDay ? (
                    <button
                      className="btn btn-primary btn-lesson-action"
                      style={S_BTN_START}
                      onClick={completeLessonWithoutPractice}
                      disabled={isCurrentDayCompleted}
                    >
                      {isCurrentDayCompleted ? 'Clase completada' : 'Completar clase'}
                    </button>
                  ) : (
                    <>
                      <button
                        className="btn btn-primary"
                        style={S_BTN_START}
                        onClick={() => startPractice(shouldContinueCurrentDay)}
                      >
                        {getDayTypeStartLabel(dayType, shouldContinueCurrentDay)}
                      </button>
                      {shouldContinueCurrentDay && (
                        <button className="btn btn-secondary" style={S_BTN_SEC} onClick={restartCurrentLesson}>
                          Comenzar de nuevo
                        </button>
                      )}
                    </>
                  )}
                  <button className="btn btn-secondary btn-lesson-action" style={S_BTN_BACK} onClick={backToDays}>
                    Volver
                  </button>
                </div>
              </>
            )}

            {lessonStage === 'practice' && (
              <>
                <div className={`practice-head ${isTestDay ? 'practice-head-boss' : ''}`.trim()}>
                  <div className="practice-main">
                    <div className="practice-context-row">
                      <span className={`practice-mode-badge ${isTestDay ? 'practice-mode-badge-boss' : isReviewDay ? 'practice-mode-badge-review' : ''}`.trim()}>
                        {isFinalTestDay ? 'Desafío final del curso' : isTestDay ? 'Desafío final' : isReviewDay ? 'Repaso guiado' : 'Práctica guiada'}
                      </span>
                      <span className="practice-exercise-type">{visibleExerciseType}</span>
                    </div>
                    <p className="practice-day-title">{visibleLessonContext}</p>
                    <h1 className="title">
                      {isFinalTestDay ? 'Evaluación final' : isTestDay ? 'Prueba del módulo' : isReviewDay ? 'Repaso del módulo' : 'Práctica'}
                    </h1>
                    {isIntegralMixedDay ? (
                      <p className="progress" style={{ whiteSpace: 'nowrap' }}>{blockLabel}: 15 ejercicios mezclados</p>
                    ) : (
                      <p className="progress" style={{ whiteSpace: 'nowrap' }}>Bloque: {blockLabel} ({blockProgress})</p>
                    )}
                    <p className="progress" style={{ whiteSpace: 'nowrap' }}>Ejercicio: {exerciseProgress}</p>
                    <div style={{ marginTop: '8px', display: 'grid', gap: '4px', maxWidth: '360px' }}>
                      <p className="progress" style={{ whiteSpace: 'nowrap' }}>Avance del día: {dayProgressPercent.toFixed(2)}%</p>
                      <div style={{ width: '100%', height: '8px', borderRadius: '999px', background: 'rgba(148,163,184,0.25)', overflow: 'hidden' }}>
                        <div
                          style={{
                            width: `${Math.min(100, Math.max(0, dayProgressPercent))}%`,
                            height: '100%',
                            borderRadius: '999px',
                            background: 'linear-gradient(90deg, #10b981, #34d399)',
                          }}
                        />
                      </div>
      <p className="progress" style={{ whiteSpace: 'nowrap' }}>Puntaje actual: {dayCurrentScorePercent.toFixed(2)}%</p>
      <p className="progress" style={{ whiteSpace: 'nowrap' }}>Aciertos: {dayCorrectCount}</p>
                      <p className="progress" style={{ whiteSpace: 'nowrap' }}>Errores: {dayWrongCount}</p>
                      <div className="game-stats">
                        <span className="game-stat-badge game-stat-streak">Racha {currentStreak}</span>
                        <span className="game-stat-badge game-stat-best">Mejor {bestStreak}</span>
                        <span className={getGameBadgeClass(gameBadge)}>{gameBadge}</span>
                      </div>
                    </div>
                  </div>
                  <div className="practice-side-tools">
                    {practiceProgressLoading && (
                      <div className="feedback feedback-neutral">Cargando progreso...</div>
                    )}
                    {currentExercise?.type !== 'piano_answer' && (
                      <CompactSoundSelector
                        value={pianoSoundMode}
                        onChange={updatePianoSoundMode}
                      />
                    )}
                    {timerDuration !== null && exerciseTimer !== null ? (
                      <div style={{
                        textAlign: 'center',
                        minWidth: '64px',
                        padding: '6px 12px',
                        borderRadius: '8px',
                        background: 'rgba(0,0,0,0.3)',
                        color: !timerStarted
                          ? 'rgba(230,237,247,0.35)'
                          : exerciseTimer / timerDuration > 0.5 ? '#34d399'
                            : exerciseTimer / timerDuration > 0.25 ? '#fbbf24'
                              : '#f87171',
                        fontWeight: timerStarted && exerciseTimer / timerDuration <= 0.25 ? '800' : '700',
                        fontSize: '2rem',
                        lineHeight: '1',
                      }}>
                        {exerciseTimer}
                      </div>
                    ) : (dayType === 'practice' || dayType === 'lesson') ? (
                      <button className="tips-trigger" onClick={() => setHelpOpen((prev) => (prev ? '' : 'tips'))}>
                        Tips
                      </button>
                    ) : null}
                  </div>

                  {timerDuration === null && (dayType === 'practice' || dayType === 'lesson') && helpOpen === 'tips' && (
                    <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.7)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, backdropFilter: 'blur(4px)' }}><div style={{ background: '#121826', border: '1px solid rgba(139, 92, 246, 0.4)', borderRadius: '16px', padding: '24px', maxWidth: '340px', width: '90%', position: 'relative', maxHeight: '80vh', overflowY: 'auto' }}>
                      <button className="popover-close-x" onClick={() => setHelpOpen('')} aria-label="Cerrar">
                        {'\u00D7'}
                      </button>
                      {practiceTips.map((tip, index) => (
                        <p key={`practice-tip-${index}`} style={{ margin: index === 0 ? '0 0 8px' : '0', lineHeight: 1.45 }}>
                          {tip}
                        </p>
                      ))}
                      </div>
                    </div>
                  )}

                </div>

                {(currentExercise?.prompt || currentExercise?.question) && (
                  <div className="exercise-question-box">
                    {currentExercise?.prompt && (
                      <p className="exercise-prompt">{currentExercise.prompt}</p>
                    )}
                    {currentExercise?.question && (
                      <p className={`exercise-question ${isRegisterLegendQuestion ? 'exercise-question-legend' : ''}`.trim()}>
                        {currentExercise.question}
                      </p>
                    )}
                  </div>
                )}

                {shouldShowMiddleCButton(currentExercise) && (
                  <div className="reference-controls">
                    <button className="btn btn-secondary btn-small reference-btn" onClick={playCentralDoReference}>
                      do central
                    </button>
                  </div>
                )}

                <div className="actions practice-audio-actions">
                  <button
                    className={`btn ${sessionAudioReady || readyToShowResult ? 'btn-primary' : 'btn-start-audio'} practice-play-btn`.trim()}
                    style={S_BTN_PLAY}
                    onClick={handlePracticeAudioButton}
                    disabled={practiceProgressLoading || exerciseAudioPlaying || (!readyToShowResult && (answerLocked || answerStatus !== null || (exerciseTimer !== null && exerciseTimer <= 0)))}
                  >
                    {readyToShowResult ? 'Ver resultado' : sessionAudioReady ? 'Reproducir' : 'Comenzar'}
                  </button>
                </div>

                {currentExercise?.type === 'piano_answer' && (
                  <PianoAnswer
                    exercise={currentExercise}
                    disabled={answerControlsDisabled}
                    soundMode={pianoSoundMode}
                    moduleNumber={currentDayData.module || currentDayPlan.module}
                    onSoundModeChange={updatePianoSoundMode}
                    onAnswer={handlePracticeAnswer}
                    onPreview={previewPianoNote}
                  />
                )}

                {currentExercise?.type === 'melodic_blocks' && (
                  <MelodicBlocksAnswer
                    exercise={currentExercise}
                    disabled={answerControlsDisabled}
                    moduleNumber={currentDayData.module || currentDayPlan.module}
                    onAnswer={handlePracticeAnswer}
                    onPreviewBlock={previewMelodicBlock}
                  />
                )}

                {currentExercise?.type === 'sequence' && (
                  <SequenceAnswer
                    exercise={currentExercise}
                    disabled={answerControlsDisabled}
                    moduleNumber={currentDayData.module || currentDayPlan.module}
                    onAnswer={handlePracticeAnswer}
                    onPreviewOption={previewSequenceOption}
                  />
                )}

                {currentExercise?.type === 'rhythm_tap' && (
                  <RhythmTapAnswer
                    exercise={currentExercise}
                    disabled={answerControlsDisabled}
                    onAnswer={handlePracticeAnswer}
                  />
                )}

                {currentExercise?.type !== 'piano_answer'
                  && currentExercise?.type !== 'melodic_blocks'
                  && currentExercise?.type !== 'sequence' && (
                  <div className={`answer-row ${currentExerciseOptions.length === 3 ? 'answer-row-three' : ''}`.trim()}>
                    {currentExerciseOptions.map((option) => (
                      <button
                        key={(currentExercise?.id || 'exercise') + '-' + option.value}
                        className="btn btn-secondary"
                        style={S_BTN_ANSWER}
                        onClick={() => handlePracticeAnswer(option.value)}
                        disabled={answerControlsDisabled}
                      >
                        {option.label}
                      </button>
                    ))}
                  </div>
                )}

                {blockAlert && (
                  <div
                    className={
                      'feedback ' +
                      (blockAlertType === 'hard'
                        ? 'feedback-block-hard'
                        : blockAlertType === 'medium'
                          ? 'feedback-block-medium'
                          : 'feedback-neutral')
                    }
                  >
                    {blockAlert}
                  </div>
                )}

                <div className={feedbackClass}>{feedback}</div>
              </>
            )}

            {lessonStage === 'result' && !isLessonOnlyDay && (
              <>
                {isFinalTestDay && finalScore >= PASSING_SCORE ? (
                  <>
                    <div style={{ textAlign: 'center', padding: '8px 0' }}>
                      <div style={{ fontSize: '3em', marginBottom: '8px' }}>🏆</div>
                      <h1 className="title">¡Curso completado!</h1>
                      <p className="progress" style={{ fontWeight: '700', fontSize: '1.1em' }}>
                        {finalScore}% · {totalCorrect} de {scoreDenominator} correctos
                      </p>
                      <p className="progress">Errores: {dayWrongCount}</p>
                      <p className="progress">Total de ejercicios: {scoreDenominator}</p>
                      <div className="feedback feedback-correct" style={{ marginTop: '12px' }}>
                        Has completado los 6 módulos de entrenamiento auditivo. Tu oído ha cambiado.
                      </div>
                      <p style={{ marginTop: '12px', fontStyle: 'italic', opacity: 0.85 }}>
                        Seguir practicando mantiene y profundiza lo ganado. El oído no se pierde; se afina o se oxida.
                      </p>
                    </div>
                  </>
                ) : (
                  <>
                    <h1 className="title">
                      {isFinalTestDay ? 'Repaso general final completado'
                        : isTestDay ? 'Repaso general completado'
                          : isReviewDay ? 'Repaso completado'
                            : 'Lección completada'}
                    </h1>
                    <p className="progress">Puntaje final: {finalScore}%</p>
                    <p className="progress">Aciertos: {dayCorrectCount}</p>
                    <p className="progress">Errores: {dayWrongCount}</p>
                    <p className="progress">Total de ejercicios: {scoreDenominator}</p>
                    {finalScore >= PASSING_SCORE ? (
                      <div className="feedback feedback-correct">
                        {isTestDay ? 'Completaste el repaso general y puedes avanzar.' : 'Aprobaste y puedes avanzar.'}
                      </div>
                    ) : (
                      <div className="feedback feedback-incorrect">
                        {isTestDay
                          ? 'Necesitas al menos 70% en este repaso general para avanzar.'
                          : 'Necesitas al menos 70% para avanzar.'}
                      </div>
                    )}
                    {isFinalTestDay && finalScore < PASSING_SCORE && (
                      <p style={{ marginTop: '8px', opacity: 0.8 }}>
                        Repasa los días de repaso de cada mes antes de volver a intentarlo.
                      </p>
                    )}
                  </>
                )}

                {justUnlockedDay && (
                  <div className="feedback feedback-neutral">Has desbloqueado el día {justUnlockedDay}</div>
                )}

                <div className="actions">
                  <button className="btn btn-primary" style={S_BTN_START} onClick={backToDays}>
                    Volver
                  </button>
                  {finalScore >= PASSING_SCORE && (
                    <button className="btn btn-primary" style={S_BTN_START} onClick={continueAfterPassedResult}>
                      Continuar
                    </button>
                  )}
                  {finalScore < PASSING_SCORE && (
                    <button className="btn btn-secondary btn-small" style={S_BTN_BACK} onClick={restartCurrentLesson}>
                      Comenzar de nuevo
                    </button>
                  )}
                </div>
              </>
            )}
          </>
        )}
      </div>
        )}
      </div>
    </div>
  )
}

export default App
