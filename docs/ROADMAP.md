# Próximos pasos y propuestas

Lista viva: acá va toda idea o pendiente que surja y no se haga en el momento. Al terminar algo, se pasa a "Hecho" con la fecha.

## Pendiente para salir a producción

- [ ] Conectar WhatsApp: cuenta de Meta, número dedicado y las dos plantillas aprobadas
- [ ] Reemplazar el logo por el archivo original del diseñador, si existe (el actual se redibujó a partir de la imagen de Instagram: `public/*.svg` y `src/app/icon.svg`)
- [ ] Probar con un número propio que los botones Confirmo y Cancelar turno lleguen bien (el formato no se pudo confirmar en la documentación de Meta)
- [ ] Decidir si el repositorio pasa a privado
- [ ] Revisar las 3 alertas de `npm audit` que vienen de `@vercel/schedules`

## Propuestas

En orden sugerido. Ninguna está empezada.

1. **Permisos por profesional.** Que cada profesional vea sólo a sus pacientes y su agenda. Hoy todo el equipo ve todo; conviene resolverlo antes de sumar varios profesionales.
2. **Turnos fijos semanales.** Repetir un turno todas las semanas o cada quince días, por ejemplo para psicología.
3. **Aviso al profesional cuando un paciente cancela.** Hoy sólo aparece en la pantalla de inicio; por WhatsApp necesita otra plantilla aprobada.
4. **Reserva online.** Una página pública donde el paciente elige un horario libre.
5. **Cobros y señas.** Registrar pagos y, si hace falta, pedir una seña al reservar.
6. **Verificación en dos pasos.** Un código además de la clave, al menos para los administradores.
7. **Feriados nacionales.** Cargarlos como bloqueos de forma automática.
8. **Recuperar la clave por email.** Un link para que cada persona la restablezca sola. Necesita un servicio de envío y un dominio propio; hoy la restablece un administrador desde Ajustes.

## Decisiones

- Acceso con email y clave por persona, no una clave compartida: se puede dar de baja a alguien sin cambiarle la clave al resto.
- Sin registro abierto: las cuentas las crea un administrador, y cada persona elige su propia clave en el primer ingreso.
- Sin dominio propio por ahora. Se usa `https://consultorios-kairos.vercel.app`, que es pública y está protegida por el login de la app.

## Hecho

- 2026-12-31: texto en el ingreso que explica qué hacer si te olvidaste la clave.
- 2026-12-31: vista previa con el logo al compartir el link, e ícono para la pantalla de inicio del iPhone.
- 2026-12-31: usuario administrador creado en producción.
- 2026-12-31: logo de Consultorios Kairos en el ingreso, el menú y el ícono, y colores de la marca en toda la app.
- 2026-12-31: cambio de clave obligatorio en el primer ingreso y cuando un administrador la restablece.
- 2026-12-31: base Neon `kairos-db` creada (plan gratuito, Virginia, sólo producción) y primer deploy exitoso.
- 2026-12-31: repositorio conectado a Vercel (equipo personal, plan Pro).
- 2026-12-31: primera versión con agenda, pacientes, bloqueos, acceso con clave y recordatorios por WhatsApp (en modo simulado).
