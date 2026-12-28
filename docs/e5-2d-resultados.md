# E5.2d · Mediciones por corrida

[Método](e5-2d-matriz.md) · [Informe en JSON](../eval/resultados/e52d.json)

Serie completa.

En las tres mezclas de la hora 06 a 1×, la mediana fue de 1.004,24 eventos normalizados/s hasta vaciar el circuito (mínimo 808,58, máximo 1.036,82). Se observó acumulación sostenida en 3 de 3 corridas.

## Tráfico y fidelidad

Tasas en registros/s. Los cuatro tiempos de envío son p50, p95, p99 y máximo en ms. Las filas de bus miden exclusivamente emisión, confirmación y relectura independiente. Las filas fuera de tolerancia se excluyen del análisis de capacidad.

| Corrida | Circuito | Entradas | Programada | Enviada | Confirmada | Procesada | Retraso de envío | Estado |
|---|---|---:|---:|---:|---:|---:|---|---|
| d02-adjust | Zenit | 481.641 | 1.605,47 | 1.603,80 | 1.603,80 | 665,78 | 6,99 / 40,70 / 82,23 / 202,60 | Válida |
| d02-apt-retry | Zenit | 196.081 | 54,47 | 54,47 | 54,47 | 54,04 | 0,52 / 16,47 / 39,73 / 127,51 | Válida |
| d02-background | Zenit | 5.255.470 | 1.459,85 | 1.459,76 | 1.459,76 | 1.006,17 | 4,90 / 17,19 / 28,13 / 276,64 | Válida |
| d02-h61-fresh | Zenit | 5.451.551 | 1.514,32 | 1.514,21 | 1.514,21 | 1.036,82 | 4,67 / 16,15 / 26,27 / 103,59 | Válida |
| d02-h62-retry-fresh | Zenit | 5.451.551 | 1.514,32 | 1.514,19 | 1.514,19 | 1.004,24 | 4,65 / 16,10 / 26,44 / 107,37 | Válida |
| d02-h63 | Zenit | 5.451.551 | 1.514,32 | 1.514,16 | 1.514,16 | 808,58 | 6,71 / 23,92 / 38,15 / 129,62 | Válida |
| d02-h7 | Zenit | 4.488.652 | 1.246,85 | 1.246,74 | 1.246,74 | 838,03 | 6,22 / 22,50 / 35,79 / 138,19 | Válida |
| d02-double | Bus | 5.451.551 | 3.028,64 | 3.028,36 | 3.028,36 | — | 6,18 / 21,14 / 32,96 / 90,57 | Válida |
| d02-quad | Bus | 5.451.551 | 6.057,28 | 6.056,35 | 6.056,35 | — | 8,69 / 33,23 / 53,76 / 102,38 | Válida |
| d02-apt | Zenit | 196.081 | 54,47 | 54,47 | 54,47 | 54,04 | 0,64 / 68,98 / 256,72 / 412,77 | Fuera de tolerancia |
| d02-h62 | Zenit | 5.451.551 | 1.514,32 | 1.514,15 | 1.514,15 | 840,15 | 6,06 / 24,54 / 789,66 / 5.197,73 | Fuera de tolerancia |
| d02-copies | Bus | 20.554.213 | 5.709,50 | 5.708,64 | 5.708,64 | — | 44,47 / 227,15 / 364,16 / 814,19 | Fuera de tolerancia |

## Recursos del nodo y colas

CPU en núcleos medios y memoria máxima muestreada en GiB, incluida caché. Los picos de cada etapa suman sus particiones por instante. Drenaje y SQL en segundos.

