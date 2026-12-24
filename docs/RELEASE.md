# Publicar una versión

Los ejemplos usan `0.2.0`. Para la primera versión, `0.1.0`, el número ya está puesto: empieza en el paso 2.

## 1. Cambiar el número de versión

Tiene que ser el mismo en tres archivos:

- `src-tauri/tauri.conf.json`, en `version` (da nombre al instalador)
- `src-tauri/Cargo.toml`, en `version`
- `package.json`, en `version`

Usa `0.1.1` si solo corriges errores y `0.2.0` si añades funciones. Las migraciones de `src-tauri/migrations` que ya se publicaron no se modifican: si cambia la base de datos, añade un archivo nuevo.

## 2. Comprobar y compilar

```powershell
npm install
cargo test --manifest-path src-tauri\Cargo.toml
npm run tauri build
```

El instalador queda en `src-tauri\target\release\bundle\nsis\habit-widget_0.2.0_x64-setup.exe`.

## 3. Probar el instalador

Ejecútalo encima de la versión que ya tienes y comprueba que:

- se conservan tus hábitos y registros;
- el widget sigue visible y responde tras Win + D;
- llega un recordatorio.

## 4. Subir el código y la etiqueta

```powershell
git add -A
git commit -m "Versión 0.2.0"      # omítelo si no cambiaste nada
git push origin main
git tag v0.2.0
git push origin v0.2.0
```

## 5. Crear el release en GitHub

1. Abre <https://github.com/Guillermocr221/win-habits/releases/new>.
2. En **Choose a tag**, elige `v0.2.0`.
3. Como título, escribe `habit-widget 0.2.0`.
4. Escribe las notas. Hay una plantilla abajo.
5. Arrastra el instalador al recuadro **Attach binaries** y espera a que termine de subir.
6. Deja marcada **Set as the latest release** y pulsa **Publish release**.

Después, abre <https://github.com/Guillermocr221/win-habits/releases/latest> y comprueba que el instalador se descarga. Es el enlace que usa el README.

Para incluir la huella del archivo en las notas:

```powershell
(Get-FileHash src-tauri\target\release\bundle\nsis\habit-widget_0.2.0_x64-setup.exe).Hash
```

## Notas para la 0.1.0

```markdown
Primera versión de habit-widget: tus metas diarias, siempre a la vista en el escritorio de Windows 11.

- Contador, cantidad, temporizador y sí/no, con unidades convertibles
- Historial de 15 semanas con filtro por hábito
- Recordatorios con notificaciones de Windows
- Sigue visible y utilizable tras Win + D
- Sin cuentas, nube ni telemetría

**Instalar:** descarga `habit-widget_0.1.0_x64-setup.exe` y ejecútalo. No está firmado, así que Windows puede mostrar «Windows protegió su PC»: elige **Más información › Ejecutar de todas formas**.
```
