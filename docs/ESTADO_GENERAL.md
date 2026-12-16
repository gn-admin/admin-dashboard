# Estado general y plan — admin-dashboard

> **Documento único para continuar desde cualquier ordenador.**
> Última actualización: 2026-12-16 · Rama: `main` · Caché desplegada: `gn-encuestas-v941` · Caché local pendiente de commit: `gn-encuestas-v944`
>
> Este documento unifica los planes de `docs/`. Los documentos enlazados quedan como **detalle/evidencia**.

## Cómo leer este documento

- ✅ Hecho / desplegado o verificado
- 🟡 Hecho en local o parcialmente hecho
- ⏳ Pendiente
- ⚠️ Requiere acción manual, decisión o ventana controlada

## Resumen ejecutivo

| Área | Estado | Qué falta |
|---|---|---|
| UI/UX (plan 2026-12-15) | ✅ Completado (Fases 0–5) | Nada del plan UI/UX; solo backlog B3/B4 aparte. |
| Publicaciones (P0–P5 + P7 funcional) | 🟡 Implementado y probado con ZZ TEST | Revisión móvil/accesibilidad + `auditar:ui` de P7, y P6 entrega externa a `main`. |
| Backlog avisos push B1/B2/B5 | 🟡 Hecho/desplegado | Verificación manual de B5 en Android/Chrome real. |
| Backlog UI/UX B3/B4 | ⏳ Pendiente | B3 búsqueda global/atajos; B4 cupo bajo/cierre y aprobación/rechazo voluntariado. |

## Fases de ejecución (lo que falta)

Objetivo: cerrar lo pendiente con el menor riesgo, sin tocar datos reales y sin tocar `C:\Users\JonEg\Documents\proyectos\main` desde este repo.

### Fase A — Cierre técnico de publicaciones (frontend, este repo)

**Estado:** ⏳ pendiente  
**Qué incluye:** P7 revisión móvil/accesibilidad de publicaciones + `npm run auditar:ui`.

Pasos:
1. Preparar entorno local: `.env` con `PROD_URL`/credenciales de prueba necesarias (`GN_TUT_*`) y panel servido (`npm run dev` o URL publicada).
2. Revisar en escritorio/tablet/móvil las pantallas de publicaciones: Animales/Fichas, Animales/Grupos, Eventos, Recuerdos, Finales felices y el visor público (`publico.html` / páginas generadas).
3. Comprobar casos clave: evento con fecha/sesiones/ubicación, recuerdo con portada opcional, final feliz sin ficha/slug/enlace (solo galería), estados borrador/oculto/retirado.
4. Ejecutar `npm run auditar:ui` (solo lectura). Si hay fallo, corregir, subir `CACHE_NAME` si se toca JS/CSS, pasar tests versionados y volver a auditar.
5. Si se necesita evidencia con datos, usar solo `ZZ TEST <TS>` y limpiar al terminar.
6. Criterio de cierre: auditoría UI en verde, sin errores de consola, sin desbordes en 1440/390, y revisión móvil/accesibilidad OK.

### Fase B — Entrega externa de la web pública (coordinación, fuera de este repo)

**Estado:** ⏳ pendiente  
**Qué incluye:** P6 handoff para `main`.

Pasos:
1. No modificar `C:\Users\JonEg\Documents\proyectos\main` desde aquí.
2. Entregar a quien mantenga `main` la sección **E. Entrega externa web main** de este documento (contrato de `type`, endpoints y reglas).
3. Pedir confirmación de que `main` usa `type` explícito y no infiere por título/categoría.
4. Validar en la web pública: eventos/listado, recuerdos/listado+ficha `/historias/<slug>`, finales felices solo galería (sin ficha/enlace/«Me gusta»), y que no se pidan `publicacion?slug=` para final feliz.
5. Criterio de cierre: web externa consume el canal nuevo sin regresiones y sin tocar animales/voluntariado.

### Fase C — Verificación manual de notificación (dispositivo real)

**Estado:** ⚠️ pendiente manual  
**Qué incluye:** B5 botón «Abrir» en notificación.

Pasos:
1. Usar un Android/Chrome real con una suscripción push activa del panel.
2. Disparar una notificación de prueba (flujo ya existente / plantilla de prueba) desde entorno autorizado.
3. Comprobar que aparece la acción «Abrir» y que abre la URL prevista.
4. Criterio de cierre: confirmación manual registrada en este documento/memory.

### Fase D — Backlog de producto (requiere diseño antes de código)

**Estado:** ⏳ pendiente  
**Qué incluye:** B3 y B4.

#### D1. B3 — Búsqueda global y atajos de teclado
1. Definir alcance: qué entidades busca (animales, personas, solicitudes, publicaciones, etc.) y desde dónde.
2. Diseñar índice local en memoria (sin nuevas llamadas costosas por pulsación).
3. Implementar UI de búsqueda + navegación por teclado + atajos.
4. Añadir tests de rendimiento/filtrado y auditoría local.
5. Criterio de cierre: búsqueda útil, rápida, accesible y sin romper router/foco.

#### D2. B4 — Cupo bajo/evento cerrado y aprobación/rechazo de voluntariado
1. Definir reglas de negocio: qué es “cupo bajo”, quién recibe aviso, cuándo se considera “evento cerrado”, y si el voluntario recibe aviso de aprobación/rechazo.
2. Definir privacidad del texto (sin datos sensibles en pantalla bloqueada).
3. Implementar backend/frontend según corresponda; `.gs` solo despliegue manual.
4. Probar con datos ZZ TEST / token de prueba, nunca envío masivo.
5. Criterio de cierre: avisos correctos, sin duplicados y sin romper flujos existentes.

### Resumen rápido de ejecución

- **Ahora mismo:** hacer Fase A (es la única pendiente técnica en este repo).
- **Después:** coordinar Fase B con el responsable de `main` usando la sección E.
- **Cuando haya móvil real:** cerrar Fase C.
- **Más adelante (con decisiones de producto):** D1 y D2 por separado, con pruebas y despliegue controlado.

## 1. Plan UI/UX 2026-12-15 — COMPLETADO

| Fase / punto | Estado | Nota |
|---|---:|---|
| Fase 0 — línea base y arnés local | ✅ | `npm run auditar:local`, 105 vistas / 5 roles / 0 avisos. |
| Fase 1 — UI/UX bajo riesgo | ✅ | A-01/A-02, vacíos con CTA, frescura, stepper móvil, deshacer estado, borradores por cuenta. |
| Fase 2 — rendimiento percibido / refresco | ✅ | Refresco por vista, arranque diferido, sin doble render, sync pausado al guardar, web lazy por pestaña, overlay solo destructivo/subidas, carga por bloques, presupuestos, preconnect/defer. |
| Fase 3.2 — deep-links `#ruta?id=...` | ✅ | `3e1a895`. |
| Fase 3.1 — plantillas push accionables + tags | ✅ | `.gs` versión 285. |
| Fase 3.3 — 3 alertas push prioritarias | ✅ | Nuevos casos adopción/acogida, contrato firmado/devuelto, recordatorio evento 24 h. |
| Fase 3.4 — log/resumen envíos + limpieza tokens | ✅ | Hoja `Log`, límite 4 min, limpieza 90 días. |
| 15b — salud de avisos push en panel | ✅ | `#push` solo admin, versión 284/288 según lote. |
| Fase 3.5 — prueba push con 1 token | ✅ | Verificada con ZZ TEST. |
| Fase 4.4 — aviso DNI duplicado | ✅ | Bloquea aprobación duplicada; probado en prod con ZZ TEST. |
| Fase 4.6 — validaciones formularios | ✅ | Email/teléfono/fechas/duplicados; probado en prod con ZZ TEST. |
| Fase 4.5 — quitar de todas las sesiones de evento | ✅ | Probado en prod con ZZ TEST. |
| Fase 4.1 — desplegar `VoluntarioActividades.gs` | ✅ | Verificado asistió→cancelado. |
| Fase 4.2 — campos faltantes Google Form voluntariado | ✅ | Descartada por decisión del usuario (16/12/2026). |
| Fase 4.3 — reparación fichas antiguas | ✅ | Simulación en prod: 0 reparables; no aplicada. |
| Fase 5 — verificación final en producción | ✅ | `auditar:ui` 44 comprobaciones en verde; pruebas ZZ TEST en verde. |

## 2. Plan de publicaciones — EN CURSO (P6/P7 pendientes)

| Fase | Estado | Nota |
|---|---:|---|
| P0 — contrato y decisiones | ✅ | Tipos/rutas/estados/SEO/compatibilidad cerrados. |
| P1 — backend/API + migración `historia → recuerdo` | ✅ | Apps Script versión 290 desplegada. Migración no aplicada: no había historias reales; publicaciones no-animal de prueba eliminadas. |
| P2 — gestor web (pestañas Recuerdos/Eventos/Finales felices) | ✅ | Implementado en local y desplegado. |
| P3 — formulario Eventos simplificado | ✅ | Campos esenciales visibles; avanzado opcional. |
| P4 — SEO automático | ✅ | Metas generadas; edición manual solo en avanzado. |
| P5 — visor público y prerender | ✅ | Evento/recuerdo con ficha; final feliz solo galería (sin slug/sitemap/410 individual). |
| P6 — entrega externa para `main` | ⏳ | Handoff documentado; no tocar repo externo desde aquí. |
| P7 — QA y cierre | 🟡 | QA funcional ZZ TEST completada (crear/publicar/ocultar/retirar/restaurar/eliminar y limpieza). Falta revisión móvil/accesibilidad y `auditar:ui`. |

### Datos de la QA de publicaciones (16/12/2026)

- Backend versión **290**.
- ZZ TEST `20261216183422`: evento, recuerdo y final feliz creados/publicados/ocultados/retirados/restaurados/eliminados; sin restos ZZ TEST.
- El canal público quedó con **93 fichas de animal** y **0 eventos/recuerdos**.
- Evidencia local no versionada: `test-results/qa-publicaciones-zz-test-2026-12-16.log`.

## 3. Backlog UI/UX / avisos (pendiente)

| ID | Estado | Nota |
|---|---:|---|
| B1 — aviso push documento voluntariado pendiente de validar | ✅ | `.gs` versión 288; plantilla probada 3/3. |
| B2 — aviso push deploy web fallido | ✅ | `.gs` versión 288; plantilla probada 3/3. No vigila fin de workflow GitHub. |
| B5 — acción «Abrir» en notificación | 🟡 | Código desplegado (SW v941, `3594f81`). Falta prueba manual en Android/Chrome real. |
| B3 — búsqueda global y atajos de teclado | ⏳ | Riesgo medio / esfuerzo alto. |
| B4 — cupo bajo/evento cerrado y aprobación/rechazo voluntariado | ⏳ | Requiere definir datos/canal antes de codificar. |

## 4. Reglas operativas (no olvidar)

- No subir secretos: `.env`, `src/js/config.js`, `apps-script/Config.gs` y `.gs` locales no se versionan.
- Backend `.gs`: lo sube manualmente el responsable a Apps Script y crea versión nueva del Web App.
- Frontend: `git push` a `main` despliega tras CI; si cambia JS/CSS, subir `CACHE_NAME`.
- Datos de prueba: usar `ZZ TEST <TS>`, limpiar y no tocar datos reales.
- No tocar `C:\Users\JonEg\Documents\proyectos\main` desde este repo.
- Fase 4.3 (reparación fichas antiguas): ya simulada con 0 cambios; **nunca aplicar sin copia previa y ventana controlada**.

## 5. Índice de detalle (todo en este mismo archivo)

