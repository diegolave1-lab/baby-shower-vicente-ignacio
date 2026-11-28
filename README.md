# Baby Shower · Vicente Ignacio Olave Alzamora 🧸🎈

Aplicación web completa en tonos celestes para el Baby Shower de **Vicente Ignacio Olave Alzamora** (Lorena Alzamora & Diego Olave — Sábado 9 de enero de 2027, 16:30 hrs, Francisco Puelma N°26, Depto. 301, Torre 30, Providencia).

## Publicar gratis en 2 minutos (Render)

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/diegolave1-lab/baby-shower-vicente-ignacio)

1. Haz clic en **Deploy to Render** (o crea un **New Web Service** en [render.com](https://render.com) conectando este repositorio `diegolave1-lab/baby-shower-vicente-ignacio`).
2. Render detectará automáticamente `Dockerfile` y `render.yaml`.
3. Ingresa tu clave de administrador en `ADMIN_PASSWORD` (por defecto `vicente2026`).
4. En ~1 minuto tendrás un enlace público HTTPS (`https://baby-shower-vicente-ignacio.onrender.com`) listo para enviar por WhatsApp a tus invitados.

> **Nota sobre persistencia en Render Free:** El plan gratuito de Render reinicia el disco temporal si el servicio duerme. Para el evento definitivo (cuando envíes la invitación a todos tus invitados), conviene agregar un **Persistent Disk** montado en `/app/data` (o desplegar en Railway con volumen en `/app/data`) para que las reservas no se pierdan nunca en un reinicio.

---

## Qué incluye

1. **Invitación interactiva celeste**: sobre sellado en lacre dorado (`V·I`), osito animado que saluda y parpadea al tocarlo, globos celestes flotantes que se revientan con mensajitos sorpresa, melodía de caja musical de cuna, cuenta regresiva al **9 de enero de 2027 · 16:30 hrs**, mapa directo a Providencia, descarga de calendario `.ics` y confirmación **RSVP** con RUT.
2. **Lista de regalos en tiempo real por RUT chileno**: validación Módulo 11, reserva atómica sin duplicados, cambio instantáneo a **No disponible** en todos los celulares conectados vía SSE y consulta de **Mi Reserva**.
3. **Panel de Administrador (`/admin`)**: alertas en vivo con sonido y notificaciones de escritorio, avisos opcionales al celular vía `ntfy.sh` / Webhook / correo Resend / Telegram, visualización de RUTs y dedicatorias, edición/liberación de regalos, exportación a CSV y editor en vivo de la invitación.

---

## Ejecutar localmente

Requiere **Node.js 22.13+** (sin dependencias externas):

```bash
npm start
```

- **Invitación y Regalos:** `http://localhost:3000/`
- **Panel Administrador:** `http://localhost:3000/admin` (clave inicial: `vicente2026`)
