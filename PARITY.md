# Cobertura y próximas fases

BloodCut busca cubrir la edición cotidiana de video corto con una interfaz y gráficos propios. La versión 0.41 no ofrece paridad completa con CapCut. La revisión toma como referencia las funciones descritas en las guías oficiales de [CapCut para PC](https://www.capcut.com/resource/how-to-use-capcut-on-pc) y del [editor de escritorio](https://www.capcut.com/tools/desktop-video-editor). Las funciones de CapCut pueden variar por plataforma y región.

## Disponible en 0.41

| Área | Alcance |
| --- | --- |
| Montaje | Pistas de video y audio, selección y movimiento de grupos, clips vinculados con edición sincronizada, bloqueo de pistas, recorte, división, duplicación, portapapeles de clips con destino por pista y tiempo, copia y pegado de atributos por categoría, cierre manual o automático de huecos por pista, marcadores, historial y ajuste a bordes. Pistas magnéticas con guía de inserción, desplazamiento y recorte de clips. Visor de origen con transporte, navegación por fotogramas, rangos guardados, reproducción en bucle y destino de audio vinculado. Inserción, sobrescritura y deslizamiento de contenido. Atajos configurables. |
| Composición | Escala, posición, giro y opacidad animados, interpolación suave, espejo, recorte, máscaras rectangulares, elípticas y Bézier animables, máscaras poligonales, inversión y suavizado, clave de color personalizada con cuentagotas y reducción de derrame, siete modos de mezcla, desenfoque, nitidez, viñeta y grano animables. Movimiento y escala visuales de clips y títulos, giro de clips desde el visor. |
| Tiempo | Velocidad fija y curvas, inversión de video y audio, congelación y transiciones de disolución, barrido, deslizamiento, zoom, iris, aperturas centrales, giro y paso a negro o blanco. |
| Imagen | Brillo, contraste, saturación, estilos básicos, curvas RGB, HSL selectivo en ocho gamas, capas de ajuste de color y desenfoque sobre pistas inferiores, fondo de lienzo sólido o desenfocado por clip, estabilización local, reencuadre por movimiento y seguimiento guiado con referencias. Gráficos vinculados a la trayectoria. |
| Fondo | Segmentación local U²-Net para imágenes y videos, resultado transparente reversible con audio, progreso y cancelación. |
| Audio | Voz en off, separación de audio en pista independiente, volumen animado, ganancia, fundidos y cruces lineales o de potencia constante, normalización, atenuación de música según la voz, ecualizador de cinco bandas, panorama y compresor por clip. Panorama y ecualización admiten claves interpoladas. Mezclador de pistas con ganancia, panorama y solo. |
| Texto y gráficos | Títulos y subtítulos con entradas y salidas independientes, dirección, duración e interpolación. Subtítulos manuales y SRT, movimiento, recorte, división y duplicado directo en la línea de tiempo. Carriles para textos solapados y animación conservada al dividir. Fuentes Plex Sans, Serif y Mono, peso, alineación, contorno, sombra y fondo editables. Siete gráficos originales transformables. |
| Salida | MP4, MOV, GIF, PNG, WAV y MP3. Exportación completa o por rango de trabajo con entrada y salida editables. GIF con paleta y repetición configurables, captura PNG por tiempo. Video a 24, 30 o 60 fps y GIF también a 10 o 15 fps. Formatos de lienzo predefinidos y dimensiones personalizadas. Paquetes portátiles con medios, proyecto local y operaciones MCP para Codex. |
| Rendimiento | Proxies locales 540p y 720p, selección automática o manual, cola cancelable, precarga de clips próximos, índices de intervalos y caché limitada de fotogramas procesados en pausa. Medición sintética del visor y de búsquedas en líneas de tiempo largas. Exportación desde originales. |

## Fases siguientes

1. **Pulir el montaje.** Validar la edición de origen con proyectos largos, video de frecuencia variable y pruebas de deshacer y rehacer. Los cortes automáticos entre pistas magnéticas evitan atravesar fundidos y requieren espacio para conservar las distancias del grupo.
2. **Composición avanzada.** Ampliar los efectos de capa y verificar la correspondencia del visor y la exportación con imágenes de referencia.
3. **Rendimiento.** Medir fluidez y consumo con proyectos largos y material real 1080p y 4K antes de elegir aceleración por hardware. Las mediciones sintéticas cubren procesamiento, decodificación e índices. El panel también muestra métricas de reproducción. Evaluar la caché de composición.
4. **Herramientas opcionales.** Incorporar transcripción local con revisión de subtítulos cuando se retome esa función. Mejorar los bordes de segmentación y la coherencia temporal. Evaluar herramientas de belleza con modelos y licencias compatibles con la distribución.
5. **Distribución.** Ampliar gráficos y plantillas originales, probar instalación en equipos limpios y mejorar diagnósticos de dependencias y recuperación de proyectos.

El reencuadre por movimiento general puede elegir un movimiento distinto del sujeto. El seguimiento guiado compara textura, adapta su apariencia y busca de nuevo tras una oclusión. Sujetos similares, cambios de escena o poca textura pueden requerir referencias adicionales. Las máscaras poligonales usan segmentos rectos. La segmentación puede fallar en bordes finos y requiere procesamiento local previo. No hay herramientas de belleza, generación de video ni catálogo de plantillas en la nube.
