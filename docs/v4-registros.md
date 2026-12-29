# Registros que faltaban y la misma vara para todas las reglas (E1.3)

Dos cambios en la v4. La v2 no se toca.

1. Se leen los registros de Windows que ningún mapeador recogía, y con ellos entran las 59 reglas que esperaban.
2. Las reglas que ya avisaban en la v2 se miden como las nuevas. Hasta ahora seguían avisando aunque fueran de nivel bajo o ruidosas.

## Qué registros se añaden

| Registro | Qué cuenta | Clase OCSF 1.5 |
|---|---|---|
| Sysmon 6 | Se carga un controlador | Kernel Extension Activity |
| Sysmon 15, 26 y 29 | Flujo alternativo, borrado y ejecutable nuevo | File System Activity |
| Sysmon 17 | Se crea una tubería con nombre | Process Activity, como el 18 en la v2 |
| Sysmon 19, 20 y 21 | Suscripción de WMI: filtro, consumidor y su unión | Base Event: OCSF no tiene clase para WMI |
| Sysmon 22 | Consulta DNS | DNS Activity |
| Sysmon 25 | Se cambia la imagen de un proceso en marcha | Process Activity |
| Sysmon 27 y 28 | Sysmon impide crear o borrar un fichero | File System Activity |
| Sysmon 4, 16 y 255 | Estado, configuración y errores del propio Sysmon | Base Event |
| System 7045 y Security 4697 | Se instala un servicio | Windows Service Activity |

- **El 7045 y el 4697 ya llegaban a las reglas** desde E1.0, pero sin clase propia. Ahora la tienen.
- **El 26 se añade a las reglas de borrado de ficheros.** La tabla oficial de Sigma solo les da el 23. Los dos cuentan lo mismo y solo cambia si
  Sysmon guarda una copia. COMISET y DEDALE solo usan el 26, así que sin él esas reglas no servirían allí. Es una extensión nuestra.

## La misma vara para todas

Una regla, nueva o antigua, deja señal en vez de alerta si cumple una de estas:

1. **Su nivel es bajo o informativo.** Norma de Sigma.
2. **Pasa de 0,01 alertas por equipo y hora** en COMISET, parte de ajuste, o en DEDALE, semanas 1 y 2.
3. **Salta en la línea base del laboratorio, si su registro no está en COMISET.** Antes se aplicaba a todos los registros. La línea base son 5,8
   horas de guiones que lanzan órdenes de administrador. Donde hay 1.269 horas de personas reales, mandan esas horas.

**Antes de contar el ruido se descartan programas legítimos concretos,** con filtros en el formato oficial de Sigma
(`detection/rules/filtros/`). Es la práctica normal al desplegar reglas. Un filtro solo se admite si cumple las tres:

- Identifica un programa por su ruta completa, en una carpeta donde solo escribe un administrador.
- Causa más de la mitad de las alertas de esa regla.
- Se sabe qué hace ese programa y es su función normal.

