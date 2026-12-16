import { ERROR_MESSAGES, type ActionError, type ErrorCode } from "@/core/result";

/** Explicación de un error para la persona: qué pasó, por qué y qué puede hacer. Nunca trazas técnicas. */
export type ErrorExplanation = {
  title: string;
  /** Qué pasó (el mensaje concreto de la acción). */
  message: string;
  /** Por qué pasó, en palabras simples. */
  why: string;
  /** Qué puede hacer la persona. */
  todo: string[];
  /** Errores de campos concretos, para resumirlos. */
  details: string[];
  tone: "error" | "aviso";
};

type Help = { title: string; why: string; todo: string[]; tone?: "aviso" };

const HELP: Record<ErrorCode, Help> = {
  VALIDACION: {
    title: "Revisa los datos",
    why: "Algún dato está vacío, tiene un formato que no reconocemos o está fuera del rango permitido. Lo revisamos antes de guardar para que tu información quede bien.",
    todo: ["Corrige los campos marcados en rojo.", "Vuelve a intentarlo."],
    tone: "aviso",
  },
  NO_AUTENTICADO: {
    title: "Tu sesión terminó",
    why: "Por seguridad, la sesión se cierra después de un tiempo sin uso o si entraste desde otro lugar.",
    todo: ["Inicia sesión de nuevo; tus datos siguen guardados."],
  },
  PROHIBIDO: {
    title: "No tienes permiso",
    why: "Esta acción la puede hacer solo otra persona del hogar (por ejemplo, la dueña del hogar o la tutora de un integrante).",
    todo: ["Pídele a esa persona que lo haga.", "Si crees que es un error, contacta al administrador."],
  },
  CUENTA_INACTIVA: {
    title: "Cuenta desactivada",
    why: "El administrador desactivó esta cuenta, así que no puede entrar ni hacer cambios.",
    todo: ["Contacta al administrador para reactivarla."],
  },
  PERFIL_INCOMPLETO: {
    title: "Falta completar tu perfil",
    why: "Para armar un menú necesitamos tu presupuesto y cuántas personas comen en casa.",
    todo: ["Ve a Perfil y completa esos datos.", "Regresa y vuelve a intentarlo."],
    tone: "aviso",
  },
  SIN_DETECCION: {
    title: "No reconocimos productos",
    why: "La foto estaba borrosa, oscura o los productos no se veían completos, así que la IA no pudo identificarlos con seguridad.",
    todo: ["Toma otra foto con buena luz y más de cerca.", "O agrega los productos a mano."],
    tone: "aviso",
  },
  PRESUPUESTO_INSUFICIENTE: {
    title: "El presupuesto no alcanza",
    why: "Con el presupuesto actual no se pueden cubrir los 15 días de comidas para todas las personas del hogar.",
    todo: ["Sube el presupuesto en Perfil.", "O reduce el número de personas o de días."],
    tone: "aviso",
  },
  EXCEDE_PRESUPUESTO: {
    title: "Te pasarías del presupuesto",
    why: "Este cambio haría que la lista de compras cueste más de lo que tienes planeado gastar.",
    todo: ["Elige otra opción más económica.", "O ajusta tu presupuesto en Perfil."],
    tone: "aviso",
  },
  IA_RESTRICCION: {
    title: "No logramos respetar tus restricciones",
    why: "La IA propuso platillos que no cumplían alguna alergia, restricción o padecimiento del hogar, así que los descartamos por tu seguridad.",
    todo: ["Intenta de nuevo; cada intento es distinto.", "Si se repite, revisa que las restricciones no sean contradictorias."],
  },
  IA_RESPUESTA_INVALIDA: {
    title: "La IA respondió incompleto",
    why: "El servicio de IA devolvió una respuesta cortada o con datos faltantes, y preferimos no guardarla.",
    todo: ["Intenta de nuevo en un momento."],
  },
  CUOTA_AGOTADA: {
    title: "Se acabó el uso gratuito de IA",
    why: "El servicio gratuito de IA tiene un límite total de uso por minuto y por día, y ya se alcanzó.",
    todo: ["Espera unos minutos o intenta más tarde."],
    tone: "aviso",
  },
  LIMITE_DIARIO: {
    title: "Llegaste al límite de hoy",
    why: "Cada cuenta tiene un número de usos de IA al día para que el servicio alcance para todos.",
    todo: ["Vuelve mañana: el límite se reinicia cada día."],
    tone: "aviso",
  },
  IA_NO_DISPONIBLE: {
    title: "La IA no responde",
    why: "El servicio de IA no contestó a tiempo: puede estar saturado o tu conexión a internet está fallando.",
    todo: ["Revisa tu conexión.", "Intenta de nuevo en unos minutos."],
  },
  PRIVACIDAD_IA: {
    title: "Lo detuvimos por tu privacidad",
    why: "La solicitud incluía datos personales (como un nombre) y no los enviamos a la IA.",
    todo: ["Quita los nombres o datos personales del texto.", "Vuelve a intentarlo."],
    tone: "aviso",
  },
  NO_ENCONTRADO: {
    title: "No lo encontramos",
    why: "Ese elemento ya no existe: pudo borrarse desde otra pantalla o desde otra cuenta del hogar.",
    todo: ["Recarga la página para ver la información actual."],
  },
  ERROR_INESPERADO: {
    title: "Algo salió mal",
    why: "Ocurrió un problema que no esperábamos, casi siempre por la conexión o porque el servidor no respondió. No se perdió lo que ya tenías guardado.",
    todo: ["Revisa tu conexión a internet.", "Intenta de nuevo.", "Si se repite, recarga la página."],
  },
};

const CODE_BY_MESSAGE = new Map<string, ErrorCode>(
  (Object.entries(ERROR_MESSAGES) as [ErrorCode, string][]).map(([code, message]) => [message, code]),
);

/** Explicación de un error de acción, o de un mensaje suelto (se reconoce si es uno de los mensajes estándar). */
export function explainError(error: ActionError | string): ErrorExplanation {
  const code: ErrorCode =
    typeof error === "string" ? (CODE_BY_MESSAGE.get(error) ?? "ERROR_INESPERADO") : error.code;
  const message = typeof error === "string" ? error : error.message;
  const help = HELP[code];
  const details =
    typeof error === "string" || !error.fieldErrors
      ? []
      : [...new Set(Object.values(error.fieldErrors).flatMap((messages) => messages ?? []))];
  return {
    title: help.title,
    // El mensaje estándar de validación repite el título: no se muestra dos veces.
    message: message === help.title || (code === "VALIDACION" && message === ERROR_MESSAGES.VALIDACION) ? "" : message,
    why: help.why,
    todo: help.todo,
    details,
    tone: help.tone ?? "error",
  };
}
