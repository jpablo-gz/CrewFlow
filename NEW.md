# NEW.md

Guía de la versión nueva de CrewFlow para personas y asistentes de IA que van a trabajar en este repositorio. Actualizada el 19 de diciembre de 2026.

## En resumen

CrewFlow pasó de ser un equipo de 15 agentes que ejecuta misiones a ser un **punto de venta con inventario y cuatro especialistas** para comercios mexicanos. La versión anterior ya no se ve en ninguna pantalla ni en las demos; está completa en la etiqueta `2.0`.

| Antes (2.0) | Ahora |
|---|---|
| La pantalla central era una misión | La pantalla central es la tienda: cobrar, inventario y propuestas |
| 15 agentes y un Contratista, unas 14 llamadas a la IA por misión | 4 especialistas; lo frecuente sin IA y una llamada por pregunta abierta |
| Ventas y productos como texto JSON que armaba el navegador | Tablas propias; el servidor calcula precios, existencias y totales |
| Un visitante sin cuenta podía usar IA real | La IA siempre se cobra a una cuenta, con tope mensual |
| Un usuario por negocio | Dueño y cajeros con permisos |
| Necesitaba internet | La caja abre y cobra sin conexión |

## Cómo está organizado

```
server.mjs            Archivos estáticos, sesión y reparto de rutas
api/index.mjs         Entrada de Vercel (usa el mismo manejador)
src/tienda.mjs        API /api/tienda/*: lecturas, escrituras y permisos
src/db.mjs            Esquema y acceso a Postgres o SQLite
src/accounts.mjs      Cuentas, sesiones y recuperación
src/cobro.mjs         Suscripciones de Mercado Pago
src/equipo.mjs        Llamadas a la IA: preguntas, fotos y dictado
src/uso.mjs           Costo de la IA por cuenta y topes
src/llm.mjs           Cliente de Anthropic con salida estructurada

Reglas puras, sin red ni base de datos. Las usan el servidor, el navegador y la demo:
src/comercio.mjs      Ventas, existencias, compras sugeridas
src/caja.mjs          Turnos y corte
src/importar.mjs      Lectura y revisión de archivos
src/consejo.mjs       Propuestas, preguntas frecuentes y resumen para la IA
src/planes.mjs        Planes y qué puede hacer un negocio vencido

web/index.html        Portada y acceso (src/main.jsx, Landing.jsx, Account.jsx)
web/tienda.html       La tienda (src/tienda/main.jsx)
web/pedido.html       Catálogo público (src/tienda/pedido.jsx)
web/public/tienda-sw.js   Guarda la tienda para abrirla sin internet
```

En `web/src/tienda/`:

- `Tienda.jsx` es el marco: menú, avisos y cambio de pantalla por `#hash`.
- Cada pantalla es un archivo: `Hoy`, `Caja`, `Ventas`, `Inventario`, `Importar`, `Equipo`, `Ajustes`. `Corte` y `Ticket` son piezas compartidas.
- `servidor.js` y `demo.js` son dos fuentes de datos con los mismos métodos. Las pantallas no saben cuál usan. **Si agregas un método a una, agrégalo a la otra.**
- `cola.js` guarda en IndexedDB las ventas por enviar y la última copia de la tienda.

## Cómo viaja una venta

1. `Caja.jsx` crea el `id` de la venta junto con el ticket y llama a `fuente.vender`.
2. `servidor.js` la guarda en el dispositivo y después la envía. Si llega, la borra del dispositivo.
3. Si no hay red, el servidor falla o la sesión venció, se queda en la cola y la tienda la cuenta como pendiente.
4. Al volver la conexión se envía con `sinConexion: true`. El servidor corrige la hora con el reloj del dispositivo y respeta el precio cobrado.
5. `venderServidor` escribe venta, líneas, movimientos y existencias en un solo lote. Si el `id` ya existe, responde con la venta guardada.
6. Si el precio había cambiado o faltaron existencias, queda en `por_revisar` para el dueño.

## Reglas que no se deben romper

1. **El precio sale del catálogo.** Solo se acepta el del navegador en ventas con `sinConexion`, porque el cliente ya pagó.
2. **Dinero en centavos y cantidades en milésimas**, siempre enteros. Se convierte al entrar (`aCentavos`, `aMilesimas`) y al mostrar.
3. **Todo lleva `negocio`.** Cada consulta filtra por él y las llaves foráneas lo incluyen.
4. **Las escrituras relacionadas van en un solo `lote([...])`.** Neon por HTTP no tiene transacciones interactivas: no hagas leer, decidir y escribir en pasos separados sin una llave que detecte el choque.
5. **Repetir una petición no duplica.** Ventas, ajustes, turnos, pedidos e importaciones reciben su `id` del cliente.
6. **Las existencias se explican con movimientos.** No cambies `existencia` sin insertar el movimiento. Los productos se ocultan, no se borran.
7. **El cajero no recibe costos, márgenes ni el efectivo esperado.** Se quitan en el servidor, no en la pantalla.
8. **La IA propone y el dueño aprueba.** Ninguna respuesta de la IA escribe en la base.
9. **Primero una regla, después la IA.** Si se puede calcular, va en `consejo.mjs`. Lo demás usa Haiku en una llamada, dentro de `conUso`.
10. **Ninguna cifra inventada.** Toda respuesta pasa por `cifrasSinRespaldo` antes de mostrarse.
11. **No se envían a la IA datos de clientes, cajeros ni correos.**
12. **SQL para las dos bases.** Se escribe con `?` y debe funcionar en SQLite y en Postgres. En `INSERT … SELECT ?` usa `CAST`.

