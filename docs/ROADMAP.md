# ROADMAP — Plan de trabajo detallado

**Proyecto:** Plataforma de conciencia cibersituacional — detección de ataques multi-etapa, grafo de ataque razonado y priorización explicable
**Autor:** Javier Saguar Antona · Grado en Ingeniería y Sistemas de Datos, ETSIT-UPM
**Horizonte:** agosto 2026 → defensa junio 2027
**Última actualización:** 2026-12-25 · *(rev. 21 — v3 medida y no adoptada, F7 en la memoria, API para todos los datos y orden de los extras. rev. 20 — modelos por API de momento. rev. 19 — aviso por correo como extra, FC. rev. 18 — prueba independiente de APT3 en F7. rev. 17 — portal rehecho: todas las pantallas leen la API. rev. 16 — P10 de F7 medida y verificada. rev. 15 — P5 y P9 de F7 reproducidas. rev. 14 — cobertura de F7 y revisión de etiquetas. rev. 13 — Zenit y consolidación de F7. rev. 11 — Demo Lab, catálogo, pruebas de carga y guion de defensa con dos dispositivos. rev. 10 — plan hasta el **MVP del 05-02-2027**: F6, F7 y F8 recortadas a su núcleo, memoria al día y presentación; nueva fase FB con HydraDB, Jev y el agente detector, **sin compromiso**. rev. 9 — DoD de F5 cumplido: ML-3 evaluado (resultado negativo para los modelos aprendidos) y bucle neurosimbólico funcionando. rev. 8 — F5: parte simbólica cumplida (grafo, Datalog con rutas explicables, GDS y Dagster). rev. 7 — F5 replanificada; rev. 6 — ajuste v2 adoptado tras COMISET LAB y el laboratorio propio; OpenCTI decidido (plan B como capa CTI); ML-2 aumentado adoptado; DoD de F4 cumplido en el código)*

---

## 0. Cómo usar este documento

- Este archivo es el **plan**; `BITACORA.md` (repo `tfg-memoria`) es la **memoria** de lo que se hizo y por qué.
- Cada fase tiene: **objetivo · prerrequisitos · pasos · entregables · criterios de aceptación (DoD) · riesgos**.
- Si un paso se atasca más de ~2 sesiones, aplica el plan B de esa fase y sigue.
- Marca el progreso editando los `[ ]` → `[x]`.
- **Núcleo defendible:** F1–F3 + F5 + F7. Lo demás se recorta si el calendario aprieta.

### Convención de prioridad

| Marca | Significado |
|---|---|
| 🔴 **CRÍTICO** | Sin esto no hay TFG. |
| 🟠 **IMPORTANTE** | Sube mucho la calidad. Se hace salvo emergencia. |
| 🟢 **OPCIONAL** | Valor añadido. Se recorta y pasa a "trabajo futuro". |
| 🧠 **ML** | Componente de aprendizaje automático. |

---

## 1. Punto de partida (a 30-07-2026)

### Hecho ✅

- **F0 — Entorno:** WSL2 + Ubuntu (systemd), Docker Engine, VS Code. Repo en GitHub privado, hook de autoría. Repositorio separado `tfg-memoria` para documentación.
- **F1 — Completa:**
  - Redpanda + Console (perfil `core`).
  - Normalización OCSF: ~20 tipos de evento Windows. **100 %** sobre el dataset de referencia
    (184/184, 0 DLQ) y **99,4 %** sobre apt29 day1 (195.197 de 196.081, 0 DLQ); el 0,6 %
    restante es cola larga con rendimiento decreciente claro.
  - ClickHouse con esquema híbrido (columnas + `raw` JSON) y sink funcionando.
  - Observabilidad: Prometheus (5 targets) + Grafana con 3 dashboards aprovisionados.
  - Flink 2.2.1 operativo; prueba de humo de `MATCH_RECOGNIZE` superada
    (hizo falta `table.exec.source.idle-timeout=5s` para desbloquear el watermark).
- **F2 — Completa** (ver detalle y pendientes reubicados en la propia fase):
  - pySigma 1.4.0 + **pipeline propia `detection/pipelines/ocsf-tfg.yml`** (3 desviaciones corregidas).
  - Evaluador en memoria: 2.093 reglas, **optimización 73×** medida.
  - Job de streaming `norm.events → det.alerts` + sink a `tfg.alerts`.
  - **apt29 day1: 741 alertas / 195.197 eventos (0,39 %), 4 hosts, 33 técnicas, 0 a DLQ.**
  - **Línea base de reducción de alertas (agrupación ingenua): 741 → 87 (88,3 %).**
  - Matriz de cobertura ATT&CK: 300 técnicas potenciales, 34 observadas (11,3 % de activación).
  - ML-1: Isolation Forest sobre ventanas de host, **AUC-ROC 0,995**; control solo-volumen **0,941**.
    10 experimentos en MLflow.
  - Laboratorio de emulación propio (VirtualBox + Sysmon + Atomic Red Team): dataset etiquetado
    de 14.895 eventos (14.765 benignos / 130 maliciosos) sobre 4 técnicas.
- **Memoria:** proyecto LaTeX compilando (54 pág.), con estado del arte y desarrollo hasta F1 redactados.

### Lo que falta

| Fase | Nombre | Prioridad | Estimación |
|---|---|---|---|
| **F3** | **Pilar A** — detección multi-etapa (CEP) + **secuencias 🧠** — ✅ **cerrada el 06-11-2026** | 🔴 | 3–4 sem |
| **F4** | Plano CTI + **extracción de TTPs con NLP 🧠** — ✅ **cerrada el 08-11-2026** | 🟠 | 4–5 sem |
| **F5** | **Pilar B** — grafo razonado + **GNN neurosimbólico 🧠** — ✅ **cerrada el 15-11-2026** | 🔴 | 4–5 sem |
| **F6** | **Pilar C** — priorización explicable + **scoring aprendido 🧠** | 🟠 | 2–3 sem |
| **F7** | [Evaluación cuantitativa](evaluation-protocol.md) · [consolidación](f7-consolidacion.md) · [P4 y revisión](f7-subpasos.md) · [P5 y P9](f7-presupuestos.md) | 🟡 | 2–3 sem |
| **F8** | Frontend SaaS | 🟢 | 3–4 sem |
| **FA** | Ampliación de la cobertura de detección (Linux, más ataques, datos propios) — **condicionada** | 🟢 | 2–4 sem |
| **FB** | Detección híbrida (Jev y agente) y comparativa con HydraDB — **extra, sin compromiso** | 🟢 | 2–4 sem |
| **F9** | Despliegue, memoria y defensa | 🔴 | 4 sem |

---

## 2. Estrategia de aprendizaje automático 🧠

> **Nota de revisión.** La versión anterior de este plan restringía el ML a inferencia sobre
> modelos preentrenados. Esa decisión se **revisa** por dos motivos: (i) el trabajo se
> presenta a un Grado en **Ingeniería y Sistemas de Datos**, y un componente de aprendizaje
> con entidad propia es coherente con la titulación; (ii) la línea de investigación de la
> tutora incluye NLP aplicado a informes de amenazas, con lo que el ML **acerca** el
> proyecto a su línea en lugar de alejarlo.

### 2.1 Principio rector

El ML se incorpora **allí donde aporta algo que las reglas y la lógica no pueden hacer**.
No se añaden modelos que dupliquen capacidades ya cubiertas: un clasificador que replique
lo que ya hace una regla Sigma sería peor que no ponerlo, porque añade opacidad sin ganar
detección.

### 2.2 Los cuatro componentes

| # | Componente | Fase | Qué aporta que no cubre lo simbólico | Prioridad |
|---|---|---|---|---|
| **ML-1** | Detección de anomalías sobre el flujo | F2/F3 | Las reglas detectan lo **conocido**; el modelo detecta lo **inusual sin regla escrita** | 🟠 |
| **ML-2** | Extracción de TTPs de informes (NLP) | F4 | Convierte texto narrativo en conocimiento estructurado; inabordable con reglas | 🟠 |
| **ML-3** | Aprendizaje sobre el grafo de ataque | F5 | Sugiere rutas **plausibles** que las reglas no derivan porque nadie las escribió | 🟠 |
| **ML-4** | Aprendizaje del modelo de puntuación | F6 | Sustituye pesos fijados a mano por pesos ajustados a datos | 🟢 |

### 2.3 El eje vertebrador: enfoque neurosimbólico

Los cuatro componentes no son añadidos sueltos: responden a una misma tesis, que es lo que
convierte el ML en una **aportación coherente** y no en un adorno.

> **Tesis.** El razonamiento simbólico (reglas Sigma, patrones CEP, reglas Datalog) aporta
> **precisión y explicabilidad**, pero solo cubre lo que alguien ha escrito explícitamente.
> El aprendizaje automático aporta **generalización**, pero es opaco. La combinación de
> ambos —**IA neurosimbólica**— permite que el sistema descubra lo que las reglas no
> capturan, manteniendo la capacidad de justificar sus conclusiones.

En la práctica, cada componente instancia esa tesis:

- **ML-1:** las reglas cubren técnicas documentadas; el detector de anomalías señala
  comportamiento raro sin regla asociada. La anomalía **no** genera alerta por sí sola:
  eleva la confianza de una campaña ya detectada o marca el evento para revisión.
- **ML-3:** Datalog deriva lo que es **posible** según las reglas de interacción; el modelo
  de grafo sugiere lo que es **probable** según la estructura observada. Toda ruta sugerida
  por el modelo se **verifica** después con el razonador antes de presentarse.
- **La explicabilidad se preserva** porque la capa simbólica siempre tiene la última
  palabra: el modelo propone, la lógica dispone y justifica.

### 2.4 Recursos de cómputo

Hardware disponible: **RTX 5070 Laptop (~8 GB VRAM)** + 64 GB RAM.

| Tarea | Viabilidad en local |
|---|---|
| Fine-tuning de modelos tipo BERT (~110M par.) | ✅ Horas |
| LoRA sobre modelos 7B cuantizados | ✅ Viable |
| GNN sobre grafos de la escala del proyecto | ✅ Trivial |
| Autoencoders / modelos secuenciales | ✅ Trivial |
| Isolation Forest y métodos clásicos | ✅ Trivial |
| Entrenar un LLM desde cero | ❌ No, ni es necesario |

**Planes B documentados** (no dependencias): Colab Pro puntual para un *fine-tune* mayor;
solicitud de acceso a GPU del departamento (se sabe de A4000 en algunos grupos). Ninguno es
necesario para el alcance planteado.

### 2.5 Regla de contención ⚠️

**El ML no puede canibalizar el núcleo.** Si en el punto de control de febrero el Pilar A o
el Pilar B no están cerrados, los componentes de ML se recortan por este orden:
**ML-4 → ML-1 → ML-3 → ML-2**. El último en caer es el de extracción de TTPs por su encaje
con la línea de la tutora.

---

## 3. Visión del producto

### 3.1 El TFG (núcleo académico)

Un pipeline de datos que:

1. **Ingiere** telemetría heterogénea de host y red en streaming.
2. **Normaliza** a esquema canónico (OCSF) con estado y *event time*.
3. **Detecta** técnicas individuales (Sigma) **y secuencias multi-etapa** (CEP), etiquetadas con ATT&CK.
4. **Complementa** la detección basada en reglas con **detección de anomalías 🧠**.
5. **Contextualiza** contra un grafo de CTI construido en parte con **extracción automática de TTPs 🧠**.
6. **Razona** sobre rutas de ataque (Datalog), **enriquecidas por aprendizaje sobre el grafo 🧠**.
7. **Prioriza** con puntuación descompuesta y explicable, **con pesos ajustados a datos 🧠**.
8. Se **evalúa** cuantitativamente, incluidos los componentes de aprendizaje.

### 3.2 La capa SaaS (F8) 🟢

Aplicación web multi-tenant: panel de situación, cola de incidentes priorizada, detalle con
desglose de la puntuación, explorador del grafo de ataque, matriz ATT&CK e informes.

### 3.3 Qué NO es

- ❌ No es un EDR: consume telemetría, no la genera en producción.
- ❌ No hace respuesta automática. Solo soporte a la decisión.
- ❌ No es un producto con SLA; es un prototipo de investigación.
- ❌ No pretende superar a un SIEM comercial en cobertura, sino demostrar una arquitectura concreta.

### 3.4 Líneas futuras del producto (fuera del alcance del TFG)

Ideas para un producto real, **no** trabajo del TFG. Se recogen para el capítulo de líneas
futuras de la memoria.

- **Más plataformas y fuentes** (04-11-2026). Fuera incluso de la fase FA; se citan como
  trabajo relacionado o futuro:
  - **macOS:** captura de evasión de Gatekeeper con osquery (`T1553.001`), como piloto
    pequeño una vez resuelto Linux;
  - **IoT:** IoT-23, flujos de Zeek etiquetados de botnets y tráfico benigno. Visibilidad
    solo de red;
  - **DARPA Transparent Computing:** grafos de **procedencia** (procesos, ficheros,
    conexiones). No es el grafo de ataque de F5, que es de alcanzabilidad estilo MulVAL, y
    exige un adaptador propio: como mucho, un fragmento.

  GoldenSAML (identidad híbrida: Windows, Azure AD y Microsoft 365) ya está en el clon de OTRF
  y en el conjunto de evaluación de F7.
- **Engaño (*deception*): señuelos gestionados por la organización** (idea de Javier,
  26-10-2026). Tiene más valor de lo que parece y encaja con la plataforma, pero conviene
  enfocarlo así:
  - **Empezar por *honeytokens*, no por *honeypots*.** Credenciales, cuentas, ficheros y
    entradas DNS falsas sembradas en la red **real**. Ningún usuario legítimo debería
    tocarlos, así que cualquier uso es una alerta con casi cero falsos positivos. Además
    encajan con P1: una credencial señuelo usada tras un volcado de LSASS es la prueba de que
    el robo de credenciales ha tenido éxito. Son baratos y no exponen nada.
  - **Honeypots de baja interacción** (servicios simulados, sin sistema real detrás) como
    segunda fase. Su telemetría entra en el mismo pipeline normalizada a OCSF, como una
    fuente más de alta señal.
  - **Lo que un honeypot NO dice.** Un señuelo expuesto a Internet atrae sobre todo a
    atacantes oportunistas y escáneres. Enseña qué técnicas circulan, no cómo atacarían
    **las instalaciones de esa organización**. Para eso la herramienta es el **análisis de
    rutas de ataque** que ya hace F5: Datalog sobre el grafo de activos, vulnerabilidades y
    conectividad, sin tocar nada real. Le complementa la **simulación de ataques controlada**
    (*Breach and Attack Simulation*).
  - **«Sin poner nada en riesgo» nunca es absoluto.** Un honeypot de alta interacción
    comprometido puede usarse para atacar a terceros. Exige aislamiento estricto de la red
    de producción, control del tráfico saliente y revisión legal: retención de datos de
    terceros y responsabilidad si el señuelo se usa contra otros.
  - Choca con §3.3 («no genera telemetría») solo en apariencia: sería un **módulo aparte**
    que alimenta la plataforma, no un cambio de su naturaleza.

---

## 4. Arquitectura objetivo

```
┌─ FUENTES ──────────┐  ┌─ INGESTA ──┐  ┌─ PROCESADO ────────────────────────┐
│ OTRF datasets      │  │            │  │ normalización → OCSF               │
│ CALDERA / Atomic   ├─►│  Redpanda  ├─►│ reglas Sigma            (F2)       │
│ Sysmon / Security  │  │  raw.*     │  │ 🧠 anomalías            (F2)       │
│ Zeek / Suricata    │  │            │  │ CEP multi-etapa         (F3)       │
└────────────────────┘  └────────────┘  └────┬─────────────────┬─────────────┘
                                  norm.events│   det.alerts    │det.campaigns
                    ┌────────────────────────┼─────────────────┼──────────────┐
                    ▼                        ▼                 ▼              │
          ┌──────────────────┐   ┌────────────────────┐  ┌──────────────────┐ │
          │   ClickHouse     │◄─►│  Neo4j (+ GDS)     │◄►│ Soufflé/Datalog  │ │
          │  analítica       │   │  grafo de ataque   │  │ rutas (posible)  │ │
          └──────────────────┘   │  🧠 GNN + link     │  └──────────────────┘ │
                                 │     prediction     │   ▲ verifica          │
                                 │     (plausible)    │───┘                   │
                                 └─────────┬──────────┘                       │
                                           ▲                                  │
                               ┌───────────┴───────────┐                      │
                               │  OpenCTI (STIX 2.1)   │◄── ATT&CK, feeds     │
                               │  🧠 extracción TTPs   │                      │
                               └───────────────────────┘                      │
                    ┌─────────────────────────────────────────────────────────┘
                    ▼
          ┌──────────────────────────────────────────┐
          │ SCORING (F6): riesgo explicable 🧠       │
          └──────────────────┬───────────────────────┘
                             ▼
                    FastAPI → Frontend (F8)

TRANSVERSAL: Dagster · Prometheus/Grafana · MinIO · MLflow 🧠 · Docker → K8s
```

### 4.1 Inventario de servicios

| Servicio | Perfil | Puerto | RAM | Fase |
|---|---|---|---|---|
| Redpanda | `core` | 9092, 9644 | 2 GB | ✅ |
| Redpanda Console | `core` | 8080 | 512 MB | ✅ |
| Flink JM + TM | `stream` | 8081 | 4.5 GB | ✅ |
| ClickHouse | `store` | 8123, 9000 | 3 GB | ✅ |
| Prometheus + Grafana | `observability` | 9090, 3001 | 1.5 GB | ✅ |
| Neo4j | `graph` | 7474, 7687 | 4 GB | F5 |
| OpenCTI + deps | `cti` | 8082 | 8–10 GB | F4 |
| **MLflow** 🧠 | `mlops` | 5000 | 512 MB | F2 |
| Dagster | `orchestration` | 3000 | 1 GB | F4 |
| FastAPI | `api` | 8000 | 512 MB | F6 |

### 4.2 Contrato de topics

| Topic | Part. | Clave | Contenido |
|---|:--:|---|---|
| `raw.host.windows` | 3 | hostname | Telemetría cruda de host |
| `raw.net.zeek` | 3 | IP origen | Telemetría cruda de red |
| `norm.events` | 6 | hostname | Eventos normalizados OCSF |
| `det.alerts` | 3 | hostname | Alertas de reglas Sigma |
| `det.anomalies` 🧠 | 3 | hostname | Puntuaciones de anomalía |
| `det.campaigns` | 3 | hostname | Campañas multi-etapa (CEP) |
| `enr.incidents` | 3 | id incidente | Incidentes priorizados |
| `dlq.*` | 1 | — | Rechazos con motivo |

---

## F2 — Detección con reglas + anomalías 🔴 ✅ CERRADA (30-07-2026)

**Prerrequisitos:** F1 ✅ · **Cierre:** 30-07-2026

> **Pendientes reubicados al cerrar la fase** (no bloquean F3, se documentan aquí para no perderlos):
> validación cruzada evaluador-vs-SQL → **F7**; autoencoder y modelo secuencial de ML-1 → **F3.3/F7**
> (🟢, solo si el calendario lo permite); publicación en `det.anomalies` → **F3.3**, que es donde
> se consume; ampliación de técnicas del laboratorio → sesiones sueltas, mecanismo ya barato de repetir.

### F2.1 — Cerrar la detección basada en reglas

- [x] Instalar pySigma, sigma-cli y backend ClickHouse.
- [x] Clonar el repositorio de reglas (3.142 reglas; ~2.300 aplicables).
- [x] Escribir la pipeline propia `detection/pipelines/ocsf-tfg.yml`.
- [x] Cargador (`detection/loader.py`) y evaluador en memoria (`detection/evaluator.py`).
- [x] Validación: 10 alertas correctas, 0 falsos positivos sobre el dataset de referencia.
- [x] Optimización medida: 73× (precompilación + enrutado por logsource).
- [x] **Job de streaming** `norm.events → det.alerts` (`pipeline/jobs/detect_job.py`).
- [x] Definir el **esquema de alerta**. ⚠️ **Esquema realmente emitido** (`build_alert()`),
  que es el que debe usar el CEP de F3 — ojo, difiere del borrador inicial de este roadmap:
  ```
  alert_id · time (epoch ms) · detected_at
  rule_id · rule_title · rule_level · rule_status
  attack.technique_ids[]   ← ARRAY, no escalar
  attack.tactic_ids[]      ← ARRAY y con NOMBRES ('execution', 'defense-evasion', …),
                              no identificadores TAxxxx
  device.hostname
  actor.user_name · actor.process_name        ← plano, no actor.user.name
  source_event{ class_uid, type_uid, type_name, channel, event_id }
  matched_fields{}        ← semilla de la explicabilidad
  tfg.dataset_id · tfg.detector
  ```
- [x] Sink de `det.alerts` a ClickHouse (`tfg.alerts`; técnicas y tácticas como `Array`,
  `matched_fields` serializado como `String` JSON).
- [x] **Cargar apt29 day1** y medir con volumen realista: 196.081 eventos, 99,4 % de cobertura,
  741 alertas, 0 a DLQ, 78 ev/s con 2.093 reglas (~163.000 evaluaciones/s).
- [x] Ampliar mapeadores según lo que revele la cobertura sobre el dataset grande
  (PowerShell 1009, Sysmon 2/8/9/18/23, Security 4672/4673/4703/4634/4627/4670/4945/5447/5154/5145).
- [x] **Matriz de cobertura ATT&CK** en formato Navigator (`detection/coverage_matrix.py`).
- [ ] ↪️ **F7** — Validación cruzada: comparar el evaluador en streaming con la vía SQL sobre ClickHouse.

### F2.2 🧠 — ML-1: detección de anomalías

- [x] **1. Definir el papel exacto.** La anomalía **no** genera alerta por sí sola. Sus dos
  usos son: (a) elevar la confianza de una campaña ya detectada por CEP; (b) marcar eventos
  para revisión cuando no hay regla que aplique. *Decisión de diseño documentada.*
- [x] **2. Ingeniería de características** sobre `norm.events` — 42 características,
  separadas en **26 absolutas** y **16 relativas** (proporciones independientes del volumen
  por construcción, para poder aislar el efecto del volumen):
  - Por evento: clase OCSF, proceso actor, proceso padre, longitud y entropía de la línea de comandos, ruta, usuario, hora del día.
  - Agregadas por host y ventana: nº de procesos únicos, tasa de creación, diversidad de rutas, conexiones salientes.
  - Codificación de categóricas de alta cardinalidad (hashing o *target encoding*).
- [x] **3. Línea base no supervisada:** Isolation Forest sobre **ventanas de host de 5 min**
  (nivel de agregación elegido por su encaje con el problema multi-etapa, no sobre eventos
  sueltos). **AUC-ROC 0,995** con características limpias.
- [ ] 🟢 ↪️ **F3.3/F7** — **4. Autoencoder** sobre el vector de características (error de
  reconstrucción como puntuación). No ejecutado: el Isolation Forest ya satura la métrica
  sobre estos datasets, así que la comparación solo tiene sentido con datos menos separables.
- [ ] 🟢 ↪️ **F3.3/F7** — **5. Modelo secuencial** (LSTM o Transformer pequeño) sobre
  secuencias por host. Es el que mejor encaja con lo multi-etapa; se reevalúa en F3.3.
- [x] **6. Entrenamiento solo sobre actividad benigna**, evaluando sobre las porciones con
  ataque, con apt29 day1 reservado para evaluación. Medido: **la pureza del entrenamiento es
  crítica** (mismas 16 características relativas: 0,867 con datos limpios vs 0,533 —azar— con
  datos contaminados).
- [x] **7. Registrar experimentos en MLflow**: 10 experimentos comparables; perfil `mlops`
  añadido al compose.
- [ ] ↪️ **F3.3** — **8. Publicar en `det.anomalies`** con la puntuación y las características
  que más contribuyen. Se traslada a F3.3, que es donde la puntuación se consume como factor
  de confianza de la campaña.
- [x] **9. Evaluar.** Hecho, con dos **controles** que son el resultado metodológico de la fase:
  control de volumen (solo `n_eventos`) **0,941** y solo-ratios **0,867** → volumen y perfil
  son complementarios, y el **control de volumen queda como línea base permanente para F7**.
  ⚠️ La separabilidad es en parte **artefacto de los datasets** (el ataque se ejecuta en
  ráfagas, sin actividad de fondo sostenida): las ventanas con ataque tienen 8× más eventos.
  Es lo que motiva el laboratorio propio de F2.3.

### F2.3 — Laboratorio de emulación propio (Atomic Red Team) 🧠