| Corrida | CPU | Memoria | Normalizador | Sigma | Escritura de eventos | Escritura de alertas | Saturación | Drenaje | SQL |
|---|---:|---:|---:|---:|---:|---:|---|---:|---:|
| d02-adjust | 6,73 | 7,46 | 6.186 | 314.653 | 999 | 0 | Sí | 422,96 | — |
| d02-apt-retry | 1,06 | 7,14 | 2.074 | 26.978 | 906 | 3 | No | 5,14 | 104,45 |
| d02-background | 6,94 | 9,92 | 3.320 | 1.769.419 | 811 | 1 | Sí | 1.620,60 | 166,99 |
| d02-h61-fresh | 6,97 | 16,01 | 3.145 | 1.812.543 | 932 | 8 | Sí | 1.654,11 | 184,45 |
| d02-h62-retry-fresh | 6,99 | 11,16 | 2.437 | 1.937.833 | 872 | 21 | Sí | 1.824,56 | 189,35 |
| d02-h63 | 7,09 | 12,75 | 3.881 | 2.575.450 | 995 | 15 | Sí | 3.137,20 | 212,72 |
| d02-h7 | 7,10 | 13,85 | 2.784 | 1.571.293 | 911 | 7 | Sí | 1.753,93 | 179,64 |
| d02-double | 0,35 | 8,22 | — | — | — | — | — | — | — |
| d02-quad | 0,47 | 8,25 | — | — | — | — | — | — | — |
| d02-apt | 1,30 | 7,44 | 7.799 | 30.516 | 2.177 | 8 | No | 4,94 | 118,13 |
| d02-h62 | 7,07 | 16,75 | 67.484 | 2.411.226 | 850 | 7 | Sí | 2.884,01 | 226,92 |
| d02-copies | 0,78 | 8,60 | — | — | — | — | — | — | — |

## Integridad por origen

Latencia desde la entrega al productor hasta la lectura de la alerta, en ms, con p50, p95, p99 y máximo. Los controles completos de APT29 se validan por las dos huellas de D1. El piloto solo contiene un tramo.

| Corrida | Origen | Entrada | Eventos únicos | Rechazos | Alertas | Campañas | Latencia de alerta |
|---|---|---:|---:|---:|---:|---:|---|
| d02-adjust | COMISET-20220706-06-R00 | 453.457 | 453.449 | 8 | 0 | 0 | — |
| d02-adjust | APT29 | 28.184 | 28.092 | 92 | 27 | 0 | 312.626,54 / 401.912,53 / 409.985,65 / 412.800,51 |
| d02-apt-retry | APT29 | 196.081 | 194.829 | 1.252 | 742 | 4 | 582,58 / 11.966,85 / 37.130,05 / 40.278,22 |
| d02-background | COMISET-20220706-06-R00 | 5.255.470 | 5.253.029 | 2.441 | 149 | 0 | 1.090.113,91 / 1.459.090,15 / 1.519.163,67 / 1.552.027,00 |
| d02-h61-fresh | COMISET-20220706-06-R00 | 5.255.470 | 5.253.029 | 2.441 | 149 | 0 | 1.015.875,92 / 1.478.208,80 / 1.541.754,63 / 1.545.599,72 |
| d02-h61-fresh | APT29 | 196.081 | 194.829 | 1.252 | 742 | 4 | 643.701,05 / 1.227.471,18 / 1.284.983,56 / 1.357.691,32 |
| d02-h62-retry-fresh | COMISET-20220706-06-R00 | 5.255.470 | 5.253.029 | 2.441 | 149 | 0 | 1.126.629,40 / 1.643.951,81 / 1.713.828,05 / 1.733.004,68 |
| d02-h62-retry-fresh | APT29 | 196.081 | 194.829 | 1.252 | 742 | 4 | 722.688,66 / 1.359.522,24 / 1.422.313,04 / 1.500.566,61 |
| d02-h63 | COMISET-20220706-06-R00 | 5.255.470 | 5.253.029 | 2.441 | 149 | 0 | 1.801.478,78 / 2.668.632,28 / 2.916.514,45 / 2.922.988,75 |
| d02-h63 | APT29 | 196.081 | 194.829 | 1.252 | 742 | 4 | 1.093.714,77 / 2.149.114,94 / 2.239.997,16 / 2.359.048,78 |
| d02-h7 | COMISET-20220706-07-R00 | 4.292.571 | 4.292.155 | 416 | 53 | 0 | 1.661.971,72 / 1.719.092,05 / 1.723.056,45 / 1.723.330,81 |
| d02-h7 | APT29 | 196.081 | 194.829 | 1.252 | 742 | 4 | 885.484,25 / 1.572.846,88 / 1.624.569,57 / 1.666.698,22 |
| d02-apt | APT29 | 196.081 | 194.829 | 1.252 | 742 | 4 | 1.638,95 / 35.139,35 / 62.144,49 / 66.103,64 |
| d02-h62 | COMISET-20220706-06-R00 | 5.255.470 | 5.253.029 | 2.441 | 149 | 0 | 1.607.955,44 / 2.438.833,40 / 2.653.722,47 / 2.658.650,74 |
| d02-h62 | APT29 | 196.081 | 194.829 | 1.252 | 742 | 4 | 936.161,00 / 1.934.963,10 / 2.011.092,05 / 2.111.612,26 |
