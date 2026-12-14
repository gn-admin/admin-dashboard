# Patrón de fichas

Base de conocimiento para que todas las fichas del panel se lean y se usen
igual. Animales y Voluntarios son la referencia ya validada. Este documento
fija la estructura, las clases compartidas y el orden de aplicación.

## Principios

1. **Una ficha, una tarea.** La cabecera identifica; el siguiente paso dice qué
   hacer; las pestañas separan el detalle sin mezclar contextos.
2. **Primero el estado, después los datos.** El usuario debe entender en cinco
   segundos quién es la entidad, en qué estado está y cuál es la acción útil.
3. **Pocas acciones visibles.** Una acción principal y, como máximo, dos
   secundarias. El resto va en «Más».
4. **Cada entidad conserva su lógica.** El patrón cambia la presentación, no
   las reglas de negocio ni los permisos.
5. **Móvil primero en la lectura.** En pantallas estrechas no hay tablas
   horizontales: los datos se apilan y las acciones ocupan el ancho.
6. **Sin estilos sueltos.** Usar las clases del patrón y los tokens del tema.
   Nada de `style="..."` para colores, márgenes o tipografías.

## Anatomía

```
Volver
┌─────────────────────────────────────────────────────────────┐
│ [media]  Título      [estado] [chips]        [acciones]     │
│          Contacto / meta                                    │
└─────────────────────────────────────────────────────────────┘
┌─────────────────────────────────────────────────────────────┐
│ Siguiente paso: qué falta, por qué importa y qué hacer      │
└─────────────────────────────────────────────────────────────┘
[ Resumen ] [ Documentos ] [ Actividad ]
┌───────────────────────────┐ ┌───────────────────────────────┐
│ Tarjeta de datos          │ │ Tarjeta de datos              │
└───────────────────────────┘ └───────────────────────────────┘
```

### 1. Cabecera

Usa `_fichaHeroHtml()`:

- `media`: foto, avatar o icono.
- `title`: nombre de la entidad.
- `badges`: estado y etiquetas importantes.
- `subtitle`: una línea de contexto (fecha, fase, relación).
- `contact`: email, teléfono, ubicación o enlace.
- `chips`: datos secundarios (tipo, área, capacidad).
- `actions`: salida de `_accionesFichaHtml()`.

Clases: `.ficha-hero`, `.ficha-hero-id`, `.ficha-hero-media`,
`.ficha-hero-copy`, `.ficha-hero-name`, `.ficha-hero-sub`,
`.ficha-hero-contact`, `.ficha-hero-chips`, `.ficha-head-actions`.

### 2. Siguiente paso

Usa `_fichaNextHtml()`:

- `tono`: `info`, `warn`, `ok`, `muted` o `danger`.
- `icono`: icono del sistema.
- `titulo`, `desc`, `meta`.
- `acciones`: una acción principal y, si hace falta, una secundaria.

Un solo bloque. No repetir el mismo aviso en banners de colores distintos.
Clases: `.ficha-next`, `.ficha-next--warn`, `.ficha-next--ok`,
`.ficha-next--muted`, `.ficha-next--danger`.

### 3. Pestañas

Dos o tres pestañas como máximo. Nombres cortos y orientados a la tarea:

- `Resumen`: identidad, estado y datos clave.
- `Documentos` o `Galería y documentos`: archivos.
- `Actividad` o `Historial`: cambios, citas, seguimientos y notas.

Usar `role="tablist"`, `role="tab"`, `aria-selected`, `aria-controls` y
`role="tabpanel"`. El helper `switchTab()` ya funciona en todas las fichas.

### 4. Tarjetas y datos

Usa `_fichaDatoHtml()` dentro de `.ficha-data`:

```html
<section class="ficha-card">
  <header class="ficha-card-head">
    <span class="ficha-card-icon">icono</span>
    <div><h3>Título</h3><p>Una línea de ayuda.</p></div>
  </header>
  <dl class="ficha-data">
    <div class="ficha-dato"><dt>Etiqueta</dt><dd>Valor</dd></div>
  </dl>
</section>
```

- Datos vacíos: no pintar la fila. Si toda la tarjeta queda vacía, no pintarla.
- En escritorio, dos columnas; en tablet y móvil, una.
- Las listas largas usan `.ficha-list` y `.ficha-row`; no tablas dentro de la
  ficha salvo que la entidad sea realmente tabular.
- Los formularios de edición abren en modal o en la misma página, pero no
  convierten la ficha en un formulario.