- [x] VM aislada de laboratorio (VirtualBox, Windows 11 Pro) con Sysmon (config SwiftOnSecurity) + Atomic Red Team.
- [x] Auditoría avanzada de creación de procesos + PowerShell Script Block Logging activados y verificados.
- [x] Mecanismo de captura por ventana temporal (`capture-manifest.ps1`) + etiquetado offline (`label_dataset.py`), sin depender de coincidencia de patrones en vivo.
- [x] Primera tanda capturada: T1547.001 (19/20 subtests), T1070 (2/2), T1055 (3 intentados, bloqueados por Defender), T1003.001 (comsvcs.dll OK; ProcDump con acceso a LSASS denegado).
- [x] Diagnosticada y corregida contaminación del dataset: ruido de PowerShell Module Logging (EventID 4103, ~59 % del total) y andamiaje del framework (`whoami.exe`/`HOSTNAME.EXE`, ~62 % de las muestras "maliciosas" a nivel de proceso).
- [x] Generar línea base de actividad benigna sostenida (`run-lab.ps1 -BenignMinutes 180`) y
  dataset final limpio: **14.895 eventos (14.765 benignos / 130 maliciosos)**, 4 técnicas
  (T1547.001=86 con 19 subtests y 48 líneas de comando distintas, T1003.001=26, T1055=10, T1070=8).
  Tercera fuente de contaminación detectada y filtrada (`svchost.exe` escribiendo
  `InventoryApplicationFile` durante las ventanas de ataque, 16 filas).
  Limitación conocida: pico de 5.528 eventos benignos por una instalación real de Windows Update.
- [x] **Reproducibilidad: laboratorio versionado (08-11-2026, por reconstrucción).** La VM se
  borró antes de copiar sus guiones finales. Los datos sí se conservan, en `data/emulation-lab/`
  y en `C:\Users\Javier\VBoxShared`; los originales intermedios están copiados en
  `data/emulation-lab/origen-vboxshared/`. Los dos filtros se reconstruyeron a partir de esos datos:
  - `emulation/label_dataset.py` (andamiaje `whoami.exe`/`HOSTNAME.EXE`: 115 filas;
    `InventoryApplicationFile`: 16) reproduce **fila a fila** `dataset_etiquetado_final.csv`
    (opción `--comparar`);
  - `export-events-clean.ps1` queda sin 4103, coherente con `telemetry_clean_*.json`.
  **Perdido:** `run-lab.ps1`, el orquestador (línea base benigna de 180 min y capturas). Sus piezas
  (`benign-activity.ps1`, `capture-*.ps1`, `capture-manifest.ps1`) sí están versionadas. Para
  repetir el laboratorio hay que rehacer la VM y ese orquestador.
- [ ] Ampliar cobertura: T1055 con variantes que no disparen Defender; T1003.001 con una variante que documente el bloqueo de LSA sin depender de herramientas de volcado reales. Capturar el EventID 1116 de Defender si se quiere señal explícita de "técnica prevenida por control".
- [ ] Integrar el dataset generado como conjunto adicional de evaluación de ML-1 (además de apt29/LSASS_campaign), aprovechando el volumen benigno sostenido para atacar el problema de "volumen como artefacto" detectado el 27-07. Ruta de normalización hecha el 08-11-2026 para la detección, sobre la telemetría JSON (ver FA.3b); para ML-1 sigue pendiente.

### 📦 Entregables F2
`detection/{loader,evaluator}.py` · `detection/pipelines/ocsf-tfg.yml` · job de streaming ·
`ml/anomaly/` (features, entrenamiento, inferencia) · perfil `mlops` · matriz de cobertura ATT&CK

### ✅ DoD — cumplido
1. ✅ Job de streaming publicando en `det.alerts` con el esquema definido.
2. ✅ Resultados sobre apt29 day1 medidos y documentados (741 alertas / 195.197 eventos, 0 DLQ).
3. ✅ Detector de anomalías entrenado, evaluado y comparado con **dos** líneas base
   (control de volumen 0,941 y solo-ratios 0,867 frente a 0,995).
4. ✅ Matriz de cobertura ATT&CK generada (300 potenciales / 34 observadas).
5. ✅ 10 experimentos registrados en MLflow y comparables.

### ⚠️ Riesgos
| Riesgo | Mitigación |
|---|---|
| El detector de anomalías genera demasiados falsos positivos | Es lo esperable; por eso **no** genera alerta directa. Reportar la tasa como resultado, no como fallo |
| La ingeniería de características consume mucho tiempo | Empezar con un conjunto pequeño y crecer; medir la aportación de cada bloque |
| Sobreajuste al único dataset | Entrenar en apt29 y evaluar en LSASS_campaign, y viceversa |

---

## F3 — Pilar A: detección multi-etapa (CEP) 🔴 ✅ CERRADA (06-11-2026)

**Estimación:** 3–4 semanas · **Prerrequisitos:** F1, F2 · **Cierre:** 06-11-2026

> **Pendientes reubicados al cerrar la fase** (no bloquean F4/F5; se dejan aquí para no perderlos):
> - **A F7:** latencia de detección, porque la reproducción va acelerada y no la representa; tasa de falsas
>   alarmas sobre tráfico **benigno**, porque las capturas atómicas son todas ataques; validación en apt29 day2.
> - **A la cadena continua (F7/F9):** tardíos a `dlq.late` y destino *upsert* para la emisión en streaming.
> - **A FA:** red con Zeek, P4 de exfiltración y P5 de ausencia como señal. **A F3.3/F7, si hay calendario:** las
>   anomalías secuenciales como refuerzo.
> - **Ajuste v2** de los patrones con lo aprendido en la revisión de falsos positivos (§F3.4). Se mide aparte y
>   se presenta como antes/después; las cifras v1 de abajo son las oficiales de la fase.

### F3.5 — Ajuste v2 (07-11-2026), medido aparte

Las cifras oficiales de F3 (v1) **no cambian**. El ajuste se implementa como vistas por lotes nuevas
(`detection/patterns/v2/`) y se compara con v1 usando la MISMA vista por lotes
(`detection/evaluation/v2_evaluacion.sql`). Límite: la vista por lotes de P2 necesita `tfg.events`, que
solo tiene el corpus de F3 y FA; en los atómicos P2 no se puede medir así.

- **P1:** se excluyen las alertas de credenciales de `csrss.exe`/`wininit.exe` (causa 1 de la revisión
  de falsos positivos).
- **P2:** el controlador de dominio deja de excluirse. Se le exige ejecución remota o servicio en el
  destino, que la conexión la abra una herramienta de movimiento lateral (lista positiva: PowerShell,
  PsExec, WMIC, winrs, cmd…) y se le da menos confianza (base 0,15 en lugar de 0,30). *La lista positiva
  se fijó tras ver 3 campañas falsas hacia el DC en APT29: medida optimista.*
- **Evaluador Sigma:** las palabras clave pasan a ser búsqueda de subcadena, como define Sigma
  (`detection/evaluator.py`). `TFG_SIGMA_PALABRAS_CLAVE=v1` reproduce la semántica antigua. De 2.093
  reglas, 11 tienen palabras clave. Releyendo los 1,9 M de eventos normalizados aparecen **1.692
  alertas nuevas** de 2 reglas (en `tfg.alerts_kw`, aparte):
  - «Mimikatz Use» (45): Mimikatz en bloques de PowerShell;
  - «Relevant Anti-Virus Signature Keywords In Application Log» (1.647): detecciones del antivirus,
    1.219 de ellas en un solo atómico.
- **Resultado (evaluación automática por dataset, antes de revisión manual):**

  | Patrón | Origen | Precisión v1 → v2 | Exhaustividad v1 → v2 | Campañas v1 → v2 |
  |---|---|---|---|---|
  | P1 | atómico | 0,43 → **0,56** | 0,47 → **0,74** | 22 → 28 |
  | P1 | corpus | 1 → 1 | 1 → 1 | 11 → 10 |
  | P2 | APT29 day2 | 1 → 1 | 1 → 1 | 1 → 2 |
  | P3 | todos | sin cambios | sin cambios | — |

  - **P1:** desaparecen 3 campañas falsas por `wininit`/`csrss` (2 atómicos y 1 de APT29 day1). Aparecen 6 en
    capturas de Empire con Mimikatz en memoria (DCSync, claves Kerberos, SAM, LSA…), el hueco de falsos
    negativos documentado en F3; 5 las espera la ficha, y la sexta (Over-Pass-The-Hash) es un ataque de
    credenciales real que la ficha no lista.
  - **APT29 day2:** la campaña falsa de UTICA desaparece como tal, y en su lugar sale una verdadera:
    Mimikatz `kerberos::golden` (paso 20.B).
  - **P2:** recupera el salto UTICA → NEWYORK (paso 16.C) con confianza 0,70.
  - **Day2 queda con todas sus campañas verdaderas.**
  - Con la clasificación de la revisión de F3, P1 en atómicos pasaría de precisión 0,57 / exhaustividad 0,55 a unos
    0,72 / 0,77 (estimación).
  - **Para adoptarlo:** ~~portar los cambios a Flink~~ (hecho: `detection/evaluation/v2_flink.py`, topics
    `det.v2.<grupo>.*` y tabla `tfg.campaigns_v2`); ~~confirmar sobre datos no vistos~~ (hecho el 08-11-2026: en
    COMISET LAB y en el laboratorio propio, v1 y v2 dan las mismas alertas y campañas, sin falsas alarmas nuevas;
    ver FA.3 y FA.3b). Sigue pendiente revisar el volumen de la regla de antivirus (fatiga de alertas).
  - La lógica de ventanas parte a veces una misma actividad en dos campañas con el mismo inicio (ya pasaba en
    v1 con SCRANTON).

### F3.1 — Modelado de escenarios

- [x] day1 extraído, normalizado y detectado (F2).
- [x] Extraer y cargar **day2** (`apt29_evals_day2_manual.zip`, 43 MB sin extraer;
  hosts NEWYORK, SCRANTON, UTICA-A/C/D/ONE-DRIVE). *(07-11-2026: ver FA.2.)*
- [x] **Inventario de materia prima antes de diseñar patrones** (paso 0 de la fase): qué
  `dataset_id` hay realmente en `tfg.alerts`, cuántas alertas por técnica ancla y qué claves
  trae de verdad `matched_fields`. En particular, **verificar si las 7 variantes de
  LSASS_campaign están ya normalizadas y detectadas** o solo lo están los atómicos: sin sus
  alertas no se puede validar P1.
- [ ] Normalizador de red (Zeek) + topic `raw.net.zeek`. **Aquí el pipeline pasa a multi-fuente.**
  ℹ️ Los logs de Zeek **ya vienen dados** en el dataset (`day1/zeek/combined_zeek.log` +
  por host, e igual en day2): no hace falta procesar los pcaps ni ejecutar Zeek.
- [ ] Estudiar los `emulationplans/` de apt29 y reconstruir la cadena real → verdad conocida de la secuencia.
  ℹ️ El plan viene como **un único `apt29.xlsx`**, no como YAML: hay que parsearlo (o cruzarlo
  con el plan público de MITRE Evals) para sacar la secuencia paso → hora → host.
- [x] `docs/scenarios/apt29-day1.md`: táctica → técnica → evidencia esperada → ventana temporal.
  **De aquí salen los `WITHIN` de los patrones**, medidos sobre la campaña real; no se fijan a ojo.
- [ ] Diseñar **3–5 patrones CEP** de valor general:
  - **P1** Robo de credenciales: proceso inusual → acceso a LSASS → volcado a disco → *(opc.)* borrado de log.
  - **P2** Movimiento lateral: logon remoto → creación de proceso/servicio → conexión saliente. **Cruza hosts.**
  - **P3** Descubrimiento y escalada: ráfaga de reconocimiento → privilegios especiales → persistencia.
  - **P4** Exfiltración: acceso masivo a ficheros → compresión → salida de gran volumen.
  - **P5** 🟢 Ausencia como señal (negación temporal).

### F3.2 — Implementación

- [x] Implementar con `MATCH_RECOGNIZE` (31-07-2026). **P1 funcionando en Flink**, con
  `PARTITION BY`, `MEASURES`, `PATTERN`, `DEFINE` y `AFTER MATCH`. `WITHIN` **no** se usa: la
  restricción temporal va en el `DEFINE` como hueco entre evidencias consecutivas, que es lo
  que reproduce el criterio del oráculo (`WITHIN` acota la duración *total* del match, no el hueco).
  ⚠️ **Limitaciones de Flink encontradas y documentadas** (`infra/flink/jobs/p1_0*.sql`):
  no admite subconsultas correlacionadas en `DEFINE`; no admite `COUNT(DISTINCT)` en `MEASURES`;
  `LAG` no acepta `TIMESTAMP_LTZ`; y **no admite cuantificadores voraces como último elemento
  del patrón**, lo que impide expresar una racha maximal abierta. Esto último es lo que obliga
  a la correlación en dos niveles, que deja de ser una opción de diseño para ser un requisito.
- [x] **Truco de validación:** `'scan.bounded.mode' = 'latest-offset'` + `runtime-mode = batch`
  convierte la fuente Kafka en acotada. Elimina de raíz el problema del watermark que no avanza
  sobre datos históricos y da salida final en vez de *changelog*. Imprescindible para iterar.
- [x] **Decisión cerrada el 26-10-2026, con el inventario de P3 delante: híbrido.** P1 y P2 viven de alertas (más
  aristas de red en P2). P3 necesita además los bloques de PowerShell de `tfg.events`: el descubrimiento del atacante en
  apt29 es ciego para Sigma. Texto original de la decisión:
- **Decisión abierta a cerrar en F3.1 — fuente de las etapas.** `det.alerts` es más semántico,
  pero **deja etapas ciegas**: si ninguna regla Sigma etiqueta la escritura del `.dmp` o la
  conexión saliente, esas etapas no existen como alerta y el patrón nunca completa. Opción
  propuesta: **híbrido**, alertas Sigma como **etapas ancla** + un flujo derivado de
  `norm.events` filtrado por las señales `tfg.signal_*` ya precalculadas en los mapeadores
  (`signal_lsass_access`, `signal_dump_file`, `signal_log_cleared`, `signal_remote_thread`…)
  para las etapas de refuerzo. Decidir **con el inventario de F3.1 en la mano**, no antes.
- [x] **Esquema de campaña común (26-10-2026)**: hallazgo **OCSF 1.5.0 «Detection Finding»** (clase 2004) con
  extensión `tfg.*`. Especificación en `docs/esquema-campana.md`.
  - **Etapas lógicas** en `tfg.stages[]`, cada una con su evidencia. Se ordenan por el segundo de su primera evidencia y,
    dentro del mismo segundo, por el orden lógico del patrón.
  - **Confianza descompuesta** en `tfg.confidence_factors`.
  - **Identidad común:** `md5(dataset|patrón|clave|inicio)`.
  - **Destino:** P1 y P2 emiten a `det.campaigns`, sin caducidad. `pipeline/jobs/sink_campaigns.py` valida cada
    documento, con 9 tests, y lo vuelca a `tfg.campaigns`.
  - **Resultado:** 12 campañas, 11 de P1 y 1 de P2. P1 coincide con el oráculo en campañas, evidencias, etapas y
    confianza.
- [x] **Correlación jerárquica en dos niveles**, ya implementada para P1 y **no por elegancia,
  sino porque Flink no puede expresar la racha maximal en un solo patrón**: nivel 1
  (`MATCH_RECOGNIZE`) reconoce la *transición* evidencia → acceso a credenciales; nivel 2
  (agregación por hueco) agrupa transiciones en campañas. La misma máquina servirá para el
  salto a multi-host de P2, sin re-particionar.
- [x] **P2 en `MATCH_RECOGNIZE` (26-10-2026)**, en cuatro pasos (`infra/flink/jobs/p2_0*.sql`,
  definiciones comunes en `p2_comun.sql`). Reproduce el oráculo **exacto**: misma campaña SCRANTON → NASHUA,
  mismo `campaign_id`, 17 aristas, 115 alertas absorbidas, 8 evidencias y confianza 1,0.
  - Necesita **dos fuentes**: conexiones de `norm.events` y evidencia de `det.alerts`.
  - El mapa IP → host y el controlador de dominio se derivan de los datos, en el propio job.
  - **Topic intermedio `det.p2_flujo`**, porque el patrón necesita un atributo de tiempo y las agregaciones lo pierden.
  - **Transición bidireccional** como P1. El orden conexión → ejecución **se mide**: 7 de 8 evidencias, retraso máximo de 1,0 s.
- [ ] Gestión de eventos tardíos (`allowedLateness`) → `dlq.late`. **Medido el 26-10** (`st_00_desorden.sql`):
  - en `det.alerts`, dentro de cada dataset, el peor retraso es de **293 s**. Con la marca de agua de 30 s se perderían 220
    alertas (18 %); con 5 min, ninguna. Es desorden de la detección en paralelo, **inflado** por reproducir el corpus muy
    por encima de la velocidad real;
  - mezclar datasets de años distintos en las mismas particiones da retrasos de años: es un efecto de la reproducción, no
    existe en producción.
  - **Pendiente:** dimensionar la marca de agua de la cadena continua y llevar los tardíos a `dlq.late`. La emisión de
    campañas en streaming necesitará un destino *upsert*, porque la ventana de sesión actualiza cada campaña.

### F3.3 🧠 — Anomalías secuenciales como refuerzo

- [ ] Integrar la puntuación de `det.anomalies` como **factor de confianza** de la campaña:
  una secuencia CEP acompañada de comportamiento anómalo es más creíble que una sin él.
- [ ] 🟢 Explorar la detección de **secuencias anómalas** que no encajan en ningún patrón
  escrito: candidatas a patrones nuevos. Es el complemento natural del CEP.

### F3.4 — Validación

- [x] **P1 contra los 7 LSASS_campaign → 6 de 7.** *(Corregido el 19-12-2026; se publicó como 7 de 7 el 31-07.)*
  En `LSASS_campaign_01` P1 abre campaña, pero su única evidencia son dos `reg export` de `gatherNetworkInfo.vbs`
  (configuración de red), no el volcado con Mimikatz. En las otras seis, la evidencia es del volcado.
  El ancla sigue siendo la familia `T1003.*`, por otra razón: 5 campañas verdaderas de P1 v2 (copias de SAM, LSA y
  NTDS.dit) no tienen ninguna alerta `T1003.001`. Mimikatz `logonpasswords` no se ve porque Meterpreter lo ejecuta
  dentro de su propio proceso y no hay acceso externo a `lsass.exe`.
  **Revalidado en streaming el 26-10-2026** (`infra/flink/jobs/st_0*.sql`): P1 da las mismas 11 campañas (52
  transiciones) y P2 su campaña de 17 aristas, idénticas a batch. Requisito descubierto: el flujo de entrada tiene que
  llegar **en orden de tiempo de evento**, o la marca de agua descarta la evidencia.
- [ ] P3/P4 contra apt29 day1/day2. *(P2 contra day1: hecho, en batch el 11-09 y en Flink el 26-10.)*
  - **P3, versión batch (26-10-2026)**, en `detection/patterns/p3_discovery_escalation.sql`. Saca **3 campañas**:
    - apt29 SCRANTON, con el orden del plan, escalada → descubrimiento → persistencia;
    - LSASS_01 y LSASS_03, por el `getsystem` de Meterpreter.
  - **Cómo está definido:**
    - etapas por técnica, no por táctica;
    - la escalada es el ancla;
    - descubrimiento híbrido;
    - una lista de exclusiones medida.
  - Sin campaña: LSASS_02/04-07 (reconocimiento sin escalada) y NEWYORK (monitorización).
  - **P3 en Flink (26-10-2026)**, en `infra/flink/jobs/p3_0*.sql` y `st_03_p3.sql`, en batch y en streaming. Respecto al oráculo:
    - la evidencia y las campañas son las mismas;
    - la confianza es la misma;
    - el orden del plan coincide en SCRANTON.
  - Emite 3 hallazgos OCSF, así que `tfg.campaigns` queda con P1 11, P2 1 y P3 3.
  - **Decisión pendiente:** la extensión de la campaña. Flink la acota a su evidencia y el oráculo absorbe ±10 min. En P3 eso
    cambia mucho el contexto contado (LSASS_01: 3 alertas de descubrimiento frente a 23). Hay que decidirlo antes de medir la
    reducción de alertas en F7.
  - **Pendiente:** validar en day2.
- [x] **Extensión de la campaña, decidida el 06-11-2026: solo su evidencia** (lo que emite Flink). Las alertas que
  ninguna campaña recoge siguen visibles para el analista y cuentan como «sueltas». Se informan dos cifras: reducción
  sobre la evidencia y reducción global.
- [x] **Ratio de reducción de alertas (06-11-2026)**, ejecución `f3f`: corpus de F3 más 101 capturas atómicas de host
  de OTRF (`pipeline/load_atomics.py`, `scripts/load_f3_corpus.sh --con-atomicos`). Consultas en
  `detection/evaluation/f3_cierre.sql`.

  | grupo   | alertas | en campaña | campañas | reducción s/ evidencia | reducción global |
  |---------|--------:|-----------:|---------:|-----------------------:|-----------------:|
  | corpus  |   1.184 |         88 |       15 |                  0,830 |            0,062 |
  | atómico |   1.556 |        302 |       40 |                  0,868 |            0,168 |
  | total   |   2.740 |        390 |       55 |              **0,859** |        **0,122** |

  - Por patrón, la reducción sobre la evidencia es de 0,874 en P1, 0,844 en P2 y 0,862 en P3, unas 7 alertas por
    campaña. La línea base B1 (solo Sigma) tiene reducción 0.
  - **Lectura:** el CEP comprime unas 7 a 1 lo que reconoce, pero solo reconoce el 14 % de las alertas.
  - El corpus da las **mismas 15 campañas** y las mismas 1.184 alertas que antes: cargar los atómicos no lo altera.
- [x] **Falsos positivos (06-11-2026)**, juzgando cada campaña contra la verdad conocida de su dataset
  (`detection/evaluation/verdad_conocida.py` → `tfg.verdad_datasets`, con 110 datasets). La revisión manual de las
  22 candidatas está en `detection/evaluation/f3_revision_fp.md`:
  - 6 eran actividad de ataque real que el metadato no listaba, como Mimikatz ejecutándose;
  - 10 son ataques reales leídos con el patrón equivocado, como PsExec tomado por robo de credenciales;
  - 6 nacen de ruido del sistema operativo, sobre todo csrss/wininit abriendo lsass al arrancar y la regla
    *Uncommon Process Access Rights*;
  - además hay 1 campaña de ruido dentro de APT29 que la evaluación por dataset no ve.

  Cifras tras la revisión, en los atómicos:

  | patrón | precisión | exhaustividad | tasa de falsas alarmas |
  |--------|----------:|--------------:|-----------------------:|
  | P1     |      0,57 |          0,55 |                   0,11 |
  | P2     |      1,00 |          0,17 |                   0    |
  | P3     |      0,46 |          0,75 |                   0,08 |

  - Por campaña, la precisión es de **0,65** (19 falsas de 55; 0,69 y 17 en el cierre, antes de las correcciones del 19 y el 20-12-2026) y las de ruido benigno son 7 de 55.
  - **P2** se pierde 24 capturas. En 18 de ellas las alertas caen en un solo equipo, y P2 necesita ver origen y
    destino: es un límite del conjunto de evaluación.
  - ⚠️ **Límite:** esto mide sobre todo confusión entre patrones sobre actividad maliciosa, no falsas alarmas sobre
    actividad limpia. Esa tasa va a F7.
- [ ] ↪️ **F7** — **Latencia de detección**: del último evento de la secuencia a la emisión. No se mide en F3 porque
  la reproducción va muy por encima de la velocidad real y la cifra no significaría nada.

### ✅ DoD — cumplido
1. ✅ ≥3 patrones disparando sobre datasets reales: P1, P2 y P3 en Flink, en batch y en streaming.
2. 🟡 P1 detecta 6 de las 7 variantes de LSASS_campaign (corregido el 19-12-2026).
3. ✅ ≥1 campaña multi-etapa detectada en apt29: P2 SCRANTON → NASHUA y P3 en SCRANTON.
4. ✅ Ratio de reducción de alertas medido: 0,859 sobre la evidencia y 0,122 global.
5. ✅ Falsos positivos cuantificados: 22 candidatas revisadas a mano y precisión de 0,65 por campaña.

---

## F4 — Plano CTI + extracción de TTPs 🟠

**Estimación:** 4–5 semanas (una más que el plan original, por la comparativa de F4.2) ·
**Prerrequisitos:** F1 · **Plan revisado el 06-11-2026**

