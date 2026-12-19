# 🔧 ReparaDORA — Red Técnica Verificada y Marketplace B2B

![Next.js](https://img.shields.io/badge/Next.js-16-black?logo=next.js)
![Supabase](https://img.shields.io/badge/Supabase-Realtime-3ECF8E?logo=supabase)
![Telegram](https://img.shields.io/badge/Telegram-Bot%20API-26A5E4?logo=telegram)
![Gemini](https://img.shields.io/badge/Google-Gemini%20Flash-4285F4?logo=google)
![Vercel](https://img.shields.io/badge/Deploy-Vercel-000000?logo=vercel)

> **Proyecto presentado en el TsachiTech Fest 2026 (SEIVA Club, Santo Domingo, Ecuador)** — Categoría: **Innovación Libre**.

**ReparaDORA** conecta a clientes con técnicos de línea blanca certificados en Santo Domingo sin obligarlos a descargar apps pesadas ni crear contraseñas. Todo el flujo ocurre en **Telegram**, respaldado por **diagnóstico preliminar con IA**, un **grafo de confianza por avales reales (≥ 3 clientes)** y un **muro privado B2B de post-its efímeros (24h, orden FIFO)** exclusivo para técnicos registrados.

---

## 🌐 Demos en vivo

* **Mapa público y KPIs en tiempo real:** https://reparadora.vercel.app
* **Muro Técnico B2B (privado, 24h FIFO):** https://reparadora.vercel.app/tecnicos
* **Bot de Telegram:** [@ReparaDoraSD_bot](https://t.me/ReparaDoraSD_bot)

---

## 📸 Capturas de pantalla

### Dashboard Público y Muro Privado B2B
| Mapa Público, KPIs y Podio Top 3 | Muro Técnico B2B (24h · FIFO) |
| :---: | :---: |
| ![Panel de Usuarios](screenshots/panelUsuarios.png) | ![Panel de Técnicos B2B](screenshots/panelTecnicos.png) |

### Flujo en Telegram (`@ReparaDoraSD_bot`) y Avales
| Registro / Diagnóstico | Ubicación y Recomendación | Muro B2B en Telegram | Aval verificado (3/3) |
| :---: | :---: | :---: | :---: |
| ![Telegram 1](screenshots/tele1.jpg) | ![Telegram 2](screenshots/tele2.jpg) | ![Telegram 3](screenshots/tele3.jpg) | ![Aval de técnico](screenshots/aval.jpg) |

---

## 🎯 Problema y solución

| Problema | Solución ReparaDORA |
| --- | --- |
| Fricción al descargar apps y crear cuentas para una reparación puntual. | Interfaz 100% en **Telegram** (`@ReparaDoraSD_bot`): el cliente escribe su falla en lenguaje natural. |
| Desconfianza y perfiles falsos en redes sociales. | **Grafo de confianza:** un técnico solo pasa a `CERTIFICADO` al reunir **3 avales únicos** de clientes distintos (bloqueo anti-autoaval). |
| Técnicos independientes aislados sin red de repuestos ni suplencias. | **Muro B2B privado (`/tecnicos`)** fuera del ojo de los clientes, con post-its temporales de 24h y orden FIFO. |

---

## ✨ Funcionalidades clave

### 1. Flujo Cliente + IA (`@ReparaDoraSD_bot`)
* **Diagnóstico preliminar con IA:** clasifica el electrodoméstico (`lavadora`, `refrigeradora`, `secadora`, `aire_acondicionado`, `cocina`, `horno`, `microondas`, `licuadora`), sugiere la posible falla y asigna la urgencia (`baja`, `media`, `alta`) usando una cadena de fallback (`gemini-2.5-flash` → `gemini-2.0-flash` → `gemini-1.5-flash-latest` → respaldo por reglas).
* **Geolocalización nativa:** el cliente comparte su ubicación GPS desde Telegram y recibe los técnicos certificados más cercanos (`buscar_tecnicos_cercanos`).
* **Calificaciones en lenguaje natural:** mensajes como *"Carlos 5 estrellas"* registran la valoración en `calificaciones` y un trigger de PostgreSQL recalcula automáticamente el promedio `tecnicos.rating`.

### 2. Dashboard Público en Tiempo Real (`/`)
* **4 KPIs en vivo:** técnicos certificados, en verificación, solicitudes registradas y última solicitud.
* **Podio Top 3:** ranking dinámico de técnicos certificados ordenado por calificación promedio y cantidad de avales.
* **Mapa interactivo (Leaflet + OpenStreetMap):** pines verdes (certificados `≥ 3 avales`) y amarillos (en verificación `< 3 avales`) con popup de especialidades y calificación.
* **QR en el encabezado:** acceso inmediato al bot para pruebas en vivo desde cualquier teléfono.

### 3. Muro Privado B2B (`/tecnicos`)
* **Comandos exclusivos para técnicos registrados en Telegram:**
  * `/tecnico` — crea el perfil técnico y genera el enlace único de avales (`?start=aval_<id>`).
  * `/repuesto <detalle>` — solicita un repuesto urgente y alerta por privado a otros técnicos certificados.
  * `/suplencia <detalle>` — cede un cliente que no se alcanza a atender.
  * `/aviso <detalle>` — comparte alertas locales (ej. cierres viales o stock de almacenes).
  * `/muro` — consulta los anuncios activos de las últimas 24 horas.
* **Panel web estilo Post-its:** muestra únicamente anuncios dentro de la ventana de **24 horas** en orden **FIFO** (primero en entrar, primero en salir), con contador regresivo y **respuestas en hilo** en tiempo real.

---

## 🏗️ Arquitectura y stack tecnológico

* **Frontend:** Next.js 16 (App Router, Turbopack), React, Tailwind CSS, Leaflet / OpenStreetMap.
* **Backend / Webhook:** Next.js Route Handlers (`app/api/telegram/webhook/route.ts`).
* **Base de datos y Realtime:** Supabase (PostgreSQL + `postgres_changes` en `tecnicos`, `solicitudes`, `calificaciones`, `marketplace_b2b` y `marketplace_b2b_respuestas`).
* **IA:** Google Gemini API (`generateContent` con salida JSON estructurada).
* **Despliegue:** Vercel.

---

## 🗄️ Esquema principal de base de datos (Supabase)

* `usuarios` — registro automático de clientes y técnicos (`telegram_id`, `nombre`, `username`, `telefono`, `lat`, `lng`).
* `tecnicos` — perfil técnico (`especialidades`, `avales_count`, `certificado`, `rating`).
* `avales` — relaciones cliente → técnico para la certificación automática (3/3).
* `solicitudes` — diagnósticos generados por la IA (`electrodomestico`, `descripcion`, `urgencia`, `diagnostico_ia`).
* `calificaciones` — estrellas (`1–5`) con trigger `trg_actualizar_rating` que actualiza `tecnicos.rating`.
* `marketplace_b2b` — anuncios privados (`repuesto`, `suplencia`, `aviso`) con vigencia de 24h y orden FIFO.
* `marketplace_b2b_respuestas` — hilo de respuestas por anuncio.

---

## ⚙️ Variables de entorno (`.env.local`)

```env
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
TELEGRAM_BOT_TOKEN=
TELEGRAM_BOT_USERNAME=ReparaDoraSD_bot
GEMINI_API_KEY=

🚀 Ejecución local

npm install
npm run dev

Abre http://localhost:3000 para el mapa público y http://localhost:3000/tecnicos para el muro B2B.

👨‍💻 Autor
LuigyOne — Santo Domingo, Ecuador.

Licencia MIT.

