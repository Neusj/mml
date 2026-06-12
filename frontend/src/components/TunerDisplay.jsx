import { useEffect, useMemo, useRef, useState } from 'react'
import { getNearestEqualTemperamentNote } from '../utils/notes'

const CX = 155
const CY = 180
const R = 115
const NEEDLE_R = 92
const VISUAL_MIN_CENTS = -50
const VISUAL_MAX_CENTS = 50
const CENTER_DEAD_ZONE_CENTS = 3
const STABLE_IGNORE_CENTS = 0.8
const SMALL_CHANGE_CENTS = 12
const MAX_STEP_CENTS = 5
const SMALL_CHANGE_SMOOTHING = 0.12
const LARGE_CHANGE_SMOOTHING = 0.35
const NOTE_NAMES_BY_ACCIDENTAL = {
  sharps: ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'],
  flats: ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'],
}

function centsToPoint(cents, r = R) {
  const rad = (270 + cents * 1.8) * (Math.PI / 180)
  return [CX + r * Math.cos(rad), CY + r * Math.sin(rad)]
}

function arcPath(c1, c2, r = R) {
  const [x1, y1] = centsToPoint(c1, r)
  const [x2, y2] = centsToPoint(c2, r)
  return `M ${x1.toFixed(1)} ${y1.toFixed(1)} A ${r} ${r} 0 0 1 ${x2.toFixed(1)} ${y2.toFixed(1)}`
}

function zoneColor(absCents, inTuneCents = 10, nearCents = 22) {
  if (absCents <= inTuneCents) return '#34d399'
  if (absCents <= nearCents) return '#f59e0b'
  return '#f87171'
}

const TICK_CENTS = [-50, -25, 0, 25, 50]

function formatTunerNote(note, accidentalMode) {
  if (!note) return null
  const midi = Math.round(69 + 12 * Math.log2(note.frequency / 440))
  const pitchClass = ((midi % 12) + 12) % 12
  const mode = NOTE_NAMES_BY_ACCIDENTAL[accidentalMode] ? accidentalMode : 'flats'
  return `${NOTE_NAMES_BY_ACCIDENTAL[mode][pitchClass]}${note.octave}`
}

function formatDisplayCents(cents, inTuneCents = 10) {
  if (Math.abs(cents) <= inTuneCents) return '0 cents'
  const rounded = Math.round(cents / 2) * 2
  return `${rounded >= 0 ? '+' : ''}${rounded} cents`
}