> **Qué cambió el 06-11-2026 y por qué.** La fase deja de ser un bloque aislado (una plataforma CTI
> de decorado más un modelo medido solo contra textos) y se conecta con el resto del proyecto
> **por el vocabulario común: los identificadores de ATT&CK**. Las alertas de Sigma, las campañas de
> F3 y lo que extraiga ML-2 hablan todos en técnicas `T1xxx`.
> 1. **ATT&CK oficial y versionado como referencia única** de todo el sistema. Resuelve de raíz los
>    identificadores obsoletos que en F3 obligaron a traducir a mano el plan de APT29.
> 2. **OpenCTI frente a la carga directa a Neo4j:** se hacen las dos y se comparan con criterios
>    fijados antes de medir. El plan B no compite con OpenCTI, es un subconjunto suyo: OpenCTI no
>    usa Neo4j (usa OpenSearch, Redis, RabbitMQ y MinIO) y el Pilar B lo necesita para la analítica
>    de grafos y el Datalog, así que el cargador STIX → Neo4j hace falta en ambos casos.
> 3. **La salida de ML-2 es un perfil de técnicas por informe y por actor**, en STIX y cargado en el
>    grafo, no solo una tabla de métricas. Lo consumen F5 (la siguiente etapa probable) y F6 (el
>    factor `w5·confianza_CTI`).
> 4. **Dos evaluaciones complementarias:** la intrínseca (F1 por técnica sobre AnnoCTR), que
>    demuestra que el modelo generaliza; y la extrínseca sobre el corpus del proyecto, que demuestra
>    que lo extraído sirve para algo.
>
> Recursos comprobados el 06-11: 44 GB de RAM para WSL, 24 núcleos y 731 GB libres. El stack actual
> usa unos 6 GB, así que OpenCTI (8–10 GB) cabe sin recortar nada. **Solo funciones de la edición
> Community** (Apache 2.0); las de IA de la edición Enterprise quedan fuera.

### F4.1 — Plan B: ATT&CK y CTI directo a Neo4j *(primero: desbloquea F5)*

- [x] **Neo4j en el compose** (perfil `graph`, con GDS), adelantado desde F5.1. Versión fijada.
  *(06-11-2026: `neo4j:5.26.31-community`, GDS 2.13.13 y APOC 5.26.31; `./scripts/up.sh graph`.)*
- [x] **ATT&CK Enterprise en STIX 2.1**, con la versión fijada y su suma registrada:
  - técnicas, subtécnicas, tácticas, grupos, software y mitigaciones;
  - relaciones `uses`, `subtechnique-of` y `mitigates`;
  - los objetos **revocados u obsoletos** se cargan con su sustituto (`revoked-by`), para traducir
    identificadores antiguos.
  - *(06-11-2026)* **v19.2** (agosto de 2026) en `data/cti/attack/enterprise-attack-19.2.json`,
    SHA-256 `dc1639caa5501d720e280cf1cbd8fbe009884a0c9b3e6e9ed9d0c25166c3d8f4`.
    - Se descartó la v20, publicada el día anterior con un parche el mismo día. Subir de versión es
      un paso aparte que se medirá.
    - En el grafo: 4.823 nodos y 22.352 relaciones, de ellas 1.090 técnica–táctica; 858 técnicas,
      149 de ellas revocadas.
    - APT29 (G0016) usa 66 técnicas vigentes.
- [x] **Cargador STIX → Neo4j** propio e idempotente (`cti/stix_loader/`). Lo usan los dos caminos de
  F4.2 y la salida de ML-2.
  - Identidad por el `id` STIX.
  - Recargar el mismo paquete no duplica.
  - Tests sobre un paquete pequeño.
  - *(06-11-2026)* 9 tests. Carga de ATT&CK en 4,7 s; recargarlo da los mismos totales. Ningún
    extremo de relación se queda sin su nodo.
- [x] **Un feed de IOCs: ThreatFox (abuse.ch)**, el 06-11-2026 (`cti/feeds/threatfox.py`, 6 tests).
  - **Acceso.** Las descargas públicas de abuse.ch devuelven 410: ahora piden una Auth-Key gratuita,
    que está en `.env` (ignorado por git). Los exports solo traen los últimos seis meses.
  - **Licencia.** Es uso gratuito «under the fair use principles», no CC0; el uso comercial puede
    requerir suscripción.
  - **Conversión.** ThreatFox no publica STIX: se convierte el CSV.
    - Cada IOC es un `indicator` con su patrón y cada familia un `malware`, enlazados con `indicates`.
    - Los identificadores son uuid5, así que recargar no duplica.
    - Se carga con el mismo cargador que ATT&CK.
  - **Resultado.** 135.737 IOCs (SHA-256 42.588, dominios 31.864, IP y puerto 28.949, URL 20.029,
    MD5 6.676, SHA-1 5.631) y 508 familias, sin descartes, cargados en 17 s.
  - **Enlace con ATT&CK** (`cti/feeds/threatfox_attack.cypher`): por nombre o alias, y solo si la
    coincidencia es única.
    - Enlaza 92 familias. Hay 4 ambiguas descartadas: Snake casaba también con Uroburos de Turla y
      DarkComet con PoisonIvy por el alias «Breut».
    - **El 25,6 % de los IOCs (34.684) llega a técnicas de ATT&CK** a través de su familia.
    - Lo que no se enlaza (ClearFake, «Unknown malware», Vidar, Mirai, AMOS…) **no está en el
      catálogo de software de ATT&CK**: el límite es el catálogo, no el cruce.
- [x] **Servicio de normalización de técnicas:** dado un identificador, devuelve el vigente y su
  táctica. Se aplica a:
  - las etiquetas de Sigma;
  - la verdad conocida de F3 (`verdad_conocida.py`, sustituyendo la lista manual de APT29);
  - la salida de ML-2.

  Se mide cuántas etiquetas de las alertas de F3 estaban obsoletas.
  - *(06-11-2026)* `cti/attack_ids.py`, con 10 tests y sin depender de Neo4j:
    - sigue las cadenas `revoked-by`;
    - marca las técnicas obsoletas sin sustituto;
    - sube de subtécnica a técnica padre;
    - traduce las etiquetas de Sigma.
  - **Medido contra la v19.2:**
    - las alertas y las campañas de F3 están **100 % vigentes** (104 y 39 identificadores);
    - en la verdad conocida, 2 técnicas están revocadas (`T1562.002` → `T1685.001` y `T1562.004` →
      `T1686`) y una es desconocida (`T0000`, que es un relleno de una ficha). Ninguna afecta a
      P1–P3;
    - en AnnoCTR, el 98,6 % de las menciones está vigente: `T1562` → `T1685` en 29 menciones, y 5
      identificadores son de ATT&CK **Mobile** (`T1631.001`…), que se excluyen.
    - **Lectura:** la deriva de versión es pequeña en estos datos. La traducción del plan de APT29
      (`T1086`, `T1088`…) ahora es automática.
  - **Pendiente:** sustituir la lista manual de `verdad_conocida.py` por este servicio.

### F4.2 — OpenCTI y comparativa con el plan B

- [x] **OpenCTI en el compose** (perfil `cti`), con OpenSearch limitado a 4 GB y 1–2 workers, y la
  versión fijada.
  - *(06-11-2026)* **7.261023.1, edición Community** (Apache 2.0), con Elasticsearch 8.19.21 de 4 GB y 2
    workers. Todas las dependencias tienen versión fija.
  - **Trampa:** las etiquetas `-lts` son la edición LTS de Filigran y piden una licencia propia
    (`LTS_REQUIRED_ACTIVATION`), así que no se usan.
  - Los secretos van en `infra/.env` (plantilla `infra/.env.example`, generador
    `scripts/gen_env_opencti.py`).
  - Solo se publica `localhost:8082`. MinIO no publica el 9000, que es de ClickHouse.
- [x] Conector de **MITRE ATT&CK** con **la misma versión** que F4.1 (`MITRE_ENTERPRISE_FILE_URL` a la
  v19.2; Mobile, ICS y CAPEC desactivados). **Pendiente:** el feed de abuse.ch, en una muestra de 10.000 IOCs.
- [x] **Exportar de OpenCTI a STIX y compararlo con el original.**
  - Exportador por la API (`toStix`): `cti/comparativa/opencti_export.py`. Comparador:
    `cti/comparativa/fidelidad.py`.
  - **Cambio respecto al plan:** se compara paquete contra paquete, no en una segunda base Neo4j.
    OpenCTI reescribe los ids STIX (uuid5 propio) y guarda los de MITRE en una extensión, así que
    cargarlo en el mismo grafo duplicaría cada objeto.
- [x] **Comparativa con criterios fijados antes de medir:** *(cerrada el 08-11-2026; decisión más abajo)*

  | Criterio | Cómo se mide |
  |---|---|
  | Coste | RAM en reposo y en carga, disco, tiempo de arranque, número de servicios |
  | Ingesta | Tiempo hasta tener ATT&CK y el feed consultables en el grafo |
  | Fidelidad | Diferencia de objetos y relaciones que llegan a Neo4j por cada camino |
  | Valor añadido | Deduplicación, confianza y caducidad de indicadores, catálogo de conectores, interfaz para el analista |
  | Encaje con ML-2 | Si los perfiles extraídos entran como informes consultables y enlazados |

- [x] **Conector de importación de documentos de OpenCTI como línea base adicional de ML-2.**
  Empareja nombres e identificadores de técnicas con un diccionario. **Comprobar al montarlo qué
  extrae realmente** antes de contarlo como línea base.
  - *(08-11-2026)* `cti/comparativa/opencti_documentos.py`. Se pasaron las mismas 683 frases de análisis de los
    6 informes de Microsoft sobre APT29 que usa la evaluación 6a, en modo `workbench`: lo extraído queda
    pendiente de validar y no se escribe en la plataforma. El resultado está en
    `data/ml2/resultados/opencti-documentos.json`.
  - **Técnicas: 0.** El conector solo reconoce técnicas por **identificador explícito**:
    - en un control con las tablas ATT&CK del editor encontró 13 de los 14 `T1xxx`;
    - con nombres sueltos («PowerShell», «Scheduled Task/Job», «Spearphishing Attachment») no reconoce ninguna.
    **No sirve como línea base de extracción de TTPs**: la LB-a propia (diccionario de nombres e
    identificadores) ya saca 12 técnicas de esas frases, con F1 de 0,51 frente a G0016.
  - **Entidades: sí aporta**, y es la referencia natural para el paso 9 (NER):
    - grupo APT29, campaña SolarWinds Compromise, 6 herramientas y 15 familias de malware, con falsos positivos
      por nombres genéricos de ThreatFox («Hook», «Payload», «STOP»);
    - observables (dominios, URL, claves de registro y correos);
    - 5 «teléfonos» que en realidad son números de versión.
- **Medido el 06-11-2026 con ATT&CK v19.2:**

  | Criterio | Plan B | OpenCTI |
  |---|---|---|
  | Ingesta de ATT&CK | **4,7 s** | **32 min 10 s** (22.600 objetos, unos 12/s) |
  | Ingesta de ThreatFox (07-11) | **17 s** | **3 h 28 min** (272.853 objetos, 21,9/s de media) |
  | Memoria con datos | Neo4j 3,6 GB, con ATT&CK y 136.000 IOCs | unos 7,4 GB (Elasticsearch 6,0) solo con ATT&CK; **13,7 GB (Elasticsearch 11,5) con ATT&CK y ThreatFox** |
  | Disco | 865 MB, con ATT&CK y ThreatFox | 270 MB solo con ATT&CK; **1,9 GB con ATT&CK y ThreatFox** (Elasticsearch 1,37 GB, Redis 369 MB) |
  | Servicios | 1 | 11 |

  **Fidelidad de OpenCTI:**
  - **Descarta las 149 técnicas revocadas y las 157 relaciones `revoked-by`**: sin ellas no se pueden
    traducir identificadores antiguos.
  - **Fusiona grupos y malware que comparten alias:** Ember Bear + Saint Bear, Lotus Blossom + Thrip,
    More_eggs + SpicyOmelette, TEXTMATE + POWERSOURCE.
  - **No importa las estrategias de detección ni las analíticas de ATT&CK v18+** (2.457 objetos y 697
    relaciones `detects`).
  - Pierde la versión y la marca de obsoleta de cada técnica.
  - Conserva `uses`, `mitigates` y `attributed-to` (19.931, todas), las tácticas y las plataformas.
- **ThreatFox completo en OpenCTI (07-11-2026):** 7 trozos subidos a las 23:44 UTC; los 7 works
  terminaron a las 03:12 UTC, con 272.853 de 272.853 objetos procesados. El ritmo no fue constante:
  unos 3/s en los primeros minutos, unos 9/s a los 16 minutos y unos 23/s el resto. La estimación de
  22 h hecha con los primeros minutos era errónea. RAM y disco con el feed, en la tabla. Queda
  por comprobar que lo procesado está creado (recuento de indicadores en la plataforma).
- [x] **Valor añadido sobre ThreatFox completo (08-11-2026)**. Recuento en la plataforma:
  - **134.849 indicadores** de 135.737 subidos. OpenCTI **deduplica por patrón**: hay 888 IOCs repetidos con
    otro `x_threatfox_id`, y el plan B los guarda por separado. Relaciones `indicates`: 135.466 (271 menos,
    las que se vuelven iguales al fusionar).
  - Malware: 1.145 frente a 1.241 en Neo4j (733 de ATT&CK + 508 de ThreatFox): **fusiona 96 familias por nombre
    o alias**, sin poder revisar ninguna.
  - **Ciclo de vida de los indicadores.** Las reglas de decaimiento de serie dan:
    - vida de 47 días a IP y URL, 300 a dominios y 460 a ficheros;
    - revocación por debajo de 20 puntos;
    - una puntuación por indicador.
    Ya hay **4.701 indicadores revocados** por caducidad (el export cubre seis meses). El plan B no tiene nada
    parecido: es el valor añadido real de OpenCTI.
  - Interfaz para el analista y catálogo de conectores: sí, pero no son necesarios para ningún pilar.
- [x] **Encaje con ML-2 (08-11-2026):** ver el conector de documentos. No extrae técnicas de prosa. Los perfiles
  de ML-2 son STIX 2.1 estándar y entrarían por ImportFileStix, el mismo camino que ThreatFox.
- [x] **Decisión (08-11-2026), con los criterios fijados antes de medir:**

  | Criterio | Gana | Por qué |
  |---|---|---|
  | Coste | **Plan B** | 1 servicio y 3,6 GB, frente a 11 servicios y 13,7 GB |
  | Ingesta | **Plan B** | 4,7 s frente a 32 min (ATT&CK); 17 s frente a 3 h 28 min (ThreatFox) |
  | Fidelidad | **Plan B** | OpenCTI pierde las técnicas revocadas y `revoked-by` (hacen falta para traducir ids), las analíticas v18+ y la versión, y fusiona grupos y malware por alias |
  | Valor añadido | **OpenCTI** | caducidad y puntuación de indicadores, deduplicación por patrón, interfaz y conectores |
  | Encaje con ML-2 | empate | su conector no extrae técnicas de prosa; los perfiles entran igual por STIX en los dos |

  - **El plan B (STIX → Neo4j) es la capa CTI del sistema**: en el despliegue completo y en el mínimo (F9).
    El Pilar B lo necesita igualmente para la analítica de grafos.
  - **OpenCTI queda como perfil opcional `cti`** en el despliegue completo: interfaz de analista y gestión de
    indicadores, **fuera del camino de los datos**. Ningún pilar depende de él.
  - **Se lleva al plan B la idea que vale de OpenCTI:** la caducidad de los IOCs por tipo (los mismos 47, 300 y
    460 días) como atributo `valid_until`, y la deduplicación por patrón. Es una tarea pequeña del cargador, para
    cuando F5/F6 usen IOCs (`w5·confianza_CTI`).

### F4.3 🧠 — ML-2: extracción de TTPs de informes

**Este es el componente más alineado con la línea de investigación de la tutora (NER sobre
informes de amenazas, mapeo a ATT&CK). Merece tratamiento de primera.**

- [x] **1. Corpus** (los datos ya están en disco desde el 05-11-2026):
  - **AnnoCTR** (ZIP oficial de 93,2 MB, commit `d510b69`).
    - **Primero, inspeccionarlo:** qué capas trae, si las técnicas se anotan por frase o por
      mención, y qué son `train_ext` y las particiones.
    - Trae 400 nombres de informe distintos en `all/text` y otros 190 solapados en `text`: **no
      son 590 documentos independientes**.
    - Las particiones de entrenamiento y evaluación se hacen **por informe**, nunca por frase.
    - **Inspeccionado el 06-11-2026** (solo lectura, sin extraer ni ejecutar nada del ZIP):
      - De los 400 informes, **solo 120 están anotados**: 70 de entrenamiento, 16 de desarrollo y
        34 de prueba. Los 280 restantes (`ext`) son texto sin anotar, útiles a lo sumo para adaptar el
        modelo al dominio.
      - **La anotación es por mención:** un fragmento de texto enlazado a una entidad de ATT&CK
        (`linking_mitre_only`, formato KILT, con su frase y su contexto). Tipos: técnica, táctica,
        malware, grupo y herramienta.
      - **3.375 menciones de técnica, 145 técnicas distintas, casi todas de nivel padre** (solo 14
        subtécnicas). Para comparar con Sigma y con F3 hay que llevar todo a la técnica padre.
      - **Dos tercios de las menciones son implícitas** (`CI`, 2.290, describen la técnica sin
        nombrarla) y un tercio explícitas (`CE`, 1.085). El diccionario de LB-a solo puede acertar
        las explícitas: se medirá por separado.
      - **Distribución muy sesgada:** T1566, T1059 y T1486 suman el 37 %. Hay 80 técnicas con ≥5
        menciones y 33 con ≥20.
      - **Hay negativos:** `ner_json` trae todas las frases (7.570 en entrenamiento) con etiquetas
        BIO, así que las frases sin técnica se pueden usar como ejemplos negativos.
      - **APT29 aparece en 9 informes anotados** (6 de entrenamiento, 2 de desarrollo, 1 de prueba;
        varios sobre SolarWinds). Es una fuga leve hacia la evaluación extrínseca: se declara y se
        mide también sin esos informes.
      - **Tarea propuesta:** clasificación multietiqueta **frase → técnica padre**, limitada a las
        técnicas con ejemplos suficientes y con una clase «ninguna». Se evalúa **por mención o frase y
        por informe** (conjunto de técnicas del informe); la segunda es la que encaja con los perfiles
        del paso 5.
  - **15 informes públicos de Microsoft** en HTML, varios de APT29, sin anotación de referencia.
    Pendiente:
    - limpiar el HTML;
    - controlar el solapamiento con AnnoCTR y el sesgo de un único editor;
    - tener en cuenta que las menciones a IDs de ATT&CK no son una etiqueta por fragmento.
- [x] **0. Conjunto de datos (07-11-2026)** con `cti/extract/annoctr.py`, que lee el ZIP sin extraerlo.
  Salida en `data/ml2/annoctr/`.
  - **Construcción:** cada mención marcada en una frase se empareja con su enlace a ATT&CK del mismo
    informe. Casan 3.374 de 3.375 menciones.
  - **Normalización** a la técnica padre de v19.2: 30 identificadores revocados traducidos y 18 de
    Mobile o desconocidos descartados.
  - **Particiones publicadas, por informe:**

    | Partición | Informes | Frases | Con técnica |
    |---|---:|---:|---:|
    | Entrenamiento | 70 | 7.570 | 1.499 |
    | Desarrollo | 16 | 1.550 | 335 |
    | Prueba | 34 | 3.059 | 754 |

  - **Espacio de etiquetas:** 59 técnicas con al menos 5 frases de entrenamiento, que cubren el 85 % de
    las menciones de prueba.
  - **Métricas comunes** (`cti/extract/metricas.py`), en tres niveles: por frase (micro y macro), por
    mención (explícita frente a implícita) y por informe.
- [ ] **2. Líneas base, solo inferencia:**
  - **LB-a:** emparejamiento por diccionario (el conector de OpenCTI de F4.2 o un equivalente propio
    sobre los nombres y alias de ATT&CK);
    - *(07-11-2026, hecha)* `cti/extract/diccionario.py`: 1.581 términos de ATT&CK v19.2, entre ellos
      nombres antiguos de técnicas revocadas.
    - **Poda decidida solo con desarrollo:** quita 9 términos genéricos de subtécnica («Malware»,
      «At», «Server», «DNS», «Tool»…).
    - **Resultado en prueba con el diccionario podado:**
      - por frase: P=0,72, R=0,21, F1=0,33;
      - por informe: P=0,81, R=0,35, F1=0,49;
      - **exhaustividad por mención: explícitas 0,35, implícitas 0,15.**
    - Sin poda, el F1 por frase cae a 0,21.
  - **LB-b:** TRAM o SciBERT preentrenado.
- [x] **3. Fine-tuning** de un modelo del dominio (**SecureBERT** o CyBERT) para la clasificación
  multietiqueta frase → técnica ATT&CK. *(07-11-2026, 3 semillas por modelo)*
  - Script: `cti/extract/entrenar.py`; tabla: `cti/extract/resumen.py`.
    - **Cambio de modelo:** se usa **SecureBERT 2.0** (`cisco-ai/SecureBERT2.0-base`, Apache 2.0)
      frente a **ModernBERT-base**, que es su modelo de partida. Así la única diferencia es el
      preentrenamiento en ciberseguridad.
    - El SecureBERT original solo publica pesos en pickle (`pytorch_model.bin`), que pueden ejecutar
      código al cargarse: no se usa. Solo se cargan pesos en safetensors y con revisión fijada.
    - **Protocolo:** la época y el umbral se eligen en desarrollo; prueba se evalúa una sola vez; varias
      semillas; registro en MLflow.
    - **Entorno:** `.venv-ml` con Python 3.12, torch 2.11.0+cu128 y `ml/requirements-ml2.txt`.
    - La GPU no respondía en WSL porque la RTX 5070 del portátil estaba apagada (modo de gráficos
      de MSI). Resuelto el 07-11.
  - **Resultados en prueba** (media ± desviación de 3 semillas; unos 5,5 min por entrenamiento en la
    RTX 5070 Laptop de 8 GB):

    | Modelo | F1 frase | P frase | R frase | F1 macro | R explícitas | R implícitas | F1 informe |
    |---|---:|---:|---:|---:|---:|---:|---:|
    | LB-a diccionario (podado) | 0,330 | 0,720 | 0,214 | 0,349 | 0,355 | 0,151 | 0,490 |
    | ModernBERT-base | 0,519 ± 0,010 | 0,568 | 0,480 | 0,262 ± 0,043 | 0,670 | 0,411 | 0,620 ± 0,041 |
    | **SecureBERT 2.0** | **0,553 ± 0,019** | 0,612 | 0,506 | 0,301 ± 0,031 | 0,721 | 0,424 | **0,670 ± 0,026** |

    - **Los dos modelos superan al diccionario** en F1 por frase (+0,22) y por informe (+0,18), y casi
      triplican la exhaustividad en menciones implícitas (0,42 frente a 0,15).
    - **SecureBERT 2.0 gana a ModernBERT en las 3 semillas emparejadas:** +0,023 a +0,049 de F1 por
      frase y +0,023 a +0,068 por informe. La ventaja está sobre todo en las menciones explícitas
      (0,72 frente a 0,67); en las implícitas casi empatan (0,42 frente a 0,41). Con 3 semillas la
      diferencia es pequeña aunque consistente: falta una prueba por remuestreo de informes.
    - **El diccionario tiene mejor F1 macro (0,35) que los modelos (0,26–0,30):** acierta más en las
      técnicas poco frecuentes cuando se nombran. Es un punto para el análisis de errores y una razón
      para probar la combinación de modelo y diccionario.
    - Las épocas elegidas en desarrollo van de 4 a 7 y los umbrales de 0,10 a 0,25.
    - MLflow guarda parámetros, curvas y métricas; el fichero de resultados no se sube porque el
      servidor del compose guarda los artefactos en una ruta local suya (`/mlflow`). Queda en
      `data/ml2/modelos/<modelo>-s<semilla>/` con el modelo y las predicciones de prueba.
