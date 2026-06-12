const MODULES = [
  {
    module: 1,
    title: 'Fundamentos auditivos',
    objective: 'Distinguir altura, dirección melódica y memoria auditiva básica.',
    startDay: 1,
    endDay: 15,
    focus: ['grave vs agudo', 'igual vs diferente', 'más alto vs más bajo', 'secuencias cortas', 'piano virtual'],
    types: ['binary', 'comparison', 'sequence', 'piano_answer', 'boss_battle'],
    days: [
      ['Grave vs agudo', 'Reconocer contrastes claros de altura.', 'Escucha un tono y decide si suena grave o agudo.', 'binary', 'easy'],
      ['Mapa de alturas', 'Ubicar sonidos por encima o debajo del do central.', 'Usa el do central como referencia antes de responder.', 'binary', 'easy'],
      ['Igual o diferente', 'Distinguir unísono de cambio de altura.', 'Compara dos sonidos y decide si son iguales o distintos.', 'comparison', 'easy'],
      ['Más alto o más bajo', 'Identificar la dirección entre dos notas.', 'Escucha dos notas consecutivas y detecta si suben o bajan.', 'comparison', 'easy'],
      ['Primer piano virtual', 'Conectar lo que oyes con una tecla concreta.', 'Escucha una nota corta y respóndela en el piano virtual.', 'piano_answer', 'easy'],
      ['Memoria de dos sonidos', 'Retener pares de notas con movimientos simples.', 'Escucha dos notas y elige el patrón correcto entre pares variados.', 'sequence', 'medium'],
      ['Secuencias ascendentes', 'Reconocer melodías breves que suben.', 'Todas las secuencias del día ascienden de forma simple y controlada.', 'sequence', 'medium'],
      ['Secuencias descendentes', 'Reconocer melodías breves que bajan.', 'Todas las secuencias del día descienden de forma simple y controlada.', 'sequence', 'medium'],
      ['Comparación cercana', 'Discriminar cuál nota es más aguda cuando la diferencia es pequeña.', 'Compara pares cercanos y decide con calma cuál queda más arriba.', 'comparison', 'medium'],
      ['Piano: eco auditivo', 'Responder una nota específica dentro de una secuencia escuchada.', 'Escucha dos o tres notas y toca en el piano la última o la segunda nota.', 'piano_answer', 'medium'],
      ['Memoria de tres sonidos', 'Recordar contornos de tres notas con pasos y saltos moderados.', 'Elige el orden que coincide con lo escuchado entre patrones de tres notas.', 'sequence', 'medium'],
      ['Integración de fundamentos I', 'Combinar altura, comparación cercana, memoria corta y piano sin cambiar de nivel.', 'Ronda integrada con ejercicios coherentes de los fundamentos ya practicados.', 'sequence', 'medium', { allowedExerciseTypes: ['binary', 'comparison', 'sequence', 'piano_answer'] }],
      ['Memoria de cuatro sonidos', 'Sostener secuencias de cuatro notas con variedad moderada.', 'Practica patrones de cuatro notas con grado conjunto y pequeños saltos.', 'sequence', 'hard'],
      ['Memoria de cinco sonidos', 'Integrar dirección y memoria en secuencias más largas.', 'Resuelve patrones de cinco notas antes del repaso guiado.', 'sequence', 'hard'],
      ['Repaso guiado módulo 1', 'Ordenar todos los fundamentos auditivos.', 'Repaso funcional con altura, comparación cercana, memoria y piano.', 'piano_answer', 'hard'],
    ],
  },
  {
    module: 2,
    title: 'Intervalos',
    objective: 'Reconocer intervalos simples de forma melódica y armónica.',
    startDay: 16,
    endDay: 30,
    focus: ['intervalos ascendentes', 'intervalos descendentes', 'melódicos', 'armónicos', 'selección auditiva'],
    types: ['comparison', 'multiple_choice', 'sequence', 'piano_answer', 'boss_battle'],
    days: [
      ['Intervalos: punto de partida', 'Entender distancia entre dos notas.', 'Compara intervalos grandes y pequeños.', 'comparison', 'easy'],
      ['Segunda y tercera', 'Diferenciar pasos cercanos.', 'Escucha intervalos cortos y selecciona la distancia.', 'multiple_choice', 'easy'],
      ['Cuarta y quinta', 'Reconocer saltos estables.', 'Elige si el salto escuchado es cuarta o quinta.', 'multiple_choice', 'easy'],
      ['Sexta, séptima y octava', 'Identificar saltos amplios.', 'Clasifica intervalos grandes con opciones simples.', 'multiple_choice', 'medium'],
      ['Ascendente o descendente', 'Separar dirección de tamaño.', 'Reconoce si el intervalo sube o baja.', 'comparison', 'medium'],
      ['Intervalo melódico', 'Oír notas sucesivas como una distancia.', 'Escucha dos notas separadas y elige el intervalo.', 'multiple_choice', 'medium'],
      ['Intervalo armónico', 'Oír dos notas simultáneas.', 'Clasifica intervalos tocados al mismo tiempo.', 'multiple_choice', 'medium'],
      ['Asociaciones propias', 'Crear referencias auditivas sin canciones comerciales.', 'Relaciona cada intervalo con una sensación genérica.', 'sequence', 'medium'],
      ['Piano de intervalos', 'Responder intervalos sobre el teclado.', 'Escucha una nota objetivo y márcala en el piano.', 'piano_answer', 'medium'],
      ['Comparación de intervalos', 'Detectar cuál intervalo es más amplio.', 'Compara dos saltos y responde cuál abre más.', 'comparison', 'hard'],
      ['Intervalos mixtos I', 'Alternar melódico y armónico.', 'Ronda con intervalos presentados de dos formas.', 'multiple_choice', 'hard'],
      ['Intervalos mixtos II', 'Aumentar precisión en saltos cercanos.', 'Clasifica intervalos con distractores similares.', 'multiple_choice', 'hard'],
      ['Repaso de intervalos', 'Consolidar segunda a octava.', 'Sesión mixta con selección y comparación.', 'sequence', 'hard'],
      ['Integración de intervalos', 'Resolver intervalos en contexto normal.', 'Práctica progresiva con feedback inmediato antes del repaso.', 'multiple_choice', 'hard'],
      ['Repaso guiado de intervalos', 'Consolidar intervalos melódicos y armónicos.', 'Repaso guiado con selección, comparación y secuencias.', 'sequence', 'hard'],
    ],
  },
  {
    module: 3,
    title: 'Escalas y grados tonales',
    objective: 'Conectar el oído con la escala y la función de cada nota.',
    startDay: 31,
    endDay: 45,
    focus: ['escala mayor', 'menor natural', 'grados 1 a 7', 'grado conjunto', 'piano virtual'],
    types: ['multiple_choice', 'sequence', 'piano_answer', 'melodic_blocks', 'boss_battle'],
    days: [
      ['Escala mayor auditiva', 'Reconocer el color de la escala mayor.', 'Escucha fragmentos de escala y ubica el grado.', 'multiple_choice', 'easy'],
      ['Grados 1, 2 y 3', 'Ubicar los primeros grados tonales.', 'Selecciona el grado que escuchas después de la tónica.', 'multiple_choice', 'easy'],
      ['Grados 4 y 5', 'Reconocer tensión y estabilidad básica.', 'Compara grados cercanos a la dominante.', 'multiple_choice', 'easy'],
      ['Grados 6 y 7', 'Distinguir grados superiores.', 'Identifica grados con retorno a la tónica.', 'multiple_choice', 'medium'],
      ['Grado conjunto', 'Seguir movimientos paso a paso.', 'Ordena o identifica secuencias por grado conjunto.', 'sequence', 'medium'],
      ['Saltos simples', 'Reconocer pequeños saltos dentro de la escala.', 'Elige el grado destino después de una tónica.', 'piano_answer', 'medium'],
      ['Escala menor natural', 'Primer contacto con sonoridad menor.', 'Compara patrones mayores y menores genéricos.', 'multiple_choice', 'medium'],
      ['Piano: grados tonales', 'Responder grados en teclado.', 'Escucha una nota de la escala y toca su tecla.', 'piano_answer', 'medium'],
      ['Bloques melódicos I', 'Ordenar fragmentos cortos.', 'Selecciona el bloque melódico que coincide.', 'melodic_blocks', 'medium'],
      ['Bloques melódicos II', 'Reconocer contorno y grado final.', 'Ordena bloques por clic para formar la frase escuchada.', 'melodic_blocks', 'hard'],
      ['Dictado de grados I', 'Identificar secuencias 1-3-5 y vecinas.', 'Elige la secuencia correcta de grados.', 'sequence', 'hard'],
      ['Dictado de grados II', 'Aumentar memoria tonal.', 'Compara patrones de cuatro notas.', 'sequence', 'hard'],
      ['Repaso tonal', 'Consolidar escala, grados y piano.', 'Ronda mixta con grados y bloques.', 'melodic_blocks', 'hard'],
      ['Integración tonal', 'Aplicar grados, piano y bloques en práctica normal.', 'Práctica con selección de grados y piano antes del repaso.', 'piano_answer', 'hard'],
      ['Repaso guiado tonal', 'Consolidar escala, grados y memoria tonal.', 'Repaso guiado con grados, piano y bloques melódicos.', 'melodic_blocks', 'hard'],
    ],
  },
  {
    module: 4,
    title: 'Acordes',
    objective: 'Reconocer sonoridades armónicas básicas.',
    startDay: 46,
    endDay: 60,
    focus: ['mayor', 'menor', 'aumentado', 'disminuido', 'arpegios', 'tónica subdominante dominante'],
    types: ['chord_quality', 'comparison', 'sequence', 'melodic_blocks', 'boss_battle'],
    days: [
      ['Acorde mayor', 'Reconocer tríada mayor aislada.', 'Escucha acordes mayores y fija su color estable.', 'chord_quality', 'easy'],
      ['Acorde menor', 'Reconocer tríada menor aislada.', 'Compara color mayor y menor.', 'chord_quality', 'easy'],
      ['Mayor vs menor', 'Clasificar cualidad armónica básica.', 'Elige mayor o menor después de escuchar.', 'chord_quality', 'easy'],
      ['Arpegios', 'Reconocer acorde desplegado.', 'Escucha notas separadas y detecta la cualidad.', 'chord_quality', 'medium'],
      ['Acordes simultáneos', 'Reconocer acorde en bloque.', 'Clasifica tríadas tocadas al mismo tiempo.', 'chord_quality', 'medium'],
      ['Melodía vs armonía', 'Distinguir línea y acorde.', 'Identifica si escuchas nota individual o acorde.', 'comparison', 'medium'],
      ['Disminuido y aumentado', 'Introducir colores de tensión.', 'Distingue mayor, menor y tensión especial.', 'chord_quality', 'medium'],
      ['Tónica', 'Reconocer sensación de casa.', 'Elige si el acorde suena estable o de salida.', 'multiple_choice', 'medium'],
      ['Subdominante y dominante', 'Detectar movimiento armónico básico.', 'Compara funciones I, IV y V en contexto.', 'multiple_choice', 'hard'],
      ['Progresiones simples I', 'Seguir dos acordes.', 'Identifica el orden de una progresión corta.', 'sequence', 'hard'],
      ['Progresiones simples II', 'Seguir tres acordes.', 'Selecciona la progresión escuchada.', 'melodic_blocks', 'hard'],
      ['Acorde intruso', 'Detectar cambio de cualidad.', 'Encuentra el acorde diferente en una serie.', 'comparison', 'hard'],
      ['Repaso armónico', 'Consolidar cualidad y función.', 'Ronda mixta de acordes y progresiones.', 'chord_quality', 'hard'],
      ['Integración armónica', 'Aplicar tríadas y funciones en práctica normal.', 'Práctica intensiva de tríadas y funciones antes del repaso.', 'sequence', 'hard'],
      ['Repaso guiado armónico', 'Consolidar cualidad y función armónica.', 'Repaso guiado de acordes, funciones y progresiones.', 'chord_quality', 'hard'],
    ],
  },
  {
    module: 5,
    title: 'Ritmo',
    objective: 'Desarrollar pulso, precisión y memoria rítmica.',
    startDay: 61,
    endDay: 75,
    focus: ['pulso', 'negras', 'corcheas', 'silencios', 'compases simples', 'tapping'],
    types: ['rhythm_tap', 'comparison', 'sequence', 'boss_battle'],
    days: [
      ['Pulso estable', 'Sentir un beat regular.', 'Escucha el pulso y responde con tapping.', 'rhythm_tap', 'easy'],
      ['Negras', 'Reconocer pulsos iguales.', 'Repite patrones de negras con clics.', 'rhythm_tap', 'easy'],
      ['Corcheas', 'Distinguir subdivisión doble.', 'Compara negras y corcheas.', 'rhythm_tap', 'easy'],
      ['Silencios simples', 'Mantener tiempo cuando no suena nada.', 'Completa patrones con espacios internos.', 'rhythm_tap', 'medium'],
      ['Compás simple', 'Agrupar pulsos en 4.', 'Reconoce el acento de inicio de compás.', 'comparison', 'medium'],
      ['Memoria rítmica I', 'Recordar patrones de cuatro pulsos.', 'Elige el patrón escuchado.', 'sequence', 'medium'],
      ['Memoria rítmica II', 'Recordar patrones con silencio.', 'Selecciona la secuencia correcta.', 'sequence', 'medium'],
      ['Dictado rítmico básico', 'Traducir sonido a patrón.', 'Marca el patrón que coincide.', 'rhythm_tap', 'medium'],
      ['Tapping con feedback', 'Mejorar precisión de respuesta.', 'Toca el botón siguiendo el patrón objetivo.', 'rhythm_tap', 'hard'],
      ['Grooves propios I', 'Reconocer un groove genérico.', 'Escucha patrones originales y selecciona el correcto.', 'sequence', 'hard'],
      ['Grooves propios II', 'Comparar variaciones rítmicas.', 'Detecta qué patrón cambió.', 'comparison', 'hard'],
      ['Ritmo y altura', 'Combinar pulso con notas.', 'Escucha patrones melódico-rítmicos simples.', 'sequence', 'hard'],
      ['Repaso rítmico', 'Consolidar pulso, silencios y memoria.', 'Ronda mixta de tapping y selección.', 'rhythm_tap', 'hard'],
      ['Integración rítmica', 'Aplicar pulso, silencios y memoria en práctica normal.', 'Práctica cronometrada de patrones antes del repaso.', 'rhythm_tap', 'hard'],
      ['Repaso guiado rítmico', 'Consolidar pulso, subdivisión y memoria.', 'Repaso guiado de tapping, comparación y patrones.', 'rhythm_tap', 'hard'],
    ],
  },
  {
    module: 6,
    title: 'Aplicación musical real',
    objective: 'Aplicar todo en ejercicios musicales completos.',
    startDay: 76,
    endDay: 90,
    focus: ['transcripción simple', 'bloques melódicos', 'progresiones', 'II-V-I genérico', 'desafío final'],
    types: ['melodic_blocks', 'piano_answer', 'chord_quality', 'rhythm_tap', 'boss_battle'],
    days: [
      ['Melodías simples I', 'Transcribir contornos cortos.', 'Escucha una frase y elige el bloque correcto.', 'melodic_blocks', 'medium'],
      ['Melodías simples II', 'Responder notas objetivo.', 'Usa el piano para ubicar la nota final.', 'piano_answer', 'medium'],
      ['Ordenar bloques melódicos', 'Construir una frase por fragmentos.', 'Ordena bloques por clic según lo escuchado.', 'melodic_blocks', 'medium'],
      ['Progresiones genéricas I', 'Reconocer movimiento armónico común.', 'Selecciona la progresión escuchada.', 'sequence', 'medium'],
      ['Progresiones genéricas II', 'Introducir II-V-I como fórmula genérica.', 'Escucha una cadencia genérica sin canciones.', 'chord_quality', 'medium'],
      ['Melodía y acorde', 'Relacionar línea con armonía.', 'Elige qué acorde acompaña mejor la frase.', 'chord_quality', 'hard'],
      ['Ritmo aplicado', 'Mantener pulso en frase musical.', 'Repite un patrón rítmico propio.', 'rhythm_tap', 'hard'],
      ['Dictado combinado I', 'Unir altura y ritmo.', 'Selecciona la frase escuchada.', 'melodic_blocks', 'hard'],
      ['Dictado combinado II', 'Unir melodía y armonía.', 'Reconoce bloque melódico y color de acorde.', 'melodic_blocks', 'hard'],
      ['Evaluación parcial', 'Medir integración sin pistas.', 'Ronda mixta de aplicación sin formato desafío final.', 'melodic_blocks', 'hard'],
      ['Aplicación con piano', 'Resolver por teclado virtual.', 'Escucha y responde en el piano.', 'piano_answer', 'hard'],
      ['Aplicación con canto', 'Conectar entrenamiento con Canta y Compara.', 'Práctica auditiva y deriva al módulo vocal.', 'sequence', 'hard'],
      ['Repaso final aplicado', 'Ordenar todo el curso en práctica normal.', 'Ronda general de altura, ritmo y armonía antes del repaso guiado.', 'melodic_blocks', 'hard'],
      ['Integración final con canto', 'Conectar entrenamiento auditivo y voz.', 'Práctica aplicada con derivación natural a Canta y Compara.', 'sequence', 'hard'],
      ['Repaso guiado final', 'Consolidar los 90 días antes de evaluarte.', 'Repaso guiado de altura, ritmo, armonía, piano y bloques.', 'melodic_blocks', 'hard'],
    ],
  },
]

