import { useCallback, useEffect, useRef, useState } from 'react'

const MIN_FREQUENCY = 55
const MAX_FREQUENCY = 1600
const MIN_RMS = 0.012
const MIN_CLARITY = 0.48
const FIRST_PEAK_RATIO = 0.88
const YIN_THRESHOLD = 0.14
const YIN_FALLBACK_THRESHOLD = 0.24
const INPUT_CALIBRATION_CENTS = 38

function calibrateInputFrequency(frequency) {
  return frequency ? frequency * 2 ** (INPUT_CALIBRATION_CENTS / 1200) : frequency
}

function normalizeBuffer(buf) {
  const n = buf.length
  let mean = 0
  for (let i = 0; i < n; i += 1) mean += buf[i]
  mean /= n

  let rms = 0
  for (let i = 0; i < n; i += 1) {
    buf[i] -= mean
    rms += buf[i] * buf[i]
  }
  return Math.sqrt(rms / n)
}

function parabolicMinimum(values, index) {
  const current = values[index]
  const prev = values[index - 1] ?? current
  const next = values[index + 1] ?? current
  const denominator = prev - 2 * current + next
  if (!denominator) return index
  return index + Math.max(-0.5, Math.min(0.5, (prev - next) / (2 * denominator)))
}

function detectYIN(buf, sampleRate) {
  const n = buf.length
  const minLag = Math.ceil(sampleRate / MAX_FREQUENCY)
  const maxLag = Math.min(Math.floor(sampleRate / MIN_FREQUENCY), Math.floor(n / 2))
  const cmnd = new Float32Array(maxLag + 1)
  let runningSum = 0
  let bestLag = -1
  let bestValue = Infinity

  cmnd[0] = 1
  for (let lag = 1; lag <= maxLag; lag += 1) {
    let difference = 0
    for (let i = 0; i < n - lag; i += 1) {
      const delta = buf[i] - buf[i + lag]
      difference += delta * delta
    }

    runningSum += difference
    const value = runningSum > 0 ? (difference * lag) / runningSum : 1
    cmnd[lag] = value

    if (lag >= minLag && value < bestValue) {
      bestValue = value
      bestLag = lag
    }
  }

  for (let lag = minLag; lag <= maxLag; lag += 1) {
    if (cmnd[lag] < YIN_THRESHOLD) {
      while (lag + 1 <= maxLag && cmnd[lag + 1] < cmnd[lag]) lag += 1
      const refinedLag = parabolicMinimum(cmnd, lag)
      const frequency = sampleRate / refinedLag
      return frequency >= MIN_FREQUENCY && frequency <= MAX_FREQUENCY ? frequency : null
    }
  }

  if (bestLag >= minLag && bestValue < YIN_FALLBACK_THRESHOLD) {
    const refinedLag = parabolicMinimum(cmnd, bestLag)
    const frequency = sampleRate / refinedLag
    return frequency >= MIN_FREQUENCY && frequency <= MAX_FREQUENCY ? frequency : null
  }

  return null
}

function chooseFirstStablePeak(correlations, minLag, maxLag, bestCorr) {
  const threshold = Math.max(MIN_CLARITY, bestCorr * FIRST_PEAK_RATIO)
  for (let lag = minLag + 1; lag < maxLag; lag += 1) {
    const current = correlations[lag]
    if (
      current >= threshold
      && current >= correlations[lag - 1]
      && current > correlations[lag + 1]
    ) {
      return lag
    }
  }
  return null
}

