const LOCALES = new Set(['localhost', '127.0.0.1', '[::1]'])

/**
 * ¿Se está viendo el portal en el mismo equipo donde corre? Las interfaces de los servicios (Grafana, Flink, Neo4j…) se
 * publican en `localhost`: desde otra máquina, un enlace a ellas apuntaría al equipo de quien mira.
 */
export const enEsteEquipo = (host: string = window.location.hostname) => LOCALES.has(host)
