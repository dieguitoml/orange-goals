import type { Aggregation, GoalKind, HabitFrequency } from '@backend'

interface Numeric {
  title: string
  unit: string
  target: number
  /** Default: `sum`. */
  aggregation?: Aggregation
}
interface Steps {
  title: string
  steps: string[]
}
interface Habit {
  title: string
  frequency: HabitFrequency
}
interface Suggestions {
  numeric: Numeric[]
  milestone: Steps[]
  habit: Habit[]
}
export type GoalSuggestion = ({ kind: 'numeric' } & Numeric) | ({ kind: 'milestone' } & Steps) | ({ kind: 'habit' } & Habit)

const daily: HabitFrequency = { per: 'day' }
const weekly = (times: number): HabitFrequency => ({ per: 'week', times })

/** By area id (the seeded ones). */
const BY_AREA: Record<string, Suggestions> = {
  area_health: {
    numeric: [
      { title: 'Correr 500 km', unit: 'km', target: 500 },
      { title: 'Hacer 100 entrenos', unit: 'entrenos', target: 100 },
      { title: 'Terminar 6 carreras', unit: 'carreras', target: 6 },
      { title: 'Probar 24 recetas sanas', unit: 'recetas', target: 24 },
    ],
    milestone: [
      { title: 'Correr mi primera media maratón', steps: ['Elegir carrera e inscribirme', 'Correr 5 km sin parar', 'Correr 10 km', 'Hacer una tirada de 16 km', 'Correr la media'] },
      { title: 'Ponerme al día con mis revisiones', steps: ['Pedir cita para una analítica', 'Ir al dentista', 'Revisarme la vista', 'Apuntar las próximas citas'] },
      { title: 'Hacer mi primera dominada', steps: ['Aguantar colgando 30 segundos', 'Hacer 5 dominadas negativas', 'Hacer 5 con goma', 'Hacer una sin ayuda'] },
    ],
    habit: [
      { title: 'Entrenar fuerza', frequency: weekly(3) },
      { title: 'Salir a correr', frequency: weekly(3) },
      { title: 'Dormir 8 horas', frequency: daily },
      { title: 'Estirar 10 minutos', frequency: daily },
    ],
  },
  area_career: {
    numeric: [
      { title: 'Publicar 100 reels', unit: 'reels', target: 100 },
      { title: 'Llegar a 10.000 seguidores', unit: 'seguidores', target: 10_000, aggregation: 'latest' },
      { title: 'Cerrar 6 colaboraciones', unit: 'colaboraciones', target: 6 },
      { title: 'Publicar 50 historias hablando a cámara', unit: 'historias', target: 50 },
    ],
    milestone: [
      { title: 'Conseguir mi primera colaboración pagada', steps: ['Preparar mi media kit', 'Hacer una lista de 20 marcas', 'Escribir a 10 marcas', 'Acordar precio y condiciones', 'Publicar la colaboración'] },
      { title: 'Lanzar una serie de reels', steps: ['Elegir la idea de la serie', 'Escribir 5 guiones', 'Grabar los 5 primeros', 'Publicar el primero', 'Revisar qué ha funcionado'] },
      { title: 'Renovar mi perfil', steps: ['Reescribir la bio', 'Cambiar la foto', 'Ordenar las historias destacadas', 'Fijar mis 3 mejores reels'] },
    ],
    habit: [
      { title: 'Publicar un reel', frequency: weekly(3) },
      { title: 'Grabarme hablando a cámara', frequency: weekly(2) },
      { title: 'Responder comentarios y mensajes', frequency: daily },
      { title: 'Apuntar una idea de contenido', frequency: daily },
    ],
  },
  area_money: {
    numeric: [
      { title: 'Ahorrar 5.000 €', unit: '€', target: 5000, aggregation: 'latest' },
      { title: 'Ganar 2.000 € con mi contenido', unit: '€', target: 2000 },
      { title: 'Pasar 24 fines de semana sin gastar', unit: 'fines de semana', target: 24 },
    ],
    milestone: [
      { title: 'Crear mi fondo de emergencia', steps: ['Calcular lo que gasto al mes', 'Abrir una cuenta aparte', 'Programar una transferencia mensual', 'Ahorrar un mes de gastos', 'Ahorrar tres meses de gastos'] },
      { title: 'Poner en orden mis gastos fijos', steps: ['Listar todas mis suscripciones', 'Cancelar las que no uso', 'Comparar la tarifa del móvil', 'Comparar los seguros'] },
      { title: 'Pagar una deuda', steps: ['Apuntar cuánto debo', 'Decidir cuánto pagar cada mes', 'Llegar a la mitad', 'Pagarla entera'] },
    ],
    habit: [
      { title: 'Apuntar mis gastos', frequency: daily },
      { title: 'Revisar mis cuentas', frequency: weekly(1) },
      { title: 'Llevar comida de casa', frequency: weekly(4) },
    ],
  },
  area_learning: {
    numeric: [
      { title: 'Leer 24 libros', unit: 'libros', target: 24 },
      { title: 'Estudiar inglés 100 horas', unit: 'horas', target: 100 },
      { title: 'Terminar 4 cursos', unit: 'cursos', target: 4 },
    ],
    milestone: [
      { title: 'Sacarme el B2 de inglés', steps: ['Hacer una prueba de nivel', 'Elegir curso o academia', 'Terminar el temario', 'Aprobar un examen de prueba', 'Hacer el examen'] },
      { title: 'Aprender a editar vídeo', steps: ['Elegir un programa', 'Hacer un curso básico', 'Editar 3 vídeos cortos', 'Crear mi propia plantilla'] },
      { title: 'Sacarme el carnet de conducir', steps: ['Elegir autoescuela', 'Aprobar el teórico', 'Hacer las prácticas', 'Aprobar el práctico'] },
    ],
    habit: [
      { title: 'Leer 20 minutos', frequency: daily },
      { title: 'Practicar un idioma', frequency: weekly(5) },
      { title: 'Escuchar un pódcast para aprender', frequency: weekly(2) },
    ],
  },
  area_relationships: {
    numeric: [
      { title: 'Tener 24 citas en pareja', unit: 'citas', target: 24 },
      { title: 'Hacer 12 planes con amigas', unit: 'planes', target: 12 },
      { title: 'Escribir 12 cartas', unit: 'cartas', target: 12 },
    ],
    milestone: [
      { title: 'Organizar un viaje con amigas', steps: ['Elegir fechas', 'Elegir destino y presupuesto', 'Reservar transporte y alojamiento', 'Hacer el viaje'] },
      { title: 'Organizar una escapada en pareja', steps: ['Elegir un fin de semana', 'Elegir destino', 'Reservar', 'Desconectar juntos'] },
      { title: 'Hacer un álbum del año', steps: ['Elegir las fotos', 'Diseñar el álbum', 'Imprimirlo', 'Regalarlo'] },
    ],
    habit: [
      { title: 'Llamar a mi familia', frequency: weekly(2) },
      { title: 'Cenar sin móvil', frequency: weekly(4) },
      { title: 'Hacer un plan en pareja', frequency: weekly(1) },
    ],
  },
  area_fun: {
    numeric: [
      { title: 'Conocer 6 sitios nuevos', unit: 'sitios', target: 6 },
      { title: 'Ver 30 películas', unit: 'películas', target: 30 },
      { title: 'Ir a 6 conciertos', unit: 'conciertos', target: 6 },
      { title: 'Probar 20 restaurantes', unit: 'restaurantes', target: 20 },
    ],
    milestone: [
      { title: 'Hacer el viaje de mis sueños', steps: ['Elegir destino', 'Calcular el presupuesto', 'Reservar los vuelos', 'Preparar la ruta', 'Hacer el viaje'] },
      { title: 'Empezar un hobby nuevo', steps: ['Hacer una lista de 5 ideas', 'Probar una clase', 'Conseguir el material', 'Terminar mi primer proyecto'] },
      { title: 'Celebrar mi cumpleaños a lo grande', steps: ['Decidir el plan', 'Hacer la lista de invitados', 'Reservar el sitio', 'Celebrarlo'] },
    ],
    habit: [
      { title: 'Tener una tarde para mí', frequency: weekly(1) },
      { title: 'Pasear sin prisa', frequency: weekly(3) },
      { title: 'Hacer algo creativo', frequency: weekly(2) },
    ],
  },
}

