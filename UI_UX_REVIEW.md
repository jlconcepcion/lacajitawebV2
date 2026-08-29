# Revisión de UI/UX — LaCajitaTV (Android + iOS)

**Fecha:** 2026-08-24
**Rol:** Análisis de diseño de producto / UI de un experto externo, enfocado en paridad visual con la competencia.
**Alcance:** todos los componentes de UI en `android/app/src/main/java/tv/lacajita/ui/**` (Jetpack Compose) y `ios/LaCajitaTV/Views/**` (SwiftUI) — código real, no mockups. Ambas plataformas implementan exactamente el mismo diseño (colores, tamaños, jerarquía), así que casi todos los hallazgos aplican igual a las dos.
**Metodología:** lectura completa de cada componente (tema, hero, EPG, tabs, buscador, diálogos, skeleton), sin ejecutar la app (no hay entorno gráfico disponible en esta sesión) — el análisis se basa en la estructura de layout, jerarquía tipográfica, paleta de color y patrones de interacción tal como están codificados.

## ¿Quién es "la competencia"?

LaCajitaTV no es un catálogo VOD tipo Netflix — es una **app de TV en vivo + EPG con categorías** (nombres como `EPGRow`, badge "LIVE", guía por categorías). Los competidores directos reales son apps de **TV en vivo gratuita**: **Pluto TV, Tubi, Xumo, Samsung TV Plus, Roku Channel**. Para la vara de "pulido visual" en general (tipografía, motion, densidad de información) uso Netflix/Disney+/Max como referencia de la industria. Las recomendaciones de este documento están calibradas contra ese grupo, no contra un catálogo de streaming premium genérico.

---

## Lo que ya está bien (no tocar)

