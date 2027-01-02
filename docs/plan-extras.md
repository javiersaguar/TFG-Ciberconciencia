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
| Reglas rotas | 497 de 2.093 reglas cargadas no pueden saltar, y otras saltan de más | E1.0, hecho |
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

- [x] **E0.1** Versiones fijadas y marcador (28-12-2026). La v2 y la v4 tienen etiqueta, y una sola orden compara cualquier cambio con
  ellas: acciones alertadas, campañas, ruido y velocidad. Es también el banco de pruebas de E3 ([cómo se usa y qué ha salido](v4-marcador.md)).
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
| **2. Reglas y registros que no se cargan** | 9 | Con todas las reglas de Windows de Sigma, **19**. Sumando las de caza y las de amenazas emergentes, **25** |
| **3. Ninguna regla pública mira ese comportamiento** | 26 | Siguen sin alerta con las reglas anteriores, sin perder ningún campo |

**La causa 1 es un error nuestro y tiene dos efectos opuestos:**

- **Reglas que no pueden saltar.** 497 de las 2.093 reglas cargadas: 16 críticas, 235 altas, 197 medias, 43 bajas y 6 informativas. A 266
  no les llega el registro que piden, 224 lo reciben sin un campo o con una variante que el evaluador no entendía y 7 están mal en origen. Ninguna ha saltado
  nunca en ninguna captura del proyecto. Es un fallo conocido en la industria: CardinalOps encontró un 13 % de reglas que no pueden
  saltar en sus clientes, por campos ausentes y fuentes mal configuradas. Aquí es un 24 %. *(La primera cuenta, 340, solo miraba los
  campos ausentes. Corregida en E1.0.)*
- **Reglas que saltan cuando no deben.** Las de borrado del registro de Windows también saltan con escrituras, porque se pierde el tipo de
  evento. De las 48 alertas publicadas como ruido en COMISET, **39 son este error**. En la muestra de ajuste, la regla original da 0,15
  alertas por equipo y hora; la v2 da 1,15 en las mismas fechas.

Arreglarlo sube la detección y baja el ruido a la vez.

#### Las 38 acciones, una a una

| Acción | Qué hizo el atacante | Por qué no saltó | Cómo se cubre |
|---|---|---|---|
| 8.A.2, 16.C.1, 20.B.2 | PowerShell abre una sesión remota (puerto 5985) | La regla está cargada, pero pide un campo que se pierde | E1.0 |
| 7.A.2 | Lee el portapapeles | No se cargan las reglas de PowerShell | E1.2, hecha |
| 15.A.2 | Persistencia con una suscripción WMI | No había mapeador de Sysmon 19–21 | E1.3, hecha |
| 1.A.1, 1.A.2 | Ejecuta un `.scr` con el nombre invertido por un carácter Unicode | La regla está en la carpeta de caza | E1.2, hecha |
| 12.A.2 | Cambia la fecha de creación de un fichero | Ídem, de nivel bajo | E1.2, señal |
| 16.D.1 | La consola remota escribe un ejecutable en `System32` | Ídem, de nivel bajo | E1.2, señal |
| 1.A.3 | Ese `.scr` se conecta fuera por el puerto 1234 | Las reglas públicas miran puertos o nombres concretos | E1.4, hecha |
| 1.B.1 | El `.scr` abre una consola | Ninguna regla mira la carpeta del proceso padre | E1.4, hecha |
| 11.A.1 | Ejecuta un guion escondido en un flujo alternativo del fichero | Ninguna regla cubre esa forma de leerlo | E1.4, hecha |
| 2.A.1, 9.B.2 | Busca documentos por una lista larga de extensiones | Ninguna regla mira la lista de extensiones | E1.4, hecha |
| 2.A.4 | Comprime lo encontrado | La regla salta en el registro contiguo (4104), no en este | E1.4, hecha |
| 2.A.5, 7.B.2, 9.B.5 | PowerShell deja `.zip` y `.7z` en la carpeta del usuario | Ninguna regla une proceso, tipo de fichero y carpeta | E1.4, hecha |
| 4.A.1 | Descarga un paquete de herramientas | Ídem | E1.4, hecha |
| 4.A.3 | Lo descomprime | No se cargan las reglas de PowerShell. La que hay es informativa: servirá de señal | E1.2, señal |
| 8.B.1 | Copia un ejecutable a `Windows\Temp` desde otro equipo | Ídem | E1.4, hecha |
| 9.A.1, 9.A.2 | Un ejecutable temporal suelta otros dos | Ídem | E1.4, hecha |
| 5.A.1 | Instala un servicio como persistencia | Una regla crítica salta en el registro contiguo (4697), pero no en el 7045, que es el que marca la prueba | E1.4, hecha |
| 8.C.3 | El servicio de PsExec lanza un ejecutable temporal | Ninguna regla mira qué lanza el servicio | E1.4, hecha |
| 10.A.1 | El servicio instalado arranca tras reiniciar | Hace falta saber que el fichero es reciente | E1.4. Salta en el registro gemelo (4688), no en este |
| 9.C.1, 9.C.2, 9.C.4 | Borra sus propias herramientas | Borrar es normal. Lo raro es crear, ejecutar y borrar | E1.4, hecha |
| 3.A.1 | El `.scr` guarda una imagen con código dentro | El fichero parece inocente: solo delata quién lo escribe | E1.4, hecha |
| 3.B.3, 11.A.13 | PowerShell habla con el servidor de control por el 443 | La regla está en la carpeta de caza, de nivel bajo: servirá de señal | E1.2, señal |
| 4.B.1, 14.B.2 | Lista los procesos | Es una orden diaria de un administrador. Cuenta en ráfaga | E1.7 |
| 8.C.1 | Entra en el segundo equipo con una cuenta válida | Un inicio de sesión remoto es normal. Cuenta junto a la ejecución remota | E1.7 |
| 17.B.2 | Deja en una carpeta temporal lo que va a sacar | Sin contexto, es un fichero temporal más | E1.4, hecha |
| 11.A.9, 12.A.1 | Mira la carpeta actual y la de Windows | **No se distingue de un uso normal.** Solo por contexto | E1.8 |

