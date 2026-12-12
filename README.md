# CrewFlow

Contratista y quince especialistas para resolver tareas de un negocio. Cada usuario entra con su cuenta y configura el nombre, sector y etapa de su negocio.

## Ejecutar

Requiere Node.js 22 o superior y npm. Sin clave de API, inicia en modo demo para probar el flujo.

```bash
npm install
npm run build
npm start
```

Abre http://localhost:3000. El servidor escucha en la interfaz local. `.env` está excluido de Git. La clave se usa exclusivamente en el servidor. La sesión de programación de Claude Code y los perfiles del CLI son independientes de esta configuración.

Variables del servidor en `.env` o el entorno del proceso

| Variable | Uso |
|---|---|
| `ANTHROPIC_API_KEY` | Clave del proveedor para invocaciones reales |
| `CREWFLOW_MODEL` | Modelo compatible con salida estructurada, por defecto `claude-sonnet-5-5` |
| `CREWFLOW_FAST_MODEL` | Modelo rápido para juntas y revisiones entre agentes, por defecto `claude-haiku-5-5` |
| `CREWFLOW_DB` | Ruta del índice de archivos, por defecto `data/crewflow.db` |
| `DATABASE_URL` | Postgres (Neon). Si está definida, cuentas y archivos se guardan ahí en lugar de SQLite |
| `PORT` | Puerto local, por defecto `3000` |
| `CREWFLOW_DEMO` | Sin clave, demo automático. `1` fuerza demo; `0` lo deshabilita |

El demo selecciona entre dos y cinco especialistas según palabras clave, coordina sus dependencias y muestra un entregable breve debajo del diagrama. Usa el perfil actual y no consulta servicios externos ni inventa cifras. La indicación de simulación aparece solo en la navegación. El historial conserva esa condición en los metadatos. También puedes forzarlo con `npm run demo`.

La interfaz necesita el servidor de CrewFlow para autenticar cuentas y cargar sus datos, también en modo demo.

Para usar IA real, copia `.env.example` a `.env`, completa `ANTHROPIC_API_KEY`, deja `CREWFLOW_DEMO` vacío y reinicia con `npm start`. Sin clave y con demo deshabilitado, se bloquean nuevas ejecuciones y se muestra la configuración pendiente.

Después de actualizar el servidor, detén el proceso anterior y ejecuta `npm start` de nuevo. La interfaz comprueba que el servidor admita el envío directo de peticiones; una versión antigua queda bloqueada con una indicación de reinicio, en lugar de crear misiones con el error «La preparación venció».

