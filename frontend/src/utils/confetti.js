import confetti from 'canvas-confetti'

export const CONFETTI_DELAY = 500

const PALETTE = {
  success: ['#10b981', '#34d399', '#38bdf8', '#60a5fa'],
  levelProgress: ['#f59e0b', '#fbbf24', '#f97316', '#fde047'],
  specialAchievement: ['#10b981', '#34d399', '#38bdf8', '#60a5fa', '#8b5cf6', '#c4b5fd', '#f59e0b', '#fbbf24'],
}

function shootSuccess() {
  confetti({
    particleCount: 36,
    spread: 58,
    origin: { y: 0.65 },
    startVelocity: 28,
    gravity: 1.1,
    ticks: 90,
    scalar: 0.86,
    colors: PALETTE.success,
  })
}

function shootSimpleCompletion() {
  confetti({
    particleCount: 28,
    spread: 46,
    origin: { x: 0.5, y: 0.62 },
    startVelocity: 24,
    gravity: 1.05,
    ticks: 85,
    scalar: 0.78,
    colors: PALETTE.success,
  })
}

function shootLevelProgress() {
  confetti({
    particleCount: 70,
    spread: 68,
    origin: { x: 0.5, y: 0.58 },
    startVelocity: 34,
    gravity: 0.95,
    ticks: 130,
    colors: PALETTE.levelProgress,
  })
}

function shootSpecialAchievement() {
  confetti({
    particleCount: 90,
    spread: 65,
    origin: { x: 0.3, y: 0.6 },
    startVelocity: 45,
    angle: 60,
    colors: PALETTE.specialAchievement,
  })

  setTimeout(() => {
    confetti({
      particleCount: 90,
      spread: 65,
      origin: { x: 0.7, y: 0.6 },
      startVelocity: 45,
      angle: 120,
      colors: PALETTE.specialAchievement,
    })
  }, 200)

  setTimeout(() => {
    confetti({
      particleCount: 55,
      spread: 80,
      origin: { x: 0.5, y: 0.55 },
      startVelocity: 30,
      gravity: 0.8,
      ticks: 150,
      colors: PALETTE.specialAchievement,
    })
  }, 500)
}

export function dispatchConfetti(type = 'special-achievement') {
  window.setTimeout(() => {
    if (type === 'hit' || type === 'success') {
      shootSuccess()
      return
    }

    if (type === 'progress' || type === 'level-progress') {
      shootLevelProgress()
      return
    }

    shootSpecialAchievement()
  }, CONFETTI_DELAY)
}

export function dispatchSimpleConfetti() {
  window.setTimeout(shootSimpleCompletion, 180)
}
