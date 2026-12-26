import { SEED_AREAS } from '../core/constants';
import { reconcileSources } from '../core/links';
import type { BackupData, ContentItem, Goal, Mandala, ProgressEntry } from '../core/types';
import { addDays, parseLocalDate, today } from '../core/utils/dates';

/** Realistic Spanish example content, relative to today so that it always looks current. Fixed ids: see core/demo. */
export function createDemoData(): BackupData {
  const day = (offset: number) => addDays(today(), offset);
  const at = (offset: number) => new Date(parseLocalDate(day(offset)).getTime() + 9 * 3_600_000).toISOString();
  const started = { startDate: day(-120), deadline: day(245), status: 'active' as const, createdAt: at(-120), updatedAt: at(-1) };

  const goals: Goal[] = [
    { ...started, id: 'goal_run', areaId: 'area_health', title: 'Correr 500 km', why: 'Sentirme fuerte y dormir mejor', kind: 'numeric', unit: 'km', startValue: 0, targetValue: 500, aggregation: 'sum' },
    { ...started, id: 'goal_save', areaId: 'area_money', title: 'Ahorrar 5.000 €', why: 'Un colchón para la mudanza', kind: 'numeric', unit: '€', startValue: 0, targetValue: 5000, aggregation: 'latest' },
    { ...started, id: 'goal_posts', areaId: 'area_career', title: '100 posts en Instagram', why: 'Hacer crecer mi cuenta de fitness y lifestyle', kind: 'numeric', unit: 'posts', startValue: 0, targetValue: 100, aggregation: 'sum' },
    { ...started, id: 'goal_gym', areaId: 'area_health', title: 'Gym 3 veces por semana', why: 'Fuerte para la cámara y para mí', kind: 'habit', frequency: { per: 'week', times: 3 } },
    { ...started, id: 'goal_water', areaId: 'area_health', title: 'Beber 2,8 L de agua', kind: 'habit', frequency: { per: 'day' } },
    { ...started, id: 'goal_read', areaId: 'area_fun', title: 'Leer 24 libros', kind: 'numeric', unit: 'libros', startValue: 0, targetValue: 24, aggregation: 'sum' },
    {
      ...started,
      id: 'goal_spanish',
      areaId: 'area_learning',
      title: 'Inglés C1',
      why: 'Trabajar con marcas de fuera sin miedo',
      kind: 'milestone',
      milestones: [
        { id: 'ms_course', title: 'Terminar el curso B2', doneAt: at(-60), order: 0 },
        { id: 'ms_podcast', title: 'Ver una serie sin subtítulos', doneAt: at(-9), order: 1 },
        { id: 'ms_mock', title: 'Aprobar un examen de prueba', dueDate: day(12), order: 2 },
        { id: 'ms_register', title: 'Inscribirme al Cambridge', dueDate: day(-2), order: 3 },
        { id: 'ms_exam', title: 'Hacer el C1 Advanced', dueDate: day(150), order: 4 },
      ],
    },
  ];

  const log = (goalId: string, values: [offset: number, value: number, note?: string][]): ProgressEntry[] =>
    values.map(([offset, value, note], i) => ({ id: `entry_${goalId}_${i}`, goalId, date: day(offset), value, ...(note ? { note } : {}), loggedAt: at(offset) }));

  const pillar = (title: string, done: number, actions: string[]) => ({
    title,
    actions: Array.from({ length: 8 }, (_, i) => ({ title: actions[i] ?? '', done: i < done })),
  });
  const mandala: Mandala = {
    goal: 'Un 2027 tranquila y fuerte',
    updatedAt: at(-1),
    pillars: [
      pillar('Cuerpo', 3, ['Correr dos veces por semana', 'Estirar cada mañana', 'Cocinar en casa', 'Revisión anual', 'Gym los lunes', 'Beber más agua', 'Ir andando al trabajo', 'Probar escalada']),
      pillar('Descanso', 2, ['El móvil fuera del cuarto', 'En la cama a las 23:00', 'Una tarde libre', 'Nada de café después de las 15:00']),
      pillar('Mente', 1, ['Leer 24 libros', 'Diez minutos de calma', 'Escribir los domingos', 'Un museo al mes', 'Menos noticias']),
      pillar('Trabajo', 0, ['Pedir feedback', 'Liderar un proyecto', 'Decir que no más a menudo']),
      pillar('Dinero', 4, ['Ahorrar 5.000 €', 'Apuntar los gastos', 'Cancelar suscripciones viejas', 'Fondo de emergencia', 'Aprender a invertir']),
      pillar('Inglés', 2, ['Terminar el curso B2', 'Podcast de vuelta a casa', 'Examen de prueba', 'Hacer el C1 Advanced']),
      pillar('Gente', 0, ['Llamar a casa los domingos', 'Una cena al mes con las amigas', 'Acordarme de los cumples']),
      pillar('', 0, []),
    ],
  };

  // Monday-based weeks: every week's Mon, Wed, Fri up to yesterday, skipping weeks 10 and 11 back.
  const weekday = (parseLocalDate(day(0)).getDay() + 6) % 7; // 0 = Monday
  const gymDays = Array.from({ length: 16 }, (_, w) => w)
    .filter((w) => w !== 10 && w !== 11)
    .flatMap((w) => [0, 2, 4].map((d) => -weekday - 7 * w + d))
    .filter((o) => o < 0 && o >= -110);

  // Posted cards get their +1 on goal_posts from reconcileSources() below.
  const card = (id: string, title: string, stage: ContentItem['stage'], order: number, extra: Partial<ContentItem> = {}): ContentItem => ({
    id: `content_${id}`, title, format: 'reel', stage, order, goalId: 'goal_posts', createdAt: at(-30), updatedAt: at(-1), ...extra,
  });
  const posted = (id: string, title: string, offset: number, order: number, extra: Partial<ContentItem> = {}) =>
    card(id, title, 'posted', order, { postedDate: day(offset), updatedAt: at(offset), ...extra });
  const content: ContentItem[] = [
    card('core', 'Core en 5 minutos', 'idea', 0, { topic: 'Fitness', hook: 'Sin material y sin excusas' }),
    card('oats', 'Avena proteica de 3 formas', 'idea', 1, { topic: 'Comida', format: 'carousel' }),
    card('sunday', 'Mi reset de domingo', 'idea', 2, { topic: 'Lifestyle' }),
    card('gymbag', 'Qué llevo en mi bolsa del gym', 'toRecord', 0, { topic: 'Fitness', shotList: 'Bolsa en el banco\nCosas una a una\nCerrar y salir' }),
    card('legday', 'Día de pierna completo', 'toRecord', 1, { topic: 'Fitness' }),
    card('mealprep', 'Meal prep de domingo', 'toEdit', 0, { topic: 'Comida', script: 'Intro: 4 comidas en 1 hora…' }),
    card('morning', 'Mi rutina de mañana (6:00)', 'ready', 0, { topic: 'Lifestyle', hook: 'Por qué dejé de posponer la alarma' }),
    ...Array.from({ length: 9 }, (_, i) => posted(`p${i}`, ['Mi primer vlog del gym', 'Tour por mi despensa', 'Review de zapatillas de running', 'Mi escritorio', 'Pilates en casa', 'Receta de matcha', 'Una semana conmigo', 'Haul de ropa de gym', 'Rutina de estiramientos'][i]!, -100 + i * 11, i, { topic: ['Fitness', 'Comida', 'Fitness', 'Lifestyle', 'Fitness', 'Comida', 'Lifestyle', 'Fitness', 'Fitness'][i]! })),
  ];

  return reconcileSources({
    content,
    inbox: [
      { id: 'inbox_1', text: 'idea: lo que como en un día, día de gym vs día de descanso', createdAt: at(-2) },
      { id: 'inbox_2', text: 'Pedirle a Ana que me grabe la técnica de peso muerto', createdAt: at(0) },
    ],
    settings: { contentGoalId: 'goal_posts', readingGoalId: 'goal_read' },
    books: [
      { id: 'book_atomic', title: 'Hábitos atómicos', author: 'James Clear', status: 'finished', startedDate: day(-110), finishedDate: day(-90), rating: 5, notes: 'Que sea obvio, atractivo, fácil y satisfactorio.', goalId: 'goal_read', createdAt: at(-115), updatedAt: at(-90) },
      { id: 'book_body', title: 'El cuerpo lleva la cuenta', author: 'Bessel van der Kolk', status: 'finished', startedDate: day(-70), finishedDate: day(-35), rating: 4, notes: 'Por fin lo terminé', goalId: 'goal_read', createdAt: at(-72), updatedAt: at(-35) },
      { id: 'book_peak', title: 'Número uno', author: 'Anders Ericsson', status: 'reading', startedDate: day(-12), goalId: 'goal_read', createdAt: at(-12), updatedAt: at(-2) },
      { id: 'book_salt', title: 'Sal, grasa, ácido, calor', author: 'Samin Nosrat', status: 'want', goalId: 'goal_read', createdAt: at(-20), updatedAt: at(-20) },
      { id: 'book_brand', title: 'Cómo construir una StoryBrand', author: 'Donald Miller', status: 'want', goalId: 'goal_read', createdAt: at(-5), updatedAt: at(-5) },
    ],
    plans: [
      { id: 'plan_gym', title: 'Gym', date: day(-112), time: '07:00', endTime: '08:15', type: 'gym', note: 'Lun pierna · Mié empuje · Vie tirón', repeat: { weekdays: [1, 3, 5] }, goalId: 'goal_gym', createdAt: at(-112), updatedAt: at(-112) },
      { id: 'plan_record', title: 'Grabar «Qué llevo en mi bolsa del gym»', date: day(0), time: '13:00', type: 'content', contentId: 'content_gymbag', createdAt: at(-1), updatedAt: at(-1) },
      { id: 'plan_dinner', title: 'Cena con Ana', date: day(0), time: '20:30', type: 'date', createdAt: at(-3), updatedAt: at(-3) },
      { id: 'plan_mealprep', title: 'Meal prep', date: day(4 - ((parseLocalDate(day(0)).getDay() + 6) % 7) + 2), time: '11:00', type: 'plan', repeat: { weekdays: [0] }, createdAt: at(-20), updatedAt: at(-20) },
      { id: 'plan_call', title: 'Llamar a casa', date: day(1), type: 'other', createdAt: at(-1), updatedAt: at(-1) },
    ],
    // Every gym session in the habit log was a ticked plan occurrence on a Mon/Wed/Fri.
    planStates: gymDays.filter((o) => [1, 3, 5].includes(parseLocalDate(day(o)).getDay())).map((o) => ({ id: `plan_gym|${day(o)}`, planId: 'plan_gym', date: day(o), doneAt: at(o) })),
    priorities: [
      { date: day(-1), slots: [{ id: 'prio_y1', text: 'Editar el reel de meal prep' }, { id: 'prio_y2', text: 'Contestar el email de la marca', doneAt: at(-1) }, null] },
      { date: day(0), slots: [{ id: 'prio_t1', text: 'Planificar el contenido de la semana' }, null, null] },
    ],
    mandala,
    areas: SEED_AREAS.map((a) => ({ ...a })),
    goals,
    entries: [
      // 190 km = 38%
      ...log('goal_run', [[-110, 20], [-95, 25], [-80, 30], [-62, 25], [-45, 30], [-28, 28], [-12, 22], [-3, 10, 'Rodaje suave por el parque']]),
      ...log('goal_save', [[-100, 400], [-70, 950], [-40, 1500], [-10, 1900]]),
      // Read 24 books: the +1s come from finished books on the shelf (rebuilt by reconcileSources).
      // Gym check-ins come from the ticked gym plan (rebuilt by reconcileSources).
      // Water: most days, a current streak of 6 days (today not yet).
      ...log('goal_water', [...Array.from({ length: 40 }, (_, i) => -46 + i).filter((o) => o % 9 !== 0 && o < -7), -6, -5, -4, -3, -2, -1].map((o): [number, number] => [o, 1])),
    ],
  });
}
