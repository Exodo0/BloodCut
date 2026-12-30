# BloodCut

<p align="center">
  <img src="assets/blood-moon-hero.png" alt="Luna de sangre atravesada por un corte diagonal luminoso" width="900">
</p>

Editor de video local para Windows x64, con interfaz de escritorio WebView2, motor de edición en Blood y servidor MCP para Codex. BloodCut 0.102 permite importar montajes de otros proyectos locales.

## Funciones

- En **Proyectos**, selecciona un proyecto inactivo e importa su montaje en el tiempo indicado. Las pistas, clips vinculados, títulos, subtítulos, ajustes y marcadores se incorporan como elementos editables. Los archivos de medios se comparten y la operación admite deshacer. Los lienzos distintos requieren confirmar la adaptación. Codex dispone de `project_timeline_import`.

- Configurar la base de tiempo del proyecto entre 23.976 y 60 fps. El código de tiempo permite saltar a un fotograma y admite drop-frame a 29.97 y 59.94 fps. Las flechas avanzan según la frecuencia del proyecto. **Ajustar** alinea arrastres a fotogramas y puntos cercanos. La exportación propone la frecuencia del proyecto y permite elegir otra. Codex dispone de `timebase_set` y `timecode_convert`.

- Abrir **Proyectos** para crear, renombrar, duplicar, abrir y eliminar proyectos locales. Los cambios se guardan automáticamente y los duplicados comparten los archivos de medios. El proyecto activo debe cerrarse antes de eliminarlo de la biblioteca. **Guardar** sigue descargando un paquete portátil con sus medios. Codex puede administrar la biblioteca con las herramientas `project_library_*`.

- Aplicar eco corto, reflexiones o eco rítmico al audio. Ajusta intervalo, repeticiones, decaimiento y mezcla desde **Eco de audio** y pulsa **Aplicar efectos**. También está disponible en `clip_settings` mediante `audioEcho`. Las repeticiones se recortan al final del clip.

- Medir el fotograma del cursor con histograma RGB y luma, forma de onda, desfile RGB o vectorscopio. Abre **Monitores de color** y pulsa **Medir fotograma del cursor**. La muestra se genera desde la composición de exportación a 480p y la frecuencia del proyecto. Actualízala después de editar o mover el cursor. Desde Codex, `video_scopes_analyze` acepta `frameMs`, `kind` e `includeBins`.

- Mostrar guías de tercios, centro o cuadrícula y áreas seguras de acción y texto. Activar el ajuste de bordes y centros al arrastrar capas en el visor. Las guías se guardan en el proyecto y no aparecen en la exportación. Codex puede configurarlas con `canvas_guides_set`.

- Preparar una zona de censura que siga un sujeto y revisar su trayectoria antes de guardarla.

- Igualar el color de un clip con un fotograma de referencia y ajustar la intensidad.

- Reducir ruido de fondo de audio localmente con intensidad ajustable.

- Crear cámara lenta fluida mediante interpolación local de fotogramas, conservando el medio original.

- Crear una pista de montaje al ritmo de un clip de audio con medios visuales de la biblioteca.

- Exportar composiciones con canal alfa en MOV ProRes 4444, WebM VP9 o PNG.

- Crear narraciones locales desde texto, escuchar una vista previa e insertarlas en una pista de audio. Las voces disponibles dependen de Windows.

- Editar gráficamente las curvas independientes de escala, posición, giro y opacidad con puntos y tiradores cúbicos.

- Aplicar pixelado, separación RGB, VHS, destellos, pulsos de tono y desenfoque pulsante mediante capas con intensidad animable.

- Sincronizar dos a cuatro videos por su audio de origen y alternar ángulos durante la reproducción o desde el cursor. Elegir un audio maestro continuo y deshacer el montaje.

- Importar video, audio e imágenes PNG, JPEG y WebP. La biblioteca genera miniaturas y la línea de tiempo muestra formas de onda.
- Organizar medios en carpetas anidadas, renombrarlos, etiquetarlos y marcarlos como favoritos. Buscar y filtrar por tipo, carpeta o favoritos.
- Filtrar medios sin usar y retirarlos de la biblioteca con protección de referencias y opción de deshacer.
- Comprobar archivos y reenlazar medios desconectados mediante su huella SHA-256.
- Detectar cambios de plano y dividir el clip con sus vínculos después de revisar los cortes.
- Detectar pulsos de audio y crear marcadores que sirven como puntos de ajuste.
- Distribuir dos, tres o cuatro clips en pantalla dividida con separación configurable.
- Aplicar estilos de títulos y subtítulos en lote y guardar estilos propios en el proyecto.
- Crear aperturas, nombres en pantalla, capítulos, citas, cierres y títulos de impacto desde diseños animados editables.
- Aplicar transiciones a varios cortes de una pista con revisión del desplazamiento y conservación de clips vinculados.
- Agrupar clips de video y audio en compuestos reutilizables, editar tiempos, color, orientación, audio y opacidad, y recuperar los clips originales.
- Levantar o extraer un rango de todas las pistas con una sola operación reversible.
- Mover, recortar, dividir, duplicar y eliminar clips. Seleccionar y mover o eliminar grupos, bloquear pistas, cerrar huecos, ajustar a bordes, ampliar la línea de tiempo y deshacer o rehacer cambios.
- Cortar, copiar y pegar selecciones de clips con sus vínculos y distancias. Elegir el tiempo y la pista de destino, o pegar en el cursor sobre las pistas originales.
- Mover grupos entre pistas magnéticas conservando sus distancias y vínculos. Cuando los cortes no coinciden, el editor divide los clips de destino necesarios. Si un corte atravesaría un fundido, el editor solicita otro punto de inserción.
- Copiar atributos de un clip y pegarlos por categorías en varios clips compatibles. Las claves se adaptan a la duración de cada destino.
- Combinar pistas de video y audio, silenciar u ocultar pistas y aplicar disoluciones, barridos, deslizamientos, zoom, iris, aperturas centrales, giro y pasos a negro o blanco entre clips consecutivos. La transición desplaza los clips posteriores de esa pista.
- Abrir el visor de origen para marcar entrada y salida con I y O, avanzar por fotogramas con las flechas y usar J, K y L para navegar. Reproducir o repetir el rango, guardarlo en el proyecto y elegir la posición de destino. Al insertar o sobrescribir video se puede dirigir el audio a una pista independiente y vincular ambos clips. Los grupos existentes requieren incluir todas sus pistas. Deslizar el contenido de un clip manteniendo su posición y duración.
- Guardar rangos desde Codex con `source_range_set` e insertar material vinculado con `media_insert` y `audioTrackId`.
- Ajustar velocidad fija o mediante curvas, volumen, fundidos, color, ajuste al lienzo y clave de color verde o azul. Animar escala, posición y volumen con fotogramas clave.
- Elegir cualquier color de clave con el cuentagotas del visor de origen y reducir su contaminación en los bordes del sujeto.
- Usar interpolación lineal o suave, rotar, reflejar y posicionar el recorte. Crear máscaras rectangulares, elípticas o poligonales con suavizado. Ajustar brillo, contraste, saturación y curvas RGB editables.
- Combinar capas con modos de mezcla normal, multiplicar, trama, superponer, oscurecer, aclarar y diferencia.
- Añadir contorno y sombra de color a los bordes visibles de clips recortados o transparentes. Ajustar grosor, opacidad, desenfoque y desplazamiento desde la interfaz o MCP.
- Animar gráficos y clips con pulso, rebote, balanceo, giro o flotación. Ajustar duración del ciclo, intensidad y fase desde la interfaz o MCP.
- Ajustar y animar la opacidad del video con interpolación lineal o suave. Las claves se conservan al dividir, recortar y cambiar velocidad.
- Estabilizar video localmente con tres intensidades. El análisis crea una copia procesada reutilizable y permite cancelar o quitar el efecto.
- Quitar el fondo de imágenes y videos con un modelo local. El resultado conserva transparencia y audio, y se puede restaurar el origen.
- Invertir video y audio, congelar un fotograma y añadir marcadores. Reencuadrar siguiendo el movimiento de la imagen mediante análisis local.
- Elegir un sujeto con referencias visuales, corregir su trayectoria y reencuadrar o vincular gráficos mediante seguimiento local.
- Revisar tramos de baja confianza desde el diálogo de seguimiento y añadir referencias en esos puntos. La búsqueda global exige dos coincidencias consecutivas y descarta coincidencias ambiguas.
- Grabar voz en off desde el micrófono, normalizar sonoridad y atenuar música según la voz de otro clip.