- [ ] **4. Evaluación intrínseca:** precisión, exhaustividad y F1 por técnica y agregadas, en AnnoCTR,
  comparando LB-a, LB-b y el modelo afinado. Analizar qué técnicas mejoran, cuáles no y por qué
  (frecuencia en el corpus, ambigüedad léxica).
  - *(07-11-2026, en curso)* `cti/extract/predecir.py` (probabilidades de dev y prueba de los modelos
    guardados) y `cti/extract/analisis.py` (salida en `data/ml2/resultados/analisis.{md,json}`).
  - **Significación** (remuestreo emparejado por informe de prueba, B = 10.000):
    - SecureBERT 2.0 − ModernBERT: **+0,034 de F1 por frase, IC 95 % [+0,011, +0,058]**; por informe
      +0,050 [+0,027, +0,073]. **El preentrenamiento en ciberseguridad aporta y es significativo.**
    - SecureBERT 2.0 − diccionario: +0,22 por frase [+0,13, +0,33]; +0,18 por informe [+0,07, +0,32].
  - **Frecuencia:** Spearman 0,61 entre log(frases de entrenamiento) y F1 por técnica. El diccionario
    gana en las técnicas raras (5–19 frases: F1 0,35–0,47 frente a 0,12–0,25 del modelo) y el modelo
    en las frecuentes (≥ 20 frases: 0,47–0,56 frente a 0,22–0,29).
  - **Confusiones típicas:** T1059 (intérprete) con T1566 (phishing), T1132 (codificación) con
    T1027/T1573 (ofuscación, canal cifrado), T1204 (ejecución por el usuario) con T1566. Son técnicas
    vecinas en la cadena de un mismo párrafo.
  - **Falsos positivos que parecen huecos de anotación** (p. ej. «lures the user to enable the macros»
    → T1204; «uses WinSCP to exfiltrate» → exfiltración). Pendiente de revisión manual, como en F3.
  - **Combinación con el diccionario:** elegida en desarrollo, gana el **modelo solo** (la unión baja
    0,011 en desarrollo). En prueba la unión subiría +0,037 por frase [+0,016, +0,056] y el F1 macro de
    0,30 a 0,46. **Las dos particiones no se parecen para el diccionario:** en desarrollo hay menos
    menciones explícitas (24 % frente a 34 %) y el diccionario saca F1 0,12 frente a 0,33 en prueba.
    Con 16 informes de desarrollo no se puede decidir bien, así que se decide con validación cruzada.
  - **Validación cruzada por informe** (`cti/extract/validacion_cruzada.py`, 07-11-2026). Reglas fijadas
    antes de ejecutarla:
    - 5 bloques sobre los 86 informes de entrenamiento + desarrollo; SecureBERT 2.0 con la época y el
      umbral medianos (7 y 0,20);
    - la poda del diccionario y la frecuencia de «técnica rara» salen solo de los bloques de
      entrenamiento de cada vuelta;
    - se adopta la combinación solo si mejora y el remuestreo da < 5 % de diferencias ≤ 0.

    | Fuera de bloque (86 informes) | F1 frase | F1 macro | R explícitas | R implícitas | F1 informe |
    |---|---:|---:|---:|---:|---:|
    | Diccionario | 0,249 | 0,278 | 0,327 | 0,096 | 0,479 |
    | Modelo | 0,481 | 0,206 | 0,600 | 0,360 | 0,620 |
    | **Modelo ∪ diccionario** | **0,520** | **0,382** | **0,771** | 0,387 | **0,695** |

    - Unión − modelo: **+0,040 por frase, IC 95 % [+0,020, +0,060]**; +0,076 por informe
      [+0,042, +0,109]. Gana en 4 de los 5 bloques.
    - **Decisión: el sistema de ML-2 es SecureBERT 2.0 ∪ diccionario podado.** Restringir el
      diccionario a las técnicas raras ayuda menos que la unión completa.
    - **Resultado oficial en prueba** (34 informes, 3 semillas): F1 por frase **0,590**, F1 macro **0,464**,
      exhaustividad en implícitas 0,488, F1 por informe **0,713**. Frente al modelo solo: +0,037 por
      frase [+0,016, +0,056].
    - La validación cruzada mide el sistema con una sola semilla y sin elegir la época por bloque:
      sus cifras absolutas son algo más bajas que las de la partición publicada.
- [x] **5. Perfil por informe y por actor.** *(07-11-2026: APT29; 08-11-2026: regenerado con el modelo aumentado y cargado en Neo4j)*
  - `cti/extract/perfil_stix.py` saca el perfil del sistema decidido (media de las 3 semillas, umbral
    0,20, ∪ diccionario) sobre las 683 frases de análisis. Resultado en `data/ml2/stix/apt29-perfil.json`:
    1 identity, 6 `report` y **22 relaciones G0016 –uses→ técnica** (10 del modelo, 9 del diccionario
    y 3 de los dos), con `confidence`, número de frases e informes, método y frase de evidencia.
  - `confidence`: la probabilidad máxima del modelo × 100; para lo que solo saca el diccionario, 61, que
    es su precisión en la validación cruzada.
  - El cargador de F4.1 convierte ahora los `object_refs` de un `report` en aristas `REFERS_TO`
    (test nuevo en `cti/stix_loader/test_transform.py`).
  - Se agregan las técnicas extraídas de cada informe con su confianza, y por actor si el informe
    lo nombra.
  - Salida en STIX: `report` → `attack-pattern` e `intrusion-set` → `uses` → `attack-pattern`, con
    `confidence`.
  - Se carga con el cargador de F4.1, y en OpenCTI si sigue en el despliegue.
  - **Otros 9 informes (08-11-2026), para el DoD 5** (`cti/extract/perfiles_informes.py`, el mismo sistema
    adoptado):
    - el actor de cada informe se resuelve por **alias exacto** en ATT&CK v19.2: Volt Typhoon G1017,
      Peach Sandstorm → APT33 G0064, Forest Blizzard → APT28 G0007, Storm-0501 G1053, Octo Tempest → Scattered
      Spider G1015, Storm-1811 G1046 y Mint Sandstorm → Magic Hound G0059;
    - Storm-0558 (sin grupo en ATT&CK) y MS-2020-03-05 (varios actores) entran solo como `report`;
    - cargados en Neo4j (fuente `ml2-informes`): 9 `report`, 51 `USES` y 84 `REFERS_TO`, 0 relaciones sin
      extremo. **En el grafo: 15 informes y perfiles de 8 actores.**
  - **Generalización a actores que no se usaron para diseñar nada** (un informe por actor, frente a su ficha de
    ATT&CK con campañas y dentro del espacio de 62 etiquetas):

    | Grupo | Técnicas | Ref. | Aciertos | P | R | F1 |
    |---|---:|---:|---:|---:|---:|---:|
    | G0007 APT28 | 8 | 33 | 5 | 0,63 | 0,15 | 0,24 |
    | G0059 Magic Hound | 8 | 35 | 6 | 0,75 | 0,17 | 0,28 |
    | G0064 APT33 | 4 | 18 | 2 | 0,50 | 0,11 | 0,18 |
    | G1015 Scattered Spider | 5 | 26 | 4 | 0,80 | 0,15 | 0,26 |
    | G1017 Volt Typhoon | 9 | 35 | 7 | 0,78 | 0,20 | 0,32 |
    | G1046 Storm-1811 | 8 | 14 | 5 | 0,63 | 0,36 | 0,45 |
    | G1053 Storm-0501 | 9 | 18 | 9 | 1,00 | 0,50 | 0,67 |

    - **Precisión media de 0,73**: lo que extrae casi siempre está en la ficha.
    - La exhaustividad es baja porque un informe cubre una parte de lo que la ficha acumula de muchas fuentes.
      Con APT29, que tiene 6 informes, llega a 0,54. Cuanto menos documentado el actor, mejor la cobertura
      (Storm-0501, Storm-1811).
    - Misma circularidad que en 6a: las fichas se construyen en parte con estos informes.
- [ ] **6. Evaluación extrínseca sobre el corpus del proyecto** (no requiere anotar nada):
  - **6a. Perfil de APT29 frente a ATT&CK.** Qué parte de la lista revisada de técnicas de G0016
    recupera el perfil extraído de los informes de APT29, comparando las líneas base con el afinado.
    - *(07-11-2026, hecha)* `cti/extract/informes.py` limpia los 6 informes de Microsoft sobre
      APT29. Fuera quedan las secciones de defensa y producto, y aparte las tablas «MITRE ATT&CK
      techniques observed». Resultado: 683 frases de análisis. `cti/extract/perfil_apt29.py`
      genera el perfil y lo puntúa.
    - **Referencia:** G0016 más sus campañas C0023 y C0024, 72 técnicas padre. **Solo 33 caben en el
      espacio de 59 etiquetas:** las otras 39 no las puede predecir ningún modelo entrenado con
      AnnoCTR.
    - Perfil (técnicas con ≥ 1 frase, sin las tablas del editor), frente a las 33 alcanzables:

      | Sistema | Técnicas | Precisión | Exhaustividad | F1 |
      |---|---:|---:|---:|---:|
      | Diccionario | 12 | 0,92 | 0,33 | 0,49 |
      | SecureBERT 2.0 | 16 | 0,81 | 0,39 | 0,53 ± 0,09 |
      | **SecureBERT 2.0 ∪ diccionario** | 24 | 0,83 | **0,60** | **0,69 ± 0,05** |

    - El modelo no saca Supply Chain Compromise (T1195) del informe de SolarWinds, pese a sus 20 frases
      de entrenamiento. Las técnicas que aparecen fuera de la ficha son pocas: T1041 es plausible;
      T1055 y T1486 son errores (la segunda, por una frase sobre cifrado AES).
  - **6b. Perfil frente a lo detectado.** Cuántas técnicas de las alertas y campañas de APT29 (día 1,
    y día 2 cuando se cargue) aparecen en el perfil extraído, y cuáles de las detectadas no
    menciona ningún informe.
    - *(07-11-2026, day1)* `cti/extract/export_detecciones.sql` + `cti/extract/detectado.py`. En day1
      se detectan 24 técnicas padre en alertas y 8 en 5 campañas. Dentro del espacio de 59 etiquetas:

      | Day1, en espacio | Técnicas | Las cubre el perfil de ML-2 | Las cubre la ficha G0016 |
      |---|---:|---:|---:|
      | Alertas | 16 | 8 | 12 |
      | Campañas | 5 | **4** | **4** |
      | Verdad del plan | 23 | 10 | 14 |

    - *(07-11-2026, day2)* Dentro del espacio: el perfil cubre las **2/2** técnicas de campaña (la ficha,
      2/2), 11/16 de las alertas (la ficha, 12/16) y 11/21 de la verdad de day2 (la ficha, 16/21).
    - **Sobre las campañas, el perfil extraído de 6 informes cubre lo mismo que la ficha oficial.**
      La única técnica de campaña que ningún informe menciona es T1070 (Indicator Removal).
    - **Laguna:** **T1003 (OS Credential Dumping), núcleo de P1, no está entre las 59 etiquetas.**
      Tampoco T1548 ni T1569. El espacio sale de la frecuencia en AnnoCTR, no de lo que detecta el
      corpus. Mejora candidata: añadir técnicas por diccionario o con aumento de datos (paso 10).
  - **6c. Parecido entre campaña y actor.** Ordenar los grupos de ATT&CK por parecido de técnicas
    con las campañas de APT29: ¿sale G0016 arriba?
    - Se usan **todos los grupos como candidatos**; con uno solo, cualquier perfil «gana».
    - Se presenta como parecido a un perfil conocido, **no como atribución**.
    - *(07-11-2026, day1)* 174 candidatos: 173 grupos y el perfil de ML-2.
    - **G0016 no sale arriba con ninguna medida fijada antes de medir:**
      - unión de las campañas (8 técnicas): Jaccard 85.º y coseno IDF 39.º;
      - todas las alertas (24 técnicas): 47.º y 54.º;
      - ni con la verdad del plan como consulta (cota superior): 57.º y 67.º.
    - Con la cobertura, un diagnóstico añadido después de ver lo anterior, G0016 queda 8.º–14.º. El
      perfil de ML-2 queda por delante de G0016 con Jaccard y coseno (10.º–32.º) porque es más
      pequeño y concreto.
    - **Lectura:** las campañas tienen pocas técnicas (1–4 cada una) y genéricas, que usan muchos
      grupos. Además, la ficha actual de G0016 solo contiene 20 de las 33 técnicas del plan de 2020.
      **Comparar solo conjuntos de técnicas no identifica al actor.** Se presenta como resultado
      negativo, en línea con la cautela sobre atribución. Para F5 queda la pregunta de si la secuencia,
      el software o la infraestructura (ThreatFox) discriminan mejor.
  - ⚠️ **Circularidad, a declarar en la memoria:** la lista de ATT&CK para APT29 y el plan de
    emulación de MITRE salen en parte de esos mismos informes públicos. Coincidir con ellos es
    esperable y **no prueba que el modelo generalice**; eso lo prueba la evaluación intrínseca.
- [x] **7. Análisis de errores:** casos en que el modelo falla y por qué. Vale tanto como los aciertos.
  *(07-11-2026)* Por técnica y confusiones: ver paso 4. **Revisión manual de una muestra de 60 de los 270
  falsos positivos** (`cti/extract/revision_fp.md`, clasificación de Claude Code pendiente de validar
  por Javier):
  - **42 % son huecos de anotación** (IC 95 % 30–54 %): filas de tablas ATT&CK y técnicas nombradas
    en listas, descargas de herramientas, macros activadas por el usuario, PowerShell y `rundll32`
    literales. Otro 17 % son dudosos y el 42 % restante, errores;
  - precisión por frase corregida: **0,61 medida → ~0,77 estimada** (0,73–0,82);
  - errores del modelo: tomar discusión general por comportamiento del adversario, técnicas vecinas y
    menciones de otro malware. Errores del diccionario: nombres genéricos de subtécnica que
    sobrevivieron a la poda.
- [ ] **8.** 🟢 **Etiquetar las reglas Sigma sin técnica.** Ataca el punto ciego de F3: el 27,1 % de las
  alertas no lleva técnica y el CEP no las ve.
  - Se clasifica el título y la descripción de cada regla.
  - Se evalúa con las reglas que **sí** tienen etiqueta, ocultándosela al modelo.
  - Se reejecuta F3 para ver qué campañas aparecen, y si alguna es falsa.
  - Las técnicas propuestas entran con menos confianza o revisadas, nunca como verdad.
  - Es el experimento con más riesgo: una descripción de regla no se parece a un informe.
- [ ] **9.** 🟢 **NER de entidades de seguridad** (actores, malware, herramientas, IOCs) para enriquecer
  el grafo más allá de las técnicas.
- [x] **10a. Aumento con ejemplos de procedimiento de ATT&CK** *(07-11-2026)*, para las técnicas centrales
  del Pilar A que faltaban en el espacio de etiquetas: T1003 (1 frase en AnnoCTR), T1548 (2) y T1569 (0).
  - `cti/extract/aumento_attack.py`: descripciones de las relaciones `uses` de ATT&CK v19.2, **excluyendo
    G0016 y sus campañas** para no filtrar información hacia la evaluación de APT29. Salen 189, 74 y 80
    frases. Desarrollo y prueba siguen siendo las de AnnoCTR. Espacio: 62 etiquetas.
  - SecureBERT 2.0 con 3 semillas (`--datos data/ml2/annoctr_aug`):
    - en las 59 técnicas de siempre (∪ diccionario), F1 por frase 0,598 frente a 0,589: no empeora;
    - AnnoCTR no permite medir las tres nuevas (en prueba: 5, 0 y 1 menciones).
  - **Sobre el corpus:**
    - el perfil de APT29 contiene ahora T1548 (3/3 semillas), T1003 (2/3) y T1569 (1/3); antes, ninguna;
    - F1 del perfil frente a G0016 de 0,70 (0,69 antes);
    - **6b:** en day1, el espacio cubre ya 8 técnicas de campaña (antes 5) y el perfil acierta entre 4 y 6;
      en day2 cubre 4 y acierta entre 3 y 4.
    - Hay bastante variación entre semillas.
  - ~~Pendiente: decidir si el sistema adoptado pasa a ser el aumentado (repitiendo la validación cruzada) y
    regenerar el perfil STIX.~~ Hecho el 08-11-2026 (abajo).
  - **Regla fijada antes de ver resultados (08-11-2026)**, en `cti/extract/validacion_cruzada_aug.py`:
    - mismos 5 bloques, semillas, época 7 y umbral 0,20 que la validación adoptada;
    - el brazo B añade las 343 frases de ATT&CK solo al entrenamiento de cada vuelta;
    - los dos brazos usan el mismo diccionario podado, así que solo cambia el modelo;
    - se mide en los 86 informes y solo en las 59 etiquetas originales, porque AnnoCTR no mide las 3 nuevas
      (2, 2 y 0 frases);
    - **no inferioridad**: se adopta el aumentado si el límite inferior del IC 95 % de la diferencia en F1 por
      frase (B − A, remuestreo por informe) es ≥ −0,02.
  - **Resultado (08-11-2026): SE ADOPTA EL AUMENTADO.** Los 5 bloques tardan unos 20 min en la RTX 5070. El
    brazo A reproduce exactamente la validación adoptada (0,481 y 0,520).

    | Sistema (86 informes, 59 etiquetas) | F1 frase | P | R | F1 macro | F1 informe |
    |---|---:|---:|---:|---:|---:|
    | modelo A (sin aumento) | 0,481 | 0,585 | 0,408 | 0,206 | 0,620 |
    | **unión A** (adoptado hasta hoy) | 0,520 | 0,569 | 0,480 | 0,382 | 0,695 |
    | modelo B (aumentado) | 0,470 | 0,615 | 0,380 | 0,199 | 0,607 |
    | **unión B** (aumentado ∪ diccionario) | 0,518 | 0,593 | 0,460 | 0,382 | 0,700 |

    - Unión B − unión A: −0,002 por frase, IC 95 % [−0,018, +0,013], dentro del margen. Por informe, +0,005
      [−0,012, +0,022].
    - El modelo solo pierde algo de exhaustividad (−0,011, sin significación) a cambio de precisión, y el
      diccionario lo compensa.
    - **Lo que se gana**, que AnnoCTR no mide: T1003, T1548 y T1569 entran en el espacio.
  - **Perfil STIX regenerado** (`cti/extract/perfil_stix.py`, ahora con `SecureBERT2.0-base-aug`; umbral
    mediano 0,25). Salen 22 técnicas: entra T1548 y sale T1055. Frente a G0016+campañas, F1 0,667 (antes 0,655) y
    precisión 0,864. **Cargado en Neo4j** sustituyendo al anterior: 6 informes, 22 `USES` y 42 `REFERS_TO`, 0
    relaciones sin extremo. El perfil anterior queda en `data/ml2/stix/apt29-perfil-v1.json`.
- [ ] **10.** 🟢 **Aumento de datos con LLM** para las técnicas con pocos ejemplos (enfoque tipo
  SynthCTI), midiendo si mejora el desbalanceo.

### 📦 Entregables F4
- Perfiles `graph` y `cti`.
- `cti/stix_loader/`, con sus tests.
- Servicio de normalización de técnicas.
- Comparativa entre OpenCTI y el plan B, con su decisión.
- `cti/extract/`: corpus, entrenamiento, evaluación intrínseca y extrínseca.
- Perfiles STIX cargados en el grafo.
- Experimentos en MLflow.

### ✅ DoD — cumplido en el código (08-11-2026); falta pasarlo a la memoria
1. ✅ ATT&CK completo, versionado y consultable en Neo4j. Técnicas obsoletas resueltas a su sustituto.
2. ✅ ≥1 feed de IOCs sincronizado (ThreatFox).
3. ✅ **Comparativa entre OpenCTI y el plan B** medida con los criterios fijados y decisión documentada
   (F4.2: el plan B es la capa CTI; OpenCTI, perfil opcional).
4. ✅ **Modelo afinado, evaluado y comparado con las dos líneas base**, con métricas por técnica. Sistema
   adoptado: SecureBERT 2.0 aumentado ∪ diccionario podado (validaciones cruzadas del 07 y del 08-11).
5. ✅ ≥10 informes procesados y sus perfiles cargados en el grafo (15 informes, 8 actores).
6. ✅ **Evaluación sobre el corpus:** cobertura del perfil de APT29 frente a ATT&CK y frente a lo detectado
   (6a y 6b), más 6c y la generalización a 7 actores más.
7. ✅ Análisis de errores documentado. Pendiente de Javier: validar los 10 casos «dudosos» de
   `cti/extract/revision_fp.md`.

### ⚠️ Riesgos
| Riesgo | Mitigación |
|---|---|
| La comparativa se alarga y se come la extracción | Tiempo acotado a una semana. Si OpenCTI no levanta estable en 2 días, la comparativa se cierra con lo medido y se documenta |
| AnnoCTR no anota técnicas por frase | Inspeccionarlo lo primero y reformular la tarea (por mención o por párrafo) antes de entrenar |
| La evaluación extrínseca sale buena «por construcción» | Declarar la circularidad. La prueba de generalización es la intrínseca, separada por informe |
| Pocos ejemplos para muchas técnicas | Informar por frecuencia, agregar a nivel de técnica padre si hace falta y, opcionalmente, aumento de datos (paso 10) |

---

## F5 — Pilar B: grafo razonado + aprendizaje 🔴

**Estimación:** 4–5 semanas · **Prerrequisitos:** F2, F4 · **Plan revisado el 15-11-2026**

> **Qué cambió el 15-11-2026 y por qué** (propuesto por Claude Code y aprobado por Javier).
> 1. **ML-3 aprende sobre el grafo de ATT&CK, no sobre el de equipos.** La red del corpus tiene 4–7
>    equipos: ahí no se puede entrenar ni evaluar una predicción de enlaces. En Neo4j ya hay 173 grupos,
>    858 técnicas y miles de relaciones `uses`. La tarea es **predecir la siguiente técnica probable**
>    dado lo observado en una campaña y el perfil del actor, con ocultación de aristas y líneas base
>    simples (popularidad, vecinos comunes). F4 (6c) ya avisó de que las técnicas genéricas dominan.
> 2. **El bucle neurosimbólico:** el modelo propone la técnica; Datalog comprueba si es factible en
>    esta red (conectividad, credenciales expuestas) y deriva la ruta, justificada paso a paso.
> 3. **Inventario real + capa sintética declarada.** Equipos, usuarios, sesiones y conexiones salen de
>    los eventos de APT29. Zonas, activo crítico y vulnerabilidades son un escenario sintético
>    documentado como tal. La aportación frente a MulVAL son las **reglas con evidencia observada**.
> 4. **Dagster orquesta el ciclo del grafo**, no la ingesta de alertas en micro-lotes: refresco del
>    feed de IOCs, campañas → grafo, exportación de hechos → Soufflé → importación de rutas, y métricas.
>    Es la automatización que pidió Javier, y va después de que el ciclo funcione a mano.
> 5. **Orden:** primero lo simbólico (F5.1 y F5.3), que es el núcleo defendible del 28-02-2027;
>    después la analítica (F5.2), la orquestación (F5.5) y ML-3 (F5.4).

### F5.1 — Modelo de datos e inventario

- [x] Neo4j en el compose (perfil `graph`) con GDS. *(Hecho en F4.1 el 06-11-2026.)*
- [x] **0. Inventario de la materia prima antes de diseñar** *(15-11-2026)*: qué equipos, usuarios,
  sesiones y conexiones hay de verdad en `tfg.events`, y qué etiquetas y relaciones hay ya en Neo4j.
  - 4 equipos monitorizados en dos subredes (NEWYORK es el controlador de dominio), más un quinto
    equipo interno, la infraestructura del atacante (192.168.0.4 y .5) y el origen del RDP (172.18.39.2).
  - Sesiones (4624), privilegios (4672 con `SeDebugPrivilege`) y conexiones (Sysmon 3) dan usuarios,
    administradores y servicios reales.
  - **Hallazgo: los dos días de APT29 son dos montajes distintos del laboratorio.** Mismos nombres e
    IP, pero cambia el SID del dominio y los usuarios activos (pbeesly el día 1; dschrute, kmalone y
    mscott el día 2). **Cada día es un escenario propio:** las reglas se diseñan con el día 1 y se
    validan con el día 2.
- [x] **Modelo de grafo** en `graph/model.md` *(15-11-2026)*, sobre lo que ya carga F4 (`:Technique`, `:Tactic`,
  `:Actor`, `:Software`, `:Indicator`, `:Report`…):
  ```
  NODOS NUEVOS: Host, User, Zone, Service, Vulnerability, Campaign, AttackPath
  RELACIONES:   IN_ZONE, CONNECTS_TO, LOGGED_ON, ADMIN_OF, RUNS, HAS_VULN,
                OBSERVED_ON, EVIDENCES, INVOLVES, TRAVERSES, REACHES
  ```
  Cada nodo y relación lleva su procedencia: `observado` (de los eventos), `inferido` (por una regla
  escrita en el modelo) o `sintetico`.
- [x] Índices y restricciones de unicidad (etiqueta común `:TfgObject`, `id` único).
- [x] **Inventario observado** *(15-11-2026)*, de los eventos de APT29 (day1 y day2): equipos e IP
  (Sysmon 3), usuarios, sesiones (4624), privilegios (4672) y conexiones entre equipos.
  - `graph/inventory/`: `construir.py` (reglas de inferencia, 12 tests sin bases de datos),
    `extraer.py` (ClickHouse → JSON) y `graph/cargar.py` (JSON → Neo4j, idempotente y con borrado de
    obsoletos; sirve a las dos capas).
  - Las direcciones públicas (79 y 145) se agrupan en un nodo `internet`; las privadas se mantienen.
  - En el grafo: `apt29-day1` con 40 nodos y 101 relaciones; `apt29-day2` con 39 y 106. Ninguna
    relación sin extremo, y los 141.084 nodos de ATT&CK y CTI no cambian.
