# Plan del trabajo extra

*26-12-2026. Propuesto; cada paso se aprueba antes de empezarlo.* Sustituye al orden de extras del
[ROADMAP](ROADMAP.md) §5. El detalle de cada fase sigue en FA, FB, FC, Demo Lab y F9.1.

**Pregunta que responde el conjunto:** ¿qué cambia de verdad la detección, y merece entrar en el núcleo o solo
acompañarlo?

## Punto de partida

La v2 queda como versión de referencia y no se toca. Sus puntos flojos, medidos:

| Punto flojo | Medida | Qué se prueba |
|---|---|---|
| Reglas que faltan | 36 de 51 acciones de APT29 llegan normalizadas y nada salta | E1, E3 |
| Pocas acciones acaban en campaña | APT3: 0 de 68 con v2, 13 de 68 con v3 | E1 |
| Reconocer un inventario de un ataque | La v3 abre 105 campañas falsas en la línea base del laboratorio | E1, E3 |
| Velocidad del detector | 178 registros/s con un proceso, 836 con seis | E1, E5 |
| Solo Windows | Red a medias y nada de Linux ni macOS | E2, E4 |
| Orden de los incidentes | Ventaja no concluyente con 69 campañas | E3 |

**Dónde están las 36 acciones perdidas**, según el registro que las prueba:

| Registro | Acciones | Situación |
|---|---:|---|
| Creación de fichero (Sysmon 11) | 10 | Hay reglas, ninguna encaja |
| Módulos de PowerShell (4103) | 9 | **El detector no carga las 208 reglas de PowerShell del repositorio** |
| Creación de proceso (Sysmon 1) | 6 | Hay reglas, ninguna encaja |
| Conexión de red (Sysmon 3) | 6 | Hay reglas, ninguna encaja |
| Borrado de fichero (Sysmon 23) | 3 | No se carga la carpeta `file_delete` (12 reglas) |
| Otros (Sysmon 2, Security 4624) | 2 | |

Por eso el plan empieza por las reglas y no por los modelos: es lo más barato y donde más se pierde.

## Reglas comunes

- **Cuatro usos de los datos, sin mezclar.** Desarrollo: APT29, los 110 conjuntos de F3 y APT3 (ya visto). Ruido:
  COMISET y la línea base propia. Validación: la que fije cada bloque. Catálogo en [datos-en-disco.md](datos-en-disco.md). **Reserva: capturas que nadie ha abierto.**
- **Ya no queda reserva de Windows.** APT3 y Splunk se gastaron en F7. Hay que conseguir otra antes de E1 (paso E0.2).
- **Protocolo antes de medir**, con una métrica principal, la línea base y el criterio. Un resultado negativo se escribe igual.
- **Un bloque, una rama, un anexo.** El cuerpo de la memoria solo lo cita.
- **El núcleo funciona sin red y sin ninguna API.**

### Cuándo entra algo en el núcleo

| Destino | Condición |
|---|---|
| **Núcleo (v4)** | Cumple las cinco: alerta más acciones en la reserva, con el intervalo de la diferencia por encima de cero · como mucho 1 alerta por equipo y hora en COMISET (hoy 0,95) y ninguna campaña · no pierde campañas correctas de la v2 · no empeora la latencia p95 · se explica con reglas o hechos y se repite igual sin API |
| **Complemento** | Mejora algo medible, pero depende de un modelo o de una API. Se puede apagar y nunca borra una alerta |
| **Descartado** | El resto. Se cuenta en su anexo |

## Bloques

### E0 · Base común

- [ ] **E0.1** Etiquetar la v2 en los dos repositorios y crear un marcador que compare cualquier candidato con ella: acciones
  alertadas, campañas, ruido y velocidad, en una orden.
- [x] **E0.2** Reserva de Windows (26-12-2026). 120 capturas de Splunk Attack Data sorteadas por metadatos: 118 están en el disco
  externo, con su SHA-256 comprobado y sin abrir. El antivirus bloqueó las otras dos ([criterios y resultado](reserva-windows.md)). Para campañas completas haría falta una sesión nueva
  en el laboratorio propio.