Pulsa **Texto a voz** junto al transporte para crear una narración. Puedes usar el título o subtítulo seleccionado, elegir una voz instalada, ajustar velocidad y volumen, escucharla e insertarla en una pista nueva o existente. El texto admite hasta 2000 caracteres por generación. La síntesis utiliza las voces locales de Windows y no requiere conexión. Desde Codex, `speech_voices` lista las voces y `speech_generate` importa el WAV a la biblioteca. Usa `clip_add` para colocarlo en el montaje.
- Separar el audio de un video en una pista independiente, conservando su posición, recorte, velocidad, mezcla y volumen animado.
- Vincular clips alineados de pistas distintas. Los clips vinculados se mueven, recortan, dividen, duplican y eliminan juntos.
- Aplicar color, curvas RGB y desenfoque a varias pistas mediante capas de ajuste con intervalo editable.
- Cubrir o desenfocar zonas rectangulares y elípticas del lienzo con bordes y fotogramas clave editables. Copiar una trayectoria de seguimiento existente.
- Rellenar el lienzo con un color sólido o una copia desenfocada del medio de origen.
- Elegir entre ocho formatos de lienzo o definir dimensiones personalizadas. Exportar con el tamaño exacto del lienzo.
- Ajustar cinco bandas de ecualización, panorama y compresión por clip. El inspector ofrece preajustes y escucha previa.
- Mezclar pistas con ganancia, panorama y solo, con escucha previa y exportación. Los controles de silencio y visibilidad siguen aplicándose.
- Reordenar pistas de video y audio mediante arrastre o botones. El orden de video determina qué capas quedan delante.
- Cruzar clips de audio consecutivos desde el inspector o con `audio_crossfade` en MCP. El cruce desplaza los clips posteriores de la pista. Los clips vinculados deben desvincularse primero.
- Crear títulos animados con posición, tamaño, color y fondo. Añadir gráficos originales editables. Crear y editar subtítulos, importar y exportar SRT.
- Resaltar palabras de subtítulos manuales o importados con tiempos y colores editables, en modo activo o acumulativo.
- Importar y exportar WebVTT además de SRT. Conservar identificadores, ajustes de cue y marcas originales cuando el texto se mantiene.
- Animar títulos y subtítulos con impulso, zoom o rebote. Aplicar preajustes de entrada y salida y ajustar la duración y la interpolación.
- Mover y recortar títulos y subtítulos en la línea de tiempo. Dividirlos o duplicarlos y ver los textos solapados en carriles separados.
- Personalizar títulos y subtítulos con Plex Sans, Serif o Mono, peso, alineación, contorno, sombra, fondo y espacio entre líneas. Los títulos admiten colores personalizados.
- Mover y escalar clips y títulos desde el visor. Girar clips y crear fotogramas clave de posición, escala y giro, incluidas varias vueltas.
- Exportar MP4 o MOV con audio, títulos y subtítulos a 720p, 1080p o 4K, con 24, 30 o 60 fotogramas por segundo. Exportar audio en WAV o MP3. Consultar el progreso y cancelar.
- Elegir H.264, HEVC o AV1 según los codificadores instalados en FFmpeg. Configurar tasas de video y audio, frecuencias fraccionarias y preajustes de exportación.
- Elegir codificación por software, GPU o automática. BloodCut prueba NVENC, Quick Sync y AMF según el códec. El modo automático vuelve a software si falla la codificación por GPU. Los filtros de composición siguen ejecutándose en CPU.
- Definir un rango de entrada y salida para exportar una parte del montaje en video o audio.
- Guardar y abrir paquetes `.bloodcut` con el proyecto y todos los medios de la biblioteca, incluidos los derivados. También se pueden abrir proyectos JSON antiguos si sus medios siguen en la biblioteca local.
- Consultar versiones automáticas, crear puntos protegidos y restaurar proyectos anteriores desde **Historial**.
- Crear proxies de video y audio a 540p o 720p para el visor. El modo automático los prepara al usar medios de alta resolución o frecuencia. La exportación siempre usa los medios originales.
- Reutilizar fotogramas procesados con clave de color o HSL al volver a un punto del visor en pausa. La caché en memoria tiene un límite de 48 MiB y se puede vaciar desde «Reproducción y proxies».
- Medir el procesamiento del visor con imágenes sintéticas 1080p y 4K desde el mismo panel. `npm run benchmark:timeline` compara búsquedas en una línea de tiempo sintética de 100 001 clips.
- Durante la reproducción, consultar la frecuencia de actualización de la interfaz, el percentil 95 de sus intervalos y los fotogramas de video descartados que comunica el navegador.
- Medir la decodificación con `npm run benchmark:media -- archivo.mp4` o generar muestras con `npm run benchmark:media -- --synthetic`. La medición usa FFmpeg y tres pasadas de hasta 60 fotogramas, incluidos los tiempos de inicio del proceso.
- Configurar atajos de teclado y activar el cierre automático de huecos al eliminar clips en cada pista. Los cambios de montaje se pueden deshacer.
- Activar pistas magnéticas para insertar, mover, recortar y eliminar clips desplazando los cortes siguientes. La guía de arrastre muestra el punto de inserción.
- Ajustar tono, saturación y luminancia en ocho gamas de color, con vista previa y exportación local.
- Dibujar máscaras Bézier con tangentes, suavizado y fotogramas clave. Los recortes y cambios de velocidad conservan la animación.
- Animar desenfoque, nitidez, viñeta y grano con fotogramas clave e interpolación. Los efectos se aplican en el visor y en la exportación.
- Consultar y editar el proyecto compartido mediante MCP por stdio.