## Responsive

| Ancho | Regla |
| --- | --- |
| ≥ 1024 px | Cabecera en fila, datos en dos columnas, acciones a la derecha. |
| 768–1023 px | Una columna de tarjetas; acciones debajo de la identidad si no caben. |
| ≤ 767 px | Cabecera apilada, botones a ancho completo o dos columnas, tabs desplazables. |
| ≤ 420 px | Una acción por fila; texto de tabs sin icono si hace falta. |

Comprobar siempre `scrollWidth - clientWidth === 0`.

## Accesibilidad

- Un solo `h1` de página; el nombre de la ficha es `h2`.
- Botones con texto o `aria-label`; iconos decorativos con `aria-hidden`.
- Estado en texto, no solo por color.
- Contraste AA en badges, avisos y botones.
- Foco visible y orden de tabulación natural.
- No usar `title` como única explicación.

## entidades y bloques

| Bloque | Entidades | Estado |
| --- | --- | --- |
| Referencia | Animales, Voluntarios | Validado |
| 1 | Familias de acogida, Socios | Aplicado y verificado |
| 2 | Acogidas, Adopciones | Aplicado y verificado |
| 3 | Encuestas, Solicitudes de voluntariado | Aplicado y verificado |
| 4 | Eventos, Grupos | Aplicado y verificado |
| 5 | Apadrinamientos, Donaciones, Almacén | Revisado: sin ficha propia |

Cada bloque se prueba a 1440, 820 y 390 px, se corrige y se sube a git antes
de empezar el siguiente. Las entidades sin ficha propia se revisan para decidir
si necesitan una o si su modal actual es suficiente.

### Bloque 1 · Familias de acogida y Socios

- Se estrena la cabecera `ficha-hero`, el bloque `ficha-next`, las pestañas
  `ficha-tab` y las tarjetas `ficha-card`.
- Familia: capacidad, plazas libres, casos activos y animales en acogida. El
  siguiente paso cambia entre disponible, sin plazas y con acogida activa.
- Socio: estado, cuota, carnet y apadrinamientos. El siguiente paso cambia
  entre solicitud pendiente, cuota pendiente, activo o ficha histórica.
- Las acciones peligrosas (baja, rechazo, eliminación) viven en «Más».
- Verificado a 1440, 820 y 390 px con datos simulados de cada estado. Sin
  desbordamiento horizontal ni errores de consola. `npm test`: 240/240.

### Bloque 2 · Acogidas y Adopciones

- Acogida: cabecera con animal y familia, siguiente paso según contrato, entrega, seguimiento o cierre, y pestañas Resumen/Seguimientos/Datos. El contrato y el animal siguen accesibles desde «Más».
- Adopción: cabecera con animal y adoptante, siguiente paso tomado de `_faseGuia` y las fases fuera de las pestañas, en una tarjeta con el stepper siempre visible. Pestañas Resumen/Actividad: el resumen junta el proceso (contrato, entrega y prueba) y los datos del caso. El historial, los seguimientos y las notas viven en Actividad.
- El stepper pasa a rejilla en tablet y móvil para no obligar a desplazamiento horizontal; en escritorio conserva la fila.
- Las acciones peligrosas (anular, devolver, cerrar) están en «Más» o en el siguiente paso con confirmación. Las pestañas conservan la sección al repintar la ficha.
- Verificado a 1440, 820 y 390 px con casos simulados de acogida pendiente, con contrato, activa y finalizada, y de adopción abierta y cerrada. 0 px de desbordamiento y sin errores de consola. `npm test`: 240/240.

### Bloque 3 · Encuestas y Solicitudes de voluntariado

- Encuesta: la respuesta es la entidad. Cabecera con la persona, el cuestionario y la fecha; siguiente paso según estado (empezar revisión, aprobar, asignar animal, ver caso, restaurar o consultar); pestañas Datos personales, Cuestionarios y Notas (las candidaturas viven en Datos personales, con una explicación de qué son). Las respuestas se agrupan en tarjetas de dos columnas y los campos obligatorios sin rellenar se marcan en ámbar.
- La lista negra y el caso abierto mandan sobre las acciones: no se ofrece aprobar o descartar si hay un caso en curso. La asignación y la restauración conservan sus confirmaciones.
- Solicitud de voluntariado: cabecera con contacto, siguiente paso para aprobar y generar el enlace de formación, y pestañas Solicitud y Notas. El descarte queda en «Más».
- Verificado a 1440, 820 y 390 px con una solicitud pendiente real, otra en proceso y respuestas simuladas aprobadas, descartadas y sin candidatura. 0 px de desbordamiento, pestañas correctas y sin errores de consola. `npm test`: 240/240. `CACHE_NAME`: v838.

