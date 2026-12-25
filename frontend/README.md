# Zenit, el portal web (F8)

Portal de la plataforma de conciencia cibersituacional. Contesta a cuatro preguntas: qué ha pasado, hasta dónde puede
llegar el atacante, qué se hace primero y cuánto se puede confiar en la respuesta.

Todas las pantallas leen la API (`api/`, FastAPI de solo lectura). Si no responde, el portal usa la copia de los mismos
datos que viaja con él (`src/api/datos/`) y lo dice en la barra superior. Los datos inventados son dos, y cada uno se
avisa donde sale: la empresa Helios Farmacéutica y el flujo de alertas del mapa del mundo.

Las convenciones para trabajar aquí están en la skill del proyecto
([SKILL.md](../.claude/skills/cybersecurity-dashboard/SKILL.md)). La historia del portal de octubre se conserva en
[docs/plan-mejora.md](docs/plan-mejora.md).

## Secciones

El menú tiene cinco secciones. Dentro de cada una, el submenú de la barra superior cambia de apartado sin salir de ella.
Un apartado es una página con su ruta: se puede enlazar y los botones del navegador funcionan. La lista única está en
[navegacion.ts](src/componentes/shell/navegacion.ts).

| Sección | Apartado | Ruta | Para qué sirve |
|---|---|---|---|
| **Situación** | Resumen | `/` | Qué ha tomado el atacante, qué lo pararía y por dónde empezar. Las alertas por minuto, por táctica y equipo, y las cifras de todas las capturas |
| | Red | `/conciencia` | La red en 3D o en plano: cómo avanza el ataque, hasta dónde puede llegar y qué medidas lo cortan. Con APT29 o con Helios |
| | Mundo | `/mapa` | Un globo o un mapa con el flujo de alertas (inventado) y con por dónde entra y sale un ataque de Helios |
| **Investigación** | Incidentes | `/incidentes` | Los 69 incidentes por prioridad. De cada uno: qué pasó, indicios, qué suma cada factor y hasta dónde llega |
| | Alertas | `/alertas` | Las alertas de cada captura, agrupadas por regla y equipo, con las que no están en ningún incidente |
| | Grafo | `/ataque` | Equipos, cuentas, procesos e incidentes con sus relaciones: observadas, deducidas e hipótesis. Se reproduce paso a paso |
| | Cronología | `/cronologia` | Las alertas en orden, un carril por equipo, con los incidentes y los saltos encima |
| **Respuesta** | Plan | `/respuesta` | Qué hacer, por fase (NIST SP 800-61), con la prueba que lo justifica y lo que cuesta. Propone; no ejecuta |
| | Copiloto | `/copiloto` | Preguntas sobre los datos. Cada afirmación lleva su cita. También se abre como panel en cualquier página (Ctrl+I) |
| **Amenazas** | Matriz ATT&CK | `/attack` | Qué técnicas se han visto, cuáles tienen regla y cuáles son un hueco. Se descarga como capa de Navigator |
| | Actores | `/inteligencia` | A qué grupos conocidos se parece lo visto y qué convendría buscar. Es una rueda de técnicas, en 3D o en plano |
| | Informes | `/informes` | Qué técnicas cuenta cada informe público y si aquí hay reglas para ellas |
| | Indicadores | `/indicadores` | Comprobar una dirección, un dominio, una URL o un hash, y cuánto valen los guardados según pasa el tiempo |
| **Plataforma** | Flujo de datos | `/grafo` | Las piezas del sistema y lo que pasa por cada una al reproducir un ataque |
| | Observabilidad | `/observabilidad` | Los cuadros de Grafana, contados: salud, detección, calidad y conexiones |
| | Evaluación | `/evaluacion` | Seis preguntas y lo que se ha medido para contestarlas, con lo que falta |
| | Proyecto | `/proyecto` | Qué está hecho, qué queda y para cuándo, y de quién son los datos |

`/demo` va aparte: es la pantalla de la demostración y no usa el menú del portal (ver
[docs/demo](../docs/demo/README.md)).

### Qué se conserva al cambiar de página

