# LuxPower

Supervise y controle desde Gladys sus inversores solares híbridos
**LuxPower** (SNA, LXP-LB, LXP-12K, LXP-3600 ACS…) y sus baterías:
producción solar, nivel de batería, importación/exportación de red, consumo
de la casa, modo de la batería, escenas y un widget para el panel.

La integración funciona **a través de la nube** (cuenta LuxPower View), **en
local** (datalogger WiFi/LAN conectado al inversor) o ambos. Se puede usar en
todos los países donde se vende LuxPower: elija el servidor de su región.

## Qué obtiene

Un dispositivo por inversor, con:

| Función                                                        | Tipo                         |
| -------------------------------------------------------------- | ---------------------------- |
| Producción solar, de hoy, índice de producción                 | Sensores (W, kWh)            |
| Nivel de batería, potencia de carga / descarga                 | Sensores (%, W)              |
| Índices de energía cargada / descargada                        | Sensores (kWh)               |
| Tensión y temperatura de la batería                            | Sensores (V, °C)             |
| Potencia e índices de importación / exportación                | Sensores (W, kWh)            |
| Tensión de red, red disponible                                 | Sensores (V, sí/no)          |
| Salida del inversor, salida de respaldo (EPS)                  | Sensores (W)                 |
| Consumo de la casa, temperatura del inversor                   | Sensores (W, °C)             |
| **Carga de red (AC)**, **carga forzada**, **descarga forzada** | Interruptores (controlables) |

## Configuración

### Nube (LuxPower View)

1. Abra la pestaña **Configuración** de la integración.
2. Elija el **servidor** indicado en la aplicación LuxPower View (Europa para
   la mayoría de instalaciones europeas, Estados Unidos, América,
   Asia-Pacífico, Oriente Medio y África, China) — u «Otro» con la URL de su
   portal.
3. Introduzca la **cuenta** y la **contraseña** de la aplicación LuxPower
   View. Consejo: cree una cuenta dedicada en la aplicación y comparta su
   estación con ella.
4. Guarde: todos los inversores de la cuenta aparecen en la pestaña
   **Descubrimiento**.

### Local (datalogger WiFi/LAN)

La conexión local habla con el inversor a través de su datalogger en el
puerto TCP 8000, sin la nube: más rápida y operativa aunque no haya internet.

1. Asigne una **IP fija** al datalogger en su router.
2. Introduzca su **dirección IP**, su **número de serie** (10 caracteres, en
   la etiqueta del datalogger) y el **número de serie del inversor** (10
   caracteres, en la aplicación o en la etiqueta). Deje el puerto en 8000.
3. Guarde.

Con ambas conexiones, el interruptor **Preferir la conexión local** elige el
canal usado primero. La tarjeta del dispositivo muestra el canal realmente
usado: un punto naranja indica que el canal preferido falló y que el otro tomó
el relevo.

El **intervalo de actualización** fija la frecuencia de lectura (un minuto
como mínimo). El **umbral de batería baja** controla el disparador «Batería
baja».

## Acciones

- **Probar la conexión** — se conecta a la cuenta / al datalogger, lee cada
  inversor y muestra su nivel de batería y su potencia solar.
- **Cambiar el modo de la batería** — aplica un modo a un inversor.

### Modos de la batería

- **Autoconsumo** — funcionamiento normal: la batería almacena el excedente
  solar y alimenta la casa.
- **Carga de red (AC)** — la batería también puede cargarse desde la red
  (dentro del horario y el límite configurados en el inversor).
- **Carga forzada** — la batería se carga con prioridad.
- **Descarga forzada** — la batería se descarga (hacia la casa y la red).

## Escenas

Disparadores (editor de escenas, categoría **Integraciones**, Gladys 5.1 o
posterior):

- **Corte de la red** / **Red restablecida** — el inversor perdió / recuperó
  la red pública.
- **Batería baja** — el nivel bajó del umbral.
- **Batería llena** — la batería alcanzó el 100 %.

Cada disparador puede limitarse a un inversor y expone
`{{triggerEvent.data.battery_level}}`, `{{triggerEvent.data.grid_voltage}}`
y `{{triggerEvent.data.serial}}`.

Acciones:

- **Ajustar el modo de la batería** — indica si se aplicó el modo.
- **Ajustar los límites de la batería** — fin de la carga de red, corte de
  descarga, potencias de carga y descarga (solo se cambian los valores
  indicados).
- **Leer el inversor** — valores actuales (batería, solar, casa,
  importación/exportación, potencia de batería, red disponible, modo) para
  las siguientes acciones.

Ejemplo: _a las 2 h, con tarifa barata, pasar a «Carga de red» y detenerla al
80 %; a las 6 h, volver a «Autoconsumo»._

## Panel

Añada el widget **Resumen LuxPower**: indicador de batería, solar, casa e
importación de red en directo, conexión, estado de la red, modo de la
batería, producción solar del día, gráfico de 24 h y dos botones (forzar
carga / volver al autoconsumo). Elija el inversor en los ajustes del widget si
tiene varios.

## Solución de problemas

- **Inicio de sesión rechazado**: compruebe la región del servidor y las
  credenciales en la aplicación LuxPower View.
- **El datalogger no responde**: compruebe la IP, que el datalogger esté en
  la misma red que Gladys y ambos números de serie. Algunos firmwares solo
  aceptan un cliente local a la vez: cierre otras herramientas locales.
- Registros: interfaz de Gladys → registros de la integración, con
  `LOG_LEVEL=debug` para más detalle.

## Privacidad

La contraseña se guarda en Gladys como secreto y solo se envía al servidor
LuxPower elegido. La conexión local nunca sale de su red.
