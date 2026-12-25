/**
 * El flujo de alertas de Helios: ciudades y rutas inventadas. Las capturas reales solo traen direcciones privadas, que no
 * están en ningún sitio del mundo, y la ubicación de una dirección pública tampoco diría quién ataca.
 */
import type { NivelRegla } from '@/dominio/incidente'

export interface Ubicacion {
  id: string
  ciudad: string
  pais: string
  /** ISO de tres letras, como en el mapa. */
  codigoPais: string
  lat: number
  lon: number
}

export interface Ruta {
  id: string
  origen: string
  destino: string
  nivel: NivelRegla
  titulo: string
  sensor: string
  categoria: 'Red' | 'Identidad' | 'Datos'
}

export interface Flujo {
  /** Cada cuánto llega una alerta, en milisegundos. */
  cada: number
  ubicaciones: readonly Ubicacion[]
  rutas: readonly Ruta[]
}

export const FLUJO_HELIOS: Flujo = {
  cada: 1350,
  ubicaciones: [
    { id: 'madrid', ciudad: 'Madrid', pais: 'España', codigoPais: 'ESP', lat: 40.42, lon: -3.7 },
    { id: 'barcelona', ciudad: 'Barcelona', pais: 'España', codigoPais: 'ESP', lat: 41.39, lon: 2.17 },
    { id: 'frankfurt', ciudad: 'Fráncfort', pais: 'Alemania', codigoPais: 'DEU', lat: 50.11, lon: 8.68 },
    { id: 'londres', ciudad: 'Londres', pais: 'Reino Unido', codigoPais: 'GBR', lat: 51.51, lon: -0.13 },
    { id: 'paris', ciudad: 'París', pais: 'Francia', codigoPais: 'FRA', lat: 48.86, lon: 2.35 },
    { id: 'ashburn', ciudad: 'Ashburn', pais: 'Estados Unidos', codigoPais: 'USA', lat: 39.04, lon: -77.49 },
    { id: 'san-francisco', ciudad: 'San Francisco', pais: 'Estados Unidos', codigoPais: 'USA', lat: 37.77, lon: -122.42 },
    { id: 'toronto', ciudad: 'Toronto', pais: 'Canadá', codigoPais: 'CAN', lat: 43.65, lon: -79.38 },
    { id: 'sao-paulo', ciudad: 'São Paulo', pais: 'Brasil', codigoPais: 'BRA', lat: -23.55, lon: -46.63 },
    { id: 'santiago', ciudad: 'Santiago', pais: 'Chile', codigoPais: 'CHL', lat: -33.45, lon: -70.67 },
    { id: 'johannesburgo', ciudad: 'Johannesburgo', pais: 'Sudáfrica', codigoPais: 'ZAF', lat: -26.2, lon: 28.05 },
    { id: 'mumbai', ciudad: 'Bombay', pais: 'India', codigoPais: 'IND', lat: 19.08, lon: 72.88 },
    { id: 'singapur', ciudad: 'Singapur', pais: 'Singapur', codigoPais: 'SGP', lat: 1.35, lon: 103.82 },
    { id: 'tokio', ciudad: 'Tokio', pais: 'Japón', codigoPais: 'JPN', lat: 35.68, lon: 139.69 },
    { id: 'sidney', ciudad: 'Sídney', pais: 'Australia', codigoPais: 'AUS', lat: -33.87, lon: 151.21 },
  ],
  rutas: [
    { id: 'c2-atlantico', origen: 'ashburn', destino: 'madrid', nivel: 'high', titulo: 'Conexión a un indicador de mando y control', sensor: 'HEL-MAD-FW01', categoria: 'Red' },
    { id: 'autenticacion', origen: 'frankfurt', destino: 'barcelona', nivel: 'medium', titulo: 'Ráfaga de intentos de autenticación', sensor: 'HEL-BCN-IAM01', categoria: 'Identidad' },
    { id: 'salida-asia', origen: 'madrid', destino: 'singapur', nivel: 'critical', titulo: 'Transferencia de datos fuera del patrón habitual', sensor: 'HEL-MAD-DLP01', categoria: 'Datos' },
    { id: 'sondeo', origen: 'sao-paulo', destino: 'paris', nivel: 'low', titulo: 'Sondeo de servicios del perímetro', sensor: 'HEL-PAR-FW01', categoria: 'Red' },
    { id: 'c2-asia', origen: 'tokio', destino: 'frankfurt', nivel: 'high', titulo: 'Comunicación periódica con un destino inusual', sensor: 'HEL-FRA-NDR01', categoria: 'Red' },
    { id: 'dns', origen: 'sidney', destino: 'singapur', nivel: 'medium', titulo: 'Consultas DNS con una frecuencia inusual', sensor: 'HEL-SIN-DNS01', categoria: 'Red' },
    { id: 'sesion', origen: 'toronto', destino: 'madrid', nivel: 'informational', titulo: 'Nueva sesión remota para revisión', sensor: 'HEL-MAD-IAM01', categoria: 'Identidad' },
    { id: 'acceso', origen: 'johannesburgo', destino: 'londres', nivel: 'high', titulo: 'Acceso remoto fuera del horario esperado', sensor: 'HEL-LON-IAM01', categoria: 'Identidad' },
    { id: 'fuerza-bruta', origen: 'mumbai', destino: 'frankfurt', nivel: 'medium', titulo: 'Intentos fallidos sobre varias cuentas', sensor: 'HEL-FRA-IAM01', categoria: 'Identidad' },
    { id: 'salida-atlantico', origen: 'madrid', destino: 'ashburn', nivel: 'critical', titulo: 'Salida de datos hacia una ubicación no habitual', sensor: 'HEL-MAD-DLP01', categoria: 'Datos' },
    { id: 'pacifico', origen: 'san-francisco', destino: 'sidney', nivel: 'high', titulo: 'Transferencia entre regiones pendiente de revisión', sensor: 'HEL-SYD-NDR01', categoria: 'Datos' },
    { id: 'web', origen: 'santiago', destino: 'madrid', nivel: 'low', titulo: 'Solicitud a un recurso web restringido', sensor: 'HEL-MAD-WAF01', categoria: 'Red' },
    { id: 'europa-asia', origen: 'paris', destino: 'tokio', nivel: 'medium', titulo: 'Conexión a un servicio no inventariado', sensor: 'HEL-PAR-NDR01', categoria: 'Red' },
  ],
}