- **El ataque y el momento** van en la URL y pasan de una página a otra: `?caso=dia2|dia1|helios` y `?t=HH:MM:SS`. El
  selector está arriba a la derecha. Por defecto, el segundo día de APT29.
- **La selección y los filtros** también van en la URL (`?id=`, `?sel=`, `?buscar=`, `?ver=`, `?medidas=`…). Todo se
  valida al leerlo contra una lista cerrada o un formato; lo que no vale se ignora.
- **El triaje** (es un ataque, no lo es, con nota) y las acciones marcadas del plan se guardan solo en este navegador.
- **Ctrl/Cmd + K** busca secciones, equipos, incidentes, grupos y técnicas, sin tildes. Si no encuentra nada, ofrece
  preguntárselo al Copiloto.

## Puesta en marcha

```bash
cd frontend
npm ci           # dependencias exactas del package-lock.json
npm run dev      # http://localhost:5173
```

No hace falta levantar nada más. Para verlo con la API, desde la raíz del repositorio y con ClickHouse y Neo4j en marcha:

```bash
.venv/bin/python -m uvicorn api.main:app --port 8000
```

Vite reenvía `/api` a ese puerto. Para usar otra: `TFG_API=http://127.0.0.1:8001 npm run dev`.

```bash
npm test -- --run          # Vitest y Testing Library
npm run lint               # ESLint
npm run build              # tipos y compilación, en dist/
npm run e2e                # Playwright contra vite preview (compilar antes)
npm run sincronizar-datos  # vuelve a copiar a src/api/datos/ los resultados del repositorio
npm run build:demo         # la pantalla de la demostración, en data/demo/portal
```

**Playwright** ([portal.spec.ts](e2e/portal.spec.ts) y [mundo.spec.ts](e2e/mundo.spec.ts)) recorre el portal a 1280, 1440
y 1920 px: menú y submenús, temas, búsqueda, cada página con sus filtros y su selección, la reproducción de los ataques,
las medidas, el simulador, el Copiloto y la presentación. Falla si hay un error en la consola, si algo desborda o si una
página descarga código que no usa. Deja capturas de todas las páginas en los dos temas en `capturas/`, que git ignora.

Por defecto corre **sin la API**, para probar la copia. Con ella:

```bash
E2E_API=1 TFG_API=http://127.0.0.1:8000 npm run e2e
```

`@playwright/test` va fijado a la 1.63.0 porque usa el Chromium que ya está descargado. En otro equipo:
`npx playwright install chromium`.

### En Docker

La imagen compila el portal con Node y lo sirve con Caddy. En la final solo están los ficheros estáticos.

```bash
cd infra
docker compose --profile portal up -d --build   # http://localhost:8090
docker compose --profile portal down
```

- `frontend/Dockerfile`, en dos etapas: `node:22.23.2-alpine` compila y `caddy:2.10.2-alpine` sirve.
- El contenedor corre sin privilegios (UID 10001), con el sistema de ficheros de solo lectura, `cap_drop: [ALL]` y
  `no-new-privileges`. Solo escucha en `127.0.0.1:8090`.
- `frontend/Caddyfile`: las rutas del portal se resuelven a `index.html`. Los ficheros de `/assets` llevan huella en el
  nombre y se guardan un año; `index.html` se revalida siempre.
- Cabeceras: CSP sin `unsafe-inline` para scripts, `X-Frame-Options`, `nosniff`, `Referrer-Policy` y
  `Permissions-Policy`. El script del tema entra en la CSP por su SHA-256, que
  [csp-caddy.mjs](scripts/csp-caddy.mjs) calcula en cada compilación.
- La API todavía no tiene contenedor, así que aquí se ve la copia. Cuando lo tenga, el bloque `/api` del `Caddyfile` ya
  está escrito y comentado.

## Stack

React 19, TypeScript estricto, Vite 8 (rolldown), Tailwind 4, Radix (con los componentes de shadcn/ui que se usan),
TanStack Query, react-router 7, lucide-react y `@fontsource/inter`.