- [x] **Capa sintética documentada** *(15-11-2026)*: `graph/seed/apt29.json` (declaración) y
  `graph/seed/construir.py` (6 tests). Todo entra con `origen: sintetico`.
  - **3 vulnerabilidades con cifras reales** (CVSS de NVD, EPSS de FIRST y catálogo de explotadas de
    CISA, consultados el 15-11-2026): Zerologon en el controlador de dominio (10,0; EPSS 0,994),
    SMBGhost en NASHUA (10,0; 0,998) y la elevación local de BITS en UTICA (7,8; 0,425).
  - **Regla:** una vulnerabilidad remota solo se asigna si su servicio se observó en ese escenario.
    SMBGhost entra el día 1 y se omite el día 2.
  - 4 activos (el dominio, criticidad 10; los documentos de cada puesto, 5) y la posición del
    adversario (192.168.0.4 y .5, según el plan de emulación).
  - Las zonas no son sintéticas: salen de las IP observadas (inferidas).
- [x] **Campañas del Pilar A en el grafo** *(15-11-2026)*: `(:Campaign)` desde `tfg.campaigns_v2`,
  enlazadas a sus equipos (`OBSERVED_ON`, con el papel de origen o destino) y a sus técnicas vigentes
  de ATT&CK (`EVIDENCES`). 4 campañas el día 1 y 6 el día 2. Las alertas quedan como evidencia de la
  campaña, no una a una.
  - Comprobación cruzando capas: el día 1 sale la cadena RDP → SCRANTON (P3, P1) → NASHUA (P2, P1) con
    sus tácticas, el salto por WinRM, SMB y PsExec, y las conexiones al C2.
  - Por técnicas de las campañas, los grupos más parecidos son Wizard Spider, APT41 y Threat
    Group-3390, no APT29: lo mismo que midió 6c.

### F5.3 — Razonamiento Datalog (lo simbólico) *(antes que F5.2)*

- [x] Instalar **Soufflé** *(15-11-2026)*: **2.5**, como imagen Docker `tfg/souffle:2.5`
  (`infra/souffle/Dockerfile`, con el SHA-512 de la release comprobado). Perfil `reason` del compose,
  sin red y sin privilegios. No hay `sudo` en WSL y así queda reproducible. Ocupa 583 MB porque
  incluye el compilador de C++.
- [ ] Estudiar el modelo MulVAL: hechos + reglas de interacción → estados alcanzables.
- [x] **Reimplementar el subconjunto de reglas en Soufflé**, adaptado al modelo propio
  *(15-11-2026)*: `graph/datalog/attack.dl`, con 12 reglas.
  - Reglas: acceso inicial por ejecución del usuario, escalada local (por vulnerabilidad o porque la
    sesión es de un administrador), robo de credenciales, movimiento lateral con credenciales y por
    RDP, explotación remota, control del dominio (tres vías) y su propagación.
  - Alcanzabilidad: conexión observada o misma subred interna (inferida y marcada).
  - **Refuerzo por evidencia:** `confirmed` enlaza cada aplicación de regla con lo que la confirma:
    una campaña del Pilar A (P3 con T1548 → escalada; P1 → robo de credenciales; P2 → movimiento
    lateral) o el primer contacto con el adversario.
  - **Acceso inicial, corregido con el orden temporal:** la conexión con el servidor del adversario es
    la consecuencia del compromiso, no su condición. La regla queda como hipótesis (puesto con sesión
    interactiva y salida al exterior) y se confirma solo en el equipo que contacta primero (SCRANTON
    el día 1, 19 min antes que NASHUA).
  - **Tests** (`graph/datalog/test_reglas.py`, 17): 12 ejecutan las reglas con Soufflé sobre hechos
    mínimos y 5 comprueban la búsqueda de pruebas. Se saltan si falta la imagen.
- [x] Exportador Neo4j → `.facts` (`graph/datalog/exportar.py`, 13 relaciones, con la capa de
  procedencia de cada una) e importador de rutas → `(:AttackPath)` (`graph/datalog/razonar.py` y la
  capa `derivada` de `graph/cargar.py`) *(15-11-2026)*.
- [x] **Trazabilidad de la derivación** *(15-11-2026)*: las relaciones `app` y `pre` son el grafo de
  ataque Y/O. Una ruta es una **prueba** (todas las precondiciones demostradas), elegida con la
  generalización de Dijkstra a grafos Y/O. Por activo se guardan la más respaldada por evidencia y la
  más corta. Cada ruta conserva la traza completa y el SHA-256 de las reglas que la derivaron.
- [x] **Diseño con el día 1, validación con el día 2** *(15-11-2026; reglas congeladas,
  `979d765d21a0`)*:

  | Escenario | Aplicaciones de regla | Confirmadas | Campañas explicadas | Rutas |
  |---|---:|---:|---:|---:|
  | Día 1 (diseño) | 32 | 7 | **4 de 4** | 5 |
  | Día 2 (validación) | 16 | 3 | **3 de 6** | 4 |

  - **Día 1:** la ruta más respaldada hacia NASHUA es la cadena real, 4 pasos y los 4 confirmados
    (acceso a SCRANTON → escalada → credenciales de pbeesly → NASHUA). La ruta al dominio tiene 3 pasos
    y usa Zerologon: posible, no observada, apoyada en un dato sintético.
  - **Día 2:** las reglas explican el acceso a UTICA, la escalada (P3) y los dos robos de credenciales
    (P1). **No explican los dos movimientos laterales (UTICA → NEWYORK y UTICA → SCRANTON) ni el robo
    de credenciales en NEWYORK.** A esos equipos solo llegan por Zerologon.
  - **Causa:** en el día 2 el adversario usa las cuentas de mscott y kmalone, y en los eventos esas
    cuentas solo tienen sesiones de red, que son el efecto del salto y no su causa. La regla de robo
    de credenciales exige una sesión interactiva en un equipo ya comprometido, y no la hay.
- [x] **v2 de las reglas, medida aparte** *(15-11-2026; `graph/datalog/attack_v2.dl`, huella
  `76c174ce27f9`)*. Incluye la v1 sin tocarla y solo añade cláusulas.
  - **La causa real del día 2 estaba en los hechos, no en las reglas.** mscott crea procesos en UTICA y
    SCRANTON desde el primer minuto de la captura y no tiene ningún inicio de sesión registrado: ya
    tenía la sesión abierta. El inventario solo contaba los 4624 de la captura.
  - **Regla 8 del inventario (sesión previa a la captura):** una cuenta conocida que crea procesos en un
    equipo sin inicio de sesión suyo, o más de 2 min antes del primero. Da 5 sesiones (`HAS_SESSION`,
    inferidas): pbeesly en SCRANTON y NASHUA; dschrute y mscott en UTICA; mscott en SCRANTON. No se
    infiere donde los procesos empiezan a la vez que un inicio de sesión de red (kmalone en SCRANTON,
    mscott en NEWYORK): eso es el salto lateral.
  - **Reglas nuevas:** las sesiones previas cuentan como sesión en R1, R3 y R4; y **R12**, el volcado del
    directorio desde el controlador de dominio (DCSync), que se confirma con una campaña P1 con
    `T1003.006`.
  - **Descartada:** «inicio de sesión de red desde un equipo comprometido ⇒ credenciales». Habría
    explicado el salto a NEWYORK con kmalone, que entra 15 min después; el salto se hizo como mscott.

  | Escenario | Reglas | Aplicaciones | Confirmadas | Campañas explicadas |
  |---|---|---:|---:|---:|
  | Día 1 | v1 | 32 | 7 | 4 de 4 |
  | Día 1 | v2 | 33 | 7 | 4 de 4 |
  | Día 2 | v1 | 16 | 3 | **3 de 6** |
  | Día 2 | v2 | 43 | 15 | **6 de 6** |

  - **Día 2 con v2:** la ruta más respaldada hacia SCRANTON es la cadena real, **6 pasos y los 6
    confirmados**: acceso a UTICA → escalada (P3) → credenciales de mscott (P1) → NEWYORK como mscott
    (P2) → credenciales de kmalone por el volcado del directorio (P1) → SCRANTON como kmalone (P2).
    El orden de equipos coincide con las campañas y con los pasos del plan ya anotados (16.C y 20.B).
    Las cuentas están comprobadas contra los eventos (mscott entra en NEWYORK en el momento del primer
    salto; kmalone, en SCRANTON en el del segundo), no contra el documento del plan.
  - **Cautela:** la v2 se ajustó después de ver el día 2 y no hay un tercer escenario donde validarla.
    La cifra de referencia de la generalización es el 3 de 6 de la v1. **La v2 es la versión actual del
    grafo** (las rutas de Neo4j llevan `rules_version: v2`), porque es la que consumen F6 y el portal.
  - Tests: 51 en `graph/` (la clase de la v2 hereda y vuelve a pasar todos los de la v1).
- [x] Contraste con el plan de emulación: ¿la ruta derivada coincide con la de APT29? *(15-11-2026: el orden de equipos
  coincide en los dos días con la v2. Día 1: SCRANTON → NASHUA con pbeesly, como en `docs/scenarios/apt29-day1.md`.
  Día 2: UTICA → NEWYORK → SCRANTON, como los pasos 16.C y 20.B; **pendiente de Javier: contrastar las cuentas
  (mscott, kmalone) con el plan del día 2**, que aquí solo se han comprobado contra los eventos. Las rutas no
  recogen los pasos sin campaña, como la exfiltración.)*

### F5.2 — Analítica de grafos (GDS)

- [x] **Centralidad** (PageRank e intermediación) *(15-11-2026; `graph/analytics/gds.py`, GDS 2.13.13)*,
  sobre dos grafos:
  - **la red** (equipos y conexiones observadas): el controlador de dominio es el más central los dos
    días, y el equipo de entrada (SCRANTON el día 1, UTICA el día 2) el segundo punto de paso;
  - **el grafo de derivación** del razonador, que ahora también se carga en Neo4j (`:AttackState` y
    `:RuleApp`, con `ENABLES` y `CONCLUDES`): 13 estados y 38 aplicaciones el día 1; 15 y 48 el día 2.
- [x] **Cuellos de botella, exactos y aproximados** *(15-11-2026)*. Cada estado lleva `cuts_assets`: los
  activos que dejan de ser alcanzables si el adversario no puede lograrlo, calculado quitando el estado
  y volviendo a buscar pruebas. Se compara con la intermediación de GDS:
  - el estado `dominio` es el cuello de botella los dos días por las dos medidas;
  - la intermediación **sobrevalora** estados con muchas alternativas (`exec:NASHUA:admin` el día 1 es
    el segundo por intermediación y no corta ningún activo).
- [x] **Caminos mínimos ponderados** (Dijkstra) *(15-11-2026)*, con el coste de cada paso: 0 si está
  confirmado, −ln(EPSS) si explota una vulnerabilidad y 1 para el resto (heurística declarada).
  - **Límite medido:** GDS trata el grafo de derivación como un grafo normal, y una regla con dos
    precondiciones le parece alcanzable con una. De los 4 caminos por escenario, **3 son pruebas válidas
    el día 1 y 2 el día 2**; a los demás les falta la precondición de las credenciales. Por eso las
    rutas se extraen con la búsqueda de pruebas propia (F5.3) y Dijkstra queda como contraste.
- [ ] **Comunidades** (Louvain) → 🟢 no se calculan: con 4 equipos monitorizados no aportan nada.

### F5.5 — Orquestación con Dagster

- [x] **El ciclo a mano, con un comando** *(15-11-2026)*: `graph/pipeline.py` encadena inventario → capa
  sintética → hechos → rutas → analítica para un escenario. Cada paso es idempotente y devuelve su
  resumen. Las conexiones salen del entorno (`NEO4J_URI`, `CH_HOST`…).
- [x] Dagster en el compose (perfil `orchestration`), con versión fijada *(15-11-2026)*: **1.13.30**,
  imagen `tfg/dagster` construida sobre la de Soufflé, para que el razonador corra dentro del mismo
  contenedor sin acceso al socket de Docker. Solo ve `graph/`, `cti/` y `orchestration/` en solo lectura
  y `data/graph`; no se le montan los `.env`. `./scripts/up.sh orchestration`, en `localhost:3000`.
- [x] **Activos** *(15-11-2026; `orchestration/definitions.py`)*: `inventario`, `capa_sintetica`, `hechos`,
  `rutas` y `analitica`, con una **partición por escenario**, y `caducidad_indicadores`. Dagster no añade
  lógica: cada activo llama a la misma función que se lanza a mano, y guarda sus cifras como metadatos.
- [x] **Automatización** *(15-11-2026)*:
  - sensor `campanas_nuevas`: cuando cambian las campañas del Pilar A de un escenario en ClickHouse,
    lanza su ciclo;
  - planificación `caducidad_diaria` (06:00): marca los indicadores caducados por tipo
    (`cti/feeds/caducidad.py`: 47 días para IP y URL, 300 para dominios y 460 para ficheros, las vidas de
    OpenCTI). A 15-11-2026, **29.810 de 135.737 caducados**.
- [x] Un solo lanzamiento reconstruye el grafo razonado de extremo a extremo *(15-11-2026: el día 2
  completo, dentro del contenedor, en unos 8 s; campañas explicadas 6 de 6)*.
- [ ] **Pendiente:** el refresco del feed de ThreatFox como activo (necesita la clave de abuse.ch dentro
  del contenedor, como secreto) y las cargas de ATT&CK y de los perfiles de ML-2.

### F5.4 🧠 — ML-3: aprendizaje sobre el grafo (lo neurosimbólico)

**Este es el componente de mayor valor diferencial del trabajo.**

- [x] **1. Datos y protocolo, fijados antes de entrenar** *(15-11-2026; `ml/graph/datos.py` y la cabecera
  de `ml/graph/evaluar.py`)*:
  - **Datos:** 227 entidades de ATT&CK v19.2 (172 grupos y 55 campañas) con sus técnicas padre: 4.704
    relaciones y 222 técnicas. Se evalúa con las 202 que tienen 5 técnicas o más.
  - **Tarea:** dada una parte de las técnicas de un actor (la consulta), ordenar las demás.
  - **Reparto por familia:** un grupo y las campañas que ATT&CK le atribuye van al mismo bloque (204
    familias), porque comparten técnicas. 5 bloques; la entidad evaluada nunca está en el entrenamiento.
  - **Ocultación:** por entidad, 5 repeticiones ocultando el 30 % de sus técnicas.
  - **Métricas:** exhaustividad a 5 y a 10, MRR, MAP y AUC, por entidad.
  - Sin búsqueda de hiperparámetros.
  - **Regla de decisión:** el bucle usa el sistema de mejor MRR; uno aprendido solo se adopta si supera a
    la mejor línea base con una fracción de diferencias ≤ 0 menor que 0,05 (remuestreo emparejado por
    entidad, 10.000 muestras).
- [x] **2. Líneas base y 3. modelo** *(15-11-2026; `ml/graph/evaluar.py`, 9 tests)*: popularidad,
  coocurrencia entre técnicas (`knn_tecnicas`) y voto de las 20 entidades más parecidas
  (`knn_entidades`); embeddings **FastRP de GDS** sobre el grafo de entrenamiento, y un sistema
  **combinado** (regresión logística sobre las cuatro puntuaciones y el solape de tácticas, ajustado
  dentro de los bloques de entrenamiento).
- [x] **4. Evaluación** *(15-11-2026)*, 202 entidades y 222 técnicas candidatas:

  | Sistema | R@5 | R@10 | MRR | MAP | AUC |
  |---|---:|---:|---:|---:|---:|
  | popularidad | 0,251 | 0,382 | 0,610 | 0,319 | 0,863 |
  | knn_tecnicas | 0,279 | 0,412 | 0,670 | 0,358 | 0,872 |
  | **knn_entidades** | 0,283 | 0,415 | **0,691** | 0,372 | 0,864 |
  | fastrp | 0,221 | 0,336 | 0,598 | 0,287 | 0,830 |
  | combinado | 0,278 | 0,424 | 0,679 | 0,372 | 0,878 |

  - **Resultado negativo para los modelos aprendidos, y se informa como tal.** FastRP queda por debajo de
    la mejor línea base (−0,093 de MRR, IC 95 % [−0,126, −0,060]) e incluso de la popularidad. El
    combinado no la supera (−0,012 [−0,024, +0,001]).
  - **Mirar la consulta sí aporta:** `knn_entidades` supera a la popularidad en +0,081 de MRR
    [+0,048, +0,113]. Aun así, la popularidad sola ya da un AUC de 0,86: las técnicas genéricas
    dominan, como avisó 6c en F4.
  - **Decisión (regla fijada antes): el bucle usa `knn_entidades`.** No se ajusta nada tras ver las
    cifras, y no se entrena una GNN: con 227 entidades, los modelos con más parámetros no han dado
    margen sobre los vecinos más próximos. Queda como trabajo futuro con más datos.
- [x] **5. 🔑 El bucle neurosimbólico** *(15-11-2026; `ml/graph/bucle.py`, 4 tests;
  `graph/datalog/tecnicas.json` enlaza cada regla con su técnica)*:
  ```
  el modelo propone técnicas probables  ──►  el razonador comprueba cuáles son FACTIBLES ahora
        ▲                                                        │
        └──── solo se presenta lo que la lógica deriva, y dónde ◄─┘
  ```
  Tras cada campaña detectada: el modelo (entrenado sin la familia de APT29) ordena las técnicas aún no
  vistas, y el razonador da la **frontera**, las reglas aún no confirmadas cuyas precondiciones ya se
  cumplen. Se presenta solo la técnica que alguna regla factible realiza, con el equipo o la cuenta. El
  resto se descarta, distinguiendo «no factible ahora» de «sin regla que la modele».
- [x] **6. Evaluación del bucle** sobre APT29 *(15-11-2026; caso de estudio: 2 escenarios, 8 transiciones)*:
  - **El paso siguiente real estaba en la frontera del razonador en 6 de 8 transiciones.** Las dos que
    faltan son repeticiones: robar las credenciales de una cuenta que el adversario ya tenía, que no
    cambia su estado.
  - **El modelo solo predice mal el paso siguiente:** en las 3 transiciones con técnica nueva la tenía en
    los puestos 43, 18 y 151 de 222. **Tras verificar** queda en los puestos 2, 2 y 4, pero entre 3 o 4
    opciones factibles: quien acota es el razonador, y el modelo ordena poco y no muy bien.
  - **De las 10 primeras propuestas del modelo, 8,8 de media no tienen regla** (descubrimiento,
    recolección, mando y control). El razonador modela acceso, escalada, credenciales y movimiento
    lateral, y esa cobertura es el límite del bucle.
  - Frente al plan de emulación, 5,2 de las 10 propuestas son técnicas del plan aún no observadas; con
    la popularidad, 6,0. **En nuestro corpus el modelo adoptado no mejora a la popularidad.**
  - **Lectura:** el bucle funciona y cumple su garantía (nada se presenta sin derivación), pero su valor
    en este corpus lo pone la parte simbólica. La parte aprendida aporta poco con estos datos.
- [ ] **7.** 🟢 **Clasificación de nodos**: criticidad de un activo por su posición en el grafo.

### 📦 Entregables F5
`graph/model.md` · `graph/seed/` · `graph/inventory/` · `graph/datalog/*.dl` ·
`ml/graph/` (líneas base, predicción de enlaces, bucle neurosimbólico) · definiciones de Dagster

### ✅ DoD — cumplido (15-11-2026); falta pasarlo a la memoria
1. ✅ Grafo poblado con topología, vulnerabilidades, ATT&CK, CTI y campañas, con la procedencia de cada
   dato (observado, inferido, sintético o derivado).
2. ✅ Métricas GDS calculadas (centralidad, cuellos de botella y caminos ponderados).
3. ✅ Reglas Datalog derivando rutas no triviales (hasta 6 pasos), explicables paso a paso.
4. ✅ **Modelo de grafo entrenado y evaluado** con ocultación de aristas y frente a líneas base. Resultado
   negativo: los modelos aprendidos no superan a los vecinos más próximos.
5. ✅ **Bucle neurosimbólico funcionando**: sugerencias del modelo verificadas por el razonador. En el
   corpus, el valor lo pone la parte simbólica.
6. ✅ El ciclo del grafo se reconstruye con un lanzamiento de Dagster.

### ⚠️ Riesgos
| Riesgo | Mitigación |
|---|---|
| El modelo no supera a la popularidad | Se informa como resultado; las líneas base son parte del entregable y el bucle funciona con cualquiera de ellas |
| El escenario sintético parece un decorado | Mínimo y declarado; lo observado y lo sintético se distinguen en cada nodo, y las reglas clave usan evidencia observada |
| El modelo sugiere técnicas absurdas | Por eso se **verifican** con el razonador antes de presentarse |
| Curva de Datalog | Empezar con 5 reglas y crecer |
| Explosión combinatoria de rutas | Acotar profundidad, podar por umbral, quedarse con el top-K |
| Dagster se come el tiempo | Va después de que el ciclo funcione a mano; solo envuelve funciones ya probadas |

---

## F6 — Pilar C: priorización explicable 🟠

**Estimación:** 2–3 semanas · **Prerrequisitos:** F3, F5

> ✅ **Núcleo cerrado el 19-12-2026.** Diseño, decisiones D1–D5, protocolo y resultados en `scoring/model.md`, que manda
> si algo difiere. Resumen: la puntuación desempata (26 valores frente a los 4 de la severidad) y es estable ante los
> pesos, pero **no se demuestra que ordene mejor que la severidad** (AUC 0,65 frente a 0,58; el intervalo de la
> diferencia incluye el cero).
>
> **Mejora propuesta:** `scoring/mejoras.md`. Protocolo escrito antes de medir y resultado en
> `scoring/protocolo-ataque-normal.md`: contar las reglas distintas que saltan en un equipo en una hora separa el ataque de
> la actividad normal mejor que la severidad en los siete escenarios nuevos (AUC ajustado de 0,92 frente a 0,61). Se usará
> para ordenar alertas, no campañas (paso 4). La validación en Windows de las
> alertas agrupadas en filas se paró sin medir: los datos dan 3 casos y hacían falta 6 (paso 5b, en
> `scoring/protocolo-filas-windows.md`). La lista tendrá los dos
> órdenes, empezando por variedad, y está en la API (paso 5c) y en el portal (5d).
>
> **Entra en el MVP:** F6.1 y la API mínima de F6.3. **Extra:** ML-4 (F6.2) y el resto de la API.

Lo que cambió al mirar los datos (69 campañas v2):

- La severidad no prioriza: 57 de 69 son «alta».
- Solo 10 campañas tienen grafo, y pertenecen a dos ataques. El top-10 no sirve para medir la estabilidad.
- La coincidencia con CTI y la anomalía no tienen dato hoy. Se declaran «sin dato», nunca 0.

### F6.1 — Modelo de puntuación

- [x] **Fórmula** con factores independientes normalizados a [0,1] (en el MVP, cinco; `scoring/model.md`):
  ```
  score = w1·confianza_detección    (nivel Sigma, etapas de la campaña)
        + w2·severidad_táctica      (posición en la kill chain)
        + w3·criticidad_activo      (valor de negocio + centralidad GDS)
        + w4·proximidad_ruta        (1 / saltos hasta el activo crítico)
        + w5·confianza_CTI          (coincidencia con IOC/actor conocido; perfiles de F4.3)
        + w6·explotabilidad         (EPSS/CVSS)
        + w7·anomalía 🧠            (puntuación del detector de F2)
  ```
- [x] Implementar `scoring/score.py` devolviendo **siempre** la descomposición y una narrativa legible.
- [x] **Análisis de sensibilidad:** variar pesos ±30 % y medir estabilidad del top-10. *Tau-b mínima de 0,84; el top-10 conserva al menos 8 de 10.*

### F6.2 🧠 — ML-4: aprender los pesos 🟢 *(extra tras el MVP)*

> El paso 2 tiene un problema: si la gravedad se deriva de la etapa y de la criticidad, sale de los mismos factores
> que el modelo usa como entrada. Si se hace, hay que etiquetar a ciegas, con el plan de emulación y sin ver la
> puntuación. El paso 1 (pesos iguales y sensibilidad) sí entra en el MVP.

- [ ] **1. Línea base:** pesos iguales + análisis de sensibilidad. *Referencia de comparación.*
- [ ] **2. Etiquetado:** construir un conjunto de incidentes con gravedad anotada, derivada de
  la verdad conocida de los datasets (etapa alcanzada, criticidad del activo implicado).
- [ ] **3. Modelo interpretable:** regresión logística o *gradient boosting* con pocas
  características. **No** usar modelos opacos: rompería el requisito de explicabilidad.
- [ ] **4. Atribución:** SHAP sobre el modelo para mantener la descomposición por factores.
  La explicación sigue existiendo, pero ahora los pesos están justificados por datos.
- [ ] **5. Comparar:** pesos iguales vs. pesos aprendidos, midiendo si el incidente real
  aparece antes en el ranking (precision@K, MRR).
- [ ] **6. Riesgo a documentar:** con pocos incidentes etiquetados hay riesgo de sobreajuste.
  Si el conjunto resulta insuficiente, **reportarlo como tal** y quedarse con los pesos fijos
  justificados. Un resultado negativo bien argumentado es un resultado válido.

### F6.3 — API