#### ¿Ayuda la detección mixta?

**Sí, pero en este orden: reglas, secuencias, contexto y, al final, un modelo.**

- **El contexto es lo que más promete, y está medido.** De las 29 acciones que la primera cuenta dejaba en la causa 3, 15 las hace un proceso que también tiene una
  alerta de nivel medio o superior. Otras 11 las hace un descendiente suyo. En 25 de esas 26, el aviso llega antes que la acción. Solo tres no tienen ninguna relación: 5.A.1, 8.B.1 y 8.C.1.
- **No vale marcar todo el árbol.** Con los descendientes quedaría señalado el 63 % de los 1.027 procesos de la captura, y eso no
  distingue nada. Con solo las alertas altas y críticas baja al 8 % y siguen dentro 13 de las 29. De ahí sale el diseño de E1.8.
- **La literatura va en la misma dirección.** Uetz et al. (2026) combinan nivel de la regla, acumulación, variedad, rareza y falta de
  periodicidad en ocho conjuntos: AUROC de 0,92 frente a 0,72 usando solo la gravedad. RapSheet y HOLMES encadenan alertas por el
  origen de los procesos. ProblemChild puntúa lo raro que es un hijo para su padre.
- **Un modelo no va primero.** Puede sospechar de procesos sin alerta (E3), pero no explica por qué ni repite siempre igual.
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
base propia, que es poco. Se miraron dos conjuntos públicos:

- [evtx-baseline](https://github.com/NextronSystems/evtx-baseline) (Apache-2.0, 621 MB): registros de Windows 7, 10, 11 y Server 2022 con
  software normal, recogidos con Sysmon, PowerShell y Security activados. SigmaHQ prueba contra él todas sus reglas en cada cambio, así que
  para ellas la cifra saldría optimista. Para las propias sí es una prueba.
  **Descargado el 28-12-2026.** Cubre Security y Sysmon; de PowerShell solo trae 139 guiones ([qué trae](datos-en-disco.md#los-tres-conjuntos-del-28-12-2026)).
- **Descargado el 27-12-2026:** [DEDALE](https://dedale.inria.fr) (ESORICS 2025, redistribución libre citándolo): 28 días, 55 máquinas y unos 20 días sin ataque. Incluye
  una campaña completa de 8 días etiquetada, con correo, PowerShell, movimiento lateral y exfiltración. **Sería la segunda campaña con la que
  medir**, que hoy no tenemos. En F6 ya usamos sus alertas, así que valida, pero no es reserva. *Corregido:* no trae PowerShell ni accesos a
  objetos de Security, así que no mide ese ruido. Sí mide DNS, tuberías, flujos y borrados. Los registros de Windows son 27 GB.

#### Pasos

Cada paso es una rama con su medida. Si no cumple su condición, se para y se cuenta.

- [x] **E1.0 Traducción fiel.** Hecho el 26-12-2026. Detalle en [v4-traduccion.md](v4-traduccion.md).
  - **16 de 51** acciones, sin perder ninguna de las 13. Entran 8.A.2, 16.C.1 y 20.B.2, con una regla de nivel alto.
  - Se conservan las **53 campañas correctas** de la v2 y desaparecen 3 con el patrón equivocado. Hay 25 nuevas: 13 eran falsas y las quita
    E1.1; 12 están por revisar.
  - Las dos pruebas automáticas pasan: las **2.086** reglas cargadas pueden saltar, y la traducida coincide con la original en los
    4,9 millones de registros medidos. Se retiran 7 que no pueden saltar en ningún sistema.
  - Ruido en COMISET: **0,57** alertas por equipo y hora en 1.269 horas, frente a 2,59 de la v2. El 59 % es Deep Freeze, un programa
    legítimo. En la muestra pequeña del plan sale 0,14, donde se esperaba 0,15.
  - *Cambio respecto al plan:* en vez de completar `ocsf-tfg.yml`, una tabla única que leen el normalizador y las reglas.
- [x] **E1.1 Una apertura cuenta una vez.** Hecho el 27-12-2026. Detalle en [v4-aperturas.md](v4-aperturas.md).
  - Windows anota cada acceso a un objeto dos veces (4656 y 4663) y a P1 le bastan dos alertas. Unidas por su identificador, **desaparecen las
    13 campañas falsas** del agente de Azure, siguen las 53 correctas y no se pierde ninguna de un ataque.
  - El filtro por servicio de la v3, previsto aquí, ya lo hace E1.0: cada regla mira solo su registro.
  - Queda una campaña falsa, de Sysmon, con cuatro aperturas distintas.
- [x] **E1.2 Reglas que ya existen y no se cargaban.** Hecho el 27-12-2026. Detalle en [v4-reglas-publicas.md](v4-reglas-publicas.md).
  - **26 de 51** acciones con alerta y **31** contando señales, lo previsto. Se cargan 2.801 reglas de la versión de diciembre de Sigma.
  - Mismo ruido (**0,58** por equipo y hora), las 53 campañas correctas y ninguna nueva en actividad normal. Hay 6 más por revisar, todas en
    capturas de ataque.
  - **Cada regla nueva es alerta o señal** según su nivel y su ruido medido. Una señal no sale en la bandeja ni abre campañas: solo alimenta
    E1.7 y E1.8. Son 91.
  - *Límite:* 76 reglas nuevas que avisan, entre ellas la de 7.A.2, miran registros que ninguna captura normal trae. Su ruido está sin medir.
  - DNS, WMI, controladores y otras 59 reglas en total necesitan un mapeador: pasan a E1.3.
- [x] **E1.3 Mapeadores que faltaban, y la misma vara para todas las reglas.** Hecho el 27-12-2026. Detalle en
  [v4-registros.md](v4-registros.md).
  - Se leen servicios, WMI, flujos, tuberías, DNS, borrados, controladores y los avisos del propio Sysmon. Entran las 59 reglas en espera:
    **2.860** en total.
  - **25 de 51** con alerta y **32** con señales. Con las reglas originales eran 27. Son dos menos porque las reglas antiguas de nivel bajo
    ya no avisan, por decisión de Javier.
  - Ruido: de 0,58 a **0,06** alertas por equipo y hora en COMISET, y **0** en DEDALE. Siguen las 53 campañas correctas y ninguna nueva en
    actividad normal.
  - *Límite:* 491 reglas que avisan miran registros que ni COMISET ni DEDALE traen.
- [x] **E1.4 Reglas nuevas de comportamiento.** Hecho el 28-12-2026. Propuesta detallada en «Reglas nuevas: propuesta».
  - [x] **Primer bloque** (27-12-2026): a1, a2, a3, c1 y f2. **23 de 51**, dos más de lo previsto, con el mismo ruido y las mismas campañas.
    Detalle y límites en [v4-reglas-propias.md](v4-reglas-propias.md).
  - [x] **Segundo bloque** (28-12-2026): las otras once, tres de ellas secuencias. **38 de 51** con alerta y **45** con señales, una menos de
    lo previsto. Mismo ruido (0,06), 0 en DEDALE y las mismas campañas. Se cargan 2.871 reglas.
  - **34 sin contar las cuatro que solo se han visto en APT29** (2.A.4, 3.A.1, 8.C.3 y 9.C.2).
  - *Límite:* es un techo. Las reglas se han escrito mirando esta misma grabación, y el ruido de cuatro de ellas está sin medir.
- [ ] **E1.5 Rareza (P4).** Frecuencia de cada pareja padre–hijo, de cada proceso con conexión y de cada carpeta de escritura, aprendida en
  COMISET, parte de ajuste. Es una señal, nunca una alerta.
  - APT29 no trae días normales de sus equipos, así que ahí se usa la frecuencia general y no la de cada equipo. Se declara como límite.
  - Se mide contra las 105 campañas falsas que abrió la v3.
- [x] **E1.6 La v4 en el sistema completo** (27-12-2026). Lee de Redpanda, publica en temas propios y se guarda en ClickHouse, junto a la v2.
  - **Las mismas alertas, una a una,** en las 209 capturas, también matando 12 procesos a mitad de la carga.
  - Una alerta se puede consultar en **1,1 s como mucho** en los dos momentos más cargados de APT29.
  - Un proceso admite 2.960 registros/s, y cuatro, 5.475. Con seis no se gana más: una partición lleva casi la mitad de los registros.
  - **RSigma, descartado:** las reglas son la mitad del trabajo, así que como mucho lo doblaría.
  - El portal, el grafo y la priorización siguen con la v2. Detalle y límites en [v4-sistema.md](v4-sistema.md).
- [ ] **E1.7 Secuencias.** Con los tipos de correlación de Sigma (`event_count`, `value_count`, `temporal`, `temporal_ordered`) sobre las
  señales:
  - Ráfaga de descubrimiento: varias órdenes distintas del mismo proceso en pocos minutos (4.B.1, 14.B.2).
  - Inicio de sesión remoto, copia de un ejecutable y servicio que lo lanza (8.C.1).
  - Un proceso señalado que escribe un fichero o abre conexión (3.A.1, 3.B.3, 11.A.13, 17.B.2).
  - *Se espera:* hasta 7 más, también **estimación**.
  - *Se para si:* abre una sola campaña en COMISET o en la línea base propia. Es lo que descartó la v3.
- [ ] **E1.8 Riesgo por proceso y equipo.** Una puntuación que suma, en ventanas de una hora, el nivel de la regla, la variedad de reglas y
  tácticas y la rareza. Sube por el árbol de procesos solo desde alertas altas o críticas.
  - Se compara con ordenar solo por gravedad y con la variedad de F6. Si no las supera, no entra.
  - Ordena y agrupa. **No abre campañas ni cuenta en la medida estricta.**
- [x] **E1.10 Órdenes disfrazadas.** Hecho el 29-12-2026. El motor mira también la orden sin comillas, espacios, `^`, letras raras ni Base64. Solo
  puede añadir alertas.
  - De 1.209 órdenes de ataque con hasta tres disfraces, 392 pasaban sin ninguna alerta. Ahora no pasa ninguna.
  - Siguen las 53 campañas correctas, entran 2 nuevas y el ruido es el mismo en COMISET y en DEDALE. Detalle y límites en
    [v4-ordenes.md](v4-ordenes.md).
- [ ] **E1.9 Medida final del bloque.** Todo congelado, una vez: APT29, APT3, COMISET parte de comprobación y DEDALE si se aprueba. La
  reserva de Splunk se abre en E7, con el resto de bloques terminados.
  - *Propuesta del 28-12-2026:* hacerla a la vez que E3.6, para abrir una sola vez los mismos datos ([motivo](e3-deteccion-mixta.md#qué-decide-javier)).

#### ¿Sirve una versión más nueva de Sigma?

**No para subir APT29. Sí para mantener las reglas al día.** Comparada el 26-12-2026 nuestra copia, de julio, con la rama principal de
SigmaHQ del 22-12-2026 (`7e5653f`):

| Reglas de Windows cargadas | Acciones, julio | Acciones, diciembre |
|---|---:|---:|
| Las siete carpetas de hoy | 16 | 16 |
| Todas las de Windows | 19 | 19 |
| Más caza y amenazas emergentes | 25 | 25 |

- **Qué trae.** 30 reglas nuevas, 2 menos y 159 corregidas. Una de las corregidas es de las 7 que hemos retirado.
- **Ninguna acción nueva, tampoco ninguna perdida.** Las otras **26 acciones no las cubre ninguna regla pública de Sigma**, ni antes ni
  ahora.
- **Elastic** tiene 537 reglas de Windows y varias ideas cercanas, pero su licencia y su lenguaje no permiten copiarlas. Se citan como
  origen.
- **Hecho en E1.2,** en una copia aparte y fijada a ese commit. La copia de julio se queda para la v2.

#### Reglas nuevas: propuesta

**Hechas.** Era la única forma de pasar de 25. Hay un borrador medido de cada una en
`data/borradores-reglas/`, que no se versiona.

| | Qué detecta | Acciones | Otras capturas | Ruido en COMISET |
|---|---|---|---:|---:|
| **a1** | Un programa en una carpeta del usuario se conecta a un puerto que no es web | 1.A.3 | 29 | 0 |
| **a2** | Ese programa abre una consola | 1.B.1 | 24 | 0 |
| **a3** | PowerShell ejecuta código guardado en un flujo alternativo | 11.A.1 | 1 | 0 |
| **c1** | Llega por la red un ejecutable a una carpeta temporal | 8.B.1 | 1 | 0 |
| **d2** | Servicio nuevo con el programa en una carpeta impropia | ninguna | 2 | no medible |
| **e1** | Un programa temporal borra ficheros del usuario | 9.C.2 | 13 | 7 |
| **f2** | Un intérprete deja un documento en `Windows\Temp` | 17.B.2 | 2 | 0 |
| **b1** | Búsqueda de documentos por varias extensiones a la vez | 2.A.1, 9.B.2 | **0** | no medible |
| **b2** | PowerShell comprime la carpeta del usuario | 2.A.4 | **0** | no medible |
| **b3** | Un intérprete crea un comprimido en la carpeta del usuario | 2.A.5, 4.A.1, 7.B.2, 9.B.5 | **0** | 0 |
| **c2** | Un programa temporal suelta otro ejecutable temporal | 9.A.1, 9.A.2 | **0** | 1 |
| **d1** | Un servicio o PsExec lanza un programa temporal | 8.C.3 | **0** | 0 |
| **f1** | Un salvapantallas (`.scr`) escribe un fichero | 3.A.1 | **0** | 0 |
| **m1** | Servicio nuevo cuyo programa se acaba de crear | 5.A.1 | 1 | no medible |
| **m2** | Arranca un servicio instalado hace menos de tres días | 10.A.1 | 3 | no medible |
| **m3** | El mismo programa se crea, se ejecuta y se borra en dos horas | 9.C.1, 9.C.4 | 2 | 15 |

La tabla es la del borrador. Las cifras definitivas están en [v4-reglas-propias.md](v4-reglas-propias.md).

«Otras capturas» cuenta las de desarrollo, sin APT29, en las que salta sobre un programa del ataque, comprobado uno a uno. El
ruido son alertas en 1.269 horas de equipo. Las tres
últimas son secuencias de Sigma y usan la memoria del servicio de la v4; las otras trece, reglas normales.

**Lo que dice el borrador:**

- **Generalizan más de lo esperado.** a1 y a2 cazan las balizas (`beacon.exe`) de otro laboratorio, que no se miró al escribirlas.
- **Once de las 21 acciones dependían de reglas que solo cazaban algo en APT29** (b1, b2, b3, c2, d1 y f1). Al reescribirlas, b3 y c2 saltan
  en otras capturas. Quedan cuatro acciones sin confirmar, que se cuentan aparte.
- **El ruido es bajo, pero la prueba es débil.** Son 23 alertas en total, pero COMISET solo tiene 1.398 conexiones y nada de PowerShell ni
  de servicios.
- **Ya se ven las excepciones que harán falta.** En las capturas de ataque también saltan con programas normales: Winlogbeat (a1 y d1),
  BGInfo (e1), Windows Defender (d2) y dos actualizadores (m3).
- **a1 repite.** Da 349 alertas en APT29, 348 de un mismo programa. Resuelto: una por hora para el mismo proceso y destino.
- **Qué las esquiva.** Cambiar el nombre o las mayúsculas no engaña a a1, a2, a3, c1, c2 ni e1. A b3, d1 y f2 las engaña renombrar el
  intérprete o el servicio; a b3, c1, c2, f1 y f2, cambiar la extensión; y a casi todas, usar una carpeta que no esté en la lista. Para la
  extensión puede servir el evento 29 de Sysmon, que avisa de cada ejecutable nuevo en formato PE: hay que probarlo en el laboratorio.
- **Descartadas:** una versión de c2 que incluía `ProgramData` (125 alertas, casi todas de antivirus) y otra de c1 para cualquier carpeta.

**De dónde sale cada idea.** ATT&CK: T1571 (a1), T1204.002 y T1059 (a2), T1564.004 (a3), T1570 (c1), T1569.002 (d1), T1543.003 (d2, m1, m2),
T1070.004 (e1, m3), T1074.001 (f2), T1083 y T1119 (b1), T1560.001 (b2, b3), T1105 (c2) y T1027.003 (f1). Elastic tiene reglas emparentadas
con a2, b1, b2, b3, c1, d1 y e1.

**Orden propuesto.** Cada bloque, en su rama y con su medida:

1. ~~**Primer bloque: a1, a2, a3, c1 y f2.**~~ Hecho: de 16 a 23. f2 ya no mira la extensión y ve también 9.A.1 y 9.A.2, aunque solo porque
   el programa del ataque se llama `python.exe`. c2 sigue haciendo falta.
2. **E1.1, E1.2 y E1.3**, como estaba previsto. Suman cuatro alertas de reglas públicas y traen los registros que faltaban. **Hecho.**
3. ~~**Las tres con memoria**, m1 a m3.~~ Hecho, dentro del servicio y no en Flink.
4. ~~**Las que faltan, confirmadas o no.**~~ Hecho. La máquina del laboratorio ya no existe, así que no se han podido grabar. Se cargan
   como alerta, igual que las públicas, y sus acciones se cuentan aparte.

Cada regla va en `detection/rules/windows/` con su cita, un registro que la dispara, uno normal que no y una evasión. Las dos pruebas de
E1.0 se le aplican igual que a las de Sigma. Los umbrales de ruido se fijan antes de medir. Se mantiene la comparación prevista: un modelo
propone reglas solo con la descripción de la técnica, **nunca con la captura**.

#### A dónde se puede llegar

| Hasta | Acciones de 51 | Seguridad de la cifra |
|---|---:|---|
| v2 | 13 (25 %) | Medido |
| E1.0 | 16 (31 %) | Medido |
| E1.4, primer bloque | 23 (45 %) | Medido |
| E1.2 | 26 (51 %) | Medido. Con señales, 31 |
| E1.3 | 25 (49 %) | Medido, con la misma vara para todas las reglas. Con señales, 32 |
| E1.4, sin las cuatro que solo se han visto en APT29 | 34 (67 %) | Medido |
| **E1.4 completo, hoy en la v4** | **38 (75 %)** | **Medido. Con señales, 45** |

- **Las dos últimas filas son un techo.** Las reglas se han escrito sabiendo qué faltaba en esta grabación. Lo que vale como prueba es la
  reserva sellada, en E7, y ahí la cifra bajará.
- **No se promete 51.** Quedan fuera 4.B.1, 14.B.2 y 8.C.1, que dependen de secuencias (E1.7). Dos acciones (11.A.9 y 12.A.1) no se
  distinguen de un uso normal. Una regla para ellas solo serviría para la foto.
- **Referencia externa.** En la evaluación de MITRE con APT29, los 21 participantes detectaron de media la mitad de los pasos por encima de
  la simple telemetría (Shen et al., 2024). Orienta, pero no se compara directamente: eran 134 pasos y con otra forma de puntuar.
- **Lo que más pesa ante el tribunal** no es el número suelto, sino la escalera: qué aporta cada pieza y cuánto ruido cuesta.

#### Qué cambia en la memoria

Pendiente de que Javier lo apruebe. Hoy son correctas las 13 de 51, pero hay dos afirmaciones que matizar:

- «2.093 reglas» son las cargadas. **Pueden saltar 1.596.** Aparece en Desarrollo, Resultados, el anexo del pilar A y la presentación.
- El ruido de 0,95 alertas por equipo y hora en COMISET es cierto para la v2 en aquella muestra de 50,6 horas, pero 39 de sus 48 alertas
  vienen del error de traducción. En las 1.269 horas de ajuste, la v2 da 2,59 y la v4, 0,57.

### E2 · Linux

**Pregunta:** ¿los patrones por técnica sirven en otro sistema sin tocarlos?

- [x] **E2.1** Mapeador de `auditd` y de autenticación (sshd, sudo). Cargan 248 reglas Sigma de Linux. [Detalle](v4-linux.md).
- [x] **E2.2** Desarrollo con CAM-LDS escenario 1: de 27 pasos, 9 con alerta y 3 con la de su técnica, sin ajustar nada.
- [x] **E2.3** P1 y P3 con las mismas consultas. P3 da 4 campañas, solo una por una escalada real. P1 da 5 al añadir la regla de
  `/etc/shadow` y ninguna sin ella.
- [ ] **E2.4** Reserva: CAM-LDS escenario 3 y las cuatro capturas de AttackMate. Ruido: AIT `russellmitchell`, que da cero pero
  no guarda procesos.
- [x] **E2.5** CasinoLimit, las 75 partidas de ajuste: de 2.218 acciones etiquetadas por personas, 209 con alerta y 13 con la de su técnica.
- [x] **E2.6** Lector corregido y 63 reglas propias, ajustadas con esas 75: de 13 a 178 acciones con alerta de su técnica. En Tracee, sin mirar,
  de 5 a 37 de 205. P3 pasa de 3 a 27 partidas. El método queda en [integrar-datos.md](integrar-datos.md).
- [x] **E2.7** Las 65 partidas de evaluación, abiertas una vez el 02-01-2027: de 2 a 190 de 1.965 acciones con alerta de su técnica (9,7 %). P3 sale
  en 25 de las 32 partidas con escalada.
- [x] **E2.8** Servicio de Linux con avisos agrupados y dos reglas que cuentan intentos de fuerza bruta. Probado con Redpanda, Flink y ClickHouse, matándolo a
  mitad. Las acciones detectadas no cambian. Falta el agente que envíe los registros. [Detalle](v4-linux.md#el-servicio-e28).

Todo está ya descargado.

### E3 · Detección mixta: dos modelos junto al motor

**[Plan completo](e3-deteccion-mixta.md)** y [datos, modelos y equipo](e3-datos-y-modelos.md) · 28-12-2026. Orden y modelos, confirmados por Javier.

**Pregunta:** ¿cuántos ataques que el motor no ve recuperan dos modelos encendidos a su lado, con cuánto ruido, y cuántos más que un programa sin
modelo?

Un modelo rápido, el **vigía**, lee una ficha de cada proceso que hace algo nuevo. Uno grande, el **analista**, investiga lo que le pasa el
vigía: dice si es un ataque, con qué registros lo prueba y qué medida tomaría. Decide una persona. Los modelos solo suman: nunca cierran ni
ocultan una alerta del motor.

**Es viable, y lo difícil es el ruido.** Medido sin modelos: 3,7 fichas por equipo y hora en COMISET y 39 en DEDALE. Al vigía le llegaría la
ficha de 12 de las 13 acciones de APT29 sin alerta y la de entre el 61 % y el 69 % de los ataques de prueba en los que, al apagar las reglas
que los veían, el motor ya no avisa de ese proceso. Pero de las fichas normales solo puede acabar en aviso una de cada 61 en COMISET y una de
cada 652 en DEDALE.

- [ ] **E3.0 Lista de huecos reales.** Las capturas de ataque que la v4 no ve, revisadas registro a registro.
- [ ] **E3.1 Lo común.** La ficha, el filtro de lo nuevo, un solo punto de acceso a los modelos con las respuestas guardadas y casos inventados.
  El protocolo queda fijado en el repositorio antes de medir.
- [ ] **E3.2 El vigía.** El modelo rápido frente a la rareza (E1.5), con el mismo número de casos.
- [ ] **E3.3 El analista.** El modelo grande investiga, cita sus pruebas y propone una medida de una lista cerrada. No se ejecuta nada.
- [ ] **E3.4 En directo.** APT29 a su velocidad real: retraso, cola, fallos y portal.
- [ ] **E3.5 [Del hueco a la regla](e3-del-hueco-a-la-regla.md).** Un agente convierte en una regla Sigma lo que encuentran los modelos, y el
  motor la juzga. Un programa sin modelo ya ve el **46 %** de los demás ataques sin hacer ruido en DEDALE, y copiar la orden, el 9 %.
- [ ] **E3.6 Prueba final,** una sola vez y a la vez que E1.9: la v2, la v4, la v4 con los modelos y la v4 con las reglas nuevas.

Se miden los ataques recuperados con su intervalo, el ruido, el retraso (p50 y p95), el coste, las respuestas válidas y si se repiten.
**Opcional:** ordenar las alertas de otro motor y afinar el vigía.

**Modelos.** El analista, GPT-OSS-20B por API, con los proveedores de TrazIA-3D. Para el vigía se compara Jev, que paga Javier, con modelos
abiertos que caben en el portátil o en un equipo prestado. El ensayo entero costaría menos de 25 dólares. Laya, Kev 4B y Rizzo Flow no entran, ni
Instructor y Outlines: dan forma a la respuesta de un modelo, pero no deciden. [Datos, modelos y equipo](e3-datos-y-modelos.md).

### E4 · Más ataques y sistemas

- [ ] **E4.1 Denegación de servicio.** Orion 2026, con el reparto ya fijado en FA.5: calibrar con los días 2 y 3, evaluar con 4 y 5,
  falsas alarmas en el 1. Un detector por ventanas en Flink, no un patrón de secuencia. **Paso 1 de 4 hecho el 02-01-2027:** datos
  leídos y protocolo fijado. [Detalle](e4-dos.md).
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

**Equipo.** Las tandas largas de E5.3 y E5.4 necesitan una máquina que no sea el portátil. Se pide a la tutora en la próxima reunión
([qué y por qué](e3-datos-y-modelos.md#qué-equipo-pedir-a-la-tutora)).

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

De febrero a mayo hay prácticas. Si falta tiempo se recorta en este orden: E4.4, E4.3, E3.5, E5.5, E4.2 y E3.4.
**No se recortan** E0, E1.0–E1.4, E1.7, E2 ni E5.1–E5.4.

Quedan detrás, sin fecha: respuesta reversible (D4.4–D4.8), correo (FC), HydraDB (FB.2), copiloto, ML-4 y Wazuh (B5).

## Lo que tiene que decidir Javier

1. ~~La vía B del modelo.~~ Aprobada el 26-12-2026.
2. ~~La reserva de Windows.~~ Descargada y sellada el 26-12-2026. Queda decidir si se hace otra sesión de laboratorio para campañas.
3. **E1.** ~~Empezar por E1.0.~~ ~~El primer bloque de reglas nuevas.~~ ~~E1.1.~~ ~~E1.2.~~ ~~E1.3.~~ ~~La misma vara para las reglas antiguas.~~ ~~E1.4.~~ ~~E1.6.~~ Hechos.
   Lo siguiente es **E1.7** (secuencias) o **E1.5** (rareza). La v4 ya aguanta en Kubernetes la carga de E5, en la rama `feat/e5-v4`.
4. ~~Descargar DEDALE.~~ Hecho el 27-12-2026. ~~evtx-baseline, SOCBED y ATLASv2.~~ Hecho el 28-12-2026. Casi no traen
   PowerShell normal: para medir ese ruido hace falta una sesión propia.
5. **Corregir en la memoria** las reglas que pueden saltar y el origen del ruido de COMISET.
6. **Instalaciones y descargas**, cada una en su paso: `kind`, `kubectl`, Helm, KEDA, H2O Lightning 4B, Qwen3-8B y el
   conjunto de macOS.
7. **Claves de API.** OpenRouter y Groq, las de TrazIA-3D, para el analista. La de Jev, para comparar: la paga Javier, con un
   tope de 10 dólares. Las pone él y viven solo en el servidor.
8. **Detección mixta:** las cuatro decisiones que quedan de [su plan](e3-deteccion-mixta.md#qué-decide-javier). **E0.1** está hecho.
   **E1.10**, que el motor mire también las órdenes limpias de disfraces, también. Lo siguiente es **E3.0**, la lista de huecos reales.
9. **Revisión de enero.** Añadir a los 117 casos las 20 campañas nuevas de la v4 (18, y 2 de E1.10), que nadie ha revisado. Hay que preparar antes ese segundo lote.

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
- **Versión de Sigma comparada.** Rama principal de SigmaHQ, commit `7e5653f` (22-12-2026): <https://github.com/SigmaHQ/sigma>. Última versión
  publicada, `r2026-07-01`. Evento 29 de Sysmon: <https://learn.microsoft.com/en-us/sysinternals/downloads/sysmon>.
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