- **Tema oscuro coherente** en ambas plataformas, con buen contraste base (`TextPrimary` #F8FAFC sobre `BackgroundDark` #0F172A).
- **Skeleton loader con shimmer animado** (`SkeletonLoader.kt`) que respeta la forma real del layout final (hero, tabs, filas) — muchas apps de este segmento todavía usan un spinner genérico; esto ya está al nivel de apps grandes.
- **Estados vacíos con mensaje + ícono + copy explicativo** (favoritos vacíos, sin resultados de búsqueda) en vez de una pantalla en blanco.
- **Haptics** en las interacciones principales (Android) — detalle de pulido que muchas apps chicas omiten.
- **Ícono adaptativo Android** (`ic_launcher_foreground`/`background`) correctamente configurado con todas las densidades.
- **Grid adaptativo para iPad** (ya implementado en `MainView.swift` vía `horizontalSizeClass`).

---

## Hallazgos, de mayor a menor impacto

### 1. [Alto impacto] La navegación de contenido es una lista vertical única, no carruseles por categoría

**Dónde:** `MainScreen.kt` → `LazyColumn` de `EPGRow`; equivalente en `MainView.swift`.

Hoy, para ver una categoría distinta hay que tocar un tab y la lista **reemplaza** todo el contenido — se ve una sola categoría a la vez, en una columna vertical de filas angostas. **Ninguna** app de este segmento funciona así: Pluto TV, Tubi, Xumo y Samsung TV Plus muestran **todas las categorías apiladas verticalmente, cada una como un carrusel horizontal de tarjetas**, para que el usuario pueda "hojear" el catálogo con scroll vertical y descubrir contenido de varias categorías sin tocar nada. El patrón de tabs-que-reemplazan-todo-el-contenido es más parecido a una app de lista de música o de configuraciones que a una app de streaming.

**Recomendación:** reestructurar la pantalla principal como una `LazyColumn` de **secciones por categoría**, cada una con: título de categoría + `LazyRow` horizontal de tarjetas. Mantener los tabs arriba como **atajo de scroll** (saltar a la sección), no como filtro exclusivo — es el patrón que usan Disney+ y HBO Max también. Esto es el cambio de mayor impacto visual de todo el documento.

### 2. [Alto impacto] Las miniaturas son demasiado pequeñas para funcionar como "portada"

**Dónde:** `EPGRow.kt:61` — `Modifier.size(width = 80.dp, height = 50.dp)`; `EPGRowView.swift` usa 80×50 pt idéntico.

80×50dp es del tamaño de un ícono, no de una carátula. El usuario no puede reconocer un programa/canal de un vistazo — depende 100% del texto. Todas las apps de referencia usan tarjetas de **al menos 150–180dp de ancho** con relación de aspecto 16:9 (para "programas") o miniaturas de canal más grandes y cuadradas/circulares con el logo del canal (para la fila de "canales en vivo").

**Recomendación:** al mover a carruseles horizontales (hallazgo #1), las tarjetas de cada `LazyRow` deberían ser de ~160×90dp mínimo. Si el feed distingue "canales en vivo" de "programas/series", vale la pena un **tratamiento visual distinto**: tarjetas cuadradas con logo centrado para canales en vivo, tarjetas 16:9 con miniatura de escena para programas/VOD — así como lo hace Samsung TV Plus.

### 3. [Alto impacto] Sin indicador de progreso en vivo por canal ("qué tan avanzado va el programa actual")

Dado que el modelo de datos ya trae `stream_url`/`isLive` y el concepto de EPG está en el nombre de los componentes, falta el elemento más característico de una app de TV en vivo: una **barra de progreso delgada bajo cada canal en vivo** mostrando cuánto lleva el programa actual, y opcionalmente el texto "Termina a las 21:30" o "A continuación: [siguiente programa]". Hoy solo existe el badge "LIVE" — que dice *que* es en vivo pero no *dónde* está dentro de la emisión. Esto es estándar en Pluto TV/Xumo/Samsung TV Plus y es lo que comunica visualmente "esto es TV real, no un video cualquiera".

**Recomendación:** si el backend expone horarios de programación (revisar si `feed.php`/`episodes.php` los trae o si hay un endpoint de EPG separado no usado todavía), agregar una `LinearProgressIndicator` delgada (2-3dp) en el borde inferior de la miniatura de canales en vivo. Si el backend no expone esto, es una conversación para tener con quien mantiene `tvappbuilder.com`, no algo que se pueda maquetar sin datos reales.

### 4. [Medio-Alto impacto] El "Hero" es una barra de información plana, no una sección hero real

**Dónde:** `HeroSection.kt` / `HeroView.swift` — debajo del reproductor, una `Row` con miniatura 44dp + título + dos íconos, sobre un fondo plano `SurfaceDark`.

En Netflix/Disney+/Pluto TV, la zona bajo o sobre el reproductor destacado ("now playing"/"featured") tiene tipografía más grande, a veces un fondo con gradiente derivado del arte del contenido, y CTAs más prominentes (botón "Reproducir" grande, no solo íconos pequeños de favorito/info). Acá el tratamiento actual es funcionalmente correcto pero visualmente se siente como una barra de metadata técnica, no como una vitrina.

**Recomendación:** aumentar la miniatura a 56-64dp, subir el título a `headlineMedium`/`titleLarge` en vez de `titleLarge` compartido con las filas normales (hoy tiene la misma jerarquía tipográfica que un ítem de lista — no se siente "destacado"), y considerar un CTA de texto ("Ver ahora") además de los íconos.

### 5. [Medio impacto] Identidad de marca genérica: sin tipografía propia, paleta tipo "plantilla de developer"

**Dónde:** `Type.kt` (`FontFamily.Default` en todos los estilos); `Color.kt`.

La paleta (`#38BDF8` cyan, `#F43F5E` rosa, `#0F172A` fondo) son literalmente los tokens `sky-400`/`rose-500`/`slate-900` de Tailwind CSS — una elección de "paleta segura de desarrollador", no una decisión de marca. Combinado con la tipografía del sistema (Roboto/San Francisco por defecto, sin ninguna fuente custom), la app no tiene ningún elemento visual que la distinga de miles de otras apps hechas con la misma plantilla de colores. Las apps de la competencia (incluso las gratuitas como Pluto TV, con su naranja/negro característico) tienen una identidad de color reconocible de un vistazo.

**Recomendación:** no es indispensable una tipografía custom cara, pero sí vale la pena: (a) definir 1-2 colores de marca que no sean el cyan/rosa genérico de Tailwind — algo vinculado al logo/identidad de "La Cajita TV" si existe una guía de marca; (b) al menos una fuente gratuita de Google Fonts con personalidad (ej. una condensada tipo "Barlow Condensed" o "Oswald" para títulos, mientras el cuerpo se queda en la fuente del sistema) — es el truco más barato para que la app deje de sentirse "genérica".

### 6. [Medio impacto] Sin tratamiento diferenciado para foco de Android TV / Apple TV (10-foot UI)

`MIGRATION_NATIVE_KOTLIN_SWIFT.md` menciona "Soporte Natural para Android TV y Apple TV" como uno de los beneficios de la migración, pero **no encontré ningún modificador de foco** (`Modifier.focusable`, `onFocusChanged`, escalado/borde al recibir foco de control remoto) en ningún componente Android, ni `@FocusState`/`.focusable()` en SwiftUI para tvOS. Todos los elementos interactivos usan `clickable`/`Button`, que son *touch-first* — en un control remoto de TV, sin un indicador visual de foco (escala, borde brillante), la navegación con D-pad es literalmente inutilizable para el usuario (no sabe qué elemento está seleccionado).

**Recomendación:** si Android TV / Apple TV siguen siendo un objetivo del roadmap (y no solo una aspiración de la migración), esto necesita una pasada dedicada: cada tarjeta/tab/botón necesita un estado visual de foco (ej. `scale(1.08f)` + `border` cyan al ganar foco), usando `Modifier.onFocusChanged` en Compose o `.focusable()`/`prefersDefaultFocus` en SwiftUI para tvOS. Si TV no es prioridad inmediata, vale la pena sacarlo del copy de marketing/documentación hasta que se implemente, para no generar expectativas.

### 7. [Medio impacto] Splash screen residual de Capacitor, no nativo

**Dónde:** `res/values/styles.xml` — `AppTheme.NoActionBarLaunch` sigue referenciando `@drawable/splash` (el splash del wrapper Capacitor viejo), aunque **ya no se usa** (`MainActivity` está declarada con `AppTheme.NoActionBar`, sin el sufijo `Launch` — confirmado en el Manifest). Hoy el arranque en frío probablemente muestra el splash automático del sistema (ícono sobre fondo sólido) sin ningún branding adicional.

**Recomendación:** (a) eliminar `AppTheme.NoActionBarLaunch` y los `drawable*/splash.png` residuales (12 densidades sin usar, peso muerto — mismo patrón que ya limpiamos con los assets de Capacitor); (b) si se quiere un splash de marca real, implementar la [Splash Screen API de Android 12+](https://developer.android.com/develop/ui/views/launch/splash-screen) (`androidx.core:core-splashscreen`) con el logo real, en vez de depender del comportamiento por defecto del sistema.

### 8. [Medio impacto] Sistema de espaciado sin tokens — números "mágicos" repetidos

Cada componente define sus propios `padding`/`spacedBy` en dp/pt sueltos (4, 6, 8, 12, 14, 16, 18, 20, 24, 32...) sin una escala documentada. Funciona hoy porque el equipo es chico y el diseño es simple, pero es la primera fuente de "desalineación sutil" (paddings que no coinciden entre pantallas) a medida que la app crece. Ninguna app grande de la competencia trabaja así — todas tienen una escala de espaciado fija (ej. múltiplos de 4).

**Recomendación:** definir un objeto `Spacing` (Android) / enum de constantes (iOS) con la escala real usada (parece ser casi-4pt: 4, 8, 12, 16, 24, 32) y reemplazar los `.dp`/`.padding()` sueltos por referencias a esa escala. Bajo riesgo, alto valor a mediano plazo — se puede hacer incrementalmente.

### 9. [Medio impacto] iOS no tiene archivo de tema centralizado — colores duplicados como RGB crudo en cada vista

**Dónde:** cada vista SwiftUI (`HeroView.swift`, `EPGRowView.swift`, `CategoryTabsView.swift`, etc.) repite literales como `Color(red: 0.22, green: 0.74, blue: 0.97)` (el cyan) y `Color(red: 0.96, green: 0.25, blue: 0.37)` (el rosa) inline, en vez de referenciar una fuente única. Android sí tiene `Color.kt` centralizado — esta asimetría entre plataformas es un riesgo real: si mañana cambia el cyan de marca, hay que tocar ~10 archivos Swift a mano, con alto riesgo de que alguno quede con el valor viejo (deriva visual entre pantallas).

**Recomendación:** crear `ios/LaCajitaTV/Theme/Colors.swift` con los mismos tokens que `Color.kt` (mismo nombre, mismos valores hex convertidos a RGB) y reemplazar los literales en las 10+ vistas. Esto también facilita el punto #5 (rebranding) — un solo lugar para cambiar.

### 10. [Bajo-Medio impacto] Estados de error usan emoji como ícono (⚠️)

**Dónde:** `MainScreen.kt:63` (pantalla de error de carga del feed), `OfflineBanner.kt:37`.

Los emojis renderizan distinto según el dispositivo/fuente del sistema y no se pueden tintar para que combinen con la paleta — se ven como un "placeholder" antes que como diseño terminado. Las apps grandes usan un ícono vectorial (Material Icons ya está en el proyecto: `Icons.Default.WifiOff`, `Icons.Default.ErrorOutline`, etc.) o una ilustración simple.

**Recomendación:** reemplazar `"⚠️"` por `Icons.Default.WifiOff`/`Icons.Default.CloudOff` con `tint = LiveRed`, consistente con el resto del sistema de íconos que ya usa la app.

### 11. [Bajo impacto] Botón "SERIE"/badges usan color hardcodeado en vez del token de tema

**Dónde:** `EPGRow.kt:128` — `Color(0x3338BDF8)` (cyan con alpha, escrito a mano) en vez de derivarlo de `PrimaryCyan.copy(alpha = 0.2f)`. Mismo patrón en `AppHeader.kt:51` con `Color(0xFF38BDF8)` en vez de importar `PrimaryCyan`.

Funciona hoy porque el valor coincide, pero es exactamente el tipo de duplicación que rompe silenciosamente el día que cambie la paleta (relacionado con #9, versión Android del mismo problema).

**Recomendación:** barrido rápido — reemplazar los `Color(0x...)` hardcodeados que duplican un token existente por la referencia al token (`PrimaryCyan`, etc.).

### 12. [Bajo impacto] Sin animación de transición al cambiar de tab o al seleccionar un ítem

Los cambios de `activeTab` y de `selectedItem` son instantáneos (recomposición sin `animateContentSize`/crossfade). Las apps de referencia suelen tener una transición sutil (fade/slide de 150-250ms) al cambiar de categoría o al cambiar el hero seleccionado, lo que da sensación de pulido. No es crítico, pero es barato de agregar (`Crossfade`/`AnimatedContent` en Compose, `.animation(.easeInOut)` en SwiftUI) y sube la percepción de calidad de forma desproporcionada al esfuerzo.

---

## Roadmap sugerido

### Quick wins (1-2 días, bajo riesgo, alto retorno visual)
- #10 reemplazar emojis por íconos vectoriales
- #11 eliminar colores hardcodeados duplicados (Android)
- #7 limpiar el splash residual de Capacitor
- #12 agregar crossfade/animación básica en cambios de tab y selección

### Corto plazo (una sprint, requiere algo de rediseño pero sin tocar arquitectura de datos)
- #9 centralizar tema de color en iOS (`Colors.swift`)
- #8 definir escala de espaciado y migrar los componentes más usados
- #4 rediseñar la sección hero con jerarquía más marcada
- #2 aumentar tamaño de miniaturas (ligado a #1 si se hace junto)

### Mediano plazo (cambio estructural, vale la pena validar con datos de uso antes)
- #1 migrar de lista única a carruseles por categoría — **el cambio de mayor impacto de todo el documento**
- #5 definir identidad de marca propia (color + tipografía)
- #6 soporte real de foco para Android TV / Apple TV, si sigue siendo objetivo
- #3 indicador de progreso en vivo — depende de si el backend expone horarios de programación

---

## Nota metodológica

Este análisis se hizo leyendo el código de UI directamente (no hay build corriendo ni capturas de pantalla disponibles en este entorno). Antes de invertir en el rediseño de mediano plazo (#1, #5, #6), recomiendo generar capturas reales de la app corriendo y, si es posible, un par de screenshots de 2-3 apps competidoras reales (Pluto TV, Tubi) para validar visualmente estas recomendaciones antes de comprometer tiempo de desarrollo — este documento identifica *qué* está desalineado con el estándar del segmento, pero la dirección visual final (paleta, tipografía específica) es una decisión de producto/marca que conviene tomar con referencias visuales al lado, no solo en base a código.