- [ ] `api/` con FastAPI: `/incidents`, `/incidents/{id}`, `/incidents/{id}/path`,
  `/graph/subgraph`, `/attack/coverage`, `/stats/overview`, `WS /ws/alerts`.
  ↪️ **MVP:** `/api/incidents`, `/api/incidents/{id}`, `/api/incidents/{id}/path`, `/api/stats/overview` y
  `/api/health`. El resto, extra.
  ✅ Hechos los cinco del MVP (19-12-2026).
  ➕ `/api/alerts`, la lista de alertas agrupadas en filas, por variedad o por severidad (20-12-2026).
- [x] Modelos Pydantic → OpenAPI automático. Tests con pytest + httpx.

### ✅ DoD
1. ✅ Todo incidente con puntuación, descomposición y narrativa (69 de 69).
2. ✅ Análisis de sensibilidad hecho.
3. ✅ Pesos iguales frente a ordenar por severidad (B3). *(Extra: pesos aprendidos.)*
4. ✅ API funcionando, documentada y con tests.

---

## F7 — Evaluación cuantitativa 🟡

**Estimación:** 2–3 semanas · **Prerrequisitos:** F3 mínimo, idealmente F5–F6

> **Forma de trabajo desde F7 (decidida por Javier el 19-12-2026): paso a paso.** Cada paso se propone, Javier lo
> aprueba, se hace y se revisa antes de empezar el siguiente. Ningún agente hace una fase entera de una vez.
>
> **MVP (05-02-2027).** Protocolo previo, consolidación de F3 a F6, comparación con las líneas
> base B1–B4 y rendimiento por etapa con la carga actual. La consolidación, los subpasos, los
> presupuestos y el rendimiento tienen comandos de reproducción separados hasta integrar el informe final.
> **Extra:** cargas ×10 y ×100, Log4Shell, GoldenSAML, B5 (Wazuh) y ML-4.
>
> **Corte del 24-12-2026.** [Protocolo](evaluation-protocol.md) · [Análisis](f7-consolidacion.md) ·
> [JSON reproducible](../eval/resultados/consolidacion.json). Sobre las mismas 110 capturas de F3 la
> precisión estricta pasa de 36/55 a 43/58 y la reducción global de 12,23 % a 7,91 %. La v2 completa
> alcanza 53/69 sobre una muestra ampliada. Son resultados retrospectivos con revisión pendiente.

- [x] **1.** Fijar el protocolo antes de las pruebas nuevas. Original del 20-12 y revisión del 24-12.
- [x] **2.** Consolidar las fichas y revisiones históricas, reconstruir P1–P3 y verificar los resultados
  preexistentes con `.venv/bin/python eval/run_evaluation.py --check`. Sin cambios en las tablas.
- [ ] **3.** [Revisión de etiquetas y cobertura por subpaso](f7-subpasos.md).
  - [x] **3.1** Fijar la referencia de APT29 antes del cruce. 140 subpasos, seis omitidos, 134 candidatos.
  - [x] **3.2** Medir P4. Con evidencia directa en los originales, 13 de 51 tienen alerta exacta y nueve
    coinciden en técnica padre. Cinco llegan a campaña, uno por registro directo.
  - [x] **3.3** Contraste técnico de 69 campañas y 48 alertas. Lote local seudonimizado para revisión.
  - [ ] **3.4** Recoger las valoraciones humanas independientes, medir acuerdo si hay dos y adjudicar.
    Mantener abiertas las siete confirmaciones históricas y estudiar el caso de doble patrón.
  - [x] **Reserva APT3.** [Criterios previos](f7-apt3-metodo.md) · [Informe y reproducción](f7-apt3.md) ·
    [Resultados](../eval/resultados/apt3/resumen.json). Alerta exacta en 10/23 acciones documentadas
    en CALDERA y 15/45 en Empire. Ninguna llegó a una campaña por sus evidencias. P1 superó el límite
    del productor en CALDERA. Control de transporte aparte. Verificar con `.venv/bin/python -m eval.reserve.report --check`.
    APT3 queda fuera de APT29 y se reserva en adelante para regresión.
- [x] **4.** [P5 y P9 por presupuesto](f7-presupuestos.md) · [Método](f7-presupuestos-metodo.md) ·
  [Resultados](../eval/resultados/presupuestos.json). Reproducir con `.venv/bin/python -m eval.budgets --check`.
  - [x] **4.1 · P5.** Calibración en 440 ventanas de 15 equipos. En la VM, con Sigma desde nivel medio,
    ML-1 mantiene 4/4 ventanas de prueba y eleva de 3 a 58 las marcadas entre 65 de referencia.
    Las alertas de la ventana de T1055 corresponden a otra técnica y son posteriores al intento bloqueado.
  - [x] **4.2 · P9.** En las 67 y 74 filas de APT29, la severidad muestra más hitos en seis de ocho
    comparaciones. La variedad gana en el primer día con presupuestos de diez y cincuenta filas.
- [x] **5.** [P10 en recursos aislados](f7-rendimiento.md) · [Criterios previos](f7-p10-metodo.md) ·
  [Mediciones y huellas](../eval/resultados/p10.json). Comprobar con `.venv/bin/python -m eval.perf.report --check`.
  - [x] **A · Capacidad.** Tres repeticiones del día 1. Sigma pasa de 178 a 836 eventos/s con seis
    procesos. Coinciden las 742 alertas y Flink reproduce las cuatro campañas.
  - [x] **B · Tiempo real.** Seis reproducciones válidas entre los dos días, sin crecimiento sostenido
    ni pérdidas sin explicar. El p99 medio hasta consulta fue de 10,62 y 15,71 s. [Colas](../eval/resultados/p10-colas.svg).
    La primera alerta se midió en 13 de 51 subpasos confirmados. Los otros 38 siguen sin alerta.
  - [x] **C · Recursos.** CPU y memoria por proceso y contenedor cada cinco segundos y en los límites.
  - [x] **D · API.** Nueve consultas con un cliente local, 20 llamadas de calentamiento y 200 medidas
    por consulta y repetición. [Control con arranque TCP](../eval/resultados/p10-tcp.json).
  - [x] **E · Modelos.** Ajuste de ML-1 y ML-3 e inferencia de ML-2 con los pesos existentes.
  - [x] **Versión 3 experimental.** [Método](v3-metodo.md) · [Resultados](v3-resultados.md). Medida en dos series con una
    reserva nueva de Splunk Attack Data. Recoge más acciones, pero P1 pierde 13 campañas correctas y P4 abre 105 en la
    línea base sin ataque del laboratorio. **No se adopta: la v2 sigue siendo la validada y la del portal.** Del
    conjunto, el filtro por servicio es el único cambio que conviene incorporar.
- [ ] **6.** Informe final, figuras y memoria.
  - [x] **6.1** Resultados, conclusiones, limitaciones, resúmenes y Anexo K de la memoria (25-12-2026).
  - [x] **6.2** [`docs/results.md`](results.md) y una sola orden, `./scripts/evaluar.sh`, que recalcula y compara todas las cifras.
  - [ ] **6.3** Actualizar las cifras tras la revisión humana (3.4), si cambia alguna etiqueta.

### Métricas clásicas

- [x] **Detección.** [Cobertura por subpaso](f7-subpasos.md), pérdida de evidencia y comparación con y sin reglas específicas.
  Coincidencia por técnica en 104 capturas como análisis complementario. Sin F1 por técnica con fichas incompletas.
- [x] **Correlación.** Precisión estricta y amplia, cobertura por captura y reducción sobre evidencia y global.
  Falta la revisión independiente del paso 3.
- [x] **Priorización.** AUC y precisión a diez y veinte reproducidas. [Hitos distintos](../eval/resultados/p9-filas.csv)
  entre las primeras 5, 10, 20 y 50 filas por día, con esperanza sobre empates y recuento de alertas subyacentes.
- [x] **Razonamiento.** Recuento de campañas explicadas por Datalog v1 y v2. Una de las cuatro del primer
  día se explica aun con el patrón incorrecto. La anticipación hasta el movimiento lateral es una ampliación.
- [x] **Rendimiento.** Capacidad por etapa y latencias p50, p95 y p99 a velocidad real. Estrés como ampliación.

### Métricas de los componentes de aprendizaje

- [x] **ML-1.** [Aportación adicional y control de volumen](../eval/resultados/p5-cortes.csv). Sin mejora
  observada con el mismo coste externo. Se conserva como señal experimental.
  Las pruebas secuenciales y de autoencoder quedan como ampliaciones.
- [x] **ML-2.** Contraste de las salidas guardadas de validación cruzada por frase e informe.
- [x] **ML-3.** MRR de vecinos frente a popularidad y resultados de los modelos aprendidos.
- [ ] **ML-4.** Ampliación de prioridad aprendida y sensibilidad.
- [x] **Coste computacional.** [Tiempos de ajuste e inferencia y memoria](f7-rendimiento.md). Entrenamiento de ML-2 histórico.

### Líneas base (esencial)

- [x] **B1.** Todas las alertas de Sigma sin correlación.
- [x] **B2.** Sigma, Sigma con ML-1 y Sigma con volumen. Presupuestos medio y alto y coste real externo.
- [x] **B3.** Severidad frente al contexto en campañas y frente a variedad en filas de alerta.
- [x] **B4.** Popularidad como referencia de ML-3. Las rutas de Datalog no dependen de ML-3.
- [ ] **B5:** 🟢 mismas reglas en un SIEM abierto (Wazuh) → comparación externa.

- [ ] Automatizar todo en `eval/run_evaluation.py` (un comando → métricas + gráficas).
- [ ] ≥3 repeticiones por experimento; reportar media y desviación.
- [ ] `docs/results.md` con el análisis, **incluidos los fallos y su explicación**.

### ✅ DoD
1. Protocolo escrito antes de los experimentos.
2. Todas las familias de métricas calculadas, incluidas las de ML.
3. Comparación contra ≥4 líneas base.
4. Resultados reproducibles con un comando.
5. Figuras listas para la memoria.

---

## F8 — Frontend SaaS 🟢

**Estimación:** 3–4 semanas · **Prerrequisitos:** F6

> 🟢 **No es necesaria para aprobar bien.** Cae en la peor época del curso. Por eso se divide
> en **MVF (~1 semana)** y completo, con fecha límite dura: **si el 1 de mayo no está el MVF,
> se congela**.
>
> **Replanificado el 19-12-2026:** el MVF entra en el MVP del 05-02-2027. El portal ya tiene las pantallas; lo que
> falta es **conectarlo**. La fecha límite del 1 de mayo queda para lo demás.

**MVF, en orden:**

- [x] **1.** Elegir la fuente en `frontend/src/api/fuente.ts`: API o datos locales. **Los datos locales se conservan**
  para poder hacer la demo sin servicios; el portal dice cuál está usando.
  ↪️ *20-12-2026:* hecho para Alertas, Incidentes y los indicadores de Situación. Faltan las demás pantallas.
  ↪️ *25-12-2026:* hecho en todas. La API da además la situación de cada ataque en el tiempo, sus alertas una a una, las
  pruebas de cada incidente, la cobertura de las reglas, los cuadros de observabilidad y los grupos, informes e
  indicadores. Sin ella se usa su copia, exportada con el mismo código, y la barra superior lo dice.
- [x] **2.** `useIncidentes`: prioridad, factores y cobertura. Cambia el test que hoy comprueba que **no** hay
  prioridad, porque ya la habrá.
  ↪️ *20-12-2026:* hecho en `/incidentes`: los 69, en dos listas por cobertura. Desde el 25-12-2026 ninguna pantalla usa
  ya las 12 campañas de octubre.
- [x] **3.** Detalle del incidente: desglose de la puntuación y ruta de ataque, con lo sintético marcado.
  ↪️ *20-12-2026:* hecho. La ruta sale en los 10 incidentes con grafo; en los otros 59 se dice que no la hay. Cada paso
  está confirmado por una detección o es solo posible.
- [x] **4.** Situación: indicadores desde `/api/stats/overview`.
  ↪️ *20-12-2026:* hecho. Los paneles de APT29, debajo, usan la detección actual desde el 25-12-2026.
- [x] **5.** Evaluación: los resultados de F7.
  ↪️ *25-12-2026:* seis preguntas con lo publicado hasta P10. `python -m api.exportar_evaluacion` lo reúne de los ficheros
  de resultados y `--check` falla si se queda atrás. Cada pregunta termina con lo que falta por medir.
- [x] **6.** Playwright con la API levantada y sin ella.
  ↪️ *25-12-2026:* a 1280, 1440 y 1920 px. Con `E2E_API=1` comprueba que las 17 páginas leen la API y ninguna, la copia.
- [x] **7.** ➕ **Rediseño del portal** *(25-12-2026, pedido por Javier)*. Las quince entradas del menú pasan a cinco secciones
  con submenú y diecisiete apartados. No se pierde ninguna función. Detalle en `frontend/README.md`.
  - La red de APT29 en 3D con el tiempo real del ataque, y qué medidas lo cortan: el navegador aplica las reglas de
    `graph/datalog/contencion.dl` y una prueba lo compara con Soufflé en 2.118 casos.
  - Nuevo: la rueda de técnicas en 3D para comparar lo visto con los grupos de ATT&CK, la huella de cada informe frente a
    las reglas y la consulta de indicadores.

Fuera del MVF: F8.2 (varias organizaciones y JWT), informes PDF, WebSocket y cambiar los pesos desde la interfaz.

- [ ] **F8.0** Nombre y marca · 2–3 *personas* · `docs/product-brief.md`.
  ↪️ *24-12-2026.* **Zenit**, con Z geométrica en el portal y en la demo. Se conserva la imagen de octubre
  en `frontend/docs/marca/`. Pendientes las personas y el documento de producto.
- [ ] **F8.1** React 18 + TypeScript + Vite · Tailwind + shadcn/ui · TanStack Query ·
  Recharts · Cytoscape.js (grafo) · Zustand. Sistema de diseño (tema oscuro, códigos de severidad).
  ↪️ **Base hecha (23-09-2026), con el stack del portal de PIDS:** React 19 + Vite 8 + Tailwind 4 +
  shadcn/ui + TanStack Query + Recharts; el grafo del pipeline en SVG propio. Cytoscape.js se aplaza
  al grafo de ataque (F5, cientos de nodos) y Zustand no hace falta aún. En vez del tema oscuro, una
  **paleta gris de baja luminancia** (sin superficies blancas, pensada para turnos largos en un SOC)
  con escala de severidad propia. Sin backend: datos simulados con la procedencia de cada cifra
  marcada. Detalle en `frontend/README.md`.
  ↪️ *25-12-2026:* dos temas con el contraste medido y los datos de la API. Recharts se quita: los gráficos son propios.
- [ ] **F8.2** Multi-tenancy (`tenant_id` filtrado **en la capa de datos**) + JWT con roles.
  Sembrar 2–3 organizaciones de demostración.
- [ ] **F8.3 MVF:** Panel de situación · Cola de incidentes · **Detalle de incidente**
  (línea de tiempo + desglose de puntuación + ruta de ataque).
- [ ] **F8.3 Completo:** Explorador del grafo · Matriz ATT&CK · Inventario de activos ·
  Panel CTI · Informes PDF · Ajustes (¡tocar los pesos y ver cambiar el ranking!) ·
  Alertas en vivo por WebSocket.
  ➕ *Hecho el 24-10-2026:* **maqueta 3D de la organización** en la demo de conciencia situacional (three.js + React Three
  Fiber, carga diferida): zonas como plataformas escalonadas, ataque en arcos, ruta probable; la vista 2D sigue por
  defecto. Y el **explorador del grafo** pasa a columnas por momento con pasos numerados y un recorrido paso a paso.
  Segunda vuelta el mismo día: un modelo por tipo de activo (puesto, rack, controlador, base de datos, cintas, web,
  VPN, correo, OT), salas más espaciadas, cámara que **sigue el ataque** o **vista general que gira**, y panel
  **«Por qué»** al pinchar un activo (qué lo alcanzó, qué lo detectó, qué lo amenaza).
  Tercera vuelta: las trazas del ataque en 2D se animan mientras avanza la simulación, y se añade el **mundo** (de
  dónde viene y adónde va el ataque) en **mapa 2D y globo 3D**, con ubicaciones ilustrativas.
  ➕ *Idea anotada el 21-10-2026, hecha como demo ilustrativa el 24-10:* **mapa mundial** del origen y el destino del
  ataque (mapa 2D y globo 3D en `/conciencia`). Para que sea real y en tiempo real requiere IP públicas (el corpus solo
  tiene direcciones privadas de laboratorio), GeoIP local en el servidor y el WebSocket de F6.3. Detalle en
  `frontend/docs/plan-mejora.md` §8.
  ➕ *Idea anotada el 21-10-2026:* **mapa mundial en tiempo real** del origen y el destino de las alertas. Requiere IP
  públicas (el corpus actual solo tiene direcciones privadas de laboratorio), GeoIP local en el servidor y el WebSocket
  de F6.3; sin eso, solo ilustrativo. Detalle en `frontend/docs/plan-mejora.md` §8.
  ↪️ **Boceto ilustrativo construido (21-10-2026)** en `/mapa`: rutas animadas de Helios con pausa, filtros,
  zoom y detalle, cartografía local y procedencia explícita. La conexión a datos reales sigue pendiente.
- [ ] **F8.4** Estados de carga y vacíos · responsive · accesibilidad básica ·
  **modo demo** (un botón lanza el replay) · Dockerizar · **grabar vídeo de 3–5 min**.

---

## FA — Ampliación de la cobertura de detección 🟢 (condicionada)

> **Propuesta de Javier (26-10-2026).** Cuando el núcleo esté asentado, extender la detección a
> más tipos de ataque y a fuentes que no sean Windows (Linux, red), y generar datos propios
> con simulaciones si los públicos no bastan.
>
> **Condición de entrada:** el punto de control del **28-02-2027** cumplido (F3 cerrada y F5
> simbólico, el núcleo defendible) **o** ir claramente adelantado al calendario. Es lo
> primero que se recorta si aprieta el tiempo (R9, R14): se planifica ahora para que, si
> llega, no improvise el diseño.
>
> **Valor para la memoria:** demuestra que la arquitectura **generaliza**. Una fuente nueva
> solo exige un mapeador a OCSF, reglas Sigma de su plataforma y, si acaso, un patrón: el bus,
> la detección, el CEP, el grafo y la priorización no cambian. Es el argumento a favor de
> haber elegido OCSF como esquema canónico.

Orden por coste/beneficio (de menos a más esfuerzo). Revisado el 04-11-2026 con la
propuesta de datasets y de DoS/DDoS. Los conjuntos externos se descargan con el inventario de
`data/external/MANIFEST.md` (procedencia, licencia, tamaño y SHA-256) y **se verifican antes de
usarse**: canales, cómo se etiquetaron y si encajan con el normalizador.

> **Datos disponibles a 05-11-2026** (detalle, sumas y licencias en `data/external/MANIFEST.md`;
> resumen del otro agente en `data/external/RESUMEN_PARA_BITACORA_ROADMAP.md`). Que estén en
> disco **no cierra ninguna fase**: ninguno está normalizado ni integrado.
> - **FA.3 COMISET:**
>   - LAB (4,91 GB) en disco;
>   - **REAL descargado entero** (31,7 GB, MD5 correcto; su JSON ocupa 934,5 GB y no se extrajo);
>   - piloto: 100.000 registros de dos hosts, una hora cada uno, en `comiset/real-sample-v1/`.
>
>   Es un prefijo, no una muestra representativa: el 99 % son Sysmon 10. Además, el JSON trae un
>   envoltorio de Elasticsearch que el normalizador no entiende todavía.
> - **FA.4:** CAM-LDS v2 (escenarios 1 y 3), AttackMate, Splunk cron, AIT Alert Data Set y **AIT
>   LDS v2** (`russellmitchell.zip`, 7,13 GB, sin extraer). Las etiquetas de AIT salen de reglas,
>   no son verdad independiente.
> - **FA.5:**
>   - **en disco:**
>     - **Orion 2026, CSV de flujos (06-11-2026, conjunto principal de FA.5).**
>       - ZIP oficial de 2,98 GB; el SHA-256 del editor coincide.
>       - Cinco días en CSV comprimido con zstd (unos 11 GB descomprimido): 25,6 millones de flujos
>         etiquetados, 95 columnas.
>       - Se lee en streaming sin extraer. El PCAP no se ha adquirido.
>     - BOUN DDoS, SDN TCP-SYN, AdDDoSDN y DDoS con tráfico de fondo de 100 IP;
>     - **CICIDS2017 corregido** (revisión DistriNet/CNS2022). Su DDoS va tras NAT, así que no
>       prueba orígenes distintos ni indisponibilidad;
>     - **CSE-CIC-IDS2018, día 20:** solo Benign y LOIC-HTTP. Sus horas no llevan AM/PM, así
>       que **no sirve como verdad temporal ni para medir latencia**;
>   - **bloqueado:** CICDDoS2019.
> - **FA.6:** Splunk dcrypt (T1486) y shadowcopy (T1490), señales sueltas. Sus capturas son de años y
>   hosts distintos: no se pueden unir como una campaña.

> **Tramo mínimo realista** (las prácticas van de febrero a mayo): FA.1, FA.2, una muestra de
> FA.3 y el escenario 1 de CAM-LDS de FA.4 como prueba de generalización de P3. El resto queda
> como trabajo futuro en la memoria si no da tiempo.

- [x] **FA.0 Laboratorio versionado (08-11-2026, por reconstrucción; detalle en F2.3).** El
  etiquetado reproduce el dataset final fila a fila; `run-lab.ps1` se perdió con la VM.
- [~] **FA.1 Red con Zeek** (ya pendiente en F3.1). *(07-11-2026, agente de FA; rama `fa-datasets`.)*
  - Mapeador `pipeline/normalize/zeek.py` (conn → 4001, dns → 4003), con tests. Se usan los logs
    individuales, sin el combinado: 666 eventos de day1 y 1.422 de day2, todos normalizados.
  - **Cruce con P2: ninguna arista confirmada.** Las 17 de day1 y las 8 de day2 coinciden en topología
    (IP y puerto destino), pero ninguna en los cuatro valores, ni siquiera sin mirar la hora. Los
    registros de Zeek son 51 h y 25 h anteriores a los de Windows. **Los logs de Zeek de OTRF son de
    otra ejecución de la emulación**: valen para topología, no para confirmar aristas.
  - Sigma solo carga reglas de Windows, así que Zeek da 0 alertas por construcción. Faltan las reglas de red.
  - Texto original de la tarea: `conn.log` y `dns.log` de APT29 vienen
  en JSON en el clon de OTRF, para los dos días: mapeador a OCSF (Network Activity, DNS) y
  topic `raw.net.zeek`. **Primer uso: cruzar la conexión de Zeek con la arista de host que ya
  usa P2.** Primer paso multi-fuente real, sin datos nuevos.
- [x] **FA.2 apt29 day2** *(07-11-2026, agente de FA + coordinador; rama `fa-datasets`)*:
  - 587.286 registros: 585.479 normalizados (99,7 %) y 1.807 a la DLQ con motivo. 290 alertas distintas y 5 campañas.
  - **Verdad parcial** (40 técnicas, del plan XLSX y del escenario 2), añadida al CSV sin tocar las 110
    filas existentes. **Pendiente de revisión por Javier.**
  - Campañas: P1 tres (dos verdaderas con Mimikatz y **una falsa por `wininit`/`csrss` → LSASS**, el
    mismo ruido de la revisión de F3), P2 una (UTICA → SCRANTON, paso 20.B) y P3 una (elusión de
    UAC, 14.A). **Precisión por campaña 4/5 = 0,80.** El salto a NEWYORK no se detecta por diseño,
    porque en day2 es el controlador de dominio.
  - **F3 invariante:** la foto antes y después coincide en los 110 datasets originales. Se informa aparte; las cifras oficiales de F3 no cambian.
  - Texto original de la tarea: más ataque y más tráfico benigno sobre la
  misma infraestructura. No pide mapeadores nuevos; útil para los falsos positivos.
