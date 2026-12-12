<div align="center">

<img src="web/public/crewflow-mascot.webp" width="150" alt="Mascota de CrewFlow">

# CrewFlow

### Tu equipo de IA para el negocio que llevas tú solo

Pides algo en una frase. Un Contratista arma el equipo, los especialistas trabajan con tus datos<br>y te entregan números, archivos y acciones listas para aprobar.

**[Pruébalo en vivo → crewflow-ai.vercel.app](https://crewflow-ai.vercel.app)**

![React 19](https://img.shields.io/badge/React-19-2f5be3) ![Node 24](https://img.shields.io/badge/Node-24-1f8a4c) ![Claude API](https://img.shields.io/badge/Claude-API-d97757) ![Neon](https://img.shields.io/badge/Postgres-Neon-0f1b3d) ![Vercel](https://img.shields.io/badge/Deploy-Vercel-000)

<img src=".github/readme/mision.webp" width="800" alt="Una misión: la petición, el equipo que se arma, el trabajo revisado y el tablero con el simulador de precio">

</div>

## El problema

Tener un negocio pequeño es ser dueño, cajero, contador, vendedor y comprador, todo al mismo tiempo. CrewFlow pone un equipo a trabajar contigo, con los datos de tu propio negocio.

## Qué hace

| | |
|---|---|
| **Arma el equipo por ti** | El Contratista lee tu petición, elige a los especialistas que hacen falta y reparte el trabajo. Lo que puede ir en paralelo, va en paralelo. |
| **Usa tus números** | Lee tus Excel, PDF, Word, CSV y fotos, y las ventas de tu punto de venta. Los cálculos los hace el código, no el modelo. |
| **Se revisa a sí mismo** | Un compañero revisa cada entrega y puede pedir una corrección antes de que te llegue. |
| **Entrega trabajo, no un chat** | Tableros interactivos, Excel con fórmulas vivas, órdenes de compra en PDF, checklists y calendarios. |
| **Nada sale sin tu aprobación** | WhatsApp, Gmail, Google Calendar y Meta quedan redactados. Tú apruebas, se abre la app con todo escrito y tú envías. |
| **Te escucha y te explica** | Modo de voz para hablar con el Contratista y un botón para oír el resultado de una misión. |

## Míralo

<table>
<tr>
<td width="50%"><img src=".github/readme/lienzo.webp" alt="Tablero con margen, simulador de precio y cobros por método"><br><b>Lienzo interactivo.</b> Mueve el precio y ve cuánto ganas.</td>
<td width="50%"><img src=".github/readme/venta.webp" alt="Punto de venta con observaciones del equipo"><br><b>Punto de venta.</b> El equipo avisa cuando algo se va a acabar.</td>
</tr>
<tr>
<td><img src=".github/readme/archivos.webp" alt="Excel de precios y orden de compra generados por la misión"><br><b>Archivos listos.</b> El Excel de precios y la orden para tu proveedor.</td>
<td><img src=".github/readme/acciones.webp" alt="Mensajes y eventos pendientes de aprobar"><br><b>Acciones por aprobar.</b> Tú decides qué sale y qué no.</td>
</tr>
</table>

## El equipo

Quince especialistas y un Contratista que los coordina.

<table>
<tr>
<td align="center" width="150"><img src="web/public/agentes/investigador_mercado.webp" width="84" alt=""><br><b>Mercado</b></td>
<td align="center" width="150"><img src="web/public/agentes/investigador_clientes.webp" width="84" alt=""><br><b>Clientes</b></td>
<td align="center" width="150"><img src="web/public/agentes/disenador_oferta.webp" width="84" alt=""><br><b>Oferta</b></td>
<td align="center" width="150"><img src="web/public/agentes/analista_financiero.webp" width="84" alt=""><br><b>Finanzas</b></td>
<td align="center" width="150"><img src="web/public/agentes/planificador_presupuesto.webp" width="84" alt=""><br><b>Presupuesto</b></td>
</tr>
<tr>
<td align="center" width="150"><img src="web/public/agentes/planificador_campanas.webp" width="84" alt=""><br><b>Campañas</b></td>
<td align="center" width="150"><img src="web/public/agentes/creador_contenido.webp" width="84" alt=""><br><b>Contenido</b></td>
<td align="center" width="150"><img src="web/public/agentes/planificador_operaciones.webp" width="84" alt=""><br><b>Operaciones</b></td>
<td align="center" width="150"><img src="web/public/agentes/prediccion_demanda.webp" width="84" alt=""><br><b>Demanda</b></td>
<td align="center" width="150"><img src="web/public/agentes/ventas_conversion.webp" width="84" alt=""><br><b>Ventas</b></td>
</tr>
<tr>
<td align="center" width="150"><img src="web/public/agentes/fidelizacion.webp" width="84" alt=""><br><b>Fidelización</b></td>
<td align="center" width="150"><img src="web/public/agentes/desarrollo_producto.webp" width="84" alt=""><br><b>Producto</b></td>
<td align="center" width="150"><img src="web/public/agentes/proveedores_compras.webp" width="84" alt=""><br><b>Compras</b></td>
<td align="center" width="150"><img src="web/public/agentes/procesos_calidad.webp" width="84" alt=""><br><b>Calidad</b></td>
<td align="center" width="150"><img src="web/public/agentes/metricas_negocio.webp" width="84" alt=""><br><b>Métricas</b></td>
</tr>
</table>

## Cómo funciona

```mermaid
flowchart LR
  P["Tu petición"] --> C["Contratista"]
  D[("Ventas, archivos<br>y perfil")] --> C
  C --> E1["Especialista"]
  C --> E2["Especialista"]
  C --> E3["Especialista"]
  E1 --> R{"Revisión<br>entre compañeros"}
  E2 --> R
  E3 --> R
  R -->|corrige| C
  R -->|aprobado| F["Lienzo, archivos<br>y acciones"]
  F --> T(["Tú apruebas"])
```

- **Modelos:** Claude Sonnet 5.5 planea y trabaja; Claude Haiku 5.5 revisa y lleva las juntas del equipo.
- **Costo bajo control:** lo normal son 2 o 3 especialistas por misión, con un máximo de 4.
- **Herramientas:** hoja de cálculo, orden de compra, flujo de caja, checklist, CSV, calendario, consulta de ventas, WhatsApp, Gmail, Google Calendar, Meta, Google Maps y Higgsfield.

## Empieza en un minuto

¿Solo quieres verlo? Entra al sitio y elige una tienda en **Explora con datos de ejemplo**.

Para correrlo necesitas Node.js 24. Sin clave de API arranca en modo demo, para recorrer todo el flujo sin gastar.

```bash
git clone https://github.com/jpablo-gz/crewflow.git
cd crewflow
npm install
npm run build
npm start
```

Abre http://localhost:3000. Para usar IA real, copia `.env.example` a `.env`, pon tu `ANTHROPIC_API_KEY` y reinicia.

| Variable | Para qué |
|---|---|
| `ANTHROPIC_API_KEY` | Activa la IA real. Se usa solo en el servidor |
| `DATABASE_URL` | Postgres (Neon). Sin ella, todo se guarda en SQLite local |
| `GOOGLE_MAPS_API_KEY` | Opcional. Buscar negocios y competencia en Google Maps |
| `HIGGSFIELD_API_KEY` y `HIGGSFIELD_API_SECRET` | Opcional. Crear imágenes para tus publicaciones |
| `CREWFLOW_MODEL` | Modelo del Contratista, por defecto `claude-sonnet-5-5` |
| `CREWFLOW_AGENT_MODEL` | Modelo de los especialistas, por defecto `claude-sonnet-5-5` |
| `CREWFLOW_FAST_MODEL` | Modelo de revisiones y juntas, por defecto `claude-haiku-5-5` |
| `CREWFLOW_DEMO` | `1` fuerza el demo; `0` lo apaga |
| `CREWFLOW_DB` | Ruta del índice de archivos, por defecto `data/crewflow.db` |
| `CREWFLOW_HTTPS` | `1` en una instalación propia con HTTPS |
| `PORT` | Puerto, por defecto `3000` |

### Publicarlo en Vercel

## Deploy en Vercel + Neon

1. Importa el repositorio como proyecto nuevo en Vercel. `vercel.json` ya define la compilación (`npm run build`), la salida `web/dist` y la función `api/index.mjs` para `/api/*`.
2. En Storage (Marketplace de Vercel), agrega una base Neon y conéctala al proyecto. Eso define `DATABASE_URL`; las tablas se crean solas en la primera petición.
3. En Settings → Environment Variables, agrega `ANTHROPIC_API_KEY`.
4. Despliega. La cookie de sesión se marca `Secure` automáticamente.

Límites en Vercel: cada misión o junta puede durar hasta 300 s, y los archivos subidos hasta 4 MB.

### Pruebas

```bash
node --test "test/*.test.mjs"
npm run build
```

## A fondo

<details>
<summary><b>Flujo de trabajo</b></summary>

## Flujo de trabajo

1. Suelta fotos, Excel (.xlsx), CSV, PDF, Word (.docx) o texto, o llena los datos a mano. El equipo lee los archivos, completa los datos esenciales e indica de qué archivo salió cada uno. Nada se guarda en el perfil hasta que lo confirmas. La lectura requiere IA real.
2. Ingresa una petición en Principal. El Contratista selecciona los especialistas y comienza la ejecución automáticamente. Los datos faltantes se declaran como límites del resultado.
3. Sigue el proceso en el diagrama. Al pasar el cursor, enfocar o tocar un agente, aparece su tarea y un resumen de su resultado. Las dependencias determinan qué trabajos pueden ejecutarse en paralelo.
4. Al terminar el proceso, el título Entregable final y su bloque aparecen juntos con una transición suave. El bloque tiene el mismo ancho y alto mínimo que el diagrama y muestra solo el contenido, sin resumen duplicado ni paneles auxiliares. Los resúmenes de especialistas se consultan desde los nodos del diagrama.
5. Entregables muestra únicamente los resultados finales. Al abrir uno, se presenta la petición original, el diagrama y el entregable final, con sus respectivos títulos. En Equipo puedes ejecutar una tarea individual. Misiones permite exportar una copia JSON del negocio actual.

Cada negocio tiene un identificador. Las vistas también comprueban el nombre y sector del perfil guardado con cada misión para evitar mezclar contextos. Los registros antiguos sin identificador solo aparecen si coinciden con el negocio actual. Los ejemplos históricos de Café Brújula se excluyen. Usa Nuevo negocio desde Negocio para configurar otro perfil. Los datos ocultos por un cambio de etapa se conservan.

Los cálculos de costos, caja, inventario y tendencias son deterministas. Los gráficos usan la copia del perfil guardada al comenzar la misión. Cada gráfico muestra sus unidades y fuente. Los pronósticos necesitan al menos tres semanas de ventas y explican su método, rango orientativo y confianza. Los cambios de inventario los aplica el usuario en Negocio.

</details>

<details>
<summary><b>Agentes, archivos y juntas</b></summary>

## Agentes

- **Archivos y búsqueda:** los números pasan al perfil y los cálculos los hace el código. El texto queda en un índice de búsqueda que cada especialista consulta durante la misión y cita con el nombre del archivo.
- **Revisión cruzada:** con IA real, otro miembro del equipo revisa cada entregable y puede pedir una corrección.
- **Sala del equipo:** varios agentes opinan en paralelo, se responden y cierran con acciones que puedes encargar. Hay juntas al terminar el diagnóstico, al subir archivos, en el corte del día y ante avisos urgentes. Una junta de cinco agentes hace 11 llamadas a la IA. Las automáticas se pueden apagar y tienen un tope de cinco por día.

</details>

<details>
<summary><b>Ventas</b></summary>

## Ventas

El diagnóstico pregunta cómo vendes: en sucursal activa el punto de venta, en línea activa los pedidos y también puedes usar ambos. El punto de venta registra el método de pago, no procesa cobros. Las ventas bajan existencias y alimentan a los especialistas con un resumen sin datos personales de los clientes. El pronóstico usa solo semanas completas.

</details>

<details>
<summary><b>Datos, privacidad y límites</b></summary>

## Persistencia y límites actuales

Los archivos se envían a Anthropic para leerlos. El servidor conserva su texto en `data/crewflow.db`, excluido de Git, sin guardar los originales; puedes borrarlos desde Negocio. Las ventas y pedidos se guardan en el espacio de la cuenta y no se incluyen en la copia JSON. Se admiten 10 archivos de hasta 10 MB por negocio.


Las cuentas, las sesiones y los datos del negocio se guardan en `data/accounts.sqlite`. Los documentos usan la biblioteca SQLite existente y se consultan por cuenta y negocio. La información anterior almacenada en el navegador no se importa automáticamente.

Las simulaciones de la primera versión genérica se actualizan al formato breve al cargar el historial, conservando su identificador y fecha. El diagrama recupera las proporciones, retícula, entradas de nodos y conexiones de la primera versión (`040d190`), con encuadre suave y respeto por la preferencia de movimiento reducido.

Entregables agrupa simulaciones repetidas con el mismo perfil, petición y contenido. Conserva por separado las revisiones y las peticiones distintas, y no modifica el historial original de Misiones.

El registro entrega un código de recuperación que el usuario debe guardar. Cambiar o recuperar la contraseña invalida las sesiones anteriores y genera otro código. La exportación JSON sigue disponible desde Misiones. Para una instalación HTTPS, activa `CREWFLOW_HTTPS=1`; el servidor sigue escuchando en la interfaz local.

La validación con una clave real debe realizarse en el servidor del usuario. Las pruebas automatizadas usan proveedores de prueba controlados. La aplicación informa los errores de autenticación, red y cuota.

</details>

<details>
<summary><b>Mapa del código</b></summary>

| Archivo | Qué hay |
|---|---|
| `src/contractor.mjs` | El Contratista: plan, reparto, revisión y cierre |
| `src/catalog.mjs` | Los quince especialistas |
| `src/tools/` | Herramientas que usan los agentes |
| `src/lienzo.mjs` | Tableros interactivos |
| `src/junta.mjs` | Juntas del equipo |
| `src/finance.mjs`, `src/analytics.mjs` | Cálculos de costos, caja, inventario y demanda |
| `src/files.mjs`, `src/library.mjs` | Lectura de archivos e índice de búsqueda |
| `src/business.mjs`, `src/accounts.mjs` | Perfil del negocio y cuentas |
| `web/src` | Interfaz en React |
| `api/index.mjs` | Entrada para Vercel |

</details>

---

<div align="center">

Hecho en un hackathon de 48 horas por **Bruno** y **[Juan Pablo](https://github.com/jpablo-gz)**.

**CrewFlow. Tu equipo de IA.**

</div>