La transcripción automática local queda para una fase posterior. El reencuadre detecta movimiento y puede seguir elementos ajenos al sujeto deseado. La cobertura y las fases pendientes están en [la revisión de funciones](PARITY.md).

**Trasladar un proyecto.** Pulsa **Guardar** y copia el archivo `.bloodcut` al otro equipo. En BloodCut, pulsa **Abrir** y elige el paquete. Los medios se copian a la biblioteca del equipo de destino y conservan sus identificadores de edición. El paquete incluye toda la biblioteca del proyecto, aunque haya archivos sin usar. La apertura sustituye el proyecto activo y se puede deshacer. Los proxies se regeneran localmente. El límite del paquete es 32 GiB de medios y 10 000 archivos.

**Recuperar medios.** Pulsa **Comprobar archivos** para verificar la disponibilidad y las huellas guardadas. Los medios ausentes se conservan al guardar o trasladar el proyecto. Pulsa **Reenlazar**, elige el medio y selecciona su archivo original. Los identificadores, cortes y ajustes se mantienen. Para medios antiguos sin huella, confirma la elección y usa un archivo con los mismos datos técnicos. La exportación requiere los medios utilizados en el rango elegido. MCP ofrece `media_check` y `media_relink`, con las mismas carpetas autorizadas que la importación.

**Detectar escenas.** Selecciona un clip de video y pulsa **Detectar cortes de escena**. Un umbral menor detecta cambios más suaves y puede producir falsos positivos. Ajusta la duración mínima, analiza y pulsa los tiempos para revisar los fotogramas. Desmarca los cortes que quieras conservar unidos y aplica los demás. Los clips vinculados se dividen juntos y la operación admite deshacer. Los cortes dentro de fundidos quedan deshabilitados. MCP ofrece `scene_detect`, `job_status` y `scene_split` con la revisión devuelta por el análisis.

**Montar al compás.** Selecciona un clip con audio, abre **Marcadores** y pulsa **Detectar ritmo del clip**. Ajusta sensibilidad y separación mínima, analiza y elige los pulsos que quieras marcar. Los marcadores participan en el ajuste de la línea de tiempo. El análisis admite tramos de hasta diez minutos y estima el tempo a partir de los pulsos detectados. MCP ofrece `beat_detect`, `job_status` y `beat_markers`.

**Pantalla dividida.** Selecciona de dos a cuatro clips de video superpuestos en pistas distintas y pulsa **Pantalla dividida**. Elige el diseño, ordena las celdas y ajusta la separación. La confirmación reemplaza el encuadre, las máscaras, la opacidad y el fondo de los clips seleccionados. Los tiempos y el audio se conservan. Puedes deshacer el diseño. MCP ofrece `layout_apply`.

**Estilos de texto.** Abre **Estilos de subtítulos** o **Estilos de texto** dentro de Títulos. Elige un estilo, marca los textos y aplica. En **Mis estilos** puedes guardar la apariencia de un texto existente, renombrarla o eliminarla. El estilo conserva tipografía y apariencia, mientras el texto, los tiempos y la animación se mantienen. Los estilos propios viajan con el proyecto. MCP ofrece `text_style_list`, `text_style_save`, `text_style_rename`, `text_style_delete` y `text_style_apply`.

**Exportar video.** Elige un preajuste o configura el formato, códec, resolución, frecuencia y tasas. Los preajustes conservan la relación de aspecto del lienzo. Una tasa de video de 0 usa la calidad seleccionada. Con una tasa explícita se muestra un tamaño aproximado. Puedes guardar preajustes propios en este equipo. FFmpeg debe incluir el codificador elegido. AV1 se ofrece en MP4 y puede tardar más en exportar. MCP permite consultar `export_encoders` y enviar `codec`, `videoKbps` y `audioKbps` con `export_start`.

**Recuperar versiones.** Abre **Historial** para restaurar una versión o crear un punto protegido con nombre. El filtro permite consultar el proyecto actual o todos los proyectos locales. La restauración conserva el estado anterior en el historial. Se retienen hasta 40 versiones automáticas por proyecto, 120 en total y aproximadamente 256 MB de versiones automáticas. Los 20 puntos protegidos posibles se conservan hasta eliminarlos. Si el archivo principal está dañado, BloodCut intenta recuperar la versión válida más reciente y conserva una copia del archivo dañado. El historial guarda datos del montaje y referencias a los medios locales. Para trasladar o respaldar los medios, guarda un paquete `.bloodcut`. MCP ofrece `recovery_list`, `recovery_checkpoint`, `recovery_restore` y `recovery_delete`.

**Animación del clip.** Selecciona un clip de video y abre **Animación del clip** en el inspector. Configura entrada y salida con fundido, desplazamiento o zoom, duración y curva independientes. La animación se conserva al dividir y recortar dentro del intervalo original. Cambiar la velocidad reinicia su intervalo. El fondo adicional del lienzo permanece fijo. Codex puede usar `clip_settings` con `clipMotion`, por ejemplo `{"enter":{"type":"left","durationMs":500,"easing":"easeInOut"},"exit":{"type":"fade","durationMs":400,"easing":"linear"}}`.

**Editar un rango.** Guarda una entrada y salida en **Rango de trabajo** y pulsa **Editar rango guardado**. Levantar retira clips, textos y ajustes del tramo y deja el hueco. Extraer desplaza el material posterior en todas las pistas y retira los marcadores del tramo. Los vínculos se conservan y la operación admite deshacer. Desbloquea las pistas afectadas y desvincula los gráficos con seguimiento afectados. Los límites no pueden atravesar fundidos. MCP ofrece `timeline_range_remove`.