function detectACF(analyser, sampleRate, { preferFirstPeak = false } = {}) {
  if (!analyser) return null

  const n = analyser.fftSize
  const buf = new Float32Array(n)
  analyser.getFloatTimeDomainData(buf)

  if (normalizeBuffer(buf) < MIN_RMS) return null

  const yinFrequency = detectYIN(buf, sampleRate)
  if (yinFrequency) return yinFrequency

  const minLag = Math.ceil(sampleRate / MAX_FREQUENCY)
  const maxLag = Math.min(Math.floor(sampleRate / MIN_FREQUENCY), n - 2)
  const correlations = new Float32Array(maxLag + 1)
  let bestCorr = -Infinity
  let bestLag = -1

  for (let lag = minLag; lag <= maxLag; lag += 1) {
    let corr = 0
    let left = 0
    let right = 0
    for (let i = 0; i < n - lag; i += 1) {
      const a = buf[i]
      const b = buf[i + lag]
      corr += a * b
      left += a * a
      right += b * b
    }

    const normalized = left > 0 && right > 0 ? corr / Math.sqrt(left * right) : 0
    correlations[lag] = normalized
    if (normalized > bestCorr) {
      bestCorr = normalized
      bestLag = lag
    }
  }

  if (bestLag < 0 || bestCorr < MIN_CLARITY) return null

  const selectedLag = preferFirstPeak
    ? chooseFirstStablePeak(correlations, minLag, maxLag, bestCorr) ?? bestLag
    : bestLag

  const selectedCorr = correlations[selectedLag] || bestCorr
  const prev = correlations[selectedLag - 1] || selectedCorr
  const next = correlations[selectedLag + 1] || selectedCorr
  const denominator = 2 * (2 * selectedCorr - prev - next)
  const shift = denominator ? (next - prev) / denominator : 0
  const refinedLag = selectedLag + Math.max(-0.5, Math.min(0.5, shift))
  const frequency = sampleRate / refinedLag

  return frequency >= MIN_FREQUENCY && frequency <= MAX_FREQUENCY ? frequency : null
}

export default function PitchDetector({ active, onPitch, onStatus, preferFirstPeak = false }) {
  const [phase, setPhase] = useState('idle')
  const r = useRef({
    stream: null,
    audioCtx: null,
    analyser: null,
    source: null,
    timer: null,
    loop: false,
    alive: true,
    runId: 0,
  })

  const onPitchRef = useRef(onPitch)
  onPitchRef.current = onPitch

  const stop = useCallback((setIdle = true) => {
    const s = r.current
    s.runId += 1
    s.loop = false

    if (s.timer) {
      clearTimeout(s.timer)
      s.timer = null
    }
    if (s.source) {
      s.source.disconnect()
      s.source = null
    }
    if (s.stream) {
      s.stream.getTracks().forEach((track) => track.stop())
      s.stream = null
    }
    if (s.audioCtx) {
      s.audioCtx.close().catch(() => {})
      s.audioCtx = null
    }

    s.analyser = null
    if (s.alive && setIdle) setPhase('idle')
  }, [])

  const acfLoop = useCallback(() => {
    const s = r.current
    if (!s.loop) return

    const freq = calibrateInputFrequency(detectACF(s.analyser, s.audioCtx?.sampleRate ?? 44100, { preferFirstPeak }))
    onPitchRef.current({ frequency: freq, isDetected: freq !== null })
    s.timer = setTimeout(acfLoop, 35)
  }, [preferFirstPeak])

  const run = useCallback(async () => {
    const s = r.current
    const runId = s.runId + 1

    try {
      setPhase('mic')
      stop(false)
      s.runId = runId

      if (!navigator.mediaDevices?.getUserMedia) throw new Error('getUserMedia unavailable')

      s.stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        },
        video: false,
      })

      if (!s.alive || runId !== s.runId) {
        s.stream.getTracks().forEach((track) => track.stop())
        return
      }

      const AudioContextClass = window.AudioContext || window.webkitAudioContext
      if (!AudioContextClass) throw new Error('AudioContext unavailable')

      s.audioCtx = new AudioContextClass({ latencyHint: 'interactive' })
      if (s.audioCtx.state === 'suspended') await s.audioCtx.resume()
      if (!s.alive || runId !== s.runId) return

      s.source = s.audioCtx.createMediaStreamSource(s.stream)
      s.analyser = s.audioCtx.createAnalyser()
      s.analyser.fftSize = 4096
      s.analyser.smoothingTimeConstant = 0
      s.source.connect(s.analyser)

      setPhase('ready')
      s.loop = true
      acfLoop()
    } catch (_) {
      if (r.current.alive) {
        stop(false)
        setPhase('error')
      }
    }
  }, [acfLoop, stop])

  useEffect(() => {
    r.current.alive = true
    return () => {
      r.current.alive = false
      stop(false)
    }
  }, [stop])

  useEffect(() => {
    if (active) run()
    else stop()
  }, [active, run, stop])

  useEffect(() => {
    onStatus?.(phase)
  }, [onStatus, phase])

  if (phase === 'idle' || phase === 'ready') return null

  return (
    <div className="pitch-status">
      {phase === 'mic' && <div className="spinner-small" />}
      <span>
        {phase === 'mic' && 'Solicitando acceso al microfono...'}
        {phase === 'error' && 'No se pudo acceder al microfono'}
      </span>
    </div>
  )
}
