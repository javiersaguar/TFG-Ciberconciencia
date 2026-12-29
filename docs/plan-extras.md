# Plan del trabajo extra

*26-12-2026. Propuesto; cada paso se aprueba antes de empezarlo.* Sustituye al orden de extras del
[ROADMAP](ROADMAP.md) §5. El detalle de cada fase sigue en FA, FB, FC, Demo Lab y F9.1.

**Pregunta que responde el conjunto:** ¿qué cambia de verdad la detección, y merece entrar en el núcleo o solo
acompañarlo?

## Punto de partida

La v2 queda como versión de referencia y no se toca. Sus puntos flojos, medidos:

| Punto flojo | Medida | Qué se prueba |
|---|---|---|
| **Detección** | **Alerta en 13 de 51 acciones de APT29.** 36 llegan normalizadas y nada salta; 2 se pierden al normalizar | E1, E3 |
| Reglas rotas | 340 de 2.093 reglas cargadas no pueden saltar, y otras saltan de más | E1.0 |
| Pocas acciones acaban en campaña | APT3: 0 de 68 con v2, 13 de 68 con v3 | E1 |
| Reconocer un inventario de un ataque | La v3 abre 105 campañas falsas en la línea base del laboratorio | E1, E3 |
| Velocidad del detector | 178 registros/s con un proceso, 836 con seis | E1, E5 |
| Solo Windows | Red a medias y nada de Linux ni macOS | E2, E4 |
| Orden de los incidentes | Ventaja no concluyente con 69 campañas | E3 |

**Dónde están las 36 acciones perdidas**, según el registro que las prueba:

| Registro | Acciones | Situación |
|---|---:|---|
| Creación de fichero (Sysmon 11) | 10 | Hay reglas. Ninguna encaja salvo una de caza, sin cargar |
| Módulos de PowerShell (4103) | 9 | **El detector no carga las 208 reglas de PowerShell del repositorio** |
| Creación de proceso (Sysmon 1) | 6 | Hay reglas. Dos acciones las cubre una de caza, sin cargar |
| Conexión de red (Sysmon 3) | 6 | **Tres tienen su regla cargada, pero la traducción la rompe** |
| Borrado de fichero (Sysmon 23) | 3 | No se carga la carpeta `file_delete` (12 reglas) |
| Otros (Sysmon 2, Security 4624) | 2 | |

