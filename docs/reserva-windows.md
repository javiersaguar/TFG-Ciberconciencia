# Reserva de Windows

*26-12-2026.* Datos para decidir, en E7, si un cambio detecta más que la v2. **Los criterios de esta página se subieron antes de hacer el
sorteo.**

## Cómo se elige

La fuente es [Splunk Attack Data](https://github.com/splunk/attack_data/tree/5950536c6392deaf5332da997ce41c48f4ac4e05), licencia Apache-2.0,
en el commit `5950536`. El [sorteo](../eval/windows_reserve/draw.py) lee las fichas y los punteros de los ficheros, que dan tamaño y SHA-256.
**No descarga ni abre ninguna captura.**

1. **Entran** las capturas cuya ficha declara registros XML de Sysmon o de PowerShell. Si la misma carpeta trae el registro de seguridad,
   también se incluye.
2. **Quedan fuera** las técnicas ya abiertas en F7 y en FA, las que E4 usa para desarrollo, LockBit, las capturas repetidas y las de más de
   50 MB.
3. **Se sortean** 95 técnicas y 25 familias de programas maliciosos, y una sola captura de cada una. Así ninguna técnica pesa más que otra.
4. **La semilla es el propio commit.** El orden sale de su SHA-256 con el nombre de cada carpeta, de modo que nadie puede elegirla.

## Resultado

**120 capturas, 155 ficheros y 637 MB**, de 497 capturas válidas. La lista, con ruta, tamaño y SHA-256, está en
[draw.csv](../eval/windows_reserve/draw.csv). **Descargadas el 26-12-2026** en
`D:\TFG-datos\reserva-windows`, con su SHA-256 comprobado y sin abrir.

**Quedan 118 útiles.** Windows Defender bloqueó un fichero de `T1608/snapattack` y otro de `gootloader/partial_ttps`, porque contienen texto
de programas maliciosos. No se ha desactivado el antivirus: las dos capturas cuentan como descartes por no poder leerse, sin sustituirlas.

| Registros de la captura | Capturas |
|---|---:|
| Solo Sysmon | 101 |
| Solo PowerShell | 9 |
| Sysmon y seguridad | 5 |
| PowerShell con Sysmon, con o sin seguridad | 5 |

La mitad ocupa menos de 28 kB. Son recortes con pocos registros alrededor de la acción.

```bash
.venv/bin/python -m eval.windows_reserve.draw --check   # repite el sorteo y lo compara
```

## Por qué 120

La v2 ya alertaba nueve de las diez pruebas sueltas de Splunk en F7: el margen de mejora es pequeño y hace falta una muestra grande. Si el
candidato no pierde ninguna acción, necesita ganar al menos seis para que la diferencia sea significativa (McNemar exacto, 5 %).

| Capturas útiles | Probabilidad de verlo si gana un 10 % | Si gana un 15 % |
|---:|---:|---:|
| 40 | 21 % | 57 % |
| 60 | 56 % | 90 % |
| **80** | **82 %** | **99 %** |
| 100 | 94 % | 100 % |

Se sortean 120 para que queden unas 80 aunque un tercio no sirva.

## Cómo se usa

- **Descarga.** Se comprueba el SHA-256 de cada fichero y se guarda sin abrir hasta E7.
- **Referencia.** En cada captura se marca una acción, la que describe su ficha, leyendo el registro original y antes de ejecutar ningún
  detector. *Añadido tras el sorteo y antes de abrir nada:* algunas fichas solo nombran el programa malicioso. En ese caso se marca su
  primera ejecución o, si no aparece, el primer cambio que hace en el equipo.
- **Descartes.** Una captura solo se descarta si no se puede leer o si no contiene la acción descrita. No se sustituye por otra, y la lista
  de descartes se publica.
- **Medida.** Acciones con alerta en su registro exacto, v2 frente al candidato, sobre las mismas entradas. Se abre una sola vez.

## Límites

- Son capturas cortas: miden acciones alertadas, no campañas completas ni falsos positivos.
- El editor es el mismo que el de la reserva gastada en F7. Los autores de las reglas públicas pueden conocer estos ejercicios.
- La ficha puede tener errores, y las capturas muy cortas pueden contener solo el registro relevante.
- Quitar las técnicas ya usadas deja fuera algunas de las más comunes. El resultado no estima una tasa general.