/** For areas that the user made. */
const ANY_AREA: Suggestions = {
  numeric: [
    { title: 'Dedicarle 100 horas', unit: 'horas', target: 100 },
    { title: 'Completar 50 sesiones', unit: 'sesiones', target: 50 },
    { title: 'Terminar 12 proyectos', unit: 'proyectos', target: 12 },
  ],
  milestone: [
    { title: 'Terminar un proyecto pendiente', steps: ['Decidir qué quiero conseguir', 'Dividirlo en partes', 'Hacer la primera parte', 'Llegar a la mitad', 'Terminarlo'] },
    { title: 'Aprender algo desde cero', steps: ['Elegir por dónde empezar', 'Hacer una primera clase', 'Practicar un mes', 'Enseñar lo que sé hacer'] },
  ],
  habit: [
    { title: 'Dedicarle 15 minutos', frequency: daily },
    { title: 'Avanzar un poco', frequency: weekly(3) },
    { title: 'Revisar cómo voy', frequency: weekly(1) },
  ],
}

const norm = (title: string) => title.trim().toLocaleLowerCase('es')

/** Ideas for this area and kind of goal, without those the user already has. */
export function goalSuggestions(areaId: string, kind: GoalKind, existing: readonly string[] = []): GoalSuggestion[] {
  const taken = new Set(existing.map(norm))
  const { [kind]: list } = BY_AREA[areaId] ?? ANY_AREA
  return list.filter((s) => !taken.has(norm(s.title))).map((s) => ({ kind, ...s }) as GoalSuggestion)
}
