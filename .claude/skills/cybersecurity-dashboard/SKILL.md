---
name: cybersecurity-dashboard
description: Convenciones de Zenit, el portal web del TFG de conciencia cibersituacional (frontend/, F8). Cárgala SIEMPRE antes de crear, modificar o revisar cualquier cosa en frontend/ (páginas, componentes, tokens y temas, escenas 3D, grafos con React Flow, datos de src/api, tests o Playwright), y al presentar en el portal cifras de detección, alertas, incidentes o ATT&CK.
---

# Zenit, el portal de conciencia cibersituacional (frontend/)

Guía de trabajo. No sustituye a las fuentes: léelas antes de tocar nada.

- `AGENTS.md` (raíz): reglas de autoría y decisiones de arquitectura. **Nunca `git commit` ni `git push`** sin permiso
  expreso de Javier; nada de `Co-Authored-By` ni atribuciones a IA.
- `frontend/README.md`: secciones, parámetros de la URL, datos, cómo probar y limitaciones.
- `~/proyectos/tfg-memoria/BITACORA.md`: decisiones (§2), convenciones (§3) y diario. El portal actual es del 25-12-2026.
- `docs/ROADMAP.md` F8. `graph/model.md` para el grafo y las rutas. `frontend/docs/plan-mejora.md` es historia.

## 1. Qué es

El portal convierte lo que calculan los tres pilares (campañas en Flink, rutas en Neo4j y Datalog, prioridad explicable)
en respuestas para quien vigila la red: qué ha pasado, hasta dónde puede llegar, qué se hace primero y cuánto fiarse.

Lee una **API de solo lectura** (`api/`). El WebSocket no existe. No crees un backend falso ni simules un WebSocket.
Usuarios, JWT y varias organizaciones (F8.2) están fuera de alcance.

**Regla de trabajo de Javier: un rediseño no quita funciones en silencio.** «Menos cargado» significa unir lo repetido y
quitar información que no ayuda. Si una función sobra, se pregunta antes o se deja como opción.

## 2. Secciones y submenús

Cinco secciones en el menú y sus apartados en el submenú centrado de la barra superior
(`componentes/shell/navegacion.ts`, la única lista):

- **Situación**: Resumen `/`, Red `/conciencia`, Mundo `/mapa`.
- **Investigación**: Incidentes `/incidentes`, Alertas `/alertas`, Grafo `/ataque`, Cronología `/cronologia`.
- **Respuesta**: Plan `/respuesta`, Copiloto `/copiloto`.
- **Amenazas**: Matriz ATT&CK `/attack`, Actores `/inteligencia`, Informes `/informes`, Indicadores `/indicadores`.
- **Plataforma**: Flujo de datos `/grafo`, Observabilidad `/observabilidad`, Evaluación `/evaluacion`, Proyecto `/proyecto`.

Las rutas no se cambian: hay enlaces a ellas en la presentación, la memoria y la demo. Una página nueva va en una sección
que ya existe. Antes de diseñar una pantalla, escribe en una frase para qué se usa.

`/demo` va aparte, fuera del marco del portal, con sus estilos en `paginas/demo/`. La comparte con el mando
(`demo/remote/`). Un cambio en el portal no puede alterarla: usa `conciencia/{GrafoOrganizacion,Maqueta3D,modelos3d}`,
`componentes/datos/`, `ui/{button,dialog}`, `shell/Logo`, `tema/` y `paginas/grafo/zoom`.

## 3. Arquitectura

- React 19 + TypeScript estricto + Vite 8 + Tailwind 4 + Radix + TanStack Query + react-router 7 + lucide-react;
  `@xyflow/react` solo en `/ataque`; `three` y `@react-three/fiber` (sin drei) en las escenas. Los gráficos son SVG y HTML
  propios. Sin biblioteca de animación. Una dependencia nueva se consulta con Javier.
- **Capas**, y cada una solo usa las de arriba:
  1. `src/dominio/`: qué significan los datos. Funciones puras, sin React, cada una con sus pruebas.
  2. `src/api/`: los hooks de datos. La API o su copia (`copia.ts`), con el contrato validado (`contrato.ts`).
  3. `src/estado/`: el ataque, el momento y las medidas, en la URL; el triaje y las acciones hechas, en `localStorage`.
  4. `src/componentes/`: el marco, la barra del tiempo, la presentación y las piezas comunes.
  5. `src/copiloto/` y `src/paginas/`.
- Una página es un titular calculado, su lista o su lienzo y un panel. La lógica va en `.ts` y la interfaz en `.tsx`.
- Carga diferida por página (`paginasDiferidas.tsx`) y por escena. La carga inicial no puede traer `tresd`, `flujo`, el
  mapa ni las copias grandes: lo comprueba Playwright.
