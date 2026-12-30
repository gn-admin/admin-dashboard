# 2026-12-30 — Finales felices: el gestor cuenta también los animales adoptados publicados

- **Diagnóstico (solo lectura en producción):**
  - La galería pública `https://www.gruponebak.net/historias/finales-felices/` pinta 5 fichas: Beltza (gato), Napoleón, Rocky, Max y Sasha. Salen de `data/publicaciones.json`, donde esas fichas son publicaciones de tipo `animal` con categoría `Adoptados`; no hay ninguna publicación de tipo `final_feliz` (el canal devuelve 0 en `finales-felices-publicos` y `web-resumen`).
  - El canal público normaliza la categoría de cada animal con su estado: si está adoptado pasa a `Adoptados` (así ocurre con Sasha, Beltza gato, Rocky gato y Napoleón). Max tiene `estado_publico: en_adopcion` pero categoría guardada `Adoptados`. La web pública clasifica como final feliz cualquier publicación con tipo `final_feliz` o categoría que contenga «adoptad».
  - El gestor (`web.js`) solo contaba y listaba publicaciones de tipo `final_feliz` en la pestaña «Finales felices», por eso mostraba 0. Sasha, además, salía como «Publicado» en Animales porque su ficha web está publicada (su categoría en la hoja aún es «Gatos en adopción», aunque el canal la publica como `Adoptados`).
- **Qué cambia en el gestor:**
  - `esAnimalFinalFeliz(a)` y `animalesFinalFelizPublicados()` detectan los animales publicados que la web pinta en la galería (estado público `adoptado` o categoría `Adoptados`).
  - La pestaña «Finales felices» suma esos animales al contador y los lista en una tabla propia «Animales adoptados publicados en la web», con enlace a Editar en Animales y Ver ficha. Avisa cuando la categoría `Adoptados` no coincide con el estado del animal (caso de Max).
  - En Animales, el estado web de un animal adoptado publicado indica «· aparece en Finales felices» para que se entienda por qué está publicado y sale en la galería.
- **Archivos:** `src/js/web.js`, `src/css/styles.css`, `src/sw.js` (`gn-encuestas-v1122` → `gn-encuestas-v1123`), 10 tests de versión de caché, `tests/publicaciones-gestor.test.js`, `memory.md`.
- **¿Necesita tests?:** Sí.
- **Tests preparados:** `tests/publicaciones-gestor.test.js`: detección de animales final feliz (adoptado u oculto, y `Adoptados` con estado distinto), contador de la pestaña con editoriales + animales y render de la tabla con enlace a Animales y aviso de estado.
- **No comprobado:** no se abrió el gestor en el navegador; no se tocó `../main` (la regla de este repo lo impide), así que la web pública sigue usando la misma regla de categoría. Pendiente para el equipo de `main`: decidir si la galería debe leer solo `final_feliz` o mantener la clasificación por categoría `Adoptados`. Tampoco se cambió el dato de Max ni la categoría guardada de Sasha en la hoja.
- **Caché:** `gn-encuestas-v1122` → `gn-encuestas-v1123`.