### Bloque 4 · Eventos y Grupos

- Grupo: deja de ser un modal y pasa a ficha con collage, siguiente paso según disponibilidad, y pestañas Resumen/Miembros. Editar y añadir animal viven en «Más» o en el siguiente paso; cada miembro se abre en su propia ficha.
- Evento: cabecera con estado de convocatoria y publicación, siguiente paso según abierta, completa, cerrada o retirada, y pestañas Resumen/Asistencia/Cierre. La asistencia conserva la tabla, que se apila como tarjetas en tablet y móvil; el cierre y el resumen por sesión quedan en Cierre.
- Se corrige la regla móvil de Animales que mostraba todos los paneles a la vez: la ficha de grupo conserva sus pestañas.
- Verificado a 1440, 820 y 390 px con un grupo real de gatos y un evento real abierto con asistencias. 0 px de desbordamiento, pestañas correctas y sin errores de consola. `npm test`: 240/240. `CACHE_NAME`: v839.

### Bloque 5 · Apadrinamientos, Donaciones y Almacén

- Los apadrinamientos se gestionan desde la ficha del animal y la del socio; no hay un listado que abra una ficha propia. El alta, la baja y el historial ya viven en esas fichas de referencia.
- Las donaciones son registros simples (fecha, importe, donante y tipo) con alta y edición en modal. Una ficha no aportaría más que el modal actual.
- El almacén es un inventario de artículos con cantidad y mínimo; se edita en modal y se ajusta desde el listado. No necesita ficha.
- Se revisaron las tres pantallas y se decidió no crear fichas vacías solo por completar el patrón. La base de conocimiento queda cerrada para las entidades que sí tienen ficha.

## Peculiaridades por entidad

- **Familia de acogida:** capacidad y disponibilidad mandan. El siguiente paso
  es revisar sus casos o liberar plazas; los animales acogidos se abren desde
  la ficha del animal.
- **Socio:** estado de membresía y cuota. La actividad son los apadrinamientos;
  el carnet es una acción secundaria.
- **Acogida:** el caso manda sobre la familia. El siguiente paso es contrato,
  entrega, seguimiento o cierre.
- **Adopción:** proceso por fases. El siguiente paso ya existe en `_faseGuia`;
  se integra en el mismo bloque visual.
- **Encuesta:** la respuesta es la entidad. Priorizar decisión (aprobar,
  descartar, asignar) y separar respuestas, candidaturas y notas. Las
  respuestas largas se reparten en tarjetas para no crear una columna infinita.
- **Solicitud de voluntariado:** misma estructura que encuesta, con el alta
  como acción principal. Solo ofrece aprobar mientras la solicitud está abierta;
  las notas internas viven en su propia pestaña.
- **Apadrinamiento:** no tiene ficha de listado; se gestiona desde el animal y
  el socio. No duplicar su historial en una ficha nueva.
- **Donación y almacén:** registros simples de edición modal; no necesitan ficha.
- **Evento:** la convocatoria y la asistencia. La tabla de asistencia se apila
  en tablet y móvil; el cierre y el resumen por sesión no compiten con el resumen.
- **Grupo:** es una ficha auxiliar de varios animales; muestra el collage, los
  miembros y la edición sin competir con la ficha del animal. En móvil no hereda
  la vista de bloques de la ficha de animal: mantiene sus pestañas.

## Lista de comprobación

- [ ] La entidad se identifica sin abrir pestañas.
- [ ] Hay un siguiente paso claro o un estado final explicado.
- [ ] Las acciones peligrosas están en «Más» y piden confirmación.
- [ ] Las pestañas no esconden la acción principal.
- [ ] No hay desbordamiento horizontal a 1440, 820 ni 390 px.
- [ ] Al volver de la ficha, el listado se repinta y el filtro activo sigue funcionando.
- [ ] Las filas filtradas siguen en el DOM para que cambiar la búsqueda pueda mostrarlas.
- [ ] Los datos vacíos no dejan huecos ni filas con «—».
- [ ] Los estados de carga, vacío y error tienen texto.
- [ ] `node --check`, `git diff --check` y `npm test` pasan.
- [ ] `CACHE_NAME` sube si se tocó JavaScript o CSS.