**Exportar por lotes.** Abre **Exportar**, configura una salida y pulsa **Añadir a cola**. Repite el proceso para otras resoluciones, formatos o rangos. Cada salida conserva el montaje y sus ajustes en el momento de añadirla. Abre **Cola** para iniciar las salidas en orden, pausar las siguientes, cancelar, reintentar o descargar resultados. Al cerrar durante una exportación, esa salida queda interrumpida y la cola se pausa para revisión. Los archivos de origen deben seguir disponibles. Retirar una salida de la cola conserva su archivo exportado. MCP ofrece `export_queue_list`, `export_queue_add` y `export_queue_action`.

**Resaltar palabras.** Escribe o selecciona un subtítulo y pulsa **Resaltar por palabras**. Elige el modo y los colores, ajusta los intervalos relativos al inicio y revisa la vista previa. Al cambiar la duración se adaptan los tiempos. Al cambiar el texto se redistribuyen. La exportación del resaltado requiere el filtro ass de FFmpeg. MCP ofrece caption_word_highlight con tiempos opcionales en milisegundos. SRT conserva el texto y el intervalo del subtítulo.

**WebVTT.** Usa **Importar SRT / VTT** o **Guardar VTT** en Subtítulos. Los bloques NOTE, STYLE y REGION se conservan para exportar. Los estilos y la posición propios de WebVTT se conservan en el archivo y la vista del editor usa la tipografía de BloodCut. Si editas el texto se elimina su marcado interno al exportar. Los tiempos internos se ajustan al cambiar el intervalo. Al combinar archivos se conservan los bloques distintos, que pueden contener identificadores de región o reglas de estilo en conflicto. MCP ofrece caption_import_vtt y caption_export_vtt.

**Clips compuestos.** Selecciona clips de video y audio y pulsa **Crear compuesto**. La creación genera una copia de reproducción con transparencia y conserva los clips internos. **Editar compuesto** modifica los tiempos, volumen y opacidad internos y actualiza todas las instancias, incluidos los compuestos que lo contienen. **Desagrupar compuesto** restaura los clips en sus pistas originales. Para editar otros atributos, desagrupa primero. El compuesto debe estar en su pista original, sin recortes ni ajustes externos, para desagruparlo. Las pistas ocupadas o bloqueadas y los modos de mezcla distintos de normal pueden impedir la operación. La generación requiere FFmpeg con libvpx-vp9 y libopus. MCP ofrece compound_create, compound_edit y compound_unpack; job_status muestra el progreso.

**Multicámara.** Coloca de dos a cuatro videos en pistas distintas. Selecciónalos y pulsa **Sincronizar audio**. El primer clip seleccionado sirve de referencia. El análisis compara hasta 30 segundos de cada origen y busca desfases de hasta 10 segundos. Rechaza señales ambiguas o silenciosas. Si una posición resultaría negativa, desplaza juntos los ángulos para mantenerlos dentro de la línea de tiempo. Requiere velocidad fija al 100 %, pistas desbloqueadas y clips sin vínculos. Revisa la alineación antes de continuar.

Con los videos seleccionados, pulsa **Multicámara**. Reproduce y pulsa una cámara, usa las teclas 1–4 o mueve el cursor para colocar cortes. Elige un audio maestro o silencio. Los cortes cubren el intervalo común y conservan los extremos originales. La primera pista seleccionada recibe los cortes. Los clips deben estar en pistas visibles y desbloqueadas, sin vínculos ni fundidos. No puede haber otros clips o ajustes entre las pistas seleccionadas durante el intervalo común. La operación se puede deshacer. MCP ofrece `clips_sync_audio` y `multicam_cut` con tiempos absolutos en milisegundos.

**Efectos de video.** Pulsa **＋ Efecto de video** y elige un tipo. Ajusta el intervalo, la intensidad y, en los efectos pulsantes, la frecuencia. Usa el cursor de vista previa para añadir claves de intensidad y elegir su interpolación. Pulsa el bloque de la línea de tiempo para editarlo. La capa afecta a las pistas inferiores. Puedes crear varias capas y cambiar su orden con el de las pistas. MCP admite `videoEffect` en `adjustment_add` y `adjustment_update`. El visor y la exportación usan filtros distintos y pueden presentar pequeñas diferencias. Revisa los destellos rápidos antes de compartir el video.

**Curvas de movimiento.** Selecciona un clip de video y pulsa **Editar curvas de movimiento** o **Editar curva de opacidad**. Elige el canal, arrastra puntos para cambiar tiempo y valor, y selecciona una clave para ajustar sus tiradores. Los tiempos de las claves de transformación son compartidos entre canales. Los tiradores cúbicos ajustan tiempo y valor manteniendo la curva monotónica. Puedes usar los campos numéricos o los preajustes de interpolación. **Cancelar** descarta los cambios y **Aplicar curvas** los guarda juntos. MCP ofrece `clip_keyframe_graph`. La exportación aproxima las curvas temporales libres mediante segmentos cúbicos.

## Flujo de edición

**Recorte con desplazamiento.** Selecciona un clip y pulsa **Recorte con desplazamiento**. Elige inicio o final, el alcance y el desplazamiento en milisegundos o fotogramas. Ctrl+Mayús y arrastrar un borde aplica el recorte en la pista y sus vínculos. El alcance global también desplaza títulos, subtítulos, capas posteriores y marcadores. Si otros clips o capas cruzan el límite, divídelos primero. MCP ofrece `clip_ripple_trim`.

**Editar corte.** Selecciona un clip contiguo a otro en la misma pista y pulsa **Editar corte**. Ajusta el desplazamiento con el control, el campo en milisegundos o los botones de fotograma. También puedes mantener Mayús y arrastrar un borde contiguo. Los clips vinculados se ajustan juntos y se respetan los límites del origen y las pistas bloqueadas. MCP ofrece `clip_roll`.

**Deslizar clip.** Selecciona el clip central entre dos vecinos contiguos y pulsa **Deslizar clip**. Ajusta el desplazamiento en milisegundos o fotogramas. El contenido del clip central se conserva y sus vecinos se recortan para mantener la duración total. Los tres grupos vinculados deben compartir pistas y límites. MCP ofrece `clip_slide`.

**Curvas RGB animadas.** Abre las curvas de color de un clip y añade fotogramas en distintos tiempos. Edita los canales RGB, rojo, verde y azul en cada fotograma y elige su interpolación. La vista previa y la exportación siguen la animación. Al dividir, recortar o cambiar la velocidad se conservan las claves. MCP permite enviar `curveKeys` mediante `clip_settings`.