- [x] **E0.3** Espacio (26-12-2026). Los datos en bruto están en el disco externo, con las 2.387 huellas SHA-256 comprobadas y enlaces en
  `data/`: [dónde está cada cosa](datos-en-disco.md). Falta compactar el disco virtual de WSL para que `C:` recupere el sitio.

- [ ] **E0.4 COMISET REAL entero** *(propuesto el 26-12-2026)*. Ya está en el disco: 202,3 millones de registros y 1.792 horas de equipo, de
  las que solo se han usado 110, y recortadas a 20.000 registros. Una pasada para comprobar duplicados, quitar el equipo con Atomic Red Team
  y partirlo por fecha, antes de probar ningún cambio:

  | Parte | Fechas de 2022 | Horas de equipo | Registros | Uso |
  |---|---|---:|---:|---|
  | Ajuste | 27-06 a 07-07 | 1.269 | 102,1 M | Quitar falsas alarmas y aprender qué es normal en cada equipo |
  | Comprobación | 08-07 a 20-07 | 487 sin ver, de 519 | 100,0 M | Medir el ruido de lo que salga. No se ajusta con ella |

  - **Mejora la detección de forma indirecta.** Es actividad normal: no contiene los ataques que se pierden y no puede subir por sí sola las
    15 de 51 acciones de APT29. Permite cargar más reglas sin llenar de ruido (E1.2–E1.4), saber qué comando es raro en cada equipo (E1.5) y
    dar ejemplos normales a los modelos (E3).
  - **Afina la medida del ruido.** Con cero campañas en esas 487 horas, la cota superior bajaría de 0,06 a menos de 0,01 por equipo y hora.
  - **Coste.** A 836 registros/s, pasarlo entero son unas 67 horas. Sin los accesos entre procesos quedan unos 6 millones de registros y dos
    horas. Se empieza por ahí, y el resto espera al motor rápido (E1.6).

### E1 · Detección en Windows

**Pregunta:** ¿cuánto se recupera solo con mejores reglas?

- [ ] **E1.1 Filtro por registro** de la v3. Ya medido: quita 1.647 alertas y no toca ninguna campaña.
- [ ] **E1.2 Reglas que ya existen y no se cargan.** Traducir a OCSF los campos de PowerShell y de borrado de ficheros. Medir
  recuperadas y ruido: PowerShell es el registro más ruidoso (64.627 eventos 4103 en los dos días de APT29). Corregir de paso
  `coverage_matrix.py`, que cuenta esas reglas como si se ejecutaran.
- [ ] **E1.3 Mapeadores que faltan:** 7045 (instalación de servicio) y Sysmon 19, 20 y 21 (WMI).
- [ ] **E1.4 Reglas nuevas.** A mano y propuestas por un modelo, comparadas entre sí. Al modelo se le da la descripción de la
  técnica, nunca la captura. Toda regla pasa por COMISET antes de contar.
- [ ] **E1.5 Descubrimiento por rareza (P4).** Solo cuenta si es raro para ese equipo o ese proceso padre. Se mide contra las 105
  campañas falsas de la v3.
- [ ] **E1.6 Motor de reglas más rápido.** Probar RSigma (código abierto, Rust) frente al evaluador propio. **Condición: las mismas
  alertas, una a una.** Sus autores publican un millón de eventos por segundo, pero con 100 reglas y en otro equipo: aquí son 2.093.

### E2 · Linux

**Pregunta:** ¿los patrones por técnica sirven en otro sistema sin tocarlos?

- [ ] **E2.1** Mapeador de `auditd` y de autenticación (sshd, sudo). Las 210 reglas Sigma de Linux.
- [ ] **E2.2** Desarrollo con CAM-LDS escenario 1: explotación web, sudo y clave SSH.
- [ ] **E2.3** P3 sin cambios y variante de P1 para `/etc/shadow`.
- [ ] **E2.4** Reserva: CAM-LDS escenario 3 y las cuatro capturas de AttackMate. Ruido: AIT `russellmitchell`.

Todo está ya descargado.

### E3 · Detección mixta: modelo rápido y agente

**Pregunta:** ¿un modelo de baja latencia ve lo que las reglas no ven, o solo ordena mejor?

