# BloodCut

Editor de video local para Windows x64, con interfaz de escritorio WebView2, motor de edición en Blood y servidor MCP para Codex. BloodCut 0.2 incorpora edición multicapa y lienzos verticales, horizontales y cuadrados.

## Funciones

- Importar video, audio e imágenes PNG, JPEG y WebP. La biblioteca genera miniaturas y la línea de tiempo muestra formas de onda.
- Mover, recortar, dividir, duplicar y eliminar clips. Cerrar huecos en una pista, ajustar a bordes, ampliar la línea de tiempo y deshacer o rehacer cambios.
- Combinar pistas de video y audio, silenciar u ocultar pistas y disolver clips consecutivos. La disolución desplaza los clips posteriores de esa pista.
- Ajustar velocidad, volumen, fundidos, color, ajuste al lienzo y clave de color verde o azul. Animar escala y posición con fotogramas clave.
- Crear títulos de texto con posición, tamaño, color y fondo. Crear y editar subtítulos, importar y exportar SRT.
- Exportar MP4 con audio, títulos y subtítulos a 720p, 1080p o 4K, con 24, 30 o 60 fotogramas por segundo. Consultar el progreso y cancelar.
- Guardar y abrir proyectos JSON con extensión `.bloodcut`.
- Consultar y editar el proyecto compartido mediante MCP por stdio.

La transcripción automática local queda para una fase posterior. Esta versión cubre un flujo de edición básico con identidad propia. Quedan fuera los efectos de belleza, las máscaras avanzadas, las curvas de velocidad, la estabilización y la biblioteca de plantillas de CapCut.

## Flujo de edición

Importa medios y añádelos a la línea de tiempo con el botón de cada elemento o arrastrándolos a una pista. Selecciona un clip para ajustar sus límites y efectos en el inspector. También puedes arrastrar sus bordes para recortarlo. Para una disolución, coloca dos clips consecutivos en la misma pista de video, selecciona el segundo y aplica la transición. Mantén Alt al soltar un clip para omitir el ajuste a bordes. Las imágenes se añaden con cinco segundos de duración inicial y se pueden recortar o extender.

Los atajos principales son Espacio para reproducir, S para dividir, Supr para eliminar, Ctrl+D para duplicar y Ctrl+Z / Ctrl+Mayús+Z para deshacer o rehacer. El visor y la exportación usan filtros equivalentes, aunque la clave de color y el texto pueden presentar pequeñas diferencias de renderizado.

## Requisitos

Windows 10/11 x64, Node.js 20 o posterior, Microsoft Edge WebView2 Runtime, FFmpeg y ffprobe en PATH. FFmpeg debe incluir libx264, AAC y el filtro drawtext. El motor requiere el redistribuible de Visual C++ x64. Consulta [la guía del motor](blood/README.md).

## Iniciar

Desde PowerShell en la carpeta del proyecto.

```powershell
.\start-bloodcut.ps1
```

La ventana de escritorio inicia el servicio local en el puerto 4317. Para usar la interfaz en el navegador durante el desarrollo, ejecuta `npm start` y abre `http://127.0.0.1:4317`. Usa `.\stop-bloodcut.ps1` para detener el servicio.

Los medios importados y el proyecto activo se guardan en `.bloodcut/`. Los archivos de proyecto guardados referencian la biblioteca local de medios. Para abrirlos en otro equipo, copia también la biblioteca y vuelve a importar los medios si cambiaron sus rutas.

## Conectar Codex

Usa la ruta absoluta de tu instalación.

```powershell
codex mcp add bloodcut -- node "C:\ruta\BloodCut\mcp.mjs"
codex mcp list
```

El adaptador inicia el servicio si aún no está activo. Las herramientas permiten inspeccionar el proyecto, importar medios, editar clips y subtítulos, añadir pistas y gestionar exportaciones. La importación por MCP se limita a la carpeta del proyecto de código de forma predeterminada. Configura `BLOODCUT_IMPORT_ROOTS` con carpetas separadas por punto y coma en Windows para autorizar otras ubicaciones.

## Desarrollo

```powershell
npm test
.\desktop\build.ps1
.\package-release.ps1
```

El último comando crea un ZIP y sus sumas SHA-256 en `dist/release/`. Tras extraerlo, ejecuta `.\install.ps1` para instalar en el perfil de usuario y crear un acceso directo. El instalador comprueba Node.js y FFmpeg antes de copiar los archivos. No descarga dependencias del sistema.

Para probar también la ventana WebView2, define `BLOODCUT_TEST_DESKTOP=1` antes de ejecutar `npm test`. Las pruebas de integración de video requieren FFmpeg y ffprobe. La prueba de navegador usa Edge si está disponible.

## Arquitectura

- `blood/main.blood` contiene las operaciones de edición y sus validaciones. El ejecutable Windows incluido se acompaña de su SHA-256.
- `server.mjs` coordina el proyecto, el historial, FFmpeg, las importaciones y las solicitudes locales.
- `public/` contiene la interfaz web. `desktop/` aloja esa interfaz en WebView2.
- `mcp.mjs` adapta las herramientas MCP al servicio compartido.
- `assets/` contiene los iconos SVG, PNG e ICO.

El servicio escucha solo en `127.0.0.1`. Las operaciones de escritura requieren un token local y comprueban la revisión del proyecto cuando el cliente la proporciona. El servidor MCP limita las rutas de importación a las carpetas autorizadas.

## Dependencias y licencias

El código propio se distribuye bajo [MIT](LICENSE). WebView2 se distribuye con los avisos de Microsoft en `desktop/bin/`. La licencia de FFmpeg depende de su compilación y los códecs habilitados. Revisa sus condiciones antes de redistribuirlo. El ZIP no incluye FFmpeg, Node.js ni el runtime WebView2.

Para reconstruir la ventana, `desktop/build.ps1` usa el compilador de .NET Framework de Windows y los archivos WebView2 incluidos. Estos proceden del paquete NuGet Microsoft.Web.WebView2 1.0.4443.33, cuyo SHA-256 es `a570cb0767db31c525040c4f889aa32cedbd71ff92d5fc2e0e98b85f9530d44b`.
