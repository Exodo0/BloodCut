# Motor de BloodCut

El motor de edición está escrito en Blood y se ejecuta como proceso local. Recibe un documento JSON por stdin y devuelve una única respuesta JSON por stdout. Conserva los campos de proyecto que no modifica. Los tiempos son milisegundos enteros.

## Construcción en Windows x64

Se necesita Blood 0.0.26, Clang 16 o posterior, `lld-link.exe` y Visual Studio Build Tools con el SDK de Windows. Abre una consola de herramientas nativas x64 de Visual Studio y ejecuta desde esta carpeta:

```powershell
blood check . --offline
blood build bloodcut_engine.main --release -o bloodcut-engine.exe --offline
```

Si Clang no está en PATH, define `BLOOD_CC` con la ruta completa a `clang.exe`. La carpeta de `lld-link.exe` debe estar en PATH. El servidor de BloodCut puede usar `BLOODCUT_ENGINE` para indicar otra ruta al ejecutable.

La compilación usada durante el desarrollo empleó Blood 0.0.26, LLVM 23 portable y el SDK de Visual Studio instalado en el equipo. El binario depende del runtime de Visual C++ y las DLL del sistema de Windows.

El ejecutable incluido para Windows x64 tiene SHA-256 `f4b3a82deec2200e837b38669bcc9f9109f1419a565fbe8aa6a752d1bd3446c0`. El archivo `bloodcut-engine.exe.sha256` permite comprobarlo con `Get-FileHash .\bloodcut-engine.exe -Algorithm SHA256` desde esta carpeta. Si falta `VCRUNTIME140.dll`, instala el [redistribuible oficial de Visual C++ x64](https://learn.microsoft.com/en-us/cpp/windows/latest-supported-vc-redist).

Para reproducir la configuración usada aquí se verificaron los paquetes oficiales [Blood 0.0.26](https://github.com/anomalyco/blood/releases/tag/v0.0.26) y [LLVM mingw 20261215](https://github.com/mstorsjo/llvm-mingw/releases/tag/20261215). El SHA-256 del archivo Windows de Blood es `99ce754484151e748bb0a02d67c5e2889c25ba56f1b1a805a28bc4d96d3f3cbb` y el del archivo portable LLVM es `3a8a99a53ba23f48e8f9c41214e3170a97aeb1b0b7d9dd2eb4e2c514669a2797`. Con el SDK y las herramientas x64 de Visual Studio activados, se usó `clang-23.exe` como `BLOOD_CC` y se copió `ld.lld.exe` a `lld-link.exe` en la carpeta temporal de LLVM. La compilación normal también funciona con una distribución LLVM que ya incluya ambos ejecutables.

## Contrato

La entrada contiene `project` y `command`. El tipo del comando se indica en `command.type`. Una operación correcta devuelve `{"project": ...}`. Una operación inválida devuelve `{"error":"..."}` sin cambios. Las mutaciones incrementan `project.revision`. El llamador guarda el historial para deshacer.

| Tipo | Campos adicionales |
| --- | --- |
| inspect | ninguno |
| addClip | clip con id, mediaId, trackId, startMs, inMs, outMs |
| split | clipId, atMs, newId |
| move | clipId, trackId, startMs |
| trim | clipId, inMs, outMs |
| delete | clipId |

`startMs` es la posición en la línea de tiempo. `inMs` y `outMs` son posiciones en el archivo de origen. `atMs` para split es una posición absoluta de la línea de tiempo. El proyecto debe contener listas `media`, `tracks` y `clips`. Los medios incluyen `durationMs`, `width`, `height` y `hasAudio`. Las pistas tienen `id` y `kind` con valor `video` o `audio`.

El motor comprueba las referencias, la compatibilidad entre pista y medio y los límites de los clips al añadirlos, moverlos o recortarlos. La exportación y el historial son responsabilidad del servicio de aplicación.
