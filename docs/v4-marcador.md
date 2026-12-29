# El marcador: comparar cualquier cambio con la v4 (E0.1)

**Una sola orden dice si un cambio mejora o empeora la v4.** Mide las acciones de APT29, las campañas, el ruido en dos redes y la velocidad, y
avisa de lo que empeora. También apaga reglas: así se fabrican los ataques de prueba de la [detección mixta](e3-deteccion-mixta.md).

No usa modelos. La v2 no se toca y el portal sigue con ella.

## Qué queda fijado

| Etiqueta | Qué es | Dónde |
|---|---|---|
| `v2.0` | La versión validada, la de la memoria | Repositorio del código y el de la memoria |
| `v4.0` | La candidata, tal como quedó tras E1.4 y E1.6 | Repositorio del código |

Sus medidas están en `data/marcador/v4.0` (60 MB, fuera de Git). En el repositorio queda [su ficha](../eval/resultados/v4/referencia.json), con
las cifras y la huella de cada fichero. Si algo cambia, el marcador se niega a comparar.

| | v2 | v4 |
|---|---:|---:|
| Acciones de APT29 con alerta, de 51 | 13 | 38 |
| Con alerta o señal | | 45 |
| Capturas de ataque con alguna alerta, de 110 | | 104 |
| Campañas correctas de la v2 que siguen | 53 | 53 |
| Campañas que no estaban en la v2 | | 18 |
| Campañas en actividad normal | | 0 |
| Alertas por equipo y hora, COMISET | 2,593 | 0,062 |
| Alertas por equipo y hora, DEDALE | | 0 |

- **Seis capturas de ataque pasan sin ninguna alerta.** No cuentan las que solo avisan de algo que hace el laboratorio al preparar o limpiar los
  equipos. Los planes decían «unas 15»: era una estimación y se ha corregido. E3.0 mirará además si en alguna de las 104 se avisa solo de algo
  que no es el ataque.
- **Las 18 campañas nuevas** siguen pendientes de la revisión a ciegas de enero.
- **Desde [E1.10](v4-ordenes.md) el motor es más nuevo que esta referencia.** Hasta que se fije otra, cada medida lo repite todo: unos 20 minutos.

## Cómo se usa

```bash
python -m eval.v4.marcador medir mi-cambio                                    # lo que haya cambiado en el código
python -m eval.v4.marcador medir sin-una --apaga "Título de la regla"         # sin esa regla
python -m eval.v4.marcador medir con-una --reglas ruta/a/la/regla.yml         # con una regla más
python -m eval.v4.marcador medir hueco-3 --hueco 3 --reglas ruta/a/regla.yml  # sin las que ven el ataque de prueba 3, y con otra
```

Sale una tabla como la de arriba, con una columna para el candidato y debajo lo que empeora. El detalle queda en `data/marcador/NOMBRE`. Con
`--procesos 6` deja libre el resto del ordenador. Hacen falta Docker y el disco externo.

**Solo se mide lo que cambia.** El resultado de una regla no depende de las demás. La que se apaga se quita de lo ya medido, y la nueva se pasa
ella sola. Las campañas se rehacen en las capturas donde cambia alguna prueba. Si cambia el motor, se mide todo otra vez.

| Qué se hace | Cuánto tarda | En qué se va |
|---|---|---|
| Apagar una regla | Entre 2 y 4 minutos | Rehacer sus campañas y medir la velocidad |
| Añadir o cambiar una regla | Unos 7 minutos; la primera vez, unos 10 | Leer todas las capturas y las dos redes del disco externo |
| Cambiar el motor | Unos 20 minutos con 20 procesos | Medir todo otra vez; la mitad es DEDALE |

## Los ataques de prueba

Un **hueco** se fabrica apagando las reglas que saltan en un mismo grupo de ataques. Hay **83**, en 98 capturas. Cada hueco en cada una de sus
capturas es un caso: **486**. Están en [huecos.json](../eval/resultados/v4/huecos.json) y se buscan con `python -m eval.v4.marcador huecos`.

**Apagar solo esas reglas no bastaba.** En 191 casos otra regla avisaba en el mismo registro. Ahora se apagan también esas, tres más por hueco de
media. Aun así, el motor no siempre se queda ciego:

| Qué sigue avisando después de apagarlas | Casos | ¿Sirve de examen? |
|---|---:|---|
| Otra alerta en el mismo proceso | 252 | No: una persona ya iría a mirar ahí. Se dan aparte |
| Otra alerta en la captura, en otro proceso | 155 | Sí |
| Otra alerta en la captura, y el registro no dice de qué proceso es | 62 | Sí, con esa duda. Casi todos son de PowerShell |
| Nada en toda la captura | 17 | Sí |

**El examen son 234 casos, de 61 huecos.** Cuatro de ellos, con 38 casos, salen solo de reglas propias, escritas mirando esas mismas capturas: se
dan también por separado.

Esto baja lo que se puede esperar de los modelos. Contando los 486 casos, al vigía le llegaría entre el 74 % y el 83 %. En los 234 que de verdad
se escapan, **entre el 61 % y el 69 %**.

## Qué se ha comprobado

| Prueba | Resultado |
|---|---|
| Cambiar una regla por una copia suya, con otro nombre | Las mismas 14.777 alertas, señales y 84 campañas. La copia recupera los 21 casos de su ataque de prueba |
| Medir todo otra vez, como si hubiera cambiado el motor | Los mismos ficheros de alertas, señales y eventos, byte a byte. Las mismas campañas y el mismo ruido en las dos redes |
| Leer DEDALE saltándose los registros que ninguna regla mira | Las 6 reglas que saltan allí cuentan lo mismo que con la lectura completa |
| Apagar «Programa en carpeta escribible abre una consola» | APT29 baja de 38 a 36 acciones: deja de ver `1.B.1` y `9.B.1` |
| Apagar el ataque de prueba 3, que son 10 reglas | Se pierden 10 campañas correctas y 5 capturas más pasan sin alerta |

## Límites

- **Una regla editada cuenta como otra.** Se quita la de antes y se mide la de ahora.
- **«Mismo proceso» depende de lo que diga el registro.** Se usa el identificador único de Sysmon. Si no está, el número del proceso, que Windows
  reutiliza: cada arranque cuenta como otro proceso.
- **El orden de las pruebas de una campaña puede variar** entre dos ejecuciones, cuando varias ocurren en el mismo milisegundo. Las campañas son
  las mismas.
- **La velocidad es la de un proceso,** la v4 y el candidato por turnos con los mismos 20.000 registros. Solo vale para compararlos entre sí. La
  capacidad del sistema completo está en [v4-sistema.md](v4-sistema.md).
- **El ruido se mide en la parte de ajuste** de COMISET y en las semanas 1 y 2 de DEDALE. Lo demás no se abre aquí.
