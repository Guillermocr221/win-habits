<div align="center">
  <img src="docs/icono.svg" width="72" alt="">
  <h1>habit-widget</h1>
  <p>Un widget para Windows 11 que mantiene tus metas diarias a la vista, en el escritorio.</p>
  <p><a href="https://github.com/Guillermocr221/win-habits/releases/latest"><b>Descargar para Windows</b></a></p>
</div>

![Los tres tamaños del widget en varios colores: grande con la racha y el historial del hábito, normal y la barra mini](docs/vistas.png)

## Qué es

Una ventana pequeña que vive pegada al escritorio, detrás de tus programas. Ahí ves cuánta agua llevas, cuánto has leído o si ya estiraste, y lo registras con un clic. Al pulsar Win + D se esconde todo lo demás y el widget se queda, listo para usar.

Tus datos se guardan solo en tu equipo. No hay cuentas, nube ni telemetría.

## Qué hace

- **Cuatro tipos de registro:** contador (vasos de agua), cantidad (pasos), temporizador (minutos de lectura) y sí/no (dormir temprano).
- **Hábitos a tu medida:** trae siete preparados y puedes crear otros, con su ícono, meta y unidad. El agua, por ejemplo, se mide en vasos, litros, mililitros o botellas, y al cambiar de unidad se convierte lo que ya llevas.
- **Tres tamaños:** mini, una barra con un hábito a la vez; normal, con el día completo; y grande, con la racha, los últimos 14 días y el historial del hábito que estés viendo.
- **Siete colores:** verde, turquesa, azul, violeta, rosa, naranja o amarillo para los anillos, las barras y el historial.
- **Historial:** una cuadrícula con las últimas 15 semanas, con filtro por hábito y el detalle de cada día.
- **Recordatorios:** notificaciones de Windows cada cierto número de horas o a una hora fija. No avisa si ya cumpliste la meta, y puedes silenciar todo por hoy.
- **Discreto:** no ocupa la barra de tareas, recuerda su posición y en reposo apenas usa CPU.

## Instalar

Necesitas Windows 11.

1. Descarga `habit-widget_x.y.z_x64-setup.exe` desde [la última versión](https://github.com/Guillermocr221/win-habits/releases/latest).
2. Ejecútalo. Se instala solo para tu usuario, sin permisos de administrador.
3. Abre **habit-widget** desde el menú Inicio y elige tus hábitos.

Para actualizar, ejecuta el instalador nuevo encima. Tus hábitos y registros se conservan.

El instalador no está firmado, así que Windows puede mostrar «Windows protegió su PC». Para continuar, elige **Más información › Ejecutar de todas formas**.

Para que se abra al encender el equipo, activa **Iniciar con Windows** en Configuración (ícono de engranaje) o en el ícono de la bandeja.

## Usar

- **Mover el widget:** arrastra la cabecera. «Bloquear posición», en Configuración o en la bandeja, evita moverlo sin querer.
- **Cambiar de hábito:** flechas, rueda del mouse, teclas ← →, arrastre o la fila inferior.
- **Editar hábitos:** ícono de lista. Ahí también los creas, ordenas, desactivas o archivas. Archivar conserva el historial.
- **Ver el historial:** ícono de calendario.
- **Cambiar el color:** ícono de engranaje.
- **Cambiar el tamaño:** ícono de engranaje, o «Tamaño» en la bandeja. La barra mini se arrastra desde cualquier punto libre y se amplía con el botón de la derecha.
- **Ocultar o salir:** desde la bandeja. Con «Ocultar» los recordatorios siguen activos; con «Salir» se detienen.

Si no te llegan los recordatorios, revisa **Configuración › Sistema › Notificaciones**.

## Tus datos

Están en `%APPDATA%\com.guillermocr.habitwidget`. Para hacer una copia de seguridad, elige «Salir» en la bandeja y copia `habits.db`.

- El temporizador no cuenta el tiempo en que el equipo está suspendido.
- Si la app se cierra a la fuerza con el temporizador en marcha, se pierden como máximo los últimos 30 segundos.

## Desarrollo

Hecho con [Tauri 2](https://tauri.app), Rust, React, TypeScript, Tailwind y SQLite.

Necesitas Node, Rust 1.94 o superior (`stable-msvc`) y las Build Tools de MSVC con C++.

```powershell
npm install
npm run tauri dev                                  # desarrollo
npm run tauri build                                # instalador en src-tauri\target\release\bundle\nsis
cargo test --manifest-path src-tauri\Cargo.toml    # pruebas
```

La versión de desarrollo usa los mismos datos que la instalada, y solo puede haber una abierta: cierra la instalada desde la bandeja antes de empezar. En desarrollo, los avisos salen a nombre de PowerShell.

La lógica está en Rust (`src-tauri/src`) y React solo muestra el estado:

| Archivo | Contenido |
|---|---|
| `desktop.rs` | Mantiene la ventana justo encima del escritorio |
| `system.rs` | Avisos de Windows (suspensión, hora, monitores) y temporizadores |
| `days.rs`, `store.rs`, `habits.rs` | Cambio de día, registros, temporizador y lista de hábitos |
| `stats.rs` | Racha y días cumplidos |
| `reminders.rs`, `alerts.rs` | Cálculo y envío de recordatorios |
| `widget.rs`, `placement.rs`, `tray.rs` | Ventana, tamaño, posición y bandeja |

Para publicar una versión nueva, sigue [docs/RELEASE.md](docs/RELEASE.md).

## Licencia

[MIT](LICENSE)