- Estados comunes: `Cargando.tsx` (esqueletos con la forma de lo que llega), `Aviso.tsx` (error con «Reintentar» y vacío).

## 4. Datos y honestidad

- **La API o la copia, nunca una mezcla.** `apiOCopia` usa la copia solo si la API no está (`ApiNoDisponible`). Un error
  de la petición se enseña. La copia la genera el mismo código (`python -m api.exportar_portal` y
  `api.exportar_evaluacion`) y la trae `npm run sincronizar-datos`; hay una huella por fichero y una prueba que la compara.
- **La procedencia se dice una vez**, en el botón «Datos» de la barra superior (`shell/procedencia.ts`). Lo inventado
  (Helios y el flujo de `/mapa`) y lo asignado (importancia de los equipos y vulnerabilidades) se avisa donde sale.
- **No inventes un dato que falta**: di que no está. Evaluación acaba cada pregunta con lo que falta por medir. Sus cifras
  salen de los ficheros de resultados a través de `api/exportar_evaluacion.py`; ninguna se escribe a mano.
- **Prioridad**: la da la API. Solo se compara entre incidentes con la misma cobertura.
- **Un incidente es una campaña.** Hay 69 y 10 tienen grafo. Los 59 restantes tienen historia y pruebas, sin ruta.
- **Horas**: las del suceso, en UTC. `dominio/texto.ts` da el formato de horas, duraciones, fechas y cifras.
- **Lo que no se puede afirmar**: comparar técnicas no atribuye un ataque a un grupo; que haya reglas para una técnica no
  significa que se fuera a detectar; que un indicador no esté en la lista no significa que sea seguro.
- De los informes de Microsoft solo se enseñan técnicas y el enlace, nunca sus frases (derechos de autor). De cada regla
  de SigmaHQ se muestra quién la escribió (licencia DRL 1.1).
- Técnicas como `T1003.001`; tácticas por su nombre en español (`dominio/cobertura.ts`), no `TAxxxx`. Nombres y tácticas,
  de `attack-catalogo-v19.json`.

## 5. El razonador del navegador

`dominio/razonador.ts` aplica las reglas de `graph/datalog/contencion.dl` para decir qué tiene el atacante, a dónde puede ir
y qué medidas lo cortan. Si cambias unas, cambia las otras y vuelve a generar los casos con `python -m graph.contencion`:
la prueba compara los dos resultados en 2.118 situaciones.

`dominio/plan.ts` recomienda lo mínimo que lo deja sin salida **con lo que se sabía en ese momento**. El simulador deja
probar cualquier medida, pero solo recomienda contener lo que ya está afectado. Se propone, no se ejecuta: un aviso por
pantalla basta.

## 6. Diseño

- Tokens en `estilos/globales.css`, con los dos temas. **Ningún hexadecimal en un componente**; un color nuevo es un token
  en los dos temas y un par más en `contraste.test.ts` (4,5:1 en texto y 3:1 en gráficos).
- Un solo acento, el azul de la Z. Los colores de severidad no se usan para otra cosa. Nada se dice solo con color: va con
  icono, palabra o trazo. **Fundamento**: observado continuo, deducido discontinuo, hipótesis punteado.
- Ningún plano grande es blanco puro. Radios: 8 px en controles y 14 px en paneles.
- Se adapta al ancho del contenido, no al de la ventana: consultas de contenedor y `useAncho`. El menú y el Copiloto
  cambian lo que queda.
- Una tarjeta solo si separa algo. Nada de bandas de color a la izquierda, rótulos en mayúsculas sobre los títulos, puntos
  de adorno, iconos `Sparkles` o `Bot`, ni desenfoques sobre los lienzos.
- Texto visible: frases cortas y normales, sin rayas largas, con un punto medio por línea como mucho. Botones de una a
  tres palabras. Una misma acción se llama igual en todas partes.

### Movimiento

- Una animación explica algo o no va. Interfaz por debajo de 300 ms, con `ease-suave` para lo que entra y `ease-mover` para
  lo que se desplaza. Solo `transform`, `opacity` y `clip-path`. Nunca `transition-all`.
- Lo que se abre con el teclado no se anima. Las listas flotantes crecen desde su botón.
- Todo tiene su versión con movimiento reducido (`estilos/movimiento.test.ts`).
- Lo que ocurre solo no mueve la página: `desplazarDentro` (`lib/desplazar.ts`) en vez de `scrollIntoView`.

## 7. Escenas 3D

- El 3D y el plano pintan **la misma vista**, que calcula una función pura (`red/vista.ts`, `mundo/vista.ts`,
  `inteligencia/vista.ts`). En la escena solo hay dibujo. `useModo` elige: `?vista=`, lo último elegido o 3D en pantallas
  anchas.