- [x] **FA.3 Validación externa en Windows: COMISET** *(07-11-2026: REAL v2; 08-11-2026: LAB)*.
  - Adaptador `pipeline/normalize/comiset.py` para el envoltorio de Elasticsearch, con auditoría de 44 pares evento/campo sin discrepancias.
  - Host 1: 99.749 eventos, **3 alertas, todas candidatas a falsa alarma** («Removal Of SD/Index Value
    to Hide Schedule Task») y 0 campañas. **El piloto solo cubre 6 min 13 s**, así que la tasa no es
    representativa.
  - Host 2: los 251 registros son de canales sin mapeador.
  - **v2 (07-11-2026), hecha:**
    - **censo completo del ZIP** (`fa_comiset_v2_extract.py --solo-censo`, 933 GB en 59 min): 202,3 M de registros,
      16 equipos y 14 días (27-06 a 20-07-2022); el 99,98 % es Sysmon;
    - selección (`fa_comiset_v2_select.py`): 8 horas por equipo repartidas por toda su actividad, con un tope de
      20.000 registros por hora; 110 horas, 1,75 M de registros y 13 días. Cada hora es un dataset;
    - normalización sin servicios al 99,91 % (el 97 % son Sysmon 10). Carga en 4 lotes aislados; **F3 intacto en
      los 4**.
    - **Hallazgo:** un equipo, `desktop-mh88805`, tiene **Atomic Red Team instalado y ejecutando pruebas**
      (`C:\AtomicRedTeam\…`): no es actividad normal. Se separa como `fa_art`. Ahí el pipeline da 1.183 alertas
      (251 altas) y **4 campañas** (P1 ×2, P3 ×2): detección correcta de actividad ofensiva no etiquetada.
    - **Falsas alarmas en los 15 equipos normales** (106 horas, 1,67 M de eventos, 50,6 h observadas):
      **48 alertas (0,95 por host-hora), 3 de nivel alto (0,06 por host-hora) y 0 campañas** (cota superior
      del 95 %: 0,06 campañas por host-hora, regla del tres). Las reglas son mantenimiento de Windows (limpieza de
      tareas programadas por `svchost`, `bcdedit`, CrashControl). La estimación del piloto (≈29 alertas por
      host-hora en 6 minutos) no era representativa.
    - Para cargar el lote 4 hubo que subir el límite de ficheros abiertos de Redpanda (compose: `ulimits nofile`
      65536): con 1024 solo cabían ~204 particiones.
  - **LAB (08-11-2026), validación de v1 frente a v2 en datos que ningún ajuste ha visto:**
    - Un solo equipo (P2 no se puede observar). Se eligieron 12 horas de ataque (las de más etiquetas de las
      técnicas de interés) y 6 de control. Resultan 600.218 eventos normalizados y F3 queda intacto. La detección
      de un único equipo va lenta: 255 ev/s con v1 y unos 90 con v2. Hizo falta `fa_execute.py --resume` y subir
      el tope de tandas.
    - **v1 y v2 dan lo mismo: 85 alertas y 0 campañas.** En las 6 horas de control hay 0 alertas.
    - **Las etiquetas del LAB son en su mayoría ruido de sus reglas:**
      - el 95 % de las T1055.001 son `explorer.exe` abriendo `msascui.exe` o `taskmgr.exe` con 0x1410,
        comportamiento normal de Windows;
      - las T1003.002 son escrituras de `srtasks.exe` (Restaurar sistema);
      - los accesos a LSASS son todos de WMI, svchost o Defender, con máscaras inocuas.
      Elegir horas por número de etiquetas eligió horas ruidosas, no horas de ataque.
    - **Sí hay un ataque real en la muestra:** el 16-11 a las 21:19, `RemoteMouse.exe` lanza un `cmd.exe` de 32 bits
      como SYSTEM (explotación de Remote Mouse para elevar privilegios), seguido de `whoami`. A las 23:19 vienen
      `ipconfig` como SYSTEM y un PowerShell interactivo como SYSTEM. El pipeline alerta justo ahí («Whoami.EXE
      Execution From Privileged Process», alta; «Local Accounts Discovery»; «Suspicious Interactive PowerShell as
      SYSTEM», alta), pero **no abre campaña P3**: ninguna regla Sigma cubre el paso de elevación (la explotación
      del servicio), y P3 necesita elevación más descubrimiento. Es un falso negativo de P3 por cobertura de reglas.
      No se ajusta sobre LAB, porque es el conjunto de validación: queda como mejora futura (por ejemplo,
      descubrimiento como SYSTEM cuyo intérprete cuelga de una aplicación de usuario).
    - Las otras 82 alertas son mantenimiento de Windows (tareas programadas, claves COM, autorun de IE): las mismas
      familias que en COMISET REAL.
    - **Conclusión:** sobre datos externos no vistos, **v2 no añade ninguna falsa alarma** respecto a v1 y conserva
      las alertas útiles. LAB no permite medir la exhaustividad de los patrones, porque sus etiquetas no son una
      verdad independiente.
  - Texto original de la tarea: (Universidad Pontificia Comillas,
  CC BY 4.0). Un laboratorio con ataques etiquetados ATT&CK (~4,9 GB) y una red universitaria
  con actividad normal (~31,7 GB). Prueba el pipeline actual **sin mapeadores nuevos** con datos
  de fuera y da fondo benigno para medir falsas alarmas. Usar una **muestra acotada**.
- [x] **FA.3b Laboratorio propio en el pipeline (origen `fa_vm`)** *(08-11-2026)*.
  - Es la única verdad **independiente de cualquier regla**: las etiquetas salen de las ventanas del manifiesto de
    captura de F2.3. Se mete por separado y no inyectado en COMISET: con un fondo de 0,95 alertas por host-hora, la
    inyección daría casi seguro el mismo resultado, y mezclaría dos configuraciones de Sysmon en un mismo equipo.
  - Adaptador `pipeline/normalize/vm_lab.py`, con 5 tests:
    - `TimeCreated` viene en hora local (Europe/Madrid) y se pasa a UTC, comprobando contra el `UtcTime` de Sysmon
      (desfase de 120 min exactos en los 11.959 eventos);
    - la identidad es la línea de origen, porque no hay número de registro.
  - Preparación (`fa_prepare_sources.py vm-lab`): 15.026 eventos, normalizados al 99,5 %; solo quedan fuera los
    81 Sysmon 22, que no tienen mapeador. Se carga la telemetría completa (lo que vería el sensor), no el CSV
    filtrado para ML-1. Dos datasets, con el corte fijado antes de detectar a las 09:00 UTC, 37 min después de la
    última ventana:
    - `VM-TFGCIBER-20260730-ataque`: 7.530 eventos, de 07:48 a 09:00. T1547.001, T1070, T1055 (bloqueado por
      Defender) y T1003.001 (comsvcs.dll). P1 esperado; P2 y P3 no, con el mismo criterio que los atómicos;
    - `VM-TFGCIBER-20260730-base`: 7.496 eventos, de 09:00 a 14:49. Línea base benigna; no se espera nada.
  - Run `fa-vm-lab` con v1, y v2 en Flink (`v2_flink.py --grupos vm`). Cuadre: 14.945 eventos en `tfg.events`
    (15.026 − 81 DLQ); `f3_unchanged: true`.
  - **Resultados: v1 y v2 idénticos** (las mismas 886 alertas, por `alert_id`, y la misma campaña).

    | Dataset | Alertas (alta) | P1 | P2 | P3 |
    |---|---|---|---|---|
    | ataque (1 h 12 min) | 333 (36) | **1 · VP** | 0 · VN | 0 · VN |
    | base (5 h 49 min) | 553 (14) | 0 · VN | 0 · VN | 0 · VN |

    - **P1 reconoce el robo de credenciales**: 19 evidencias en tres etapas (ejecución de la herramienta,
      limpieza y volcado a disco), confianza 85. Las evidencias centrales caen dentro de las ventanas de
      T1003.001: procdump `-ma`/`-mm` sobre lsass y `comsvcs.dll MiniDump`. La etapa de limpieza son los dos
      `fsutil` de T1070 (`usn deletejournal` y `setZeroData`), y el volcado a disco es la descarga de procdump
      que hace Invoke-AtomicTest en sus prerrequisitos (08:22:05, entre dos ventanas).
    - **Inicio adelantado**: la campaña empieza a las 08:07:49, 13 min antes del volcado. La primera evidencia es un
      `reg export HKLM\SYSTEM\...\Session Manager` del test 17 de T1547.001 (copia de seguridad, no volcado de
      credenciales), que dispara «Dumping of Sensitive Hives Via Reg.EXE». Es imprecisión de la regla, no del patrón.
    - **Cobertura por técnica, con alertas específicas dentro de su ventana: 3 de 4.** T1547.001 (carpeta de inicio,
      claves Run, papelera), T1070 (fsutil) y T1003.001 (procdump, comsvcs) sí. T1055 no: en sus ventanas solo
      salta el andamiaje de Invoke-AtomicTest (`whoami`/`hostname`) y «Non Interactive PowerShell». Defender
      bloqueó los tests, y lo que queda no lo cubre ninguna regla. Es otro falso negativo de cobertura, como el
      de LAB.
    - **Ruido de baja severidad**: 518 de las 553 alertas de la base son `whoami`/`systeminfo` del generador de
      actividad benigna (256 de cada, 2 alertas por ejecución: Sysmon 1 y Security 4688). No abren campaña.
    - **La base no es del todo benigna**: a las 10:50 UTC (reinicio de la VM) se ejecuta la persistencia que dejó
      T1547.001 (`Discovery.bat` por RunOnce y `calc.exe` desde `atomictest`). Las 6 alertas altas de esa hora
      son **verdaderos positivos** de persistencia activada, no falsas alarmas. A las 11:49 UTC, el
      `wevtutil sl` que agranda los registros es configuración del laboratorio (alta, benigna). Ninguna de las
      dos abre campaña.
  - **Conclusión**: la única verdad independiente de reglas da P1 = VP y 0 campañas falsas en 7 h, igual en v1 y
    v2. Junto con LAB (sin falsas alarmas en datos externos), respalda adoptar v2.
- [ ] **FA.4 Linux.**
  - **Mapeadores** a OCSF para `auditd` (agrupando antes los registros `SYSCALL`/`PATH`/…
    de un mismo evento), **Sysmon for Linux** y `journald` (sshd, sudo).
  - **Reglas Sigma** de la categoría `linux` en la misma pipeline pySigma.
  - **Patrones.** P3 tal cual: su ancla incluye `T1548`, y el abuso de sudo es `T1548.003`.
    Si reconoce una campaña Linux sin tocar el patrón, es la prueba de que los patrones por
    técnica generalizan entre sistemas. Variante Linux de P1 (`/etc/shadow`, no LSASS).
  - **Datos, por orden:**
    1. **CAM-LDS v2** (Austrian Institute of Technology, CC BY 4.0): auditoría,
       autenticación, syslog, flujos y manifiesto de pasos con tiempos y técnicas.
       `scenario_1_sudo_sshkey` (explotación web → sudo → clave SSH) para desarrollar y
       `scenario_3_ssh_apt` **reservado** para evaluar sin reajustar reglas. No simula
       usuarios normales: sirve para reconstruir etapas, no para falsos positivos.
    2. **Pruebas pequeñas por técnica:** Splunk Attack Data (auditd de T1053.003, edición de
       cron) para verificar mapeo y regla; AttackMate Evaluation Data (escalada y movimiento
       lateral por SSH generados con AttackMate, CALDERA y Atomic Red Team) para comprobar si
       se detecta el comportamiento cuando cambia la herramienta.
    3. **Log4Shell** del clon de OTRF (Auditd/AUOMS en JSON de syslog, más PCAP) como prueba
       de formato. Está además en el conjunto de evaluación de F7.
    4. **Fondo benigno: AIT Log Data Set v2** (`russellmitchell`, ~7,1 GB; extraer solo los
       canales necesarios). Licencia **CC BY-NC-SA 4.0**: válida para el TFG, pero «NC» choca
       con un producto y «SA» obliga a publicar derivados con la misma licencia. Sus etiquetas
       por línea salen de reglas: contrastar las etapas decisivas con el plan. Incluye una
       exfiltración por DNS (P4). El **AIT Alert Data Set** derivado permite probar el
       correlador directamente con alertas, como experimento aparte de Sigma.
- [ ] **FA.5 Disponibilidad: DoS y DDoS (piloto).** Hoy ninguna alerta del corpus es de
  `T1498`/`T1499`. No es un patrón de secuencia como P1-P3, sino un **detector por ventanas**,
  y amplía la cobertura al impacto sobre la disponibilidad.
  - **Casos:**
    - inundación de red (`T1498`): paquetes o bytes sostenidos hacia un destino, protocolo
      dominante, conexiones TCP sin completar, número de orígenes y peso de cada uno;
    - agotamiento de un servicio web (`T1499.002`): peticiones o conexiones concurrentes
      anómalas junto a latencia, errores o *timeouts*, más una **sonda** independiente que
      compruebe si un usuario normal aún accede.
  - **En el pipeline:** Flink SQL agrupa por destino, servicio y protocolo en ventanas cortas
    de tiempo de evento (10 s de partida) y compara con la línea base del servicio. Varias
    ventanas seguidas con el mismo problema emiten **un hallazgo OCSF por episodio**,
    reutilizando el esquema común de campaña. El hallazgo separa:
    - el patrón de tráfico;
    - si parece concentrado o distribuido;
    - si el impacto se **observó** o quedó **sin confirmar**.

    Muchas IP hacia un destino son una pista, no una prueba: puede ser un pico legítimo, y
    las IP pueden ser *proxies*, reflectores o falsificadas. Umbrales explicables, no un
    modelo opaco.
  - **Tiempo real:** `conn.log` de Zeek llega al cerrar la conexión o al vencer su
    *timeout*. Vale como evidencia y para la reproducción, pero para alertar durante la
    inundación hacen falta contadores periódicos del sensor (y, en HTTP, registros del proxy
    y la sonda). Medir el retraso desde el inicio del episodio. Ojo con la reproducción
    acelerada, que distorsiona las ventanas (ya visto en F3).
  - **Datos:**
    - **Orion 2026** (CC BY 4.0; citar doi:10.1109/ACCESS.2026.3738009). **Descargado el
      06-11-2026** (CSV de flujos, verificado; detalle en `data/external/MANIFEST.md`).
      - **Estructura:**
        - un CSV por día, con 95 columnas de flujo: 5-tupla, paquetes y bytes por sentido,
          tiempos entre llegadas, banderas TCP y etiquetas `str_label`/`bin_label`;
        - días 1–2 benignos; día 3 DoS 1→1 (10.0.0.4); día 4 DDoS N→1 (10.0.0.4–7); día 5
          DDoS N→N;
        - **8 ataques por día** (PSH, UDP, ICMP, SYN, URG, RST, ACK, FIN) de **30 minutos cada 3
          horas**, contra 10.0.0.1:80, 10.0.0.2:8080 y 10.0.0.3:9090 (UDP).
      - **Recuentos verificados:** los del README coinciden flujo a flujo
        (`data/external/orion-2026/RECUENTO.json`).
      - **Hallazgo: en el CSV, todo el ataque de los días 4 y 5 sale de 10.0.0.4.** El README dice
        10.0.0.[4-7], pero las otras tres máquinas solo generan tráfico benigno.
        - Por número de orígenes, el DDoS N→1 parece un DoS 1→1. El rasgo «concentrado frente a
          distribuido» **no se puede validar con Orion**: se valida con el laboratorio o con
          CICDDoS2019.
        - Falta confirmar en el artículo si es suplantación de IP o un artefacto de la captura.
      - **Trampa:** los ataques ICMP son solo 15–45 *flujos* con millones de paquetes. Un umbral
        por número de flujos no los ve; las señales tienen que ser paquetes y bytes por ventana.
      - **Reparto propuesto, fijado antes de mirar resultados:**
        - **calibrar** los umbrales con el día 2 (benigno) y el día 3 (DoS 1→1);
        - **evaluar** con los días 4 y 5 completos (DDoS), sin retocar umbrales;
        - medir **falsas alarmas** en el día 1 (benigno), que no se usa para calibrar.
      - **Ingesta:**
        - un normalizador de flujos a OCSF *Network Activity* (4001) en un topic nuevo
          `raw.net.flows`;
        - reproducción por la hora de inicio del flujo.

        El CSV da el flujo ya cerrado: la latencia medida será optimista frente a un sensor real,
        y se declara.
      - **Pendiente:** confirmar en el artículo la zona horaria de `timestamp` y la unidad de
        `flw_duration`.
    - **CICDDoS2019:** una variante de reflexión o amplificación. Reconstruir las señales por
      ventana desde los paquetes: usar el total de un flujo antes de que termine falsearía la
      latencia.
    - **Laboratorio:** servicio HTTP aislado y carga acotada con k6, en cuatro pasadas
      (normal, pico legítimo, sobrecarga desde uno, sobrecarga desde varios con volumen total
      parecido). Guardar tráfico, métricas del servicio y marcas de inicio, degradación y
      recuperación. **Solo contra el servicio propio del laboratorio aislado.**
  - **Criterio de éxito:**
    - detectar el episodio **mientras ocurre**;
    - explicar qué servicio se degradó;
    - medir cuántas veces se confunde un pico legítimo con un ataque.

    En el portal: conexiones que convergen en un servicio, con la gráfica de tráfico y
    disponibilidad.
- [ ] **FA.6 Más familias de ataque** sobre las fuentes que ya hay: impacto/ransomware
  (T1486, T1490 — borrado de instantáneas), exfiltración (P4), persistencia (T1547, ya hay
  capturas en `emulation/`).
- [ ] **FA.7 Datos propios en el laboratorio aislado.** Solo si los públicos no bastan.
  - **Entorno:** VM Ubuntu con `auditd` (procesos y ficheros), sshd y sudo vía `journald`, y
    Zeek (conexiones y DNS). Una segunda VM cuando toque el salto entre equipos.
  - **Generación:** Atomic Red Team para etapas sueltas y un guion **versionado** que las
    encadene; CALDERA cuando compense automatizar variantes.
  - **Controles negativos**, lo más valioso:
    - un administrador legítimo usando SSH, sudo y cron en mantenimiento;
    - un intento bloqueado y una cadena incompleta;
    - para P4, una copia de seguridad legítima frente a una exfiltración ficticia a un
      receptor interno.
  - **Verdad conocida por paso**, no por ventana temporal: host, sesión, usuario, proceso,
    hora UTC, técnica y resultado. Así un evento legítimo simultáneo no hereda la etiqueta
    de ataque (las tres contaminaciones de F2 vinieron de etiquetar por ventana).
  - **Evaluación con el pipeline real:** Redpanda → OCSF → Sigma → Flink, reglas filtradas
    por plataforma y fuente, y una captura completa reservada. Medir etapas recuperadas,
    campañas correctas, falsos positivos por host y hora, latencia y eventos tardíos. Los
    eventos OCSF fabricados a mano quedan solo para pruebas de duplicados, desorden y
    reinicios.

### ✅ DoD
1. ≥1 fuente no-Windows normalizada a OCSF **sin tocar** el bus, la detección ni el CEP.
2. ≥1 patrón nuevo validado contra verdad conocida (dataset público o simulación propia), con
   una captura reservada que no se usó para ajustar.
3. Falsos positivos medidos sobre la porción benigna de la fuente nueva.
4. Si se hace FA.5: episodio detectado durante el ataque, retraso medido y tasa de picos
   legítimos confundidos con ataque.

---

## FB — Detección híbrida y comparativa con HydraDB 🟢 (extra, sin compromiso)

Propuestas enviadas a la tutora en diciembre de 2026. **No forman parte del MVP ni del núcleo.** No se empieza
ninguna antes del 05-02-2027, y no hacerlas no deja nada a medias. Si no se hacen, pasan a trabajo futuro.

### FB.1 — Detección híbrida: Jev y un agente detector 🧠

**Idea.** Un modelo de decisión rápido (Jev) valora las alertas y campañas dudosas, y un agente con un LLM abierto
(GPT-OSS-20B) investiga las que sigan sin estar claras consultando eventos, CTI y el grafo.

**Qué puntos débiles ataca:** 19 de las 55 campañas del cierre de F3 son falsas, y hay alertas sin técnica ATT&CK que
ningún patrón recoge.

**Modelos por API de momento (decisión de Javier, 25-12-2026).** Los usarán el modelo rápido de decisión, el agente
revisor, el copiloto (`frontend/docs/copiloto-rag.md`) y el redactor de correos (FC). En la próxima reunión se pregunta a
la tutora si puede facilitar equipo para probar modelos locales.

- **Un solo punto de acceso en el servidor**, con el proveedor intercambiable, para poder pasar a un modelo local sin
  rehacer nada.
- **Los cuatro usos pueden enviar todos los datos del proyecto**, incluido COMISET REAL: son públicos y abiertos (Javier,
  25-12-2026). Los textos de terceros se pueden analizar, pero no se publican copiados.
- **En una organización serían modelos locales**, para que la telemetría no salga de ella. Aquí falta capacidad de cómputo.
  La memoria ya lo explica en el trabajo futuro.
- **Se anota modelo, versión y fecha de cada ensayo.** El proveedor puede cambiar el modelo sin avisar, así que se guardan
  las respuestas para poder revisar las cifras.
- **El núcleo no depende de ninguna API.** Sin conexión, el copiloto y el correo siguen con sus reglas y plantillas.
- **La memoria dice que solo se usa código abierto.** Al incorporar el primero, hay que limitar esa frase al núcleo.
- **Un modelo no cuenta como segundo revisor humano** de las etiquetas de F7. Puede ser un contraste, declarado aparte.

Condiciones fijadas antes de empezar:

- **El modelo propone; las reglas y el grafo verifican.** Nunca borra una campaña ni una alerta: solo cambia su
  confianza, y ese valor entra en el Pilar C como un factor más, con su origen.
- **Solo sobre alertas o campañas, nunca sobre eventos.** *(Cambiado el 26-12-2026: también verá resúmenes de proceso, como señal débil que no abre campañas; ver [E3](plan-extras.md).)* A unos 0,8 s por petición (arXiv:2611.38951), los 195.197
  eventos del día 1 serían unas 43 horas en serie; las 741 alertas, unos 10 minutos.
- **Jev es un candidato, no la elección.** Es una API cerrada y de pago: se compara con un modelo abierto, y falta que la
  tutora vea bien ese cambio en la restricción de la memoria.

- [ ] **1. Protocolo** antes de medir: métrica principal, conjunto, margen mínimo de mejora y criterio de adopción.
- [ ] **2. Datos:** AIT Alert Data Set, ya descargado (FA). Con las 55 campañas propias no se distinguiría una mejora
  pequeña. Sus etiquetas salen de reglas: se declara.
- [ ] **3. Clasificadores:** reglas solas, SecureBERT 2.0 afinado, un modelo de decisión abierto (Clef-flash) y Jev.
- [ ] **4. Agente:** comparado con **una sola llamada** al mismo LLM. Si no la supera, sobra.
  Medir antes la velocidad de GPT-OSS-20B: ocupa unos 15 GB y la GPU tiene 8, así que parte va a la RAM.
- [ ] **5. Manipulación:** el atacante escribe las líneas de comandos que lee el modelo. Incluir casos que intenten
  cambiar la decisión (arXiv:2610.18612 lo consigue en el 81,5 % de los casos probados).
- [ ] **6. Medir** calidad con intervalo de confianza, latencia p50/p95, coste y reproducibilidad entre ejecuciones.
- [ ] **7. Decidir** con el criterio del paso 1. Un resultado negativo se informa igual.

**Si solo hay tiempo para una parte:** pasos 1–3 sin agente.

### FB.2 — HydraDB frente a Neo4j

**Duración máxima: 2 días.** Neo4j sigue siendo la decisión vigente; esto es una comparativa, como la de OpenCTI (F4.2).

- [ ] **1. Criterios** antes de instalar: consultas Cypher que funcionan sin cambios, tiempo del ciclo del grafo,
  memoria, algoritmos de GDS disponibles, madurez y licencia.
- [ ] **2.** Cargar ATT&CK y los dos escenarios de APT29 en los dos motores, con las mismas consultas.
- [ ] **3.** Tabla de resultados y decisión.

Lo que ya se sabe (diciembre de 2026, fuentes del fabricante): no tiene equivalente a GDS, del que dependen PageRank,
intermediación, Dijkstra y FastRP; la versión 0.6.0 no lee los datos de la 0.5.0; y su licencia es Elastic 2.0, no
libre. Con unos 141.000 nodos, la escalabilidad tampoco es un problema. **Expectativa: se mantiene Neo4j.**

**Transparencia:** el contacto partió del CEO de HydraDB. Si la comparativa va a la memoria, se dice.

### ✅ DoD
1. FB.1: protocolo previo, comparación con reglas solas y con un modelo abierto, y decisión argumentada.
2. FB.2: tabla con los criterios fijados y decisión.

---

## FC — Aviso por correo de la situación 🟢 (extra, sin compromiso)

*(25-12-2026, propuesto por Javier)* **No forma parte del MVP.** Se empieza después del 05-02-2027.

**Idea.** Desde el portal, un correo que se redacta solo y cuenta tres cosas: cómo está la amenaza, qué hay que hacer con
urgencia y qué se ha hecho ya. Quien lo envía lo lee, añade los destinatarios y pulsa un botón.

**Decisión de partida: tres niveles, cada uno útil sin el siguiente.** Se empieza por copiar el correo, que no necesita
cuentas ni servidor y funciona sin conexión en la defensa. El envío y el modelo de lenguaje se añaden encima.

Condiciones fijadas antes de empezar:

- **Las reglas deciden, el LLM solo redacta** (BITÁCORA §2). Los hechos, las medidas y su orden salen del plan que ya
  calcula el portal. El modelo no añade equipos, cuentas, cifras ni acciones.
