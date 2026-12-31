# Kairos

Backoffice de turnos para consultorios: agenda, pacientes, bloqueos de fechas y recordatorios por WhatsApp.

Next.js 16 · React 19 · Tailwind 4 · Postgres (Drizzle) · Vercel

Pendientes e ideas: [docs/ROADMAP.md](docs/ROADMAP.md).

## Probarlo en tu máquina

```bash
npm install
npm run dev
```

Sin configurar nada, usa un Postgres embebido en `.data/` con datos de ejemplo, y los mensajes de WhatsApp se simulan (quedan en la pantalla Recordatorios). El usuario de prueba está en [src/db/seed-demo.ts](src/db/seed-demo.ts). Para empezar de cero, borrá `.data/`.

```bash
npm test            # lógica de turnos, recordatorios y webhook
npm run typecheck
npm run lint
```

## Publicarlo en Vercel

1. Importá el repositorio en Vercel (o `vercel link`).
2. Agregá la base: `vercel install neon`. Define `DATABASE_URL` sola. Si vas a usar previews, activá las ramas de base por preview para que no escriban en producción.
3. Desplegá a producción. Las migraciones corren solas antes de cada build de producción.
4. Creá tu usuario administrador:

   ```bash
   vercel env pull .env.local --environment=production
   npm run user:create
   ```

   Después borrá `.env.local` o vaciá `DATABASE_URL`: si queda, `npm run dev` trabaja sobre la base real. El resto del equipo se agrega desde Ajustes.

La dirección para usar es la de producción, `https://consultorios-kairos.vercel.app`; no hace falta un dominio propio. Las demás direcciones `.vercel.app` del proyecto piden cuenta de Vercel.

La revisión de recordatorios se programa sola cada 15 minutos (`schedules` en `vercel.json`). Se ve en la pestaña Schedules del proyecto.

## Conectar WhatsApp

Usa la API oficial de Meta (WhatsApp Cloud API), que cobra por mensaje según sus tarifas. Conviene un número dedicado al bot.

1. En [developers.facebook.com](https://developers.facebook.com) creá una app de tipo Business y agregale WhatsApp. Registrá el número.
2. En WhatsApp Manager creá estas dos plantillas, categoría **Utilidad**, idioma **Español (ARG)**, con el texto exacto:

   **`recordatorio_turno`**
   > Hola {{1}}, te recordamos tu turno con {{2}} el {{3}} a las {{4}} en {{5}}. ¿Nos confirmás si venís?

   Con dos botones de respuesta rápida, en este orden: `Confirmo` y `Cancelar turno`.

   **`agenda_profesional`**
   > Hola {{1}}, tu agenda del {{2}} tiene {{3}}: {{4}}. Podés ver el detalle en el sistema de turnos.

3. Cargá las variables en Vercel (están descriptas en [.env.example](.env.example)) y volvé a desplegar:

   | Variable | De dónde sale |
   |---|---|
   | `WHATSAPP_TOKEN` | Token permanente de un usuario del sistema, con permiso `whatsapp_business_messaging` |
   | `WHATSAPP_PHONE_NUMBER_ID` | WhatsApp → Configuración de la API |
   | `WHATSAPP_APP_SECRET` | Configuración de la app → Básica |
   | `WHATSAPP_VERIFY_TOKEN` | Una cadena larga al azar que inventás vos |

4. En la app de Meta, configurá el webhook con la URL `https://consultorios-kairos.vercel.app/api/whatsapp`, el mismo verify token, y suscribilo al campo `messages`.
5. Probalo con tu propio número: cargate como paciente, date un turno y usá "Enviar recordatorio ahora".

Los celulares se guardan como `+549…`. Si con el número de prueba de Meta aparece el error 131030, ese destinatario no está en la lista de permitidos de la app.

## Cómo funciona

- **Superposición:** además de la validación en pantalla, la base impide dos turnos activos a la vez para el mismo profesional.
- **Recordatorio al paciente:** 24, 48 o 72 h antes, sólo entre las 8 y las 21 h, y sólo a quien aceptó recibirlos. Si se reprograma el turno, se manda uno nuevo y los botones del anterior dejan de actuar.
- **Agenda al profesional:** un mensaje por día con sus turnos, a la hora elegida en Ajustes.
- **Sin duplicados:** cada mensaje tiene una clave única en la base. Los errores temporales de Meta se reintentan hasta 3 veces.
- **Acceso:** las cuentas las crea un administrador con una clave inicial, y en el primer ingreso hay que cambiarla. Email y clave por persona, sesiones de 12 h, y límite de intentos fallidos. El rol Equipo no ve profesionales, usuarios ni ajustes del consultorio.

| Carpeta | Contenido |
|---|---|
| `src/app/(app)` | Pantallas y sus acciones de servidor |
| `src/lib/agenda.ts` | Disponibilidad y reglas para dar turnos |
| `src/lib/reminders.ts` | Recordatorios y respuestas de WhatsApp |
| `src/db/schema.ts` | Modelo de datos (después de cambiarlo: `npm run db:generate`) |