La integración usa `messages.parse` y `output_config.format`, según la [documentación de Anthropic](https://platform.claude.com/docs/en/build-with-claude/structured-outputs). Si una clave o un modelo se rechaza, la aplicación muestra el error del servidor y conserva los resultados ya recibidos.

## Flujo de trabajo

1. Suelta fotos, Excel (.xlsx), CSV, PDF, Word (.docx) o texto, o llena los datos a mano. El equipo lee los archivos, completa los datos esenciales e indica de qué archivo salió cada uno. Nada se guarda en el perfil hasta que lo confirmas. La lectura requiere IA real.
2. Ingresa una petición en Principal. El Contratista selecciona los especialistas y comienza la ejecución automáticamente. Los datos faltantes se declaran como límites del resultado.
3. Sigue el proceso en el diagrama. Al pasar el cursor, enfocar o tocar un agente, aparece su tarea y un resumen de su resultado. Las dependencias determinan qué trabajos pueden ejecutarse en paralelo.
4. Al terminar el proceso, el título Entregable final y su bloque aparecen juntos con una transición suave. El bloque tiene el mismo ancho y alto mínimo que el diagrama y muestra solo el contenido, sin resumen duplicado ni paneles auxiliares. Los resúmenes de especialistas se consultan desde los nodos del diagrama.
5. Entregables muestra únicamente los resultados finales. Al abrir uno, se presenta la petición original, el diagrama y el entregable final, con sus respectivos títulos. En Equipo puedes ejecutar una tarea individual. Misiones permite exportar una copia JSON del negocio actual.

Cada negocio tiene un identificador. Las vistas también comprueban el nombre y sector del perfil guardado con cada misión para evitar mezclar contextos. Los registros antiguos sin identificador solo aparecen si coinciden con el negocio actual. Los ejemplos históricos de Café Brújula se excluyen. Usa Nuevo negocio desde Negocio para configurar otro perfil. Los datos ocultos por un cambio de etapa se conservan.

Los cálculos de costos, caja, inventario y tendencias son deterministas. Los gráficos usan la copia del perfil guardada al comenzar la misión. Cada gráfico muestra sus unidades y fuente. Los pronósticos necesitan al menos tres semanas de ventas y explican su método, rango orientativo y confianza. Los cambios de inventario los aplica el usuario en Negocio.

## Agentes

- **Archivos y búsqueda:** los números pasan al perfil y los cálculos los hace el código. El texto queda en un índice de búsqueda que cada especialista consulta durante la misión y cita con el nombre del archivo.
- **Revisión cruzada:** con IA real, otro miembro del equipo revisa cada entregable y puede pedir una corrección.
- **Sala del equipo:** varios agentes opinan en paralelo, se responden y cierran con acciones que puedes encargar. Hay juntas al terminar el diagnóstico, al subir archivos, en el corte del día y ante avisos urgentes. Una junta de cinco agentes hace 11 llamadas a la IA. Las automáticas se pueden apagar y tienen un tope de cinco por día.

## Ventas

El diagnóstico pregunta cómo vendes: en sucursal activa el punto de venta, en línea activa los pedidos y también puedes usar ambos. El punto de venta registra el método de pago, no procesa cobros. Las ventas bajan existencias y alimentan a los especialistas con un resumen sin datos personales de los clientes. El pronóstico usa solo semanas completas.

## Persistencia y límites actuales

Los archivos se envían a Anthropic para leerlos. El servidor conserva su texto en `data/crewflow.db`, excluido de Git, sin guardar los originales; puedes borrarlos desde Negocio. Las ventas y pedidos se guardan en el espacio de la cuenta y no se incluyen en la copia JSON. Se admiten 10 archivos de hasta 10 MB por negocio.


Las cuentas, las sesiones y los datos del negocio se guardan en `data/accounts.sqlite`. Los documentos usan la biblioteca SQLite existente y se consultan por cuenta y negocio. La información anterior almacenada en el navegador no se importa automáticamente.

Las simulaciones de la primera versión genérica se actualizan al formato breve al cargar el historial, conservando su identificador y fecha. El diagrama recupera las proporciones, retícula, entradas de nodos y conexiones de la primera versión (`040d190`), con encuadre suave y respeto por la preferencia de movimiento reducido.

Entregables agrupa simulaciones repetidas con el mismo perfil, petición y contenido. Conserva por separado las revisiones y las peticiones distintas, y no modifica el historial original de Misiones.

El registro entrega un código de recuperación que el usuario debe guardar. Cambiar o recuperar la contraseña invalida las sesiones anteriores y genera otro código. La exportación JSON sigue disponible desde Misiones. Para una instalación HTTPS, activa `CREWFLOW_HTTPS=1`; el servidor sigue escuchando en la interfaz local.

La validación con una clave real debe realizarse en el servidor del usuario. Las pruebas automatizadas usan proveedores de prueba controlados. La aplicación informa los errores de autenticación, red y cuota.

## Deploy en Vercel + Neon

1. Importa el repositorio como proyecto nuevo en Vercel. `vercel.json` ya define la compilación (`npm run build`), la salida `web/dist` y la función `api/index.mjs` para `/api/*`.
2. En Storage (Marketplace de Vercel), agrega una base Neon y conéctala al proyecto. Eso define `DATABASE_URL`; las tablas se crean solas en la primera petición.
3. En Settings → Environment Variables, agrega `ANTHROPIC_API_KEY`.
4. Despliega. La cookie de sesión se marca `Secure` automáticamente.

Límites en Vercel: cada misión o junta puede durar hasta 300 s, y los archivos subidos hasta 4 MB.

## Comprobar

```bash
node --test test/*.test.mjs
npm run build
```

El catálogo está en `src/catalog.mjs`, el flujo en `src/contractor.mjs`, el contrato del negocio en `src/business.mjs`, los cálculos en `src/finance.mjs` y `src/analytics.mjs`, la lectura de archivos en `src/files.mjs`, el índice en `src/library.mjs`, las juntas en `src/junta.mjs` y la interfaz en `web/src`. La marca y el avatar del Contratista usan una copia WebP optimizada de `web/public/crewflow-mascot.png`. El original se conserva.

## Interfaz simplificada

Equipo conserva nombres, descripción y color de cada especialista, sin etiquetas de estado ni selector de gestos. Los gestos están activos de forma predeterminada. El inicio muestra únicamente el logo sobre la pregunta.

Los nodos del diagrama abren su tarea concreta y resultado junto al punto de clic; se cierran con Escape, al pulsar fuera o al desplazar la página. No hay panel inferior permanente. El diagrama usa conexiones discretas y una sola señal de progreso.

Punto de venta separa catálogo, cantidades, total y registro del cobro. Pedidos muestra un estado por vez con contadores y tarjetas legibles. Las observaciones del equipo aparecen abiertas por defecto y se pueden plegar. El formulario de Negocio prioriza nombre, sector, etapa y oferta, dejando el contexto y la operación como información opcional. Los datos avanzados previamente guardados se conservan.

Estos componentes se comparten entre las demos y las cuentas con IA configurada.