const TYPE_LABELS = {
  binary: 'Altura grave y aguda',
  comparison: 'Comparación auditiva',
  multiple_choice: 'Selección múltiple',
  sequence: 'Secuencia de notas',
  piano_answer: 'Piano virtual',
  melodic_blocks: 'Bloques melódicos',
  rhythm_tap: 'Ritmo',
  chord_quality: 'Reconocimiento de acordes',
  boss_battle: 'Desafío final',
}

function getDayType(dayInModule) {
  if (dayInModule === 1) return 'lesson'
  if (dayInModule === 15) return 'review'
  return 'practice'
}

function buildSections(moduleData) {
  if (moduleData.module === 1) {
    return [
      {
        title: 'Grave y agudo',
        content: 'Un sonido grave vibra más lento y se percibe más bajo. Un sonido agudo vibra más rápido y se percibe más alto. En esta primera clase usamos una simplificación pedagógica: no medimos toda la música real, solo entrenamos dos zonas claras para que tu oído aprenda la diferencia sin teoría.',
        example: 'Primero escucha un ejemplo grave, luego uno agudo. No necesitas saber nombres de notas: solo compara la altura.',
      },
      {
        title: 'Cómo escuchar',
        content: 'Antes de responder, pregúntate si el sonido queda abajo o arriba en tu imaginación auditiva. Si dudas, vuelve a reproducir el ejemplo y compara la sensación corporal: lo grave suele sentirse más pesado y lo agudo, más brillante.',
        example: 'La respuesta correcta no depende de leer música, sino de reconocer el contraste.',
      },
      {
        title: 'Práctica de hoy',
        content: 'Trabajarás con tonos separados por bastante distancia. Más adelante el curso reducirá esa distancia y agregará memoria, piano virtual y bloques melódicos.',
        example: 'Hoy buscamos seguridad, no velocidad.',
      },
    ]
  }

  return [
    {
      title: 'Objetivo del módulo',
      content: moduleData.objective,
      example: `Durante los días ${moduleData.startDay}-${moduleData.endDay} trabajarás ${moduleData.focus.slice(0, 3).join(', ')}.`,
    },
    {
      title: 'Cómo practicar',
      content: 'Escucha primero, responde después y usa la repetición solo cuando realmente la necesites. El progreso se guarda sobre los días 1-90.',
      example: 'La meta no es adivinar: es construir una respuesta auditiva cada vez más rápida y confiable.',
    },
    {
      title: 'Formatos interactivos',
      content: `Este módulo usa ${moduleData.types.map((type) => TYPE_LABELS[type] || type).join(', ')}.`,
      example: 'Todos los sonidos son generados por Tone/Web Audio o por lógica interna, sin canciones comerciales.',
    },
  ]
}