**Cambio aprobado por Javier el 26-12-2026.** FB.1 fijaba «solo sobre alertas, nunca sobre eventos». Así el modelo no puede recuperar
ninguna de las 36 acciones perdidas, porque nunca fueron alerta. Se añade una segunda entrada: **resúmenes de proceso**, un
texto por proceso con quién lo lanzó, su orden, sus ficheros, sus conexiones y su PowerShell. Son unos 1.030 en los dos días de
APT29, frente a 780.308 eventos. A 0,2 s por petición serían unos 3,5 minutos en serie. **Sigue sin poder abrir una campaña sola.**

| Vía | Entrada | Qué aporta | Qué no puede hacer |
|---|---|---|---|
| A · Clasificar | Alertas y campañas | Un factor más en la prioridad | Borrar ni ocultar |
| B · Sospechar | Resúmenes de proceso sin alerta | Una señal débil, rotulada como del modelo | Abrir campaña sola: hace falta una regla o un hecho del grafo |
| C · Investigar | Incidentes dudosos | Un informe con citas a eventos | Cambiar datos |

**Qué modelos se prueban.** Primero los abiertos, en el equipo: no cuestan, repiten la respuesta y no envían datos fuera. Jev queda como
referencia de pago. No tiene nivel gratuito: ni su web lo ofrece ni entra en el crédito gratuito de Vercel AI Gateway. Cuesta 0,042
dólares por millón de tokens de entrada, así que los 1.030 resúmenes, a unos 1.000 tokens cada uno, serían unos 4 céntimos.

