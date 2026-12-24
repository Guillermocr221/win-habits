# habit-widget

Widget de escritorio para Windows 11 que registra metas diarias: beber agua, caminar, leer, estirar… Vive pegado al escritorio, detrás de las demás ventanas, y sigue visible e interactivo tras Win + D.

Los datos se guardan solo en tu equipo. No hay cuentas, nube ni telemetría.

## Instalar

Ejecuta `habit-widget_0.1.0_x64-setup.exe`. Se instala solo para tu usuario, sin permisos de administrador.

El instalador no está firmado, así que Windows puede mostrar «Windows protegió su PC». Elige **Más información › Ejecutar de todas formas**.

Para que se abra al encender el equipo, activa **Iniciar con Windows** en el ícono de la bandeja.

## Usar

- **Mover:** arrastra la cabecera. «Bloquear posición», en la bandeja, evita moverlo sin querer.
- **Cambiar de hábito:** flechas, rueda del mouse, teclas ← →, arrastre o la fila inferior.
- **Mis hábitos** (ícono de lista): crear, editar, ordenar, activar y archivar. Archivar conserva el historial.
- **Historial** (ícono de calendario): últimas 15 semanas, con filtro por hábito y detalle por día.
- **Recordatorios:** se configuran al editar cada hábito. Si no aparecen, revisa **Configuración › Sistema › Notificaciones**.

«Ocultar» deja la app en la bandeja y los recordatorios siguen activos; «Salir» los detiene.

## Datos

Están en `%APPDATA%\com.guillermocr.habitwidget`. Para hacer una copia de seguridad, elige «Salir» en la bandeja y copia `habits.db`.

- El tiempo en que el equipo está suspendido no cuenta para el temporizador.
- Si la app se cierra a la fuerza, se pierden como máximo los últimos 30 segundos.

## Desarrollo

Necesita Node, Rust 1.94 o superior (`stable-msvc`) y las Build Tools de MSVC con C++.

```powershell
npm install
npm run tauri dev                       # desarrollo
npm run tauri build                     # instalador en src-tauri\target\release\bundle\nsis
cargo test --manifest-path src-tauri\Cargo.toml
```

La versión de desarrollo usa los mismos datos que la instalada, y solo puede haber una abierta. Sus avisos salen a nombre de PowerShell.

La lógica está en Rust (`src-tauri/src`) y React solo muestra el estado:

| Archivo | Contenido |
|---|---|
| `desktop.rs` | Mantiene la ventana justo encima del escritorio |
| `system.rs` | Avisos de Windows (suspensión, hora, monitores) y temporizadores |
| `days.rs`, `store.rs`, `habits.rs` | Cambio de día, registros, temporizador y lista de hábitos |
| `reminders.rs`, `alerts.rs` | Cálculo y envío de recordatorios |
| `widget.rs`, `placement.rs`, `tray.rs` | Ventana, posición y bandeja |