- **Redactar es automático; enviar lo decide una persona.** Siempre se ve el texto final y a quién va antes de enviarlo.
- **«Hecho» es lo que alguien ha marcado.** El sistema no ejecuta medidas ni comprueba que se hayan aplicado, y el correo
  lo dice así. Hoy esas marcas solo se guardan en el navegador.
- **La telemetría es entrada hostil.** El atacante escribe las líneas de comandos: van escapadas, sin enlaces activos, y
  al modelo le llegan como datos, nunca como instrucciones.
- **Las claves, solo en el servidor** y fuera del repositorio. Nunca en el navegador ni en una variable `VITE_*`.

- [ ] **FC.1 · Redactar y copiar.** Correo con plantilla, sin modelo, a partir de `dominio/plan.ts` e `informe.ts`.
  - Dos versiones: breve para dirección, sin tecnicismos, y técnica para quien tiene que actuar.
  - Orden fijo: asunto con la gravedad, situación en dos frases, lo urgente, lo ya hecho, lo que no se sabe y la hora de
    los datos.
  - Botones para copiar el texto y para abrirlo en el programa de correo. Un enlace `mailto:` puede quedarse corto con un
    texto largo: en ese caso, descargar un `.eml`.
- [ ] **FC.2 · Redacción con un modelo.** El servidor recibe los hechos ya estructurados y devuelve el texto.
  - Comprobación automática: todo equipo, cuenta, hora, cifra y medida del texto tiene que estar en los hechos, y no puede
    faltar ninguna medida urgente. Si no la pasa, o el proveedor no responde, se usa la plantilla de FC.1.
  - Proveedor intercambiable. Javier autoriza a usar las claves de API que ya tiene de otro proyecto. Antes: revisar el
    coste y las condiciones de cada proveedor.
  - Con las capturas públicas se puede usar un proveedor externo. Con datos de una organización real saldrían de ella: ahí,
    un modelo local o la plantilla.
- [ ] **FC.3 · Envío con un botón.** Un servicio aparte de la API, que sigue siendo de solo lectura.
  - Destinatarios validados y, en la demo, limitados a una lista permitida. Requiere que quien envía esté identificado.
  - Registro de quién envió qué, a quién y cuándo. Sin envíos duplicados por pulsar dos veces.
  - Elegir entre SMTP y un proveedor de correo cuando toque. Pruebas con un buzón falso local, sin correos reales.
- [ ] **FC.4 · Medir.** Con los momentos de los dos días de APT29: errores de hechos y medidas omitidas, plantilla frente a
  modelo, y tiempo y coste por correo. Incluir líneas de comandos que intenten cambiar el texto.

**Si solo hay tiempo para una parte:** FC.1.

### ✅ DoD
1. FC.1: el correo sale en un clic desde Plan, en sus dos versiones, y ninguna cifra ni medida difiere de la pantalla.
2. FC.2: ningún correo con un hecho que no esté en los datos llega a mostrarse, y sin proveedor funciona la plantilla.
3. FC.3: nada se envía sin una persona, y cada envío queda registrado.

---

## Demo Lab — Organizaciones, escenarios y respuesta (20-12-2026)

[Plan y estimación](demo/README.md) · [Empresa y arquitectura](demo/dmevals.md) · [Mando](demo/catalogo.md) · [Pruebas](demo/evaluacion.md)

Trabajo de F8 y F9 con evaluación ampliada en F7. Objetivo inicial de 5–7 sesiones para D1–D5, revisable
después del primer ensayo. Mantener F6 en lectura y separar el estado de cada reproducción.

- [x] **D0** · Documentar DMEVALS, el catálogo y el protocolo. Comprobar dos ZIP de APT29, siete capturas
  de LSASS y la VM con `python3 demo/check_sources.py`. Comprobación de fuentes completada.
- [x] **D1** · [APT29 día 1 reproducible](demo/d1.md) (20-12-2026). Dos ejecuciones aisladas desde el ZIP
  hasta el grafo y la prioridad con resultados idénticos. 742 alertas, 4 campañas y 5 rutas. P1 de NASHUA
  marcada como falso positivo en la vista. P2 confirmado. Para la grabación usar el resultado precalculado.
- [x] **D2** · [Mando web y pantalla de lectura](demo/d2.md) (20-12-2026). 25 recorridos locales, QR,
  reloj común, cola, ritmos, semilla, modo a ciegas y ejercicios de decisión. Probado con tres navegadores.
- [ ] **D2 · Ensayo físico** · Probar el móvil y otro portátil en la red de la defensa, incluida la reconexión.
- [x] **D3** · [Pantalla del ataque](demo/d2.md) (20-12-2026). Evidencias, salto detectado, ruta posible, prioridad y
  procedencia en un mapa 2D o 3D. Funciona también sin mando, rotulada como ensayo local.
- [ ] **D4** · Comparar aprobación y respuesta automática reversible en laboratorio. Comprobar aislamiento,
  continuidad del servicio de control, riesgo residual y restauración.
- [ ] **D5** · Ensayar, grabar con Recordly y narrar las dos pantallas. Montaje de tres minutos para F9.3.
- [ ] **D6 · Ampliaciones fuera del MVP** · Integrar más familias de FA y organizaciones multisede, medir
  capacidad y calidad bajo carga y comparar analista, política y futuro agente de respuesta separado de FB.

---

## F9 — Despliegue, memoria y defensa 🔴

**Estimación:** 4 semanas (más la escritura continua desde F1)

### F9.1 Despliegue
- [ ] minikube/kind + manifiestos en `infra/k8s/` (o chart de Helm).
- [ ] Desplegar el núcleo; justificar qué queda fuera con la comparativa de F4.2 (OpenCTI frente al plan B).
- [ ] `docs/deployment.md`: de repo clonado a sistema funcionando.
- [ ] `make demo` que levante todo y lance el replay.

### F9.2 La memoria

> **Se escribe desde F1**, capítulo a capítulo al cerrar cada fase.

| Cap. | Contenido | Cuándo |
|---|---|---|
| 1 | Introducción | ✅ borrador |
| 2 | **Estado del arte** (+ ML aplicado a seguridad y enfoques neurosimbólicos) | ✅ borrador · ampliar en agosto |
| 3 | Análisis y requisitos | Oct 2026 |
| 4 | Diseño de la arquitectura | ✅ borrador |
| 5 | Implementación I: ingesta y normalización | ✅ escrito |
| 6 | Implementación II: detección (reglas + **anomalías** + CEP) | ✅ escrito |
| 7 | Implementación III: CTI (+ **extracción con NLP**) y grafo (+ **GNN**) | ✅ escrito |
| 8 | Implementación IV: priorización y plataforma | Ene 2027, al cerrar F6 y F8 |
| 9 | Evaluación (clásica + **de los modelos**) | Ene 2027, al cerrar F7 |
| 10 | Conclusiones y trabajo futuro | Primera semana de febrero de 2027 |

> **Formato (19-12-2026):** A4 con márgenes laterales de 2,5 cm. El cuerpo queda en **48 páginas** de las 60 que
> permite la normativa (antes 54). Reparto orientativo de las 12 libres: priorización 3, API y portal 2, evaluación 4,
> conclusiones 1 y **2 de reserva**. Si la tutora pide que impacto y presupuesto vuelvan al cuerpo (unas 5 páginas), se
> recorta del desarrollo.

- [ ] Bibliografía en BibTeX **desde el día uno**.
- [x] **Presupuesto y estado del arte** (26-12-2026). Presupuesto con fuentes publicadas: 9.750,01 € con IVA. Son supuestos el
      reparto de horas por tarea y el precio del equipo, que es el del fabricante.
- [x] Aspectos éticos y legales (aprovechar *Marco ético y legal*): RGPD, licencias, uso
  responsable, **y sesgo de los modelos de aprendizaje**.
- [ ] Entregar al tutor **≥3 semanas** antes del depósito.

### F9.3 Defensa
- [x] **Presentación animada** (hecha el 26-12-2026, versiones de 20 y 15 min) (React + Vite + Motion, un único HTML que funciona sin conexión), en
  `tfg-memoria/presentacion/`. Primero se aprueban el guion, la identidad visual y las escenas; después se programa.

  La normativa fija el examen entre **25 y 40 minutos**, y el presidente del tribunal puede poner un máximo a la
  exposición. Se prepara para **20 min**, con cortes marcados para bajar a 15. La presentación y defensa vale el 40 % de
  la nota del tribunal y su rúbrica valora el impacto global, económico, ambiental y social.

  | Bloque | Min | Acumulado | Versión de 15 min |
  |---|---:|---:|---:|
  | Problema: demasiadas alertas, un solo ataque | 2 | 2 | 1,5 |
  | Estado del arte y hueco que se cubre | 1,5 | 3,5 | 1 |
  | Arquitectura en una imagen | 2 | 5,5 | 1,5 |
  | Pilar A: de alertas a campañas | 3 | 8,5 | 2,5 |
  | Pilar B: rutas razonadas | 3 | 11,5 | 2,5 |
  | Pilar C: por qué este incidente va primero | 1,5 | 13 | 1 |
  | **Demo** | 3 | 16 | 2,5 |
  | Resultados, también los negativos | 2,5 | 18,5 | 1,5 |
  | Impacto, conclusiones y trabajo futuro | 1,5 | 20 | 1 |

- [ ] **Demo de tres minutos** · [Guion de Recordly](demo/recordly.md). Dos pantallas narradas, desde el mando
  hasta el SOC. APT29 → alertas → campaña → ruta → prioridad → respuesta verificada si está disponible.
  Conservar la API en directo, los datos locales y el vídeo reproducible sin Internet.
- [x] **Guion escrito con tiempos** por diapositiva, en las notas del presentador.
- [ ] Ensayar ≥3 veces cronometrando.
- [ ] Preparar respuestas: ¿por qué Datalog y no un motor de reglas? ¿cómo evitas el
  sobreajuste? ¿**por qué combinar símbolo y aprendizaje en vez de solo uno**? ¿cómo
  mantienes la explicabilidad con modelos de por medio? ¿qué aporta frente a un SIEM comercial?
- [ ] **Todo grabado en vídeo** + capturas en las diapositivas.

---

## 5. Calendario integrado con el curso

**1.º cuatri (sep–ene):** Inglés · Gestión de proyectos · Proyectos de ing. de datos ·
Ciberseguridad y protección de datos · Marco ético y legal · HCoV
**2.º cuatri (feb–jun):** TSDE · TIG · **Prácticas** · TFG

| Periodo | Disponibilidad | Foco |
|---|---|---|
| **Ago 2026** | 🟢 Alta | Cerrar F2 (job + apt29) · estado del arte · ⚠️ **escribir al tutor** |
| **Sep 2026** | 🟢 Media-alta | **ML-1 anomalías** · caps. 1–2 |
| **Oct 2026** | 🟡 Media | **F3 Pilar A** · cap. 3 |
| **Nov 2026** | 🟡 Media | Cerrar F3 · **F4 + ML-2 extracción** · cap. 4 |
| **Dic 2026** | 🟢 Navidad | **F6** y empezar F8 (F4 y F5 ya cerradas en noviembre) |
| **Ene 2027** | 🔴 Baja | Primera semana: **F7** y portal · después, **exámenes**: solo memoria, sin código nuevo |
| **Feb 2027** | 🟡 Media | **MVP el 05-02** · después, revisión de la tutora y extras |
| **Mar 2027** | 🔴 Baja | Prácticas · extras si apetece |
| **Abr 2027** | 🔴 Baja | Correcciones de la memoria · F9.1 despliegue |
| **May 2027** | 🟡 Media | Memoria definitiva · ensayos |
| **Jun 2027** | 🟡 Media | Depósito + **defensa** |

### Plan hasta el MVP (19-12-2026 → 05-02-2027)

**Objetivo:** el núcleo completo de extremo a extremo, la memoria entera escrita y la presentación lista. Desde ese
día, todo lo demás es mejora voluntaria.

| Fechas | Qué | Terminado cuando |
|---|---|---|
| 19–23 dic | ✅ **F6:** decisiones, factores y puntuación (hecho el 19) | Las 69 campañas tienen puntuación desglosada y los tests pasan |
| 24–25 dic | Descanso | |
| 26–30 dic | ✅ **F6:** sensibilidad y API (hecho el 19) · **F8:** fuente de datos e incidentes | El portal muestra la prioridad real desde la API |
| 31 dic–1 ene | Descanso | |
| 2–7 ene | **F7:** protocolo y evaluación · **F8:** detalle, situación y evaluación | Un comando genera métricas y figuras |
| 8–31 ene | **Exámenes.** Solo memoria, en ratos sueltos: priorización, plataforma y resultados | Borrador de las tres partes |
| 1–5 feb | Conclusiones, presentación, vídeo de la demo y guion | **MVP** |

Las fechas de exámenes son aproximadas: ajustarlas al calendario real. Si algo se retrasa, se recorta en este orden:
pantallas del portal (quedan datos locales) → rendimiento de F7 → animaciones de la presentación. **No se recortan** el
protocolo de F7, la puntuación desglosada ni la memoria.

**Qué cuenta como MVP:**
1. Un ataque recorre alertas → campaña → ruta → prioridad explicada, y se ve en el portal.
2. La evaluación se repite con un comando.
3. La memoria está completa, en 60 páginas o menos, y enviada a la tutora.
4. La presentación tiene demo, vídeo de respaldo y guion con tiempos.

**Extras tras el MVP.** Cada uno se documenta en **un anexo propio de la memoria**, con la misma plantilla: qué pregunta
responde, criterio fijado antes de medir, línea base, resultado y límites. El cuerpo solo lo cita.

**Plan completo: [plan-extras.md](plan-extras.md)** (26-12-2026, propuesto por pasos). Orden: E0 base común · E1 detección en
Windows · E2 Linux · E3 modelo rápido y agente · E4 más ataques y sistemas · E5 Kubernetes y carga · E6 demo con varios
ataques · E7 decisión final. La memoria y la presentación se cerraron antes de lo previsto, así que E0 y el principio de E1
se adelantan a la primera semana de enero, sin tocar la v2. Se congela todo el 30-04-2027.

**E5 · Kubernetes y carga (28-12-2026).** [E5.1](kubernetes.md), [E5.2a y b](e5-2-ejecucion.md),
[E5.2c](e5-2c-kubernetes.md) y [E5.2d](e5-2d-matriz.md) completadas.
Las [tres mezclas válidas de la hora 06](e5-2d-resultados.md) conservaron 742 alertas y cuatro campañas de APT29,
más 149 alertas de fondo. Se midieron 1.004,24 eventos normalizados/s de mediana y acumulación en las seis
particiones de Sigma a 1×, también en la hora 07. Solo se aceleró el bus. Pasó a 2× y 4×. Con 50 equipos
sintéticos y reales el p99 del emisor superó el límite (364,16 ms).
[Evaluación local cerrada](e5-2-resumen.md). La tercera repetición se realizó tras un cambio de perfil energético.
La repetición de la matriz y los ensayos largos de escalado quedan como ampliación opcional si se consigue hardware prestado.

**[E5.3a y E5.3b · Particiones y KEDA](e5-3-keda.md) (28-12-2026).** Comprobación funcional de la v4 en un clúster aislado.
Dos lectores se repartieron tres particiones. Con seis particiones y un lector, KEDA observó cómo la cola de
`raw.host.windows` pasó de 48 a 0. [Ambos perfiles](../eval/resultados/e53.json) conservaron los 48 eventos
sintéticos sin duplicados ni rechazos. Los perfiles de 12 y 24 particiones se validaron solo en local con Helm.

**[E5.3c · Política y continuidad](e5-3c-politica.md) (28-12-2026).** El [perfil candidato](../infra/k8s/e53/policy.yaml)
usa un objetivo de 2.000 posiciones por lector, calculado a partir de las 60 muestras de ajuste de la v4.
Con el mínimo reducido de tres a uno, Kubernetes pasó de uno a dos lectores y volvió a uno por la métrica de KEDA.
Se conservaron [3.018 eventos y seis secuencias](../eval/resultados/e53c.json) a través de ambos cambios.

**[E5.3d · Comparación fija y automática](e5-3d-comparacion.md) (28-12-2026).** Banco preparado y
[piloto verificado](../eval/resultados/e53d/comparison.json) con dos envíos de diez segundos sobre seis particiones.
Se guardaron los mismos 14.165 eventos por condición, sin rechazos y con la cola vacía. KEDA mantuvo tres
lectores frente a seis fijos. Solo cinco particiones recibieron tráfico. No hubo alertas en esta ventana.
La prueba con el portátil compartido verifica el recorrido hasta ClickHouse. **Pendiente con hardware prestado**
la matriz de 6, 12 y 24 particiones con control de APT29, Flink, tres parejas por tamaño y análisis de coste y latencia.

**[E5.4 · Carga variable y recuperación](e5-4-resistencia.md) (29-12-2026).** Preparados el control
de APT29, la rampa, el pico, una hora sostenida y las interrupciones del detector, de un trabajador y del bus.
El [ensayo con reloj virtual](../eval/resultados/e54.json) conserva la misma huella de 3.600 entradas sintéticas
en los siete calendarios. Se han generado los manifiestos con Helm y probado las comprobaciones sin clúster.
**Pendiente con hardware prestado** ejecutar el control y las seis mezclas, contrastar las huellas de APT29
y medir ritmo, latencias, colas, memoria y recuperación bajo carga. El nodo se pausa durante 60 segundos.
La pérdida permanente de una máquina queda fuera de esta prueba.

**Ideas nuevas, sin compromiso** (25-12-2026):
- **Reglas propuestas por un modelo.** Dar a un modelo las 36 acciones de APT29 sin alerta y pedirle reglas Sigma. Se
  prueban en COMISET y en el laboratorio antes de aceptar ninguna, y se miden en otra captura. Ataca el límite principal.
- **Ataque al propio agente.** Instrucciones escondidas en una línea de comandos o en un nombre de fichero, y medir
  cuántas veces consiguen que el agente rebaje un incidente.
- **P4 por rareza.** El descubrimiento solo cuenta si es raro para ese equipo o ese proceso padre. Se mide contra las 105
  campañas falsas de la v3.
- **Repetir la investigación.** Reproducir un incidente cambiando un hecho del grafo, por ejemplo un parche, y ver qué ruta
  desaparece. El portal ya simula medidas: faltaría guardar y comparar versiones.

**Datos en bruto en el disco externo** (hecho el 26-12-2026). Unos 70 GB en `D:\TFG-datos`, con el SHA-256 de cada fichero comprobado
antes de borrar el original. En `data/` quedan enlaces, y en el equipo lo que piden la demo y las comprobaciones:
[datos-en-disco.md](datos-en-disco.md). Borrar dentro de WSL no libera espacio en `C:` hasta compactar su disco virtual.

### Puntos de control

| Fecha | Hito | Si no está… |
|---|---|---|
| **15 sep 2026** | Tutor confirmado · F2 cerrada con apt29 | 🚨 Escribir a más profesores |
| **30 nov 2026** | F3 funcionando · ML-1 evaluado | Recortar F4 al plan B |
| **7 ene 2027** | F6 cerrada · F7 con protocolo y primeras cifras | Dejar el portal con datos locales y priorizar F7 |
| **5 feb 2027** | **MVP:** núcleo, memoria y presentación | Congelar alcance; ningún extra hasta cerrarlo |
| **28 feb 2027** | MVP revisado por la tutora *(el núcleo F3 + F5 se cumplió el 15-11-2026)* | 🚨 Punto de no retorno: solo correcciones |
| **15 may 2027** | Memoria completa al tutor | Cita urgente y priorizar redacción |

---

## 6. Convenciones técnicas

### Git
- Dos repositorios: `tfg-ciberconciencia` (código) y `tfg-memoria` (memoria y bitácora).
- `./scripts/save.sh "mensaje"` guarda y sube ambos.
- Commits *conventional*: `feat(ambito): ...`
- **Autoría:** solo Javier Saguar. Ningún agente de IA como autor/co-autor (hook `.githooks/commit-msg`).

### Código
- Python: `ruff`, type hints, `pytest`. Configuración por variables de entorno.
- Sin secretos en el repo. Todo script con `--help`.

### 🧠 Experimentos de ML
- **Todo entrenamiento se registra en MLflow**: parámetros, métricas, artefactos, semilla.
- **Semillas fijadas** para reproducibilidad; reportar media y desviación de ≥3 ejecuciones.
- Separación estricta train/test **por dataset**, no por evento: evaluar en datasets distintos
  de los de entrenamiento para medir generalización real.
- Los modelos entrenados no se versionan en git (van a MinIO o al registro de MLflow).

### Datos
- `data/` git-ignored. Datasets fríos en disco externo. `docker system prune` periódico.

---

## 7. Riesgos globales

| # | Riesgo | Prob. | Impacto | Mitigación |
|---|---|---|---|---|
| R1 | No conseguir tutor a tiempo | Media | 🔴 | Escribir en agosto, a varios profesores |
| R2 | Las Prácticas absorben marzo–mayo | **Alta** | 🔴 | Núcleo cerrado en febrero |
| R3 | OpenCTI inviable por recursos | Baja | 🟠 | Recursos comprobados el 06-11-2026 (44 GB de RAM). El plan B se construye primero y es el respaldo: STIX/ATT&CK directo a Neo4j |
| R4 | Datalog más difícil de lo previsto | Media | 🟠 | Empezar con 5 reglas; si se atasca, MulVAL tal cual |
| R5 | El frontend devora el tiempo de memoria | **Alta** | 🟠 | MVF con fecha límite dura |
| R6 | Los patrones CEP no generalizan | Media | 🟠 | Validar con las 7 variantes LSASS |
| R8 | Pérdida de trabajo | Baja | 🔴 | `save.sh` cada sesión, dos repos |
| R9 | Alcance demasiado ambicioso | **Alta** | 🟠 | Prioridades explícitas; recortar por el final |
| **R11** | 🧠 **El ML canibaliza el núcleo** | **Alta** | 🔴 | **Regla de contención §2.5**: orden de recorte definido de antemano |
| **R12** | 🧠 Datos insuficientes para entrenar | Media | 🟠 | Modelos pequeños; transferencia desde preentrenados; **reportar el resultado negativo si ocurre** |
| **R13** | 🧠 Los modelos rompen la explicabilidad | Media | 🟠 | Modelos interpretables + SHAP; **la capa simbólica siempre verifica y justifica** |
| **R14** | La ampliación (FA) o las ideas de producto desplazan el núcleo | Media | 🔴 | FA solo tras el punto de control del 28-02-2027; las ideas de producto quedan en §3.4 como líneas futuras, sin desarrollo |
| **R15** | Los extras de FB (Jev, agente, HydraDB) empiezan antes de cerrar el MVP | Media | 🔴 | No se empieza FB antes del 05-02-2027; HydraDB, 2 días como máximo |
| **R16** | La demo falla en la defensa (sin red o sin servicios) | Media | 🔴 | Portal con datos locales, vídeo y Neo4j sin descargas al arrancar (arreglado el 19-12-2026) |
| **R17** | Los exámenes se comen enero | **Alta** | 🟠 | El código se cierra el 7 de enero; enero queda solo para escribir |

---

## 8. Checklists

### Al empezar sesión
- [ ] `./scripts/up.sh all` · leer `BITACORA.md §4` · fijar **un** objetivo

### Al terminar sesión
- [ ] Entrada en el diario de `BITACORA.md` · actualizar §4
- [ ] `./scripts/save.sh "mensaje código" "mensaje memoria"`
- [ ] Marcar los `[x]` de este roadmap
- [ ] Bajar servicios pesados

### Antes de cerrar fase
- [ ] DoD cumplido · tests en verde · capítulo redactado · figuras guardadas
- [ ] 🧠 Experimentos registrados en MLflow y reproducibles
- [ ] Reunión con el tutor

---

## 9. Referencias clave

**Marcos y estándares**
MITRE ATT&CK · MITRE ATLAS · OCSF (schema.ocsf.io) · STIX 2.1 (OASIS) · Sigma (SigmaHQ)

**Grafos de ataque y razonamiento**
Ou, Govindavajhala, Appel. *MulVAL: A Logic-based Network Security Analyzer*. USENIX 2005 ·
Soufflé (souffle-lang.github.io) · Neo4j GDS

**Streaming y CEP**
Apache Flink · FlinkCEP · SQL `MATCH_RECOGNIZE` (SQL:2016)

**CTI y NLP** 🧠
OpenCTI · TRAM (Center for Threat-Informed Defense) · SecureBERT · AnnoCTR (arXiv:2404.07765) ·
CyNER (arXiv:2204.05754) · SynthCTI

**Aprendizaje sobre grafos** 🧠
Neo4j GDS (FastRP, Node2Vec) · PyTorch Geometric · literatura de *link prediction* y GNN
aplicados a seguridad · **IA neurosimbólica** (referencias a completar en la revisión de agosto)

**Datos**
OTRF Security-Datasets · Atomic Red Team · CALDERA

**Contexto**
ENISA Threat Landscape 2025

---

*Mantén este archivo vivo: si una decisión cambia, actualízalo y refléjalo en `BITACORA.md §2`.*