export const COURSE_MODULES = MODULES.map((moduleData) => ({
  module: moduleData.module,
  month: moduleData.module,
  title: moduleData.title,
  objective: moduleData.objective,
  startDay: moduleData.startDay,
  endDay: moduleData.endDay,
  focus: moduleData.focus,
  types: moduleData.types,
}))

export const COURSE_MONTHS = COURSE_MODULES

export const COURSE_DAYS = MODULES.flatMap((moduleData) => (
  moduleData.days.map(([title, objective, practice, exerciseType, difficulty, dayOptions = {}], index) => {
    const dayInModule = index + 1
    const day = moduleData.startDay + index
    const type = getDayType(dayInModule)
    return {
      id: `day-${day}`,
      day,
      month: moduleData.module,
      module: moduleData.module,
      moduleTitle: moduleData.title,
      dayInModule,
      title,
      objective,
      explanation: practice,
      practice,
      exerciseType,
      type,
      difficulty,
      briefNote: `${TYPE_LABELS[exerciseType] || exerciseType}: ${practice}`,
      moduleObjective: moduleData.objective,
      focus: moduleData.focus,
      allowedExerciseTypes: Array.isArray(dayOptions.allowedExerciseTypes) && dayOptions.allowedExerciseTypes.length > 0
        ? dayOptions.allowedExerciseTypes
        : type === 'review'
        ? moduleData.types.filter((item) => item !== 'boss_battle')
        : [exerciseType],
      sections: dayInModule === 1 ? buildSections(moduleData) : undefined,
      summary: dayInModule === 1
        ? `Este módulo cubre ${moduleData.focus.join(', ')} con ejercicios progresivos.`
        : undefined,
      completionText: dayInModule === 1
        ? 'Marca esta clase como completada para iniciar los ejercicios del módulo.'
        : undefined,
      examples: dayInModule === 1 && moduleData.module === 1
        ? [
            {
              id: 'day-1-low-example',
              prompt: 'Ejemplo grave: escucha un tono bajo y estable.',
              guidedAnswer: 'Este sonido se clasifica como grave en la simplificación del curso.',
              audioData: { mode: 'single', tones: [{ frequency: 180, kind: 'grave' }] },
            },
            {
              id: 'day-1-high-example',
              prompt: 'Ejemplo agudo: escucha un tono más alto y brillante.',
              guidedAnswer: 'Este sonido se clasifica como agudo porque está claramente por encima del ejemplo grave.',
              audioData: { mode: 'single', tones: [{ frequency: 560, kind: 'agudo' }] },
            },
          ]
        : undefined,
      tenDayPlan: dayInModule === 1
        ? moduleData.days.slice(1, 11).map(([itemTitle], itemIndex) => `Día ${moduleData.startDay + itemIndex + 1}: ${itemTitle}`)
        : undefined,
      motivation: dayInModule === 1
        ? 'Toma esta clase como una mini guía antes de practicar: entender qué debes escuchar hace que cada ejercicio rinda más.'
        : undefined,
      reviewSummary: type === 'review'
        ? moduleData.focus.map((item) => `Consolida: ${item}.`)
        : undefined,
      passingCriteria: undefined,
    }
  })
))

