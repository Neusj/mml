const DEFAULT_OPTIONS = {
  threshold: 0.045,
  releaseRatio: 0.62,
  smoothing: 0.78,
  minEventMs: 60,
  silenceToCloseMs: 105,
  maxNoiseFloorMs: 520,
  onsetBacktrackMs: 35,
}

function getAudioContext() {
  const AudioContextClass = window.AudioContext || window.webkitAudioContext
  if (!AudioContextClass) {
    throw new Error('AudioContext no disponible')
  }
  return new AudioContextClass()
}

function getRms(samples) {
  let sum = 0
  for (let index = 0; index < samples.length; index += 1) {
    sum += samples[index] * samples[index]
  }
  return Math.sqrt(sum / samples.length)
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value))
}

export function normalizeVoiceEvents({
  events = [],
  responseStartMs,
  bpm,
  totalBeats,
  getRelativeBeat,
  getRawRelativeBeat,
}) {
  const beatMs = 60000 / bpm
  return events
    .map((event, index) => {
      const rawStart = typeof getRawRelativeBeat === 'function'
        ? getRawRelativeBeat(event.startMs)
        : (event.startMs - responseStartMs) / beatMs
      const rawEnd = typeof getRawRelativeBeat === 'function'
        ? getRawRelativeBeat(event.endMs)
        : (event.endMs - responseStartMs) / beatMs
      const start = clamp(
        typeof getRelativeBeat === 'function' ? getRelativeBeat(event.startMs) : rawStart,
        0,
        totalBeats,
      )
      const end = clamp(
        typeof getRelativeBeat === 'function' ? getRelativeBeat(event.endMs) : rawEnd,
        start + 0.05,
        totalBeats,
      )
      return {
        id: `voice-${index}`,
        start: Math.round(start * 1000) / 1000,
        end: Math.round(end * 1000) / 1000,
        duration: Math.round((end - start) * 1000) / 1000,
        rawStart: Math.round(clamp(rawStart, 0, totalBeats) * 1000) / 1000,
        rawEnd: Math.round(clamp(rawEnd, 0, totalBeats) * 1000) / 1000,
      }
    })
    .filter((event) => event.duration >= 0.045 && event.start < totalBeats - 0.001)
}

export async function startVoiceRhythmCapture({
  responseStartMs,
  getRelativeBeat,
  getRawRelativeBeat,
  bpm,
  totalBeats,
  onUpdate,
  onLevel,
  onError,
  options = {},
} = {}) {
  const settings = { ...DEFAULT_OPTIONS, ...options }

  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error('No se pudo acceder al microfono')
  }

  const stream = await navigator.mediaDevices.getUserMedia({
    audio: {
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
    },
  })

  const audioContext = getAudioContext()
  const analyser = audioContext.createAnalyser()
  analyser.fftSize = 1024
  analyser.smoothingTimeConstant = 0.18

  const source = audioContext.createMediaStreamSource(stream)
  source.connect(analyser)

  const samples = new Float32Array(analyser.fftSize)
  const rawEvents = []
  let frameId = null
  let closed = false
  let smoothedRms = 0
  let activeEvent = null
  let silenceStartMs = null
  let noiseTotal = 0
  let noiseSamples = 0
  const recentFrames = []
  const captureStartedMs = performance.now()
  const getResponseStartMs = () => (
    typeof responseStartMs === 'function' ? responseStartMs() : responseStartMs
  )

  function emitUpdate() {
    onUpdate?.(normalizeVoiceEvents({
      events: rawEvents,
      responseStartMs: getResponseStartMs(),
      bpm,
      totalBeats,
      getRelativeBeat,
      getRawRelativeBeat,
    }))
  }

  function closeActiveEvent(nowMs) {
    if (!activeEvent) return

    const eventDuration = nowMs - activeEvent.startMs
    if (eventDuration >= settings.minEventMs) {
      rawEvents.push({ ...activeEvent, endMs: nowMs })
      emitUpdate()
    }

    activeEvent = null
    silenceStartMs = null
  }

  function tick() {
    if (closed) return

    try {
      analyser.getFloatTimeDomainData(samples)
      const rms = getRms(samples)
      smoothedRms = smoothedRms * settings.smoothing + rms * (1 - settings.smoothing)
      const nowMs = performance.now()

      if (nowMs - captureStartedMs < settings.maxNoiseFloorMs) {
        noiseTotal += smoothedRms
        noiseSamples += 1
      }

      const noiseFloor = noiseSamples ? noiseTotal / noiseSamples : 0
      const openThreshold = Math.max(settings.threshold, noiseFloor * 2.8)
      const closeThreshold = openThreshold * settings.releaseRatio
      const responseActive = nowMs >= getResponseStartMs()
      const level = Math.min(1, smoothedRms / Math.max(openThreshold * 1.8, 0.001))
      recentFrames.push({ timeMs: nowMs, rms, smoothedRms })
      while (recentFrames.length && nowMs - recentFrames[0].timeMs > settings.onsetBacktrackMs) {
        recentFrames.shift()
      }

      onLevel?.({
        level,
        active: Boolean(activeEvent),
        threshold: openThreshold,
      })

      if (!responseActive) {
        frameId = window.requestAnimationFrame(tick)
        return
      }

      if (!activeEvent && smoothedRms >= openThreshold) {
        const onsetFrame = recentFrames.find((frame) => frame.smoothedRms >= closeThreshold || frame.rms >= closeThreshold)
        activeEvent = { startMs: onsetFrame?.timeMs ?? nowMs }
        silenceStartMs = null
      } else if (activeEvent && smoothedRms < closeThreshold) {
        if (silenceStartMs === null) silenceStartMs = nowMs
        if (nowMs - silenceStartMs >= settings.silenceToCloseMs) {
          closeActiveEvent(silenceStartMs)
        }
      } else if (activeEvent) {
        silenceStartMs = null
      }

      frameId = window.requestAnimationFrame(tick)
    } catch (error) {
      onError?.(error)
      stopVoiceRhythmCapture(controller)
    }
  }

  const controller = {
    stop() {
      if (closed) return normalizeVoiceEvents({
        events: rawEvents,
        responseStartMs: getResponseStartMs(),
        bpm,
        totalBeats,
        getRelativeBeat,
        getRawRelativeBeat,
      })
      closed = true
      if (frameId !== null) window.cancelAnimationFrame(frameId)
      closeActiveEvent(performance.now())
      source.disconnect()
      stream.getTracks().forEach((track) => track.stop())
      audioContext.close?.()
      return normalizeVoiceEvents({
        events: rawEvents,
        responseStartMs: getResponseStartMs(),
        bpm,
        totalBeats,
        getRelativeBeat,
        getRawRelativeBeat,
      })
    },
    getEvents() {
      return normalizeVoiceEvents({
        events: rawEvents,
        responseStartMs: getResponseStartMs(),
        bpm,
        totalBeats,
        getRelativeBeat,
        getRawRelativeBeat,
      })
    },
  }

  if (audioContext.state === 'suspended') {
    await audioContext.resume()
  }

  tick()
  return controller
}

export function stopVoiceRhythmCapture(controller) {
  return controller?.stop?.() || []
}