- [A. UI/UX — detalle completo](#a-uiux--detalle-completo)
- [B. Publicaciones y backlog — detalle completo](#b-publicaciones-y-backlog--detalle-completo)
- [C. Contrato de publicaciones — detalle completo](#c-contrato-de-publicaciones--detalle-completo)
- [D. QA publicaciones ZZ TEST — detalle completo](#d-qa-publicaciones-zz-test--detalle-completo)
- [E. Entrega externa web main — detalle completo](#e-entrega-externa-web-main--detalle-completo)

## 6. Nota de mantenimiento

Cuando se complete un punto pendiente:
1. Actualizar este archivo (resumen, orden y la sección detallada correspondiente).
2. Actualizar `memory.md` si hubo cambio real desplegado/verificado.
3. Si cambia JS/CSS, subir `CACHE_NAME` en `src/sw.js`.
4. No crear otros archivos .md de plan en `docs/`: este es el único documento de estado/plan.

---

# A. UI/UX — detalle completo

��>   * * R e s u m e n   u n i f i c a d o : * *   v e r   [ ` E S T A D O _ G E N E R A L . m d ` ] ( E S T A D O _ G E N E R A L . m d ) .   E s t e   d o c u m e n t o   c o n s e r v a   e l   d e t a l l e   d e l   p l a n   U I / U X .  
  
 #   P l a n   U I / U X   �� �   a d m i n - d a s h b o a r d  
  
 >   * * D o c u m e n t o   v i v o   p a r a   c o n t i n u a r   e l   t r a b a j o   d e s d e   c u a l q u i e r   o r d e n a d o r . * *  
 >   %� l t i m a   a c t u a l i z a c i %%n :   2 0 2 6 - 1 2 - 1 6   ,%V%  R a m a :   ` m a i n `   ,%V%  C a c h %#  a c t u a l :   ` g n - e n c u e s t a s - v 9 4 1 `  
  
 # #   E s t a d o   y   o r d e n   d e   e j e c u c i %%n  
  
 L e y e n d a :   �� �   h e c h o   y   d e s p l e g a d o   ,%V%  a"���   p a r c i a l m e n t e   h e c h o   ,%V%  �� %  p e n d i e n t e   ,%V%  �� � )"U%�   r e q u i e r e   a c c i %%n   m a n u a l   /   d e c i s i %%n  
  
 # # #   O r d e n   r e c o m e n d a d o   ( d e   a r r i b a   a   a b a j o )  
  
 |   O r d e n   |   F a s e   /   p u n t o   |   E s t a d o   |   C o s t e   |   N o t a s   |  
 | - - - | - - - | - - - : | - - - : | - - - |  
 |   1   |   F a s e   0   �� �   L %� n e a   b a s e   y   a r n %#s   l o c a l   |   �� �   |   b a j o   |   ` n p m   r u n   a u d i t a r : l o c a l ` ,   1 0 5   v i s t a s   /   5   r o l e s   /   0   a v i s o s .   |  
 |   2   |   F a s e   1   �� �   C o r r e c c i o n e s   U I / U X   d e   b a j o   r i e s g o   |   �� �   |   b a j o   |   A - 0 1 / A - 0 2 ,   v a c %� o s   c o n   C T A ,   f r e s c u r a ,   s t e p p e r   m %%v i l ,   d e s h a c e r   e s t a d o ,   b o r r a d o r e s   p o r   c u e n t a .   |  
 |   3   |   F a s e   2 . 1   �� �   R e f r e s c o   p o r   v i s t a   |   �� �   |   b a j o   |   ` r e f r e s c a r V i s t a A c t u a l ( ) ` ;   m e d i d o   e n   p r o d   ( S o c i o s   1   p e t i c i %%n ) .   |  
 |   4   |   F a s e   2 . 2   �� �   ` e m a i l - s t a t u s ` / p r i m e r   ` s y n c `   f u e r a   d e l   a r r a n q u e   c r %� t i c o   |   �� �   |   b a j o   |   P r i m e r   s y n c   a   4   s ;   c o r r e o   4   s .   |  
 |   5   |   F a s e   2 . 3   �� �   E v i t a r   d o b l e   r e n d e r   a l   r e s o l v e r   p e r f i l   |   �� �   |   b a j o   |   E l i m i n a d o   ` l o a d P a g e `   d u p l i c a d o .   |  
 |   6   |   F a s e   2 . 5   �� �   N o   s o n d e a r   d u r a n t e   g u a r d a d o / r e n d e r   |   �� �   |   b a j o   |   S y n c   r e s p e t a   ` [ d a t a - g u a r d a n d o ] `   y   r e f r e s c o   e n   c u r s o .   |  
 |   7   |   F a s e   2 . 6   �� �   ` w e b `   p i d e   g r u p o s / e v e n t o s   a l   a b r i r   p e s t a %�%a   |   �� �   |   m e d i o   |   2   p e t i c i o n e s   e n   r e f r e s h   d e   w e b   ( a n t e s   4 / 5 ) .   |  
 |   8   |   F a s e   2   ( o v e r l a y )   �� �   S i n   o v e r l a y   e n   g u a r d a d o s   n o r m a l e s   |   �� �   |   m e d i o   |   O v e r l a y   s o l o   e n   b o r r a d o s / s u b i d a s   ( ` A P I . _ c o n O v e r l a y ` ,   ` _ g u a r d a n d o ` ) .   |  
 |   9   |   F a s e   2 . 4   �� �   C a r g a   p o r   b l o q u e s   /   e s q u e l e t o s   p o r   s e c c i %%n   |   �� �   |   m e d i o   |   H o m e   y   w e b   y a   t e n %� a n   c a r g a   p o r   b l o q u e s ;   a h o r a   e n c u e s t a s   ( h u b ,   l i s t a d o s   e   h i s t %%r i c o s ) ,   r e p o r t e s ,   a c t i v i d a d ,   d o n a c i o n e s ,   a l m a c %#n   y   a p a d r i n a m i e n t o s   p i n t a n   l a   c a b e c e r a   r e a l   y   u n   e s q u e l e t o   p o r   b l o q u e   a n t e s   d e   e s p e r a r   l o s   d a t o s   ( ` _ c a b e c e r a C o n B l o q u e s ` ) ,   c o n   p r u e b a s   e n   ` t e s t s / p r e s u p u e s t o s - p e t i c i o n e s . t e s t . j s ` .   |  
 |   1 0   |   F a s e   2 . 7   �� �   P r e s u p u e s t o s   a u t o m %� t i c o s   d e   p e t i c i o n e s   |   �� �   |   b a j o   |   P r e s u p u e s t o s   f i j a d o s   e n   ` t e s t s / p r e s u p u e s t o s - p e t i c i o n e s . t e s t . j s ` :   a r r a n q u e   c o n   u n a   s o l a   l l a m a d a   ` i n i c i o `   s i n   r e p e t i r   l i s t a s   f r e s c a s ,   r e f r e s c o   d e   R e p o r t e s   e n   u n   s o l o   l o t e   d e   8   l i s t a s ,   ` v o l u n t a r i o - e v e n t o s `   s o l o   e n   h o m e / V o l u n t a r i a d o   y   p r e p a r a c i %%n   d e l   f o r m u l a r i o   s o l o   e n   h u b / s o l i c i t u d e s .   |  
 |   1 1   |   F a s e   2 . 8   �� �   P r e c o n n e c t / d e f e r   s c r i p t s   n o   c r %� t i c o s   |   �� �   |   b a j o   |   ` s r c / i n d e x . h t m l ` :   p r e c o n n e c t   a   A p p s   S c r i p t   ( ` s c r i p t . g o o g l e . c o m ` ,   ` s c r i p t . g o o g l e u s e r c o n t e n t . c o m ` )   y   F i r e b a s e   ( ` i d e n t i t y t o o l k i t . g o o g l e a p i s . c o m ` ) ,   t o d o s   p e r m i t i d o s   p o r   ` c o n n e c t - s r c ` ;   l o s   2 6   s c r i p t s   d e l   b o d y   u s a n   ` d e f e r `   e n   e l   m i s m o   o r d e n   y   ` t h e m e . j s `   s i g u e   s %� n c r o n o   e n   e l   h e a d .   P r u e b a s   e n   ` t e s t s / p r e s u p u e s t o s - p e t i c i o n e s . t e s t . j s ` .   |  
 |   1 2   |   F a s e   3 . 2   �� �   D e e p - l i n k s   a   f i c h a   ( ` # r u t a ? i d = . . . ` )   |   �� �   |   m e d i o   |   I m p l e m e n t a d o ,   p r o b a d o   ( ` t e s t s / d e e p - l i n k s . t e s t . j s ` )   y   d e s p l e g a d o   ( ` 3 e 1 a 8 9 5 ` ) .   B a s e   p a r a   q u e   l o s   p u s h   a b r a n   l a   f i c h a   c o r r e c t a .   |  
 |   1 3   |   F a s e   3 . 1   �� �   P l a n t i l l a s   p u s h   a c c i o n a b l e s   +   t a g s   |   �� �   |   m e d i o   |   I m p l e m e n t a d o   y   p r o b a d o   e n   l o c a l   ( ` P u s h . g s ` ,   ` C o d e . g s `   y   ` t e s t s / p u s h - b a c k e n d . t e s t . j s ` ) ;   ` . g s `   s u b i d o s   a   A p p s   S c r i p t   y   d e s p l e g a d o s   e n   l a   v e r s i %%n   * * 2 8 5 * *   ( 1 6 / 1 2 / 2 0 2 6   1 3 : 3 1 ) .   A v i s o s   r e a l e s   v e r i f i c a d o s   p a r a   n u e v o s   c a s o s ,   c o n t r a t o   y   r e c o r d a t o r i o   d e   e v e n t o   2 4   h .   ` e n v i a r P u s h P r u e b a P l a n t i l l a ( t i p o ,   e m a i l ) `   p r o b a d a   e n   p r o d u c c i %%n   e l   1 6 / 1 2 / 2 0 2 6   c o n   ` g r a n a d o 9 2 @ g m a i l . c o m `   ( 3   t o k e n s   a c t i v o s ) :   r e c o r d a t o r i o ,   e n c u e s t a ,   s o c i o ,   a n i m a l ,   a d o p c i %%n   y   a c o g i d a   e n v i a r o n   3 / 3   c o n   0   e r r o r e s   c a d a   u n a .   |  
 |   1 4   |   F a s e   3 . 3   �� �   3   a l e r t a s   n u e v a s   p r i o r i t a r i a s   |   �� �   |   m e d i o   |   I m p l e m e n t a d o ,   ` . g s `   s u b i d o   y   p r o b a d o   e n   r e a l   ( 1 5 / 1 2 / 2 0 2 6 ) :   n u e v o s   c a s o s   d e   a d o p c i %%n / a c o g i d a ,   c o n t r a t o   f i r m a d o / d e v u e l t o   y   r e c o r d a t o r i o   d e   e v e n t o   2 4   h ,   c o n   d a t o s   ` Z Z   T E S T `   b o r r a d o s   d e s p u %#s .   ` i n s t a l a r T r i g g e r P u s h E v e n t o s ( ) `   d e j %%  e l   t r i g g e r   d i a r i o   ` e n v i a r P u s h E v e n t o s M a n a n a `   a   l a s   1 0 : 0 0 ;   ` e n v i a r P u s h E v e n t o s M a n a n a ( ) `   p r o c e s %%  e l   e v e n t o   ` Z Z   T E S T   R E C O R D A T O R I O   1 7 9 7 3 7 4 8 6 7 9 1 4 `   ( ` w e b _ 0 2 8 0 d d d c - 7 b 6 3 - 4 1 7 2 - b 0 e 0 - e a 3 c 2 e 4 5 7 0 5 8 ` ) :   1   e v e n t o ,   2   e n v %� o s   a   t o k e n s   a c t i v o s   d e   ` a d m i n `   y   0   e r r o r e s .   D e s p u %#s   s e   b o r r a r o n   e l   e v e n t o   y   s u   f i l a   d e   ` E n v i a d o s ` ,   y   s e   d i o   d e   b a j a   e l   t o k e n   d e   p r u e b a   a c t i v o .   |  
 |   1 5   |   F a s e   3 . 4   �� �   L o g / r e s u m e n   d e   e n v %� o s   +   l i m p i e z a   t o k e n s   |   �� �   |   m e d i o   |   H e c h o   e n   l o c a l   ( 1 5 / 1 2 / 2 0 2 6 ) :   h o j a   ` L o g `   e n   ` G N   P u s h `   c o n   r e s u m e n   p o r   e n v %� o   ( t o t a l ,   e n v i a d o s ,   e r r o r e s ,   e l i m i n a d o s ,   l i m p i a d o s ,   p e n d i e n t e s ,   d u r a c i %%n   y   p r i m e r   e r r o r   s i n   t o k e n s ) ,   l %� m i t e   d e   4   m i n   p o r   e n v %� o   e n   ` e n v i a r P u s h A R o l e s `   y   l i m p i e z a   a u t o m %� t i c a   d e   t o k e n s   a c t i v o s   c o n   m %� s   d e   9 0   d %� a s   s i n   a c t u a l i z a r   ( ` a c t u a l i z a d o ` / ` c r e a d o ` ) .   ` p u s h . j s `   r e n u e v a   l a   s u s c r i p c i %%n   a l   a b r i r   e l   p a n e l   ( c a c h %#  ` v 9 3 7 ` ) .   P r u e b a s   e n   ` t e s t s / p u s h - b a c k e n d . t e s t . j s ` ;   ` . g s `   s u b i d o s   p o r   e l   r e s p o n s a b l e   ( 1 5 / 1 2 / 2 0 2 6 ) ;   f r o n t e n d   d e s p l e g a d o   ( 1 5 / 1 2 / 2 0 2 6 ,   ` e 8 f 8 3 1 2 ` ,   r u n   1 0 0 8 ,   c a c h %#  ` v 9 3 7 ` ) .   R e v i s a d o   e n   r e a l   ( 1 6 / 1 2 / 2 0 2 6 ) :   ` L o g `   t i e n e   5   e n v %� o s ,   t o d o s   c o n   1   e n v i a d o ,   0   e r r o r e s ,   0   p e n d i e n t e s   y   ` l i m p i a d o s = 0 ` ;   ` S u s c r i p c i o n e s `   t i e n e   1 1   t o k e n s ,   s o l o   1   a c t i v o   ( a c t u a l i z a d o   e l   1 6 / 1 2 )   y   l o s   o t r o s   1 0   i n a c t i v o s ,   n i n g u n o   c o n   m %� s   d e   9 0   d %� a s .   L a   l i m p i e z a   n o   t u v o   t o k e n s   q u e   d e s a c t i v a r ;   p r u e b a   c o n t r o l a d a   ( 1 6 / 1 2 / 2 0 2 6 ) :   t r a s   c o r r e g i r   u n a   c a b e c e r a   d u p l i c a d a   ` t o k e n `   e n   I 1   ( r e s t a u r a d a   e n   A 1 ) ,   ` l i m p i a r T o k e n s P u s h A n t i g u o s ( ) `   d e s a c t i v %%  s o l o   l a   f i l a   t e m p o r a l ;   f i l a   b o r r a d a   y   h o j a   v e r i f i c a d a   s i n   r e s t o s .   |  
 |   1 5 b   |   S a l u d   d e   a v i s o s   p u s h   e n   e l   p a n e l   |   �� �   |   b a j o   |   H e c h o   y   v e r i f i c a d o   e n   p r o d u c c i %%n   ( 1 6 / 1 2 / 2 0 2 6 ) :   e n d p o i n t   G E T   ` p u s h - e s t a d o `   d e   s o l o   l e c t u r a   y   s o l o   a d m i n   ( ` P u s h . g s `   +   ` C o d e . g s ` ,   A p p s   S c r i p t   v e r s i %%n   2 8 4 )   c o n   t o k e n s   a c t i v o s / i n a c t i v o s   p o r   r o l ,   d i s p o s i t i v o s   a c t i v o s   s i n   t o k e n s / u i d / u s e r _ a g e n t ,   r e s u m e n   d e l   ` L o g `   y   %Q%l t i m o s   e n v %� o s ;   p a n t a l l a   a d m i n   ` # p u s h `   ( ` d a s h b o a r d - p u s h . j s ` ,   ` a p i . j s ` ,   s i d e b a r / m e n %Q%  m %%v i l ,   c a c h %#  ` v 9 4 0 ` ) .   P r u e b a s :   ` t e s t s / p u s h - b a c k e n d . t e s t . j s `   y   ` t e s t s / p u s h - p a n e l . t e s t . j s ` .   A P I   r e a l :   a d m i n   2 0 0   ( 1 3   t o k e n s ,   3   a c t i v o s ,   9   e n v %� o s ) ,   c o o r d i n a c i %%n / c o n s u l t a   4 0 3   a d m i n - o n l y   y   v o l u n t a r i a d o   4 0 3   l e c t u r a ,   s i n   f u g a s   d e   t o k e n / u i d / u s e r _ a g e n t .   U I   r e a l :   1 4 / 1 4   ( a d m i n   a b r e   ` # p u s h `   c o n   1   p e t i c i %%n   y   s i n   e r r o r e s ;   c o n s u l t a   n o   v e   l a   e n t r a d a   n i   l l a m a   a l   e n d p o i n t ) .   D e p l o y   e n   v e r d e   t r a s   c o r r e g i r   e n   ` 3 d 9 c 6 e 3 `   l a   p r u e b a   q u e   l e %� a   ` C o d e . g s `   e n   C I .   L a   a u d i t o r %� a   v e r s i o n a d a   ` s c r i p t s / v e r i f i c a r - u i . m j s `   c u b r e   ` # p u s h `   c o n   a d m i n   y   c o n s u l t a ,   y   e n   l a s   r u t a s   p o r   a n c h o   ( e s c r i t o r i o ,   t a b l e t   y   m %%v i l ) .   |  
 |   1 6   |   F a s e   3 . 5   �� �   P r u e b a s   d e   p u s h   c o n   1   t o k e n   |   �� �   |   b a j o   |   P r u e b a   r e a l   ( 1 5 / 1 2 / 2 0 2 6 )   c o n   u n   n a v e g a d o r   d e   p r u e b a   y   d a t o s   ` Z Z   T E S T ` :   n u e v o s   c a s o s   d e   a d o p c i %%n / a c o g i d a ,   c o n t r a t o   f i r m a d o / d e v u e l t o   y   r e c o r d a t o r i o   d e   e v e n t o   2 4   h .   E l   a v i s o   d e   e v e n t o   l l e g %%  a   l o s   2   t o k e n s   a c t i v o s   d e   ` a d m i n `   ( p r u e b a   y   r e a l ) ,   s i n   e r r o r e s ;   e l   t o k e n   d e   p r u e b a   s e   d i o   d e   b a j a   y   l o s   d a t o s   ` Z Z   T E S T `   s e   b o r r a r o n .   |  
 |   1 7   |   F a s e   4 . 4   �� �   A v i s o   p r e v i o   d e   D N I   d u p l i c a d o   |   �� �   |   m e d i o   |   H e c h o   e n   l o c a l   ( 1 5 / 1 2 / 2 0 2 6 ) :   a v i s o   i n l i n e   +   s n a c k b a r   +   ` s e t C u s t o m V a l i d i t y `   a l   a p r o b a r   s i   e l   D N I   n o r m a l i z a d o   c o i n c i d e   c o n   o t r o   v o l u n t a r i o   A C T I V O   ( s e   e x c l u y e   l a   p r o p i a   f i c h a ) ;   b l o q u e o   d e l   g u a r d a d o   y   e r r o r   r e a l   d e   b a c k e n d   v i s i b l e   e n   f a l l o s   ( ` t e s t s / v o l u n t a r i o s - f a s e 4 . t e s t . j s ` ) .   D e s p l e g a d o   ( ` e 8 f 8 3 1 2 ` ,   r u n   1 0 0 8 )   y   p r o b a d o   e n   p r o d u c c i %%n   c o n   d a t o s   ` Z Z   T E S T `   ( 1 5 / 1 2 / 2 0 2 6 ) :   e l   a v i s o   m u e s t r a   e l   v o l u n t a r i o   a c t i v o   d u p l i c a d o ,   e l   c a m p o   q u e d a   i n v %� l i d o ,   e l   e n v %� o   n o   l l a m a   a   ` v o l u n t a r i o s - a p r o b a r `   y   l a   s o l i c i t u d   s i g u e   e n   ` S O L I C I T U D ` ;   a l   c o r r e g i r   e l   D N I   d e s a p a r e c e n   a v i s o   y   e r r o r .   D a t o s   d e   p r u e b a   b o r r a d o s .   |  
 |   1 8   |   F a s e   4 . 6   �� �   V a l i d a c i o n e s   d e   f o r m u l a r i o s   ( e m a i l / t e l %#f o n o / f e c h a s )   |   �� �   |   m e d i o   |   H e c h o   e n   l o c a l   ( 1 5 / 1 2 / 2 0 2 6 ) :   h e l p e r s   ` _ e m a i l V a l i d o ` ,   ` _ t e l e f o n o V a l i d o `   ( 6 �� � 1 5   d %� g i t o s ,   v a c %� o   v %� l i d o ) ,   ` _ f e c h a V a l i d a `   y   d u p l i c a d o s   d e   e m a i l   e n   f a m i l i a s   y   d e   D N I / e m a i l   e n   s o c i o s ;   v a l i d a c i %%n   a p l i c a d a   e n   a l t a s / e d i c i o n e s   d e   f a m i l i a s ,   s o c i o s ,   v o l u n t a r i o s ,   a d o p c i o n e s ,   a p a d r i n a m i e n t o s ,   d o n a c i o n e s ,   g a s t o s ,   r e c o r d a t o r i o s ,   p r u e b a s ,   s e g u i m i e n t o s ,   e n t r e g a s ,   c i e r r e s ,   a n u l a c i o n e s ,   c e s i o n e s   y   n o t a s .   D e s p l e g a d o   ( ` e 8 f 8 3 1 2 ` ,   r u n   1 0 0 8 )   y   p r o b a d o   e n   p r o d u c c i %%n   c o n   d a t o s   ` Z Z   T E S T `   ( 1 5 / 1 2 / 2 0 2 6 ) :   e n   f a m i l i a s   b l o q u e a   e m a i l   d u p l i c a d o   y   t e l %#f o n o   i n v %� l i d o   s i n   l l a m a r   a l   a l t a ;   e n   s o c i o s   b l o q u e a   e m a i l   d u p l i c a d o   s i n   l l a m a r   a l   a l t a ;   s i n   e r r o r e s   d e   c o n s o l a .   D a t o s   d e   p r u e b a   b o r r a d o s .   |  
 |   1 9   |   F a s e   4 . 5   �� �   Q u i t a r   d e   t o d a s   l a s   s e s i o n e s   d e   u n   e v e n t o   |   �� �   |   m e d i o   |   H e c h o   e n   l o c a l   ( 1 5 / 1 2 / 2 0 2 6 ) :   b o t %%n   ,%� Q u i t a r   t o d a s   ( N ) ,%W%  c u a n d o   u n a   p e r s o n a   t i e n e   m %� s   d e   u n a   s e s i %%n   a c t i v a   e n   e l   m i s m o   e v e n t o   ( f i c h a   d e   v o l u n t a r i o   y   f i c h a   d e   e v e n t o ) ;   c o n f i r m a   u n a   v e z ,   c a n c e l a   s e c u e n c i a l m e n t e   s o l o   l o s   r e g i s t r o s   a c t i v o s   d e   e s a   p e r s o n a   e n   e s e   e v e n t o   y   a v i s a   d e   f a l l o s   p a r c i a l e s   ( ` t e s t s / v o l u n t a r i o s - f a s e 4 . t e s t . j s ` ) .   D e s p l e g a d o   ( ` e 8 f 8 3 1 2 ` ,   r u n   1 0 0 8 )   y   p r o b a d o   e n   p r o d u c c i %%n   c o n   d a t o s   ` Z Z   T E S T `   ( 1 5 / 1 2 / 2 0 2 6 ) :   b o t %%n   ,%� Q u i t a r   t o d a s   ( 2 ) ,%W%  v i s i b l e ,   c o n f i r m a c i %%n   c o n   2   r e g i s t r o s   a c t i v o s   y   a c c i %%n   ,%� Q u i t a r   t o d a s ,%W%,   e x a c t a m e n t e   2   l l a m a d a s   a   ` v o l u n t a r i o - a c t i v i d a d - e s t a d o ` ,   l a s   2   f i l a s   p a s a n   d e   ` a s i s t i o `   a   ` c a n c e l a d o `   c o n s e r v a n d o   s u s   I D s   y   l a   f i c h a   m u e s t r a   ,%� C a n c e l a d o s   ( 2 ) ,%W%.   D a t o s   d e   p r u e b a   b o r r a d o s .   |  
 |   2 0   |   F a s e   4 . 1   �� �   D e s p l e g a r   ` V o l u n t a r i o A c t i v i d a d e s . g s `   |   �� �   |   b a j o   |   ` . g s `   s u b i d o s   p o r   e l   r e s p o n s a b l e   ( 1 5 / 1 2 / 2 0 2 6 )   y   t r a n s i c i %%n   a s i s t i %%�� � c a n c e l a d o   v e r i f i c a d a   e n   p r o d u c c i %%n   ( 1 5 / 1 2 / 2 0 2 6 )   c o n   l a   p r u e b a   d e   F a s e   4 . 5 :   2   f i l a s   ` a s i s t i o ` �� � ` c a n c e l a d o ` ,   m i s m a s   f i l a s ,   s i n   b o r r a r   y   c o n   2   l l a m a d a s   a   ` v o l u n t a r i o - a c t i v i d a d - e s t a d o ` .   |  
 |   2 1   |   F a s e   4 . 2   �� �   C a m p o s   f a l t a n t e s   e n   G o o g l e   F o r m   v o l u n t a r i a d o   |   �� �   |   b a j o   |   D e s c a r t a d a   p o r   d e c i s i %%n   d e l   u s u a r i o   ( 1 6 / 1 2 / 2 0 2 6 ) :   e l   v o l u n t a r i o   e s t %�   b i e n   c o m o   e s t %� ;   n o   s e   a %�%a d e n   m %� s   c a m p o s   a l   f o r m u l a r i o .   |  
 |   2 2   |   F a s e   4 . 3   �� �   R e p a r a c i %%n   d e   f i c h a s   a n t i g u a s   |   �� �   |   a l t o   |   S c r i p t   ` r e p a r a r F i c h a s A n t i g u a s V o l u n t a r i o s `   y   p r u e b a   ` t e s t s / v o l u n t a r i o s - r e p a r a c i o n . t e s t . j s `   l i s t o s :   s i m u l a   p o r   d e f e c t o ,   e x i g e   ` {   a p l i c a r :   t r u e ,   c o n f i r m a r :   " R E P A R A R "   } ` ,   s o l o   r e l l e n a   c a m p o s   v a c %� o s   d e   f i c h a s   A C T I V O   y   n o   p i s a   d a t o s   d e l   g e s t o r   n i   t o c a   B A J A .   S i m u l a c i %%n   e j e c u t a d a   e n   p r o d u c c i %%n   e l   1 6 / 1 2 / 2 0 2 6   ( A p p s   S c r i p t   v e r s i %%n   * * 2 8 5 * * ) :   1 3   f i l a s   r e v i s a d a s ,   * * 0   r e p a r a b l e s * * ,   0   c o n f l i c t i v a s ,   0   e r r o r e s ,   1 3   o m i t i d a s .   N o   s e   a p l i c %%  p o r q u e   n o   h a y   c a m b i o s   p e n d i e n t e s ;   s i n   e s c r i t u r a s   e n   d a t o s   r e a l e s .   |  
 |   2 3   |   F a s e   5   �� �   V e r i f i c a c i %%n   f i n a l   e n   p r o d u c c i %%n   |   �� �   |   b a j o   |   ` a u d i t a r : u i `   c o n t r a   p r o d u c c i %%n   ( 1 5 / 1 2 / 2 0 2 6 ) :   4 4   c o m p r o b a c i o n e s   e n   v e r d e   ( a d m i n   1 3   s e c c i o n e s ,   ,%� N u e v o ,%W%,   X   d e l   f o r m u l a r i o   4 0 %� 4 0 ,   E S C   c i e r r a ,   s i n   e r r o r e s   d e   c o n s o l a ,   y   1 3   r u t a s   %�   e s c r i t o r i o / t a b l e t / m %%v i l ) ;   c o n s u l t a   o m i t i d a   p o r   f a l t a   d e   ` G N _ T U T _ E M A I L _ C O N S U L T A ` .   P r u e b a s   r e a l e s   c o n   d a t o s   ` Z Z   T E S T `   d e   F a s e s   4 . 4 / 4 . 5 / 4 . 1 / 4 . 6   e n   v e r d e   y   ` n p m   r u n   p r u e b a : f u n c i o n a l `   c o m p l e t a   e n   v e r d e ;   d a t o s   d e   p r u e b a   b o r r a d o s .   |  
  
 # # #   L o   y a   d e s p l e g a d o   ( c o m m i t s )  
  
 -   ` 2 a 5 1 9 a 8 `   �� �   e s t a d o s   v a c %� o s ,   f r e s c u r a   y   g r %� f i c a s   a c c e s i b l e s   ( A - 0 1 / A - 0 2 ) .  
 -   ` 5 d 0 7 6 4 c `   �� �   a r r a n q u e   d i f e r i d o   ( c o r r e o / s y n c )   y   s i n   d o b l e   r e n d e r   d e   p e r f i l .  
 -   ` d 0 a 7 d 7 1 `   �� �   g r u p o s / e v e n t o s   w e b   s o l o   a l   a b r i r   p e s t a %�%a .  
 -   ` 5 6 3 b b 3 b `   �� �   o v e r l a y   g l o b a l   s o l o   p a r a   a c c i o n e s   d e s t r u c t i v a s / s u b i d a s .  
 -   ` d e 3 c 4 0 f `   �� �   ` _ g u a r d a n d o `   s i n   o v e r l a y .  
 -   ` 0 c b 6 0 7 8 `   �� �   n o   s o n d e a r   s y n c   c o n   f o r m u l a r i o   g u a r d a n d o .  
 -   ` 1 d 7 a e 2 3 `   /   ` 1 9 b 0 7 2 e `   �� �   s t e p p e r   m %%v i l   c e n t r a   f a s e   a c t u a l .  
 -   ` e c 9 a d 9 7 `   �� �   d e s h a c e r   c a m b i o   d e   e s t a d o   d e s d e   e l   a v i s o .  
 -   ` e e 2 8 2 5 0 `   �� �   b o r r a d o r e s   d e   f o r m u l a r i o   p o r   c u e n t a   ( u i d ) .  
 -   ` e 1 e f 7 d a `   �� �   r e g i s t r o   e n   m e m o r y .  
  
 # # #   N o t a   o p e r a t i v a  
  
 -   L a   s u i t e   c o m p l e t a   l o c a l   ( ` n o d e   - - t e s t   t e s t s / * . t e s t . j s ` )   e s t %�   e n   * * 4 0 9 / 4 0 9 * *   ( 1 5 / 1 2 / 2 0 2 6 ) ;   e l   C I   y   l a   r e f e r e n c i a   r e a l   u s a n   s o l o   t e s t s   v e r s i o n a d o s   ( ` g i t   l s - f i l e s   t e s t s ` ) .  
 -   N o   t o c a r   ` C : \ U s e r s \ J o n E g \ D o c u m e n t s \ p r o y e c t o s \ m a i n ` .  
 -   N o   u s a r   d a t o s   r e a l e s   p a r a   p r u e b a s   d e   e s c r i t u r a .  
  
 # # #   C r i t e r i o   p a r a   m a r c a r   a l g o   c o m o   h e c h o  
  
 -   T e s t   l o c a l   o   p r u e b a   d e l   a r n %#s   e n   v e r d e .  
 -   ` n p m   r u n   a u d i t a r : l o c a l `   e n   v e r d e   ( 0   a v i s o s ,   s i n   p e t i c i o n e s   e x t e r n a s ) .  
 -   ` C A C H E _ N A M E `   s u b i d o   s i   h u b o   c a m b i o   d e   J S / C S S .  
 -   C o m m i t / p u s h   e n   ` m a i n `   ( f r o n t e n d ) .   P a r a   ` . g s ` :   d e s p l i e g u e   m a n u a l   c o n f i r m a d o   p o r   e l   r e s p o n s a b l e .  
  
 - - -  
  
 #   2 .   I n v e n t a r i o   d e   p a n t a l l a s  
  
 R u t a s   d e f i n i d a s   e n   ` s r c / i n d e x . h t m l `   y   r e s u e l t a s   e n   ` D a s h b o a r d . l o a d P a g e `   ( ` s r c / j s / d a s h b o a r d . j s : 4 3 3 ` ) .  
  
 |   %� r e a   |   R u t a s   |   N o t a s   d e   u s o   |  
 | - - - | - - - | - - - |  
 |   I n i c i o   |   ` d a s h b o a r d `   |   H o m e   p o r   r o l   ( a d m i n ,   c o o r d i n a c i %%n ,   v o l u n t a r i a d o ,   t e s o r e r %� a ,   c o n s u l t a ) .   K P I s ,   e m b u d o ,   a v i s o s .   |  
 |   E n c u e s t a s   |   ` e n c u e s t a s ` ,   ` e n c u e s t a s - p e r r o s ` ,   ` e n c u e s t a s - g a t o s ` ,   ` e n c u e s t a s - a c o g i d a ` ,   ` e n c u e s t a s - d e s c a r t a d a s `   |   R e s p u e s t a s ,   e s t a d o s ,   c a n d i d a t u r a s ,   h i s t %%r i c o s .   |  
 |   A n i m a l e s   |   ` a n i m a l e s `   |   L i s t a d o ,   f i l t r o s ,   f i c h a s ,   g r u p o s ,   s a l u d ,   g a l e r %� a ,   d o c u m e n t o s ,   b a j a s / r e a c t i v a c i o n e s .   |  
 |   A c o g i d a s   |   ` a c o g i d a s ` ,   ` a c o g i d a s - f a m i l i a s ` ,   ` a c o g i d a s - a c t i v a s ` ,   ` a c o g i d a s - h i s t o r i c a s ` ,   ` a c o g i d a s - a n u l a d a s `   |   F a m i l i a s   y   c a s o s   d e   a c o g i d a .   |  
 |   A d o p c i o n e s   |   ` a d o p c i o n e s ` ,   ` a d o p c i o n e s - a c t i v a s ` ,   ` a d o p c i o n e s - h i s t o r i c a s ` ,   ` a d o p c i o n e s - a n u l a d a s `   |   C a s o s ,   f a s e s ,   c o n t r a t o s ,   s e g u i m i e n t o s .   |  
 |   A p a d r i n a m i e n t o s   |   ` a p a d r i n a m i e n t o s ` ,   ` a p a d r i n a m i e n t o s - p a g o s ` ,   ` a p a d r i n a m i e n t o s - h i s t o r i c o `   |   P a d r i n o s ,   p a g o s   y   h i s t %%r i c o .   |  
 |   S o c i o s   |   ` s o c i o s ` ,   ` s o c i o s - s o l i c i t u d e s ` ,   ` s o c i o s - a c t i v o s ` ,   ` s o c i o s - h i s t o r i c o `   |   A l t a s ,   s o l i c i t u d e s ,   a c t i v o s ,   b a j a s .   |  
 |   V o l u n t a r i a d o   |   ` v o l u n t a r i o s ` ,   ` v o l u n t a r i o s - s o l i c i t u d e s ` ,   ` v o l u n t a r i o s - f o r m a c i o n ` ,   ` v o l u n t a r i o s - a c t i v o s ` ,   ` v o l u n t a r i o s - e v e n t o s ` ,   ` v o l u n t a r i o s - h i s t o r i c o `   |   O n b o a r d i n g ,   f o r m a c i %%n ,   e v e n t o s   y   a s i s t e n c i a .   |  
 |   H e r r a m i e n t a s   |   ` b l a c k l i s t ` ,   ` r e p o r t e s ` ,   ` a c t i v i d a d `   |   L i s t a   n e g r a ,   i n f o r m e s   y   r e g i s t r o   d e   a c t i v i d a d .   |  
 |   F i n a n z a s / a l m a c %#n   |   ` d o n a c i o n e s ` ,   ` a l m a c e n `   |   D o n a c i o n e s ,   T e a m i n g ,   i n v e n t a r i o .   |  
 |   W e b   |   ` w e b `   |   P u b l i c a c i o n e s   d e   a n i m a l e s ,   e v e n t o s   y   g r u p o s ;   s e g %Q%n   r o l .   |  
 |   O c u l t a   |   ` r e d e s `   |   ` d i s p l a y : n o n e `   y   d e n e g a d a   e n   ` p u e d e A c c e d e r P a g i n a ` .   |  
  
 M a t r i z   o b s e r v a d a   e n   m e n %Q%s   ( e s c r i t o r i o   /   m %%v i l ) :  
  
 -   ` a d m i n ` :   t o d a s   l a s   s e c c i o n e s ;   ` M %� s `   c o n   1 0   p %� g i n a s .  
 -   ` c o o r d i n a d o r ` :   t o d o   m e n o s   ` d o n a c i o n e s `   y   ` a l m a c e n ` ;   ` M %� s `   c o n   8 .  
 -   ` v o l u n t a r i o ` :   ` d a s h b o a r d ` ,   ` e n c u e s t a s ` ,   ` a n i m a l e s ` ,   ` a d o p c i o n e s ` ,   ` a c o g i d a s ` ,   ` w e b ` ;   ` H e r r a m i e n t a s `   o c u l t o .  
 -   ` t e s o r e r i a ` :   ` d a s h b o a r d ` ,   ` a n i m a l e s ` ,   ` a p a d r i n a m i e n t o s ` ,   ` d o n a c i o n e s ` ,   ` a l m a c e n ` ;   s i n   e n c u e s t a s   n i   w e b .  
 -   ` c o n s u l t a ` :   ` d a s h b o a r d ` ,   ` a n i m a l e s ` ;   s i n   b o t %%n   ` M %� s ` .  
  
 - - -  
  
 # #   3 .   H a l l a z g o s   d e   U I / U X   y   f u n c i o n a l i d a d  
  
 # # #   3 . 1   T r a n s v e r s a l  
  
 |   I D   |   S e v e r i d a d   |   H a l l a z g o   |   E v i d e n c i a   /   e f e c t o   |  
 | - - - | - - - | - - - | - - - |  
 |   U X - 0 1   |   A l t a   |   * * E l   r e f r e s c o   m a n u a l   l o   p i d e   t o d o * *   a u n q u e   e s t %#s   e n   u n a   l i s t a   c o n c r e t a .   |   ` r e f r e s h D a t a `   ( ` d a s h b o a r d . j s : 3 8 8 ` )   l l a m a   a   ` l o a d E s t a d o s ` ,   ` l o a d N o t a s ` ,   1 8   l i s t a s   e n   d o s   l o t e s   y   ` _ c a r g a r E n c u e s t a s ( t r u e ) ` .   E n   G A S   s o n   5   e j e c u c i o n e s   e n   p a r a l e l o   y   r e c o m p o n e   l a   p %� g i n a   c o n   ` A p p . c u r r e n t P a g e   =   n u l l ` .   |  
 |   U X - 0 2   |   A l t a   |   * * O p e r a c i o n e s   d e   e s c r i t u r a   c o n   o v e r l a y   g l o b a l   y   s i n   c a n c e l a c i %%n . * *   |   ` A P I . _ p o s t `   a b r e   ` # l o a d i n g `   a   l o s   3 0 0   m s   y   l o   m a n t i e n e   d u r a n t e   t o d a   l a   e s c r i t u r a   ( h a s t a   4 5   s ) .   A v i s a   a   l o s   8   s   y   2 0   s ,   p e r o   n o   d e j a   s e g u i r   m i r a n d o   l a   p a n t a l l a   n i   c a n c e l a r .   |  
 |   U X - 0 3   |   A l t a   |   * * C a r g a   i n i c i a l   c o n   l l a m a d a s   q u e   n o   s o n   i m p r e s c i n d i b l e s   p a r a   p i n t a r . * *   |   E n   a r r a n q u e   s e   p i d e n   ` e m a i l - s t a t u s `   y   ` s y n c `   a d e m %� s   d e   ` i n i c i o ` ,   ` e n c u e s t a s - d a t o s `   y   2   ` l i s t a s ` .   L a   a l e r t a   d e   v o l u n t a r i a d o   l a n z a   ` v o l u n t a r i o - e v e n t o s `   a   l o s   9 0 0   m s   ( ` d a s h b o a r d . j s : 4 9 3 8 ` ) .   |  
 |   U X - 0 4   |   M e d i a   |   * * E s t a d o s   v a c %� o s   p o c o   a c c i o n a b l e s * *   e n   v a r i a s   l i s t a s   ( t e x t o   p l a n o   s i n   C T A   n i   e x p l i c a c i %%n   d e   f i l t r o s ) .   |   B u e n a s   b a s e s   ( ` _ e m p t y S t a t e ` ) ,   p e r o   n o   s e   a p l i c a   d e   f o r m a   h o m o g %#n e a .   |  
 |   U X - 0 5   |   M e d i a   |   * * B %Q%s q u e d a   y   f i l t r o s   l o c a l e s * * :   n o   h a y   b %Q%s q u e d a   g l o b a l   n i   a t a j o s ;   e n   l i s t a s   g r a n d e s   o b l i g a   a   f i l t r a r   p a n t a l l a   p o r   p a n t a l l a .   |   P r o p u e s t a   y a   a n o t a d a   e n   ` P L A N _ M E J O R A S _ F U T U R A S . m d ` .   |  
 |   U X - 0 6   |   M e d i a   |   * * D o b l e   c a m i n o   d e   r e n d e r   a l   r e s o l v e r   p e r f i l * * :   ` l o a d P a g e `   p i n t a   e s q u e l e t o ,   e s p e r a   p e r f i l   y   p u e d e   v o l v e r   a   e j e c u t a r   ` l o a d P a g e ` ;   e l   h o m e   s e   r e p i n t a   a l   l l e g a r   p e r f i l   y   c a c h %#.   |   ` d a s h b o a r d . j s : 4 3 3 `   y   ` i n i t `   ( ` d a s h b o a r d . j s : 2 7 ` ) .   P r o v o c a   p a r p a d e o   y   t r a b a j o   d u p l i c a d o   e n   l a   p r i m e r a   c a r g a .   |  
 |   U X - 0 7   |   M e d i a   |   * * S i n   i n d i c a d o r   d e   f r e s c u r a   d e   d a t o s * *   ( ,%� a c t u a l i z a d o   h a c e   X ,%W%)   n i   d e   s i   s e   m u e s t r a n   d a t o s   d e   c a c h %#  m i e n t r a s   r e v a l i d a .   |   H a y   b a n n e r   d e   c a m b i o s   a j e n o s   y   s k e l e t o n s ,   p e r o   n o   m a r c a   d e   a n t i g %]%e d a d .   |  
 |   U X - 0 8   |   M e d i a   |   * * T a r g e t s   t %� c t i l e s   p o r   d e b a j o   d e   2 4   p x * *   e n   w e b   y   g r %� f i c a   d e   a c o g i d a s .   |   A - 0 1   y   A - 0 2   d e l   a r n %#s   l o c a l .   |  
 |   U X - 0 9   |   B a j a   |   * * D e n s i d a d   m %%v i l * *   e n   c a b e c e r a s   d e   f i c h a   y   s t e p p e r   d e   v o l u n t a r i a d o :   a c c i o n e s   c o m p i t e n   y   e m p u j a n   e l   c o n t e n i d o .   |   R e c o g i d o   e n   ` I N F O R M E - R E V I S I O N - 2 0 2 6 - 1 2 - 1 4 . m d ` .   |  
 |   U X - 1 0   |   B a j a   |   * * F e c h a   n a t i v a * *   ( ` i n p u t   t y p e = d a t e ` )   c o n   f o r m a t o   d e p e n d i e n t e   d e l   n a v e g a d o r .   |   A c e p t a b l e ,   p e r o   c o n v i e n e   d o c u m e n t a r   o   u n i f i c a r   s i   n e g o c i o   e x i g e   ` d d / m m / a a a a ` .   |  
 |   U X - 1 1   |   B a j a   |   * * S i n   ,%� d e s h a c e r ,%W%  e n   e s t a d o s * *   ( p o r   e j e m p l o ,   m a r c a r   ,%� N o   a s i s t i %%,%W%  p o r   e r r o r ) .   |   E n   ` I N F O R M E - R E V I S I O N - 2 0 2 6 - 1 2 - 1 4 . m d ` ;   s o l o   r e v e r s i b l e   c o n   o t r o   c a m b i o   m a n u a l .   |  
 |   U X - 1 2   |   B a j a   |   * * F o r m u l a r i o s :   s i n   b o r r a d o r   a u t o m %� t i c o * *   s i   s e   c i e r r a   l a   p e s t a %�%a   o   s e   p i e r d e   l a   s e s i %%n .   |   I d e a   d e   b a j o   c o s t e   e n   f r o n t   ( ` l o c a l S t o r a g e ` ) .   |  
  
 # # #   3 . 2   P o r   %� r e a  
  
 -   * * D a s h b o a r d : * *   e l   h o m e   p o r   r o l   e s t %�   b i e n   d i f e r e n c i a d o   y   u s a   s k e l e t o n s ;   e l   p r o b l e m a   e s   q u e   e l   r e f r e s c o   m a n u a l   y   e l   p o l l   c o m p i t e n   c o n   l a s   c a r g a s   d e   p %� g i n a .   L o s   K P I s   n o   t i e n e n   m a r c a   d e   a c t u a l i z a c i %%n .  
 -   * * E n c u e s t a s : * *   h u b   y   s u b p a n t a l l a s   c o m p a r t e n   ` e n c u e s t a s - d a t o s ` ;   l o s   e s t a d o s / n o t a s   s e   p i d e n   a p a r t e .   R e v i s a r   s i   ` e n c u e s t a s - d e s c a r t a d a s `   n e c e s i t a   c a r g a r   t o d a s   l a s   l i s t a s   d e l   h o m e   o   s o l o   s u   v i s t a .  
 -   * * A n i m a l e s : * *   ` a n i m a l e s `   u s a   d e l t a   ( ` s i n c e ` ) ,   b u e n a   d e c i s i %%n .   A u n   a s %� ,   a b r i r   l a   p a n t a l l a   p u e d e   p e d i r   ` g r u p o s `   y   a l e r t a s   d e   v o l u n t a r i a d o ;   c o n v i e n e   c a r g a r   ` g r u p o s `   s o l o   a l   a b r i r   l a   s e c c i %%n   d e   g r u p o s   o   f i c h a .  
 -   * * A c o g i d a s   /   a d o p c i o n e s   /   a p a d r i n a m i e n t o s : * *   l i s t a d o s   y   f i c h a s   c o n s i s t e n t e s ;   r e v i s a r   e l   c o n t r o l   d e   g r %� f i c a   p e q u e %�%o   y   u n i f i c a r   l a   a c c i %%n   p r i n c i p a l   d e   c a d a   f i c h a   p a r a   m %%v i l .  
 -   * * S o c i o s   /   v o l u n t a r i a d o : * *   v a r i a s   s u b p a n t a l l a s   p i d e n   ` v o l u n t a r i o s `   o   ` v o l u n t a r i o - e v e n t o s `   a l   e n t r a r ;   ` v o l u n t a r i o s `   p i d i %%  2   e n d p o i n t s   ( ` v o l u n t a r i o s `   +   ` v o l u n t a r i o - e v e n t o s ` ) .   E l   a v i s o   d e   a l e r t a s   d e   e v e n t o s   p u e d e   a d e l a n t a r s e   s o l o   e n   e l   h o m e   o   a l   a b r i r   V o l u n t a r i a d o .  
 -   * * W e b : * *   e n   l a   l %� n e a   b a s e   l o c a l ,   a b r i r   ` w e b `   d i s p a r a   5   p e t i c i o n e s   ( ` w e b - r e s u m e n ` ,   ` w e b - a n i m a l e s ` ,   ` w e b - d e p l o y - e s t a d o ` ,   ` w e b - e v e n t o s ` ,   ` w e b - g r u p o s ` ) .   P a r a   ` v o l u n t a r i o `   s o l o   s e   p i d e n   2   ( ` w e b - r e s u m e n ` ,   ` w e b - a n i m a l e s ` ) ,   c o r r e c t o .   E l   e n l a c e   ,%� l a   w e b   p %Q%b l i c a ,%W%  d e b e   t e n e r   %� r e a   t %� c t i l   �� � 2 4   p x .  
 -   * * F i n a n z a s / a l m a c %#n : * *   d e p e n d e n   d e   ` d o n a c i o n e s ` ,   ` g a s t o s ` ,   ` i n v e n t a r i o ` ;   e l   r e f r e s c o   g l o b a l   p i d e   t a m b i %#n   l i s t a s   q u e   n o   u s a n .  
 -   * * R e p o r t e s / a c t i v i d a d : * *   ` r e p o r t e s `   e s   l a   v i s t a   m %� s   c o s t o s a   e n   c %� l c u l o   l o c a l   y   d e p e n d e   d e   v a r i a s   l i s t a s ;   c o n v i e n e   c a r g a r l o   b a j o   d e m a n d a   y   m o s t r a r   ,%� c a l c u l a n d o ,%W%  p o r   s e c c i o n e s .  
  
 # # #   3 . 3   D e u d a   f u n c i o n a l   y a   d o c u m e n t a d a   ( n o   r e s u e l t a   e n   e s t a   r o n d a )  
  
 D e   ` I N F O R M E - R E V I S I O N - 2 0 2 6 - 1 2 - 1 4 . m d `   y   ` P E N D I E N T E S . m d ` :  
  
 1 .   * * ` V o l u n t a r i o A c t i v i d a d e s . g s `   n o   e s t %�   d e s p l e g a d o * *   e n   p r o d u c c i %%n :   l a   t r a n s i c i %%n   ,%� a s i s t i %%  �� �   c a n c e l a d o ,%W%  f a l l a   d e s d e   ,%� A s i s t i %%,%W%.  
 2 .   * * G o o g l e   F o r m   d e   v o l u n t a r i a d o * *   n o   p i d e   d o m i c i l i o ,   c %%d i g o   p o s t a l   n i   i n t e r %#s   e n   e v e n t o s :   c o l u m n a s   s i e m p r e   v a c %� a s .  
 3 .   * * F i c h a s   a n t i g u a s * *   a p r o b a d a s   a n t e s   d e l   c a m b i o   n o   r e c u p e r a n   d a t o s   d e   s u   r e s p u e s t a   o r i g i n a l ;   r e q u i e r e   p a s a d a   %Q%n i c a   d e   r e p a r a c i %%n   c o n   c o p i a   p r e v i a .  
 4 .   * * A v i s o   d e   D N I   d u p l i c a d o * *   a n t e s   d e   a p r o b a r ,   e n   l u g a r   d e   e r r o r   g e n %#r i c o   d e l   b a c k e n d .  
 5 .   * * Q u i t a r   d e   t o d a s   l a s   s e s i o n e s   d e   u n   e v e n t o * *   e n   u n   s o l o   p a s o .  
 6 .   * * A p r o b a c i %%n   r e a l   d e   s o l i c i t u d e s * *   n o   v e r i f i c a d a   e n d - t o - e n d   p o r q u e   e n v %� a   c o r r e o   a   l a   p e r s o n a .  
 7 .   * * B a c k e n d   d e   p e r m i s o s   d e   ` v o l u n t a r i o ` * *   ( c a m b i o s   l o c a l e s   d e   ` S y n c C o m u n . g s ` / ` C o d e . g s ` )   p e n d i e n t e   d e   d e s p l i e g u e   m a n u a l   e n   A p p s   S c r i p t .  
  
 - - -  
  
 # #   4 .   P o r   q u %#  v a   l e n t a   l a   i n t e r a c c i %%n   ( c a u s a s   y   m e d i d a s )  
  
 # # #   4 . 1   L %� m i t e s   q u e   n o   s e   p u e d e n   e l i m i n a r  
  
 |   P l a t a f o r m a   |   L %� m i t e   |   C o n s e c u e n c i a   |  
 | - - - | - - - | - - - |  
 |   A p p s   S c r i p t   |   W e b   A p p   s i n   W e b S o c k e t ;   c a d a   p e t i c i %%n   H T T P   a r r a n c a   u n a   e j e c u c i %%n   ( 2 �� � 4   s   t %� p i c o s ,   m %� s   c o n   l i b r o   g r a n d e ) .   |   C a d a   e n d p o i n t   e x t r a   s e   n o t a ;   n o   e x i s t e   p u s h   s e r v i d o r �� � c l i e n t e   s a l v o   F C M .   |  
 |   A p p s   S c r i p t   |   6   m i n   p o r   e j e c u c i %%n ;   c u o t a s   d i a r i a s ;   ` r e a d S h e e t `   r e c o r r e   c e l d a s   e n   s e r i e .   |   U n   l o t e   d e   1 0   h o j a s   p u e d e   a c e r c a r s e   a   1 0 �� � 2 0   s ;   n o   c o n v i e n e   m e t e r   m %� s   d e   ~ 1 0   h o j a s   p o r   e j e c u c i %%n .   |  
 |   A p p s   S c r i p t   |   S i n   t r a n s a c c i o n e s   r e a l e s ;   e s c r i t u r a s   c a r a s   y   n o   i d e m p o t e n t e s   e n   s u b i d a s / c o r r e o s .   |   N o   s e   r e i n t e n t a n   P O S T ;   l a   U I   d e b e   e v i t a r   d o b l e s   e n v %� o s   y   d a r   f e e d b a c k   c l a r o .   |  
 |   G i t H u b   P a g e s   |   S o l o   e s t %� t i c o ,   s i n   b a c k e n d / S S R .   |   T o d o   c %� l c u l o   y   c a c h %#  v i v e n   e n   e l   n a v e g a d o r ;   e l   S W   e s   l a   %Q%n i c a   c a p a   r %� p i d a .   |  
 |   F C M   |   S i n   e n t r e g a   g a r a n t i z a d a ,   t o k e n s   c a d u c a n ,   i O S   r e q u i e r e   P W A   i n s t a l a d a ,   5 0 0   t o k e n s   p o r   l o t e   p r %� c t i c a m e n t e .   |   H a y   q u e   l i m p i a r   t o k e n s   y   a s u m i r   r e i n t e n t o s / a v i s o s   i n - a p p .   |  
 |   C O R S   G A S   |   S i n   p r e f l i g h t   f i a b l e .   |   T o k e n   e n   q u e r y ;   n o   u s a r   c a b e c e r a s   A u t h o r i z a t i o n   p o r   d e f e c t o .   |  
  
 # # #   4 . 2   E v i d e n c i a   m e d i d a   e n   l o c a l   ( n o   e s   l a t e n c i a   d e   p r o d u c c i %%n )  
  
 -   * * A r r a n q u e : * *   ` i n i c i o `   ( p e r f i l   +   2   l i s t a s   +   e s t a d o s / n o t a s )   +   ` e n c u e s t a s - d a t o s `   +   2   ` l i s t a s `   +   ` r e s p o n s e s `   +   ` s y n c `   +   ` e m a i l - s t a t u s ` .  
 -   * * R e f r e s c o   m a n u a l : * *   5   e j e c u c i o n e s :   ` e s t a d o s ` ,   ` n o t a s ` ,   ` l i s t a s `   ( 1 0   c l a v e s ) ,   ` l i s t a s `   ( 8   c l a v e s ) ,   ` e n c u e s t a s - d a t o s ` .   E n   p r o d u c c i %%n ,   s i   c a d a   ` l i s t a s `   t a r d a   ~ 8 �� � 1 5   s ,   e l   b o t %%n   ,%� A c t u a l i z a r ,%W%  p u e d e   t a r d a r   e s e   m %� x i m o   y   a d e m %� s   r e h a c e   l a   p a n t a l l a   c o m p l e t a .  
 -   * * N a v e g a c i %%n : * *   l a   m a y o r %� a   d e   r u t a s   n o   p i d e n   n a d a   s i   e l   h o m e   y a   c a r g %%  t o d o   ( e f e c t o   p o s i t i v o   d e   l a   c a c h %#  e n   m e m o r i a ) .   L a s   e x c e p c i o n e s :   ` w e b `   ( 5 ) ,   ` v o l u n t a r i o s `   ( 2 ) ,   ` a n i m a l e s `   ( ` g r u p o s ` ) ,   ` v o l u n t a r i o - e v e n t o s `   p o r   a l e r t a s .  
 -   * * C a c h %#: * *   ` l o c a l S t o r a g e `   c o n   T T L   d e   7   d %� a s   y   r e v a l i d a c i %%n   e n   s e g u n d o   p l a n o ;   e l   S W   u s a   c a c h e - f i r s t   p a r a   e s t %� t i c o s   y   n e t w o r k - f i r s t   p a r a   A P I .   L a   c a c h %#  n o   e s   e l   c u e l l o   a c t u a l ;   e l   c u e l l o   e s   e l   n %Q%m e r o   d e   e j e c u c i o n e s   G A S   y   l a   e s p e r a   b l o q u e a n t e .  
  
 # # #   4 . 3   C u e l l o s   c o n c r e t o s   y   s o l u c i %%n   p r o p u e s t a  
  
 1 .   * * R e f r e s c o   p o r   p a n t a l l a ,   n o   g l o b a l . * *  
       -   S u s t i t u i r   ` r e f r e s h D a t a `   p o r   ` r e f r e s c a r V i s t a A c t u a l ( ) ` :   c a l c u l a   l a s   c l a v e s   d e   ` _ v i s t a R e f r e s c o ( p a g e ) `   y   p i d e   s o l o   e s a s   l i s t a s   ( m %� s   ` e s t a d o s / n o t a s / e n c u e s t a s `   s o l o   s i   l a   v i s t a   l a s   u s a ) .  
       -   S i   e l   u s u a r i o   p u l s a   ,%� A c t u a l i z a r ,%W%  e n   ` a n i m a l e s ` ,   p e d i r   s o l o   ` a n i m a l e s `   +   ` g r u p o s `   +   l o   n e c e s a r i o ;   n o   l a s   1 8   l i s t a s .  
       -   M a n t e n e r   u n   m o d o   ,%� A c t u a l i z a r   t o d o ,%W%  s e c u n d a r i o   e n   e l   m e n %Q%  p a r a   o p e r a c i o n e s   e x c e p c i o n a l e s .  
       -   * * I m p a c t o   e s p e r a d o : * *   d e   5   e j e c u c i o n e s   a   1 �� � 2 ;   s e   m e d i r %�   c o n   e l   a r n %#s   l o c a l   a n t e s / d e s p u %#s .  
  
 2 .   * * Q u i t a r   l e c t u r a s   n o   c r %� t i c a s   d e l   a r r a n q u e . * *  
       -   ` e m a i l - s t a t u s ` :   c a r g a r   b a j o   d e m a n d a   a l   a b r i r   e l   a v i s o   d e   c o r r e o   o   e n   s e g u n d o   p l a n o   t r a s   3 �� � 5   s .  
       -   ` s y n c ` :   i n i c i a r   e l   p o l l   c u a n d o   e l   p e r f i l   e s t %#  r e s u e l t o   y   t r a s   e l   p r i m e r   r e n d e r ,   n o   e n   p a r a l e l o   c o n   ` i n i c i o ` .  
       -   A l e r t a s   ` v o l u n t a r i o - e v e n t o s ` :   s o l o   e n   e l   h o m e   o   a l   a b r i r   V o l u n t a r i a d o ;   n o   e n   c u a l q u i e r   p a n t a l l a .  
  
 3 .   * * E v i t a r   d o b l e   r e n d e r   a l   r e s o l v e r   p e r f i l . * *  
       -   S i   ` l o a d P a g e `   y a   p i n t %%  e s q u e l e t o   y   e l   p e r f i l   s o l o   c o n f i r m a   r o l   p e r m i t i d o ,   c o n t i n u a r   e l   r e n d e r   e n   c u r s o   s i n   s e g u n d a   l l a m a d a   a   ` r e n d e r F n ` ;   s i   e l   r o l   c a m b i a   y   l a   p %� g i n a   n o   e s   p e r m i t i d a ,   r e d i r i g i r   u n a   s o l a   v e z .  
  
 4 .   * * C a r g a   i n c r e m e n t a l   y   e s q u e l e t o s   p o r   s e c c i %%n * *   e n   l u g a r   d e   e s p e r a r   ` P r o m i s e . a l l `   d e   t o d o   e l   r e n d e r .   P r i m e r o   c a b e c e r a   y   d a t o s   e s e n c i a l e s ;   l u e g o   b l o q u e s   s e c u n d a r i o s   ( g r %� f i c a s ,   h i s t o r i a l e s ,   a l e r t a s )   c o n   s u   p r o p i o   e s t a d o .  
  
 5 .   * * S W   m %� s   a g r e s i v o   s o l o   p a r a   e s t %� t i c o s * *   y   ` s t a l e - w h i l e - r e v a l i d a t e `   p a r a   e l   s h e l l ,   m a n t e n i e n d o   A P I   n e t w o r k - f i r s t .   R e v i s a r   ` c a c h e : ' n o - s t o r e ' `   e n   G E T :   s e   p u e d e   m a n t e n e r   p a r a   d a t o s ,   p e r o   n o   d e b e   i m p e d i r   c a c h %#  d e   e s t %� t i c o s   ( y a   s e   s i r v e   d e s d e   C a c h e   S t o r a g e ) .   A c t u a l i z a r   ` C A C H E _ N A M E `   e n   c a d a   c a m b i o   d e   J S / C S S .  
  
 6 .   * * M e n o s   e s p e r a   p e r c i b i d a   e n   e s c r i t u r a s . * *  
       -   M a n t e n e r   o v e r l a y   s o l o   p a r a   o p e r a c i o n e s   d e s t r u c t i v a s   o   s u b i d a s ;   p a r a   g u a r d a d o s   n o r m a l e s ,   f e e d b a c k   e n   e l   b o t %%n / f i l a   ( p a t r %%n   y a   u s a d o   c o n   ` s i n C a r g a ` ) .  
       -   P a r a   a c c i o n e s   o p t i m i s t a s ,   b l o q u e a r   s o l o   l a   f i l a   y   o f r e c e r   ,%� D e s h a c e r ,%W%  l o c a l   m i e n t r a s   e l   P O S T   t e r m i n a .  
       -   M o s t r a r   t i e m p o   t r a n s c u r r i d o   y   p e r m i t i r   c e r r a r   e l   a v i s o   s i n   c a n c e l a r   l a   p e t i c i %%n .  
  
 7 .   * * R e u t i l i z a r   ` l i s t a s `   e n   l u g a r   d e   e n d p o i n t s   s u e l t o s * *   c u a n d o   u n a   p a n t a l l a   n e c e s i t a   2 +   c l a v e s ;   y   n o   p e d i r   l i s t a s   q u e   y a   e s t %#n   f r e s c a s   d e   ` i n i c i o ` .  
  
 - - -  
  
 # #   5 .   W e b   P u s h :   e s t a d o ,   m e n s a j e s   y   n u e v a s   a l e r t a s  
  
 # # #   5 . 1   C i r c u i t o   a c t u a l  
  
 -   F r o n t :   ` P u s h `   ( ` s r c / j s / p u s h . j s ` )   p i d e   p e r m i s o ,   o b t i e n e   t o k e n   F C M   y   l o   r e g i s t r a   c o n   ` p u s h - s u b s c r i b e ` ;   ` s w . j s `   r e c i b e   e l   m e n s a j e   d a t a - o n l y   y   p i n t a   l a   n o t i f i c a c i %%n   c o n   i c o n o ,   b a d g e ,   t a g   y   ` u r l ` .  
 -   B a c k e n d :   ` a p p s - s c r i p t / P u s h . g s `   g u a r d a   t o k e n s   e n   l a   h o j a   ` S u s c r i p c i o n e s ` ,   e n v %� a   p o r   F C M   v 1   y   b o r r a   t o k e n s   4 0 4 / 4 1 0 / i n v %� l i d o s .  
 -   R o l e s   c o n   p u s h :   ` a d m i n ` ,   ` c o o r d i n a d o r ` ,   ` v o l u n t a r i o ` ,   ` t e s o r e r i a `   e n   f r o n t e n d ;   l o s   a v i s o s   s e   f i l t r a n   p o r   r o l   e n   b a c k e n d .  
 -   A v i s o s   e x i s t e n t e s :  
     -   R e c o r d a t o r i o s   d i a r i o s   d e   h o y   ( ` e n v i a r P u s h R e c o r d a t o r i o s H o y ` ) .  
     -   N u e v a s   r e s p u e s t a s   d e   e n c u e s t a s :   p e r r o s ,   g a t o s ,   a c o g i d a   y   s o l i c i t u d   d e   v o l u n t a r i a d o   ( ` e n v i a r P u s h E n c u e s t a s N u e v a s ` ,   p o r   ` o n F o r m S u b m i t `   o   s o n d e o   c a d a   5   m i n ) .  
     -   N u e v a   s o l i c i t u d   d e   s o c i o   ( ` e n v i a r P u s h N u e v a S o l i c i t u d S o c i o ` ) .  
     -   A n i m a l   u r g e n t e   ( ` e n v i a r P u s h A n i m a l U r g e n t e ` ) .  
     -   C a m b i o   d e   f a s e   d e   a d o p c i %%n   y   d e   a c o g i d a   ( ` e n v i a r P u s h C a m b i o F a s e A d o p c i o n ` ,   ` e n v i a r P u s h C a m b i o F a s e A c o g i d a ` ) .  
     -   N u e v o   c a s o   d e   a d o p c i %%n   o   a c o g i d a   ( ` e n v i a r P u s h N u e v o C a s o A d o p c i o n ` ,   ` e n v i a r P u s h N u e v o C a s o A c o g i d a ` ) .  
     -   C o n t r a t o   f i r m a d o   o   d e v u e l t o   ( ` e n v i a r P u s h C o n t r a t o E s t a d o ` ) .  
     -   E v e n t o   d e   v o l u n t a r i a d o   2 4   h   a n t e s   ( ` e n v i a r P u s h E v e n t o s M a n a n a ` ,   t r i g g e r   d i a r i o ) .  
     -   P r u e b a s   m a n u a l e s   ( ` e n v i a r P u s h P r u e b a ` ,   ` e n v i a r P u s h P r u e b a E n c u e s t a ` ,   ` e n v i a r P u s h P r u e b a S o c i o ` ,   ` e n v i a r P u s h P r u e b a P l a n t i l l a ( t i p o ,   e m a i l ) `   p a r a   u n a   s o l a   p l a n t i l l a   y   u n   s o l o   e m a i l ) .  
  
 # # #   5 . 2   P r o b l e m a s   d e t e c t a d o s  
  
 1 .   * * M e n s a j e s   p o c o   a c c i o n a b l e s : * *   t %� t u l o s   g e n %#r i c o s   ( ,%� C a m b i o   d e   f a s e   ,%V%  A d o p c i %%n ,%W%)   y   c u e r p o   c o n   a n i m a l / f a s e ,   p e r o   s i n   n o m b r e   d e   p e r s o n a ,   c a s o ,   f e c h a   n i   s i g u i e n t e   a c c i %%n .   E n   m %%v i l   s e   v e   p o c o   a n t e s   d e   e x p a n d i r .  
 2 .   * * E n l a c e s   a   l i s t a d o s ,   n o   a   l a   f i c h a : * *   ` # a d o p c i o n e s ` ,   ` # a c o g i d a s ` ,   ` # a n i m a l e s `   a b r e n   l a   p a n t a l l a   p e r o   n o   e l   r e g i s t r o   c o n c r e t o ;   e l   u s u a r i o   t i e n e   q u e   b u s c a r l o .  
 3 .   * * T a g s   q u e   p u e d e n   s u s t i t u i r   a v i s o s   d i s t i n t o s : * *   ` g n - s o c i o - s o l i c i t u d `   e s   f i j o   ( v a r i a s   s o l i c i t u d e s   s e   p i s a n ) ;   ` g n - r e c - < i d > `   y   ` g n - e n c u e s t a - < i d > `   a g r u p a n   p o r   e n c u e s t a / r e c o r d a t o r i o ;   c o n v i e n e   d e c i d i r   s i   s e   q u i e r e   s u s t i t u i r   o   a c u m u l a r .  
 4 .   * * S i n   a c c i o n e s   e n   l a   n o t i f i c a c i %%n : * *   n o   h a y   b o t o n e s   ,%� V e r   f i c h a ,%W%  /   ,%� M a r c a r   l e %� d o ,%W%;   e l   c l i c   %Q%n i c o   e s   t o d a   l a   i n t e r a c c i %%n .  
 5 .   * * S i n   a v i s o   d e   f a l l o   d e   e n v %� o : * *   s i   F C M   d e v u e l v e   e r r o r ,   e l   b a c k e n d   d e v u e l v e   c o n t a d o r e s   p e r o   n a d i e   a v i s a   a l   e q u i p o ;   n o   h a y   l o g   v i s i b l e   d e   e n v %� o s   f a l l i d o s .  
 6 .   * * E n v %� o   s e c u e n c i a l   p o r   t o k e n : * *   ` e n v i a r P u s h A R o l e s `   r e c o r r e   t o k e n s   c o n   ` U r l F e t c h A p p . f e t c h `   u n o   a   u n o ;   c o n   m u c h o s   d i s p o s i t i v o s   o   l e n t i t u d   d e   F C M   s e   a c e r c a   a l   l %� m i t e   d e   6   m i n   y   b l o q u e a   a l   t r i g g e r .  
 7 .   * * T o k e n s   s i n   l i m p i e z a   p o r   a n t i g %]%e d a d / i n a c t i v i d a d : * *   s o l o   s e   b o r r a n   4 0 4 / 4 1 0 / i n v %� l i d o s ;   t o k e n s   v i v o s   p e r o   a b a n d o n a d o s   s i g u e n   r e c i b i e n d o   e n v %� o s .  
 8 .   * * C o b e r t u r a   i n c o m p l e t a : * *   f a l t a n   a v i s o s   p a r a   e v e n t o s   q u e   e l   e q u i p o   n e c e s i t a   ( s i g u i e n t e   s e c c i %%n ) .  
 9 .   * * P r i v a c i d a d : * *   e l   c u e r p o   d e   l a   n o t i f i c a c i %%n   p u e d e   m o s t r a r   n o m b r e s / D N I   o   d a t o s   s e n s i b l e s   e n   p a n t a l l a   b l o q u e a d a ;   h a y   q u e   l i m i t a r   e l   t e x t o   a   l o   i m p r e s c i n d i b l e .  
  
 # # #   5 . 3   M e j o r a s   c o n c r e t a s   d e   t e x t o  
  
 |   E v e n t o   |   T %� t u l o   p r o p u e s t o   |   C u e r p o   p r o p u e s t o   |   U R L   |  
 | - - - | - - - | - - - | - - - |  
 |   N u e v a   r e s p u e s t a   d e   e n c u e s t a   |   ` N u e v a   s o l i c i t u d   ,%V%  { t i p o } `   |   ` { n o m b r e }   ,%V%  { r e s u m e n } `   o   ` H a n   e n t r a d o   N   r e s p u e s t a s   n u e v a s . `   |   ` # e n c u e s t a s - * `   ( y   l u e g o   ` ? i d = `   p a r a   a b r i r   f i c h a )   |  
 |   S o l i c i t u d   d e   v o l u n t a r i a d o   |   ` N u e v a   s o l i c i t u d   d e   v o l u n t a r i a d o `   |   ` { n o m b r e }   q u i e r e   u n i r s e   a l   e q u i p o .   R e v i s a   s u s   d a t o s . `   |   ` # v o l u n t a r i o s - s o l i c i t u d e s `   |  
 |   C a m b i o   d e   f a s e   d e   a d o p c i %%n   |   ` A d o p c i %%n   ,%V%  { f a s e } `   |   ` { a n i m a l }   ,%V%  { p e r s o n a }   p a s %%  a   { f a s e } . `   |   ` # a d o p c i o n e s `   +   i d   d e   c a s o   |  
 |   C a m b i o   d e   f a s e   d e   a c o g i d a   |   ` A c o g i d a   ,%V%  { f a s e } `   |   ` { a n i m a l }   ,%V%  { f a m i l i a }   p a s %%  a   { f a s e } . `   |   ` # a c o g i d a s `   +   i d   d e   c a s o   |  
 |   A n i m a l   u r g e n t e   |   ` U r g e n t e   ,%V%  { a n i m a l } `   |   ` N e c e s i t a   a c o g i d a   o   a d o p c i %%n .   R e v i s a   l a   f i c h a . `   |   ` # a n i m a l e s `   +   i d   |  
 |   R e c o r d a t o r i o   d e   h o y   |   ` H o y :   { t i t u l o } `   |   ` { n o t a s } `   ( s i n   f e c h a   r e p e t i d a )   |   ` # a n i m a l e s `   o   ` # d a s h b o a r d `   |  
 |   N u e v a   s o l i c i t u d   d e   s o c i o   |   ` N u e v a   s o l i c i t u d   d e   s o c i o `   |   ` { n o m b r e }   s o l i c i t a   a l t a .   R e v i s a   l a   s o l i c i t u d . `   |   ` # s o c i o s - s o l i c i t u d e s `   |  
 |   P r u e b a   |   ` N o t i f i c a c i %%n   d e   p r u e b a `   |   ` S i   v e s   e s t e   m e n s a j e ,   l o s   a v i s o s   f u n c i o n a n   e n   e s t e   d i s p o s i t i v o . `   |   ` # d a s h b o a r d `   |  
  
 C r i t e r i o s :   m %� x i m o   ~ 1 2 0   c a r a c t e r e s   v i s i b l e s ,   s i n   d a t o s   s e n s i b l e s   i n n e c e s a r i o s ,   t a g   e s t a b l e   p o r   e n t i d a d   ( ` g n - a d o p c i o n - < i d > - < f a s e > `   s i   s e   q u i e r e   s u s t i t u i r ,   o   ` g n - s o c i o - < i d > `   p a r a   n o   p i s a r ) .  
  
 # # #   5 . 4   N u e v a s   n o t i f i c a c i o n e s   p r o p u e s t a s   ( p o r   p r i o r i d a d )  
  
 1 .   * * N u e v o   c a s o   d e   a d o p c i %%n / a c o g i d a   c r e a d o * *   ( a v i s o   a   e q u i p o ;   i n c l u y e   a n i m a l   y   t i p o   d e   c a s o ,   s i n   n o m b r e s   d e   p e r s o n a s ) .  
 2 .   * * C o n t r a t o   f i r m a d o   o   d e v u e l t o * *   ( f i r m a   o n l i n e ,   P D F   r e c i b i d o   o   c a m b i o   d e   e s t a d o   d e l   c o n t r a t o ) .  
 3 .   * * D o c u m e n t o   r e q u e r i d o / r e c i b i d o * *   e n   v o l u n t a r i a d o   o   c a s o   ( e v i t a   r e v i s a r   m a n u a l m e n t e ) .  
 4 .   * * E v e n t o   d e   v o l u n t a r i a d o   p r %%x i m o * *   ( r e c o r d a t o r i o   2 4   h   a n t e s ;   n o   d e p e n d e   d e   l a   h o j a   d e   r e c o r d a t o r i o s   g e n e r a l e s ) .  
 5 .   * * A s i s t e n c i a / p l a z a   d e   e v e n t o : * *   c u p o   b a j o   o   e v e n t o   c e r r a d o .  
 6 .   * * S o l i c i t u d   d e   v o l u n t a r i a d o   a p r o b a d a / r e c h a z a d a * *   ( a v i s o   a l   e q u i p o   o   a   l a   p e r s o n a   s i   h a y   c a n a l ) .  
 7 .   * * E r r o r   o   f i n   d e l   d e p l o y   w e b * *   ( a v i s a r   s o l o   a   a d m i n / c o o r d i n a c i %%n ;   h o y   e l   e s t a d o   e s t %�   e n   U I ) .  
 8 .   * * T o k e n   p u s h   c a d u c a d o / f a l l o   r e i t e r a d o * *   ( a v i s o   i n t e r n o   s o l o   a d m i n ;   n o   a l   u s u a r i o   f i n a l ) .  
  
 H a y   q u e   d e f i n i r   p a r a   c a d a   u n a :   r o l   d e s t i n a t a r i o ,   f r e c u e n c i a ,   s i   s u s t i t u y e   ( ` t a g ` )   o   a c u m u l a ,   y   t e x t o   e x a c t o .   S e   p r o b a r %� n   p r i m e r o   c o n   f u n c i o n e s   d e   p r u e b a   e n   A p p s   S c r i p t   y   u n   s o l o   d i s p o s i t i v o ,   n u n c a   c o n   ` e n v i a r P u s h A T o d o s `   m a s i v o   s i n   a u t o r i z a c i %%n .  
  
 # # #   5 . 5   M e j o r a s   t %#c n i c a s   p u s h  
  
 -   E n v i a r   e n   * * l o t e s   c o n t r o l a d o s * *   c o n   p r e s u p u e s t o   d e   t i e m p o   ( p o r   e j e m p l o ,   p a r a r   a   l o s   4   m i n   y   d e v o l v e r   r e s u m e n ) ,   y   n o   i t e r a r   5 0 0   t o k e n s   s i n   c o n t r o l .  
 -   R e g i s t r a r   e n   u n a   h o j a   ` P u s h L o g `   ( f e c h a ,   e v e n t o ,   r o l ,   e n v i a d o s ,   e r r o r e s )   o   r e u t i l i z a r   a u d i t o r %� a ,   p a r a   o p e r a c i %%n .  
 -   L i m p i a r   t o k e n s   i n a c t i v o s   p o r   f e c h a   ( ` a c t u a l i z a d o `   >   9 0   d %� a s )   t r a s   a v i s o .  
 -   A %�%a d i r   ` a c t i o n s `   e n   ` s h o w N o t i f i c a t i o n `   ( p o r   e j e m p l o   ,%� A b r i r ,%W%)   s o l o   s i   s e   p r u e b a   e n   A n d r o i d / C h r o m e   y   s i n   d u p l i c a r   n o t i f i c a c i %%n .  
 -   D e e p - l i n k s   a   f i c h a :   a m p l i a r   ` G N _ N A V E G A R ` / r o u t e r   p a r a   a c e p t a r   ` # r u t a ? i d = . . . `   y   a b r i r   l a   f i c h a   c o r r e s p o n d i e n t e   t r a s   c a r g a r   l a   l i s t a .  
 -   E v i t a r   d u p l i c a d o s :   r e v i s a r   ` o n F o r m S u b m i t `   +   s o n d e o   s i m u l t %� n e o s   y   u s a r   ` L o c k S e r v i c e `   ( y a   e x i s t e )   m %� s   u n a   c l a v e   d e   e v e n t o .  
  
 - - -  
  
 # #   6 .   P l a n   p o r   f a s e s   ( t e s t   l o c a l   p r i m e r o   y   d e s p u %#s   p r o d u c c i %%n )  
  
 R e g l a   c o m %Q%n   p a r a   t o d a s   l a s   f a s e s :  
  
 1 .   * * A n t e s   d e   t o c a r   c %%d i g o   d e   p r o d u c c i %%n * * ,   e l   c a m b i o   d e b e   t e n e r   t e s t   l o c a l   o   a m p l i a c i %%n   d e l   a r n %#s   y   p a s a r   ` n p m   r u n   a u d i t a r : l o c a l `   +   l o s   t e s t s   u n i t a r i o s   a f e c t a d o s .  
 2 .   * * N u n c a * *   u s a r   d a t o s   r e a l e s   p a r a   p r o b a r   e s c r i t u r a s ;   u s a r   m o c k   l o c a l ,   ` Z Z   T E S T `   s o l o   s i   e l   u s u a r i o   l o   a u t o r i z a   e x p r e s a m e n t e   y   c o n   l i m p i e z a ,   o   l e c t u r a   s i n   e s c r i t u r a .  
 3 .   * * S u b i d a   a   p r o d u c c i %%n   s o l o   c o n   p e r m i s o   e x p l %� c i t o * *   d e l   u s u a r i o .   S i   h a y   b a c k e n d   ` . g s ` ,   h a y   q u e   d e s p l e g a r l o   m a n u a l m e n t e   e n   A p p s   S c r i p t   ( e l   r e p o   n o   l o   d e s p l i e g a   s o l o ) .  
 4 .   C a d a   c a m b i o   d e   J S / C S S   s u b e   ` C A C H E _ N A M E `   e n   ` s r c / s w . j s ` .  
 5 .   S i   f a l l a   u n   t e s t ,   s e   c o r r i g e   l a   c a u s a ;   n o   s e   d e b i l i t a   l a   c o m p r o b a c i %%n .  
  
 # # #   F a s e   0   �� �   L %� n e a   b a s e   y   a r n %#s   l o c a l   ( h e c h a   e n   e s t a   r o n d a )  
  
 -   [ x ]   I n v e n t a r i o   d e   3 6   p a n t a l l a s   ( 3 5   r u t a s )   y   5   r o l e s .  
 -   [ x ]   A r n %#s   ` s c r i p t s / a u d i t o r i a - l o c a l - u i . m j s `   +   ` n p m   r u n   a u d i t a r : l o c a l `   ( s o l o   p e r m i t e   e l   o r i g e n   l o c a l   p r o p i o ) .  
 -   [ x ]   L %� n e a   b a s e   g u a r d a d a   e n   ` t e s t - r e s u l t s / a u d i t o r i a - l o c a l . j s o n `   ( i g n o r a d o   p o r   g i t ) .  
 -   [ x ]   P r i m e r o s   a v i s o s :   2   c a u s a s ,   6   v i s t a s .  
 -   * * T e s t   l o c a l : * *   ` n p m   r u n   a u d i t a r : l o c a l `   ( d e b e   t e r m i n a r   c o n   c %%d i g o   0 ;   l o s   a v i s o s   c o n o c i d o s   q u e d a n   l i s t a d o s ) .  
 -   * * C r i t e r i o   d e   s a l i d a : * *   l %� n e a   b a s e   r e p r o d u c i b l e   y   s i n   p e t i c i o n e s   r e a l e s .  
 -   * * P r o d u c c i %%n : * *   n o   a p l i c a .  
  
 # # #   F a s e   1   �� �   C o r r e c c i o n e s   U I / U X   d e   b a j o   r i e s g o   ( c o m p l e t a d a ,   1 5 / 1 2 / 2 0 2 6 )  
  
 O b j e t i v o :   q u i t a r   a v i s o s   y   p u l i r   p a n t a l l a s   s i n   t o c a r   a r q u i t e c t u r a .  
  
 1 .   [ x ]   C o r r e g i r   A - 0 1   ( e n l a c e   ,%� l a   w e b   p %Q%b l i c a ,%W%  c o n   a l t o   �� � 2 4   p x )   y   A - 0 2   ( p u n t o s   d e   g r %� f i c a   i n f o r m a t i v o s ,   s i n   ` r o l e = b u t t o n ` / ` t a b i n d e x ` ;   l i s t a   ` s r - o n l y `   p a r a   l e c t o r e s   d e   p a n t a l l a ) .  
 2 .   [ x ]   A %�%a d i r   C T A   e n   e s t a d o s   v a c %� o s   q u e   f a l t a b a n :   A n i m a l e s ,   F a m i l i a s   d e   a c o g i d a ,   D o n a c i o n e s   y   L i s t a   n e g r a   ( S o c i o s   y   V o l u n t a r i a d o   y a   l o   t e n %� a n ) .  
 3 .   [ x ]   C a b e c e r a   m %%v i l   d e   f i c h a   y   s t e p p e r :   l a   c a b e c e r a   y a   e n v u e l v e   s i n   d e s b o r d e s   ( 0   a v i s o s   e n   l a   a u d i t o r %� a )   y   e l   s t e p p e r   * * c e n t r a   l a   f a s e   a c t u a l * *   a l   a b r i r   l a   f i c h a   ( ` _ c e n t r a r F a s e A c t u a l ` ) ,   s i n   m o v e r   l a   p %� g i n a .   T e s t :   ` t e s t s / f i c h a - s t e p p e r - m o v i l . t e s t . j s ` .  
 4 .   [ x ]   M a r c a   d e   f r e s c u r a   e n   l a   b a r r a   s u p e r i o r :   ,%� A c t u a l i z a n d o �� � ,%W%  d u r a n t e   e l   r e f r e s c o   y   ,%� A c t u a l i z a d o   a h o r a   /   h a c e   X   m i n   /   h a c e   X   h ,%W%;   o c u l t a   e n   m %%v i l   p a r a   n o   a p r e t a r   l a   b a r r a .  
 5 .   [ x ]   B o r r a d o r   a u t o m %� t i c o   e n   f o r m u l a r i o s   l a r g o s   ( ` _ b o r r a d o r P r e p a r a r `   y   f a m i l i a ) :   s e   g u a r d a   e n   ` l o c a l S t o r a g e `   p o r   c u e n t a   ( ` u i d ` )   y   f o r m u l a r i o ,   c a d u c a   a   l o s   7   d %� a s ,   n o   g u a r d a   c o n t r a s e %�%a s   n i   a r c h i v o s   y   o f r e c e   * * R e s t a u r a r / D e s c a r t a r * *   e n   v e z   d e   p i s a r   l o s   d a t o s   d e l   b a c k e n d .   S e   p u r g a   a l   c a m b i a r   d e   c u e n t a   y   a l   e n v i a r   e l   f o r m u l a r i o .   T e s t :   ` t e s t s / b o r r a d o r e s - f o r m u l a r i o . t e s t . j s ` .  
 6 .   [ x ]   ,%� D e s h a c e r ,%W%  d e s d e   e l   a v i s o   a l   c a m b i a r   e l   e s t a d o   d e   u n a   s o l i c i t u d   ( ` d e s h a c e r E s t a d o ` ) :   s o l o   r e v i e r t e   s i   e l   e s t a d o   s i g u e   s i e n d o   e l   q u e   d e j %%  e l   c a m b i o ;   s i   o t r a   p e r s o n a   y a   l o   m o v i %%,   n o   p i s a   n a d a .   E l   s n a c k b a r   a d m i t e   a c c i %%n   ( ` s h o w S n a c k b a r ( m s g ,   t i p o ,   {   a c t i o n   } ) ` ) .   T e s t :   ` t e s t s / d e s h a c e r - e s t a d o . t e s t . j s ` .  
  
 -   * * T e s t   l o c a l : * *   ` n p m   r u n   a u d i t a r : l o c a l `   ( 0   a v i s o s   d e   t a m a %�%o ) ,   t e s t s   u n i t a r i o s   d e   d a s h b o a r d / U I   a f e c t a d o s ;   p r u e b a   d e   q u e   e l   b o r r a d o r   n o   s e   m e z c l a   e n t r e   u s u a r i o s   ( ` u i d ` ) .  
 -   * * P r o d u c c i %%n : * *   t r a s   p e r m i s o ,   s u b i r   y   e j e c u t a r   ` n p m   r u n   a u d i t a r : u i `   ( l e c t u r a )   y   c o m p r o b a r   u n a   p a n t a l l a   r e a l   d e   c a d a   c a m b i o .  
 -   * * R i e s g o : * *   b a j o .  
  
 # # #   F a s e   2   �� �   R e n d i m i e n t o   p e r c i b i d o   y   r e f r e s c o   p o r   p a n t a l l a  
  
 O b j e t i v o :   a t a c a r   l a   l e n t i t u d   r e a l   s i n   c a m b i a r   c o n t r a t o s .  
  
 * * H e c h o   y   d e s p l e g a d o   ( 1 5 / 1 2 / 2 0 2 6 ) : * *   r e f r e s c o   m a n u a l   p o r   p a n t a l l a   ( p u n t o   1 ) ,   s o n d e o   ` s y n c `   c a d a   1 0   s   c o n   a c t i v i d a d   y   5   s   t r a s   c a m b i o s   ( y   s i n   l a n z a r l o   m i e n t r a s   h a y   u n   f o r m u l a r i o   g u a r d a n d o ) ,   e l i m i n a d o   e l   ` e s t a d o s `   d u p l i c a d o   d e l   h o m e ,   o v e r l a y   g l o b a l   r e s e r v a d o   a   b o r r a d o s / s u b i d a s   y   f u e r a   d e   l o s   g u a r d a d o s   n o r m a l e s ,   p r i m e r   ` s y n c `   y   ` e m a i l - s t a t u s `   p o s p u e s t o s ,   s i n   d o b l e   r e n d e r   a l   r e s o l v e r   e l   p e r f i l ,   ` v o l u n t a r i o - e v e n t o s `   s o l o   e n   s u s   p a n t a l l a s   y   g r u p o s / e v e n t o s   d e   ` w e b `   c a r g a d o s   a l   a b r i r   s u   p e s t a %�%a   ( r e f r e s c o   d e l   g e s t o r :   d e   4 / 5   a   2 / 5   p e t i c i o n e s ) .   * * C u a r t o   p u n t o   ( c a r g a   p o r   b l o q u e s ) : * *   e l   h o m e   y a   p i n t a   c a b e c e r a   l i g e r a   y   c o m p l e t a   g r %� f i c a s / h i s t %%r i c o s   d e s p u %#s ;   e l   g e s t o r   w e b   u s a   e s q u e l e t o   p r o p i o   p a r a   l a   p e s t a %�%a   s e c u n d a r i a ;   e n c u e s t a s ,   r e p o r t e s ,   a c t i v i d a d ,   d o n a c i o n e s ,   a l m a c %#n   y   a p a d r i n a m i e n t o s   p i n t a n   c a b e c e r a   r e a l   y   e s q u e l e t o s   p o r   b l o q u e   ( ` _ c a b e c e r a C o n B l o q u e s ` ) .   * * P u n t o   8   ( p r e c o n n e c t / d e f e r ) : * *   a p l i c a d o   e l   1 6 / 1 2 / 2 0 2 6 :   p r e c o n n e c t   a   A p p s   S c r i p t   y   F i r e b a s e   y   t o d o s   l o s   s c r i p t s   d e l   b o d y   c o n   ` d e f e r `   e n   e l   m i s m o   o r d e n   ( C S P   i n t a c t a ) .  
  
 1 .   R e f r e s c o   p o r   v i s t a :   ` r e f r e s c a r V i s t a A c t u a l ( ) `   b a s a d o   e n   ` _ v i s t a R e f r e s c o ( p a g e ) ` ;   b o t %%n   ,%� A c t u a l i z a r ,%W%  d e   l a   c a b e c e r a   s o l o   r e f r e s c a   l o   n e c e s a r i o .   D e j a r   ,%� A c t u a l i z a r   t o d o ,%W%  c o m o   a c c i %%n   s e c u n d a r i a .  
 2 .   M o v e r   ` e m a i l - s t a t u s `   y   e l   p r i m e r   ` s y n c `   f u e r a   d e l   a r r a n q u e   c r %� t i c o ;   p o s p o n e r   ` v o l u n t a r i o - e v e n t o s `   a   l a s   p a n t a l l a s   q u e   l o   u s a n .  
 3 .   E v i t a r   d o b l e   r e n d e r   a l   r e s o l v e r   p e r f i l .  
 4 .   C a r g a   p o r   b l o q u e s   c o n   e s q u e l e t o   i n d e p e n d i e n t e   ( c a b e c e r a   p r i m e r o ,   g r %� f i c a s / h i s t %%r i c o s   d e s p u %#s ) .  
 5 .   R e v i s a r   e l   p o l l i n g :   n o   l a n z a r   ` s y n c `   m i e n t r a s   h a y a   u n   g u a r d a d o   o   r e n d e r   e n   c u r s o ;   a g r u p a r   c a m b i o s   d e   v e r s i %%n   y   p a u s a r   e n   p e s t a %�%a   o c u l t a   ( y a   s e   h a c e ) .  
 6 .   R e d u c i r   p e t i c i o n e s   d e   ` w e b ` :   c a r g a r   e v e n t o s / g r u p o s   s o l o   a l   a b r i r   s u s   p e s t a %�%a s   o   t r a s   p i n t a r   a n i m a l e s ;   ` w e b - d e p l o y - e s t a d o `   s o l o   p a r a   a d m i n / c o o r d i n a c i %%n .  
 7 .   A c t u a l i z a r   ` C A C H E _ N A M E `   y   m e d i r   a n t e s / d e s p u %#s   c o n   e l   a r n %#s   l o c a l   ( p e t i c i o n e s   p o r   r u t a ,   a r r a n q u e   y   r e f r e s c o ) .  
 8 .   O p c i o n a l :   ` < l i n k   r e l = p r e c o n n e c t > ` / d e f e r   d e   s c r i p t s   n o   c r %� t i c o s ;   n o   r o m p e r   C S P .  
  
 -   * * T e s t   l o c a l : * *   a m p l i a r   e l   a r n %#s   p a r a   a f i r m a r   p r e s u p u e s t o s :   a r r a n q u e   �� � 5   p e t i c i o n e s ,   r e f r e s c o   d e   p %� g i n a   �� � 2   e j e c u c i o n e s ,   ` v o l u n t a r i o - e v e n t o s `   n o   s e   p i d e   f u e r a   d e   s u   %� m b i t o ;   ` n p m   r u n   a u d i t a r : l o c a l `   +   t e s t s   d e   ` a r r a n q u e - i n i c i o ` ,   ` a n i m a l e s - r e f r e s h - f a s e 1 ` ,   ` w e b - * ` ,   ` a p i ` .  
 -   * * C r i t e r i o : * *   n i n g u n a   r u t a   c o n   r e g r e s i %%n   d e   o v e r f l o w / c o n s o l a ;   m e j o r a   m e d i d a   e n   p e t i c i o n e s ,   n o   s o l o   p e r c i b i d a .  
 -   * * P r o d u c c i %%n : * *   t r a s   p e r m i s o ,   d e s p l e g a r   f r o n t e n d   ( y   b a c k e n d   s i   s e   a %�%a d e   a l g %Q%n   e n d p o i n t ) ,   m e d i r   c o n   ` a u d i t a r : u i `   y   r e v i s a r   t i e m p o s   r e a l e s   e n   2 �� � 3   p a n t a l l a s ;   c o m p a r a r   c o n   l a   l %� n e a   b a s e   l o c a l   s i n   p r o m e t e r   c i f r a s   d e   p r o d u c c i %%n   n o   m e d i d a s .  
 -   * * R i e s g o : * *   m e d i o   ( c a c h %#/ s y n c ) ;   r e q u i e r e   p r o b a r   c a m b i o s   a j e n o s   y   e d i c i %%n   c o n c u r r e n t e .  
  
 # # #   F a s e   3   �� �   M e n s a j e s   p u s h   y   n u e v a s   a l e r t a s  
  
 O b j e t i v o :   q u e   c a d a   n o t i f i c a c i %%n   d i g a   q u %#  p a s a   y   a b r a   e l   s i t i o   c o r r e c t o .  
  
 1 .   [ x ]   U n i f i c a r   p l a n t i l l a s   d e   t e x t o   e n   ` P u s h . g s `   s e g %Q%n   ,%� 5 . 3   y   t a g s   p o r   e n t i d a d .   H e c h o   e n   l o c a l   ( 1 5 / 1 2 / 2 0 2 6 ) :   a v i s o s   a b r e n   ` # r u t a ? i d = . . . `   ( e n c u e s t a s ,   s o c i o s ,   a n i m a l e s ,   a d o p c i o n e s   y   a c o g i d a s ) ,   t e x t o s   c o r t o s   s i n   n o m b r e s   n i   D N I   y   t a g s   e s t a b l e s .   P r u e b a :   ` t e s t s / p u s h - b a c k e n d . t e s t . j s ` .   ` . g s `   s u b i d o s   p o r   e l   r e s p o n s a b l e   ( 1 5 / 1 2 / 2 0 2 6 ) ;   a v i s o s   r e a l e s   v e r i f i c a d o s   p a r a   n u e v o s   c a s o s   y   c o n t r a t o .  
 2 .   [ x ]   A %�%a d i r   d e e p - l i n k   a   f i c h a   ( ` # r u t a ? i d = . . . ` )   y   s o p o r t e   e n   r o u t e r / ` G N _ N A V E G A R ` ;   s i   n o   h a y   s e s i %%n ,   c o n s e r v a r   d e s t i n o .   H e c h o   e n   l o c a l   ( 1 5 / 1 2 / 2 0 2 6 ) :   ` A p p . _ p a r s e H a s h `   s e p a r a   r u t a   e   i d ;   ` D a s h b o a r d . a b r i r D e e p L i n k `   a b r e   f i c h a s   d e   e n c u e s t a s ,   a n i m a l e s ,   f a m i l i a s ,   a c o g i d a s ,   a d o p c i o n e s ,   s o c i o s ,   v o l u n t a r i a d o   y   e v e n t o s   a l   t e r m i n a r   d e   p i n t a r   l a   l i s t a ;   a l   v o l v e r   s e   l i m p i a   e l   ` ? i d = ` .   P r u e b a :   ` t e s t s / d e e p - l i n k s . t e s t . j s ` .   S u b i d o   y   d e s p l e g a d o   ( ` 3 e 1 a 8 9 5 ` ) .  
 3 .   [ x ]   I m p l e m e n t a r   2 �� � 3   a l e r t a s   n u e v a s   d e   m a y o r   v a l o r   ( ,%� 5 . 4 ) :   n u e v o   c a s o   d e   a d o p c i %%n / a c o g i d a ,   c o n t r a t o   f i r m a d o   o   d e v u e l t o   y   r e c o r d a t o r i o   d e   e v e n t o   2 4   h   a n t e s .   H e c h o   e n   l o c a l   ( 1 5 / 1 2 / 2 0 2 6 ) :   a v i s o s   p a r a   ` a d m i n `   y   ` c o o r d i n a d o r ` ,   e n l a c e s   ` # r u t a ? i d = . . . ` ,   s i n   n o m b r e s   d e   p e r s o n a s ;   e l   r e c o r d a t o r i o   d e   e v e n t o s   u s a   u n   t r i g g e r   d i a r i o   y   l a   h o j a   ,%� E n v i a d o s ,%W%  p a r a   n o   r e p e t i r .   P r u e b a :   ` t e s t s / p u s h - b a c k e n d . t e s t . j s `   y   ` t e s t s / c o n t r a t o - f i r m a - o n l i n e - b a c k e n d . t e s t . j s ` .   ` . g s `   s u b i d o s   y   p r u e b a   r e a l   ( 1 5 / 1 2 / 2 0 2 6 )   c o n   u n   n a v e g a d o r   d e   p r u e b a   y   d a t o s   ` Z Z   T E S T ` :   r e c i b i d o s   ,%� N u e v o   c a s o   ,%V%  A d o p c i %%n ,%W%,   ,%� N u e v o   c a s o   ,%V%  A c o g i d a ,%W%,   ,%� C o n t r a t o   ,%V%  F i r m a d o ,%W%  y   ,%� C o n t r a t o   ,%V%  D e v u e l t o ,%W%,   c o n   e n l a c e s   c o r r e c t o s ;   d a t o s   b o r r a d o s .   E l   r e c o r d a t o r i o   d e   e v e n t o   2 4   h   e s t %�   c u b i e r t o   e n   l o c a l   y   p r o b a d o   e n   r e a l   ( 1 5 / 1 2 / 2 0 2 6 ) :   ` i n s t a l a r T r i g g e r P u s h E v e n t o s ( ) `   d e j %%  e l   t r i g g e r   d i a r i o   ` e n v i a r P u s h E v e n t o s M a n a n a `   a   l a s   1 0 : 0 0   y   ` e n v i a r P u s h E v e n t o s M a n a n a ( ) `   p r o c e s %%  e l   e v e n t o   ` Z Z   T E S T   R E C O R D A T O R I O   1 7 9 7 3 7 4 8 6 7 9 1 4 `   ( ` w e b _ 0 2 8 0 d d d c - 7 b 6 3 - 4 1 7 2 - b 0 e 0 - e a 3 c 2 e 4 5 7 0 5 8 ` ,   1 6 / 1 2   y   s e s i %%n   1 7 / 1 2 )   c o n   1   e v e n t o ,   2   e n v %� o s   a   t o k e n s   a c t i v o s   d e   ` a d m i n `   y   0   e r r o r e s ;   d e s p u %#s   s e   b o r r a r o n   e l   e v e n t o   y   l a   f i l a   d e   ` E n v i a d o s ` .  
 4 .   [ x ]   A %�%a d i r   r e s u m e n / l o g   d e   e n v %� o s   y   l i m p i e z a   d e   t o k e n s   a n t i g u o s ;   c o n t r o l a r   t i e m p o   e n   ` e n v i a r P u s h A R o l e s ` .   H e c h o   e n   l o c a l   ( 1 5 / 1 2 / 2 0 2 6 ) :   ` P u s h . g s `   g u a r d a   u n   r e s u m e n   p o r   e n v %� o   e n   l a   p e s t a %�%a   ` L o g `   ( t o t a l e s ,   e r r o r e s ,   l i m p i a d o s ,   p e n d i e n t e s ,   d u r a c i %%n   y   p r i m e r   e r r o r   s i n   t o k e n s ) ,   c o r t a   e l   e n v %� o   a   l o s   4   m i n   c o n   ` p e n d i e n t e s `   y   d e s a c t i v a   t o k e n s   a c t i v o s   c o n   m %� s   d e   9 0   d %� a s   s i n   a c t u a l i z a r ;   ` p u s h . j s `   r e n u e v a   l a   s u s c r i p c i %%n   a l   a b r i r   e l   p a n e l   ( ` C A C H E _ N A M E `   ` v 9 3 7 ` ) .   P r u e b a :   ` t e s t s / p u s h - b a c k e n d . t e s t . j s `   ( 4 9 / 4 9   c o n   c o n t r a t o   e n   l o c a l ) .   ` . g s `   s u b i d o s   p o r   e l   r e s p o n s a b l e   ( 1 5 / 1 2 / 2 0 2 6 ) ;   p e n d i e n t e   p r o b a r   e n   r e a l   l a   h o j a   ` L o g `   y   l a   l i m p i e z a .  
 5 .   [ x ]   A %�%a d i r   f u n c i o n e s   d e   p r u e b a   p a r a   c a d a   p l a n t i l l a   y   p r o b a r   c o n   u n   s o l o   t o k e n .   H e c h o   e n   l o c a l :   ` e n v i a r P u s h P r u e b a P l a n t i l l a ( t i p o ,   e m a i l ) `   c u b r e   t o d a s   l a s   p l a n t i l l a s   y   r e s t r i n g e   e l   e n v %� o   a   l o s   t o k e n s   a c t i v o s   d e   e s e   e m a i l ;   ` t e s t s / p u s h - b a c k e n d . t e s t . j s `   l o   c o m p r u e b a .   P r o b a d o   e n   p r o d u c c i %%n   e l   1 6 / 1 2 / 2 0 2 6   ( A p p s   S c r i p t   v e r s i %%n   2 8 5 )   c o n   e l   e m a i l   a u t o r i z a d o   ` g r a n a d o 9 2 @ g m a i l . c o m `   ( 3   t o k e n s   a c t i v o s ) :   r e c o r d a t o r i o ,   e n c u e s t a ,   s o c i o ,   a n i m a l ,   a d o p c i %%n   y   a c o g i d a ,   3 / 3   e n v i a d o s   y   0   e r r o r e s   c a d a   u n a ;   l a s   f u n c i o n e s   t e m p o r a l e s   d e   p r u e b a   s e   r e t i r a r o n   d e l   e d i t o r .  
  
 -   * * T e s t   l o c a l : * *   t e s t s   e s t %� t i c o s / u n i t a r i o s   d e   ` P u s h . g s `   ( p l a n t i l l a s ,   r o l e s ,   t a g s ,   l %� m i t e s   d e   l o n g i t u d ) ,   s i m u l a c i %%n   d e   p a y l o a d s   e n   ` s w . j s `   y   p r u e b a   d e l   d e e p - l i n k   e n   e l   a r n %#s   l o c a l .   ` n p m   r u n   a u d i t a r : l o c a l `   s i g u e   e n   v e r d e .  
 -   * * P r o d u c c i %%n : * *   r e q u i e r e   d e s p l e g a r   ` P u s h . g s `   m a n u a l m e n t e   ( y   ` a p p s s c r i p t . j s o n ` / s c o p e s   s i   c a m b i a n ) ,   e j e c u t a r   f u n c i %%n   d e   p r u e b a   c o n   u n   d i s p o s i t i v o   a u t o r i z a d o   y   v e r i f i c a r   q u e   l a   n o t i f i c a c i %%n   a b r e   l a   f i c h a   c o r r e c t a .   * * N o   e n v i a r   a   t o d o s   l o s   t o k e n s   c o m o   p r u e b a . * *  
 -   * * R i e s g o : * *   m e d i o   ( F C M   n o   g a r a n t i z a   e n t r e g a ;   i O S   s o l o   P W A   i n s t a l a d a ) .  
  
 # # #   F a s e   4   �� �   C o r r e c c i o n e s   f u n c i o n a l e s   y   d e u d a   d e   d a t o s  
  
 1 .   D e s p l e g a r   ` V o l u n t a r i o A c t i v i d a d e s . g s `   y   v e r i f i c a r   t r a n s i c i %%n   ,%� a s i s t i %%  �� �   c a n c e l a d o ,%W%  e n   e n t o r n o   d e   p r u e b a .  
 2 .   [ x ]   ~ ~ A %�%a d i r   c a m p o s   q u e   f a l t a n   a l   G o o g l e   F o r m   d e   v o l u n t a r i a d o   ( d o m i c i l i o ,   C P ,   i n t e r %#s   e n   e v e n t o s ) . ~ ~   D e s c a r t a d o   p o r   d e c i s i %%n   d e l   u s u a r i o   ( 1 6 / 1 2 / 2 0 2 6 ) :   e l   v o l u n t a r i o   e s t %�   b i e n   c o m o   e s t %� ;   n o   s e   a %�%a d e n   m %� s   c a m p o s .  
 3 .   [ x ]   R e p a r a c i %%n   d e   f i c h a s   a n t i g u a s   c o n   c o p i a   p r e v i a   d e   l a   h o j a   y   s c r i p t   d e   s o l o   l e c t u r a / e s c r i t u r a   c o n t r o l a d a ;   e j e c u t a r   p r i m e r o   e n   c o p i a .   H e c h o   e n   l o c a l :   ` r e p a r a r F i c h a s A n t i g u a s V o l u n t a r i o s ( ) `   ( s i m u l a c i %%n   p o r   d e f e c t o ) ,   c o n f i r m a c i %%n   ` {   a p l i c a r :   t r u e ,   c o n f i r m a r :   " R E P A R A R "   } ` ,   s o l o   r e l l e n a   h u e c o s   d e   f i c h a s   A C T I V O   y   p r u e b a   s o b r e   f i x t u r e   e n   ` t e s t s / v o l u n t a r i o s - r e p a r a c i o n . t e s t . j s ` .   S i m u l a c i %%n   e j e c u t a d a   e n   p r o d u c c i %%n   e l   1 6 / 1 2 / 2 0 2 6   ( A p p s   S c r i p t   v e r s i %%n   2 8 5 ) :   1 3   f i l a s   r e v i s a d a s ,   0   r e p a r a b l e s ,   0   c o n f l i c t i v a s ,   0   e r r o r e s ,   1 3   o m i t i d a s .   N o   s e   a p l i c %%  p o r q u e   n o   h a y   c a m b i o s   p e n d i e n t e s ;   s i n   e s c r i t u r a s   r e a l e s .  
 4 .   A v i s o   p r e v i o   d e   D N I   d u p l i c a d o   e n   a p r o b a c i %%n .  
 5 .   Q u i t a r   d e   t o d a s   l a s   s e s i o n e s   d e   u n   e v e n t o   e n   u n   p a s o .  
 6 .   R e v i s a r   d u p l i c a d o s   y   v a l i d a c i o n e s   d e   f o r m u l a r i o s   ( e m a i l ,   t e l %#f o n o ,   f e c h a s ) .  
  
 -   * * T e s t   l o c a l : * *   t e s t s   u n i t a r i o s   d e   c a d a   f l u j o ,   c o n   m o c k   d e   b a c k e n d ;   p a r a   l a   r e p a r a c i %%n ,   t e s t   s o b r e   f i x t u r e   l o c a l   y   p l a n   d e   r o l l b a c k .  
 -   * * P r o d u c c i %%n : * *   b a c k u p   e x p l %� c i t o ,   e j e c u c i %%n   c o n t r o l a d a   c o n   a u t o r i z a c i %%n ,   v e r i f i c a c i %%n   p o s t e r i o r   p o r   l e c t u r a   y   l i m p i e z a   d e   d a t o s   d e   p r u e b a .  
 -   * * R i e s g o : * *   a l t o   e n   r e p a r a c i %%n   d e   d a t o s ;   h a c e r l o   f u e r a   d e   h o r a r i o   y   c o n   c o p i a .  
  
 # # #   F a s e   5   �� �   V e r i f i c a c i %%n   y   c i e r r e   e n   p r o d u c c i %%n  
  
 1 .   C o n   p e r m i s o   e x p l %� c i t o :   c o m m i t / p u s h   d e   f r o n t e n d ,   d e s p l i e g u e   m a n u a l   d e   ` . g s `   e n   A p p s   S c r i p t   y   c o m p r o b a c i %%n   d e   v e r s i %%n   d e   b a c k e n d .  
 2 .   E j e c u t a r   ` n p m   r u n   a u d i t a r : u i `   ( s o l o   l e c t u r a )   y   c o m p a r a r   c o n   l a   l %� n e a   b a s e .  
 3 .   P r u e b a   m a n u a l   d e   f l u j o s   c r %� t i c o s   c o n   u s u a r i o   d e   p r u e b a :   l o g i n ,   n a v e g a c i %%n   p o r   r o l ,   r e f r e s c o   d e   u n a   l i s t a ,   g u a r d a d o   d e   u n   r e g i s t r o   d e   p r u e b a   c o n   l i m p i e z a ,   r e c e p c i %%n   d e   p u s h   e n   d i s p o s i t i v o   a u t o r i z a d o .  
 4 .   R e v i s a r   c o n s o l a ,   r e d   y   t i e m p o s   r e a l e s ;   d o c u m e n t a r   c u a l q u i e r   d e s v i a c i %%n .  
 5 .   A c t u a l i z a r   ` P E N D I E N T E S . m d ` / ` m e m o r y . m d `   y   c e r r a r   l a s   f a s e s   a p l i c a d a s .  
  
 - - -  
  
 # #   7 .   D e c i s i o n e s   c e r r a d a s   ( 1 5 / 1 2 / 2 0 2 6 ,   o p c i %%n   r e c o m e n d a d a )  
  
 1 .   * * P r i o r i d a d   d e l   r e f r e s c o : * *   e l   b o t %%n   ,%� A c t u a l i z a r ,%W%  r e f r e s c a   * * s o l o   l a   v i s t a   a c t u a l * * .   I m p l e m e n t a d o   y   d e s p l e g a d o ;   m e d i d o   e n   p r o d u c c i %%n :   1   p e t i c i %%n   e n   S o c i o s   ( 3 , 7   s ) .  
 2 .   * * E s c r i t u r a s   c o n   o v e r l a y : * *   s e   a c e p t a   q u i t a r   e l   o v e r l a y   g l o b a l   e n   g u a r d a d o s   n o r m a l e s   y   d e j a r   s o l o   b l o q u e o   d e   b o t %%n / f i l a ;   e l   o v e r l a y   q u e d a   p a r a   a c c i o n e s   d e s t r u c t i v a s   o   s u b i d a s .   * * I m p l e m e n t a d o   y   d e s p l e g a d o * *   e n   F a s e   2   ( ` A P I . _ c o n O v e r l a y ` ,   ` _ g u a r d a n d o `   s i n   o v e r l a y ,   ` c a m b i a r E s t a d o `   s o l o   c o n   s p i n n e r ) .  
 3 .   * * A l e r t a s   n u e v a s   ( F a s e   3 ) : * *   e n t r a n   l a s   t r e s   p r i m e r a s   d e   ,%� 5 . 4   ( n u e v o   c a s o   d e   a d o p c i %%n / a c o g i d a ,   c o n t r a t o   f i r m a d o   o   d e v u e l t o ,   r e c o r d a t o r i o   d e   e v e n t o   2 4   h   a n t e s )   p a r a   ` a d m i n `   y   ` c o o r d i n a d o r ` .   E l   r e s t o   q u e d a   e n   b a c k l o g .  
 4 .   * * P r i v a c i d a d   p u s h : * *   s i n   n o m b r e s   c o m p l e t o s ,   D N I   n i   d a t o s   s e n s i b l e s   e n   p a n t a l l a   b l o q u e a d a .   C o m o   m %� x i m o   n o m b r e   d e   p i l a   d e l   a n i m a l   y   t i p o   d e   a c c i %%n ;   e l   d e t a l l e   s e   v e   a l   a b r i r   l a   f i c h a   e n   e l   p a n e l .  
 5 .   * * R e p a r a c i %%n   d e   f i c h a s   a n t i g u a s : * *   s c r i p t   y   t e s t   l i s t o s ;   s i m u l a c i %%n   e j e c u t a d a   e n   p r o d u c c i %%n   e l   1 6 / 1 2 / 2 0 2 6 :   1 3   f i l a s ,   0   r e p a r a b l e s .   N o   s e   a p l i c %%  p o r q u e   n o   h a y   n a d a   q u e   c a m b i a r .   S i   a p a r e c e n   f i c h a s   a n t i g u a s   p e n d i e n t e s ,   r e p e t i r   l a   s i m u l a c i %%n   y   a p l i c a r   s o l o   c o n   c o p i a   p r e v i a ,   v e n t a n a   c o n t r o l a d a   y   c o n f i r m a c i %%n   ` {   a p l i c a r :   t r u e ,   c o n f i r m a r :   " R E P A R A R "   } ` .  
 6 .   * * D e s p l i e g u e   ` . g s ` : * *   e l   b a c k e n d   ` . g s `   s e   s u b e   m a n u a l m e n t e   e n   A p p s   S c r i p t ;   e l   1 6 / 1 2 / 2 0 2 6   s e   s u b i %%  y   d e s p l e g %%  p o r   e l   n a v e g a d o r   c o n   a u t o r i z a c i %%n   d e l   u s u a r i o   ( i m p l e m e n t a c i %%n   ,%� S a l u d   p u s h   a d m i n ,%W%,   v e r s i %%n   2 8 5 ) .   E l   f r o n t e n d   s e   p u b l i c a   c o n   p u s h   a   ` m a i n `   t r a s   p a s a r   t e s t s   y   C I .  
  
 - - -  
  
 # #   8 .   B a c k l o g   r e v i s a d o   ( 1 6 / 1 2 / 2 0 2 6 )  
  
 E l   b a c k l o g   U I / U X   y   e l   p l a n   d e   p u b l i c a c i o n e s   w e b   ( R e c u e r d o s ,   E v e n t o s ,   F i n a l   f e l i z )   s e   h a n   u n i f i c a d o   e n   ` d o c s / P L A N _ P U B L I C A C I O N E S _ Y _ B A C K L O G _ 2 0 2 6 - 1 2 - 1 6 . m d ` ,   q u e   e s   l a   h o j a   d e   r u t a   %Q%n i c a   p a r a   l a s   p r %%x i m a s   f a s e s .  
 

---

# B. Publicaciones y backlog — detalle completo

��>   * * R e s u m e n   u n i f i c a d o : * *   v e r   [ ` E S T A D O _ G E N E R A L . m d ` ] ( E S T A D O _ G E N E R A L . m d ) .   E s t e   d o c u m e n t o   c o n s e r v a   e l   d e t a l l e   d e   p u b l i c a c i o n e s   y   b a c k l o g .  
  
 #   P l a n   u n i f i c a d o   �� �   P u b l i c a c i o n e s   w e b   y   b a c k l o g   U I / U X  
  
 >   D o c u m e n t o   v i v o   ,%V%  2 0 2 6 - 1 2 - 1 6   ,%V%  R a m a   ` m a i n `   ,%V%  C a c h %#  a c t u a l   ` g n - e n c u e s t a s - v 9 4 4 `   ( l o c a l ;   p e n d i e n t e   d e   c o m m i t / p u s h )  
 >   E s t e   d o c u m e n t o   u n e   e l   * * p l a n   d e   p u b l i c a c i o n e s * *   ( R e c u e r d o s ,   E v e n t o s   y   F i n a l e s   f e l i c e s )   c o n   e l   * * b a c k l o g   U I / U X * *   q u e   q u e d %%  f u e r a   d e   ` d o c s / P L A N _ U I _ U X _ 2 0 2 6 - 1 2 - 1 5 . m d ` .  
 >   N o   c o n t i e n e   s e c r e t o s   n i   I D s   d e   h o j a s ;   e l   r e p o   e s   p %Q%b l i c o .  
 >   * * P 0   c e r r a d a   ( 1 6 / 1 2 / 2 0 2 6 ) : * *   c o n t r a t o   e n   ` d o c s / C O N T R A T O _ P U B L I C A C I O N E S _ 2 0 2 6 - 1 2 - 1 6 . m d `   y   e n t r e g a   e x t e r n a   e n   ` d o c s / E N T R E G A _ E X T E R N A _ M A I N _ P U B L I C A C I O N E S _ 2 0 2 6 - 1 2 - 1 6 . m d ` .  
  
 # #   1 .   A l c a n c e   y   e s t a d o  
  
 1 .   * * P l a n   d e   p u b l i c a c i o n e s   �� �   P 0 �� � P 5   i m p l e m e n t a d o s   e n   l o c a l   y   b a c k e n d   d e s p l e g a d o   ( v e r s i %%n   2 9 0 ,   1 6 / 1 2 / 2 0 2 6 ) ;   P 7   ( Q A   c o n   ` Z Z   T E S T ` )   e j e c u t a d a   e l   1 6 / 1 2 / 2 0 2 6 ;   P 6   ( e n t r e g a   e x t e r n a )   p e n d i e n t e . * *   P 0   f i j a   d e c i s i o n e s ,   c o n t r a t o   y   e n t r e g a   e x t e r n a ;   P 1 �� � P 5   i m p l e m e n t a n   e l   g e s t o r ,   e l   c a n a l   y   e l   v i s o r .   L a   Q A   ` Z Z   T E S T   2 0 2 6 1 2 1 6 1 8 3 4 2 2 `   s e   c o m p l e t %%  ( c r e a r ,   p u b l i c a r ,   o c u l t a r ,   r e t i r a r ,   r e s t a u r a r ,   e l i m i n a r   y   l i m p i e z a   e s t %� t i c a ) .   L a   m i g r a c i %%n   ` h i s t o r i a   �� �   r e c u e r d o `   n o   s e   a p l i c %%:   n o   h a y   h i s t o r i a s   r e a l e s   y   l a s   5   p u b l i c a c i o n e s   n o - a n i m a l   ( 1   r e c u e r d o   y   4   e v e n t o s   d e   p r u e b a )   s e   e l i m i n a r o n   p o r   A P I ;   e l   c a n a l   q u e d a   c o n   9 3   f i c h a s   d e   a n i m a l   y   0   e v e n t o s / r e c u e r d o s .   Q u e d a n   p e n d i e n t e s   e n   P 7   l a   r e v i s i %%n   m %%v i l / a c c e s i b i l i d a d   y   ` a u d i t a r : u i ` ;   e l   c o m m i t / p u s h   d e l   f r o n t e n d   y a   s e   r e a l i z %%  ( ` d 4 3 6 8 5 e ` ,   ` 5 6 7 a c b 0 ` ) .  
 2 .   * * B a c k l o g   U I / U X   �� �   B 1 ,   B 2   y   B 5   h e c h o s   y   d e s p l e g a d o s ;   B 3 �� � B 4   p e n d i e n t e s . * *   D e t a l l e   e n   l a   s e c c i %%n   5 .  
 3 .   E l   p l a n   ` d o c s / P L A N _ U I _ U X _ 2 0 2 6 - 1 2 - 1 5 . m d `   e s t %�   t e r m i n a d o ;   s u   ,%� 8   a p u n t a   a   e s t e   d o c u m e n t o .  
  
 R e g l a s   d e   t r a b a j o :   c a d a   f a s e   s e   h a c e   e n   l o c a l   c o n   p r u e b a s ,   s e   d e s p l i e g a   s o l o   c o n   a u t o r i z a c i %%n   y   s e   d o c u m e n t a   e n   ` m e m o r y . m d ` .   N o   s e   t o c a   e l   p r o y e c t o   e x t e r n o   ` C : \ U s e r s \ J o n E g \ D o c u m e n t s \ p r o y e c t o s \ m a i n `   d e s d e   e s t e   r e p o s i t o r i o .  
  
 # #   2 .   L %� m i t e s   q u e   c o n d i c i o n a n   e l   p l a n  
  
 -   * * G o o g l e   A p p s   S c r i p t   ( G A S ) : * *   6   m i n u t o s   p o r   e j e c u c i %%n   y   c u o t a s   d i a r i a s ;   s i n   W e b S o c k e t ;   c a d a   l e c t u r a   o   e s c r i t u r a   e x t r a   c u e s t a   t i e m p o .   N o   u s a r   p o l l i n g   p a r a   v i g i l a r   G i t H u b   A c t i o n s .   L o s   ` . g s `   s e   s u b e n   a   m a n o   a   A p p s   S c r i p t   y   n e c e s i t a n   u n a   v e r s i %%n   n u e v a   d e l   W e b   A p p .  
 -   * * G i t H u b   P a g e s / A c t i o n s : * *   e l   p a n e l   e s   e s t %� t i c o ;   e l   d e p l o y   s e   l a n z a   c o n   ` w o r k f l o w _ d i s p a t c h `   y   d e d u p e   e n   c a c h %#.   E l   f i n   d e l   w o r k f l o w   n o   v u e l v e   a l   b a c k e n d   s i n   w e b h o o k   o   e n d p o i n t   n u e v o .   E l   c r o n   d e   3 0   m i n   n o   e s   p u n t u a l .   C a d a   c a m b i o   d e   J S / C S S   s u b e   ` C A C H E _ N A M E `   e n   ` s r c / s w . j s ` .  
 -   * * C a n a l   p %Q%b l i c o : * *   l a   f u e n t e   d e   v e r d a d   e s   l a   h o j a   ` W e b P u b l i c a c i o n e s ` ;   e l   p a y l o a d   v i a j a   p o r   J S O N P / G E T   c o n   w h i t e l i s t   e s t r i c t a .   ` f i c h a `   e s   a d i t i v o ,   l %� m i t e   4 5 . 0 0 0   c a r a c t e r e s ,   s o l o   e n   d e t a l l e / p r e v i e w .   ` b o r r a d o r `   y   ` o c u l t o `   n o   s a l e n ;   ` r e t i r a d o `   r e s p o n d e   4 1 0   l %%g i c o   y   d e j a   l %� p i d a .  
 -   * * P r e r e n d e r : * *   g e n e r a   u n a   p %� g i n a   H T M L   y   u n a   e n t r a d a   d e   s i t e m a p   p o r   p u b l i c a c i %%n .   L o s   * * f i n a l e s   f e l i c e s   n o   d e b e n   t e n e r   f i c h a   p r o p i a * *   n i   e n t r a d a   e n   s i t e m a p   n i   l %� p i d a .  
 -   * * F C M : * *   e n t r e g a   b e s t - e f f o r t ;   u n   f a l l o   d e   a v i s o   n u n c a   d e b e   b l o q u e a r   g u a r d a d o s   n i   s u b i d a s .  
 -   * * D a t o s   y   p r i v a c i d a d : * *   s i n   m i g r a c i o n e s   n i   l i m p i e z a s   a u t o m %� t i c a s   s i n   c o p i a   p r e v i a .   N o   p u b l i c a r   d a t o s   p e r s o n a l e s   d e   a d o p t a n t e s   n i   f i c h a s   d e   a n i m a l e s   ` f a l l e c i d o `   c o m o   t i p o   ` a n i m a l ` .  
 -   * * R e p o   p %Q%b l i c o : * *   ` . e n v ` ,   ` s r c / j s / c o n f i g . j s ` ,   ` a p p s - s c r i p t / C o n f i g . g s `   y   e l   r e s t o   d e   ` a p p s - s c r i p t / * `   q u e d a n   f u e r a   d e   g i t .   L o s   ` . g s `   l o c a l e s   n o   v i a j a n   a l   c l o n a r   e n   o t r o   e q u i p o .  
  
 - - -  
  
 # #   3 .   P l a n   d e   p u b l i c a c i o n e s   ( p r o p u e s t a )  
  
 # # #   3 . 1   D i a g n %%s t i c o   a c t u a l  
  
 -   E l   g e s t o r   m e z c l a   E v e n t o s   e   H i s t o r i a s   e n   u n a   s o l a   p e s t a %�%a   y   e n   u n   %Q%n i c o   m o d a l .  
 -   E l   m o d a l   d e   e v e n t o   t i e n e   d e m a s i a d o s   c a m p o s   y   s e c c i o n e s   p l e g a d a s :   f e c h a / h o r a ,   s e s i o n e s ,   u b i c a c i %%n ,   o r g a n i z a d o r ,   i n s c r i p c i %%n ,   g a l e r %� a ,   v %� d e o s ,   d o c u m e n t o s ,   i c o n o s ,   C T A ,   e t i q u e t a s ,   p r e s e n t a c i %%n   d e   f i c h a   y   S E O .  
 -   E l   t i p o   ` h i s t o r i a `   s e   u s a   p a r a   c o s a s   d i s t i n t a s .   L a   w e b   e x t e r n a   i n t e n t a   s e p a r a r   f i n a l e s ,   e v e n t o s   y   r e c u e r d o s   p o r   t e x t o   d e   c a t e g o r %� a   o   t %� t u l o ;   e s o   n o   e s   f i a b l e .  
 -   F i n a l e s   f e l i c e s   n o   e x i s t e   c o m o   p u b l i c a c i %%n :   s e   d e r i v a   d e   h i s t o r i a s   o   a n i m a l e s   a d o p t a d o s .  
 -   E l   b a c k e n d   e x i g e   p o r t a d a ,   s l u g ,   c a t e g o r %� a ,   c o n t e n i d o   y   m e t a   d e s c r i p c i %%n   a   t o d o s   l o s   t i p o s .   U n   f i n a l   f e l i z   d e   f o t o   +   n o m b r e   n o   e n c a j a   e n   e s a s   r e g l a s .  
 -   E l   p r e r e n d e r   g e n e r a   u n a   f i c h a   H T M L   y   u n a   e n t r a d a   d e   s i t e m a p   p a r a   c a d a   p u b l i c a c i %%n .   U n   f i n a l   f e l i z   n o   d e b e   t e n e r   f i c h a   p r o p i a .  
 -   G r u p o s   e s   u n   t i p o   r e a l   y   n o   d e b e   d e s a p a r e c e r ,   a u n q u e   n o   e s t %#  e n   l a   l i s t a   d e   c u a t r o   t i p o s   p e d i d o s .  
  
 # # #   3 . 2   T i p o s   d e   p u b l i c a c i %%n   p r o p u e s t o s  
  
 |   T i p o   |   U s o   |   C a m p o s   p r i n c i p a l e s   |  
 | - - - | - - - | - - - |  
 |   ` a n i m a l `   |   F i c h a s   d e   a n i m a l e s   |   S e   m a n t i e n e   c o m o   e s t %�   |  
 |   ` a n i m a l _ g r u p o `   |   G r u p o s   |   S e   c o n s e r v a ;   p a s a   a   v i s t a   o   p e s t a %�%a   s e c u n d a r i a   d e n t r o   d e   A n i m a l e s   |  
 |   ` e v e n t o `   |   E v e n t o s   p %Q%b l i c o s   |   T %� t u l o ,   f e c h a / h o r a ,   d e s c r i p c i %%n   c o r t a ,   d e s c r i p c i %%n   l a r g a ,   p o r t a d a ;   g a l e r %� a   y   v %� d e o s   o p c i o n a l e s   |  
 |   ` r e c u e r d o `   |   H i s t o r i a s   y   r e c u e r d o s   |   T %� t u l o ,   d e s c r i p c i %%n   l a r g a ,   p o r t a d a ;   g a l e r %� a   y   v %� d e o s   o p c i o n a l e s   |  
 |   ` f i n a l _ f e l i z `   |   G a l e r %� a   d e   f i n a l e s   f e l i c e s   |   N o m b r e   d e l   a n i m a l   +   f o t o   |  
 |   ` v o l u n t a r i o _ e v e n t o `   |   C o n v o c a t o r i a s   i n t e r n a s   |   S e   c o n s e r v a   c o m o   e s t %�   |  
  
 -   L a s   f i l a s   a n t i g u a s   ` h i s t o r i a `   s e   t r a t a n   c o m o   ` r e c u e r d o `   p a r a   n o   p e r d e r   d a t o s .   * * N o   s e   c o n v i e r t e n   a u t o m %� t i c a m e n t e   e n   f i n a l e s   f e l i c e s . * *  
 -   ` a n i m a l _ g r u p o `   y   ` v o l u n t a r i o _ e v e n t o `   s e   c o n s e r v a n .  
  
 # # #   3 . 3   N a v e g a c i %%n   d e l   g e s t o r  
  
 P e s t a %�%a s   p r i n c i p a l e s ,   e n   e s t e   o r d e n :  
  
 1 .   * * A n i m a l e s * *   �� �   s e g m e n t o   ,%� F i c h a s   /   G r u p o s ,%W%.  
 2 .   * * E v e n t o s * * .  
 3 .   * * R e c u e r d o s * * .  
 4 .   * * F i n a l e s   f e l i c e s * * .  
  
 C a d a   p e s t a %�%a   t i e n e   s u   p r o p i a   a c c i %%n   p r i n c i p a l :  
  
 -   A n i m a l e s   �� �   ,%� P u b l i c a r   a n i m a l ,%W%  o   ,%� P u b l i c a r   g r u p o ,%W%.  
 -   E v e n t o s   �� �   ,%� N u e v o   e v e n t o ,%W%.  
 -   R e c u e r d o s   �� �   ,%� N u e v o   r e c u e r d o ,%W%.  
 -   F i n a l e s   f e l i c e s   �� �   ,%� N u e v o   f i n a l   f e l i z ,%W%.  
  
 D e s a p a r e c e   e l   s e l e c t o r   o c u l t o   d e   t i p o   d e n t r o   d e   ,%� M %� s   o p c i o n e s ,%W%.   C a d a   f o r m u l a r i o   e s   e s p e c %� f i c o   y   n o   u n a   p l a n t i l l a   %Q%n i c a   c o n   c a m p o s   e s c o n d i d o s .  
  
 # # #   3 . 4   F o r m u l a r i o s   s i m p l i f i c a d o s  
  
 # # # #   E v e n t o  
  
 -   * * B %� s i c o ,   s i e m p r e   v i s i b l e : * *   t %� t u l o   o b l i g a t o r i o ;   f e c h a   d e   i n i c i o   o b l i g a t o r i a ,   f e c h a   d e   f i n ,   t o d o   e l   d %� a   y   h o r a s ;   d e s c r i p c i %%n   c o r t a   o b l i g a t o r i a   ( m %� x i m o   1 6 0   c a r a c t e r e s ) ;   d e s c r i p c i %%n   l a r g a   o b l i g a t o r i a   c o n   e l   e d i t o r   v i s u a l ;   p o r t a d a   o b l i g a t o r i a   c o n   s u b i d a   y   r e c o r t e   c u a d r a d o ;   l u g a r   p r i n c i p a l   o p c i o n a l   c o m o   u n   %Q%n i c o   c a m p o ;   e s t a d o   d e   p u b l i c a c i %%n   ( b o r r a d o r   o   p u b l i c a d o ) .  
 -   * * A v a n z a d o ,   p l e g a d o   p o r   d e f e c t o : * *   m u l t i m e d i a   ( g a l e r %� a   y   v %� d e o s ) ;   l o g %� s t i c a   e   i n s c r i p c i %%n   ( d i r e c c i %%n ,   c i u d a d ,   U R L   o n l i n e ,   o r g a n i z a d o r ,   c o n t a c t o ,   p %Q%b l i c o ,   m o d a l i d a d ,   i n s c r i p c i %%n   y   s e s i o n e s ) ;   S E O   y   d i r e c c i %%n   w e b   ( s l u g ,   m e t a   t i t l e ,   m e t a   d e s c r i p t i o n   y   o p c i o n e s   d e   i n d e x a c i %%n ) ;   o p c i o n e s   ( e t i q u e t a s   y   C T A ) .  
  
 # # # #   R e c u e r d o  
  
 -   * * B %� s i c o : * *   t %� t u l o   o b l i g a t o r i o ;   d e s c r i p c i %%n   l a r g a   o b l i g a t o r i a ;   p o r t a d a   o p c i o n a l   p e r o   v i s i b l e   y   d e s t a c a d a   ( p r o p u e s t a ) ;   e s t a d o   d e   p u b l i c a c i %%n .  
 -   * * A v a n z a d o : * *   g a l e r %� a   y   v %� d e o s ;   S E O   y   d i r e c c i %%n   w e b ;   e t i q u e t a s   y   C T A .  
 -   N o   h a y   c a m p o   d e   d e s c r i p c i %%n   c o r t a .   P a r a   l i s t a d o s   y   S E O   s e   o b t i e n e   u n   e x t r a c t o   a u t o m %� t i c o   d e   l a   d e s c r i p c i %%n   l a r g a ,   l i m p i o   d e   H T M L   y   l i m i t a d o   a   1 6 0   c a r a c t e r e s .  
  
 # # # #   F i n a l   f e l i z  
  
 F o r m u l a r i o   m %� n i m o ,   s i n   s e c c i o n e s   a v a n z a d a s :  
  
 -   E l e g i r   ,%� A n i m a l   a d o p t a d o ,%W%  o   ,%� S u b i r   a   m a n o ,%W%.  
 -   E n   ,%� A n i m a l   a d o p t a d o ,%W%:   b u s c a d o r   d e   a n i m a l e s   c o n   e s t a d o   a d o p t a d o ;   a l   e l e g i r   u n o   s e   r e l l e n a n   n o m b r e   y   f o t o .  
 -   E n   ,%� S u b i r   a   m a n o ,%W%:   n o m b r e   y   f o t o .  
 -   V i s t a   p r e v i a   c u a d r a d a   y   b o t %%n   p r i n c i p a l   ,%� P u b l i c a r ,%W%;   o p c i %%n   s e c u n d a r i a   ,%� G u a r d a r   b o r r a d o r ,%W%.  
  
 R e g l a s :  
  
 -   S o l o   s e   m u e s t r a n   a n i m a l e s   a d o p t a d o s   y   d a t o s   m %� n i m o s :   n o m b r e ,   f o t o   y   e s p e c i e .  
 -   S i   e l   a n i m a l   n o   t i e n e   f o t o ,   s e   p i d e   s u b i r   u n a .  
 -   E l   n o m b r e   y   l a   f o t o   s e   p u e d e n   c o r r e g i r   a n t e s   d e   p u b l i c a r .  
 -   A l   p u b l i c a r ,   e l   a n i m a l   i n t e r n o   n o   s e   m o d i f i c a .  
 -   L a   f o t o   s e   g u a r d a   e n   l a   c a r p e t a   ` f i n a l e s - f e l i c e s ` .   S i   s e   r e u t i l i z a   l a   f o t o   d e l   a n i m a l ,   c o n v i e n e   c o p i a r l a   p a r a   q u e   e l   f i n a l   n o   d e p e n d a   d e   c a m b i o s   f u t u r o s   e n   s u   f i c h a .  
 -   N o   s e   p i d e n   s l u g ,   S E O ,   d e s c r i p c i %%n   c o r t a ,   d e s c r i p c i %%n   l a r g a ,   g a l e r %� a   n i   v %� d e o s .  
  
 # # # #   C a m p o s   q u e   s e   q u i t a n   d e   E v e n t o   y   R e c u e r d o  
  
 -   ,%� P r e s e n t a c i %%n   d e   l a   f i c h a ,%W%.  
 -   ,%� A r c h i v o s   y   d a t o s   e x t r a ,%W%  e   i c o n o s .  
 -   A t a j o s   d e   f e c h a   r e p e t i d o s .  
 -   E l   b l o q u e   r e d u n d a n t e   ,%� S e   r e l l e n a   s o l o ,%W%;   s e   s u s t i t u y e   p o r   u n a   l %� n e a   d e   r e s u m e n   d e l   S E O   a u t o m %� t i c o .  
 -   L o s   d a t o s   a n t i g u o s   q u e   e x i s t a n   e n   e s o s   c a m p o s   s e   c o n s e r v a n   e n   e l   b a c k e n d ,   a u n q u e   n o   s e   m u e s t r e n .  
  
 # # #   3 . 5   S E O   a u t o m %� t i c o  
  
 R e g l a s   %Q%n i c a s   p a r a   g e s t o r   y   b a c k e n d :  
  
 -   * * E v e n t o : * *   s l u g   ` s l u g ( t %� t u l o ) - A A A A - M M - D D `   u s a n d o   l a   f e c h a   d e   i n i c i o   d e l   e v e n t o ;   m e t a   t i t l e   =   t %� t u l o ;   m e t a   d e s c r i p t i o n   =   d e s c r i p c i %%n   c o r t a ;   i m a g e n   s o c i a l   =   p o r t a d a .   S i   c a m b i a   e l   t %� t u l o ,   l a   d e s c r i p c i %%n   c o r t a   o   l a   f e c h a ,   l o s   c a m p o s   a u t o m %� t i c o s   s e   a c t u a l i z a n .  
 -   * * R e c u e r d o : * *   s l u g   ` s l u g ( t %� t u l o ) ` ;   m e t a   t i t l e   =   t %� t u l o ;   m e t a   d e s c r i p t i o n   =   p r i m e r o s   1 6 0   c a r a c t e r e s   d e   l a   d e s c r i p c i %%n   l a r g a   s i n   H T M L ;   i m a g e n   s o c i a l   =   p o r t a d a .   M i s m a s   r e g l a s   d e   e d i c i %%n   m a n u a l   y   r e s t a b l e c i m i e n t o .  
 -   S i   u n a   p e r s o n a   e d i t a   e l   s l u g ,   m e t a   t i t l e   o   m e t a   d e s c r i p t i o n ,   e s e   c a m p o   d e j a   d e   s e r   a u t o m %� t i c o .   A p a r e c e   u n   b o t %%n   ,%� R e s t a b l e c e r   a u t o m %� t i c o ,%W%.  
 -   U n a   p u b l i c a c i %%n   y a   p u b l i c a d a   n o   c a m b i a   d e   U R L   s o l a   a l   c a m b i a r   l a   f e c h a ;   e l   s l u g   s e   c o n s e r v a   y   l o s   c a m b i o s   q u e d a n   e n   e l   h i s t o r i a l   d e   s l u g s .  
 -   S i   e l   s l u g   y a   e x i s t e ,   s e   a %�%a d e   ` - 2 ` ,   ` - 3 ` ,   e t c .  
 -   E l   b a c k e n d   d e b e   a p l i c a r   l a s   m i s m a s   r e g l a s   c u a n d o   f a l t e n   e s o s   c a m p o s ,   n o   s o l o   e l   f o r m u l a r i o .  
 -   E l   s l u g   d e   e v e n t o   u s a   l a   f e c h a   l o c a l   ( ` s t a r t D a t e ` ) ,   n o   u n a   f e c h a   c o n v e r t i d a   a   U T C .  
  
 # # #   3 . 6   C a n a l   p %Q%b l i c o ,   v i s o r   y   w e b   e x t e r n a  
  
 -   A %�%a d i r   ` r e c u e r d o `   y   ` f i n a l _ f e l i z `   a   ` W E B _ T I P O S ` .  
 -   ` h i s t o r i a s - p u b l i c a s `   p u e d e   m a n t e n e r s e   c o m o   e n d p o i n t   c o m p a t i b l e ,   p e r o   e l   c o n t r a t o   n u e v o   d e b e   d i s t i n g u i r   l o s   t i p o s .   P r o p u e s t a :   a %�%a d i r   c o n s u l t a s   e x p l %� c i t a s   p o r   t i p o   o   u n   e n d p o i n t   d e   e d i t o r i a l e s .  
 -   ` f i n a l _ f e l i z `   n o   t i e n e   f i c h a   p r o p i a ,   n o   t i e n e   U R L   i n d i v i d u a l   y   n o   e n t r a   e n   ` s i t e m a p . x m l ` .  
 -   E l   p r e r e n d e r   n o   d e b e   g e n e r a r   p %� g i n a s   p a r a   f i n a l e s   f e l i c e s   n i   l %� p i d a s   d e   r e t i r a d a   p a r a   e l l o s .  
 -   E n   e l   v i s o r   p %Q%b l i c o :  
     -   * * E v e n t o s : * *   t a r j e t a s   a c t u a l e s   c o n   f e c h a .  
     -   * * R e c u e r d o s : * *   t a r j e t a s   c o n   i m a g e n   y   t %� t u l o .  
     -   * * F i n a l e s   f e l i c e s : * *   g a l e r %� a   d e   f o t o   c u a d r a d a   +   n o m b r e ,   s i n   e n l a c e ,   s i n   b o t %%n   ,%� V e r   f i c h a ,%W%  y   s i n   ,%� M e   g u s t a ,%W%.  
 -   L o s   r e c u e r d o s   p u e d e n   m a n t e n e r   l a   r u t a   ` / h i s t o r i a s / < s l u g > `   p a r a   n o   r o m p e r   e n l a c e s   e x i s t e n t e s .   L o s   e v e n t o s   s i g u e n   e n   ` / e v e n t o s / < s l u g > ` .  
 -   E n   l a   w e b   e x t e r n a   ( ` m a i n ` )   h a y   q u e   c a m b i a r ,   c o m o   e n t r e g a   s e p a r a d a :  
     -   ` b l o g - r e n d e r - i n d e x . j s ` :   u s a r   e l   t i p o   e x p l %� c i t o   y   q u i t a r   l a   c l a s i f i c a c i %%n   p o r   t %� t u l o / c a t e g o r %� a .  
     -   ` p u b l i c a c i o n e s - a p i . j s ` :   n o r m a l i z a r   l o s   t i p o s   n u e v o s .  
     -   V i s t a   d e   g a l e r %� a   d e   f i n a l e s   f e l i c e s   y   e s t i l o s   d e   t a r j e t a s / r e c u e r d o s .  
     -   E v i t a r   d u p l i c a d o s   e n t r e   l o s   f i n a l e s   n u e v o s   y   l o s   a n t i g u o s   d e r i v a d o s   d e   h i s t o r i a s .  
  
 # # #   3 . 7   P u n t o s   a   c o r r e g i r   a n t e s   d e   i m p l e m e n t a r  
  
 -   * * M i g r a c i %%n   d e   ` h i s t o r i a ` : * *   d e c i d i r   s i   t o d a s   p a s a n   a   ` r e c u e r d o `   o   s i   q u e d a   u n   e s t a d o   l e g a d o   d e   s o l o   l e c t u r a .   P r o p u e s t a :   m i g r a r l a s   a   ` r e c u e r d o `   c o n s e r v a n d o   t o d o s   s u s   c a m p o s .  
 -   * * G r u p o s : * *   n o   d e b e n   p e r d e r s e   a l   r e o r g a n i z a r   l a s   p e s t a %�%a s ;   q u e d a n   d e n t r o   d e   A n i m a l e s .  
 -   * * F i n a l e s   d u p l i c a d o s : * *   a l   c o r t a r   l a   f u e n t e   a n t i g u a   d e   f i n a l e s ,   h a y   q u e   e v i t a r   q u e   a p a r e z c a n   d o s   v e c e s .  
 -   * * P o r t a d a   d e   r e c u e r d o : * *   p r o p u e s t a   d e   o p c i o n a l   p e r o   r e c o m e n d a d a .   S i   d e b e   s e r   o b l i g a t o r i a ,   e s   u n   c a m b i o   d e   u n a   l %� n e a   e n   l a   v a l i d a c i %%n .  
 -   * * V a l i d a c i %%n   p o r   t i p o : * *   e l   b a c k e n d   a c t u a l   b l o q u e a   p u b l i c a r   s i n   c a t e g o r %� a ,   s l u g   y   m e t a   d e s c r i p c i %%n .   H a y   q u e   s e p a r a r   l a s   r e g l a s   d e   e v e n t o ,   r e c u e r d o   y   f i n a l   f e l i z .  
 -   * * R e s u m e n   y   s a l u d   d e l   g e s t o r : * *   l o s   c o n t a d o r e s   a c t u a l e s   a g r u p a n   e v e n t o   e   h i s t o r i a ;   h a y   q u e   s e p a r a r   e v e n t o ,   r e c u e r d o   y   ` f i n a l _ f e l i z `   y   n o   m a r c a r   c o m o   i n c o m p l e t o   u n   f i n a l   f e l i z   p o r   n o   t e n e r   S E O .  
 -   * * M u l t i m e d i a : * *   a l   s u b i r   u n a   f o t o   a n t e s   d e   g u a r d a r ,   e l   s i s t e m a   c r e a   u n   b o r r a d o r .   H a y   q u e   h a c e r l o   v i s i b l e   e n   e l   f o r m u l a r i o   d e   f i n a l   f e l i z   p a r a   n o   c r e a r   b o r r a d o r e s   s i n   a v i s a r .  
 -   * * R e t i r a r   u   o c u l t a r   u n   f i n a l   f e l i z : * *   d e b e   q u i t a r l o   d e   l a   g a l e r %� a   s i n   c r e a r   u n a   p %� g i n a   4 1 0   n i   u n a   l %� p i d a .  
 -   * * S E O   c o n   f e c h a s : * *   e l   s l u g   d e b e   u s a r   l a   f e c h a   l o c a l   d e l   e v e n t o   ( ` s t a r t D a t e ` ) ,   n o   u n a   f e c h a   c o n v e r t i d a   a   U T C .  
 -   * * P r u e b a s   y   c a c h %#: * *   h a c e n   f a l t a   p r u e b a s   d e   v a l i d a c i %%n   p o r   t i p o ,   s l u g   a u t o m %� t i c o ,   S E O   a u t o m %� t i c o ,   g a l e r %� a ,   p r e r e n d e r   s i n   f i c h a   d e   f i n a l   f e l i z   y   c o n t a d o r e s .   S i   s e   t o c a   ` w e b . j s `   o   ` p u b l i c o . j s ` ,   h a y   q u e   s u b i r   ` C A C H E _ N A M E ` .  
  
 # # #   3 . 8   D e c i s i o n e s   c o n f i r m a d a s   e n   P 0   ( 1 6 / 1 2 / 2 0 2 6 )  
  
 1 .   M i g r a r   t o d a s   l a s   ` h i s t o r i a `   a   ` r e c u e r d o ` .  
 2 .   M a n t e n e r   l a   r u t a   ` / h i s t o r i a s / < s l u g > `   p a r a   r e c u e r d o s .  
 3 .   D e j a r   l a   p o r t a d a   d e   r e c u e r d o   c o m o   o p c i o n a l   r e c o m e n d a d a .  
  
 D e t a l l e   y   c o n s e c u e n c i a s   e n   ` d o c s / C O N T R A T O _ P U B L I C A C I O N E S _ 2 0 2 6 - 1 2 - 1 6 . m d `   ,%� 1 .  
  
 # # #   3 . 9   F a s e s   d e   e j e c u c i %%n   d e l   p l a n   d e   p u b l i c a c i o n e s  
  
 # # # #   F a s e   P 0   �� �   C o n t r a t o   y   d e c i s i o n e s   ( b a j o   r i e s g o )   �� �   c e r r a d a   e l   1 6 / 1 2 / 2 0 2 6  
  
 -   [ x ]   C o n f i r m a r   l a s   t r e s   d e c i s i o n e s   d e   ,%� 3 . 8 .  
 -   [ x ]   F i j a r   c o n t r a t o   d e   t i p o s ,   v a l i d a c i %%n   p o r   t i p o ,   r e g l a s   S E O   y   m i g r a c i %%n   ` h i s t o r i a   �� �   r e c u e r d o `   e n   ` d o c s / C O N T R A T O _ P U B L I C A C I O N E S _ 2 0 2 6 - 1 2 - 1 6 . m d ` .  
 -   [ x ]   D o c u m e n t a r   l a   e n t r e g a   e x t e r n a   p a r a   ` m a i n `   e n   ` d o c s / E N T R E G A _ E X T E R N A _ M A I N _ P U B L I C A C I O N E S _ 2 0 2 6 - 1 2 - 1 6 . m d ` .  
 -   * * C r i t e r i o : * *   c o n t r a t o   c e r r a d o   y   s i n   c a m b i o s   d e   c %%d i g o   t o d a v %� a .   V e r i f i c a d o :   ` n p m   t e s t `   4 3 8 / 4 3 8   y   c o m p r o b a c i %%n   d e   p r o d u c c i %%n   d e   s o l o   l e c t u r a   s i n   d a t o s   d e l   g e s t o r .  
  
 # # # #   F a s e   P 1   �� �   B a c k e n d   y   A P I   ( r i e s g o   m e d i o   /   a l t o   i m p a c t o )  
  
 -   [ x ]   A %�%a d i r   ` r e c u e r d o `   y   ` f i n a l _ f e l i z `   a   ` W E B _ T I P O S `   e n   ` a p p s - s c r i p t / W e b P u b l i c a c i o n e s . g s ` .  
 -   [ x ]   S e p a r a r   v a l i d a c i %%n   p o r   t i p o   ( e v e n t o / r e c u e r d o / f i n a l   f e l i z ) ;   e l   f i n a l   f e l i z   n o   e x i g e   s l u g ,   c a t e g o r %� a ,   S E O   n i   d e s c r i p c i %%n   l a r g a .  
 -   [ x ]   A %�%a d i r   c a r p e t a   d e   m e d i a   ` f i n a l e s - f e l i c e s `   y   c o p i a r   l a   f o t o   d e l   a n i m a l   s i   s e   r e u t i l i z a .  
 -   [ x ]   M i g r a r   ` h i s t o r i a   �� �   r e c u e r d o `   c o n s e r v a n d o   c a m p o s ;   n o   c o n v e r t i r   a u t o m %� t i c a m e n t e   e n   f i n a l e s   f e l i c e s .  
 -   [ x ]   A d a p t a r   r e s u m e n / s a l u d   y   c o n t a d o r e s   d e l   g e s t o r ;   s e p a r a r   ` e v e n t o ` ,   ` r e c u e r d o `   y   ` f i n a l _ f e l i z ` .  
 -   [ x ]   A p l i c a r   l a s   r e g l a s   d e   S E O   a u t o m %� t i c o   t a m b i %#n   e n   b a c k e n d   c u a n d o   f a l t e n   c a m p o s .  
 -   [ x ]   P r u e b a s   d e   v a l i d a c i %%n ,   s l u g ,   S E O ,   m i g r a c i %%n   y   c o n t a d o r e s .  
 -   * * D e s p l i e g u e   ( 1 6 / 1 2 / 2 0 2 6 ) : * *   ` C o d e . g s `   y   ` W e b P u b l i c a c i o n e s . g s `   s u b i d o s   a   A p p s   S c r i p t   y   d e s p l e g a d o s   e n   l a   * * v e r s i %%n   2 9 0 * *   ( m i s m a   U R L ;   v e r s i %%n   2 8 9   d i s p o n i b l e   p a r a   r o l l b a c k ) .   G a t e   d e   s o l o   l e c t u r a   e n   v e r d e :   ` w e b - r e s u m e n `   c o n   ` r e c u e r d o ` / ` f i n a l _ f e l i z ` ,   e n d p o i n t s   p %Q%b l i c o s   y   a l i a s   ` v 1 / r e c u e r d o s ` / ` v 1 / f i n a l e s - f e l i c e s `   e n   ` s u c c e s s ` ,   y   ` w e b - a n i m a l e s `   c o n   e c o   ` c o n _ p u b l i c a c i o n = 1 | 0 ` .  
 -   * * P e n d i e n t e   m a n u a l : * *   a p l i c a r   l a   m i g r a c i %%n   ` h i s t o r i a   �� �   r e c u e r d o `   c o n   a u t o r i z a c i %%n   y   c o p i a   p r e v i a .   L a   Q A   c o n   d a t o s   ` Z Z   T E S T `   ( c h e c k l i s t   d e   P 7 )   y   l a   s i m u l a c i %%n   y a   s e   e j e c u t a r o n   e l   1 6 / 1 2 / 2 0 2 6 .  
  
 # # # #   F a s e   P 2   �� �   G e s t o r   w e b :   p e s t a %�%a s ,   l i s t a d o s   y   a c c i o n e s   ( r i e s g o   m e d i o )  
  
 -   [ x ]   P e s t a %�%a s   p r i n c i p a l e s :   A n i m a l e s   ( s e g m e n t o   F i c h a s / G r u p o s ) ,   E v e n t o s ,   R e c u e r d o s ,   F i n a l e s   f e l i c e s .  
 -   [ x ]   A c c i o n e s   p r i n c i p a l e s   p o r   p e s t a %�%a :   ,%� P u b l i c a r   a n i m a l / g r u p o ,%W%,   ,%� N u e v o   e v e n t o ,%W%,   ,%� N u e v o   r e c u e r d o ,%W%,   ,%� N u e v o   f i n a l   f e l i z ,%W%.  
 -   [ x ]   L i s t a d o s   y   c o n t a d o r e s   s e p a r a d o s ;   n o   m a r c a r   u n   f i n a l   f e l i z   c o m o   i n c o m p l e t o   p o r   f a l t a   d e   S E O .  
 -   [ x ]   C o n s e r v a r   G r u p o s   d e n t r o   d e   A n i m a l e s .  
 -   [ x ]   P r u e b a s   d e   n a v e g a c i %%n ,   c o n t a d o r e s   y   a c c i o n e s ;   s u b i r   ` C A C H E _ N A M E ` .  
  
 # # # #   F a s e   P 3   �� �   F o r m u l a r i o s   s i m p l i f i c a d o s   ( r i e s g o   m e d i o   /   a l t o   i m p a c t o )  
  
 -   [ x ]   E v e n t o :   b %� s i c o   v i s i b l e   y   a v a n z a d o   p l e g a d o   s e g %Q%n   ,%� 3 . 4 .  
 -   [ x ]   R e c u e r d o :   b %� s i c o   y   a v a n z a d o ,   s i n   d e s c r i p c i %%n   c o r t a ;   e x t r a c t o   a u t o m %� t i c o   d e   1 6 0   c a r a c t e r e s .  
 -   [ x ]   F i n a l   f e l i z :   f o r m u l a r i o   m %� n i m o   c o n   ,%� A n i m a l   a d o p t a d o ,%W%  o   ,%� S u b i r   a   m a n o ,%W%,   v i s t a   p r e v i a   c u a d r a d a   y   b o r r a d o r   v i s i b l e .  
 -   [ x ]   Q u i t a r   d e   E v e n t o   y   R e c u e r d o   l o s   c a m p o s   i n d i c a d o s ,   c o n s e r v a n d o   d a t o s   a n t i g u o s   e n   b a c k e n d .  
 -   [ x ]   P r u e b a s   d e   v a l i d a c i %%n ,   b o r r a d o r e s   y   c a r g a   d e   a n i m a l e s   a d o p t a d o s .  
  
 # # # #   F a s e   P 4   �� �   S E O   a u t o m %� t i c o   ( r i e s g o   m e d i o )  
  
 -   [ x ]   S l u g ,   m e t a   t i t l e ,   m e t a   d e s c r i p t i o n   e   i m a g e n   s o c i a l   a u t o m %� t i c o s   e n   g e s t o r   y   b a c k e n d .  
 -   [ x ]   E d i c i %%n   m a n u a l   d e s a c t i v a   e l   a u t o m a t i s m o   y   m u e s t r a   ,%� R e s t a b l e c e r   a u t o m %� t i c o ,%W%.  
 -   [ x ]   U R L   p u b l i c a d a   e s t a b l e   a l   c a m b i a r   f e c h a ;   h i s t o r i a l   d e   s l u g s ;   s u f i j o s   ` - 2 ` ,   ` - 3 ` .  
 -   [ x ]   F e c h a   l o c a l   d e l   e v e n t o   ( ` s t a r t D a t e ` )   e n   e l   s l u g .  
 -   [ x ]   P r u e b a s   d e   s l u g s   %Q%n i c o s ,   c a m b i o s   d e   t %� t u l o / f e c h a   y   r e s t a b l e c i m i e n t o .  
  
 # # # #   F a s e   P 5   �� �   V i s o r   p %Q%b l i c o   y   p r e r e n d e r   ( r i e s g o   m e d i o )  
  
 -   [ x ]   ` r e c u e r d o `   m a n t i e n e   ` / h i s t o r i a s / < s l u g > ` ;   ` f i n a l _ f e l i z `   n o   t i e n e   f i c h a   n i   U R L   i n d i v i d u a l .  
 -   [ x ]   G a l e r %� a   d e   f i n a l e s   f e l i c e s   ( f o t o   c u a d r a d a   +   n o m b r e ,   s i n   e n l a c e ,   s i n   b o t %%n   ,%� V e r   f i c h a ,%W%,   s i n   ,%� M e   g u s t a ,%W%) .  
 -   [ x ]   P r e r e n d e r   s i n   p %� g i n a s   n i   e n t r a d a s   d e   s i t e m a p   p a r a   f i n a l e s   f e l i c e s ;   s i n   l %� p i d a s   4 1 0   p a r a   e l l o s .  
 -   [ x ]   R e t i r a r   u   o c u l t a r   u n   f i n a l   f e l i z   l o   q u i t a   d e   l a   g a l e r %� a .  
 -   [ x ]   P r u e b a s   y   f i x t u r e s   d e   p r e r e n d e r ;   s u b i r   ` C A C H E _ N A M E `   s i   t o c a   ` p u b l i c o . j s ` .  
  
 # # # #   F a s e   P 6   �� �   E n t r e g a   e x t e r n a   p a r a   ` m a i n `   ( f u e r a   d e   e s t e   r e p o )  
  
 -   [   ]   ` b l o g - r e n d e r - i n d e x . j s ` :   u s a r   e l   t i p o   e x p l %� c i t o   y   q u i t a r   l a   c l a s i f i c a c i %%n   p o r   t %� t u l o / c a t e g o r %� a .  
 -   [   ]   ` p u b l i c a c i o n e s - a p i . j s ` :   n o r m a l i z a r   l o s   t i p o s   n u e v o s .  
 -   [   ]   G a l e r %� a   d e   f i n a l e s   f e l i c e s   y   e s t i l o s   d e   t a r j e t a s / r e c u e r d o s .  
 -   [   ]   E v i t a r   d u p l i c a d o s   e n t r e   f i n a l e s   n u e v o s   y   l o s   a n t i g u o s   d e r i v a d o s   d e   h i s t o r i a s .  
 -   * * L %� m i t e : * *   n o   t o c a r   ` C : \ U s e r s \ J o n E g \ D o c u m e n t s \ p r o y e c t o s \ m a i n `   d e s d e   a q u %� ;   e n t r e g a r   c o n t r a t o   y   p r u e b a s   a l   e q u i p o   e x t e r n o .  
  
 # # # #   F a s e   P 7   �� �   Q A   y   c i e r r e   ( b a j o   r i e s g o )  
  
 -   [   ]   Q A   d e   e s c r i t o r i o   y   m %%v i l ,   a c c e s i b i l i d a d ,   b o r r a d o r e s   v i s i b l e s   y   c a c h %#.   V e r i f i c a d o s   e n   e s c r i t o r i o   l o c a l   l o s   b o r r a d o r e s   v i s i b l e s   y   l a s   a c c i o n e s   d e l   g e s t o r / v i s o r ;   p e n d i e n t e   l a   r e v i s i %%n   e s p e c %� f i c a   d e   m %%v i l   y   a c c e s i b i l i d a d .  
 -   [ x ]   D a t o s   ` Z Z   T E S T ` :   c r e a r   e v e n t o ,   r e c u e r d o   y   f i n a l   f e l i z ;   p u b l i c a r ,   o c u l t a r ,   r e t i r a r   y   l i m p i a r   ( c h e c k l i s t :   [ ` Q A _ P U B L I C A C I O N E S _ Z Z _ T E S T _ 2 0 2 6 - 1 2 - 1 6 . m d ` ] ( Q A _ P U B L I C A C I O N E S _ Z Z _ T E S T _ 2 0 2 6 - 1 2 - 1 6 . m d ) ) .   P a s a d a   ` Z Z   T E S T   2 0 2 6 1 2 1 6 1 8 3 4 2 2 `   c o m p l e t a d a   p o r   A P I   c o n   g e s t o r ,   v i s o r   y   e s t %� t i c o s   v e r i f i c a d o s ;   c o n t a d o r e s   d e   v u e l t a   a l   b a s e l i n e ;   e v i d e n c i a   e n   ` t e s t - r e s u l t s / q a - p u b l i c a c i o n e s - z z - t e s t - 2 0 2 6 - 1 2 - 1 6 . l o g `   ( i g n o r a d o ) .  
 -   [ x ]   V e r i f i c a r   c a n a l ,   p r e r e n d e r ,   s i t e m a p   y   4 1 0   s o l o   d o n d e   c o r r e s p o n d e .   E v e n t o   y   r e c u e r d o :   ` g o n e `   y   l %� p i d a   ` n o i n d e x , n o f o l l o w ` ;   f i n a l   f e l i z   s i n   f i c h a ,   l %� p i d a ,   s i t e m a p   n i   ` g o n e ` ;   p %� g i n a s   y   s i t e m a p   d e   p r u e b a   e l i m i n a d o s   a l   l i m p i a r .   D e p l o y s   1 0 4 6 �� � 1 0 5 0   e n   v e r d e .  
 -   [   ]   ` n p m   t e s t ` ,   ` n p m   r u n   a u d i t a r : l o c a l `   y ,   c o n   p e r m i s o ,   ` n p m   r u n   a u d i t a r : u i ` .   ` n p m   r u n   a u d i t a r : l o c a l `   e n   v e r d e   ( 1 0 8   v i s t a s ,   5   r o l e s ,   0   a v i s o s ) ;   p r u e b a s   r e l a c i o n a d a s   d e   p u b l i c a c i o n e s / w e b   3 9 1 / 3 9 1 ;   ` n p m   t e s t `   c o m p l e t o   c o n   2 3 0 7   t e s t s ,   2 2 1 8   p a s s ,   8 3   f a i l   y   6   s k i p ,   p o r   p r u e b a s   l o c a l e s   d e s f a s a d a s   ( p u s h / C o d e . g s ,   d a s h b o a r d ,   c o b e r t u r a ,   r e s e t ,   v o l u n t a r i o s ,   ` p u b l i c o . t e s t . j s ` ) ,   a j e n a s   a   l a   p a s a d a   ` Z Z   T E S T ` ;   ` a u d i t a r : u i `   n o   e j e c u t a d o   ( r e q u i e r e   p e r m i s o ) .  
 -   [ x ]   D o c u m e n t a r   e n   ` m e m o r y . m d `   y   a c t u a l i z a r   e s t e   p l a n .   S i m u l a c i %%n   d e   m i g r a c i %%n   ` h i s t o r i a   �� �   r e c u e r d o ` :   ` t o t a l :   9 3 ` ,   ` a f e c t a d a s :   1 `   ( ` 1 ,%Q%  P O P   U P   a d o p c i o n e s ` ) ,   s i n   c a m b i o s ;   n o   s e   a p l i c %%  l a   m i g r a c i %%n   r e a l .  
 -   * * P e n d i e n t e   p a r a   c e r r a r   P 7   d e l   t o d o : * *   r e v i s i %%n   m %%v i l / a c c e s i b i l i d a d ,   ` n p m   r u n   a u d i t a r : u i `   c o n   p e r m i s o ,   a c t u a l i z a r   o   c o r r e g i r   l a s   p r u e b a s   l o c a l e s   d e s f a s a d a s   y   a u t o r i z a r   c o m m i t / p u s h   d e l   f r o n t e n d ;   l a   m i g r a c i %%n   r e a l   s i g u e   p e n d i e n t e   d e   a u t o r i z a c i %%n   y   c o p i a   p r e v i a .  
  
 - - -  
  
 # #   4 .   B a c k l o g   U I / U X  
  
 # # #   B 1   ,%V%  D o c u m e n t o   d e   v o l u n t a r i a d o   p e n d i e n t e   d e   v a l i d a r   �� �   h e c h o   e n   l o c a l  
  
 -   [ x ]   ` P u s h . g s ` :   ` e n v i a r P u s h D o c u m e n t o V o l u n t a r i o ( t i p o ,   i d ) `   p a r a   ` a d m i n `   y   ` c o o r d i n a d o r ` ,   e n l a c e   ` # v o l u n t a r i o s - f o r m a c i o n ? i d = . . . ` ,   t a g   ` g n - v o l u n t a r i o - d o c - < t i p o > - < i d > ` ,   t e x t o   s i n   n o m b r e s   n i   D N I .   P l a n t i l l a   d e   p r u e b a   ` d o c u m e n t o - v o l u n t a r i o ` .  
 -   [ x ]   ` V o l u n t a r i o s . g s ` :   a v i s o   t r a s   s u b i d a   p %Q%b l i c a   y   t r a s   s u b i d a   d e s d e   e l   g e s t o r   s o l o   s i   q u e d a   p e n d i e n t e   d e   v a l i d a c i %%n ;   e n   ` t r y / c a t c h `   p a r a   n o   r o m p e r   l a   s u b i d a .  
 -   [ x ]   P r u e b a s   e n   ` t e s t s / p u s h - b a c k e n d . t e s t . j s ` .  
 -   [ x ]   * * P r o d u c c i %%n   ( 1 6 / 1 2 / 2 0 2 6 ) : * *   ` . g s `   s u b i d o s   a   A p p s   S c r i p t   y   d e s p l e g a d o s   e n   l a   * * v e r s i %%n   2 8 8 * * ;   p l a n t i l l a   ` d o c u m e n t o - v o l u n t a r i o `   p r o b a d a   c o n   ` g r a n a d o 9 2 @ g m a i l . c o m ` :   3 / 3   e n v i a d o s ,   0   e r r o r e s .  
  
 # # #   B 2   ,%V%  D e p l o y   w e b   f a l l i d o   �� �   h e c h o   e n   l o c a l  
  
 -   [ x ]   ` P u s h . g s ` :   ` e n v i a r P u s h D e p l o y W e b E r r o r ( d e s t i n o ) `   p a r a   ` a d m i n `   y   ` c o o r d i n a d o r ` ;   t e x t o s   ` W e b   ,%V%  D e p l o y   f a l l i d o `   /   ` W e b   ,%V%  D e p l o y   m a i n   f a l l i d o ` ,   e n l a c e   ` # w e b ` ,   t a g s   ` g n - w e b - d e p l o y - e r r o r `   /   ` g n - w e b - d e p l o y - m a i n - e r r o r ` ,   t e x t o   g e n %#r i c o   s i n   t o k e n s .   P l a n t i l l a   ` d e p l o y - w e b ` .  
 -   [ x ]   ` C o d e . g s ` :   ` _ w e b A v i s a r D e p l o y F a l l i d o _ `   s e   l l a m a   t r a s   ` w e b D i s p a r a r D e p l o y ` / ` w e b D i s p a r a r D e p l o y M a i n `   e n   ` _ w e b A n o t a r D e p l o y ` ,   ` w e b - d e p l o y `   y   ` w e b - d e p l o y - a c o g i d a ` ;   n u n c a   c a m b i a   l a   r e s p u e s t a .  
 -   [ x ]   P r u e b a s   e n   ` t e s t s / p u s h - b a c k e n d . t e s t . j s ` .  
 -   [ x ]   * * P r o d u c c i %%n   ( 1 6 / 1 2 / 2 0 2 6 ) : * *   v e r s i %%n   * * 2 8 8 * * ;   p l a n t i l l a   ` d e p l o y - w e b `   p r o b a d a   c o n   ` g r a n a d o 9 2 @ g m a i l . c o m ` :   3 / 3   e n v i a d o s ,   0   e r r o r e s .  
 -   * * N o   i n c l u y e : * *   v i g i l a r   e l   f i n   d e l   w o r k f l o w   d e   G i t H u b .   E x i g i r %� a   w e b h o o k / e n d p o i n t   n u e v o   o   p o l l i n g   q u e   g a s t a   c u o t a   d e   G A S .  
  
 # # #   B 3   ,%V%  B %Q%s q u e d a   g l o b a l   y   a t a j o s   d e   t e c l a d o   ( p e n d i e n t e ,   r i e s g o   m e d i o   /   e s f u e r z o   a l t o )  
  
 A l t o   i m p a c t o   d i a r i o ,   p e r o   t o c a   c a b e c e r a ,   r o u t e r   y   m u c h a s   l i s t a s .   R e q u i e r e   d i s e %�%o   d e   %� n d i c e   l o c a l ,   n a v e g a c i %%n   y   p r u e b a s   d e   r e n d i m i e n t o ;   n o   m e t e r   e n   u n   l o t e   d e   b a j o   r i e s g o .  
  
 # # #   B 4   ,%V%  C u p o   b a j o / e v e n t o   c e r r a d o   y   a p r o b a c i %%n / r e c h a z o   d e   v o l u n t a r i a d o   ( p e n d i e n t e ,   r i e s g o   m e d i o )  
  
 R e q u i e r e   d e f i n i r   d a t o s   d e   c u p o   y   c a n a l e s   d e   a v i s o   a n t e s   d e   c o d i f i c a r ;   s e p a r a r   d e   l o s   a v i s o s   a d i t i v o s   y a   h e c h o s .  
  
 # # #   B 5   ,%V%  A c c i o n e s   e n   n o t i f i c a c i %%n   �� �   h e c h o   y   d e s p l e g a d o  
  
 -   [ x ]   ` s w . j s ` :   a c c i %%n   ,%� A b r i r ,%W%  e n   l a s   n o t i f i c a c i o n e s   y   ` C A C H E _ N A M E `   * * v 9 4 1 * * ;   p r u e b a   e n   ` t e s t s / p u s h - p a n e l . t e s t . j s ` .  
 -   [ x ]   C o m m i t   ` 3 5 9 4 f 8 1 `   p u b l i c a d o ;   G i t H u b   P a g e s   d e s p l e g %%  ` s w . j s `   v 9 4 1   c o n   l a   a c c i %%n   ( r u n   ` 4 9 8 1 4 6 4 4 0 1 1 ` ,   e n   v e r d e ) .  
 -   [   ]   * * P e n d i e n t e   d e   v e r i f i c a c i %%n   m a n u a l : * *   p r o b a r   e l   b o t %%n   ,%� A b r i r ,%W%  e n   u n   A n d r o i d / C h r o m e   r e a l ;   n o   s e   p u e d e   a u t o m a t i z a r   d e s d e   e s t e   e n t o r n o .  
  
 # # #   D e s c a r t a d o   p o r   l %� m i t e s  
  
 -   P o l l i n g   f r e c u e n t e   a   G i t H u b   A c t i o n s   d e s d e   G A S .  
 -   E n v %� o s   m a s i v o s   s i n   c o n t r o l .  
 -   L i m p i e z a s   o   m i g r a c i o n e s   d e   d a t o s   a u t o m %� t i c a s   s i n   c o p i a .  
  
 - - -  
  
 # #   5 .   O r d e n   c o m b i n a d o   r e c o m e n d a d o  
  
 1 .   * * P 0   ,%V%  C e r r a r   d e c i s i o n e s   d e l   p l a n   d e   p u b l i c a c i o n e s * *   �� �   c e r r a d a   e l   1 6 / 1 2 / 2 0 2 6   ( c o n t r a t o   y   e n t r e g a   e x t e r n a   d o c u m e n t a d o s ) .  
 2 .   * * P 1   ,%V%  B a c k e n d / A P I   d e   p u b l i c a c i o n e s * *   y   m i g r a c i %%n   ` h i s t o r i a   �� �   r e c u e r d o ` .  
 3 .   * * B 1 / B 2   ,%V%  A v i s o s   p u s h * *   y a   d e s p l e g a d o s   e n   A p p s   S c r i p t   v e r s i %%n   2 8 8   y   p r o b a d o s   e n   p r o d u c c i %%n ;   q u e d a   l a   v e r i f i c a c i %%n   m a n u a l   d e   B 5   e n   u n   A n d r o i d / C h r o m e   r e a l .  
 4 .   * * P 2 �� � P 4   ,%V%  G e s t o r   w e b ,   f o r m u l a r i o s   s i m p l i f i c a d o s   y   S E O   a u t o m %� t i c o . * *  
 5 .   * * P 5   ,%V%  V i s o r   p %Q%b l i c o   y   p r e r e n d e r . * *  
 6 .   * * P 6   ,%V%  E n t r e g a   e x t e r n a   p a r a   ` m a i n ` . * *  
 7 .   * * P 7   ,%V%  Q A   y   c i e r r e . * *  
 8 .   * * B 3 �� � B 4   ,%V%  B a c k l o g   r e s t a n t e * *   s e g %Q%n   p r i o r i d a d .  
  
 # #   6 .   C o m p r o b a c i o n e s   y   d e s p l i e g u e  
  
 -   T e s t s   l o c a l e s :   ` n p m   t e s t `   ( o   l o s   t e s t s   a f e c t a d o s )   y   ` n p m   r u n   a u d i t a r : l o c a l ` .  
 -   F r o n t e n d :   s u b i r   ` C A C H E _ N A M E `   e n   ` s r c / s w . j s ` ,   c o m m i t / p u s h   a   ` m a i n ` ;   G i t H u b   P a g e s   d e s p l i e g a   t r a s   t e s t s   y   C I .  
 -   B a c k e n d   ` . g s ` :   s u b i r   a   m a n o   a   A p p s   S c r i p t ,   c r e a r   v e r s i %%n   n u e v a   d e l   W e b   A p p   y   v e r i f i c a r   c o n   u n   e m a i l   a u t o r i z a d o ;   n o   e n v i a r   p r u e b a s   m a s i v a s .  
 -   P u b l i c a c i o n e s :   u s a r   d a t o s   ` Z Z   T E S T `   y   l i m p i a r ;   n o   e s c r i b i r   d a t o s   p e r s o n a l e s   r e a l e s .  
 -   D o c u m e n t a r   c a d a   f a s e   c e r r a d a   e n   ` m e m o r y . m d `   y   a c t u a l i z a r   e s t e   p l a n .  
 

---

# C. Contrato de publicaciones — detalle completo

��#   C o n t r a t o   d e   p u b l i c a c i o n e s   �� �   E v e n t o s ,   R e c u e r d o s   y   F i n a l e s   f e l i c e s  
  
 >   E s t a d o :   * * c e r r a d o   p a r a   P 1 * *   ,%V%  2 0 2 6 - 1 2 - 1 6   ,%V%  R a m a   ` m a i n `  
 >   F a s e   P 0   d e l   p l a n   ` d o c s / P L A N _ P U B L I C A C I O N E S _ Y _ B A C K L O G _ 2 0 2 6 - 1 2 - 1 6 . m d ` .  
 >   E s t a   f a s e   n o   c a m b i a   c %%d i g o   d e   p r o d u c t o :   f i j a   e l   c o n t r a t o   q u e   d e b e n   c u m p l i r   P 1 �� � P 5 .  
 >   D o c u m e n t o   p %Q%b l i c o :   s i n   s e c r e t o s ,   t o k e n s ,   I D s   d e   h o j a s   n i   d a t o s   p e r s o n a l e s .  
  
 # #   1 .   D e c i s i o n e s   c o n f i r m a d a s  
  
 S e   a d o p t a n   l a s   t r e s   p r o p u e s t a s   d e   ,%� 3 . 8   d e l   p l a n :  
  
 1 .   * * M i g r a r   t o d a s   l a s   f i l a s   ` h i s t o r i a `   a   ` r e c u e r d o ` * *   c o n s e r v a n d o   t o d o s   s u s   c a m p o s .   N o   s e   c o n v i e r t e n   a u t o m %� t i c a m e n t e   e n   f i n a l e s   f e l i c e s .  
 2 .   * * L o s   r e c u e r d o s   m a n t i e n e n   l a   r u t a   p %Q%b l i c a   ` / h i s t o r i a s / < s l u g > ` * *   p a r a   n o   r o m p e r   e n l a c e s   e x i s t e n t e s .   L o s   e v e n t o s   s i g u e n   e n   ` / e v e n t o s / < s l u g > ` .  
 3 .   * * L a   p o r t a d a   d e   u n   r e c u e r d o   e s   o p c i o n a l   p e r o   r e c o m e n d a d a . * *   E n   e v e n t o   y   ` f i n a l _ f e l i z `   l a   p o r t a d a   e s   o b l i g a t o r i a   p a r a   p u b l i c a r .  
  
 S i   p r o d u c t o   c a m b i a   a l g u n a   d e   e s t a s   d e c i s i o n e s ,   s e   a n o t a   a q u %�   a n t e s   d e   t o c a r   c %%d i g o .  
  
 # #   2 .   T i p o s ,   e s t a d o s   y   r u t a s  
  
 T i p o s   c a n %%n i c o s   ( ` W E B _ T I P O S `   t r a s   P 1 ) :  
  
 |   T i p o   |   U s o   |   R u t a   p %Q%b l i c a   |   P e s t a %�%a   d e l   g e s t o r   |  
 | - - - | - - - | - - - | - - - |  
 |   ` a n i m a l `   |   F i c h a   i n d i v i d u a l   d e   a n i m a l   |   ` / a n i m a l e s / < s l u g > `   |   A n i m a l e s   ,%V%  F i c h a s   |  
 |   ` a n i m a l _ g r u p o `   |   P u b l i c a c i %%n   d e   g r u p o   |   ` / a n i m a l e s / < s l u g > `   |   A n i m a l e s   ,%V%  G r u p o s   |  
 |   ` e v e n t o `   |   E v e n t o   p %Q%b l i c o   |   ` / e v e n t o s / < s l u g > `   |   E v e n t o s   |  
 |   ` r e c u e r d o `   |   H i s t o r i a   o   r e c u e r d o   |   ` / h i s t o r i a s / < s l u g > `   |   R e c u e r d o s   |  
 |   ` f i n a l _ f e l i z `   |   G a l e r %� a   d e   f i n a l e s   f e l i c e s   |   * * S i n   r u t a   i n d i v i d u a l * *   |   F i n a l e s   f e l i c e s   |  
 |   ` v o l u n t a r i o _ e v e n t o `   |   C o n v o c a t o r i a   i n t e r n a   d e   v o l u n t a r i a d o   |   N o   p %Q%b l i c a   ( s i e m p r e   p r i v a d a )   |   V o l u n t a r i a d o   |  
  
 R e g l a s   d e   c o m p a t i b i l i d a d :  
  
 -   ` h i s t o r i a `   e s   u n   * * t i p o   l e g a d o   d e   s o l o   l e c t u r a * *   h a s t a   l a   m i g r a c i %%n .   E l   l e c t o r   y   e l   c o m p o s i t o r   l o   t r a t a n   c o m o   ` r e c u e r d o ` .   L a s   e s c r i t u r a s   n u e v a s   u s a n   ` r e c u e r d o ` ;   P 1   n o   c r e a   f i l a s   n u e v a s   c o n   ` t i p o = h i s t o r i a ` .  
 -   L a s   f i l a s   ` h i s t o r i a `   e x i s t e n t e s   * * n o * *   s e   c o n v i e r t e n   e n   ` f i n a l _ f e l i z ` .  
 -   ` a n i m a l _ g r u p o `   y   ` v o l u n t a r i o _ e v e n t o `   s e   c o n s e r v a n   s i n   c a m b i o s   d e   c o n t r a t o .  
 -   ` f i n a l _ f e l i z `   n o   t i e n e   s l u g ,   U R L ,   c a n o n i c a l ,   f i c h a ,   S E O ,   s i t e m a p ,   r e d i r e c c i %%n   n i   l %� p i d a   4 1 0 .  
  
 E s t a d o s   d e   p u b l i c a c i %%n   ( ` W E B _ E S T A D O S ` ) :   ` b o r r a d o r ` ,   ` p r i v a d o ` ,   ` p u b l i c a d o ` ,   ` o c u l t o ` ,   ` r e t i r a d o ` .  
  
 -   S o l o   ` p u b l i c a d o `   y   ` l i s t e d = t r u e `   s a l e   a l   c a n a l   p %Q%b l i c o .  
 -   ` b o r r a d o r ` ,   ` p r i v a d o `   y   ` o c u l t o `   n o   s a l e n   a l   c a n a l   p %Q%b l i c o .  
 -   ` r e t i r a d o `   e n   e v e n t o / r e c u e r d o / a n i m a l / a n i m a l _ g r u p o   c o n s e r v a   l a   f i l a   y   e l   s l u g   c o m o   l %� p i d a   4 1 0   y   n o   p e r m i t e   r e u t i l i z a r   e l   s l u g .  
 -   ` r e t i r a d o `   u   ` o c u l t o `   e n   ` f i n a l _ f e l i z `   s o l o   l o   s a c a   d e   l a   g a l e r %� a :   * * n o   g e n e r a   l %� p i d a   n i   4 1 0 * * .   P u e d e   r e s t a u r a r s e   a   b o r r a d o r   c o m o   e l   r e s t o   d e   p u b l i c a c i o n e s   n o   a n i m a l e s .  
  
 # #   3 .   M o d e l o   d e   d a t o s   y   f o r m u l a r i o s  
  
 L o s   c a m p o s   e x i s t e n t e s   d e   l a   h o j a   ` W e b P u b l i c a c i o n e s `   s e   c o n s e r v a n .   L o s   c a m p o s   n u e v o s   d e   P 1   s o n   a d i t i v o s   o   s e   g u a r d a n   d e n t r o   d e   ` e v e n t o _ j s o n ` ,   ` m e d i a _ j s o n `   y   ` s e o _ j s o n ` ;   n o   s e   r e n o m b r a n   c o l u m n a s   e x i s t e n t e s .  
  
 # # #   3 . 1   C a m p o s   c o m u n e s  
  
 |   F o r m u l a r i o   |   C a m p o   g u a r d a d o   |   N o t a   |  
 | - - - | - - - | - - - |  
 |   T %� t u l o   /   n o m b r e   |   ` t i t u l o `   |   O b l i g a t o r i o   p a r a   p u b l i c a r   e n   t o d o s   l o s   t i p o s   |  
 |   D e s c r i p c i %%n   l a r g a   |   ` c o n t e n i d o _ h t m l `   |   O b l i g a t o r i a   e n   e v e n t o   y   r e c u e r d o ;   n o   e x i s t e   e n   ` f i n a l _ f e l i z `   |  
 |   D e s c r i p c i %%n   c o r t a   |   ` e x t r a c t o `   |   S o l o   e v e n t o   ( ` �� �   1 6 0 ` ) .   E n   r e c u e r d o   e s   a u t o m %� t i c a   y   n o   s e   p i d e   |  
 |   P o r t a d a   |   ` m e d i a _ j s o n . c o v e r I m a g e `   |   O b l i g a t o r i a   e n   e v e n t o   y   ` f i n a l _ f e l i z ` ;   o p c i o n a l   r e c o m e n d a d a   e n   r e c u e r d o   |  
 |   G a l e r %� a   y   v %� d e o s   |   ` m e d i a _ j s o n . g a l l e r y ` ,   ` m e d i a _ j s o n . v i d e o s `   |   O p c i o n a l e s   e n   e v e n t o   y   r e c u e r d o ;   n o   e x i s t e n   e n   ` f i n a l _ f e l i z `   |  
 |   E s t a d o   |   ` e s t a d o _ p u b l i c a c i o n `   |   E l   f o r m u l a r i o   s i m p l i f i c a d o   o f r e c e   ` b o r r a d o r `   y   ` p u b l i c a d o ` ;   l o s   d e m %� s   e s t a d o s   s e   c o n s e r v a n   p a r a   a c c i o n e s   e x i s t e n t e s   |  
 |   E t i q u e t a s   y   C T A   |   ` t a g s _ j s o n ` ,   ` c t a _ j s o n `   |   O p c i o n a l e s   e n   e v e n t o   y   r e c u e r d o   |  
 |   S E O   y   d i r e c c i %%n   w e b   |   ` s l u g ` ,   ` s e o _ j s o n ` ,   ` i n d e x a b l e ` ,   ` l i s t e d ` ,   ` f e a t u r e d ` ,   ` o r d e n `   |   A v a n z a d o   e n   e v e n t o   y   r e c u e r d o ;   n o   e x i s t e   e n   ` f i n a l _ f e l i z `   |  
  
 C a t e g o r %� a   p %Q%b l i c a :   d e j a   d e   s e r   o b l i g a t o r i a   p a r a   e v e n t o ,   r e c u e r d o   y   ` f i n a l _ f e l i z ` .   S i   f a l t a :  
  
 -   e v e n t o   �� �   ` E v e n t o s `  
 -   r e c u e r d o   �� �   ` R e c u e r d o s `  
 -   ` f i n a l _ f e l i z `   �� �   s i n   c a t e g o r %� a   p %Q%b l i c a  
  
 L o s   v a l o r e s   e x i s t e n t e s   d e   f i l a s   a n t i g u a s   s e   c o n s e r v a n .  
  
 # # #   3 . 2   E v e n t o  
  
 B %� s i c o   v i s i b l e :  
  
 -   ` t i t u l o `   o b l i g a t o r i o .  
 -   ` e v e n t o _ j s o n . s t a r t D a t e `   o b l i g a t o r i o   ( ` Y Y Y Y - M M - D D `   e n   l a   z o n a   h o r a r i a   d e l   e v e n t o ;   p o r   d e f e c t o   ` E u r o p e / M a d r i d ` ) .  
 -   ` e v e n t o _ j s o n . e n d D a t e `   o p c i o n a l ;   ` a l l D a y ` ,   ` s t a r t T i m e ` ,   ` e n d T i m e `   y   ` t i m e z o n e `   o p c i o n a l e s .  
 -   ` e x t r a c t o `   o b l i g a t o r i o ,   t e x t o   p l a n o ,   m %� x i m o   1 6 0   c a r a c t e r e s .  
 -   ` c o n t e n i d o _ h t m l `   o b l i g a t o r i o   c o n   e l   e d i t o r   v i s u a l ;   s e   m a n t i e n e   e l   m %� n i m o   a c t u a l   d e   4 0   c a r a c t e r e s .  
 -   P o r t a d a   o b l i g a t o r i a   c o n   s u b i d a   y   r e c o r t e   c u a d r a d o .  
 -   L u g a r   p r i n c i p a l   o p c i o n a l :   ` e v e n t o _ j s o n . l o c a t i o n . n a m e `   ( u n   %Q%n i c o   c a m p o   v i s i b l e   e n   b %� s i c o ) .  
 -   E s t a d o   d e   p u b l i c a c i %%n :   b o r r a d o r   o   p u b l i c a d o .  
  
 A v a n z a d o   p l e g a d o :  
  
 -   G a l e r %� a   y   v %� d e o s   ( ` m e d i a _ j s o n . g a l l e r y ` ,   ` m e d i a _ j s o n . v i d e o s ` ) .  
 -   L o g %� s t i c a   e   i n s c r i p c i %%n :   ` l o c a t i o n . a d d r e s s ` ,   ` l o c a t i o n . c i t y ` ,   ` l o c a t i o n . o n l i n e U r l ` ,   ` o r g a n i z e r ` ,   ` a u d i e n c e ` ,   ` r e g i s t r a t i o n ` ,   ` s e s s i o n s ` ,   ` a g e n d a `   ( l o s   c a m p o s   a c t u a l e s   d e   ` e v e n t o _ j s o n ` ) .  
 -   S E O   y   d i r e c c i %%n   w e b :   s l u g ,   m e t a   t i t l e ,   m e t a   d e s c r i p t i o n ,   o p c i o n e s   d e   i n d e x a c i %%n .  
 -   O p c i o n e s :   e t i q u e t a s   y   C T A .  
  
 N o   s e   p i d e n   p r e s e n t a c i %%n   d e   f i c h a ,   a r c h i v o s   e x t r a ,   i c o n o s   n i   a t a j o s   d e   f e c h a   r e p e t i d o s .  
  
 # # #   3 . 3   R e c u e r d o  
  
 B %� s i c o   v i s i b l e :  
  
 -   ` t i t u l o `   o b l i g a t o r i o .  
 -   ` c o n t e n i d o _ h t m l `   o b l i g a t o r i o   c o n   e l   e d i t o r   v i s u a l ;   m %� n i m o   a c t u a l   d e   4 0   c a r a c t e r e s .  
 -   P o r t a d a   o p c i o n a l   p e r o   v i s i b l e   y   r e c o m e n d a d a .  
 -   E s t a d o   d e   p u b l i c a c i %%n :   b o r r a d o r   o   p u b l i c a d o .  
  
 A v a n z a d o   p l e g a d o :  
  
 -   G a l e r %� a   y   v %� d e o s .  
 -   S E O   y   d i r e c c i %%n   w e b .  
 -   E t i q u e t a s   y   C T A .  
  
 R e g l a s   p r o p i a s :  
  
 -   * * N o   e x i s t e   c a m p o   d e   d e s c r i p c i %%n   c o r t a . * *   P a r a   l i s t a d o s ,   ` e x c e r p t `   y   m e t a   d e s c r i p t i o n   s e   o b t i e n e n   d e   ` c o n t e n i d o _ h t m l ` :   t e x t o   p l a n o ,   s i n   e t i q u e t a s   H T M L ,   e s p a c i o s   n o r m a l i z a d o s   y   m %� x i m o   1 6 0   c a r a c t e r e s .   E l   v a l o r   a n t i g u o   d e   ` e x t r a c t o `   s e   c o n s e r v a   e n   l a   f i l a ,   p e r o   n o   s e   u s a   c o m o   e n t r a d i l l a   p %Q%b l i c a   d e   u n   r e c u e r d o   n u e v o .  
 -   N o   s e   p i d e n   f e c h a   d e   e v e n t o   n i   l o g %� s t i c a .  
 -   N o   s e   p i d e n   p r e s e n t a c i %%n   d e   f i c h a ,   a r c h i v o s   e x t r a   n i   i c o n o s .  
  
 # # #   3 . 4   F i n a l   f e l i z  
  
 F o r m u l a r i o   m %� n i m o ,   s i n   s e c c i o n e s   a v a n z a d a s :  
  
 -   E l e g i r   o r i g e n :   * * A n i m a l   a d o p t a d o * *   o   * * S u b i r   a   m a n o * * .  
 -   A n i m a l   a d o p t a d o :   b u s c a d o r   l i m i t a d o   a   a n i m a l e s   c o n   e s t a d o   ` a d o p t a d o ` ;   s o l o   s e   m u e s t r a n   n o m b r e ,   f o t o   y   e s p e c i e .   A l   e l e g i r   u n o   s e   r e l l e n a n   n o m b r e   y   f o t o .  
 -   S u b i r   a   m a n o :   n o m b r e   y   f o t o .  
 -   E l   n o m b r e   y   l a   f o t o   s e   p u e d e n   c o r r e g i r   a n t e s   d e   p u b l i c a r .  
 -   V i s t a   p r e v i a   c u a d r a d a   y   a c c i %%n   p r i n c i p a l   ,%� P u b l i c a r ,%W%;   a c c i %%n   s e c u n d a r i a   ,%� G u a r d a r   b o r r a d o r ,%W%.  
  
 G u a r d a d o :  
  
 -   ` t i t u l o `   =   n o m b r e .  
 -   ` m e d i a _ j s o n . c o v e r I m a g e `   =   f o t o .  
 -   ` o r i g e n _ t i p o :   ' a n i m a l ' `   y   ` o r i g e n _ i d `   s e   g u a r d a n   s o l o   c o m o   r e f e r e n c i a   i n t e r n a   c u a n d o   s e   e l i g e   u n   a n i m a l   a d o p t a d o ;   * * n u n c a   s a l e n   a l   c a n a l   p %Q%b l i c o * * .  
 -   S i   s e   r e u t i l i z a   l a   f o t o   d e l   a n i m a l ,   e l   b a c k e n d   c o p i a   e l   a r c h i v o   a   l a   c a r p e t a   d e   m e d i a   ` f i n a l e s - f e l i c e s `   y   g u a r d a   l a   c o p i a   c o m o   p o r t a d a .   E l   a r c h i v o   y   l a   f i c h a   d e l   a n i m a l   n o   s e   m o d i f i c a n .  
 -   S i   e l   a n i m a l   n o   t i e n e   f o t o ,   s e   e x i g e   s u b i r   u n a   p o r t a d a   a n t e s   d e   p u b l i c a r .  
 -   N o   t i e n e   ` s l u g ` ,   ` c a t e g o r i a ` ,   ` e s t a d o _ p u b l i c o ` ,   ` c o n t e n i d o _ h t m l ` ,   ` e x t r a c t o ` ,   S E O ,   g a l e r %� a ,   v %� d e o s ,   e t i q u e t a s   n i   C T A .  
 -   E l   a l t a   q u e   n e c e s i t a   s u b i r   u n a   f o t o   a n t e s   d e   g u a r d a r   d e b e   i n d i c a r   q u e   s e   e s t %�   c r e a n d o   u n   b o r r a d o r   ( P 3 ) .  
  
 # # #   3 . 5   D a t o s   a n t i g u o s   q u e   n o   s e   m u e s t r a n  
  
 S e   c o n s e r v a n   e n   l a   f i l a   y   e n   e l   b a c k e n d   a u n q u e   d e s a p a r e z c a n   d e   l o s   f o r m u l a r i o s   n u e v o s :  
  
 -   ` f i c h a _ j s o n `   y   ` c s s _ p u b l i c a c i o n `   ( ,%� P r e s e n t a c i %%n   d e   l a   f i c h a ,%W%) .  
 -   ` d o c u m e n t s _ j s o n ` ,   ` m e d i a _ j s o n . i c o n s `   ( ,%� A r c h i v o s   y   d a t o s   e x t r a ,%W%  e   i c o n o s ) .  
 -   C a m p o s   d e   l o g %� s t i c a ,   s e s i o n e s ,   o r g a n i z e r ,   c o n t a c t o   y   C T A   d e   e v e n t o s   q u e   n o   s e   m u e s t r e n   e n   e l   b %� s i c o .  
 -   ` e x t r a c t o `   y   ` c a t e g o r i a `   a n t i g u o s   d e   r e c u e r d o s .  
 -   ` s l u g _ h i s t o r i a l `   y   c u a l q u i e r   d a t o   S E O   m a n u a l   e x i s t e n t e .  
  
 ` W E B _ F I C H A _ P L A N T I L L A S `   s i g u e   a c e p t a n d o   ` f i c h a `   e   ` h i s t o r i a `   p a r a   l e e r   f i l a s   a n t i g u a s ;   n o   s e   o f r e c e   p r e s e n t a c i %%n   d e   f i c h a   e n   l o s   f o r m u l a r i o s   n u e v o s .  
  
 # #   4 .   V a l i d a c i %%n   p o r   t i p o  
  
 L a   v a l i d a c i %%n   s e   a p l i c a   a l   * * p u b l i c a r * *   ( ` e s t a d o _ p u b l i c a c i o n   =   ' p u b l i c a d o ' ` ) .   G u a r d a r   b o r r a d o r ,   p r i v a d o   u   o c u l t o   n o   b l o q u e a   p o r   c a m p o s   i n c o m p l e t o s ;   d e v u e l v e   a v i s o s   s i   s e   i n t e n t a   p u b l i c a r .  
  
 |   T i p o   |   O b l i g a t o r i o   p a r a   p u b l i c a r   |   N o   o b l i g a t o r i o   |  
 | - - - | - - - | - - - |  
 |   ` a n i m a l `   /   ` a n i m a l _ g r u p o `   |   R e g l a s   a c t u a l e s :   t %� t u l o ,   s l u g   v %� l i d o ,   c a t e g o r %� a ,   e s t a d o   p %Q%b l i c o ,   c o n t e n i d o   �� �   4 0 ,   p o r t a d a ,   m e t a   d e s c r i p c i %%n   o   e x t r a c t o ;   r e g l a s   d e   g r u p o   y   d e   a n i m a l   f a l l e c i d o / b a j a   |   �� �   |  
 |   ` e v e n t o `   |   T %� t u l o ,   ` s t a r t D a t e `   v %� l i d a ,   ` e x t r a c t o `   ( 1 �� � 1 6 0 ) ,   ` c o n t e n i d o _ h t m l `   �� �   4 0 ,   p o r t a d a   |   C a t e g o r %� a ,   e s t a d o   p %Q%b l i c o   ( s e   c o m p l e t a   p o r   d e f e c t o ) ,   s l u g   ( s e   g e n e r a ) ,   m e t a   d e s c r i p c i %%n   ( s e   g e n e r a ) ,   p r e s e n t a c i %%n   d e   f i c h a ,   a r c h i v o s   e x t r a   |  
 |   ` r e c u e r d o `   |   T %� t u l o ,   ` c o n t e n i d o _ h t m l `   �� �   4 0   |   P o r t a d a ,   e x t r a c t o   ( s e   g e n e r a ) ,   c a t e g o r %� a   ( s e   c o m p l e t a ) ,   s l u g   ( s e   g e n e r a ) ,   m e t a   d e s c r i p c i %%n   ( s e   g e n e r a ) ,   p r e s e n t a c i %%n   d e   f i c h a   |  
 |   ` f i n a l _ f e l i z `   |   N o m b r e   ( ` t i t u l o ` )   y   p o r t a d a   |   S l u g ,   c a t e g o r %� a ,   e s t a d o   p %Q%b l i c o ,   d e s c r i p c i %%n   l a r g a / c o r t a ,   f e c h a ,   S E O ,   m e t a   d e s c r i p c i %%n ,   g a l e r %� a ,   v %� d e o s ,   e t i q u e t a s ,   C T A   |  
 |   ` v o l u n t a r i o _ e v e n t o `   |   S i e m p r e   p r i v a d o ;   n o   s e   p u b l i c a   |   �� �   |  
  
 R e g l a s   a d i c i o n a l e s :  
  
 -   S i   e l   e v e n t o   t i e n e   ` e n d D a t e ` ,   n o   p u e d e   s e r   a n t e r i o r   a   ` s t a r t D a t e ` .  
 -   U n   ` f i n a l _ f e l i z `   q u e   n a c e   d e   u n   a n i m a l   a d o p t a d o   s o l o   p u e d e   e l e g i r   o r i g e n   ` a d o p t a d o ` ;   e l   b a c k e n d   c o m p r u e b a   e l   e s t a d o   y   n o   m o d i f i c a   a l   a n i m a l .  
 -   U n   f i n a l   f e l i z   i n c o m p l e t o   p u e d e   g u a r d a r s e   c o m o   b o r r a d o r ,   p e r o   n o   p u b l i c a r s e .  
 -   E l   e r r o r   d e   p u b l i c a c i %%n   d e v u e l v e   ` f a l t a n `   c o n   ` c a m p o `   y   ` m e n s a j e ` ,   i g u a l   q u e   a h o r a .  
  
 # #   5 .   S E O   a u t o m %� t i c o  
  
 L a s   m i s m a s   r e g l a s   v i v e n   e n   e l   g e s t o r   y   e n   e l   b a c k e n d .   E l   b a c k e n d   l a s   a p l i c a   c u a n d o   f a l t a n   l o s   c a m p o s ,   n o   s o l o   e l   f o r m u l a r i o .  
  
 # # #   5 . 1   R e g l a s  
  
 |   T i p o   |   S l u g   |   M e t a   t i t l e   |   M e t a   d e s c r i p t i o n   |   I m a g e n   s o c i a l   |  
 | - - - | - - - | - - - | - - - | - - - |  
 |   ` e v e n t o `   |   ` s l u g ( t i t u l o ) - A A A A - M M - D D `   u s a n d o   l a   f e c h a   l o c a l   d e   ` s t a r t D a t e `   |   ` t i t u l o `   |   ` e x t r a c t o `   ( m %� x i m o   1 6 0 )   |   P o r t a d a   |  
 |   ` r e c u e r d o `   |   ` s l u g ( t i t u l o ) `   |   ` t i t u l o `   |   P r i m e r o s   1 6 0   c a r a c t e r e s   d e   ` c o n t e n i d o _ h t m l `   e n   t e x t o   p l a n o   |   P o r t a d a ;   v a c %� a   s i   n o   h a y   p o r t a d a   |  
 |   ` f i n a l _ f e l i z `   |   �� �   |   �� �   |   �� �   |   �� �   |  
  
 -   ` s l u g ( t e x t o ) `   =   m i n %Q%s c u l a s ,   s i n   a c e n t o s ,   c a r a c t e r e s   n o   a l f a n u m %#r i c o s   a   g u i o n e s ,   g u i o n e s   r e p e t i d o s   c o l a p s a d o s ,   m %� x i m o   8 0   c a r a c t e r e s .  
 -   L a   f e c h a   d e l   s l u g   d e   e v e n t o   s a l e   d e   ` s t a r t D a t e `   e n   l a   z o n a   h o r a r i a   d e l   e v e n t o   ( ` e v e n t . t i m e z o n e ` ,   p o r   d e f e c t o   ` E u r o p e / M a d r i d ` ) .   N u n c a   s e   u s a   u n   c o r t e   U T C   d e   u n a   f e c h a   c o n v e r t i d a .  
 -   S i   e l   s l u g   y a   e x i s t e   e n   e l   m i s m o   t i p o   ( c o n t a n d o   s l u g s   a c t u a l e s   e   h i s t %%r i c o s   d e   o t r a s   f i l a s ) ,   s e   p r u e b a   ` - 2 ` ,   ` - 3 ` ,   e t c .  
 -   ` c a n o n i c a l `   =   d o m i n i o   p %Q%b l i c o   +   r u t a   d e l   t i p o   ( ` / e v e n t o s / < s l u g > ` ,   ` / h i s t o r i a s / < s l u g > ` ) .   ` f i n a l _ f e l i z `   n o   t i e n e   c a n o n i c a l .  
  
 # # #   5 . 2   C a m p o s   m a n u a l e s   y   r e s t a b l e c i m i e n t o  
  
 -   P o r   d e f e c t o ,   s l u g ,   m e t a   t i t l e   y   m e t a   d e s c r i p t i o n   s o n   a u t o m %� t i c o s .  
 -   S i   u n a   p e r s o n a   e d i t a   m a n u a l m e n t e   u n o   d e   e s o s   c a m p o s ,   e s e   c a m p o   d e j a   d e   s e r   a u t o m %� t i c o   y   s e   r e s p e t a   s u   v a l o r .   A p a r e c e   l a   a c c i %%n   ,%� R e s t a b l e c e r   a u t o m %� t i c o ,%W%.  
 -   ,%� R e s t a b l e c e r   a u t o m %� t i c o ,%W%  v u e l v e   a   c a l c u l a r   e l   c a m p o   c o n   l a   r e g l a   a c t u a l   y   l o   m a r c a   c o m o   a u t o m %� t i c o .  
 -   L o s   i n d i c a d o r e s   s e   g u a r d a n   e n   ` s e o _ j s o n `   c o m o   ` a u t o S l u g ` ,   ` a u t o M e t a T i t l e `   y   ` a u t o M e t a D e s c r i p t i o n `   ( b o o l e a n o s ) .   E n   f i l a s   a n t i g u a s   s i n   i n d i c a d o r :   s e   c o n s i d e r a   a u t o m %� t i c o   s i   e l   v a l o r   e s t %�   v a c %� o   o   c o i n c i d e   c o n   l a   r e g l a ;   s i   d i f i e r e ,   s e   c o n s e r v a   c o m o   m a n u a l .  
  
 # # #   5 . 3   U R L   p u b l i c a d a   e s t a b l e  
  
 -   M i e n t r a s   l a   p u b l i c a c i %%n   e s t %�   e n   b o r r a d o r   ( n u n c a   p u b l i c a d a ) ,   e l   s l u g   a u t o m %� t i c o   s e   a c t u a l i z a   a l   c a m b i a r   t %� t u l o   o   f e c h a .  
 -   U n a   p u b l i c a c i %%n   q u e   y a   e s t u v o   p u b l i c a d a   * * n o   c a m b i a   d e   U R L   s o l a * * :   s i   c a m b i a   e l   t %� t u l o   o   l a   f e c h a ,   e l   s l u g   s e   c o n s e r v a .   S o l o   c a m b i a   s i   s e   e d i t a   m a n u a l m e n t e   o   s i   s e   p u l s a   ,%� R e s t a b l e c e r   a u t o m %� t i c o ,%W%.  
 -   C a d a   s l u g   a n t e r i o r   s e   g u a r d a   e n   ` s l u g _ h i s t o r i a l `   c o n   f e c h a .   ` r e d i r e c t s `   d e v u e l v e   3 0 1   d e l   s l u g   a n t i g u o   a l   a c t u a l   s o l o   p a r a   p u b l i c a c i o n e s   s e r v i d a s .  
 -   L o s   c a m b i o s   d e   m e t a   t i t l e   y   m e t a   d e s c r i p t i o n   a u t o m %� t i c o s   s %�   s e   a c t u a l i z a n   a l   c a m b i a r   t %� t u l o ,   d e s c r i p c i %%n   c o r t a   o   d e s c r i p c i %%n   l a r g a ,   a u n q u e   l a   p u b l i c a c i %%n   y a   e s t %#  p u b l i c a d a ,   m i e n t r a s   e l   c a m p o   s i g a   e n   a u t o m %� t i c o .  
 -   ` f i n a l _ f e l i z `   n o   t i e n e   s l u g   n i   h i s t o r i a l   d e   s l u g s .  
  
 # #   6 .   C a n a l   p %Q%b l i c o  
  
 # # #   6 . 1   E n d p o i n t s  
  
 S e   m a n t i e n e   e l   c o n t r a t o   a c t u a l   y   s e   a %�%a d e n   a l i a s   e x p l %� c i t o s :  
  
 |   E n d p o i n t   |   R e s u l t a d o   |  
 | - - - | - - - |  
 |   ` p u b l i c a c i o n e s `   s i n   ` t y p e `   |   T i p o s   c o n   f i c h a   p %Q%b l i c a   ( ` a n i m a l ` ,   ` a n i m a l _ g r u p o ` ,   ` e v e n t o ` ,   ` r e c u e r d o ` ) .   E x c l u y e   ` f i n a l _ f e l i z `   y   ` v o l u n t a r i o _ e v e n t o `   |  
 |   ` p u b l i c a c i o n e s ? t y p e = e v e n t o `   |   E v e n t o s   p u b l i c a d o s   |  
 |   ` p u b l i c a c i o n e s ? t y p e = r e c u e r d o `   |   R e c u e r d o s   p u b l i c a d o s ,   i n c l u i d o   l e g a d o   ` h i s t o r i a `   n o r m a l i z a d o   |  
 |   ` p u b l i c a c i o n e s ? t y p e = f i n a l _ f e l i z `   |   G a l e r %� a   d e   f i n a l e s   f e l i c e s   p u b l i c a d o s   |  
 |   ` e v e n t o s - p u b l i c o s `   /   ` / v 1 / e v e n t o s `   |   A l i a s   d e   ` t y p e = e v e n t o `   |  
 |   ` h i s t o r i a s - p u b l i c a s `   /   ` / v 1 / h i s t o r i a s `   /   ` / v 1 / b l o g `   |   A l i a s   c o m p a t i b l e   d e   ` t y p e = r e c u e r d o `   |  
 |   ` r e c u e r d o s - p u b l i c o s `   /   ` / v 1 / r e c u e r d o s `   |   A l i a s   e x p l %� c i t o   d e   ` t y p e = r e c u e r d o `   ( n u e v o   e n   P 1 )   |  
 |   ` f i n a l e s - f e l i c e s - p u b l i c o s `   /   ` / v 1 / f i n a l e s - f e l i c e s `   |   A l i a s   e x p l %� c i t o   d e   ` t y p e = f i n a l _ f e l i z `   ( n u e v o   e n   P 1 )   |  
 |   ` p u b l i c a c i o n ? s l u g = < s l u g > `   o   ` / a p i / p u b l i c a c i o n e s / < s l u g > `   |   D e t a l l e   d e   a n i m a l ,   g r u p o ,   e v e n t o   o   r e c u e r d o .   N u n c a   d e v u e l v e   ` f i n a l _ f e l i z `   |  
 |   ` r e d i r e c t s `   |   S o l o   p u b l i c a c i o n e s   c o n   r u t a   y   s l u g ;   n u n c a   ` f i n a l _ f e l i z `   |  
 |   ` r e t i r a d a s `   |   S o l o   p u b l i c a c i o n e s   c o n   r u t a   y   s l u g ;   n u n c a   ` f i n a l _ f e l i z `   n i   ` v o l u n t a r i o _ e v e n t o `   |  
 |   ` s i t e m a p `   |   S o l o   t i p o s   c o n   U R L   i n d i v i d u a l   e   ` i n d e x a b l e ` ;   n u n c a   ` f i n a l _ f e l i z `   n i   ` v o l u n t a r i o _ e v e n t o `   |  
 |   ` t a x o n o m i a s ? t y p e = r e c u e r d o `   |   V o c a b u l a r i o   a c o t a d o   a l   t i p o ;   a c e p t a   l o s   t i p o s   n u e v o s   |  
  
 U n   ` f i n a l _ f e l i z `   o c u l t o ,   p r i v a d o ,   b o r r a d o r   o   r e t i r a d o   n o   a p a r e c e   e n   ` f i n a l e s - f e l i c e s - p u b l i c o s `   n i   e n   ` p u b l i c a c i o n e s ? t y p e = f i n a l _ f e l i z ` .   P e d i r   u n   d e t a l l e   p o r   s u   i d   o   i n v e n t a r   u n   s l u g   n o   d e v u e l v e   f i c h a   n i   4 1 0 :   d e v u e l v e   p u b l i c a c i %%n   n o   e n c o n t r a d a .  
  
 # # #   6 . 2   P a y l o a d   d e   e v e n t o   y   r e c u e r d o  
  
 S e   m a n t i e n e   e l   o b j e t o   ` P u b l i c a c i o n `   a c t u a l   ( ` w e b C o n s t r u i r P u b l i c a c i o n ` )   c o n   ` t y p e :   ' e v e n t o '   |   ' r e c u e r d o ' ` ,   r u t a   c o r r e c t a ,   ` s e o `   e f e c t i v o   y   ` c o v e r I m a g e ` / ` e x c e r p t `   c a l c u l a d o s .   C a m b i o s :  
  
 -   ` t y p e `   u s a   ` r e c u e r d o `   ( n u n c a   ` h i s t o r i a `   e n   e l   c a n a l   n u e v o ) .  
 -   ` e x c e r p t `   y   ` s e o . m e t a D e s c r i p t i o n `   d e   u n   r e c u e r d o   s a l e n   d e l   e x t r a c t o   a u t o m %� t i c o   d e   ` c o n t e n i d o _ h t m l `   s i   e l   c a m p o   e s t %�   e n   a u t o m %� t i c o .  
 -   U n   e v e n t o   c o n s e r v a   e l   b l o q u e   ` e v e n t `   c o m p l e t o   y   s u   ` c a t e g o r y `   p o r   d e f e c t o   ` E v e n t o s ` ;   u n   r e c u e r d o   n o   l l e v a   b l o q u e   ` e v e n t ` .  
 -   ` f i c h a `   s o l o   v i a j a   e n   d e t a l l e / p r e v i e w ,   n u n c a   e n   l i s t a d o s .  
  
 # # #   6 . 3   P a y l o a d   d e   f i n a l   f e l i z  
  
 L a   g a l e r %� a   r e c i b e   u n   o b j e t o   m %� n i m o ,   s i n   c a m p o s   d e   f i c h a :  
  
 ` ` ` j s o n  
 {  
     " i d " :   " w e b _ z z _ t e s t _ f i n a l " ,  
     " t y p e " :   " f i n a l _ f e l i z " ,  
     " t i t l e " :   " Z Z   T E S T   F i n a l " ,  
     " c o v e r I m a g e " :   {  
         " s r c " :   " h t t p s : / / e x a m p l e . o r g / f i n a l - c u a d r a d o . j p g " ,  
         " a l t " :   " Z Z   T E S T   F i n a l "  
     } ,  
     " o r d e n " :   0 ,  
     " p u b l i s h e d A t " :   " 2 0 2 6 - 1 2 - 1 6 T 1 0 : 0 0 : 0 0 . 0 0 0 Z "  
 }  
 ` ` `  
  
 -   S i n   ` s l u g ` ,   ` u r l ` ,   ` c a n o n i c a l ` ,   ` c a t e g o r y ` ,   ` s t a t u s ` ,   ` s e o ` ,   ` c o n t e n t H t m l ` ,   ` e x c e r p t ` ,   ` a n i m a l `   n i   ` o r i g e n _ i d ` .  
 -   S e   o r d e n a   p o r   ` o r d e n `   y ,   d e s p u %#s ,   p o r   ` p u b l i s h e d A t `   c o m o   e l   r e s t o   d e l   l i s t a d o   c u a n d o   s e   p i d e   ` s o r t = o r d e n `   o   p o r   d e f e c t o .  
 -   L a   f o t o   s a l e   e n   f o r m a t o   c u a d r a d o   e n   e l   v i s o r ;   l a   g a l e r %� a   n o   t i e n e   e n l a c e ,   b o t %%n   ,%� V e r   f i c h a ,%W%  n i   ,%� M e   g u s t a ,%W%.  
  
 # #   7 .   M e d i a  
  
 C a r p e t a s   d e n t r o   d e   l a   r a %� z   d e   m e d i a   ( ` D R I V E _ W E B _ F O L D E R _ I D ` ) :  
  
 |   T i p o   |   C a r p e t a   d e   t i p o   |   S u b c a r p e t a   d e   f i c h a   |  
 | - - - | - - - | - - - |  
 |   ` a n i m a l `   /   ` a n i m a l _ g r u p o `   |   ` a n i m a l e s `   |   s l u g   d e   l a   p u b l i c a c i %%n   |  
 |   ` e v e n t o `   /   ` v o l u n t a r i o _ e v e n t o `   |   ` e v e n t o s `   |   s l u g   d e   l a   p u b l i c a c i %%n   |  
 |   ` r e c u e r d o `   y   l e g a d o   ` h i s t o r i a `   |   ` h i s t o r i a s `   ( s e   c o n s e r v a   p a r a   n o   m o v e r   a r c h i v o s )   |   s l u g   d e   l a   p u b l i c a c i %%n   |  
 |   ` f i n a l _ f e l i z `   |   ` f i n a l e s - f e l i c e s `   |   i d   d e   l a   p u b l i c a c i %%n   ( n o   t i e n e   s l u g )   |  
  
 -   ` w e b C a r p e t a P u b l i c a c i o n `   y   ` w e b R u t a C a r p e t a `   u s a n   e s t e   m a p a   e n   P 1 .  
 -   L a   f o t o   d e   u n   ` f i n a l _ f e l i z `   s e   s u b e   o   s e   c o p i a   d e n t r o   d e   ` f i n a l e s - f e l i c e s / < i d > ` ;   s i   s e   c o p i a   d e s d e   u n   a n i m a l ,   l a   c o p i a   e s   i n d e p e n d i e n t e   y   e l   a r c h i v o   o r i g i n a l   n o   s e   t o c a .  
 -   L a s   i m %� g e n e s   y   v %� d e o s   p %Q%b l i c o s   s e   c o m p a r t e n   c o n   e n l a c e   d e   s o l o   l e c t u r a   c o m o   a h o r a ;   l o s   d o c u m e n t o s   s i g u e n   p r i v a d o s .  
  
 # #   8 .   M i g r a c i %%n   ` h i s t o r i a   �� �   r e c u e r d o `  
  
 A l c a n c e   y   g a r a n t %� a s :  
  
 -   S o l o   c a m b i a   ` t i p o `   d e   ` h i s t o r i a `   a   ` r e c u e r d o `   e n   f i l a s   d e   ` W e b P u b l i c a c i o n e s ` .  
 -   C o n s e r v a   t o d a s   l a s   c o l u m n a s :   ` i d ` ,   ` o r i g e n _ i d ` ,   ` s l u g ` ,   ` s l u g _ h i s t o r i a l ` ,   ` e s t a d o _ p u b l i c a c i o n ` ,   ` i n d e x a b l e ` ,   ` l i s t e d ` ,   ` f e a t u r e d ` ,   ` o r d e n ` ,   ` t i t u l o ` ,   ` e x t r a c t o ` ,   ` c o n t e n i d o _ h t m l ` ,   ` c s s _ p u b l i c a c i o n ` ,   ` c a t e g o r i a ` ,   ` e s t a d o _ p u b l i c o ` ,   ` e s p e c i e ` ,   ` a u t o r ` ,   ` t a g s _ j s o n ` ,   ` m e d i a _ j s o n ` ,   ` d o c u m e n t s _ j s o n ` ,   ` m e d i a _ f o l d e r _ i d ` ,   ` s e o _ j s o n ` ,   ` c t a _ j s o n ` ,   ` a n i m a l _ j s o n ` ,   ` e v e n t o _ j s o n ` ,   ` f i c h a _ j s o n ` ,   f e c h a s   y   v e r s i %%n .  
 -   N o   m o d i f i c a   ` A n i m a l e s ` ,   f a m i l i a s ,   a d o p c i o n e s ,   a r c h i v o s   d e   D r i v e   n i   p u b l i c a c i o n e s   d e   o t r o s   t i p o s .  
 -   N o   c r e a   ` f i n a l _ f e l i z ` .  
 -   E s   i d e m p o t e n t e :   s i   s e   r e p i t e ,   n o   c a m b i a   f i l a s   y a   m i g r a d a s .  
 -   S e   e j e c u t a   c o n   c o p i a   p r e v i a   d e   l a   h o j a   y   p r i m e r o   e n   m o d o   d e   s o l o   l e c t u r a   ( d r y - r u n )   c o n   r e c u e n t o   d e   f i l a s   a f e c t a d a s .   S o l o   s e   a p l i c a   c o n   a u t o r i z a c i %%n   y   t r a s   r e v i s a r   e l   r e c u e n t o .  
 -   M i e n t r a s   q u e d e   a l g u n a   f i l a   ` h i s t o r i a `   s i n   m i g r a r ,   e l   l e c t o r   l a   n o r m a l i z a   a   ` r e c u e r d o `   y   e l   c a n a l   p %Q%b l i c o   n o   l a   d u p l i c a   n i   l a   e x p o n e   c o m o   ` h i s t o r i a ` .  
  
 # #   9 .   R e s u m e n   y   s a l u d   d e l   g e s t o r  
  
 ` w e b R e s u m e n `   e n   P 1 :  
  
 -   ` r e s u m e n `   c o n t i e n e   ` a n i m a l ` ,   ` a n i m a l _ g r u p o ` ,   ` e v e n t o ` ,   ` r e c u e r d o `   y   ` f i n a l _ f e l i z ` .   L a s   f i l a s   l e g a d a s   ` h i s t o r i a `   c u e n t a n   e n   ` r e c u e r d o ` .  
 -   ` t o t a l e s `   s u m a   t a m b i %#n   ` r e c u e r d o `   y   ` f i n a l _ f e l i z `   ( y   m a n t i e n e   l o s   t o t a l e s   a c t u a l e s   d e   a n i m a l e s ,   g r u p o s   y   e v e n t o s ) .  
 -   ` i n c o m p l e t a s `   u s a   l a   v a l i d a c i %%n   p o r   t i p o   d e   l a   s e c c i %%n   4 .   N o   m a r c a   u n   ` f i n a l _ f e l i z `   c o m o   i n c o m p l e t o   p o r   f a l t a   d e   S E O ;   s o l o   p o r   f a l t a   d e   n o m b r e   o   p o r t a d a .  
 -   ` s i n _ s e o `   e x c l u y e   ` f i n a l _ f e l i z ` .   U n   r e c u e r d o   c o n   c o n t e n i d o   v %� l i d o   y   S E O   a u t o m %� t i c o   n o   c u e n t a   c o m o   s i n   S E O .  
 -   ` s a l u d . h u e r f a n a s `   s i g u e   l i m i t a d a   a   a n i m a l e s   y   g r u p o s .  
 -   ` s a l u d . s l u g s _ d u p l i c a d o s `   i g n o r a   ` f i n a l _ f e l i z `   ( n o   t i e n e   s l u g )   y   c o m p a r a   s l u g s   d e   l o s   t i p o s   c o n   r u t a .  
 -   ` s a l u d . s i n _ p o r t a d a `   s o l o   c u e n t a   t i p o s   c o n   p o r t a d a   o b l i g a t o r i a   ( ` a n i m a l ` ,   ` a n i m a l _ g r u p o ` ,   ` e v e n t o ` ,   ` f i n a l _ f e l i z ` ) ;   u n   r e c u e r d o   s i n   p o r t a d a   n o   e s   i n c o m p l e t o .  
 -   ` v o l u n t a r i o _ e v e n t o `   s i g u e   f u e r a   d e   l o s   t o t a l e s   p %Q%b l i c o s   d e l   g e s t o r   c o m o   h a s t a   a h o r a .  
  
 # #   1 0 .   P r e r e n d e r   y   r e t i r a d a s  
  
 -   E l   p r e r e n d e r   s o l o   g e n e r a   p %� g i n a s   p a r a   p u b l i c a c i o n e s   s e r v i d a s   c o n   r u t a   y   s l u g :   ` a n i m a l ` ,   ` a n i m a l _ g r u p o ` ,   ` e v e n t o `   y   ` r e c u e r d o ` .  
 -   ` f i n a l _ f e l i z `   n o   g e n e r a   p %� g i n a   H T M L ,   n o   e n t r a   e n   ` s i t e m a p . x m l ` ,   n o   g e n e r a   l %� p i d a   y   n o   g e n e r a   r e d i r e c c i %%n .  
 -   ` v o l u n t a r i o _ e v e n t o `   n u n c a   e n t r a   e n   e l   p r e r e n d e r .  
 -   U n   r e c u e r d o   c o n s e r v a   ` / h i s t o r i a s / < s l u g > ` ;   u n   e v e n t o   c o n s e r v a   ` / e v e n t o s / < s l u g > ` .  
 -   O c u l t a r   o   r e t i r a r   u n   f i n a l   f e l i z   s o l o   l o   q u i t a   d e   l a   g a l e r %� a   y   d e l   l i s t a d o   p %Q%b l i c o ;   n o   d e j a   p %� g i n a   4 1 0 .  
  
 # #   1 1 .   C r i t e r i o s   d e   a c e p t a c i %%n   p a r a   P 1  
  
 -   ` W E B _ T I P O S `   a c e p t a   ` r e c u e r d o `   y   ` f i n a l _ f e l i z ` ;   l a s   e s c r i t u r a s   n u e v a s   n o   c r e a n   ` h i s t o r i a ` .  
 -   V a l i d a c i %%n   p o r   t i p o   p r o b a d a   c o n   d a t o s   ` Z Z   T E S T ` :   e v e n t o ,   r e c u e r d o   y   f i n a l   f e l i z ;   b o r r a d o r   p a s a ,   p u b l i c a d o   i n c o m p l e t o   s e   b l o q u e a   c o n   ` f a l t a n ` .  
 -   S l u g   a u t o m %� t i c o   d e   e v e n t o   c o n   f e c h a   l o c a l   y   d e   r e c u e r d o ;   s u f i j o s   ` - 2 ` ,   ` - 3 ` ;   U R L   p u b l i c a d a   e s t a b l e ;   h i s t o r i a l   y   r e d i r e c c i %%n .  
 -   M e t a   t i t l e / m e t a   d e s c r i p t i o n   a u t o m %� t i c o s ;   e d i c i %%n   m a n u a l   l o s   d e s a c t i v a ;   ,%� R e s t a b l e c e r   a u t o m %� t i c o ,%W%  l o s   r e c u p e r a .  
 -   ` f i n a l _ f e l i z `   s i n   s l u g ,   S E O   n i   d e s c r i p c i %%n ;   s u   p o r t a d a   s e   g u a r d a   e n   ` f i n a l e s - f e l i c e s ` ;   s i   v i e n e   d e   a n i m a l   a d o p t a d o ,   s e   c o p i a   l a   f o t o   s i n   t o c a r   a l   a n i m a l .  
 -   M i g r a c i %%n   ` h i s t o r i a   �� �   r e c u e r d o `   e n   d r y - r u n   y   a p l i c a c i %%n   c o n   r e c u e n t o ,   c o n s e r v a n d o   t o d o s   l o s   c a m p o s .  
 -   R e s u m e n   y   s a l u d   s e p a r a d o s ;   ` f i n a l _ f e l i z `   n o   c u e n t a   c o m o   i n c o m p l e t o   p o r   S E O .  
 -   P r u e b a s   l o c a l e s   e n   v e r d e   y   p r u e b a   d e   p r o d u c c i %%n   c o n   d a t o s   ` Z Z   T E S T `   ( c r e a r ,   p u b l i c a r ,   o c u l t a r ,   r e t i r a r   y   l i m p i a r )   a n t e s   d e   p a s a r   a   P 2 .  
  
 # #   1 2 .   V e r i f i c a c i %%n   d e   P 0  
  
 -   * * L o c a l : * *   ` n p m   t e s t `   �� �   4 3 8   t e s t s ,   4 3 8   p a s s ,   0   f a i l ,   0   s k i p   ( 1 6 / 1 2 / 2 0 2 6 ) .   N o   s e   m o d i f i c %%  c %%d i g o   d e   p r o d u c t o .  
 -   * * P r o d u c c i %%n : * *   c o m p r o b a c i %%n   d e   s o l o   l e c t u r a   d e   q u e   e l   f r o n t e n d   p u b l i c a d o   r e s p o n d e   y   s i r v e   ` s w . j s `   v 9 4 1 ,   y   d e   q u e   e l   b a c k e n d   r e s p o n d e   ` c o n f i g - p u b l i c a `   c o n   %#x i t o .   N o   s e   c r e a r o n   n i   l e y e r o n   d a t o s   d e l   g e s t o r   p a r a   e s t a   p r u e b a ;   P 0   n o   d e s p l i e g a   c a m b i o s   d e   c %%d i g o .  
 -   * * C o m m i t : * *   d o c u m e n t a c i %%n   y   p l a n   a c t u a l i z a d o s   e n   ` d o c s / `   y   ` m e m o r y . m d ` ;   ` a p p s - s c r i p t / C a r t e l C o n f i g . g s `   s i g u e   f u e r a   d e   g i t .  
 

---

# D. QA publicaciones ZZ TEST — detalle completo

��#   C h e c k l i s t   d e   Q A   �� �   P u b l i c a c i o n e s   c o n   d a t o s   Z Z   T E S T  
  
 >   2 0 2 6 - 1 2 - 1 6   ,%V%  C u b r e   * * e v e n t o ,   r e c u e r d o   y   f i n a l   f e l i z * * :   c r e a r ,   p u b l i c a r ,   o c u l t a r ,   r e t i r a r   y   l i m p i a r .  
 >   R e q u i e r e   a u t o r i z a c i %%n   e x p r e s a   p a r a   e s c r i b i r   e n   p r o d u c c i %%n .   U s a   s o l o   d a t o s   f i c t i c i o s   c o n   p r e f i j o   ` Z Z   T E S T   < T S > ` ;   n u n c a   u s e s   a n i m a l e s ,   f o t o s   n i   p e r s o n a s   r e a l e s .  
 >   C o n t r a t o :   [ ` C O N T R A T O _ P U B L I C A C I O N E S _ 2 0 2 6 - 1 2 - 1 6 . m d ` ] ( C O N T R A T O _ P U B L I C A C I O N E S _ 2 0 2 6 - 1 2 - 1 6 . m d )   ,%V%  P l a n :   [ ` P L A N _ P U B L I C A C I O N E S _ Y _ B A C K L O G _ 2 0 2 6 - 1 2 - 1 6 . m d ` ] ( P L A N _ P U B L I C A C I O N E S _ Y _ B A C K L O G _ 2 0 2 6 - 1 2 - 1 6 . m d )   ,%� P 7 .  
 >   E s t a d o   ( 1 6 / 1 2 / 2 0 2 6 ) :   Q A   f u n c i o n a l   e j e c u t a d a   c o n   d a t o s   ` Z Z   T E S T   2 0 2 6 1 2 1 6 1 8 3 4 2 2 `   ( e v e n t o ,   r e c u e r d o   y   f i n a l   f e l i z ;   c r e a r   �� �   p u b l i c a r   �� �   o c u l t a r   �� �   r e t i r a r   �� �   r e s t a u r a r   �� �   e l i m i n a r )   y   s i m u l a c i %%n   ` h i s t o r i a   �� �   r e c u e r d o `   e n   s e c o   s i n   a p l i c a r   c a m b i o s .   B a c k e n d   v e r s i %%n   2 9 0 .   E v i d e n c i a   e n   ` t e s t - r e s u l t s / q a - p u b l i c a c i o n e s - z z - t e s t - 2 0 2 6 - 1 2 - 1 6 . l o g `   ( n o   v e r s i o n a d o ;   s i n   t o k e n s ) .  
 >   E j e c u c i %%n :   a l t a s   y   t r a n s i c i o n e s   p o r   A P I ;   U I   d e l   g e s t o r ,   v i s o r   y   e s t %� t i c o   v e r i f i c a d o s   e n   c a d a   e s t a d o .   L a s   U R L s   d e   p o r t a d a   s o n   f i c t i c i a s   ( ` e x a m p l e . o r g ` ) ,   p o r   l o   q u e   e l   v i s o r   m u e s t r a   4 0 4   d e   e s a s   i m %� g e n e s   y   n i n g %Q%n   e r r o r   J S .  
 >   N o t a c i %%n :   t o d a s   l a s   l l a m a d a s   v a n   a   ` A P I _ U R L ? e n d p o i n t = < e n d p o i n t > `   ( c o n   ` & t o k e n = < t o k e n > `   e n   e l   g e s t o r   y   s i n   t o k e n   e n   e l   c a n a l   p %Q%b l i c o ) .   A %�%a d e   ` n o c a c h e = 1 `   a   l a s   l e c t u r a s   p %Q%b l i c a s   p a r a   s a l t a r   l a   c a c h %#  d e   6 0   s .  
  
 # #   0 .   P r e p a r a c i %%n   y   p u e r t a   d e   e n t r a d a  
  
 -   [ x ]   * * B a c k e n d   d e s p l e g a d o   ( 1 6 / 1 2 / 2 0 2 6 ) : * *   ` a p p s - s c r i p t / C o d e . g s `   y   ` a p p s - s c r i p t / W e b P u b l i c a c i o n e s . g s `   s u b i d o s   a   A p p s   S c r i p t   y   d e s p l e g a d o s   e n   l a   * * v e r s i %%n   2 9 0 * *   ( m i s m a   U R L ) .   N o   s e   s u b i %%  ` a p p s - s c r i p t / B a c k u p . g s ` .  
 -   [ x ]   * * G a t e   d e l   c a n a l   n u e v o   ( 1 6 / 1 2 / 2 0 2 6 ) : * *   c o n   t o k e n   a d m i n ,   ` G E T   ? e n d p o i n t = w e b - r e s u m e n `   d e v u e l v e   ` r e c u e r d o `   y   ` f i n a l _ f e l i z `   e n   ` d a t a . r e s u m e n ` ;   ` r e c u e r d o s - p u b l i c o s ` ,   ` h i s t o r i a s - p u b l i c a s ` ,   ` f i n a l e s - f e l i c e s - p u b l i c o s ` ,   ` p u b l i c a c i o n e s ? t y p e = r e c u e r d o | e v e n t o | f i n a l _ f e l i z ` ,   ` v 1 / r e c u e r d o s `   y   ` v 1 / f i n a l e s - f e l i c e s `   r e s p o n d e n   ` s t a t u s :   " s u c c e s s " `   s i n   t o k e n .   S i   u n   e n t o r n o   d e v u e l v e   ,%� T o k e n   n o   p r o p o r c i o n a d o ,%W%,   e l   ` C o d e . g s `   a c t i v o   e s   a n t i g u o :   * * p a r a r * *   y   d e s p l e g a r   a n t e s   d e   e s c r i b i r   d a t o s .  
 -   [ x ]   * * T o k e n   a d m i n   t e m p o r a l * *   v i g e n t e ;   n o   p e g a r   t o k e n s   e n   i n f o r m e s ,   c a p t u r a s   n i   ` m e m o r y . m d ` .   S e   p u e d e   r e g e n e r a r   c o n   ` . i n t e r n a l - d o c s / t o k e n - a d m i n . j s `   s i n   g u a r d a r l o .   U s a d o   s o l o   e n   m e m o r i a   d u r a n t e   l a   p a s a d a   y   b o r r a d o   a l   t e r m i n a r .  
 -   [ x ]   * * D e p l o y   a u t o m %� t i c o * *   d i s p o n i b l e   ( ` P O S T   ? e n d p o i n t = w e b - d e p l o y - e s t a d o ` ) :   ` c o n f i g u r a d o :   t r u e ` ,   w o r k f l o w   ` d e p l o y . y m l ` .   P u b l i c a r ,   o c u l t a r   y   r e t i r a r   d i s p a r a r o n   d e p l o y ;   l a   p a r t e   e s t %� t i c a   t a r d %%  ~ 8 �� � 9   m i n   p o r   l a   i n s t a l a c i %%n   d e   P l a y w r i g h t   y   e l   p r e r e n d e r .   L a s   l e c t u r a s   p %Q%b l i c a s   u s a n   ` n o c a c h e = 1 ` .   E l   r u n   1 0 4 5   ( p u b l i c a d o )   f a l l %%  e n   ,%� P r e r e n d e r   p %Q%b l i c o ,%W%  p o r   u n a   l e c t u r a   t r a n s i t o r i a   d e   l a   f i c h a   r e a l   ` l u r ` ;   s e   r e l a n z %%  e l   d e p l o y   y   e l   r u n   1 0 4 6   q u e d %%  e n   v e r d e .  
 -   [ x ]   * * S i n   r e s t o s   ` Z Z   T E S T `   p r e v i o s * *   e n   E v e n t o s ,   R e c u e r d o s   n i   F i n a l e s   f e l i c e s .   P r e f l i g h t   1 7 / 1 7   O K .   B a s e l i n e :   e v e n t o   ` { t o t a l : 4 ,   p u b l i c a d o s : 0 ,   b o r r a d o r e s : 2 ,   r e t i r a d o s : 2 } ` ,   r e c u e r d o   ` { t o t a l : 1 ,   p u b l i c a d o s : 1 } ` ,   f i n a l _ f e l i z   ` { t o t a l : 0 } ` ;   t o t a l e s   b a s e :   8 1   p u b l i c a d o s ,   3   r e t i r a d o s ,   5   i n c o m p l e t a s ,   2   s i n   S E O .  
 -   [ x ]   * * D a t o s   d e   l a   p a s a d a : * *   ` T S = 2 0 2 6 1 2 1 6 1 8 3 4 2 2 ` ,   ` F E C H A = 2 0 2 6 - 1 2 - 2 3 ` ;   i n i c i o   1 6 / 1 2 / 2 0 2 6   1 8 : 3 0   C E T   ( 1 7 : 3 0   U T C ) ;   o p e r a d o r :   s e s i %%n   d e   Q A   e n   l o c a l .  
 -   [ x ]   * * P o r t a d a   d e   p r u e b a : * *   U R L s   ` h t t p s : / / e x a m p l e . o r g / z z - t e s t - * . j p g `   ( f i c t i c i a s ) ;   f i n a l   f e l i z   c o n   ` o r i g e n _ t i p o :   m a n u a l ` ,   s i n   a n i m a l   r e a l .  
 -   [ x ]   * * B a s e   d e   l a   w e b   e s t %� t i c a * *   ( ` P U B L I C _ W E B _ B A S E _ U R L ` / U R L   d e   P a g e s )   y   ` P R O D _ U R L `   d e l   p a n e l   d i s p o n i b l e s   s i   v a s   a   r e v i s a r   v i s o r   y   p %� g i n a s   e s t %� t i c a s .   B a s e   d e   P a g e s :   ` h t t p s : / / g n - a d m i n . g i t h u b . i o / a d m i n - d a s h b o a r d ` ;   g e s t o r   y   v i s o r   r e v i s a d o s   e n   e l   s e r v i d o r   l o c a l   ` 1 2 7 . 0 . 0 . 1 : 8 0 8 0 `   c o n t r a   l a   A P I   d e   p r o d u c c i %%n .   ` s i t e m a p `   A P I   v a c %� o   p o r   d i s e %�%o   ( ` S i n   d o m i n i o   p %Q%b l i c o ` ) ;   s e   v a l i d %%  e l   ` s i t e m a p . x m l `   g e n e r a d o   p o r   e l   d e p l o y .  
  
 # #   1 .   D a t o s   y   p a y l o a d s   ` Z Z   T E S T `  
  
 S u s t i t u y e   ` < T S > `   p o r   e l   v a l o r   d e   e s t a   p a s a d a .   L o s   s l u g s   e x p l %� c i t o s   e v i t a n   c o l i s i o n e s   y   p e r m i t e n   c o m p r o b a r   U R L s ;   e l   p r e f i j o   ` Z Z   T E S T   < T S > `   e s   e l   q u e   s e   u s a   p a r a   b u s c a r   y   l i m p i a r .   S i   q u i e r e s   p r o b a r   e l   s l u g   a u t o m %� t i c o ,   o m i t e   ` s l u g `   y   a n o t a   e l   q u e   g e n e r e   e l   b a c k e n d .  
  
 # # #   1 . 1   E v e n t o  
  
 D a t o s :   t %� t u l o   ` Z Z   T E S T   < T S >   E v e n t o ` ,   s l u g   ` z z - t e s t - e v e n t o - < T S > ` ,   f e c h a   f u t u r a ,   m o d a l i d a d   ` m e r c a d i l l o ` ,   l u g a r   ` P a r q u e   d e   p r u e b a ` .  
  
 ` ` ` j s o n  
 {  
     " t i p o " :   " e v e n t o " ,  
     " t i t u l o " :   " Z Z   T E S T   < T S >   E v e n t o " ,  
     " s l u g " :   " z z - t e s t - e v e n t o - < T S > " ,  
     " e s t a d o _ p u b l i c a c i o n " :   " b o r r a d o r " ,  
     " e x t r a c t o " :   " E v e n t o   d e   p r u e b a   Z Z   T E S T   p a r a   v a l i d a r   e l   c i c l o   d e   p u b l i c a c i o n e s . " ,  
     " c o n t e n i d o _ h t m l " :   " < p > A c t i v i d a d   f i c t i c i a   d e   p r u e b a   Z Z   T E S T   p a r a   c o m p r o b a r   e l   c i c l o   c o m p l e t o   d e   p u b l i c a c i %%n ,   o c u l t a c i %%n   y   r e t i r a d a . < / p > " ,  
     " m e d i a " :   {  
         " c o v e r I m a g e " :   {  
             " s r c " :   " h t t p s : / / e x a m p l e . o r g / z z - t e s t - e v e n t o - < T S > . j p g " ,  
             " a l t " :   " Z Z   T E S T   < T S >   E v e n t o "  
         }  
     } ,  
     " e v e n t " :   {  
         " s t a r t D a t e " :   " < F E C H A > " ,  
         " e n d D a t e " :   " < F E C H A > " ,  
         " a l l D a y " :   t r u e ,  
         " t i m e z o n e " :   " E u r o p e / M a d r i d " ,  
         " k i n d " :   " m e r c a d i l l o " ,  
         " l o c a t i o n " :   {   " n a m e " :   " P a r q u e   d e   p r u e b a "   }  
     }  
 }  
 ` ` `  
  
 C a m p o s   o b l i g a t o r i o s   p a r a   p u b l i c a r :   ` t i t u l o ` ,   ` e v e n t . s t a r t D a t e `   v %� l i d a ,   ` e x t r a c t o `   ( 1 �� � 1 6 0 ) ,   ` c o n t e n i d o _ h t m l `   �� �   4 0   c a r a c t e r e s   y   p o r t a d a .   E l   b a c k e n d   c o m p l e t a   ` c a t e g o r i a :   " E v e n t o s " `   y   e l   S E O   a u t o m %� t i c o   s i   f a l t a n .  
  
 # # #   1 . 2   R e c u e r d o  
  
 D a t o s :   t %� t u l o   ` Z Z   T E S T   < T S >   R e c u e r d o ` ,   s l u g   ` z z - t e s t - r e c u e r d o - < T S > ` ,   c o n t e n i d o   �� �   4 0   c a r a c t e r e s ,   s i n   ` e x t r a c t o `   n i   ` e v e n t ` .  
  
 ` ` ` j s o n  
 {  
     " t i p o " :   " r e c u e r d o " ,  
     " t i t u l o " :   " Z Z   T E S T   < T S >   R e c u e r d o " ,  
     " s l u g " :   " z z - t e s t - r e c u e r d o - < T S > " ,  
     " e s t a d o _ p u b l i c a c i o n " :   " b o r r a d o r " ,  
     " c o n t e n i d o _ h t m l " :   " < p > R e c u e r d o   f i c t i c i o   d e   p r u e b a   Z Z   T E S T   p a r a   c o m p r o b a r   e l   c i c l o   d e   p u b l i c a c i %%n   y   s u   r u t a   / h i s t o r i a s / . < / p > " ,  
     " m e d i a " :   {  
         " c o v e r I m a g e " :   {  
             " s r c " :   " h t t p s : / / e x a m p l e . o r g / z z - t e s t - r e c u e r d o - < T S > . j p g " ,  
             " a l t " :   " Z Z   T E S T   < T S >   R e c u e r d o "  
         }  
     }  
 }  
 ` ` `  
  
 C a m p o s   o b l i g a t o r i o s   p a r a   p u b l i c a r :   ` t i t u l o `   y   ` c o n t e n i d o _ h t m l `   �� �   4 0   c a r a c t e r e s .   L a   p o r t a d a   e s   o p c i o n a l   ( s e   i n c l u y e   a q u %�   p a r a   r e v i s a r   l a   t a r j e t a ) .   E l   b a c k e n d   c o m p l e t a   ` c a t e g o r i a :   " R e c u e r d o s " ` ,   ` e x c e r p t `   y   m e t a   d e s c r i p t i o n   d e s d e   e l   t e x t o   p l a n o   ( m %� x i m o   1 6 0 ) .  
  
 # # #   1 . 3   F i n a l   f e l i z  
  
 D a t o s :   n o m b r e   ` Z Z   T E S T   < T S >   F i n a l ` ,   s i n   ` s l u g ` ,   s i n   c o n t e n i d o   y   s i n   S E O ;   o r i g e n   m a n u a l   ( n o   u s a r   u n   a n i m a l   r e a l ) .  
  
 ` ` ` j s o n  
 {  
     " t i p o " :   " f i n a l _ f e l i z " ,  
     " t i t u l o " :   " Z Z   T E S T   < T S >   F i n a l " ,  
     " e s t a d o _ p u b l i c a c i o n " :   " b o r r a d o r " ,  
     " o r i g e n _ t i p o " :   " m a n u a l " ,  
     " m e d i a " :   {  
         " c o v e r I m a g e " :   {  
             " s r c " :   " h t t p s : / / e x a m p l e . o r g / z z - t e s t - f i n a l - < T S > . j p g " ,  
             " a l t " :   " Z Z   T E S T   < T S >   F i n a l "  
         }  
     }  
 }  
 ` ` `  
  
 C a m p o s   o b l i g a t o r i o s   p a r a   p u b l i c a r :   ` t i t u l o `   y   p o r t a d a   c u a d r a d a .   E l   b a c k e n d   g u a r d a   ` s l u g :   " " ` ,   ` c a t e g o r i a :   " " ` ,   ` s e o _ j s o n :   { } `   y   n o   c r e a   f i c h a   n i   U R L   i n d i v i d u a l .  
  
 # # #   1 . 4   C r e d e n c i a l e s   d e   p r u e b a   p a r a   l a   t a b l a   d e   e v i d e n c i a  
  
 |   T i p o   |   I D   d e v u e l t o   |   S l u g   |   E s t a d o   i n i c i a l   |  
 | - - - | - - - | - - - | - - - |  
 |   E v e n t o   |   ` w e b _ 4 0 e e c 0 2 0 - 1 9 f 7 - 4 a a 3 - 8 4 2 c - 4 6 7 e d 3 b d 1 f a d `   |   ` z z - t e s t - e v e n t o - 2 0 2 6 1 2 1 6 1 8 3 4 2 2 `   |   ` b o r r a d o r `   |  
 |   R e c u e r d o   |   ` w e b _ 5 b 5 7 1 d 9 b - 0 7 a 0 - 4 f 5 4 - 9 3 f 0 - b c 2 3 7 7 0 9 7 0 5 d `   |   ` z z - t e s t - r e c u e r d o - 2 0 2 6 1 2 1 6 1 8 3 4 2 2 `   |   ` b o r r a d o r `   |  
 |   F i n a l   f e l i z   |   ` w e b _ 3 3 2 b 4 2 0 2 - 8 e 4 8 - 4 9 5 3 - a 2 4 8 - d 9 f 1 7 6 c 0 4 0 8 c `   |   * ( n o   t i e n e ) *   |   ` b o r r a d o r `   |  
  
 P a s a d a :   ` Z Z   T E S T   2 0 2 6 1 2 1 6 1 8 3 4 2 2 ` ,   f e c h a   d e   e v e n t o   ` 2 0 2 6 - 1 2 - 2 3 ` ,   p o r t a d a s   f i c t i c i a s   ` h t t p s : / / e x a m p l e . o r g / z z - t e s t - * . j p g ` .  
  
 # #   2 .   C r e a r   l o s   t r e s   b o r r a d o r e s  
  
 R u t a   r e c o m e n d a d a   e n   e l   g e s t o r :   ` # w e b `   �� �   p e s t a %�%a   * * E v e n t o s   /   R e c u e r d o s   /   F i n a l e s   f e l i c e s * *   �� �   b o t %%n   * * N u e v o   e v e n t o   /   N u e v o   r e c u e r d o   /   N u e v o   f i n a l   f e l i z * * .   L a   r u t a   A P I   e q u i v a l e n t e   e s   ` P O S T   ? e n d p o i n t = w e b - e v e n t o s `   c o n   l o s   p a y l o a d s   d e l   ,%� 1 .  
  
 -   [ x ]   * * E v e n t o : * *   a l t a   p o r   A P I   c o n   e l   p a y l o a d   d e   ,%� 1 . 1   ( ` k i n d :   m e r c a d i l l o ` ,   l u g a r   ` P a r q u e   d e   p r u e b a ` ,   p o r t a d a   f i c t i c i a ,   e s t a d o   ` b o r r a d o r ` ) .   F i l a   * * B o r r a d o r   /   C o m p l e t a * *   v e r i f i c a d a   e n   l a   p e s t a %�%a   E v e n t o s .  
 -   [ x ]   * * R e c u e r d o : * *   a l t a   p o r   A P I   c o n   e l   p a y l o a d   d e   ,%� 1 . 2 ;   s i n   d e s c r i p c i %%n   c o r t a ,   f e c h a   d e   e v e n t o   n i   l o g %� s t i c a .   F i l a   * * B o r r a d o r   /   C o m p l e t a * *   e n   R e c u e r d o s .  
 -   [ x ]   * * F i n a l   f e l i z : * *   a l t a   p o r   A P I   c o n   ` o r i g e n _ t i p o :   m a n u a l ` ,   n o m b r e   y   p o r t a d a   f i c t i c i a .   F i l a   * * B o r r a d o r   /   C o m p l e t a * *   e n   F i n a l e s   f e l i c e s ;   s i n   s l u g ,   c a t e g o r %� a   n i   S E O .  
 -   [ x ]   L o s   t r e s   a p a r e c e n   e n   s u   p e s t a %�%a   c o n   b a d g e   * * B o r r a d o r * * ;   c o n t a d o r e s   ` w e b - r e s u m e n ` :   e v e n t o   4 �� � 5 ,   r e c u e r d o   1 �� � 2 ,   f i n a l _ f e l i z   0 �� � 1 .   I D s   e n   ,%� 1 . 4 .  
 -   [ x ]   * * N o   s a l e n   a l   c a n a l   p %Q%b l i c o : * *   ` G E T   p u b l i c a c i o n e s & t y p e = e v e n t o ` ,   ` G E T   p u b l i c a c i o n e s & t y p e = r e c u e r d o `   y   ` G E T   f i n a l e s - f e l i c e s - p u b l i c o s `   ( c o n   ` n o c a c h e = 1 ` )   n o   c o n t i e n e n   l o s   t %� t u l o s   ` Z Z   T E S T   < T S > `   a n t e s   d e   p u b l i c a r .   E n   e v e n t o   y   r e c u e r d o ,   e l   d e t a l l e   p o r   s l u g   d e v u e l v e   ` P u b l i c a c i %%n   n o   e n c o n t r a d a `   ( n o   ` g o n e ` ) .   L o s   f i n a l e s   f e l i c e s   n o   t i e n e n   s l u g   n i   d e t a l l e .  
 -   [ x ]   * * V a l i d a c i %%n   m %� n i m a   ( o p c i o n a l ) : * *   e j e c u t a d a   c o n   b o r r a d o r e s   e x t r a   ( e l i m i n a d o s   d e s p u %#s ) :   e v e n t o   i n c o m p l e t o   a v i s a   ` s t a r t D a t e ,   e x t r a c t o ,   c o n t e n i d o _ h t m l ,   c o v e r I m a g e ` ;   r e c u e r d o   c o r t o   a v i s a   ` c o n t e n i d o _ h t m l ` ;   f i n a l   s i n   n o m b r e / f o t o   a v i s a   ` t i t u l o ,   c o v e r I m a g e ` ;   r e c u e r d o   s i n   p o r t a d a   g u a r d a   c o m o   b o r r a d o r   c o n   ` c o m p l e t i t u d . o k = t r u e ` .  
     -   E v e n t o   s i n   f e c h a   /   e x t r a c t o   /   p o r t a d a   �� �   ` s t a t u s :   " w a r n i n g " `   y   ` d a t a `   c o n   l o s   c a m p o s   q u e   f a l t a n   ( ` s t a r t D a t e ` ,   ` e x t r a c t o ` ,   ` c o n t e n i d o _ h t m l ` ,   ` c o v e r I m a g e ` ) .  
     -   R e c u e r d o   c o n   m e n o s   d e   4 0   c a r a c t e r e s   d e   t e x t o   �� �   a v i s o   c o n   ` c o n t e n i d o _ h t m l ` ;   s i n   p o r t a d a   d e b e   p o d e r   p u b l i c a r s e .  
     -   F i n a l   f e l i z   s i n   n o m b r e   o   s i n   f o t o   �� �   a v i s o   c o n   ` t i t u l o `   o   ` c o v e r I m a g e ` .  
     -   U n   b o r r a d o r   i n c o m p l e t o   s e   g u a r d a   s i n   e r r o r ;   s o l o   f a l l a   a l   p u b l i c a r .  
  
 # #   3 .   P u b l i c a r  
  
 E n   c a d a   f i l a   u s a   e l   m e n %Q%  * * �� �   �� �   P u b l i c a r * * ;   r e s p u e s t a   A P I   e q u i v a l e n t e :   ` P O S T   ? e n d p o i n t = w e b - e v e n t o s - e s t a d o `   c o n   ` {   " i d " :   " < I D > " ,   " e s t a d o _ p u b l i c a c i o n " :   " p u b l i c a d o "   } ` .   S i   l a   r e s p u e s t a   t r a e   ` d e p l o y ` ,   a n o t a   s i   s e   d i s p a r %%  o   q u e d %%  e n   c o l a .  
  
 -   [ x ]   * * E v e n t o : * *   p a s a   a   * * P u b l i c a d o * * .   E n   ` G E T   e v e n t o s - p u b l i c o s & n o c a c h e = 1 `   a p a r e c e   ` t y p e :   " e v e n t o " ` ,   ` u r l :   " / e v e n t o s / z z - t e s t - e v e n t o - 2 0 2 6 1 2 1 6 1 8 3 4 2 2 " ` ,   c a t e g o r %� a   ` E v e n t o s `   y   b l o q u e   ` e v e n t `   c o m p l e t o   ( ` s t a r t D a t e :   2 0 2 6 - 1 2 - 2 3 ` ,   ` a l l D a y :   t r u e ` ,   ` k i n d :   m e r c a d i l l o ` ,   ` l o c a t i o n . n a m e :   P a r q u e   d e   p r u e b a ` ) .   D e t a l l e   p o r   s l u g   ` s u c c e s s ` .   T r a s   e l   r e d e p l o y   1 0 4 6 ,   e l   s i t e m a p   i n c l u y e   l a   U R L   y   e x i s t e   l a   p %� g i n a   e s t %� t i c a .  
 -   [ x ]   * * R e c u e r d o : * *   p a s a   a   * * P u b l i c a d o * * .   E n   ` G E T   r e c u e r d o s - p u b l i c o s & n o c a c h e = 1 `   ( y   a l i a s   ` h i s t o r i a s - p u b l i c a s ` )   a p a r e c e   ` t y p e :   " r e c u e r d o " ` ,   ` u r l :   " / h i s t o r i a s / z z - t e s t - r e c u e r d o - 2 0 2 6 1 2 1 6 1 8 3 4 2 2 " ` ,   c a t e g o r %� a   ` R e c u e r d o s `   y   s i n   b l o q u e   ` e v e n t ` .   ` e x c e r p t `   y   ` s e o . m e t a D e s c r i p t i o n `   s a l e n   d e l   t e x t o   p l a n o   ( �� � 1 6 0   c a r a c t e r e s ) .   D e t a l l e   ` s u c c e s s ` .   S i t e m a p   y   p %� g i n a   e s t %� t i c a   p r e s e n t e s   t r a s   e l   r e d e p l o y   1 0 4 6 .  
 -   [ x ]   * * F i n a l   f e l i z : * *   p a s a   a   * * P u b l i c a d o * * .   A p a r e c e   e n   ` G E T   f i n a l e s - f e l i c e s - p u b l i c o s & n o c a c h e = 1 `   y   e n   ` G E T   p u b l i c a c i o n e s & t y p e = f i n a l _ f e l i z & n o c a c h e = 1 ` ,   y   * * n o * *   e n   ` G E T   p u b l i c a c i o n e s `   s i n   ` t y p e ` .   P a y l o a d   m %� n i m o   e x a c t o   ( ` i d ` ,   ` t y p e ` ,   ` t i t l e ` ,   ` c o v e r I m a g e ` ,   ` o r d e n ` ,   ` p u b l i s h e d A t ` ) ,   s i n   c a m p o s   p r o h i b i d o s .  
 -   [ x ]   * * F i n a l   f e l i z ,   s i n   f i c h a : * *   s i n   p e t i c i %%n   d e   ` p u b l i c a c i o n `   p o r   s l u g ;   s i t e m a p   n o   l o   i n c l u y e ;   f u e r a   d e   ` r e t i r a d a s ` ,   ` r e d i r e c t s `   y   ` p u b l i c a c i o n e s / i n d e x . j s o n ` ;   s i n   d e t a l l e   p o r   i d ,   s i n   l %� p i d a   4 1 0   y   s i n   p %� g i n a   e s t %� t i c a   ( 4 0 4 ) .  
 -   [ x ]   * * V i s o r   p %Q%b l i c o : * *   e n   l o c a l   ( ` 1 2 7 . 0 . 0 . 1 : 8 0 8 0 / p u b l i c o ` )   l a s   t a r j e t a s   d e   e v e n t o   y   r e c u e r d o   e n l a z a n   a   ` # / p u b l i c a c i o n / < s l u g > `   y   a b r e n   s u   f i c h a ;   e n   ` # / f i n a l e s - f e l i c e s `   e l   f i n a l   s e   p i n t a   e n   ` f i g u r e . p u b - f i n a l `   c o n   f o t o   y   n o m b r e ,   s i n   e n l a c e ,   b o t %%n   ,%� V e r   f i c h a ,%W%  n i   ,%� M e   g u s t a ,%W%.   S i n   e r r o r e s   J S ;   s o l o   4 0 4   d e   l a s   i m %� g e n e s   f i c t i c i a s   ` e x a m p l e . o r g ` .  
 -   [ x ]   L a s   f i l a s   p u b l i c a d a s   m u e s t r a n   * * O c u l t a r * *   y   * * R e t i r a r * *   ( e v e n t o / r e c u e r d o ) ;   e l   f i n a l   f e l i z   m u e s t r a   * * O c u l t a r * *   y   * * Q u i t a r * * .   L a   c o m p l e t i t u d   n o   m a r c a   S E O   p e n d i e n t e   a l   f i n a l   f e l i z .  
  
 # #   4 .   O c u l t a r  
  
 D e s d e   l a   f i l a   p u b l i c a d a ,   * * �� �   �� �   O c u l t a r * * ;   A P I   e q u i v a l e n t e :   ` P O S T   ? e n d p o i n t = w e b - e v e n t o s - e s t a d o `   c o n   ` {   " i d " :   " < I D > " ,   " e s t a d o _ p u b l i c a c i o n " :   " o c u l t o "   } ` .  
  
 -   [ x ]   * * E v e n t o   y   r e c u e r d o : * *   b a d g e   * * O c u l t o * * .   C o n   ` n o c a c h e = 1 `   d e s a p a r e c e n   d e   s u   l i s t a d o   p %Q%b l i c o   y   d e   ` p u b l i c a c i o n e s `   s i n   ` t y p e ` .   E l   d e t a l l e   p o r   s l u g   d e v u e l v e   ` P u b l i c a c i %%n   n o   e n c o n t r a d a `   ( n o   ` g o n e ` ) .   N o   a p a r e c e n   e n   ` r e t i r a d a s ` .  
 -   [ x ]   * * F i n a l   f e l i z : * *   b a d g e   * * O c u l t o * * .   D e s a p a r e c e   d e   ` f i n a l e s - f e l i c e s - p u b l i c o s `   y   ` p u b l i c a c i o n e s & t y p e = f i n a l _ f e l i z ` ;   s i g u e   s i n   f i c h a ,   s i n   l %� p i d a   n i   e n t r a d a   e n   ` r e t i r a d a s ` .   E l   v i s o r   l o c a l   e n   ` # / f i n a l e s - f e l i c e s `   m u e s t r a   ,%� 0   f i n a l e s   f e l i c e s ,%W%  s i n   t a r j e t a .  
 -   [ x ]   E s p e r a   a l   d e p l o y :   r u n   1 0 4 7   s u c c e s s ;   ` p u b l i c a c i o n e s / i n d e x . j s o n `   y   ` s i t e m a p . x m l `   s i n   l o s   s l u g s   o c u l t o s   y   s u s   p %� g i n a s   e s t %� t i c a s   r e s p o n d e n   4 0 4 .   V e r i f i c a d o   t a m b i %#n   e n   v i s o r   l o c a l   ( ` # / e v e n t o s ` ,   ` # / r e c u e r d o s ` ,   ` # / f i n a l e s - f e l i c e s `   s i n   ` Z Z   T E S T ` ) .  
 -   [ x ]   L a s   f i l a s   o c u l t a s   o f r e c e n   * * P u b l i c a r * *   y   * * R e t i r a r / Q u i t a r * * ;   * * R e s t a u r a r * *   s o l o   a p a r e c e   c u a n d o   e l   e s t a d o   e s   ` r e t i r a d o ` .   C o m p r o b a d o   e n   E v e n t o s   y   F i n a l e s   f e l i c e s .  
  
 # #   5 .   R e t i r a r  
  
 D e s d e   l a   f i l a   o c u l t a ,   * * �� �   �� �   R e t i r a r * *   e n   e v e n t o / r e c u e r d o   o   * * �� �   �� �   Q u i t a r * *   e n   f i n a l   f e l i z .   A P I   e q u i v a l e n t e :   ` P O S T   ? e n d p o i n t = w e b - e v e n t o s `   c o n   ` {   " i d " :   " < I D > " ,   " a c c i o n " :   " a r c h i v a r "   } ` .   E n   a m b o s   c a s o s   e l   e s t a d o   g u a r d a d o   e s   ` r e t i r a d o ` .  
  
 -   [ x ]   * * E v e n t o   y   r e c u e r d o : * *   b a d g e   * * R e t i r a d o * * ;   f i l a   c o n   ` E n l a c e   4 1 0   ,%V%  s l u g   r e s e r v a d o `   y   s o l o   * * R e s t a u r a r * * .   ` G E T   w e b - e v e n t o s ? i d = < I D > ` :   ` e s t a d o _ p u b l i c a c i o n :   " r e t i r a d o " ` ,   ` l i s t e d :   f a l s e ` ,   ` i n d e x a b l e :   f a l s e ` .   E n   v i s o r   l o c a l ,   ` # / p u b l i c a c i o n / < s l u g > `   m u e s t r a   ,%� P u b l i c a c i %%n   r e t i r a d a ,%W%  c o n   ` n o i n d e x , n o f o l l o w ` .  
 -   [ x ]   * * E v e n t o   y   r e c u e r d o ,   c a n a l : * *   d e t a l l e   d e v u e l v e   ` s t a t u s :   " g o n e " `   y   ` c o d e :   " g o n e " `   ( 4 1 0   l %%g i c o ) .   ` r e t i r a d a s `   i n c l u y e   c a d a   s l u g   c o n   s u   t i p o   ( ` e v e n t o ` ,   ` r e c u e r d o ` ) .   ` w e b - s l u g - c h e c k `   d e v u e l v e   ` d i s p o n i b l e :   f a l s e `   ( s l u g   r e s e r v a d o ) .   F u e r a   d e   l o s   l i s t a d o s   p %Q%b l i c o s .  
 -   [ x ]   * * E v e n t o   y   r e c u e r d o ,   e s t %� t i c o : * *   r u n   1 0 4 8   s u c c e s s ;   ` s i t e m a p . x m l `   s i n   U R L s   r e t i r a d a s   y   ` p u b l i c a c i o n e s / < s l u g > . h t m l `   ( 2 0 0 )   e s   l a   p %� g i n a   ,%� P u b l i c a c i %%n   r e t i r a d a ,%W%  c o n   ` n o i n d e x , n o f o l l o w ` ,   s i n   c a n o n i c a l   n i   J S O N - L D ;   n o   e s   f i c h a   p u b l i c a d a .  
 -   [ x ]   * * F i n a l   f e l i z : * *   b a d g e   * * R e t i r a d o * * ;   f i l a   ` F u e r a   d e   l a   g a l e r %� a `   y   s o l o   * * R e s t a u r a r * * .   F u e r a   d e   ` f i n a l e s - f e l i c e s - p u b l i c o s ` ,   ` p u b l i c a c i o n e s & t y p e = f i n a l _ f e l i z ` ,   ` r e t i r a d a s ` ,   ` r e d i r e c t s `   y   s i t e m a p .   S i n   ` g o n e ` ,   d e t a l l e   n i   l %� p i d a / p %� g i n a   e s t %� t i c a   ( 4 0 4 ) .  
 -   [ x ]   ` p u b l i c a c i o n e s / i n d e x . j s o n `   n o   l o s   l i s t a   e n   ` p u b l i c a d o s `   ( s %�   e n   ` r e t i r a d o s ` ,   c o m o   l %� p i d a   e s p e r a d a )   y   ` s i t e m a p . x m l `   n o   t i e n e   n i n g u n a   U R L   ` z z - t e s t - . . . ` .  
  
 # #   6 .   R e s t a u r a r   y   l i m p i a r   l o s   d a t o s   Z Z   T E S T  
  
 * * O r d e n   o b l i g a t o r i o : * *   e l   b a c k e n d   r e c h a z a   ` a c c i o n :   " e l i m i n a r " `   m i e n t r a s   l a   f i l a   e s t %�   ` p u b l i c a d o `   o   ` r e t i r a d o `   ( p r o t e g e   l a   l %� p i d a   4 1 0 ) .   P a r a   n o   d e j a r   r e s t o s ,   p r i m e r o   * * R e s t a u r a r * *   a   ` b o r r a d o r `   y   d e s p u %#s   * * e l i m i n a r * *   p o r   A P I .   E l   g e s t o r   n o   m u e s t r a   ,%� E l i m i n a r   b o r r a d o r ,%W%  e n   E v e n t o s ,   R e c u e r d o s   n i   F i n a l e s   f e l i c e s :   l a   l i m p i e z a   f i n a l   s e   h a c e   p o r   A P I .  
  
 -   [ x ]   * * R e s t a u r a r   l o s   t r e s : * *   ` P O S T   ? e n d p o i n t = w e b - e v e n t o s `   c o n   ` {   " i d " :   " < I D > " ,   " a c c i o n " :   " r e s t a u r a r "   } ` ;   r e s p u e s t a   ` s u c c e s s `   c o n   ` d a t a . e s t a d o _ p u b l i c a c i o n :   " b o r r a d o r " ` .   C o m p r o b a d o :  
     -   E v e n t o   y   r e c u e r d o :   ` G E T   w e b - e v e n t o s ? i d = < I D > `   q u e d a   e n   ` b o r r a d o r ` ;   ` G E T   p u b l i c a c i o n & s l u g = < s l u g > & n o c a c h e = 1 `   d e v u e l v e   ` P u b l i c a c i %%n   n o   e n c o n t r a d a `   ( y a   n o   e s   ` g o n e ` ) ;   ` r e t i r a d a s `   y a   n o   l o   i n c l u y e .  
     -   F i n a l   f e l i z :   q u e d a   e n   ` b o r r a d o r ` ;   ` i n d e x a b l e `   s i g u e   e n   ` f a l s e ` ;   s i g u e   f u e r a   d e   l a   g a l e r %� a   y   s i n   l %� p i d a .  
 -   [ x ]   * * E l i m i n a r   l o s   t r e s : * *   ` P O S T   ? e n d p o i n t = w e b - e v e n t o s `   c o n   ` {   " i d " :   " < I D > " ,   " a c c i o n " :   " e l i m i n a r "   } ` ;   r e s p u e s t a   ` s u c c e s s ` ,   ` s u c c e s s :   t r u e ` ,   c o n   ` i d ` ,   ` t i t u l o `   y   ` s l u g `   e n   ` d a t a ` .  
 -   [ x ]   * * V e r i f i c a r   b o r r a d o   e n   e l   g e s t o r : * *   ` G E T   w e b - e v e n t o s ? t i p o = . . . `   s i n   f i l a s   ` Z Z   T E S T ` ;   e l   g e s t o r   l o c a l   m u e s t r a   E v e n t o s   4 ,   R e c u e r d o s   1   y   F i n a l e s   f e l i c e s   0 ,   s i n   r e s t o s ;   ` G E T   w e b - e v e n t o s ? i d = < I D > `   d e v u e l v e   ` P u b l i c a c i %%n   n o   e n c o n t r a d a ` .  
 -   [ x ]   * * V e r i f i c a r   c a n a l   y   s l u g s : * *   a m b o s   s l u g s   f u e r a   d e   ` r e t i r a d a s ` ,   l i s t a d o s   p %Q%b l i c o s   y   s i t e m a p ;   d e t a l l e   ` P u b l i c a c i %%n   n o   e n c o n t r a d a `   ( n o   ` g o n e ` ) ;   ` w e b - s l u g - c h e c k `   d e v u e l v e   ` d i s p o n i b l e :   t r u e ` ;   f i n a l   f e l i z   f u e r a   d e   l a   g a l e r %� a   y   d e   ` p u b l i c a c i o n e s ` .  
 -   [ x ]   * * D e p l o y   d e   l i m p i e z a : * *   r u n s   1 0 4 9   y   1 0 5 0   s u c c e s s   ( 1 0 5 0   r e d u n d a n t e ,   m i s m o   e s t a d o   l i m p i o ) .   ` p u b l i c a c i o n e s / z z - t e s t - e v e n t o - 2 0 2 6 1 2 1 6 1 8 3 4 2 2 . h t m l ` ,   ` . . . / z z - t e s t - r e c u e r d o - 2 0 2 6 1 2 1 6 1 8 3 4 2 2 . h t m l `   y   l a   d e l   f i n a l   r e s p o n d e n   4 0 4 ;   ` i n d e x . j s o n `   ( g e n e r a d o   1 8 : 3 5 : 5 6 Z   y   d e   n u e v o   1 8 : 5 3 : 3 3 Z )   t i e n e   ` p u b l i c a d o s = 8 1 ` ,   ` r e t i r a d o s = 3 `   y   n i n g %Q%n   ` z z - t e s t ` ;   ` s i t e m a p . x m l `   l i m p i o .   E l   b o r r a d o   d e   f i l a s   n o   d i s p a r a   d e p l o y   p o r   s %�   s o l o .  
 -   [ x ]   * * R e s t o s   y   c o n t a d o r e s : * *   ` w e b - r e s u m e n `   v u e l v e   a l   b a s e l i n e :   e v e n t o   ` { t o t a l : 4 ,   p u b l i c a d o s : 0 ,   b o r r a d o r e s : 2 ,   r e t i r a d o s : 2 } ` ,   r e c u e r d o   ` { t o t a l : 1 ,   p u b l i c a d o s : 1 } ` ,   f i n a l _ f e l i z   ` { t o t a l : 0 } ` .   S i n   f i l a s   ` Z Z   T E S T ` .  
 -   [   ]   * * O p c i o n a l   s o l o   e n   e n t o r n o   a i s l a d o : * *   n o   e j e c u t a d o   ( o p c i %%n   p a r a   e n t o r n o   a i s l a d o ;   n o   e r a   n e c e s a r i a ) .  
 -   [ x ]   L o s   r e g i s t r o s   d e   a u d i t o r %� a   d e   l a s   a c c i o n e s   p u e d e n   q u e d a r   e n   A c t i v i d a d ;   s o n   e l   h i s t %%r i c o   e s p e r a d o   y   n o   s e   b o r r a n   ( n o   s e   t o c %%  A c t i v i d a d ) .  
  
 # #   7 .   C r i t e r i o   d e   a p r o b a d o   y   e v i d e n c i a  
  
 * * A p r o b a d o * *   s i :  
 -   L o s   t r e s   b o r r a d o r e s   s e   c r e a n   y   s o l o   s a l e n   a l   c a n a l   p %Q%b l i c o   t r a s   p u b l i c a r .  
 -   A l   o c u l t a r   d e s a p a r e c e n   d e l   c a n a l   s i n   l %� p i d a   4 1 0 ;   a l   r e t i r a r ,   e v e n t o   y   r e c u e r d o   r e s p o n d e n   ` g o n e `   y   f i n a l   f e l i z   n o   g e n e r a   l %� p i d a ,   p %� g i n a   n i   e n t r a d a   e n   s i t e m a p .  
 -   T r a s   r e s t a u r a r   y   e l i m i n a r   n o   q u e d a   n i n g u n a   f i l a ,   s l u g ,   p %� g i n a   e s t %� t i c a ,   e n t r a d a   d e   s i t e m a p   n i   l %� p i d a   ` Z Z   T E S T   < T S > ` .  
 -   N o   s e   t o c a r o n   a n i m a l e s ,   f a m i l i a s ,   p e r s o n a s   n i   p u b l i c a c i o n e s   r e a l e s   y   n o   s e   e x p u s i e r o n   t o k e n s   e n   e v i d e n c i a s .  
  
 |   P a s o   |   E v e n t o   |   R e c u e r d o   |   F i n a l   f e l i z   |   E v i d e n c i a   /   n o t a   |  
 | - - - | - - - | - - - | - - - | - - - |  
 |   C r e a r   b o r r a d o r   |   O K   |   O K   |   O K   |   A P I   +   g e s t o r ;   ` c r e a t e `   4 0 / 4 0   O K ;   I D s   e n   ,%� 1 . 4 .   |  
 |   P u b l i c a r   |   O K   |   O K   |   O K   |   A P I ,   v i s o r   y   e s t %� t i c o ;   ` r e d e p l o y - p u b l i s h `   3 5 / 3 5   O K   ( r u n   1 0 4 6 ) .   R u n   1 0 4 5   f a l l %%  a n t e s   p o r   l e c t u r a   t r a n s i t o r i a   d e   ` l u r ` .   |  
 |   O c u l t a r   |   O K   |   O K   |   O K   |   A P I ,   g e s t o r ,   v i s o r   y   e s t %� t i c o ;   ` h i d e `   1 8 / 1 8   O K   ( r u n   1 0 4 7 ) .   |  
 |   R e t i r a r   |   O K   |   O K   |   O K   |   A P I ,   g e s t o r ,   v i s o r   y   e s t %� t i c o ;   ` r e t i r e `   2 4 / 2 4   O K   ( r u n   1 0 4 8 ) .   |  
 |   R e s t a u r a r   |   O K   |   O K   |   O K   |   A P I   y   g e s t o r ;   v u e l v e n   a   ` b o r r a d o r ` ;   ` r e s t o r e - d e l e t e `   3 3 / 3 3   O K .   |  
 |   E l i m i n a r   |   O K   |   O K   |   O K   |   A P I ,   g e s t o r   y   e s t %� t i c o ;   c o n t a d o r e s   b a s e l i n e ;   r u n s   1 0 4 9   y   1 0 5 0 .   |  
  
 # # #   S i m u l a c i %%n   d e   m i g r a c i %%n   ` h i s t o r i a   �� �   r e c u e r d o `   ( 1 6 / 1 2 / 2 0 2 6 )  
  
 -   ` G E T   ? e n d p o i n t = w e b - m i g r a c i o n - h i s t o r i a s `   ( a d m i n ,   s o l o   l e c t u r a )   c o n   e l   b a c k e n d   a c t i v o :   ` d r y R u n :   t r u e ` ,   ` t o t a l :   9 3 ` ,   ` a f e c t a d a s :   1 `   ( ` 1 ,%Q%  P O P   U P   a d o p c i o n e s ` ,   s l u g   ` 1 - p o p - u p - a d o p c i o n e s ` ) .  
 -   * * N o   s e   a p l i c a r o n   c a m b i o s : * *   m i s m a s   f i l a s   d e   ` r e c u e r d o `   y   m i s m o s   c o n t a d o r e s   a n t e s   y   d e s p u %#s ;   ` r e c u e r d o s - p u b l i c o s `   d e v u e l v e   l a   f i l a   l e g a d a   y a   n o r m a l i z a d a   c o m o   ` t y p e :   " r e c u e r d o " ` .   ` m i g r a t e - s i m `   6 / 6   O K .  
 -   L a   m i g r a c i %%n   r e a l   q u e d a   p e n d i e n t e   d e   a u t o r i z a c i %%n   y   c o p i a   p r e v i a .  
  
 A n o t a   e l   r e s u l t a d o   e n   ` m e m o r y . m d `   y   m a r c a   l a   c a s i l l a   d e   P 7   e n   ` d o c s / P L A N _ P U B L I C A C I O N E S _ Y _ B A C K L O G _ 2 0 2 6 - 1 2 - 1 6 . m d `   c u a n d o   l a   p a s a d a   r e a l   e s t %#  c o m p l e t a d a ,   s i n   i n c l u i r   t o k e n s   n i   I D s   d e   h o j a s .  
 

---

# E. Entrega externa web main — detalle completo

��#   E n t r e g a   e x t e r n a   p a r a   ` m a i n `   �� �   P u b l i c a c i o n e s   ( E v e n t o s ,   R e c u e r d o s   y   F i n a l e s   f e l i c e s )  
  
 >   D o c u m e n t o   d e   l a   * * f a s e   P 0 * *   ,%V%  2 0 2 6 - 1 2 - 1 6   ,%V%  R e p o   ` a d m i n - d a s h b o a r d `  
 >   C o n t r a t o   d e   o r i g e n :   ` d o c s / C O N T R A T O _ P U B L I C A C I O N E S _ 2 0 2 6 - 1 2 - 1 6 . m d ` .  
 >   * * N o   t o c a r   ` C : \ U s e r s \ J o n E g \ D o c u m e n t s \ p r o y e c t o s \ m a i n `   d e s d e   e s t e   r e p o s i t o r i o . * *   E s t a   e n t r e g a   e s   p a r a   e l   e q u i p o   d e   l a   w e b   e x t e r n a ;   a q u %�   s o l o   s e   d o c u m e n t a   y   s e   p r u e b a   c o n   d a t o s   g e n e r a d o s .  
  
 # #   1 .   Q u %#  c a m b i a   p a r a   l a   w e b   e x t e r n a  
  
 L a   w e b   e x t e r n a   d e j a   d e   d e d u c i r   e l   t i p o   d e   u n a   p u b l i c a c i %%n   p o r   s u   t %� t u l o   o   c a t e g o r %� a .   U s a   e l   c a m p o   e x p l %� c i t o   ` t y p e `   d e l   c a n a l   p %Q%b l i c o :  
  
 |   ` t y p e `   |   P r e s e n t a c i %%n   |  
 | - - - | - - - |  
 |   ` e v e n t o `   |   T a r j e t a   d e   e v e n t o   c o n   f e c h a   y   d a t o s   d e l   b l o q u e   ` e v e n t `   |  
 |   ` r e c u e r d o `   |   T a r j e t a   d e   r e c u e r d o   c o n   i m a g e n   y   t %� t u l o ;   e n l a c e   a   f i c h a   ` / h i s t o r i a s / < s l u g > `   |  
 |   ` f i n a l _ f e l i z `   |   G a l e r %� a   d e   f o t o   c u a d r a d a   y   n o m b r e ,   s i n   e n l a c e ,   s i n   b o t %%n   ,%� V e r   f i c h a ,%W%  y   s i n   ,%� M e   g u s t a ,%W%  |  
 |   ` a n i m a l `   /   ` a n i m a l _ g r u p o `   |   S i n   c a m b i o s   |  
 |   ` v o l u n t a r i o _ e v e n t o `   |   N o   s a l e   a l   c a n a l   p %Q%b l i c o   |  
 |   ` h i s t o r i a `   ( l e g a d o )   |   S e   n o r m a l i z a   a   ` r e c u e r d o `   s i   a p a r e c e   e n   u n a   r e s p u e s t a   a n t i g u a   |  
  
 R e g l a s :  
  
 -   ` f i n a l _ f e l i z `   n o   t i e n e   ` s l u g ` ,   ` u r l ` ,   ` c a n o n i c a l `   n i   f i c h a   i n d i v i d u a l .   N o   s e   p i d e   ` p u b l i c a c i o n ? s l u g = `   p a r a   %#l .  
 -   ` r e c u e r d o `   m a n t i e n e   l a   r u t a   p %Q%b l i c a   ` / h i s t o r i a s / < s l u g > ` ;   ` e v e n t o `   m a n t i e n e   ` / e v e n t o s / < s l u g > ` .  
 -   E l   c a n a l   p %Q%b l i c o   n o   i n c l u y e   ` f i n a l _ f e l i z `   e n   ` p u b l i c a c i o n e s `   s i n   ` t y p e ` ;   l a   g a l e r %� a   s e   p i d e   e x p l %� c i t a m e n t e   c o n   ` t y p e = f i n a l _ f e l i z `   o   c o n   e l   e n d p o i n t   ` f i n a l e s - f e l i c e s - p u b l i c o s ` .  
 -   O c u l t a r   o   r e t i r a r   u n   f i n a l   f e l i z   l o   q u i t a   d e   l a   g a l e r %� a ;   n o   h a y   p %� g i n a   4 1 0   n i   l %� p i d a .  
 -   L o s   c a m p o s   d e   o r i g e n   d e l   a n i m a l   d e   u n   f i n a l   f e l i z   s o n   i n t e r n o s   y   n o   v i a j a n   a l   p a y l o a d   p %Q%b l i c o .  
  
 # #   2 .   E n d p o i n t s   q u e   d e b e   u s a r   l a   w e b   e x t e r n a  
  
 M a n t e n e r   l o s   a l i a s   a c t u a l e s   y   a %�%a d i r   l o s   n u e v o s :  
  
 |   U s o   |   E n d p o i n t   |  
 | - - - | - - - |  
 |   E v e n t o s   |   ` e v e n t o s - p u b l i c o s `   o   ` p u b l i c a c i o n e s ? t y p e = e v e n t o `   o   ` / v 1 / e v e n t o s `   |  
 |   R e c u e r d o s   |   ` r e c u e r d o s - p u b l i c o s `   ( n u e v o )   o   ` h i s t o r i a s - p u b l i c a s `   ( c o m p a t i b l e )   o   ` p u b l i c a c i o n e s ? t y p e = r e c u e r d o `   o   ` / v 1 / r e c u e r d o s `   |  
 |   F i n a l e s   f e l i c e s   |   ` f i n a l e s - f e l i c e s - p u b l i c o s `   ( n u e v o )   o   ` p u b l i c a c i o n e s ? t y p e = f i n a l _ f e l i z `   o   ` / v 1 / f i n a l e s - f e l i c e s `   |  
 |   D e t a l l e   d e   e v e n t o   o   r e c u e r d o   |   ` p u b l i c a c i o n ? s l u g = < s l u g > `   |  
 |   R e d i r e c c i o n e s   |   ` r e d i r e c t s `   ( n u n c a   c o n t i e n e   f i n a l e s   f e l i c e s )   |  
 |   S i t e m a p   |   ` s i t e m a p `   ( n u n c a   c o n t i e n e   f i n a l e s   f e l i c e s )   |  
  
 L a   w e b   e x t e r n a   d e b e   * * n o r m a l i z a r * *   e n   s u   c l i e n t e   A P I :  
  
 -   ` h i s t o r i a `   �� �   ` r e c u e r d o `  
 -   ` r e c u e r d o ` ,   ` e v e n t o ` ,   ` f i n a l _ f e l i z `   �� �   s e   c o n s e r v a n   t a l   c u a l  
 -   c u a l q u i e r   t i p o   d e s c o n o c i d o   �� �   s e   d e s c a r t a   o   s e   t r a t a   c o m o   c o n t e n i d o   n o   e d i t o r i a l   s i n   i n v e n t a r   u n a   c a t e g o r %� a  
  
 # #   3 .   P a y l o a d   d e   e j e m p l o   ( d a t o s   g e n e r a d o s ,   n o   r e a l e s )  
  
 E v e n t o :  
  
 ` ` ` j s o n  
 {  
     " i d " :   " w e b _ z z _ t e s t _ e v e n t o " ,  
     " t y p e " :   " e v e n t o " ,  
     " t i t l e " :   " Z Z   T E S T   E v e n t o " ,  
     " e x c e r p t " :   " D e s c r i p c i %%n   c o r t a   d e   p r u e b a   d e l   e v e n t o . " ,  
     " u r l " :   " / e v e n t o s / z z - t e s t - e v e n t o - 2 0 2 6 - 1 2 - 2 0 " ,  
     " c o v e r I m a g e " :   {   " s r c " :   " h t t p s : / / e x a m p l e . o r g / e v e n t o . j p g " ,   " a l t " :   " Z Z   T E S T   E v e n t o "   } ,  
     " s e o " :   {  
         " m e t a T i t l e " :   " Z Z   T E S T   E v e n t o " ,  
         " m e t a D e s c r i p t i o n " :   " D e s c r i p c i %%n   c o r t a   d e   p r u e b a   d e l   e v e n t o . " ,  
         " o g I m a g e " :   " h t t p s : / / e x a m p l e . o r g / e v e n t o . j p g "  
     } ,  
     " e v e n t " :   {  
         " s t a r t D a t e " :   " 2 0 2 6 - 1 2 - 2 0 T 0 0 : 0 0 : 0 0 . 0 0 0 Z " ,  
         " e n d D a t e " :   " " ,  
         " a l l D a y " :   t r u e ,  
         " l o c a t i o n " :   {   " n a m e " :   " L u g a r   d e   p r u e b a "   }  
     }  
 }  
 ` ` `  
  
 R e c u e r d o :  
  
 ` ` ` j s o n  
 {  
     " i d " :   " w e b _ z z _ t e s t _ r e c u e r d o " ,  
     " t y p e " :   " r e c u e r d o " ,  
     " t i t l e " :   " Z Z   T E S T   R e c u e r d o " ,  
     " e x c e r p t " :   " P r i m e r o s   1 6 0   c a r a c t e r e s   d e l   t e x t o   l a r g o   d e   p r u e b a . " ,  
     " u r l " :   " / h i s t o r i a s / z z - t e s t - r e c u e r d o " ,  
     " c o v e r I m a g e " :   {   " s r c " :   " h t t p s : / / e x a m p l e . o r g / r e c u e r d o . j p g " ,   " a l t " :   " Z Z   T E S T   R e c u e r d o "   } ,  
     " s e o " :   {  
         " m e t a T i t l e " :   " Z Z   T E S T   R e c u e r d o " ,  
         " m e t a D e s c r i p t i o n " :   " P r i m e r o s   1 6 0   c a r a c t e r e s   d e l   t e x t o   l a r g o   d e   p r u e b a . " ,  
         " o g I m a g e " :   " h t t p s : / / e x a m p l e . o r g / r e c u e r d o . j p g "  
     }  
 }  
 ` ` `  
  
 F i n a l   f e l i z :  
  
 ` ` ` j s o n  
 {  
     " i d " :   " w e b _ z z _ t e s t _ f i n a l " ,  
     " t y p e " :   " f i n a l _ f e l i z " ,  
     " t i t l e " :   " Z Z   T E S T   F i n a l " ,  
     " c o v e r I m a g e " :   {   " s r c " :   " h t t p s : / / e x a m p l e . o r g / f i n a l - c u a d r a d o . j p g " ,   " a l t " :   " Z Z   T E S T   F i n a l "   } ,  
     " o r d e n " :   0 ,  
     " p u b l i s h e d A t " :   " 2 0 2 6 - 1 2 - 1 6 T 1 0 : 0 0 : 0 0 . 0 0 0 Z "  
 }  
 ` ` `  
  
 # #   4 .   C a m b i o s   c o n c r e t o s   e n   ` m a i n `   ( f a s e   P 6 ,   f u e r a   d e   e s t e   r e p o )  
  
 1 .   * * ` b l o g - r e n d e r - i n d e x . j s ` * *  
       -   U s a r   ` t y p e `   e x p l %� c i t o ;   e l i m i n a r   l a   c l a s i f i c a c i %%n   p o r   t %� t u l o ,   c a t e g o r %� a   o   t e x t o .  
       -   ` e v e n t o ` :   t a r j e t a   a c t u a l   c o n   f e c h a .  
       -   ` r e c u e r d o ` :   t a r j e t a   c o n   i m a g e n   y   t %� t u l o ;   e n l a c e   a   ` / h i s t o r i a s / < s l u g > ` .  
       -   ` f i n a l _ f e l i z ` :   g a l e r %� a   d e   f o t o   c u a d r a d a   y   n o m b r e ;   s i n   e n l a c e ,   s i n   ,%� V e r   f i c h a ,%W%  y   s i n   ,%� M e   g u s t a ,%W%.  
       -   N o r m a l i z a r   ` h i s t o r i a `   l e g a d o   a   ` r e c u e r d o ` .  
  
 2 .   * * ` p u b l i c a c i o n e s - a p i . j s ` * *  
       -   N o r m a l i z a r   l o s   t i p o s   n u e v o s .  
       -   A %�%a d i r   l a   c o n s u l t a   d e   g a l e r %� a   d e   f i n a l e s   f e l i c e s   u s a n d o   ` f i n a l e s - f e l i c e s - p u b l i c o s `   o   ` p u b l i c a c i o n e s ? t y p e = f i n a l _ f e l i z ` .  
       -   N o   p e d i r   d e t a l l e   p o r   s l u g   p a r a   ` f i n a l _ f e l i z ` .  
       -   M a n t e n e r   l a   c o n s u l t a   d e   r e c u e r d o s   p o r   ` h i s t o r i a s - p u b l i c a s ` / ` r e c u e r d o s - p u b l i c o s `   c o m o   a l i a s   c o m p a t i b l e .  
  
 3 .   * * E s t i l o s   y   c o m p o n e n t e s * *  
       -   G a l e r %� a   d e   f i n a l e s   f e l i c e s   c o n   i m a g e n   c u a d r a d a   y   n o m b r e .  
       -   E s t i l o s   d e   t a r j e t a s   d e   r e c u e r d o s   y   e v e n t o s   s e p a r a d o s   p o r   t i p o ,   n o   p o r   c a t e g o r %� a .  
       -   S i n   b o t %%n   d e   m e   g u s t a   e n   f i n a l e s   f e l i c e s .  
  
 4 .   * * D u p l i c a d o s   e n t r e   f i n a l e s   n u e v o s   y   a n t i g u o s * *  
       -   L a   f u e n t e   n u e v a   ` f i n a l _ f e l i z `   e s   l a   %Q%n i c a   f u e n t e   d e   l a   g a l e r %� a .  
       -   A l   a c t i v a r   l a   g a l e r %� a   n u e v a ,   r e t i r a r   d e   l a   w e b   e x t e r n a   l a   g e n e r a c i %%n   a n t i g u a   d e   f i n a l e s   d e r i v a d o s   d e   h i s t o r i a s   o   a n i m a l e s   a d o p t a d o s .  
       -   N o   m o s t r a r   d o s   v e c e s   e l   m i s m o   f i n a l   p o r   c o m b i n a r   a m b a s   f u e n t e s .  
  
 # #   5 .   O r d e n   d e   d e s p l i e g u e   y   a c e p t a c i %%n  
  
 1 .   E s t e   c o n t r a t o   s e   c i e r r a   e n   P 0 .  
 2 .   P 1 �� � P 5   i m p l e m e n t a n   t i p o s ,   f o r m u l a r i o s ,   S E O ,   v i s o r   y   p r e r e n d e r   e n   ` a d m i n - d a s h b o a r d ` .  
 3 .   P 6   a p l i c a   l o s   c a m b i o s   a n t e r i o r e s   e n   ` m a i n ` ,   c o n   p r u e b a s   p r o p i a s   d e   l a   w e b   e x t e r n a .  
 4 .   A n t e s   d e   d a r   P 6   p o r   c e r r a d a ,   c o m p r o b a r   c o n   d a t o s   ` Z Z   T E S T `   ( n u n c a   c o n   d a t o s   r e a l e s   d e l   g e s t o r ) :  
       -   U n   e v e n t o   s a l e   c o m o   e v e n t o   c o n   f e c h a .  
       -   U n   r e c u e r d o   s a l e   c o m o   r e c u e r d o   y   a b r e   ` / h i s t o r i a s / < s l u g > ` .  
       -   U n   f i n a l   f e l i z   s a l e   e n   l a   g a l e r %� a   c o n   f o t o   c u a d r a d a   y   n o m b r e ,   s i n   e n l a c e   n i   m e   g u s t a .  
       -   O c u l t a r   o   r e t i r a r   u n   f i n a l   f e l i z   l o   q u i t a   d e   l a   g a l e r %� a   y   n o   d e j a   p %� g i n a   4 1 0 .  
       -   N o   h a y   f i n a l e s   d u p l i c a d o s   e n t r e   l a   f u e n t e   n u e v a   y   l a   a n t i g u a .  
       -   U n   t i p o   d e s c o n o c i d o   o   ` h i s t o r i a `   l e g a d o   n o   r o m p e   e l   r e n d e r .  
  
 # #   6 .   L %� m i t e   d e   e s t a   e n t r e g a  
  
 -   E n   e s t e   r e p o s i t o r i o   n o   s e   h a   m o d i f i c a d o   n i n g %Q%n   a r c h i v o   d e   ` C : \ U s e r s \ J o n E g \ D o c u m e n t s \ p r o y e c t o s \ m a i n ` .  
 -   N o   s e   i n c l u y e n   s e c r e t o s ,   t o k e n s ,   I D s   d e   h o j a s   n i   d a t o s   p e r s o n a l e s .  
 -   L a s   p r u e b a s   d e   P 0   e n   ` a d m i n - d a s h b o a r d `   s e   h i c i e r o n   e n   l o c a l   c o n   ` n p m   t e s t `   y   e n   p r o d u c c i %%n   c o n   c o m p r o b a c i o n e s   d e   s o l o   l e c t u r a   s i n   d a t o s   d e l   g e s t o r .  
 