**Intensidad de LUT animada.** Abre **Biblioteca de looks**, elige un look y añade fotogramas en distintos tiempos. Ajusta la intensidad y la interpolación de cada clave. El visor y la exportación mezclan el look con el origen según el tiempo. Al cortar, recortar o cambiar la velocidad se conservan las claves. MCP admite `lutStrengthKeys` en `clip_settings`. Aplicar un look fijo con `color_lut_apply` reemplaza la animación de intensidad.

**Revelado de texto.** En un título o subtítulo elige **Máquina de escribir** o **Palabra por palabra**. Configura la entrada, la salida inversa opcional y la interpolación. El texto conserva su posición mientras aparece y puede combinarse con movimiento y resaltado de palabras. Se admiten hasta 200 unidades y texto sin barras inversas ni llaves. MCP acepta `reveal` en `title_add`, `title_update`, `caption_add` y `caption_update`.

**Interpolación de transiciones.** Al aplicar una transición de video, elige una curva lineal, de aceleración, de desaceleración o suave. Para cambiar una transición existente, selecciona su clip de entrada y pulsa **Actualizar interpolación del clip**. La opción también está disponible al aplicar transiciones en lote. MCP acepta `transitionEasing` en `transition_dissolve`, `transition_batch_apply` y `clip_settings`.

En el primer inicio aparece una guía breve para importar, montar y exportar. Puedes abrirla de nuevo con **Guía** en la barra superior.

**Recortar el origen.** Selecciona un clip de video y pulsa **Recortar origen** en el inspector. Arrastra el área o sus esquinas, elige una proporción o introduce medidas. El recorte se aplica antes del ajuste al lienzo y se puede restablecer. El archivo original permanece intacto. Puedes copiarlo con los atributos de transformación o usar `clip_settings` con `sourceCrop`, expresado en milésimas del origen.

**Editar la velocidad.** Selecciona un clip y abre **Velocidad y efectos**, **Curva de velocidad**, **Editar gráfica de velocidad**. Arrastra los puntos, pulsa la gráfica para añadir otros o usa los campos numéricos. Selecciona un punto para elegir la interpolación hacia el siguiente o pulsa **Suavizar todos los tramos**. Los preajustes permiten ajustar la intensidad. La gráfica muestra la posición del origen y la duración calculada antes de aplicar. **Velocidad fija** restaura la velocidad fija del clip. Los clips vinculados se retiman juntos. MCP ofrece `speed_ramp_list` y `speed_ramp_apply` con `easing: "smooth"` opcional. El suavizado se aproxima mediante segmentos lineales compartidos por la vista previa y la exportación.

Activa **Solo sin usar**, selecciona los resultados y pulsa **Retirar medios**. BloodCut protege los medios usados por clips o efectos y conserva los archivos locales. La operación se puede deshacer. Codex puede usar `media_remove`.

Usa **＋ Carpeta** para crear una carpeta. Selecciónala antes de importar para guardar allí los medios. El botón ✎ edita un medio y las casillas permiten mover o etiquetar varios juntos. Las carpetas vacías se pueden eliminar. Codex dispone de `media_bin_add`, `media_bin_update`, `media_bin_delete` y `media_info_set`.

Abre **Orden de pistas** para mover las pistas de video de fondo a frente. Las pistas bloqueadas y los gráficos vinculados a un sujeto conservan su orden relativo. Codex puede usar `track_order_set` con los identificadores de todas las pistas.

Abre **Mezclador** para ajustar la ganancia y el panorama por pista. Marca **Solo** para escuchar únicamente las pistas elegidas. El botón S de cada pista cambia el solo directamente. Guarda para aplicar los cambios o cancela para descartarlos. Codex puede usar `track_audio_set`.

Selecciona clips y usa Ctrl+X, Ctrl+C o Ctrl+V para cortar, copiar o pegar. **Destino de pegado** permite elegir otra pista compatible y un tiempo preciso. En pistas no magnéticas el destino debe estar libre. El portapapeles dura mientras el servidor está abierto y se vacía al abrir otro proyecto. Codex puede usar `clips_copy` y `clips_paste`.

Selecciona un video y pulsa **Separar audio del video**. BloodCut silencia el sonido del clip de video y coloca una copia editable de su audio en una pista libre. Si hace falta, crea una pista nueva. La separación se puede deshacer. Ambos clips quedan vinculados. Pulsa **Desvincular** para editarlos por separado. Codex puede realizar la operación con `audio_detach` y la opción `link: true`.

Para vincular otros clips, selecciónalos con Ctrl o Mayús y pulsa **Vincular**. Deben estar alineados, tener la misma duración y pertenecer a pistas distintas. Al cambiar la velocidad se sincronizan las fuentes con el mismo tramo y la misma curva de velocidad. Para fuentes con distinta correspondencia, desvincula primero. MCP ofrece `clip_link` y `clip_unlink`.

Pulsa **＋ Capa de ajuste** para crear una capa sobre las pistas de video. Elige su intervalo, estilo, brillo, contraste, saturación, desenfoque o curvas. Pulsa su bloque para editarla o eliminarla y arrástralo para moverlo. La capa afecta al video situado debajo de su pista. MCP ofrece `adjustment_add`, `adjustment_update` y `adjustment_delete`. Las pistas con ajustes deben tener el magnetismo desactivado.

**Censurar una zona.** Pulsa **＋ Censura** y elige negro o desenfoque. Arrastra la zona en el visor, ajusta sus esquinas o introduce sus medidas en el inspector. Añade claves en el cursor para animarla. Si un clip tiene seguimiento, puedes copiar su trayectoria al lienzo y editarla de forma independiente. Revisa la cobertura en todo el plano y en la exportación. El seguimiento puede desviarse y el borde suave deja pasar parte de la imagen. Para ocultar información sensible, usa una cobertura negra suficientemente amplia y sin suavizado. La capa afecta al video situado debajo de su pista. MCP admite el campo `censor` en `adjustment_add` y `adjustment_update`.

Selecciona un clip de video y abre **Fondo del lienzo** en el inspector. Elige color sólido o video desenfocado y pulsa **Aplicar efectos**. El fondo permanece fijo al lienzo y el desenfoque usa el medio de origen. Codex puede enviar `canvasBackground` mediante `clip_settings`, con `mode`, `color` y `blur`.

En **Formato del lienzo**, elige un formato o pulsa **Editar dimensiones** para ajustar el tamaño personalizado. Las dimensiones deben ser pares, de 160 a 7680 píxeles, con una relación de aspecto entre 1:4 y 4:1. Para conservarlas al exportar, selecciona **Dimensiones del lienzo**. Las opciones 720p, 1080p y 4K escalan el lado corto. Codex puede usar `canvas_set` con `canvas: "custom"` y `canvasSize` con `width` y `height`, y `export_start` con `resolution: "canvas"`.