| Dependencia | Para qué |
|---|---|
| `three` 0.186.1 y `@react-three/fiber` 9.8.2 | La red, el globo y la rueda en 3D, y la maqueta de `/demo`. Sin drei: los controles salen de `three/addons` y los rótulos son elementos del DOM |
| `@xyflow/react` | Solo el grafo de ataque: zoom, minimapa, teclado y nodos dentro de su equipo |
| `d3-geo` | Proyecciones y rutas geodésicas del mapa del mundo |
| `world-atlas` y `topojson-client` | De desarrollo. Generan la cartografía (`npm run generar-mapamundi`), de Natural Earth (dominio público) |

Los gráficos son SVG y HTML propios; Recharts se quitó en diciembre. No hay biblioteca de animación: basta con CSS y, en
las escenas, `useFrame`.

## Diseño

La idea es que cada pantalla conteste primero con una frase y luego enseñe las pruebas. El titular sale de los datos:
cambia con el ataque, con el momento y con las medidas elegidas.

- **Cinco secciones y un submenú.** Lo que antes eran quince entradas de menú son diecisiete apartados agrupados por lo
  que se está haciendo. Ninguna función se ha quitado.
- **Lista y ficha.** Las páginas de investigación tienen siempre algo elegido, con el detalle al lado. En una pantalla
  estrecha la ficha sustituye a la lista.
- **Lienzo y panel.** Red, Mundo, Actores, Grafo y Flujo de datos ocupan la ventana entera, con el panel a la derecha y la
  barra del tiempo debajo. Las que tienen 3D ofrecen también el plano, que es el que se ve sin WebGL.
- **La procedencia, en un sitio.** El botón «Datos» de la barra superior dice de dónde sale lo que se ve, de cuándo es y
  qué límites tiene. Cambia de aspecto si se está viendo la copia o un ejemplo.

### Color y tipografía

Todo sale de los tokens de [globales.css](src/estilos/globales.css). El tema oscuro (`.dark` en `<html>`) redefine los
mismos tokens y ningún componente cambia de clases. No hay colores fijos en los componentes.

- **Un solo acento**, el azul de la Z de Zenit: `#3457eb` en claro y `#88a4ff` en oscuro.
- **Fondos fríos** de poca luminancia: `#edf1f6` con tarjetas `#fbfcfe`, y `#0e131a` con tarjetas `#161d27`. Ningún plano
  grande es blanco puro ni negro puro.
- **Severidad**: cinco niveles con su color de texto y su relleno, siempre con icono y palabra. Nunca solo color.
- **Fundamento**: observado (continuo), deducido (discontinuo) e hipótesis (punteado).
- Radios de 8 px en controles y 14 px en paneles. Inter para el texto y la monoespaciada del sistema para órdenes, rutas
  y hashes.

El contraste está medido: [contraste.test.ts](src/estilos/contraste.test.ts) lee los tokens de los dos temas y exige
4,5:1 en texto y 3:1 en gráficos para cada par que se usa.

La preferencia se guarda en `localStorage` (`tfg-tema`). Un script en línea en `index.html` la aplica antes del primer
pintado, así que no parpadea.

### La marca

La Z de Zenit es una silueta plana con dos esquinas redondeadas y un corte central en forma de rayo. Se reconoce a 16 px.
[Logo.tsx](src/componentes/shell/Logo.tsx) sigue el tema del portal y de la demo, y el [icono](public/favicon.svg), la
preferencia del navegador; el icono también lo usa el mando. Al cambiar la silueta hay que mantener idéntico el trazado en
los dos ficheros.