export const COURSE_TESTS = COURSE_MODULES.map((moduleData) => ({
  id: `test-module-${moduleData.module}`,
  month: moduleData.module,
  module: moduleData.module,
  day: moduleData.endDay,
  sourceDay: moduleData.endDay,
  type: moduleData.module === 6 ? 'final_test' : 'test',
  title: moduleData.module === 6 ? 'Desafío final del curso' : `Desafío final: ${moduleData.title}`,
  objective: moduleData.objective,
  evaluatedTopics: moduleData.focus,
  difficulty: 'hard',
  allowedExerciseTypes: Array.from(new Set([...moduleData.types.filter((type) => type !== 'boss_battle'), 'boss_battle'])),
  practice: 'Evaluación integrada del módulo con ejercicios mixtos y puntaje inmediato.',
}))

export const MONTH_TESTS = COURSE_TESTS.filter((test) => test.module < 6)
export const FINAL_TEST = COURSE_TESTS.find((test) => test.module === 6)
export const TOTAL_DAYS = COURSE_DAYS.length

export const COURSE_OVERVIEW = {
  totalDays: 90,
  totalMonths: 6,
  totalModules: 6,
  daysPerMonth: 15,
  daysPerModule: 15,
}

export function getModuleForDay(day) {
  return COURSE_MODULES.find((moduleData) => day >= moduleData.startDay && day <= moduleData.endDay) || COURSE_MODULES[0]
}