En el inspector de un clip de video, ajusta **Opacidad fija** y pulsa **Aplicar efectos**. Para animarla, guarda valores y tiempos en **Opacidad animada**. Las claves sustituyen el valor fijo hasta que pulses **Quitar animación**. El fondo adicional del lienzo permanece independiente de la opacidad del clip. Codex puede enviar `opacityPct` y `opacityKeyframes` mediante `clip_settings`.

Selecciona un clip y pulsa **Copiar atributos**. Selecciona los destinos y pulsa **Pegar atributos** para elegir transformación, color, opacidad, efectos, máscara, fondo, audio o fundidos. Los tiempos de las claves se escalan a la duración del destino. Pegar transformación desvincula el seguimiento del sujeto en el destino. La velocidad y el análisis de seguimiento del medio se conservan. El pegado se puede deshacer en un solo paso. Codex puede usar `clip_attributes_paste` con `sourceClipId`, `clipIds` y `groups`.

Selecciona un título o subtítulo en su carril. Arrástralo para moverlo o arrastra sus extremos para ajustar el tiempo. Mantén Alt para omitir el ajuste a bordes. Con el texto seleccionado, **Dividir** usa el cursor y **Duplicar** coloca una copia al final. Las partes de un título animado conservan su intervalo de animación. Codex dispone de `text_timing`, `text_split` y `text_duplicate`.

Pulsa **Rango de trabajo** para introducir los tiempos o usar el cursor. También puedes marcar entrada con I y salida con O, y arrastrar los extremos en la regla. Al exportar, elige **Rango de trabajo** o **Proyecto completo**. El rango se guarda con el proyecto y se ajusta si el montaje se acorta. Codex puede usar `work_range_set` y `export_start` con `range: "work"` o con un objeto `startMs` y `endMs`.

Activa **Transformar en visor** para seleccionar una capa visible y arrastrarla. Las esquinas cambian su tamaño y el control circular gira el clip. Con **Fotograma clave** activado, la posición, escala y giro se guardan en el cursor. Sin esa opción se ajusta toda la trayectoria. Las flechas mueven la capa enfocada y Mayús aumenta el desplazamiento. El inspector admite giros entre −3600° y 3600°.

Importa medios y añádelos a la línea de tiempo con el botón de cada elemento o arrastrándolos a una pista. Selecciona un clip para ajustar sus límites y efectos en el inspector. También puedes arrastrar sus bordes para recortarlo. Para una transición, coloca dos clips consecutivos en la misma pista de video, selecciona el segundo y aplica la transición. Mantén Alt al soltar un clip para omitir el ajuste a bordes. Las imágenes se añaden con cinco segundos de duración inicial y se pueden recortar o extender.

La curva de velocidad define puntos sobre la duración del archivo de origen. El video usa la curva continua y el audio se procesa por tramos con conservación de tono. La estabilización procesa el archivo de origen completo y reutiliza el resultado por intensidad. Los gráficos se añaden a una pista propia y se pueden transformar como cualquier imagen. La grabación de voz requiere permiso de micrófono del sistema y del navegador integrado.

Los atajos principales son Espacio para reproducir, S para dividir, Supr para eliminar, Ctrl+D para duplicar y Ctrl+Z / Ctrl+Mayús+Z para deshacer o rehacer. El visor y la exportación usan filtros equivalentes, aunque la clave de color y el texto pueden presentar pequeñas diferencias de renderizado.

Abre **Atajos** para reasignar o quitar combinaciones y restaurar los valores predeterminados. Las flechas avanzan o retroceden un fotograma según la frecuencia del medio seleccionado, o a 30 fps si no hay selección. El botón ⇤ de cada pista activa el cierre automático al eliminar. Los clips superpuestos conservan su tiempo compartido y las demás pistas permanecen intactas.

En la barra del montaje, usa el zoom, las teclas `=` y `−` o `0` para ajustar todo. **Ir a** acepta segundos, `mm:ss.000` y `hh:mm:ss.000`. **Seguir cabezal** mantiene visible la reproducción al avanzar. La regla y las miniaturas se actualizan para el tramo visible.

El botón ◇ activa el magnetismo y cierra los huecos existentes de esa pista. Al arrastrar, la guía señala el borde de inserción. Los clips superpuestos se desplazan como bloques para conservar las transiciones. Los grupos mantienen sus distancias y, si varias pistas magnéticas no comparten un borde compatible, se solicita moverlas por separado. Los títulos, subtítulos y marcadores mantienen sus tiempos absolutos.

En el inspector, abre **Corrección de color → Color selectivo HSL**. Los cambios se previsualizan al ajustar cada gama. Codex puede modificar una gama con `clip_settings`, por ejemplo `{"hsl":{"red":{"hue":20}}}` dentro de `settings`. Los ajustes parciales conservan las demás gamas.

**Biblioteca de looks.** Selecciona un clip de video y abre **Biblioteca de looks** en el inspector. Elige uno de los cuatro estilos incluidos o importa un archivo `.cube` RGB 3D de 2 a 33 puntos por eje, con dominio 0–1. Ajusta la intensidad y activa **Ver origen sin look** para comparar. Los proyectos guardan hasta ocho looks importados. Para eliminar uno, quítalo primero de los clips que lo usan. Codex dispone de `color_lut_list`, `color_lut_import`, `color_lut_apply` y `color_lut_delete`. La importación por MCP usa las carpetas autorizadas para medios.

**Gráfica de volumen.** Selecciona un clip con audio y abre **Editar gráfica de volumen**. Arrastra los puntos, pulsa la gráfica para añadir otros o introduce tiempos y niveles. Selecciona un punto para elegir la interpolación hacia el siguiente. Puedes arrastrar sus tiradores Bézier para ajustar la curva. Los preajustes permiten crear entradas, salidas y reducciones de volumen. **Escuchar clip** reproduce los cambios antes de aplicarlos. Cancelar descarta el borrador. La forma de onda sigue el recorte y la velocidad del clip. MCP ofrece `volume_envelope_apply` y `clip_volume_keyframes`, que admite los campos de interpolación.

**Títulos animados.** Abre **Títulos animados** en la biblioteca. Elige un diseño, edita el texto, color, duración e inicio y mueve el control de vista previa para revisar la animación. **Añadir al proyecto** crea títulos independientes que puedes editar y deshacer. En **Mis diseños** puedes guardar variantes en el proyecto. Codex dispone de `title_template_list`, `title_template_apply`, `title_template_save` y `title_template_delete`. Los proyectos con solo títulos o subtítulos también admiten exportación de video.

