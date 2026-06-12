export const DEFAULT_PIANO_SOUND_MODE = 'piano'
export const PIANO_SOUND_MODES = new Set(['piano', 'organ', 'bass'])

const PIANO_BASE_URL = '/audio/instruments/piano/'
const PIANO_SAMPLE_URLS = {
  A1: 'A1.mp3',
  C2: 'C2.mp3',
  'D#2': 'Ds2.mp3',
  'F#2': 'Fs2.mp3',
  A2: 'A2.mp3',
  C3: 'C3.mp3',
  'D#3': 'Ds3.mp3',
  'F#3': 'Fs3.mp3',
  A3: 'A3.mp3',
  C4: 'C4.mp3',
  'D#4': 'Ds4.mp3',
  'F#4': 'Fs4.mp3',
  A4: 'A4.mp3',
  C5: 'C5.mp3',
}

const ORGAN_BASE_URL = '/audio/instruments/organ/'
const ORGAN_SAMPLE_URLS = {
  A1: 'A1.mp3',
  A2: 'A2.mp3',
  A3: 'A3.mp3',
  A4: 'A4.mp3',
  A5: 'A5.mp3',
  C1: 'C1.mp3',
  C2: 'C2.mp3',
  C3: 'C3.mp3',
  C4: 'C4.mp3',
  C5: 'C5.mp3',
  C6: 'C6.mp3',
  'D#1': 'Ds1.mp3',
  'D#2': 'Ds2.mp3',
  'D#3': 'Ds3.mp3',
  'D#4': 'Ds4.mp3',
  'D#5': 'Ds5.mp3',
  'F#1': 'Fs1.mp3',
  'F#2': 'Fs2.mp3',
  'F#3': 'Fs3.mp3',
  'F#4': 'Fs4.mp3',
  'F#5': 'Fs5.mp3',
}

const BASS_BASE_URL = '/audio/instruments/bass-electric/'
const BASS_SAMPLE_URLS = {
  'A#1': 'As1.mp3',
  'A#2': 'As2.mp3',
  'A#3': 'As3.mp3',
  'A#4': 'As4.mp3',
  'C#1': 'Cs1.mp3',
  'C#2': 'Cs2.mp3',
  'C#3': 'Cs3.mp3',
  'C#4': 'Cs4.mp3',
  'C#5': 'Cs5.mp3',
  E1: 'E1.mp3',
  E2: 'E2.mp3',
  E3: 'E3.mp3',
  E4: 'E4.mp3',
  G1: 'G1.mp3',
  G2: 'G2.mp3',
  G3: 'G3.mp3',
  G4: 'G4.mp3',
}

export function createPianoSampler(Tone) {
  return new Tone.Sampler({
    urls: PIANO_SAMPLE_URLS,
    baseUrl: PIANO_BASE_URL,
    release: 1.2,
  }).toDestination()
}

export function createOrganSynth(Tone) {
  const sampler = new Tone.Sampler({
    urls: ORGAN_SAMPLE_URLS,
    baseUrl: ORGAN_BASE_URL,
    release: 0.65,
  }).toDestination()
  sampler.volume.value = -9
  return sampler
}

export function createBassSynth(Tone) {
  const sampler = new Tone.Sampler({
    urls: BASS_SAMPLE_URLS,
    baseUrl: BASS_BASE_URL,
    release: 0.28,
  }).toDestination()
  sampler.volume.value = -4
  return sampler
}

export function getBassFrequency(frequency) {
  return frequency / 4
}

export function getBassPlaybackValue(value) {
  if (Array.isArray(value)) return value.map(getBassFrequency)
  return getBassFrequency(value)
}

export function getBassNote(Tone, noteName) {
  return Tone.Frequency(noteName).transpose(-24).toNote()
}
