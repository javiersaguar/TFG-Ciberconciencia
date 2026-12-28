# E3 · Datos, modelos y equipo

**Estudio del 28-12-2026 para la [detección mixta](e3-deteccion-mixta.md).** Qué publican los trabajos parecidos, qué datos suyos nos sirven, qué
modelos comparar y qué equipo pedir. Ese mismo día se descargaron los tres primeros conjuntos. No se ha probado ni pagado ningún modelo.

## En pocas palabras

- **Datos.** Descargados **SOCBED**, **evtx-baseline** y **ATLASv2** ([qué traen de
  verdad](datos-en-disco.md#los-tres-conjuntos-del-28-12-2026)). Dan otras redes, muchos registros de Security y personas que trabajan de verdad.
  *Corregido al abrirlos:* aquí se decía que los dos primeros cubrían el PowerShell sin ataque, y apenas lo traen. Para eso hace falta una sesión
  propia.
- **Modelo grande.** GPT-OSS-20B por API, con OpenRouter: unos 3 dólares el ensayo entero.
- **Modelo rápido.** Jev costaría unos 6 dólares. Hay tres abiertos que deberían caber en el portátil, y otros más grandes que lo superan en una
  prueba general, si hay equipo prestado.
- **Equipo.** Conviene pedir dos cosas distintas: una GPU para los modelos y un servidor con núcleos y disco para E5.

## Qué publica cada trabajo

Citas según Semantic Scholar, 28-12-2026. Casi todos los de 2026 son *preprints*: sirven para situar la idea, no como prueba.

| Trabajo | Citas | Publicado | Datos | Código |
|---|---:|---|---|---|
| [Microsoft, DTDA](https://arxiv.org/abs/2605.20896) | 5 | *Preprint* | Privados | No |
| [Jev-IDS](https://arxiv.org/abs/2610.01079) | 0 | *Preprint* | NSL-KDD, de red y antiguo | [Sí](https://github.com/jev-sec/jev-ids), MIT, con sus instrucciones |
| [IDS en la nube](https://arxiv.org/abs/2605.15889) | 1 | *Preprint* | CICIDS2018, de red, y otros sintéticos | No |
| [Canale](https://arxiv.org/abs/2611.33470) | 1 | *Preprint* | LANL, DARPA TC y simulados | Sí, sin licencia |
| [Lin et al.](https://arxiv.org/abs/2404.13402) | 7 | DSN 2024, suplemento | Privados | No |
| [SHIELD](https://arxiv.org/abs/2507.10873) | 13 | *Preprint* | DARPA E3, **ATLASv2** y **NodLink** | Prometido, sin enlace |
| [ProvAgent](https://arxiv.org/abs/2603.09358) | 3 | *Preprint* | DARPA E3 y E5, OpTC | El enlace no existe |
| [Hammar et al.](https://arxiv.org/abs/2508.05188) | 25 | NDSS 2026 | Propios, publicados | [Sí](https://github.com/Kim-Hammar/llm_incident_response_ndss26), con el modelo |
| [OCR-APT](https://arxiv.org/abs/2510.15188) | 42 | ACM CCS 2025 | DARPA TC3, OpTC y **NodLink** | Sí, Apache-2.0 |
| [AdaptiveLog](https://arxiv.org/abs/2501.11031) | 29 | ACM TOSEM | Registros de sistemas, sin ataques | Sí |
| [Modelos pequeños en Windows](https://arxiv.org/abs/2606.18190) | 1 | *Preprint* | 870 sesiones con Sysmon y PowerShell | Anunciado, sin enlace |
| [AuditBench](https://arxiv.org/abs/2606.10281) | 6 | *Preprint* | 51 escenarios etiquetados | Sí, sin licencia |

- **Los que más pesan para citar** son OCR-APT, AdaptiveLog y Hammar. AdaptiveLog es el precedente publicado de nuestra idea: un modelo pequeño
  resuelve lo fácil y pasa lo difícil a uno grande, aunque con registros de fallos y no de ataques.
- **El más parecido en datos,** el de los modelos pequeños en Windows, sería muy útil. Dice que los publica y no se ha encontrado dónde. Se puede
  escribir a sus autores.
- **De Jev-IDS se aprovecha el código:** cómo pregunta a Jev y cómo elige el corte.

## Qué datos nos sirven

| Conjunto | Qué trae | Tamaño y licencia | Para qué | Decisión |
|---|---|---|---|---|
| **[SOCBED](https://github.com/fkie-cad/socbed-eval-acsac-2021)**, ACSAC 2021, 34 citas | Windows 10 con Sysmon, usuarios simulados y varios ataques. 20 ejecuciones de unos 60 minutos; otras 20 van sin Sysmon | 78 MB, 1,3 GB abierto. MIT | Ataques en otra red. **La v4 ya lee su formato** | **Descargado** |
| **[evtx-baseline](https://github.com/NextronSystems/evtx-baseline)** | Siete Windows de prueba (7, 10, 11 y Server 2022) con programas que se instalan y un uso básico, sin ataques. Sysmon, PowerShell y Security | 621 MB. Apache-2.0 | Ruido de Security y Sysmon en varias versiones | **Descargado** |
| **[ATLASv2](https://arxiv.org/abs/2401.01341)**, 13 citas | Dos Windows 7 en los que dos investigadores trabajan de verdad cuatro días. El quinto, diez ataques. Sysmon y Security | 12 GB, 172 abierto. Sin licencia escrita | Tercera red para el ruido, con **personas y no guiones** | **Descargado**, con lo útil ya separado |
| **[NodLink](https://github.com/PKU-ASAL/Simulated-Data)**, NDSS 2024, 124 citas | Windows 10 y Server 2012 con APT29, Sidewinder y FIN6 | Unos 220 MB los de Windows. Solo investigación | Más campañas de APT | Si hace falta: formato propio, sin lector |
| [BOTSv1](https://github.com/splunk/botsv1) de Splunk | Sysmon y Security de una empresa ficticia atacada | 145 MB y 4 GB. CC0 | Otra red | Opcional: no dice qué registro es ataque |
| [OpTC](https://arxiv.org/abs/2103.03080) de DARPA, 66 citas | 500 equipos con Windows 10, seis días | 1 TB. Dominio público | Escala, para E5 | Solo con equipo prestado. No es Sysmon |

- **No sirven:** NSL-KDD y CICIDS2018, que son de red; DARPA E3 y E5, casi todo Linux y BSD; LANL, sin órdenes; y los privados.
- **Cuidado con SOCBED.** Las 20 ejecuciones repiten el mismo guion: son unas 20 horas, pero poca variedad. No viene etiquetado. De PowerShell
  solo trae siete guiones distintos: seis preparan el laboratorio y uno es el ataque. Sus alertas Sigma ya se usaron en F6 dentro de otro
  conjunto; sus registros, no.
- **Cuidado con evtx-baseline.** Son equipos sueltos que instalan muchos programas en pocas horas, así que vale para saber qué reglas saltan, no
  cuántas alertas daría una empresa al día. De PowerShell trae 139 guiones. SigmaHQ ya prueba con él sus reglas públicas, así que con ellas hará
  poco ruido. Mide sobre todo las reglas propias y las fichas.
- **Cuidado con ATLASv2.** Los diez ataques se parecen mucho, no trae PowerShell y su Sysmon solo apunta cuándo empieza y acaba cada proceso.
  Vale más por su actividad normal.
- **[COMIDDS](https://fkie-cad.github.io/COMIDDS/)** es el catálogo que conviene citar para justificar la elección.

## El modelo grande, por API

La lista es la de TrazIA-3D. El ensayo son unas 10.700 investigaciones: tres variantes, tres repeticiones y unos 1.200 casos cada una.

| Proveedor | GPT-OSS-20B | Dólares por millón, entrada y salida | Ensayo entero | Gratis |
|---|---|---:|---:|---|
| **OpenRouter** | Sí | 0,03 y 0,13 | **3 $** | No para este modelo |
| Groq | Sí, el más rápido | 0,17 y 0,36 | 14 $ | 100 peticiones y 200.000 *tokens* al día: unos 29 casos |
| Cloudflare | Sí | 0,20 y 0,30 | 15 $ | Unos 76 casos al día |
| NVIDIA | **Lo está retirando** | — | — | — |
| Gemini y Mistral | No, tienen los suyos | — | — | Valdrían como segunda opinión |

- **Propuesta: OpenRouter, y Groq de repuesto.** Los planes gratuitos bastan para montar y depurar, no para medir.
- **Hay que fijar quién sirve el modelo.** OpenRouter reparte entre varias empresas, y el mismo modelo puede contestar distinto en cada una.
- **GPT-OSS-120B** costaría unos 9 dólares el ensayo entero. Merece una comparación: diría si el límite es el tamaño del modelo.

## El modelo rápido: Jev frente a los demás

El ensayo son 14.810 fichas de 1.500 *tokens*, con tres repeticiones y dos variantes, con y sin señales del motor.

| Modelo | Puntos en [SO-Arena](https://arxiv.org/abs/2611.15777) | Licencia | Dónde corre | Ensayo por API |
|---|---:|---|---|---:|
| **[Jev 1.16](https://docs.typesafe.ai/models)** | 60,4 la 1.14 | Cerrado | Solo API | **6 $** |
| **[H2O Lightning 4B](https://huggingface.co/h2oai/h2o-lightning-4b)** | 54,9 | Apache-2.0 | **Portátil:** 4,5 GB en 8 bits | — |
| [Decider Flash 1.3, 4B](https://huggingface.co/perplexity-ai/pplx-decider-flash-v1.3) | 52,0 la 1.2 | Apache-2.0 | **Portátil:** 4 GB en 6 bits. También API | 1,3 $ |
| [StartLux Instant 4B](https://huggingface.co/startlux-models/StartLux-Decision-v1.1-4B-Instant) | 59,0 | CC BY-NC 4.0 | **Portátil:** 4,5 GB en 8 bits | — |
| **[Decider 1.3, 27B](https://huggingface.co/perplexity-ai/pplx-decider-v1.3)** | **66,7** la 1.2 | Apache-2.0 | **Equipo prestado:** unos 17 GB en 4 bits y 28 en 8. También API | 2,7 $ |
| [KnowLine 31B](https://huggingface.co/PelaAI/KnowLine-31B-Gen2) | 70,2 la Gen1 | Apache-2.0 | Equipo prestado | — |

- **Jev no es caro para el ensayo.** Lo caro sería dejarlo siempre encendido: para 500 equipos, entre 85 dólares al mes con las fichas de COMISET
  y 900 con las de DEDALE.
- **Jev 1.16 está a mitad de precio** hasta el 31-12-2026. Las cuentas usan el normal, 0,042 dólares por millón. A favor para un TFG: la empresa
  se compromete a mantener esa versión hasta diciembre de 2028, así que se podrá repetir.
- **El portátil va justo.** La GPU tiene 8 GB y Windows ocupaba 3 al medirlo. Ninguno se ha probado en ella.
- **Los puntos de SO-Arena son de tareas generales,** no de seguridad. Ordenan a quién probar antes, no quién ganará aquí. Kev 4B (46,1) y Laya
  (30,9) quedan fuera, y Laya además cambia de respuesta al reordenar las opciones.

**Cómo se comparan.** Primero, una clasificatoria con casos que no están en el examen: Jev, los tres del portátil y Decider 27B por API. Al
examen pasan solo **Jev, el mejor abierto y la rareza sin modelo**. Si pasaran todos, el mejor lo sería en parte por suerte. Se anotan los
ataques recuperados, el ruido, el tiempo por ficha, el coste y si contesta igual al cambiar el orden de las opciones.

**Topes de gasto propuestos:** 10 dólares para el rápido y 15 para el grande.

## Qué equipo pedir a la tutora

Son dos necesidades distintas y pueden ser dos máquinas.

| Para qué | Qué hace falta | Por qué |
|---|---|---|
| **Modelos, mínimo** | GPU de 24 GB | Cabe GPT-OSS-20B (12 GB) o Decider 27B en 4 bits (17 GB), de uno en uno |
| **Modelos, ideal** | GPU de 48 GB | Los dos a la vez, que es la idea completa sin mandar nada fuera |
| Modelos, si sobra | 80 GB o más | GPT-OSS-120B pesa 63 GB |
| **E5, 500 equipos** | 32 núcleos, 64 GB de memoria y 1 TB de disco rápido | Son 16.000 registros por segundo, cinco veces lo medido en el portátil |
| **E5, fallos** | Tres máquinas, o tres virtuales | Para apagar una y ver que no se pierde nada |

- **De dónde salen los 32 núcleos.** La v4 procesó 3.202 registros por segundo con 1,8 núcleos de media y 3,7 como mucho. Cinco veces más serían
  9 y 19, si crece en proporción, que es justo lo que E5 tiene que comprobar.
- **De dónde sale el disco.** Una hora a ese ritmo son 58 millones de registros. Con lo que E5.2 reservaba por registro, unos 250 GB.
- **Por qué no vale el portátil.** Las tandas duran horas, cambian con el perfil de energía y no dejan usarlo para otra cosa.

**Preguntas para la reunión:**

1. ¿Puede el RSTI prestar una GPU de 24 GB o más, de febrero a mayo, con acceso remoto?
2. ¿Y un servidor, o tres máquinas virtuales, para las tandas largas de E5?
3. ¿Se pueden instalar Docker y Kubernetes en esas máquinas?
4. ¿Le parece bien comparar con Jev, que es cerrado y lo pagaría Javier? El núcleo del TFG seguiría siendo abierto.

**Si no hay equipo,** nada se para: el modelo grande va por API, el rápido en el portátil o por API, y E5 se queda en lo que ya demostró.

## De dónde salen las cifras

- **Precios:** catálogos públicos de OpenRouter y Vercel, y páginas de Cloudflare, Groq y TypeSafe, 28-12-2026. El de Groq de pago es el que da
  Vercel. Cambian a menudo: se vuelven a mirar antes de gastar.
- **Tamaños:** los de los ficheros en Hugging Face. Los de Decider 27B en 4 y 8 bits se calculan con la misma reducción que H2O Lightning. A
  todos hay que sumarles la memoria de trabajo.
- **Volumen de fichas y coste por caso:** los del [plan](e3-deteccion-mixta.md#fuentes), con 6.000 *tokens* de entrada y 800 de salida por
  investigación.
- **E5:** medidas del 27 y el 28-12-2026, en la rama `feat/e5-v4`, y la tabla de tamaños del [plan de extras](plan-extras.md).