**Transiciones en lote.** En la línea de tiempo abre **Transiciones en lote**, elige una pista de video, tipo y duración. Revisa los cortes marcados y desmarca los que quieras conservar. Cada transición adelanta los clips posteriores de esa pista y sus vinculados. El editor bloquea solapamientos nuevos con clips ajenos y permite deshacer todo el lote en un paso. Puedes aplicar hasta 200 cortes por operación. MCP ofrece `transition_batch_preview` y `transition_batch_apply`.

En **Máscara**, elige **Bézier animable** y abre el editor. Selecciona un punto para crear o arrastrar sus tangentes. Añade claves en distintos tiempos y ajusta su contorno, suavizado e interpolación. Dividir o quitar puntos modifica la topología de todas las claves. Codex puede usar `maskBezier` y `maskKeyframes` mediante `clip_settings`. La exportación genera las máscaras animadas localmente.

Para rectángulos y elipses, abre **Animar posición y tamaño** y añade claves de centro, dimensiones y suavizado. **Invertir máscara** revela la zona exterior de cualquier forma. Codex puede usar `maskBoundsKeys` y `maskInverted` mediante `clip_settings`.

Para animar el color de un clip, abre **Animar color**, sitúa el cabezal y añade fotogramas de brillo, contraste y saturación. Cada tramo admite interpolación. La vista previa y la exportación utilizan las claves del clip, que se conservan al dividir, recortar, cambiar velocidad o copiar atributos. Codex puede editar `colorKeys` mediante `clip_settings`.

En **Color selectivo HSL**, añade fotogramas para animar tono, saturación y luminancia de las ocho gamas. Puedes elegir la interpolación de cada tramo. La exportación animada genera tablas de color localmente y requiere el filtro `haldclut` de FFmpeg. Codex puede enviar `hslKeys` con el color completo de cada fotograma mediante `clip_settings`.

Para crear huecos o combinar zonas, aplica primero una máscara principal y abre **Máscaras adicionales**. Añade hasta tres rectángulos o elipses y elige restar, intersecar o añadir en orden. Cada forma tiene medidas, suavizado e inversión propios. Usa **Animar límites** y **Añadir clave** para mover y cambiar el tamaño de cada forma a lo largo del clip. Puedes editar los tiempos y la interpolación. Codex puede editar `extraMasks` y sus listas `keys` mediante `clip_settings`.

En títulos y subtítulos, selecciona **Entrada y salida independientes** para configurar dirección, escala, duración e interpolación de cada fase. Elige un preajuste de impulso, rebote, zoom o deslizamiento y pulsa **Aplicar preajuste**. Las operaciones de dividir, mover y duplicar conservan el intervalo de animación. Codex puede enviar `motion` mediante `title_add`, `title_update`, `caption_add` y `caption_update`. Los tipos de fase incluyen `pop`, `zoom` y `bounce`.

En **Exportar**, elige GIF para generar una animación del proyecto o del rango de trabajo. Puedes ajustar frecuencia, calidad y repetición. La conversión utiliza archivos temporales locales y puede requerir bastante espacio. Para guardar una imagen del montaje, elige PNG y selecciona el tiempo y la frecuencia de muestreo. Codex puede usar `export_start` con `format: "gif"` o `format: "png"`, además de `gifLoop` o `frameMs` según corresponda.

**Montaje al ritmo.** Selecciona un clip con audio y pulsa **Montaje al ritmo** en la barra del montaje. Elige los medios visuales y ordénalos con las flechas. Ajusta la frecuencia de corte y la duración mínima, analiza y revisa la lista antes de crear la pista. La música conserva su posición. Los clips visuales nuevos quedan silenciados y se pueden editar o deshacer. Si un medio es corto, pueden aparecer cortes adicionales. Codex puede usar `beat_montage_analyze`, consultar `job_status` y enviar `config` y `revision` a `beat_montage_apply` como `expectedRevision`.

**Cámara lenta fluida.** Ajusta la velocidad fija de un clip de video por debajo de 100 % y pulsa **Interpolar fotogramas** en el inspector. Elige 30 o 60 fps de reproducción. El proceso crea un medio local para el rango seleccionado y conserva el original. La vista previa y la exportación lo usan mientras coincidan el rango y la velocidad. Si amplías el rango o cambias la velocidad, vuelve a interpolar. La interpolación consume CPU y puede producir artefactos en movimientos complejos. No admite transparencia ni curvas de velocidad. Codex puede usar `clip_smooth_motion`, consultar `job_status` y restaurar con `smooth_motion_clear`. La frecuencia final se elige al exportar.

Para conservar el canal alfa, elige MOV o PNG y activa **Fondo transparente**. WebM exporta siempre con transparencia. MOV utiliza ProRes 4444 y WebM utiliza VP9. Los fondos añadidos al montaje siguen siendo visibles. Un video opaco conserva su fondo hasta que se le aplique una máscara o clave de color. Codex puede enviar `alpha: true` con `format: "mov"`, `"webm"` o `"png"` mediante `export_start`. `export_alpha_encoders` consulta los codificadores disponibles.

En **Ecualizador y mezcla**, añade claves para automatizar el panorama y las cinco bandas. Cada clave permite elegir la interpolación. La automatización se conserva al dividir, recortar o cambiar la velocidad. Codex puede editarla con `audioMixKeys` mediante `clip_settings`. La exportación de EQ actualiza las bandas por bloques de audio.

En el inspector, ajusta **Tono (semitonos)** entre −12 y 12 y pulsa **Aplicar efectos**. El valor 0 conserva el tono original. La primera vista previa de cada tono prepara audio local en la caché y puede tardar según la duración del medio. El cambio conserva la duración y se combina con la velocidad del clip. Codex puede usar `pitchSemitones` mediante `clip_settings`.

En el inspector, ajusta **Reducción de ruido (%)** y pulsa **Aplicar efectos**. El valor 0 desactiva el filtro. La vista previa prepara una copia de audio en caché y la exportación aplica el filtro al clip. Funciona con tono y curvas de velocidad. Una reducción alta puede afectar la voz. Codex puede enviar `noiseReduction` entre 0 y 100 mediante `clip_settings`.

En **Corrección de color**, pulsa **Igualar color con referencia**. Elige una imagen o video de la biblioteca y los tiempos de los fotogramas originales. Analiza, revisa la comparación y ajusta la intensidad antes de aplicar. La corrección se conserva separada de las curvas de color existentes y puede quitarse desde el mismo diálogo. El análisis usa distribuciones RGB y puede perder precisión con colores recortados o escenas muy distintas. Codex puede llamar a `color_match_analyze` y enviar `colorMatch` y la revisión devuelta a `clip_settings` como `expectedRevision`.