| Modelo | Licencia | En la GPU de 8 GB | Medida publicada por sus autores | Papel |
|---|---|---|---|---|
| [Laya](https://github.com/NandhaKishorM/laya) | Apache-2.0 | Sí: 421 M de parámetros, 39,5 ms en una T4 | 73,7 % frente a 74,7 % de Jev 1.14, tras aprender de 1.200 ejemplos y con el lector de 4B | **Primero.** Sabe abstenerse y se ajusta con pocos ejemplos |
| [Rizzo Flow 4B](https://github.com/Rizzo-AI-Academy/rizzo-flow) | Apache-2.0 | Sí: 5,6 GiB | 64,8 % frente a 72,7 % de Jev 1.13 | **Segundo.** Misma interfaz que Jev. Hay que calibrarlo |
| [Kev 0.8B](https://github.com/jaredpalmer/kev) | Apache-2.0 | Sí: 4 GB | Índice 23,3 frente a 54,0 de Jev | Barato para afinar; flojo sin afinar |
| Kev 4B | Apache-2.0 | Sin comprobar: sus autores citan una L40S | Índice 38,0 | Solo si cabe |
| [Jev 1.16](https://docs.typesafe.ai/models) | Servicio de pago | No aplica | — | Referencia |

Las medidas no son comparables entre filas, porque usan pruebas distintas, y ninguna es de seguridad. Instructor y Outlines no entran:
dan forma a la respuesta de un modelo, pero no deciden. Rizzo Flow y Kev imitan la petición `/v1/systemone` de Jev, así que cambiar de
modelo es cambiar una dirección.

- [ ] **E3.1** Protocolo y punto de acceso único en el servidor, con proveedor intercambiable y respuestas guardadas.
- [ ] **E3.2 Vía A.** Reglas solas, variedad (F6), SecureBERT 2.0 afinado, Laya, Rizzo Flow y Jev. Con AIT Alert Data Set,
  dejando fuera un escenario cada vez.
- [ ] **E3.3 Vía B.** Los mismos modelos sobre los resúmenes. Se decide en capturas recientes (CAM-LDS, AttackMate, laboratorio):
  APT29 y APT3 son públicos desde hace años y un modelo puede conocerlos de su entrenamiento.
- [ ] **E3.4 Afinado.** Un modelo abierto pequeño con LoRA, que quepa en los 8 GB de la GPU. Solo si E3.3 demuestra que hay señal y
  hay ejemplos suficientes. Hoy son unos pocos cientos de acciones: es fácil que memorice.
- [ ] **E3.5 Vía C.** El agente frente a **una sola llamada** al mismo modelo. Si no la supera, sobra.
- [ ] **E3.6 Manipulación.** Instrucciones escondidas en órdenes y nombres de fichero. Contar cuántas veces rebajan un incidente.

Se mide calidad con intervalo, latencia p50 y p95, coste y si repite la respuesta.

### E4 · Más ataques y sistemas

- [ ] **E4.1 Denegación de servicio.** Orion 2026, con el reparto ya fijado en FA.5: calibrar con los días 2 y 3, evaluar con 4 y 5,
  falsas alarmas en el 1. Un detector por ventanas en Flink, no un patrón de secuencia.
- [ ] **E4.2 Preparación de ransomware.** Borrado de copias (T1490) y cifrado (T1486) con las capturas de Splunk. Son dos señales de
  equipos distintos: no se presentan como una campaña.
- [ ] **E4.3 macOS, solo piloto.** En disco hay una captura de 2 KB (T1553.001), y con eso no se puede medir nada. Hay un conjunto
  público de Elastic con licencia GPL y sin cambios desde 2021: revisar contenido y licencia antes de descargarlo. **Si no da
  para más, se dice que macOS es una prueba de formato.**
- [ ] **E4.4 Nube, opcional.** GoldenSAML (Azure AD y Microsoft 365), ya en disco.

### E5 · Kubernetes y organizaciones grandes

**Pregunta:** ¿cuántos equipos aguanta, qué lo frena y qué cuesta doblar?

**Cuánto es «grande».** En COMISET cada equipo activo emite de media 31 registros por segundo, y en la muestra usada el 97 % son accesos
entre procesos (Sysmon 10). A ese ritmo, los 836 registros/s de hoy cubren **unos 27 equipos**. En la hora más cargada, 13 equipos sumaron
1.548 registros/s: el sistema actual no llegaría.

*Corregido el 26-12-2026:* antes decía 9 registros/s y 90 equipos. Salía de la muestra, que recorta las horas con más actividad.

| Perfil | Equipos | Registros/s, configuración de COMISET |
|---|---:|---:|
| Pequeña | 50 | 1.600 |
| Mediana | 500 | 16.000 |
| Grande | 5.000 | 157.000 |

- [ ] **E5.1 Despliegue** con `kind` y un chart de Helm: Redpanda, normalizador, detector, Flink, ClickHouse, Neo4j, API y portal.
  Fuera quedan OpenCTI y MLflow. Dagster pasa a tarea programada.
- [ ] **E5.2 Generador de carga.** Primero, los 13 equipos de COMISET a la vez y a su ritmo real, con sus picos, y después más deprisa. Para
  llegar a más equipos, copias con otros nombres y desfases con semilla.
  Mide capacidad, no calidad de detección, y así se rotula.
- [ ] **E5.3 Escalar por cola** con KEDA. El número de detectores útiles no pasa del de particiones: hoy 6. Probar 6, 12 y 24.
- [ ] **E5.4 Pruebas:** rampa hasta que la cola crezca, pico, una hora sostenida, y matar un detector, un nodo y el bus.
- [ ] **E5.5 Reducir en origen.** Quedarse solo con los accesos a LSASS y comprobar que no se pierde ninguna campaña.

**Criterio de cada prueba:** APT29 escondido en la carga da las mismas alertas y campañas que solo, sin pérdidas ni duplicados y con
la cola vacía al final. Se da registros/s, p50/p95/p99, tiempo de recuperación y memoria.

**Límite que se declara:** todos los nodos son contenedores del mismo portátil (24 hilos, 43 GB). Demuestra que se reparte y se
recupera, y da la curva hasta esos recursos. No demuestra 5.000 equipos en un clúster real; eso sería una extrapolación.

E1.6 va antes: escalar un motor lento solo multiplica máquinas.

### E6 · Demo con varios ataques y sistemas

Los mismos cinco apartados del portal, con un selector de caso. Solo entra un caso cuando su bloque lo detecta de verdad.

| Caso | Sistema | Qué se ve | Depende de |
|---|---|---|---|
| Intrusión de APT29 | Windows | Credenciales, salto entre equipos y ruta al controlador de dominio | ✅ hecho |
| De la web a root | Linux | Explotación web, sudo y clave SSH | E2 |
| Servicio caído | Red | Tráfico que converge en un servidor, detectado mientras ocurre | E4.1 |
| Antes del cifrado | Windows | Borrado de copias de seguridad | E4.2 |
| Jornada normal | Windows | No salta nada | ✅ hecho |
| Salto de Gatekeeper | macOS | Una alerta suelta, rotulada como piloto | E4.3 |

- [ ] **E6.1** Selector de caso, plataforma visible en cada equipo y misma vista para todos.
- [ ] **E6.2** Vista de carga: equipos, registros/s, cola y detectores activos, con los datos de E5.
- [ ] **E6.3** Opinión del modelo junto a la regla, con botón para apagarla.
- [ ] **E6.4** Regrabar el vídeo y actualizar la presentación.

La demo de tres minutos de la defensa no crece: APT29 sigue siendo el caso principal y los demás quedan para preguntas.

### E7 · Decisión final

- [ ] **E7.1** Abrir la reserva **una sola vez** con el mejor candidato congelado.
- [ ] **E7.2** Tabla final: cada experimento, su efecto y su destino. Si hay v4, regenerar cifras, memoria y presentación.

## Calendario

| Fechas | Qué | Cierre |
|---|---|---|
| 27 dic – 7 ene | E0 y E1.1–E1.3; si da tiempo, E1.6 | Cuánto recuperan las reglas que ya existían |
| 8 – 31 ene | Exámenes. Sin código. Revisión a ciegas de los 117 casos | Revisión hecha |
| 1 – 5 feb | MVP: envío a la tutora, ensayo y vídeo | **MVP** |
| Feb – mar | E1 completo, E2 y E3 | v4 candidata |
| Abril | E5, E4 y E6 | Demo ampliada |
| **30 abr** | **Se congela todo.** E7 | Tabla de decisiones |
| 1 – 15 may | Anexos y cambios en la memoria | Memoria a la tutora |

De febrero a mayo hay prácticas. Si falta tiempo se recorta en este orden: E4.4, E4.3, E3.4, E3.5, E5.5 y E4.2.
**No se recortan** E0, E1.1–E1.3, E2 ni E5.1–E5.4.

Quedan detrás, sin fecha: respuesta reversible (D4.4–D4.8), correo (FC), HydraDB (FB.2), copiloto, ML-4 y Wazuh (B5).

## Lo que tiene que decidir Javier

1. ~~La vía B del modelo.~~ Aprobada el 26-12-2026.
2. ~~La reserva de Windows.~~ Descargada y sellada el 26-12-2026. Queda decidir si se hace otra sesión de laboratorio para campañas.
3. **Instalaciones y descargas**, cada una en su paso: RSigma, `kind`, `kubectl`, Helm, KEDA, Laya, Rizzo Flow y el
   conjunto de macOS.
4. **Clave de Jev**, solo si los modelos abiertos dejan señal que comparar. La crea Javier y vive solo en el servidor.

## Fuentes

- COMISET: <https://zenodo.org/records/15375146>, CC BY 4.0. Una sola versión, con dos ficheros; los dos están en disco.
- KEDA, escalado por cola de Kafka y límite por particiones: <https://keda.sh/docs/2.17/scalers/apache-kafka>
- RSigma y sus medidas: <https://timescale.github.io/rsigma/>, <https://itnext.io/the-state-of-rsigma-7ba0a99020d9>
- Jev, precio y latencia: <https://openrouter.ai/models/typesafe/jev-1.13>. 0,042 dólares por millón de tokens de entrada y 0,21 s
  de mediana, consultados el 26-12-2026.
- Jev, versiones y precio oficial: <https://docs.typesafe.ai/models>. Crédito gratuito de Vercel y sus límites:
  <https://vercel.com/docs/ai-gateway/pricing>. Consultados el 26-12-2026.
- Reglas Sigma generadas por modelos: CTI-REALM (arXiv:2603.13517) y Sigma-Hunter (arXiv:2610.09007).
- Eventos de macOS: <https://github.com/sbousseaden/macOS-ATTACK-DATASET>
- `kind` sobre WSL2: <https://kind.sigs.k8s.io/docs/user/using-wsl2/>
- Datos: [catálogo](datos-en-disco.md) y `data/external/MANIFEST.md`. Medidas propias: [resultados](results.md), [subpasos](f7-subpasos.md),
  [rendimiento](f7-rendimiento.md) y [v3](v3-resultados.md).