Por eso el plan empieza por las reglas y no por los modelos: es lo más barato y donde más se pierde. El análisis acción por acción está en
[E1](#e1--detección-en-windows-subir-de-13-de-51).

## Reglas comunes

- **Cuatro usos de los datos, sin mezclar.** Desarrollo: APT29, los 110 conjuntos de F3 y APT3 (ya visto). Ruido:
  COMISET y la línea base propia. Validación: la que fije cada bloque. Catálogo en [datos-en-disco.md](datos-en-disco.md). **Reserva: capturas que nadie ha abierto.**
- **La reserva de Windows está sellada** (E0.2): 118 capturas que no se abren hasta E7. APT3 y las de Splunk usadas en F7 ya son desarrollo.
- **Protocolo antes de medir**, con una métrica principal, la línea base y el criterio. Un resultado negativo se escribe igual.
- **Un bloque, una rama, un anexo.** El cuerpo de la memoria solo lo cita.
- **El núcleo funciona sin red y sin ninguna API.**

### Cuándo entra algo en el núcleo

| Destino | Condición |
|---|---|
| **Núcleo (v4)** | Cumple las cinco: alerta más acciones en la reserva, con el intervalo de la diferencia por encima de cero · como mucho 1 alerta por equipo y hora en COMISET (hoy 0,95, casi todo por el error de E1.0) y ninguna campaña · no pierde campañas correctas de la v2 · no empeora la latencia p95 · se explica con reglas o hechos y se repite igual sin API |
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

- [x] **E0.4 COMISET REAL entero** (26-12-2026). Son 202,3 millones de registros y 1.792 horas de equipo, de las que solo se
  habían usado 110, y recortadas a 20.000 registros. Una pasada (`detection/evaluation/fa_comiset_completo.py`) lo parte por fecha, aparta el
  equipo con Atomic Red Team, cuenta los tipos de evento de cada hora y busca duplicados. **Escribe solo en el disco externo y no arranca
  si no está conectado.** Se queda con todo menos los accesos entre procesos (Sysmon 10) que no van a LSASS, que solo se cuentan:

  | Parte | Fechas de 2022 | Horas de equipo | Registros | Guardados | Procesos nuevos | Uso |
  |---|---|---:|---:|---:|---:|---|
  | Ajuste | 27-06 a 07-07 (10 días) | 1.269 | 102,1 M | 1.224.250 | 18.638 | Quitar falsas alarmas y aprender qué es normal en cada equipo |
  | Comprobación | 08-07 a 10-07 y 20-07 | 487 sin ver, de 519 | 100,0 M | 1.119.896 | 15.669 | Medir el ruido de lo que salga. No se ajusta con ella |
  | Apartado | 05-07, un equipo | 4 | 0,1 M | 60.065 | 2.279 | Ninguno en el ruido: tiene Atomic Red Team |

  - **Resultado.** Leídos los 202.304.794 registros, sin fallos, en 2 h 3 min. Quedan 1.782 ficheros y 0,95 GB comprimidos en
    `external/comiset/real-completo`. El recuento de cada fichero coincide con el manifiesto. Hay 226 registros repetidos, copias exactas,
    que se quitan al cargar.
  - **El 99,3 % de COMISET son accesos entre procesos.** Fuera de ellos solo quedan 1,3 millones de registros en las dos partes.
  - **Límite para medir el ruido.** Solo hay procesos nuevos en 816 de las 1.788 horas de ajuste y comprobación. Dividir entre todas las
    horas haría parecer menor el ruido de las reglas de procesos: se darán las dos tasas, por hora y por hora con procesos nuevos.
  - **Tampoco sirve para** PowerShell, Security ni servicios instalados: no hay ningún registro de los dos primeros canales, y solo 23 de System,
    ninguno de instalación (7045).

  - **Mejora la detección de forma indirecta.** Es actividad normal: no contiene los ataques que se pierden y no puede subir por sí sola las
    13 de 51 acciones de APT29. Permite cargar más reglas sin llenar de ruido (E1.2–E1.4), saber qué comando es raro en cada equipo (E1.5) y
    dar ejemplos normales a los modelos (E3).
  - **Afina la medida del ruido.** Con cero campañas en esas 487 horas, la cota superior bajaría de 0,06 a menos de 0,01 por equipo y hora.
  - **Coste.** A 836 registros/s, pasarlo entero son unas 67 horas. Lo guardado son 2,3 millones y unos 47 minutos. Se
    empieza por ahí, y el resto espera al motor rápido (E1.6).

### E1 · Detección en Windows: subir de 13 de 51

**Pregunta:** ¿cuánto se recupera con reglas que funcionen, con reglas nuevas y mirando el contexto, y cuánto ruido cuesta?

*Detallado el 26-12-2026 a petición de Javier. Todo lo marcado como «medido» sale de evaluar los 783.367 registros de los dos días de
APT29 y una muestra de ajuste de COMISET (15 equipos, 34,8 horas, 1.028.255 registros). Lo marcado como «objetivo» o «estimación» no está
medido.*

#### Qué ha fallado

De las 51 acciones, 13 dan alerta. De las otras 38, 36 llegan normalizadas sin que salte nada y 2 se pierden antes, al normalizar.
Hay tres causas, y solo la tercera es un límite de las reglas públicas:

| Causa | Acciones | Prueba |
|---|---:|---|
| **1. La traducción de Sigma a OCSF pierde campos** | 3 | Con los nombres de campo originales, las mismas carpetas dan **16 de 51** |
| **2. Reglas y registros que no se cargan** | 6 | Con todas las reglas de Windows de Sigma, **18**. Sumando las de caza y las de amenazas emergentes, **22** |
| **3. Ninguna regla pública mira ese comportamiento** | 29 | Siguen sin alerta con las reglas anteriores, sin perder ningún campo |

**La causa 1 es un error nuestro y tiene dos efectos opuestos:**

- **Reglas que no pueden saltar.** 340 de las 2.093 reglas cargadas dependen de un campo que la traducción no conserva: 10 críticas,
  165 altas, 123 medias, 36 bajas y 6 informativas. Ninguna ha saltado nunca en ninguna captura del proyecto. Las más afectadas son las de
  Security (143 de 144) y System (63 de 63). Es un fallo conocido en la industria: CardinalOps encontró un 13 % de reglas que no pueden
  saltar en sus clientes, por campos ausentes y fuentes mal configuradas. Aquí es un 16 %.
- **Reglas que saltan cuando no deben.** Las de borrado del registro de Windows también saltan con escrituras, porque se pierde el tipo de
  evento. De las 48 alertas publicadas como ruido en COMISET, **39 son este error**. En la muestra de ajuste, la regla original da 0,15
  alertas por equipo y hora; la v2 da 1,15 en las mismas fechas.

Arreglarlo sube la detección y baja el ruido a la vez.

#### Las 38 acciones, una a una

| Acción | Qué hizo el atacante | Por qué no saltó | Cómo se cubre |
|---|---|---|---|
| 8.A.2, 16.C.1, 20.B.2 | PowerShell abre una sesión remota (puerto 5985) | La regla está cargada, pero pide un campo que se pierde | E1.0 |
| 7.A.2 | Lee el portapapeles | No se cargan las reglas de PowerShell | E1.2 |
| 15.A.2 | Persistencia con una suscripción WMI | No hay mapeador de Sysmon 19–21 | E1.3 |
| 1.A.1, 1.A.2 | Ejecuta un `.scr` con el nombre invertido por un carácter Unicode | La regla está en la carpeta de caza | E1.2 |
| 12.A.2 | Cambia la fecha de creación de un fichero | Ídem, de nivel bajo | E1.2 |
| 16.D.1 | La consola remota escribe un ejecutable en `System32` | Ídem, de nivel bajo | E1.2 |
| 1.A.3 | Ese `.scr` se conecta fuera por el puerto 1234 | Las reglas públicas miran puertos o nombres concretos | E1.4a |
| 1.B.1 | El `.scr` abre una consola | Ninguna regla mira la carpeta del proceso padre | E1.4a |
| 11.A.1 | Ejecuta un guion escondido en un flujo alternativo del fichero | Ninguna regla cubre esa forma de leerlo | E1.4a |
| 2.A.1, 9.B.2 | Busca documentos por una lista larga de extensiones | Ninguna regla mira la lista de extensiones | E1.4b |
| 2.A.4 | Comprime lo encontrado | La regla salta en el registro contiguo (4104), no en este | E1.4b |
| 2.A.5, 7.B.2, 9.B.5 | PowerShell deja `.zip` y `.7z` en la carpeta del usuario | Ninguna regla une proceso, tipo de fichero y carpeta | E1.4b |
| 4.A.1, 4.A.3 | Descarga un paquete de herramientas y lo descomprime | Ídem | E1.4c |
| 8.B.1 | Copia un ejecutable a `Windows\Temp` desde otro equipo | Ídem | E1.4c |
| 9.A.1, 9.A.2 | Un ejecutable temporal suelta otros dos | Ídem | E1.4c |
| 5.A.1 | Instala un servicio como persistencia | No hay mapeador del evento 7045. Hay regla crítica en el contiguo (4697), hoy inservible | E1.3 y E1.4d |
| 8.C.3 | El servicio de PsExec lanza un ejecutable temporal | Ninguna regla mira qué lanza el servicio | E1.4d |
| 10.A.1 | El servicio instalado arranca tras reiniciar | Hace falta saber que el fichero es reciente | E1.4d |
| 9.C.1, 9.C.2, 9.C.4 | Borra sus propias herramientas | Borrar es normal. Lo raro es crear, ejecutar y borrar | E1.4e |
| 3.A.1 | El `.scr` guarda una imagen con código dentro | El fichero parece inocente: solo delata quién lo escribe | E1.7 |
| 3.B.3, 11.A.13 | PowerShell habla con el servidor de control por el 443 | Parece tráfico web, y las reglas públicas descartan direcciones internas | E1.7 |
| 4.B.1, 14.B.2 | Lista los procesos | Es una orden diaria de un administrador. Cuenta en ráfaga | E1.7 |
| 8.C.1 | Entra en el segundo equipo con una cuenta válida | Un inicio de sesión remoto es normal. Cuenta junto a la ejecución remota | E1.7 |
| 17.B.2 | Deja en una carpeta temporal lo que va a sacar | Sin contexto, es un fichero temporal más | E1.7 |
| 11.A.9, 12.A.1 | Mira la carpeta actual y la de Windows | **No se distingue de un uso normal.** Solo por contexto | E1.8 |

#### ¿Ayuda la detección mixta?

**Sí, pero en este orden: reglas, secuencias, contexto y, al final, un modelo.**

- **El contexto es lo que más promete, y está medido.** De las 29 acciones de la causa 3, 15 las hace un proceso que también tiene una
  alerta de nivel medio o superior. Otras 11 las hace un descendiente suyo. En 25 de esas 26, el aviso llega antes que la acción. Solo tres no tienen ninguna relación: 5.A.1, 8.B.1 y 8.C.1.
- **No vale marcar todo el árbol.** Con los descendientes quedaría señalado el 63 % de los 1.027 procesos de la captura, y eso no
  distingue nada. Con solo las alertas altas y críticas baja al 8 % y siguen dentro 13 de las 29. De ahí sale el diseño de E1.8.
- **La literatura va en la misma dirección.** Uetz et al. (2026) combinan nivel de la regla, acumulación, variedad, rareza y falta de
  periodicidad en ocho conjuntos: AUROC de 0,92 frente a 0,72 usando solo la gravedad. RapSheet y HOLMES encadenan alertas por el
  origen de los procesos. ProblemChild puntúa lo raro que es un hijo para su padre.
- **Un modelo no va primero.** Puede sospechar de procesos sin alerta (E3, vía B), pero no explica por qué ni repite siempre igual.
  Tampoco se empieza por redes de grafos: Bilot et al. (USENIX Security 2025) muestran que una red sencilla gana a ocho sistemas complejos
  en cinco de siete conjuntos.

#### Cubrir secuencias típicas no es sobreajustar

APT29 es público y sus pasos se repiten en ataques reales. Escribir reglas para ellos es lo que hace cualquier centro de operaciones. Sería
sobreajustar escribir reglas para **esta grabación**. La diferencia se comprueba con cinco condiciones por regla:

1. Describe un comportamiento. No contiene nombres de fichero, direcciones, usuarios ni equipos de la captura.
2. Cita de dónde sale la idea: ATT&CK, documentación del fabricante o una regla pública.
3. Salta al menos una vez en otra captura de desarrollo. Si solo salta en APT29, se conserva, pero se cuenta aparte.
4. Pasa el ruido de COMISET, parte de ajuste. El umbral se fija antes de medir.
5. Se cambia lo que un atacante puede cambiar gratis (nombre, extensión, mayúsculas) y sigue saltando. Es el criterio de robustez de
   *Summiting the Pyramid*, de MITRE. AMIDES muestra por qué importa: el 44 % de 292 reglas Sigma se podía esquivar.

**Se publican siempre dos cifras:** APT29 como cobertura de un caso conocido, y la reserva sellada como prueba de que generaliza.

#### Cómo se mide

Las tres medidas se fijan antes de tocar nada y se dan juntas:

| Medida | Una acción cuenta si… | Hoy |
|---|---|---:|
| **Estricta** (la principal, comparable con la memoria) | Salta una alerta en el registro que la prueba, o es un paso obligatorio de una secuencia | 13 de 51 |
| **Misma acción** | Salta en otro registro de la misma acción: 4103 y 4104, 7045 y 4697 | Por medir |
| **Con contexto** | La hace un proceso ya señalado | Por medir |

La tercera equivale a lo que MITRE llamó «Correlated» en su evaluación, y también allí se anotaba aparte. **Nunca sustituye a la primera.**

Junto a ellas, siempre: alertas por equipo y hora, campañas falsas en la línea base, campañas correctas conservadas y latencia p95.

**Dónde se mide el ruido.** COMISET REAL no tiene los canales de Security ni de PowerShell, ni servicios instalados. Para esas reglas solo hay 5,8 horas de línea
base propia, que es poco. Dos conjuntos públicos lo arreglarían, pendientes del visto bueno de Javier para descargarlos:

- [evtx-baseline](https://github.com/NextronSystems/evtx-baseline) (Apache-2.0): registros de Windows 7, 10, 11 y Server 2022 con software
  normal, recogidos con Sysmon, PowerShell y Security activados.
- [DEDALE](https://dedale.inria.fr) (ESORICS 2025, redistribución libre citándolo): 28 días, 55 máquinas y unos 20 días sin ataque. Incluye
  una campaña completa de 8 días etiquetada, con correo, PowerShell, movimiento lateral y exfiltración. **Sería la segunda campaña con la que
  medir**, que hoy no tenemos. La parte de equipos ocupa 63 GB comprimidos. En F6 ya usamos sus alertas, así que valida, pero no es reserva.

#### Pasos

Cada paso es una rama con su medida. Si no cumple su condición, se para y se cuenta.

- [ ] **E1.0 Traducción fiel.** *Primero: sin esto, cualquier regla nueva puede nacer rota.*
  - Completar `detection/pipelines/ocsf-tfg.yml` y los mapeadores: campos de red (`SourceIsIpv6`, `User`), descripción y producto del proceso,
    y los de Security y System. Añadir la condición de tipo de evento a las reglas de registro.
  - Dos pruebas automáticas: **toda regla cargada puede saltar**, y **la regla traducida da las mismas alertas que la original**, registro a
    registro. La que no pase se retira y se lista. No se cuenta como cargada.
  - *Se espera:* 16 de 51 y el ruido de COMISET cerca de 0,15 por equipo y hora.
  - *Se para si:* se pierde alguna de las 13 acciones o alguna campaña correcta de la v2.
- [ ] **E1.1 Filtro por registro** de la v3. Ya medido: quita 1.647 alertas y no toca ninguna campaña.
- [ ] **E1.2 Reglas que ya existen y no se cargan.**
  - Traducir los campos de PowerShell (4103, 4104 y clásico), borrado y cambio de fecha de ficheros, tuberías, DNS, WMI, hilos remotos y
    controladores. Después, las carpetas de caza y de amenazas emergentes.
  - **Cada regla es alerta o señal según su ruido medido, no según su carpeta.** Una señal no sale en la bandeja ni abre campañas: solo
    alimenta E1.7 y E1.8. Ejemplo: «Scheduled Task Created», de caza, da 328 de las 341 alertas de toda la muestra de ajuste.
  - Corregir de paso `coverage_matrix.py`, que cuenta esas reglas como si se ejecutaran.
  - *Se espera:* 17 de 51 con las reglas de Windows y hasta 21 con las de caza.
  - *Se para si:* las alertas pasan de 1 por equipo y hora en COMISET.
- [ ] **E1.3 Mapeadores que faltan:** 7045 y 4697 (servicios), Sysmon 19, 20 y 21 (WMI), 15 (flujos alternativos), 17 (tuberías), 22 (DNS) y
  26 (borrado).
  - *Se espera:* 15.A.2 en la medida estricta y 5.A.1 en la de misma acción. Con E1.2 completo, **hasta 22 de 51: el techo de lo que ya existe.**
- [ ] **E1.4 Reglas nuevas de comportamiento.** Cinco paquetes, uno por rama:

  | Paquete | Qué describe | Acciones |
  |---|---|---|
  | **a. Ejecución desde carpetas del usuario** | Un ejecutable en una carpeta donde el usuario puede escribir abre una consola o se conecta fuera; código leído de un flujo alternativo | 1.A.3, 1.B.1, 11.A.1 |
  | **b. Recogida y empaquetado** | Búsqueda recursiva con muchas extensiones de documento; un intérprete crea un comprimido en la carpeta del usuario | 2.A.1, 2.A.4, 2.A.5, 7.B.2, 9.B.2, 9.B.5 |
  | **c. Herramientas que entran** | Un intérprete, un proceso remoto o un ejecutable temporal escribe otro ejecutable o un comprimido | 4.A.1, 4.A.3, 8.B.1, 9.A.1, 9.A.2 |
  | **d. Servicios** | Servicio nuevo cuyo programa es reciente o está en una carpeta impropia; servicio que lanza algo desde una temporal | 5.A.1, 8.C.3, 10.A.1 |
  | **e. Limpieza** | El mismo fichero se crea, se ejecuta y se borra en poco tiempo | 9.C.1, 9.C.2, 9.C.4 |

  - Se escriben a mano. Como comparación, un modelo propone reglas a partir de la descripción de la técnica, **nunca de la captura**.
  - Las de «reciente» y «crear, ejecutar y borrar» necesitan memoria: van en Flink, no en Sigma.
  - *Se espera:* hasta 20 acciones más. Es una **estimación**: el ruido tumbará alguna.
  - *Se para si:* una regla no cumple las cinco condiciones de arriba. Se descarta la regla, no el paquete.
- [ ] **E1.5 Rareza (P4).** Frecuencia de cada pareja padre–hijo, de cada proceso con conexión y de cada carpeta de escritura, aprendida en
  COMISET, parte de ajuste. Es una señal, nunca una alerta.
  - APT29 no trae días normales de sus equipos, así que ahí se usa la frecuencia general y no la de cada equipo. Se declara como límite.
  - Se mide contra las 105 campañas falsas que abrió la v3.
- [ ] **E1.6 Motor de reglas más rápido.** Primero, compilar las condiciones del evaluador propio: en esta medida procesó 783.367 registros en
  148 s con 12 procesos y todas las reglas, sin Kafka ni OCSF. Después, si hace falta, RSigma (código abierto, Rust). **Condición: las mismas
  alertas, una a una.**
- [ ] **E1.7 Secuencias.** Con los tipos de correlación de Sigma (`event_count`, `value_count`, `temporal`, `temporal_ordered`) sobre las señales:
  - Ráfaga de descubrimiento: varias órdenes distintas del mismo proceso en pocos minutos (4.B.1, 14.B.2).
  - Inicio de sesión remoto, copia de un ejecutable y servicio que lo lanza (8.C.1).
  - Un proceso señalado que escribe un fichero o abre conexión (3.A.1, 3.B.3, 11.A.13, 17.B.2).
  - *Se espera:* hasta 7 más, también **estimación**.
  - *Se para si:* abre una sola campaña en COMISET o en la línea base propia. Es lo que descartó la v3.
- [ ] **E1.8 Riesgo por proceso y equipo.** Una puntuación que suma, en ventanas de una hora, el nivel de la regla, la variedad de reglas y tácticas
  y la rareza. Sube por el árbol de procesos solo desde alertas altas o críticas.
  - Se compara con ordenar solo por gravedad y con la variedad de F6. Si no las supera, no entra.
  - Ordena y agrupa. **No abre campañas ni cuenta en la medida estricta.**
- [ ] **E1.9 Medida final del bloque.** Todo congelado, una vez: APT29, APT3, COMISET parte de comprobación y DEDALE si se aprueba. La reserva
  de Splunk se abre en E7, con el resto de bloques terminados.

#### A dónde se puede llegar

| Hasta | Acciones de 51 | Seguridad de la cifra |
|---|---:|---|
| Hoy | 13 (25 %) | Medido |
| E1.0 | 16 (31 %) | Medido con las reglas originales |
| E1.2 y E1.3 | 18 a 22 (35–43 %) | Medido con las reglas originales. Depende de cuántas queden como alerta |
| **E1.4 y E1.7** | **33 a 38 (65–75 %)** | **Objetivo.** El máximo teórico es 49, pero el ruido quitará reglas |

- **No se promete 51.** Dos acciones (11.A.9 y 12.A.1) no se distinguen de un uso normal. Una regla para ellas solo serviría para la foto.
- **Referencia externa.** En la evaluación de MITRE con APT29, los 21 participantes detectaron de media la mitad de los pasos por encima de
  la simple telemetría (Shen et al., 2024). Orienta, pero no se compara directamente: eran 134 pasos y con otra forma de puntuar.
- **Lo que más pesa ante el tribunal** no es el número suelto, sino la escalera: qué aporta cada pieza y cuánto ruido cuesta.

#### Qué cambia en la memoria

Pendiente de que Javier lo apruebe. Hoy son correctas las 13 de 51, pero hay dos afirmaciones que matizar:

- «2.093 reglas» son las cargadas. **Pueden saltar 1.753.** Aparece en Desarrollo, Resultados, el anexo del pilar A y la presentación.
- El ruido de 0,95 alertas por equipo y hora en COMISET es cierto para la v2, pero 39 de sus 48 alertas vienen del error de traducción.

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

**Cuánto es «grande».** En COMISET cada equipo activo emite de media 31 registros por segundo. En REAL completo,
el 99,3 % son accesos entre procesos (Sysmon 10). A ese ritmo, los 836 registros/s de la prueba anterior equivalen
a **unos 27 equipos**. La hora más cargada de ajuste reúne 13 equipos y 1.460 registros/s de media. La de 1.548
registros/s pertenece a comprobación y queda fuera de E5.2.

*Corregido el 26-12-2026:* antes decía 9 registros/s y 90 equipos. Salía de la muestra, que recorta las horas con más actividad.

| Perfil | Equipos | Registros/s, configuración de COMISET |
|---|---:|---:|
| Pequeña | 50 | 1.600 |
| Mediana | 500 | 16.000 |
| Grande | 5.000 | 157.000 |

- [x] **[E5.1 Despliegue](kubernetes.md)** con `kind` y un chart de Helm: Redpanda, normalizador, detector, Flink, ClickHouse, Neo4j, API y portal.
  Dagster queda como tarea programada. OpenCTI y MLflow quedan fuera. El ensayo desde cero reprodujo las 742 alertas
  y las cuatro campañas de APT29 día 1 con las mismas huellas de referencia.
- [x] **[E5.2 Generador de carga](e5-2-generador-carga.md).** Primero, los 13 equipos de COMISET a la vez y a su ritmo real, con sus picos, y después más deprisa. Para
  llegar a más equipos, copias con otros nombres y desfases con semilla.
  - [x] **[E5.2a y E5.2b](e5-2-ejecucion.md)**. Se recuperaron 9.548.041 registros de dos horas de ajuste del ZIP original.
    Se verificaron los calendarios completos y dos tramos de diez segundos en Redpanda.
  - [x] **[E5.2c Integración concurrente](e5-2c-kubernetes.md)**. APT29 completa sola y con 89.891 registros de COMISET
    a 2× conserva las 742 alertas y cuatro campañas de D1. Se comprobaron los rechazos por origen y el cierre sin cola.
  - [x] **[E5.2d Matriz de carga](e5-2d-matriz.md)**. [Serie cerrada el 28-12-2026](e5-2d-resultados.md).
    Tres repeticiones de la hora 06 y una de la 07 con las mismas huellas de APT29. Sigma acumuló cola a 1×.
    El bus pasó a 2× y 4×. El envío con 13 equipos originales y 37 copias superó el límite p99.
**[Cierre de la evaluación local](e5-2-resumen.md).** La serie `d02` basta para documentar la capacidad observada. Las repeticiones y los ensayos prolongados de E5.3 y E5.4 quedan como ampliación opcional si se consigue hardware prestado. La demo E6.2 puede utilizar las mediciones guardadas.

- [ ] **[E5.3 Escalar por cola con KEDA](e5-3-keda.md).** La v4 consume `raw.host.windows`. El máximo de lectores se limita a las particiones de esa entrada.
  - [x] **E5.3a.** Parametrizar particiones, recursos y réplicas. Verificar el reparto de tres particiones entre dos lectores y la correspondencia con la memoria.
  - [x] **E5.3b.** Integrar KEDA y comprobar su métrica externa. Con seis particiones la cola pasó de 48 registros sintéticos a 0 con un lector. [Resultados](../eval/resultados/e53.json).
  - [x] **[E5.3c. Política y continuidad](e5-3c-politica.md).** Objetivo inicial de 2.000 posiciones por lector. Verificado el ciclo automático 1 → 2 → 1 con el mínimo reducido. Se completaron seis secuencias con una alerta de la regla por equipo, 3.018 eventos únicos y cero rechazos.
  - [ ] **[E5.3d. Comparación de la v4 fija y automática](e5-3d-comparacion.md).**
    - [x] Preparar la matriz, el verificador de parejas y el [piloto](../eval/resultados/e53d/comparison.json) hasta ClickHouse. Seis particiones y 14.165 eventos por condición.
    - [ ] En hardware prestado, ejecutar el control de APT29 y tres parejas por tamaño (6, 12 y 24 particiones). Comparar las campañas, el retraso de las alertas y los recursos con el mismo presupuesto.
- [ ] **[E5.4. Carga variable y recuperación](e5-4-resistencia.md).**
  - [x] Preparar el control y los seis escenarios, los manifiestos aislados, el informe y la [verificación virtual](../eval/resultados/e54.json).
  - [ ] En hardware prestado, repetir APT29 solo y con COMISET. Medir una hora sostenida, rampa de 1× a 8× con búsqueda de acumulación y pico de 60 s.
  - [ ] En ejecuciones independientes, sustituir un detector, pausar un trabajador durante 60 s y reiniciar el bus con su volumen. Verificar la recuperación mientras continúa el envío.
  - [ ] Publicar los resultados frente al control y los límites observados. Una interrupción temporal del nodo deja abierta la pérdida permanente.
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
| 27 dic – 7 ene | E0 y E1.0–E1.3 | Cuánto recuperan las reglas que ya existían, y con qué ruido |
| 8 – 31 ene | Exámenes. Sin código. Revisión a ciegas de los 117 casos | Revisión hecha |
| 1 – 5 feb | MVP: envío a la tutora, ensayo y vídeo | **MVP** |
| Feb – mar | E1.4–E1.9, E2 y E3 | v4 candidata |
| Abril | E5, E4 y E6 | Demo ampliada |
| **30 abr** | **Se congela todo.** E7 | Tabla de decisiones |
| 1 – 15 may | Anexos y cambios en la memoria | Memoria a la tutora |

De febrero a mayo hay prácticas. Si falta tiempo se recorta en este orden: E4.4, E4.3, E3.4, E3.5, E5.5 y E4.2.
**No se recortan** E0, E1.0–E1.4, E1.7, E2 ni E5.1–E5.4, salvo los ensayos prolongados de E5.3 y E5.4 condicionados a disponer de hardware.

Quedan detrás, sin fecha: respuesta reversible (D4.4–D4.8), correo (FC), HydraDB (FB.2), copiloto, ML-4 y Wazuh (B5).

## Lo que tiene que decidir Javier

1. ~~La vía B del modelo.~~ Aprobada el 26-12-2026.
2. ~~La reserva de Windows.~~ Descargada y sellada el 26-12-2026. Queda decidir si se hace otra sesión de laboratorio para campañas.
3. **E1:** empezar por E1.0, las tres medidas y las cinco condiciones por regla.
4. **Dos descargas para medir E1:** evtx-baseline (Apache-2.0, tamaño sin publicar) y la parte de equipos de DEDALE (63 GB). Al disco externo.
5. **Corregir en la memoria** las reglas que pueden saltar y el origen del ruido de COMISET.
6. **Instalaciones y descargas**, cada una en su paso: RSigma, `kind`, `kubectl`, Helm, KEDA, Laya, Rizzo Flow y el
   conjunto de macOS.
7. **Clave de Jev**, solo si los modelos abiertos dejan señal que comparar. La crea Javier y vive solo en el servidor.

## Fuentes

- COMISET: <https://zenodo.org/records/15375146>, CC BY 4.0. Una sola versión, con dos ficheros; los dos están en disco.
- **Por qué fallan las reglas.** CardinalOps, 13 % de reglas que no pueden saltar en unas 13.000 (2025): <https://betanews.com/2025/06/05/enterprise-siems-are-detecting-only-21-percent-of-threat-techniques>.
  Uetz et al., «You Cannot Escape Me», USENIX Security 2024 (arXiv:2311.10197), código en <https://github.com/fkie-cad/amides>.
- **Contexto y riesgo.** Uetz et al., «Can Risk-Based Alerting Mitigate Cybersecurity Alert Fatigue?», 2026 (arXiv:2609.02465), y su herramienta
  <https://962012d09b.github.io/cats_webapp/>. Hassan et al., RapSheet, IEEE S&P 2020 (10.1109/SP40000.2020.00096). Milajerdi et al., HOLMES, IEEE S&P
  2019 (arXiv:1810.01594). Hassan et al., NoDoze, NDSS 2019. Liu et al., rastreo de procesos con telemetría de Windows, PRISM 2026:
  <https://sts.cs.illinois.edu/papers/paper/HowtoEffectivelyTrac20260223.html>.
- **Rareza.** Filar y French, ProblemChild (arXiv:2008.04676). LOLAL (arXiv:2111.15039).
- **Por qué no empezar por grafos.** Bilot et al., «Sometimes Simpler is Better», USENIX Security 2025.
- **Evaluación de MITRE con APT29.** Shen et al., ASIA CCS 2024 (arXiv:2401.15878). Modificador «Correlated»: <https://www.microsoft.com/en-us/security/blog/?p=90997>.
- **Reglas y secuencias.** Hackatón de detección de APT29, mayo de 2020, con reglas y cuadernos por paso: <https://github.com/OTRF/detection-hackathon-apt29>
  (GPL-3.0). Correlaciones de Sigma: <https://github.com/SigmaHQ/sigma-specification/blob/main/specification/sigma-correlation-rules-specification.md>.
  Reglas de Elastic: <https://github.com/elastic/detection-rules> (Elastic License v2: se toman ideas, no se copian). Robustez, *Summiting the
  Pyramid*: <https://ctid.mitre.org/blog/2026/09/10/summiting-the-pyramid-2026/>.
- **Datos para E1.** Lanvin y Majorczyk, DEDALE, ESORICS 2025 Workshops (10.1007/978-3-032-16092-8_1). evtx-baseline, Nextron Systems.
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
