import * as Tone from 'tone'

const SOUND_PRESETS = {
  classic: {
    strongFrequency: 4200,
    accentFrequency: 2700,
    weakFrequency: 1450,
    strongVolume: 2,
    accentVolume: -1,
    weakVolume: -4,
    noiseType: 'white',
  },
  warm: {
    strongFrequency: 3200,
    accentFrequency: 2200,
    weakFrequency: 1100,
    strongVolume: 1,
    accentVolume: -2,
    weakVolume: -5,
    noiseType: 'pink',
  },
}

function volumeToDb(volume, baseDb) {
  if (volume <= 0) return -Infinity
  return baseDb + (volume - 0.75) * 18
}

function createClickVoice({ frequency, volume, noiseType }) {
  const limiter = new Tone.Limiter(-1).toDestination()
  const gain = new Tone.Gain(2.1).connect(limiter)
  const filter = new Tone.Filter({
    type: 'bandpass',
    frequency,
    Q: 10,
  }).connect(gain)

  const click = new Tone.NoiseSynth({
    noise: { type: noiseType },
    envelope: {
      attack: 0.001,
      decay: 0.04,
      sustain: 0,
      release: 0.015,
    },
    volume,
  }).connect(filter)

  const snap = new Tone.Synth({
    oscillator: { type: 'triangle' },
    envelope: {
      attack: 0.001,
      decay: 0.018,
      sustain: 0,
      release: 0.006,
    },
    volume: volume - 8,
  }).connect(gain)

  return {
    trigger(time) {
      click.triggerAttackRelease('64n', time)
      snap.triggerAttackRelease(frequency, '128n', time)
    },
    setVolume(nextVolume, baseDb) {
      const nextDb = volumeToDb(nextVolume, baseDb)
      click.volume.value = nextDb
      snap.volume.value = nextDb - 8
    },
    dispose() {
      click.dispose()
      snap.dispose()
      filter.dispose()
      gain.dispose()
      limiter.dispose()
    },
  }
}

export function createMetronomeSounds({ volume = 0.75, sound = 'classic' } = {}) {
  const preset = SOUND_PRESETS[sound] || SOUND_PRESETS.classic
  const strong = createClickVoice({
    frequency: preset.strongFrequency,
    volume: volumeToDb(volume, preset.strongVolume),
    noiseType: preset.noiseType,
  })
  const accent = createClickVoice({
    frequency: preset.accentFrequency,
    volume: volumeToDb(volume, preset.accentVolume),
    noiseType: preset.noiseType,
  })
  const weak = createClickVoice({
    frequency: preset.weakFrequency,
    volume: volumeToDb(volume, preset.weakVolume),
    noiseType: preset.noiseType,
  })

  return {
    playStrong(time) {
      strong.trigger(time)
    },
    playAccent(time) {
      accent.trigger(time)
    },
    playWeak(time) {
      weak.trigger(time)
    },
    setVolume(nextVolume) {
      strong.setVolume(nextVolume, preset.strongVolume)
      accent.setVolume(nextVolume, preset.accentVolume)
      weak.setVolume(nextVolume, preset.weakVolume)
    },
    dispose() {
      strong.dispose()
      accent.dispose()
      weak.dispose()
    },
  }
}
