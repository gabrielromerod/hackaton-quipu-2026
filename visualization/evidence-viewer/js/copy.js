// Spanish explanations for each experiment in metrics.json. Numbers come from the file; wording lives here.
import { nf, pct } from "./lib.js";

const range = (e) => `${nf(e.null.low)}–${nf(e.null.high)}`;
const around = (e) => `${nf(e.null.mean, 1)} (rango ${range(e)})`;

export const COPY = {
  pair_huanuco: {
    name: "Pares de grupos con la proporción de Huánuco",
    question: "¿Hay dos grupos vecinos que reparten su total como el modelo (cerca de 53 % y 58 %)?",
    result: (e) =>
      `${nf(e.observed)} ventanas coinciden en ${nf(e.records)} quipus. Al mezclar los valores, el azar da ${around(e)}.`,
    why: {
      partial:
        "Supera al azar, pero un control con cualquier reparto parejo (50 %) lo supera todavía más. La regla detecta equilibrio en general, no algo propio de Huánuco.",
      works: "Supera al azar y ningún control parecido lo iguala.",
      fails: "No supera lo que daría el azar.",
    },
  },
  balance_50: {
    name: "Control: reparto parejo (50 %)",
    question: "Misma búsqueda, pero con una banda del mismo ancho centrada en 50 %.",
    result: (e) => `${nf(e.observed)} ventanas en ${nf(e.records)} quipus; el azar da ${around(e)}.`,
    why: { default: "Es un placebo. Si saca más coincidencias que la regla de Huánuco, esa regla no es específica." },
  },
  asymmetric_70: {
    name: "Control: reparto 70 / 30",
    question: "Misma búsqueda con una banda centrada en 70 %, un reparto que el modelo no propone.",
    result: (e) => `${nf(e.observed)} ventanas; el azar da ${around(e)}.`,
    why: {
      default:
        "No supera al azar, como debe pasar con un control negativo. Esto indica que la prueba no inventa coincidencias.",
    },
  },
  full_template: {
    name: "Plantilla completa de Huánuco (6 sumas)",
    question: "¿Algún quipu repite el esquema entero: dos grupos de cuatro cuerdas y dos cierres?",
    result: (e) =>
      `${nf(e.observed)} coincidencias. Solo ${nf(e.windows_with_all_values)} ventanas en ${nf(e.records_with_all_values)} quipus tienen todos los valores necesarios.`,
    why: {
      not_evaluable:
        "Casi no hay datos completos, así que no se puede afirmar ni descartar. Es una limitación del corpus, no un resultado.",
      default: "Sin coincidencias.",
    },
  },
  color_groups: {
    name: "El color acompaña a los grupos",
    question: "¿Las cuerdas vecinas repiten el color más dentro de un grupo que al cruzar el límite entre grupos?",
    result: (e) =>
      `Mismo color en ${pct(e.within_group.same / e.within_group.pairs)} de los pares dentro de un grupo y ${pct(e.across_boundary.same / e.across_boundary.pairs)} al cruzar el límite. Diferencia de ${nf(e.observed * 100, 1)} puntos; el azar da ${nf(e.null.mean * 100, 1)}.`,
    why: {
      works:
        "Los grupos que registraron los autores coinciden con cambios de color. Sirve para segmentar un quipu y para explicar visualmente por qué se agrupan las cuerdas.",
      default: "No supera al azar.",
    },
  },
  santa_fourth_position: {
    name: "Santa: el valor mayor en la cuarta cuerda",
    question: "En series de seis cuerdas separadas por color, ¿el valor más grande cae en la cuarta?",
    result: (e) =>
      `${nf(e.observed)} de ${nf(e.series_in_santa)} series en Santa; fuera de Santa, ${nf(e.elsewhere_at_fourth)} de ${nf(e.series_elsewhere)}. Al reordenar, el azar da ${around(e)}.`,
    why: {
      works: "El patrón existe y el color ayuda a encontrarlo. Qué significa la cuarta posición sigue abierto.",
      default: "No supera al azar.",
    },
  },
  huanuco_extractor_order: {
    name: "Secuencia 2 : 1 : 2 : 1 de los extractores (Huánuco)",
    question: "¿Hay cuatro cuerdas seguidas dentro de un grupo con valores proporcionales a 120, 60, 120, 60?",
    result: (e) => `${nf(e.observed)} ventanas; el azar da ${around(e)}.`,
    why: {
      fails: "No supera al azar. Una secuencia corta como esta puede aparecer sin ninguna estructura histórica detrás.",
      default: "Supera al azar.",
    },
  },
  rank_synthetic: {
    name: "Ranking de candidatos (prueba sintética)",
    question:
      "Si se esconde una ventana parecida al modelo entre quipus reales, ¿el puntaje combinado la pone primera?",
    result: (e) =>
      `En ${nf(e.trials)} intentos de prueba, la ventana queda primera ${nf(e.top_1.blended)} veces con el puntaje combinado y ${nf(e.top_1.numeric_only)} con solo los números. Entre las cinco primeras: ${nf(e.top_5.blended)} y ${nf(e.top_5.numeric_only)}.`,
    why: {
      partial:
        "Combinar estructura, número y color encuentra mucho mejor que los números solos. Pero la ventana escondida sale del propio corpus: mide qué tan bien busca el método, no si un quipu real se parece al modelo.",
      default: "",
    },
  },
  segmentation: {
    name: "Detección automática de límites entre grupos",
    question: "¿Se pueden predecir los límites de grupo que registraron los autores sin conocerlos?",
    result: (e) =>
      `En ${nf(e.test_records)} quipus de prueba, el mejor modelo logra F1 ${nf(e.joint_f1, 2)} (precisión ${pct(e.joint_precision, 0)}, recuperación ${pct(e.joint_recall, 0)}). Solo con color: ${nf(e.color_f1, 2)}. Un límite al azar acertaría ${pct(e.base_rate, 0)}.`,
    why: {
      partial:
        "Acierta más del doble que el azar, pero no mejora de forma clara al uso del color solo: la diferencia incluye el cero. Sirve como ayuda, no como reemplazo del registro de los autores.",
      works: "Mejora al uso del color solo de forma clara.",
      default: "",
    },
  },
  closing_echo: {
    name: "Eco de cierre: las dos últimas cuerdas repiten los colores del inicio",
    question: "Como en QU1001, ¿termina el quipu con dos cuerdas sueltas que repiten los colores de las dos primeras?",
    result: (e) =>
      `${nf(e.observed)} coincidencias. Solo ${nf(e.shape_present)} de ${nf(e.records_total)} quipus tienen esa forma; el azar da ${around(e)}.`,
    why: {
      fails:
        "Ningún quipu lo cumple. La prueba tiene poca potencia porque casi ninguno tiene esa forma; un cierre distinto no se detecta.",
      default: "Hay coincidencias.",
    },
  },
  incahuasi_pairs: {
    name: "Incahuasi: ¿encuentra pares ya publicados?",
    question:
      "Tres pares de quipus que los especialistas ya relacionaron. ¿Quedan primeros al buscar por similitud de números?",
    result: (e) =>
      `${e.pairs.map((p) => `${p.records.join(" y ")}: puesto ${p.numeric_ranks.join(" y ")} por números, ${p.color_ranks.join(" y ")} por color`).join("; ")}.`,
    why: {
      works:
        "La búsqueda por números recupera las relaciones documentadas; el color solo no alcanza. Es la prueba positiva de que el método encuentra algo real, aunque son solo tres pares de un archivo.",
      default: "Solo parte de los pares queda primero.",
    },
  },
  color_retrieval: {
    name: "Recuperar por color quipus con coincidencia",
    question: "¿Ordenar los quipus por color pone arriba los que tienen coincidencia de pares?",
    result: (e) =>
      `De los 20 primeros, ${pct(e.precision_at_20.color_unigrams, 0)} aciertan con colores sueltos y ${pct(e.precision_at_20.ordered_colors, 0)} si se respeta el orden. Sin ordenar nada, acertaría ${pct(e.prevalence, 0)}.`,
    why: {
      partial:
        "El orden de los colores mejora, pero la etiqueta es la propia regla numérica, así que esto mide una búsqueda y no un significado histórico.",
      default: "",
    },
  },
};

export function whyText(experiment) {
  const entry = COPY[experiment.id];
  if (!entry) return "";
  return entry.why[experiment.verdict] ?? entry.why.default ?? "";
}