- `frameloop="demand"`: se pide un fotograma con `invalidate()` mientras algo cambia. `Vigia` quita sombras y resolución si
  va lento. Sin tarjeta gráfica se empieza en modo ligero; sin WebGL, en plano.
- Colores desde los tokens, leídos al cambiar de tema. Modelos por receta de piezas en `conciencia/modelos3d.tsx`.
- Los rótulos son botones del DOM que coloca `Proyector`. La cámara tiene que acabar su `useFrame` con
  `updateMatrixWorld()`; si no, los rótulos van un fotograma por detrás.
- **Los globos giran solos salvo cuando hay algo que mirar** y esperan 4 s después de moverlos (`tierra/camara.ts`). Es una
  decisión de Javier, igual que la luz uniforme. El botón de giro sirve para pararlos.
- **Descartado por Javier**: maquetas isométricas con ciudad, coches o edificios, y planos de arquitectura.
- Pantalla completa: `usePantallaCompleta` amplía la página entera y quita el marco; el lienzo no se vuelve a montar.

## 8. Grafo de ataque (`/ataque`)

- Es evidencia, no un editor: ni se arrastran nodos ni se crean relaciones. Cada arista sale de un dato y dice su
  fundamento.
- `grafo.ts` lo construye desde el escenario; `disposicion.ts` lo coloca en un carril por equipo. Dos ejes, «En orden» y
  «Tiempo real», con los mismos nodos. La reproducción muestra lo que se sabía en cada paso y la cámara la sigue si se
  quiere.
- React Flow 12 con nodos controlados: atiende `select` y `dimensions` (devuelve `measured`, o el minimapa sale vacío).
  `nodeTypes` fuera del componente.

## 9. Copiloto, avisos y presentación

- **Copiloto** (`src/copiloto/`, `docs/copiloto-rag.md`): reglas, no un modelo. No ejecuta nada; toda afirmación lleva cita
  (`verificarFragmento`); una conversación, un ataque; nunca un modelo de lenguaje desde el navegador. El panel solo
  empuja el contenido si le deja sitio.
- **Avisos** (`senales.ts`): umbrales declarados en `UMBRALES`. Avisan, no alertan ni cambian prioridades.
- **Presentación** (`componentes/presentacion/`): cada paso es una página con su ruta y resalta algo por su `aria-label`. Si
  cambias un nombre accesible, mira `guion.ts`. Las cifras del guion se comprueban contra los datos.

## 10. Seguridad

La telemetría la escribe el atacante: siempre como texto de React, sin `dangerouslySetInnerHTML`, y escapada en el Markdown
que se copia. Parámetros de la URL contra listas cerradas o formato. `localStorage` en try/catch. Ningún secreto en
`VITE_*`. Enlaces externos con `rel="noopener noreferrer"`. Indicadores desactivados al mostrarlos. El script en línea de
`index.html` entra en la CSP por su huella (`scripts/csp-caddy.mjs`).

## 11. Accesibilidad

Teclado completo, foco visible y devuelto a su sitio al cerrar, `aria-label` explícito en los botones con varias piezas de
texto, `role="status"` en lo que cambia, enlace «Saltar al contenido» y movimiento reducido. Se usa desde 390 px.

## 12. Antes de dar algo por terminado

```bash
npm test -- --run && npm run lint && npm run build && npm run e2e
E2E_API=1 npm run e2e      # con la API levantada
```

- Mira las capturas de `capturas/` en los dos temas y los tres anchos. Si tocas algo que usa `/demo`, compárala antes y
  después.
- Vitest corre sin WebGL ni medidas: allí se prueba la versión estrecha y plana. El 3D se prueba con Playwright, que espera
  al lienzo hasta 20 s y va con movimiento reducido salvo que la prueba lo cambie.
- Cierra cualquier `vite preview` anterior en el puerto 4173: Playwright lo reutiliza, con la API que tuviera.
- Un fallo visual se arregla con su prueba (que nada desborde, que las horas no se pisen, que un nodo no quede fuera).
- No hay Prettier: el formato se cuida a mano. ESLint incluye las reglas del compilador de React.

## 13. Otras skills

Si una skill de diseño choca con lo de aquí, manda lo de aquí y se dice en la entrega. **design-taste-frontend** está pensada
para páginas de presentación: sirven sus reglas de copia, contraste y movimiento, no las de portada. **animate** y
**review-animations** para el movimiento. **dataviz** antes de un gráfico. **react-flow** está escrita para Next.js y bun: aquí
es npm, `React.lazy` y sin edición.