*Desde E1.10* hay un filtro de otro tipo: en vez de un programa por su ruta, reconoce una orden entera que Python escribe siempre igual
([por qué](v4-ordenes.md#el-filtro-de-python)).

**Lo que se sabe del ruido al escribir esto.** Lo midió E1.2. De 736 alertas en COMISET, 430 son de Deep Freeze, que restaura los equipos del
aula al arrancar. Otras 87 son de la directiva de grupo y 18 del propio Sysmon. Cumplen las tres condiciones. Los juegos instalados en `D:\` no:
en esa carpeta escribe cualquiera. Las conexiones de `certutil.exe` tampoco: no se sabe qué hacen.

**Una señal acompaña, no abre.** Las reglas antiguas que bajan a señal siguen siendo evidencia de P1, P2 y P3, que se validaron leyéndolas. No salen
en la bandeja, y una campaña necesita al menos una alerta. Elastic hace lo mismo con sus
[reglas de construcción](https://www.elastic.co/guide/en/security/current/building-block-rule.html).

## DEDALE, segundo conjunto de actividad normal

[DEDALE](https://dedale.inria.fr) (Lanvin y Majorczyk, 2025): cuatro semanas de 30 equipos Windows con usuarios simulados.

- **No trae PowerShell ni los accesos a objetos de Security.** El plan decía que serviría para medir ese ruido, y no es así. Sigue pendiente.
- **Sí trae DNS, tuberías, flujos y borrados** en cantidad, que es lo que añade este paso.
- **Se usan las semanas 1 y 2,** que son normales. Los autores las recomiendan para calibrar. Para no tardar horas se toman dos horas por día
  laborable, las de las 11 y las 15 UTC: 20 de las 336.
- **Las semanas 3 y 4 no se abren.** Ahí está el ataque, y son la prueba de E1.9.
- **Los usuarios son guiones.** Lo que provoque el propio guion se cuenta aparte, porque en una empresa no existe.

## Condiciones, fijadas antes de la medida

Escritas el 27-12-2026. Si falla una de las cinco primeras, el cambio no se adopta.

| Condición | Límite |
|---|---|
| **Nada se pierde de vista** | Las 26 acciones que hoy dan alerta siguen dando alerta o señal. Solo baja a señal la que dependa de reglas de nivel bajo |
| **Campañas** | Siguen las 53 correctas. Todas las campañas tienen al menos una alerta |
| **Ruido** | Como mucho 1 alerta por equipo y hora en COMISET y en DEDALE. En COMISET hoy son 0,58 y tiene que bajar |
| **Actividad normal** | Ninguna campaña nueva en las horas normales de COMISET ni en la línea base del laboratorio |
| **Traducción** | Toda regla cargada puede saltar, y traducida y original coinciden en todos los registros medidos |
| **Campañas nuevas** | Se cuentan y se miran una a una. No se suman a las correctas hasta que las revise una persona |

**Qué se espera.** 25 de 51 acciones con alerta y 32 contando señales. La vara igual para todas quita dos (1.B.2 y 4.A.2, que dependen de una regla
de nivel bajo), y la suscripción de WMI añade una (15.A.2). **La cifra baja de 26 a 25 a propósito.**


## Resultado

Medido el 27-12-2026 con las condiciones ya confirmadas en la rama (`4adb17d`). **Se cumplen todas las condiciones.**
La primera pasada incumplía dos, y abajo se explica qué se hizo.

| Medida | Antes (E1.2) | Ahora |
|---|---:|---:|
| Acciones de APT29 con alerta | 26 de 51 | **25 de 51** |
| Acciones de APT29 con alerta o señal | 31 | **32** |
| Campañas correctas de la v2 conservadas | 53 de 53 | **53 de 53** |
| Campañas nuevas en actividad normal | 0 | **0** |
| Campañas nuevas en capturas de ataque, por revisar | 18 | **18** |
| Alertas por equipo y hora en COMISET, parte de ajuste | 0,58 | **0,06** |
| Alertas por equipo y hora en DEDALE | sin medir | **0** en 600 horas |
| Registros con traducción distinta | 0 de 3,6 millones | **0 de 3,6 millones** |
| Reglas cargadas | 2.801 | **2.860** |
| De ellas, dejan señal | 91 | 224 |
| Alertas en las 209 capturas | 17.355 | 14.732 |

- **La cifra baja a propósito.** 1.B.2 y 4.A.2 siguen viéndose, pero como señal: solo las veía una regla de nivel bajo. Entra 15.A.2, la
  suscripción de WMI que deja el atacante para volver.
- **5.A.1 cuenta como misma acción, no en la medida estricta.** «CosmicDuke Service Installation», de nivel crítico, salta con el servicio
  `javamtsup` en el registro 4697. La prueba marca el 7045, que cuenta lo mismo, y ahí ninguna regla pública lo reconoce.
- **El ruido de COMISET baja de 736 alertas a 78.** Los cuatro filtros quitan 535: 430 de Deep Freeze, 87 de la directiva de grupo y 18 de
  Sysmon. El resto baja por la vara común.
- **DEDALE: ninguna alerta en 600 horas de equipo** y 18 millones de registros, con traducida y original iguales en todos. Deja 9,8 señales por
  equipo y hora. La mayoría son de Firefox, que el simulador abre en modo de control remoto.

## Qué falló en la primera pasada

**1. Una campaña falsa en la línea base del laboratorio.** La abría «Suspicious Cross-User Process Spawn», que avisa si la calculadora o el bloc
de notas se abren con otro usuario. En E1.2 era señal porque saltaba ahí, y el tercer criterio, más suave, la devolvió a alerta.

Se añade un cuarto criterio, igual para todas las reglas: **si una regla abre una campaña en actividad normal, deja señal.** Es el motivo por el
que ya lo era la del agente de Azure. **Es un cambio hecho después de medir**, y solo puede bajar las cifras. La tabla es de la medida completa,
repetida después.

**2. El ruido en DEDALE: 6,7 alertas por equipo y hora.** Las 4.023 eran de una sola regla antigua, «Browser Started with Remote Debugging».
Pasa a señal por el segundo criterio, sin excepción.

- Casi todas salen del Firefox que abre el simulador y que luego se relanza a sí mismo. En una empresa no existirían.
- Siguiendo la cadena de procesos quedan nueve que no se puede demostrar que sean suyas, siete de ellas del actualizador de Firefox. Son 0,015 por
  hora, y el límite es 0,01. Contadas de una forma o de otra, la regla pasa del límite.
- No salta ninguna vez en COMISET ni en las 209 capturas, así que no cambia ninguna otra cifra.

## Qué reglas antiguas bajan a señal

129 de las 2.093 de la v2: 118 de nivel bajo, 8 informativas y 3 por la lista de `senales.yml`. Las que más saltaban en COMISET:

| Regla | Nivel | Alertas en COMISET |
|---|---|---:|
| Windows Firewall Settings Have Been Changed | bajo | 35 |
| CodeIntegrity - Unmet Signing Level Requirements | bajo | 18 |
| Suspicious High IntegrityLevel Conhost Legacy Option | informativo | 16 |
| LOLBIN Execution From Abnormal Drive | medio | 16 |
| **Uncommon Network Connection Initiated By Certutil.EXE** | **alto** | 13 |
| Dynamic CSharp Compile Artefact | bajo | 9 |

**La de Certutil es la que más se pierde.** Es de nivel alto y descargar con `certutil.exe` es una técnica conocida. En COMISET son 13 conexiones
por el puerto 80 y no se sabe qué hacen. Sigue siendo evidencia para los patrones.

## Lo que hay que saber de la cifra

- **491 de las 2.636 reglas que avisan miran registros que ni COMISET ni DEDALE traen,** dos de cada tres de PowerShell o Security. Su ruido está
  sin medir, y una de ellas da 7.A.2. evtx-baseline, descargado el 28-12-2026, permite medir el de Security. El de
  PowerShell necesita una sesión propia.
- **El límite es más exigente en DEDALE.** Son 600 horas de equipo frente a 1.269, así que basta con siete alertas.
- **DEDALE son guiones.** Navegan, escriben documentos y se conectan por SSH, pero nadie administra equipos ni instala programas. Su ruido es
  una cota baja.
- **Las 18 campañas nuevas son las de E1.2.** Seis son del patrón que se esperaba en su captura y doce hay que mirarlas a mano. Ninguna
  campaña se apoya solo en señales.
- **P3 no es del todo repetible.** Con la misma entrada, una de las 84 campañas perdió su primer paso entre una pasada y otra. En ese paso hay dos
  alertas con el mismo milisegundo, y parece depender de cuál llega antes. La campaña sale igual. El patrón es el de la v2, que no se ha tocado.

## El motor recuerda lo que ya ha evaluado

Leer 20 horas de DEDALE habría llevado horas. Dos registros iguales en **todos** los campos que miran las reglas dan lo mismo, así que se
evalúan una vez. Las reglas que buscan palabras en el registro entero se evalúan siempre. No es una aproximación: las alertas son idénticas,
una a una, a las de la versión anterior del motor.

Con 60 segundos reales de mucha carga (94.896 registros de COMISET), un solo proceso evalúa unos 5.000 registros por segundo. Llegan unos 1.600.
Es solo la evaluación: falta medirlo dentro del sistema completo.

## Qué queda

- **Medir el ruido** de Security con evtx-baseline y el de PowerShell con una sesión propia.
- **E1.9:** las semanas 3 y 4 de DEDALE, sin abrir. Son la segunda campaña completa.
- **P3 no lee todavía el código recuperado de PowerShell.** Se ha dejado igual para no mezclar cambios.
- **Los filtros valen para estos equipos.** Otra empresa tendrá los suyos, con las mismas tres condiciones.

## Repetirlo

```bash
python -m pytest detection/v4 eval/v4         # 163 pruebas
python -m eval.v4.medir banco /tmp/v4
python -m eval.v4.medir correlacion /tmp/v4
python -m eval.v4.medir ruido /tmp/v4
python -m eval.v4.medir dedale /tmp/v4        # necesita el disco externo; unos 40 minutos
python -m eval.v4.medir senales /tmp/v4       # reglas que avisan y pasan del límite: ninguna
python -m eval.v4.medir resumen /tmp/v4 e1.3
python -m detection.v4.cobertura
```