export default function TunerDisplay({
  detectedFrequency,
  targetFrequency,
  isDetected,
  accidentalMode = 'flats',
  onVisualCents,
  inTuneCents = 10,
  nearCents = 22,
}) {
  const [visualCents, setVisualCents] = useState(0)
  const lastRawCentsRef = useRef(null)

  const note = useMemo(
    () => (isDetected && detectedFrequency ? getNearestEqualTemperamentNote(detectedFrequency) : null),
    [detectedFrequency, isDetected],
  )
  const resolvedTargetFrequency = targetFrequency || note?.frequency
  const noteLabel = formatTunerNote(note, accidentalMode)

  const rawCents = useMemo(() => {
    if (!isDetected || !detectedFrequency || !resolvedTargetFrequency || detectedFrequency <= 0) return null
    return 1200 * Math.log2(detectedFrequency / resolvedTargetFrequency)
  }, [detectedFrequency, resolvedTargetFrequency, isDetected])

  useEffect(() => {
    if (rawCents === null) {
      lastRawCentsRef.current = null
      setVisualCents((current) => current * 0.72)
      return
    }

    const clampedRaw = Math.max(VISUAL_MIN_CENTS, Math.min(VISUAL_MAX_CENTS, rawCents))
    const targetCents = Math.abs(clampedRaw) <= CENTER_DEAD_ZONE_CENTS ? 0 : clampedRaw
    const previousRaw = lastRawCentsRef.current
    const rawJump = previousRaw === null ? Infinity : Math.abs(clampedRaw - previousRaw)
    const smoothing = rawJump > SMALL_CHANGE_CENTS ? LARGE_CHANGE_SMOOTHING : SMALL_CHANGE_SMOOTHING

    lastRawCentsRef.current = clampedRaw
    setVisualCents((current) => {
      if (Math.abs(targetCents - current) <= STABLE_IGNORE_CENTS) return current
      const delta = (targetCents - current) * smoothing
      const limitedDelta = Math.max(-MAX_STEP_CENTS, Math.min(MAX_STEP_CENTS, delta))
      const next = current + limitedDelta
      return Math.abs(next) <= CENTER_DEAD_ZONE_CENTS ? 0 : next
    })
  }, [rawCents])

  const displayCents = Math.max(VISUAL_MIN_CENTS, Math.min(VISUAL_MAX_CENTS, visualCents))
  const absCents = rawCents !== null ? Math.abs(displayCents) : null
  const color = absCents !== null ? zoneColor(absCents, inTuneCents, nearCents) : 'rgba(100,120,160,0.4)'
  const needleOpacity = isDetected ? 1 : 0.22

  useEffect(() => {
    onVisualCents?.(rawCents === null ? null : displayCents)
  }, [displayCents, onVisualCents, rawCents])

  const statusText = useMemo(() => {
    if (rawCents === null) return null
    if (absCents <= inTuneCents) return 'Afinado'
    if (displayCents > nearCents) return 'Muy agudo'
    if (displayCents > inTuneCents) return 'Agudo'
    if (displayCents < -nearCents) return 'Muy grave'
    return 'Grave'
  }, [rawCents, absCents, displayCents, inTuneCents, nearCents])

  const rotationDeg = (displayCents * 1.8).toFixed(1)

  return (
    <div className="tuner-wrap">
      <svg
        viewBox="0 0 310 210"
        width="100%"
        className="tuner-svg"
        aria-hidden="true"
      >
        <path
          d={arcPath(-50, 50)}
          fill="none"
          stroke="rgba(30,40,60,0.9)"
          strokeWidth="14"
          strokeLinecap="round"
        />

        <path d={arcPath(-50, -nearCents)} fill="none" stroke="#f87171" strokeWidth="14" strokeOpacity="0.55" strokeLinecap="round" />
        <path d={arcPath(-nearCents, -inTuneCents)} fill="none" stroke="#f59e0b" strokeWidth="14" strokeOpacity="0.55" strokeLinecap="round" />
        <path d={arcPath(-inTuneCents, inTuneCents)} fill="none" stroke="#34d399" strokeWidth="14" strokeOpacity="0.9" strokeLinecap="round" />
        <path d={arcPath(inTuneCents, nearCents)} fill="none" stroke="#f59e0b" strokeWidth="14" strokeOpacity="0.55" strokeLinecap="round" />
        <path d={arcPath(nearCents, 50)} fill="none" stroke="#f87171" strokeWidth="14" strokeOpacity="0.55" strokeLinecap="round" />

        {TICK_CENTS.map((c) => {
          const [ox, oy] = centsToPoint(c, 124)
          const [ix, iy] = centsToPoint(c, 106)
          return (
            <line
              key={c}
              x1={ox.toFixed(1)} y1={oy.toFixed(1)}
              x2={ix.toFixed(1)} y2={iy.toFixed(1)}
              stroke={c === 0 ? 'rgba(52,211,153,0.8)' : 'rgba(180,200,220,0.45)'}
              strokeWidth={c === 0 ? 2.5 : 1.5}
              strokeLinecap="round"
            />
          )
        })}

        <g
          style={{
            transform: `rotate(${rotationDeg}deg)`,
            transformOrigin: `${CX}px ${CY}px`,
            transition: 'transform 90ms ease-out',
          }}
        >
          <line
            x1={CX} y1={CY}
            x2={CX} y2={CY - NEEDLE_R}
            stroke={color}
            strokeWidth="3"
            strokeLinecap="round"
            opacity={needleOpacity}
            style={{ transition: 'stroke 140ms, opacity 180ms' }}
          />
        </g>

        <circle
          cx={CX} cy={CY} r="7"
          fill="rgba(18,24,38,0.95)"
          stroke={color}
          strokeWidth="2.5"
          style={{ transition: 'stroke 140ms' }}
        />
        <circle cx={CX} cy={CY} r="3" fill={color} style={{ transition: 'fill 140ms' }} />

        <text x="32" y="197" textAnchor="middle" fill="rgba(185,199,222,0.5)" fontSize="12" fontFamily="sans-serif">b</text>
        <text x={CX} y="50" textAnchor="middle" fill="rgba(52,211,153,0.7)" fontSize="11" fontFamily="sans-serif">0</text>
        <text x="279" y="197" textAnchor="middle" fill="rgba(185,199,222,0.5)" fontSize="12" fontFamily="sans-serif">#</text>
      </svg>

      <div className="tuner-info">
        {isDetected && detectedFrequency ? (
          <>
            <p className="tuner-freq">{Math.round(detectedFrequency)} Hz</p>
            {noteLabel && <p className="tuner-note-detected">{noteLabel}</p>}
            <p className="tuner-status" style={{ color }}>
              {statusText}
            </p>
            {rawCents !== null && (
              <p className="tuner-cents">
                {formatDisplayCents(displayCents, inTuneCents)}
              </p>
            )}
          </>
        ) : (
          <p className="tuner-waiting">Sin nota detectada</p>
        )}
      </div>
    </div>
  )
}
