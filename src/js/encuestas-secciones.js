// Secciones reales de cada formulario, en su orden. Las preguntas salen de la
// hoja; aqui solo se guarda a que seccion pertenece cada una. Si un formulario
// cambia, actualiza esta lista.
const ENCUESTAS_SECCIONES = {
  "pre-adopcion-perros": [
    {
      title: "Datos personales",
      questions: [
        "Dirección de correo electrónico",
        "Nombre",
        "Apellido(s)",
        "DNI",
        "Fecha de Nacimiento",
        "Telefono principal",
        "Domicilio",
        "Código Postal",
        "Pueblo o Ciudad",
        "Estado Civil",
        "Profesión / Estudios",
        "Otros contactos"
      ]
    },
    {
      title: "Cuestionario 1 - 5",
      questions: [
        "Tipo de Vivienda",
        "Nº de metros cuadrados",
        "¿Tiene terraza?",
        "Nº de metros cuadrados (terraza)",
        "En caso de que viva de alquiler ¿está de acuerdo con la entrada de un animal su casero?",
        "¿Tiene algún vecino que esté especialmente en contra de que habiten perros en las viviendas cercanas?"
      ]
    },
    {
      title: "Cuestionario 2 - 5",
      questions: [
        "¿Qué lugar de la vivienda estaría destinada el perro?",
        "¿A qué lugar tendría el acceso prohibido el perro?",
        "El perro convivirá con la familia dentro de la casa? En qué situaciones el perro tendría acceso a toda la vivienda",
        "¿En que lugar dormiría el perro?",
        "En el caso de que no dentro de la casa, describa como está preparada o acondicionada la zona donde dormirá",
        "¿Qué otras personas habitan en su casa?",
        "Nº de hijos",
        "¿Cómo son sus hijos?"
      ]
    },
    {
      title: "Cuestionario 3 - 5",
      questions: [
        "¿Trabaja actualmente?",
        "¿Estabilidad en el trabajo?",
        "Horario del trabajo",
        "¿De cuánto tiempo libre dispone al día/semana?",
        "¿A qué dedica su tiempo libre?",
        "¿Cuánto tiempo cree que podrá dedicarle a su mascota?",
        "¿Qué suele hacer en las vacaciones de verano?",
        "¿Qué mira usted a la hora de elegir a un perro?",
        "¿Qué necesidades cree que tiene un perro?",
        "¿Qué gastos cree que conlleva tener un perro?",
        "¿Qué precio medio piensa que tiene una consulta al veterinario?",
        "¿Qué alimentación cree que es la adecuada para un perro?"
      ]
    },
    {
      title: "Cuestionario 4 - 5",
      questions: [
        "¿Ha tenido alguna mala experiencia con un perro?",
        "¿Qué aspecto negativo de los perros le molesta más?",
        "¿Cuál es para usted la principal ventaja de tener un perro?",
        "El perro que adopte, ¿sería para usted o sería para un regalo?",
        "¿Sería para un adulto, para un niño, para una persona mayor, para una persona con discapacidad?",
        "¿Quién ha tomado la decisión de adoptar al animal?",
        "¿Comparten esta decisión el resto de miembros del hogar?",
        "¿Has tenido perro antes?¿De qué raza, tamaño...?¿Qué ocurrió? Si murieron, ¿de qué y con qué edad?",
        "¿Qué relación tuvo con ellos?",
        "En el caso de que hayan sido perro guardián/caza ¿Dónde dormía?",
        "¿Los compró o los adoptó? ¿Dónde?",
        "¿Tienes otros animales en casa? ¿Cuántos y de qué especie? En caso de que sean perros ¿De qué raza, sexo, tamaño y edades son? ¿Qué carácter tienen (dominantes, celosos...)? ¿Qué relación tiene con ellos? ¿Los compró o los adoptó? y ¿Dónde?"
      ]
    },
    {
      title: "Cuestionario 5 - 5",
      questions: [
        "¿Qué tipo de perro busca?",
        "¿Qué carácter desea que tenga el perro?",
        "¿Qué podría decirme de la raza del perro que quiere adoptar?",
        "¿Cachorro o adulto?",
        "Ventajas",
        "Inconvenientes",
        "¿Por qué se decide a adoptar a un animal?",
        "¿Con qué finalidad lo adopta?",
        "¿Qué espera de un perro?",
        "¿Cuánto tiempo pasaría el animal sólo en casa?",
        "¿Ha pensado qué hará con su perro por vacaciones?",
        "¿Por qué se decide por la vía de la adopción no opta por comprar al animal?",
        "¿Ha visitado un centro de animales abandonados alguna vez? ¿Es socio/a de alguna asociación? ¿Cuál?"
      ]
    },
    {
      title: "Valoración del cuestionario",
      questions: [
        "Por favor, díganos qué le ha parecido este cuestionario en general",
        "¿Alguna sugerencia al respecto?",
        "Por favor, díganos, si lo recuerda, a través de qué medio nos ha conocido"
      ]
    }
  ],

  "pre-adopcion-gatos": [
    {
      title: "Datos personales",
      questions: [
        "Dirección de correo electrónico",
        "Nombre",
        "Apellido(s)",
        "DNI",
        "Fecha de Nacimiento",
        "Telefono principal",
        "Correo",
        "Domicilio",
        "Código Postal",
        "Pueblo o Ciudad",
        "Estado Civil",
        "Profesión / Estudios",
        "Otros contactos"
      ]
    },
    {
      title: "Datos del gato a adoptar",
      questions: [
        "Nombre o descripción"
      ]
    },
    {
      title: "Cuestionario 1 - 4",
      questions: [
        "¿Cómo quieres que sea el gato?",
        "¿Cuántas personas viven en vuestra familia?",
        "¿Está toda la familia de acuerdo con su adopción?",
        "¿Hay niños pequeños en la familia o en el futuro ambiente del gato? ¿De qué edades?",
        "Si no tienes hijos ¿piensas tenerlos en el futuro? ¿Has pensado qué pasará con el animal cuando el bebé llegue a casa?",
        "¿Alguna mujer de la familia tiene intención de quedarse embarazada? ¿Sabéis lo que es la toxoplasmosis y como evitarla?",
        "¿Hay gente con alergias en casa?"
      ]
    },
    {
      title: "Cuestionario 2 - 4",
      questions: [
        "¿Habéis tenido gato con anterioridad?",
        "¿Hay otros animales en casa?¿De qué especie? ¿Están esterilizados? En caso de tener más gatos, ¿tienen las pruebas de leucemia y VIF hechas?",
        "Si antes has tenido animales y actualmente no los tienen. ¿Cuál ha sido la causa?",
        "¿Tus animales han sido atendidos por un veterinario y han sido vacunados anualmente, desparasitados regularmente..?",
        "¿Cuál?es el motivo por el que te decides a adoptar un animal",
        "¿Estás dispuesto a asumir la responsabilidad de curar, proteger y amar al gato adoptado para toda su vida?",
        "¿Tu vida personal, familiar y laboral es estable hasta el punto de poder incorporar un animal a tu vida?",
        "Si vives de alquiler ¿tienes permiso para tener animales?",
        "¿Tienes previsto cambiar de vivienda en un futuro próximo? ¿Qué harás con el gato en ese caso?",
        "¿Dónde vivirá el gato?"
      ]
    },
    {
      title: "Cuestionario 3 - 4",
      questions: [
        "¿Dispones de tiempo para dedicarle al animal?",
        "¿Qué harás si araña los muebles?",
        "¿Y si marca territorio?",
        "¿Dónde dormirá?",
        "¿Dónde pasará el animal vuestras vacaciones? ¿Ya lo habéis pensado? ¿Estás dispuesto a llevártelo de vacaciones como un miembro de la familia o dispones de un familiar o amigo de confianza que se haga cargo del animal mientras tú estás fuera? En caso contrario ¿dispones de una situación económica que te permita pagar una residencia felina?",
        "¿Sabes lo que cuesta una visita normal al veterinario?",
        "¿Cuánto es el máximo que gastarás por tu animal si está enfermo o necesita unos gastos más elevados de veterinario por causa de un accidente, etc..?",
        "¿Estás dispuesto a participar con gastos de castración, vacunas o análisis como cuota de adopción?",
        "¿Sabes cuál es la edad que puede llegar a alcanzar un gato?",
        "¿Sabes lo que es la desungulación? ¿Qué opinas de esta práctica?"
      ]
    },
    {
      title: "Cuestionario 4 - 4",
      questions: [
        "¿Te comprometes a aceptarlo esterilizado o esterilizarlo tú mismo antes de que tenga una camada para controlar la natalidad?",
        "¿Qué harás si ves que el gato no congenia con tu familia o no se adapta?",
        "¿Cuándo quieres tener el gato?",
        "Si por alguna causa desearas renunciar a tu vínculo de adopción para con el gato que te entrego ¿Te comprometes a entregarnos nuevamente?"
      ]
    }
  ],

  "pre-acogida": [
    {
      title: "Datos personales",
      questions: [
        "Dirección de correo electrónico",
        "Nombre",
        "Apellido(s)",
        "DNI",
        "Fecha de Nacimiento",
        "Telefono principal",
        "Domicilio",
        "Código Postal",
        "Pueblo o Ciudad",
        "Estado Civil",
        "Profesión / Estudios",
        "Otros contactos"
      ]
    },
    {
      title: "Datos del animal",
      questions: [
        "Nombre o descripción"
      ]
    },
    {
      title: "Vivienda",
      questions: [
        "Tipo de vivienda",
        "¿Cuántos metros cuadrados aproximados?",
        "¿Vivienda propia o de alquiler?",
        "En caso de que vivas de alquiler. ¿Tiene conocimiento el dueño/a de la vivienda de que vas a llevar un animal a casa? ¿Está de acuerdo con ello?",
        "¿Tienes algún vecino que esté especialmente en contra de que habiten animales en las viviendas cercanas?",
        "¿Existe la posibilidad de una mudanza próximamente?",
        "¿Qué lugar de la vivienda estaría destinada el animal?¿Habrá alguna habitación donde tenga prohibido entrar el animal?",
        "¿Dónde dormirá el animal?",
        "A menudo los animales pueden romper y ensuciar la casa o pertenencias hasta su completa adaptación. ¿Has pensado en ello y en qué harías si esto sucede?"
      ]
    },
    {
      title: "Familia",
      questions: [
        "¿Qué otras personas habitan en tu casa?",
        "¿Comparten la decisión de acoger todos?",
        "Si tienes hijos, ¿cuántos tienes y de qué edades?",
        "Queremos ofreceros el animal más acorde a vuestras características. ¿Cómo son tus hijos/as?",
        "¿Qué piensas de la convivencia de bebés con animales? ¿Crees que son compatibles?",
        "¿Hay alguna persona con alergias en tu familia?",
        "Si eres soltero/a y vives solo/a. ¿Qué harías si a tu pareja no le gusta el animal acogido?"
      ]
    },
    {
      title: "Ocupaciones / tiempo libre",
      questions: [
        "¿Trabajas actualmente?",
        "¿Estabilidad en el trabajo?",
        "¿Horario de trabajo?",
        "¿Qué harás con el animal cuando lleguen las vacaciones o vayas a ausentarte un fin de semana?",
        "¿A qué dedicas tu tiempo libre?",
        "¿Cuánto tiempo pasaría el animal solo en casa?"
      ]
    },
    {
      title: "Sobre la acogida",
      questions: [
        "¿Por qué te decides a acoger a un animal?",
        "¿Por cuánto tiempo podrás ser casa de acogida?",
        "¿Quién ha tomado la decisión de acoger al animal? ¿Comparte esta decisión el resto de la familia?",
        "¿Qué miras a la hora de elegir el animal?",
        "¿Qué carácter deseas que tenga el animal?",
        "¿Qué podrías decirnos de la raza de perro/gato que deseas acoger? ¿Por qué eliges esta raza?",
        "¿Cuántas veces y cuánto tiempo llevarás de paseo al animal?",
        "¿Por dónde pasearás al perro?",
        "¿Cuándo quieres tener al animal?",
        "¿Qué gastos cree que conlleva tener un animal de compañía?",
        "¿Qué alimentación crees que es la adecuada para el animal?",
        "¿Qué piensas de la esterilización?",
        "¿Has tenido alguna mala experiencia con un animal de compañía?",
        "¿Qué aspecto negativo de los animales te molesta más?",
        "¿Has tenido algún animal antes? En caso de que así sea, cuéntanos un poco sobre ellos",
        "¿Tienes actualmente otros animales en casa? En caso de que así sea, cuéntanos algo de ellos",
        "En el caso de tener que hacer un periodo de adaptación con otros animales, ¿dispones de una zona de la casa para que sea en exclusividad del animal acogido?"
      ]
    },
    {
      title: "Sobre comportamiento del animal",
      questions: [
        "¿Estás dispuesto a educarle desde cero e informar a la asociación del carácter, conductas y progresos del mismo?",
        "Ane una inadaptación o problema de comportamiento en el animal que adoptes, ¿Qué harás?",
        "Hacemos pre-seguimiento de acogida ¿estás dispuesto a recibir las posibles visitas para el proceso de adopción?",
        "¿Cuáles son los problemas de comportamiento animal que conoces que puedan darse en un perro o gato?",
        "¿Considerar que sólo es necesario acudir a un educador/a canino cuando existe un problema de comportamiento? O, por el contrario, ¿consideras que es mejor adelantarse a futuros problemas que puedan surgir y tener unas pautas claras sobre convivencia?",
        "¿Estarías dispuesto/a a comprometerte a llevar a cabo una terapia de educación canina de varias sesiones?",
        "Todos los animales necesitan estimulación física y mental ¿sabrías cómo dársela?"
      ]
    },
    {
      title: "Tratamientos veterinarios durante la acogida",
      questions: [
        "¿Te compromete a realizar o terminar este protocolo veterinario?",
        "Si durante este periodo el animal sufriese algún percance provocado por descuido, negligencia, o accidente estando bajo tu custodia, los gastos veterinarios derivados de ello correrían a tu cargo. ¿Estás dispuesto a hacerse cargo de estos?"
      ]
    }
  ]
};

if (typeof module !== 'undefined' && module.exports) module.exports = ENCUESTAS_SECCIONES;
