# GN-Encuestas

PWA para visualización y exportación de encuestas de Google Forms, con autenticación Firebase y generación de PDF.

## Inicio rápido (desarrollo local)

```bash
# 1. Configurar las variables de entorno (copiar y rellenar)
cp .env.example .env

# 2. Instalar dependencias
npm install

# 3. Ejecutar en modo local (mock backend)
npm run dev
```

Abrir `http://localhost:8080` en el navegador.

## Variables de entorno (privacy)

Los valores reales (URL del backend, claves de Firebase, IDs de hojas/formularios) **no se suben a git**. Se definen en `.env` (local) y, para el despliegue en GitHub Pages, como **Repository variables/secretos** de GitHub:

1. GitHub → **Settings → Secrets and variables → Actions**.
2. Añadir cada clave de [`.env.example`](.env.example) como *Variable* o *Secret*.

## Estructura del proyecto

```
gn-encuestas/
├── .github/workflows/     # Despliegue automático a GitHub Pages
├── scripts/
│   ├── gen-config.js      # Genera config a partir de .env / variables de CI
│   └── prerender-publico.js # Fichas estáticas, sitemap.xml y robots.txt del visor

├── src/                   # Frontend PWA
│   ├── index.html
│   ├── manifest.webmanifest
│   ├── sw.js              # Service Worker
│   ├── css/styles.css     # Mobile-first CSS
│   ├── assets/icons/      # logo + iconos PWA
│   └── js/
│       ├── config.js      # Configuración (GENERADO desde .env, ignorado)
│       ├── icons.js
│       ├── auth.js
│       ├── api.js
│       ├── dashboard.js
│       ├── carnet-generator.js
│       ├── pdf-export.js
│       └── app.js
├── tests/                 # Unitarios (`npm test`, node --test, sin dependencias)
├── .env.example
├── package.json
└── .gitignore
```

## Despliegue

1. Configurar el backend local de Google Apps Script y desplegarlo (no versionado).
2. Configurar Firebase Authentication.
3. Subir el repo a GitHub y activar **Pages → Source: GitHub Actions** (rama `main`).
4. Añadir las variables frontend en Settings → Secrets and variables → Actions.
5. Recordar actualizar `ALLOWED_ORIGINS` con la URL real y re-desplegar el backend si procede.

El workflow ejecuta `npm test` y `npm run prerender` antes de publicar: si alguno falla, el despliegue se detiene (un 200 sin sitemap rompería la indexación).

## Documentación operativa

- [`docs/ESTADO_GENERAL.md`](docs/ESTADO_GENERAL.md) — estado general y plan vivo (versión de caché, backend y pendientes).
- [`docs/PLAN_MEJORAS_APP.md`](docs/PLAN_MEJORAS_APP.md) — plan único de mejoras (calidad, seguridad, rendimiento, UX y tiempo real).
- [`docs/RTDB_OPERACION.md`](docs/RTDB_OPERACION.md) — operación de Firebase Realtime Database y apagado de emergencia.
- `docs/cambios/` — nota de cada cambio comprobado.
- [`tests/REGLAS_TESTS.md`](tests/REGLAS_TESTS.md) — cuándo hace falta test y cuál se ejecuta en cada push.
- Despliegue y rollback del backend local: ver `.internal-docs/DEPLOY_GS.md` (interno, no versionado).
- Trabajo pendiente y estado operativo: `.internal-docs/PENDIENTES.md` (interno, no versionado).
- [`memory.md`](memory.md) — registro de entregas verificadas.