Se consultaron las guías de [Linear](https://linear.app/brand) para el uso del símbolo en espacios pequeños, de
[Vercel](https://vercel.com/geist/brands) para separar símbolo y nombre y de
[Stripe](https://stripe.com/newsroom/information) para la adaptación al fondo. El trazado es propio. La
[marca de octubre](docs/marca/logo-original.png) se conserva como referencia histórica.

### Movimiento

Se mueve lo que cuenta algo: el atacante que salta de un equipo a otro, una medida que corta un camino, una lista que se
reordena, la página que entra por el lado del apartado elegido.

- Solo se animan `transform`, `opacity` y `clip-path`. Las respuestas de la interfaz duran menos de 300 ms.
- Lo que se abre con el teclado, como la búsqueda, aparece sin animación.
- Los globos giran solos salvo cuando hay algo que mirar, y esperan 4 s después de moverlos a mano. La red gira solo si se
  pide.
- Con «reducir movimiento» en el sistema no hay vuelos ni giros: los cambios son inmediatos
  ([movimiento.test.ts](src/estilos/movimiento.test.ts)).

## Datos

`src/api/` es la única puerta. Cada fichero tiene su hook de TanStack Query y valida la respuesta contra su contrato
([contrato.ts](src/api/contrato.ts)).

- **API o copia** ([copia.ts](src/api/copia.ts)). Si la API no contesta, da un error de servidor o lo que hay detrás no es
  la API, se usa la copia. Una petición que la API rechaza se enseña como error: no se tapa.
- **La copia** la generan `python -m api.exportar_portal` y `python -m api.exportar_evaluacion` en
  [eval/portal](../eval/portal/README.md), con el mismo código que la API. `npm run sincronizar-datos` la trae a
  `src/api/datos/` y anota en `procedencia.json` el origen, el SHA-256 y la fecha. Una prueba comprueba las huellas: no se
  edita a mano.
- **Lo que no está medido se dice.** Evaluación termina cada pregunta con lo que falta por medir.
- Las horas son las del suceso, en UTC. La prioridad la calcula la API y solo se compara entre incidentes con la misma
  cobertura.

### Lo que se calcula en el navegador

[razonador.ts](src/dominio/razonador.ts) dice qué tiene el atacante en un momento, a dónde puede ir y qué medidas lo
cortan. Son las mismas reglas que [contencion.dl](../graph/datalog/contencion.dl), escritas en TypeScript para que mover
el tiempo o probar una medida responda al instante. Una prueba compara los dos resultados en los 2.118 casos que resuelve
Soufflé.

Con eso, [plan.ts](src/dominio/plan.ts) busca el conjunto más pequeño de medidas que deja al atacante sin salida y
calcula a quién corta de lo que se ha visto funcionar en la red. Solo usa lo que ya se sabía en el momento elegido.

Límites: no contempla una entrada nueva desde fuera por otro equipo, supone que las medidas se aplican enteras y a la vez,
y las vulnerabilidades de los equipos son asignadas para el proyecto, no salen de los datos.

## Las vistas en 3D

| Vista | Qué se ve | Código |
|---|---|---|
| Red | Cada zona en su plataforma y cada equipo como lo que es. Las columnas son sus alertas; los arcos, los saltos del atacante; los puntos, a dónde podría ir. Un equipo aislado queda dentro de una urna | `paginas/red/escena/` |
| Mundo | El globo con las trazas de las alertas o con el recorrido de un ataque | `paginas/mundo/escena/`, `componentes/tierra/` |
| Actores | Las 222 técnicas de ATT&CK en una rueda por tácticas. Las vistas se levantan, y se marcan las que usa el grupo elegido | `paginas/inteligencia/escena/` |

- El 3D y el plano dibujan **la misma vista**: la calcula una función pura con sus pruebas (`vista.ts`, `rueda.ts`), y los
  componentes solo pintan.
- El lienzo solo se redibuja cuando algo cambia. Si los fotogramas pasan de 50 ms, baja la resolución y quita las sombras.
- Sin WebGL se ve el plano y el 3D no se ofrece. Si no hay tarjeta gráfica, el 3D empieza ya en modo ligero.
- Los rótulos son botones del DOM, así que el teclado y los lectores de pantalla llegan a todos los equipos.

El simulador de **Helios Farmacéutica** es una empresa inventada con un ataque de dos minutos hasta la planta de
producción. Las medidas que se aplican cambian el resto de la simulación. Su lógica está en `paginas/conciencia/`, que
comparte con `/demo`.

## El Copiloto

Contesta con reglas, no con un modelo de lenguaje: entiende la pregunta, calcula la respuesta con los mismos datos que las
páginas y pone una cita en cada afirmación. Lo que no puede citar no lo dice. No ejecuta acciones: enlaza con el plan.

«Conviene vigilar» son avisos con un umbral escrito en [senales.ts](src/copiloto/senales.ts). No son alertas ni cambian
prioridades, y se pueden descartar.

| Aviso | Cuándo sale | Ejemplo en los datos |
|---|---|---|
| Cambios antes del salto | 2 alertas de la táctica Impact o más en un equipo, 5 min antes del primer salto hacia él | NASHUA, 9 min 46 s antes de la conexión desde SCRANTON |
| Muchas alertas sueltas | 20 alertas sin técnica o más en un equipo en 5 min | 286 en SCRANTON en ocho segundos |
| Un robo a medias | Un incidente de credenciales con una sola etapa | UTICA, de 08:15:17 a 08:17:33 |
| Un equipo sin registros | Un destino que se ve en las conexiones y no manda telemetría | 10.0.1.10 |

[docs/copiloto-rag.md](docs/copiloto-rag.md) fija cómo sería una versión con modelo de lenguaje en el servidor. No está
construida.

## Presentación

Un recorrido de ocho pasos para contar el proyecto con el propio portal. Se inicia desde **Ctrl/Cmd + K** («Iniciar
presentación») o con `?presentacion=1`; el número es el paso. Las flechas cambian de paso y Esc sale. No bloquea la página:
se puede reproducir un ataque o elegir otra cosa mientras tanto.

Las cifras del guion ([guion.ts](src/componentes/presentacion/guion.ts)) se comprueban contra los datos en su prueba.

## Seguridad

La telemetría la escribe el atacante. Procesos, órdenes, cuentas y títulos de regla se pintan siempre como texto de React,
sin `dangerouslySetInnerHTML`, y se escapan en el Markdown que se copia. Los indicadores se enseñan desactivados
(`203[.]0[.]113[.]5`) y solo se consultan en la base propia. `localStorage` va siempre en `try/catch`, los enlaces
externos llevan `rel="noopener noreferrer"` y no hay secretos en variables `VITE_*`.

## Rendimiento

Cada página, cada fichero de datos y cada biblioteca grande van en su propio fichero y se descargan cuando hacen falta.

| Fichero | Tamaño | Con gzip | Quién lo descarga |
|---|---:|---:|---|
| `react` | 317 kB | 100 kB | Todas |
| `index` | 140 kB | 51 kB | Todas |
| `tresd` (three.js) | 936 kB | 247 kB | Las vistas en 3D |
| `filas-alertas` | 748 kB | 92 kB | Alertas, solo sin la API |
| `evidencias` | 434 kB | 62 kB | Incidentes y lo que enseña pruebas, solo sin la API |

Playwright comprueba que una página sin gráficos descarga menos de 800 kB de JavaScript sin comprimir y nada de 3D, del
grafo ni del mapa.

## Estructura

```
frontend/
├── e2e/                  recorridos de Playwright
├── scripts/              sincronización de datos, cartografía, CSP y compilación de la demo
├── docs/                 copiloto-rag.md, plan-mejora.md (historia), marca/
└── src/
    ├── api/              los hooks de datos, la API o la copia, y datos/
    ├── dominio/          lo que significan los datos: razonador, plan, respuesta, cobertura, amenazas. Sin React
    ├── estado/           el ataque, el momento y las medidas de la URL; el triaje guardado
    ├── componentes/      el marco (shell/), la barra del tiempo, la presentación y las piezas comunes
    ├── copiloto/         preguntas, respuestas con citas y avisos
    ├── paginas/          una carpeta por apartado, y conciencia/ y demo/
    ├── estilos/          tokens y animaciones, con sus pruebas
    └── pruebas/          configuración de Vitest y datos para las pruebas
```

## Limitaciones

- El grafo, la cronología, la red y el plan necesitan un ataque con mapa de la red: los dos días de APT29. Los otros 59
  incidentes tienen su historia y sus pruebas, sin ruta.
- No hay alertas en vivo: el WebSocket de F6.3 no existe. El tiempo se reproduce sobre datos guardados.
- No hay usuarios ni organizaciones separadas (F8.2). El triaje no se comparte entre navegadores.
- El mapa del mundo no usa telemetría: las capturas solo tienen direcciones privadas y unas pocas públicas sin
  localización. Hacerlo real pide una base GeoIP local en el servidor.
- En la rueda y en la red, las piezas del lienzo no se enfocan una a una con el teclado; se llega a ellas por sus rótulos,
  la lista o el plano.
