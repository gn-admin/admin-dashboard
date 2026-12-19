// Campos obligatorios de cada encuesta. Las preguntas salen de las cabeceras
// de la hoja; aqui solo se guarda que campos son obligatorios. Si un formulario
// cambia, actualiza esta lista.
const ENCUESTAS_OBLIGATORIAS = {
  "pre-adopcion-perros": [
    "Nombre",
    "Apellido(s)",
    "DNI",
    "Fecha de Nacimiento",
    "Telefono principal",
    "Estado Civil",
    "Profesión / Estudios",
    "Tipo de Vivienda"
  ],
  "pre-adopcion-gatos": [
    "Nombre",
    "Apellido(s)",
    "DNI",
    "Fecha de Nacimiento",
    "Telefono principal",
    "Correo",
    "Estado Civil",
    "Profesión / Estudios",
    "¿Está toda la familia de acuerdo con su adopción?",
    "¿Estás dispuesto a asumir la responsabilidad de curar, proteger y amar al gato adoptado para toda su vida?",
    "¿Dónde vivirá el gato?",
    "¿Dispones de tiempo para dedicarle al animal?",
    "¿Qué harás si araña los muebles?",
    "¿Y si marca territorio?",
    "¿Dónde dormirá?",
    "¿Dónde pasará el animal vuestras vacaciones? ¿Ya lo habéis pensado? ¿Estás dispuesto a llevártelo de vacaciones como un miembro de la familia o dispones de un familiar o amigo de confianza que se haga cargo del animal mientras tú estás fuera? En caso contrario ¿dispones de una situación económica que te permita pagar una residencia felina?",
    "¿Estás dispuesto a participar con gastos de castración, vacunas o análisis como cuota de adopción?",
    "¿Te comprometes a aceptarlo esterilizado o esterilizarlo tú mismo antes de que tenga una camada para controlar la natalidad?",
    "¿Qué harás si ves que el gato no congenia con tu familia o no se adapta?",
    "Si por alguna causa desearas renunciar a tu vínculo de adopción para con el gato que te entrego ¿Te comprometes a entregarnos nuevamente?"
  ],
  "pre-acogida": [
    "Nombre",
    "Apellido(s)",
    "DNI",
    "Fecha de Nacimiento",
    "Telefono principal",
    "Estado Civil",
    "Profesión / Estudios",
    "Tipo de vivienda",
    "¿Cuántos metros cuadrados aproximados?",
    "¿Vivienda propia o de alquiler?",
    "¿Qué otras personas habitan en tu casa?",
    "¿Comparten la decisión de acoger todos?",
    "¿Trabajas actualmente?",
    "¿Qué harás con el animal cuando lleguen las vacaciones o vayas a ausentarte un fin de semana?",
    "¿Cuánto tiempo pasaría el animal solo en casa?",
    "¿Por qué te decides a acoger a un animal?",
    "¿Por cuánto tiempo podrás ser casa de acogida?",
    "¿Qué miras a la hora de elegir el animal?",
    "¿Qué carácter deseas que tenga el animal?",
    "¿Por dónde pasearás al perro?",
    "¿Cuándo quieres tener al animal?",
    "¿Qué piensas de la esterilización?",
    "¿Estás dispuesto a educarle desde cero e informar a la protectora del carácter, conductas y progresos del mismo?",
    "Ane una inadaptación o problema de comportamiento en el animal que adoptes, ¿Qué harás?",
    "¿Te compromete a realizar o terminar este protocolo veterinario?"
  ]
};

if (typeof module !== 'undefined' && module.exports) module.exports = ENCUESTAS_OBLIGATORIAS;
