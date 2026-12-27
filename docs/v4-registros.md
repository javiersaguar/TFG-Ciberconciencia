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