Las tablas se crean con `CREATE TABLE IF NOT EXISTS` al arrancar. No hay migraciones: para agregar una columna a una tabla que ya existe hay que escribir el `ALTER` o crear una tabla aparte.

## Estilo

- Interfaz, comentarios y nombres del dominio en español. Textos cortos, de tú y sin tecnicismos.
- Se conserva el diseño de CrewFlow: azul `--primary`, tarjetas blancas, Inter y los retratos de `web/public/agentes`. Los estilos base están en `styles.css` y `sales.css`; `tienda.css` solo agrega lo que falta.
- Los comentarios explican el porqué. `shortcut:` marca un límite aceptado a propósito.

## Estado

| Parte | Estado |
|---|---|
| Caja, inventario, importación, corte, venta sin internet, cajeros | Funciona. Con pruebas automáticas y revisión en navegador |
| Propuestas y preguntas frecuentes | Funciona sin clave |
| Preguntas abiertas, foto y dictado | Construido. Probado solo con un proveedor simulado; falta una clave real |
| Cobro con Mercado Pago | Construido. Probado solo con un proveedor simulado; falta una suscripción de prueba |
| Pedidos por WhatsApp | Funciona con enlaces. Contestar mensajes solo requiere verificar una empresa ante Meta y no está construido |
| Importación con un archivo real | Falta un archivo exportado de un negocio piloto |
| Aviso de privacidad y términos | No existen todavía |

Límites conocidos: 5,000 filas y 10 MB por archivo; los periodos con más de 3,000 ventas muestran las más recientes; la devolución es por ticket completo; abrir o cerrar caja, importar y usar IA necesitan internet.

## Cambios del 19 de diciembre de 2026

- `/` y las demos abren solo la versión nueva. Los enlaces viejos (`?demo=online`, `?demo=fisica`, `?vista=anterior`) llevan a la nueva.
- La API de la versión 2.0 responde 404. Antes seguía activa y podía gastar IA.
- Una venta pendiente ya no puede registrarse a nombre de otra persona que inició sesión en el mismo navegador.
- Si la sesión termina, la tienda lo avisa y conserva las ventas pendientes.
- Un pedido a proveedor recibido y cancelado al mismo tiempo se cierra una sola vez.
- Contratar de nuevo después de cancelar no cobra los días que ya estaban pagados.
- Una venta hecha sin internet durante un plan vigente entra aunque se sincronice después de vencer.
- Quien tiene varias tiendas puede cambiar entre ellas.
- `npm test` fallaba por la ruta; ahora corre todas las pruebas.
- `vercel.json` envía encabezados de seguridad.

## Código de la versión 2.0

Sigue en el repositorio, pero ninguna pantalla lo usa y no entra en la compilación. Su API vive en `src/anterior.mjs` y solo responde con `CREWFLOW_ANTERIOR=1`, que activan sus propias pruebas.

Sin uso en la versión nueva:

- `src/`: `anterior`, `contractor`, `demo`, `demo-content`, `files`, `junta`, `library`, `lienzo`, `schemas`.
- `web/src/`: `App.jsx`, `pages/`, `crew.css`, `intake.css`, `voz.css` y la mayoría de `components/` y `lib/`.
- `web/public/muestras/` y 11 de los 15 retratos de `web/public/agentes/`.
- `plan.md`, que describe la idea original, y `.github/readme/`, con capturas de la 2.0. Las actuales están en `docs/readme/`.

**Sí se usan**, aunque estén fuera de `tienda/`: `components/ui.jsx`, `Background.jsx`, `GesturePortrait.jsx`, `sales/common.jsx`, `lib/agents.js`, `gestures.js`, `router.js`, `sales.js`, `accountStorage.js`, y las hojas `styles`, `sales`, `portraits`, `account`, `crewroom` y `landing`. En el servidor, `src/business.mjs` se carga para copiar los datos de quien ya usaba la versión 2.0 y arrastra `catalog`, `finance`, `analytics` y `tools/`.

Si el equipo decide borrarlo, quita también sus pruebas y la función `copiarAnterior` de `src/tienda.mjs`. Todo se puede recuperar con `git checkout 2.0 -- <ruta>`.

## Antes de subir un cambio

```bash
npm test
npm run build
npm start   # revisa /, /tienda.html?demo=ropa y /tienda.html?demo=comida, también en ancho de celular
```

- Si tocas la caja, prueba a cobrar sin red desde las herramientas del navegador, recargar y volver a conectarte.
- La copia para abrir sin internet solo funciona con la versión compilada, no con `npm run dev`.
- No subas `.env` ni `data/`.