Para seguir una zona de censura, selecciona un video y abre **Elegir sujeto y seguir**. Elige **Preparar censura seguida**, dibuja el rectángulo y configura forma, efecto y margen. Tras el análisis se abre la censura para revisar y ajustar sus claves antes de guardarla. La cobertura puede fallar con oclusiones o sujetos similares. Codex puede usar `censor_track_analyze`, consultar `job_status` y enviar `settings` y `revision` a `adjustment_add` como `expectedRevision`.

En **Efectos de capa animables**, ajusta las intensidades y añade un fotograma en el tiempo deseado. Al mover el tiempo y cambiar la intensidad se crea otra clave. Codex puede editar `layerEffects` y `layerEffectKeys` con `clip_settings`. El visor aproxima la textura del grano de la exportación.

Selecciona una imagen o un clip de video y pulsa **Quitar fondo con IA**. El procesamiento usa CPU local y puede tardar bastante en videos largos. El resultado se guarda en la biblioteca y **Restaurar original** recupera el tramo de origen. Se procesan hasta 4096 píxeles en el lado largo y 60 fps. La segmentación puede presentar errores en cabello, transparencias y movimiento. Codex dispone de `background_remove`, `job_status`, `job_cancel` y `background_clear`.

Usa Ctrl o Mayús al pulsar un clip para añadirlo o quitarlo de la selección. Ctrl+A selecciona los clips de pistas desbloqueadas y Escape limpia la selección. Arrastra un clip seleccionado para mover el grupo conservando las distancias. El desplazamiento entre pistas requiere tipos compatibles.

Abre el visor de origen con el botón circular de un medio. Marca el tramo y elige la pista de destino. Insertar desplaza los clips posteriores de esa pista, mientras que sobrescribir reemplaza el intervalo elegido. El inspector permite deslizar el contenido de un clip dentro de los límites del medio.

Para seguir un sujeto, selecciona un video y pulsa **Elegir sujeto y seguir**. Dibuja un rectángulo alrededor del sujeto y guarda referencias adicionales en otros instantes si hace falta. El resultado puede reencuadrar el video o guardar la trayectoria para vincular un gráfico de una pista superior que coincida en el tiempo. Los vínculos se recalculan al cambiar la geometría del video. Al desvincular se conservan los fotogramas clave. El seguimiento compara textura local, puede perder el sujeto durante oclusiones y señala los fotogramas de baja confianza. Las referencias manuales ayudan a corregirlos.

En **Reproducción y proxies** puedes elegir el original, preferir proxies o dejar la selección automática. Esta última prepara copias cuando el lado largo supera 1280 píxeles, el corto supera 720 o la frecuencia supera 40 fps. También puedes generar copias manualmente, cancelar la cola y vaciar la caché. Los medios con transparencia se reproducen desde el original. El visor precarga hasta tres clips próximos cuando están disponibles. Las copias se guardan en `.bloodcut/proxies/` y se regeneran si cambia el archivo de origen.

## Requisitos

Windows 10/11 x64, Node.js 20 o posterior, Microsoft Edge WebView2 Runtime, FFmpeg y ffprobe en PATH. FFmpeg debe incluir libx264, AAC, libmp3lame y los filtros drawtext, geq, atempo, lut3d, pixelize, rgbashift y drawgrid. La eliminación de fondo requiere libvpx-vp9 y libopus. La estabilización requiere los filtros vidstabdetect y vidstabtransform de libvidstab. El motor requiere el redistribuible de Visual C++ x64. Consulta [la guía del motor](blood/README.md).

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

El adaptador inicia el servicio si aún no está activo. Las herramientas permiten inspeccionar el proyecto, importar medios, editar clips y subtítulos, añadir pistas y gráficos, procesar audio y video y gestionar exportaciones y proxies mediante `proxy_list`, `proxy_generate` y `proxy_cancel`. La importación por MCP se limita a la carpeta del proyecto de código de forma predeterminada. Configura `BLOODCUT_IMPORT_ROOTS` con carpetas separadas por punto y coma en Windows para autorizar otras ubicaciones.

## Desarrollo

```powershell
npm ci
npm test
.\desktop\build.ps1
.\package-release.ps1
```

El último comando crea un ZIP y sus sumas SHA-256 en `dist/release/`. Tras extraerlo, ejecuta `.\install.ps1` para instalar en el perfil de usuario y crear un acceso directo. El instalador comprueba Node.js y FFmpeg antes de copiar los archivos. No descarga dependencias del sistema.

Para probar también la ventana WebView2, define `BLOODCUT_TEST_DESKTOP=1` antes de ejecutar `npm test`. Las pruebas de integración de video requieren FFmpeg y ffprobe. La prueba de navegador usa Edge si está disponible.

## Arquitectura

- `blood/main.blood` contiene las operaciones de edición y sus validaciones. El ejecutable Windows incluido se acompaña de su SHA-256.
- `server.mjs` coordina el proyecto, el historial, FFmpeg, las importaciones y las solicitudes locales. `tracking-worker.mjs` ejecuta el seguimiento de imagen en un hilo de trabajo independiente. `proxy-cache.mjs` administra la cola de proxies.
- `public/` contiene la interfaz web. `desktop/` aloja esa interfaz en WebView2.
- `mcp.mjs` adapta las herramientas MCP al servicio compartido.
- `assets/` contiene los iconos y los gráficos originales. Los PNG de gráficos se pueden regenerar con `assets/stickers/render.py` y Pillow.

El servicio escucha solo en `127.0.0.1`. Las operaciones de escritura requieren un token local y comprueban la revisión del proyecto cuando el cliente la proporciona. El servidor MCP limita las rutas de importación a las carpetas autorizadas.

## Dependencias y licencias

El código propio se distribuye bajo [MIT](LICENSE). WebView2 se distribuye con los avisos de Microsoft en `desktop/bin/`. La licencia de FFmpeg depende de su compilación y los códecs habilitados. Revisa sus condiciones antes de redistribuirlo. El ZIP no incluye FFmpeg, Node.js ni el runtime WebView2.

Para reconstruir la ventana, `desktop/build.ps1` usa el compilador de .NET Framework de Windows y los archivos WebView2 incluidos. Estos proceden del paquete NuGet Microsoft.Web.WebView2 1.0.4443.33, cuyo SHA-256 es `a570cb0767db31c525040c4f889aa32cedbd71ff92d5fc2e0e98b85f9530d44b`.
