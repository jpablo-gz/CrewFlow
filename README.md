<div align="center">

<img src="web/public/crewflow-mascot.webp" width="150" alt="Mascota de CrewFlow">

# CrewFlow

### Punto de venta con un equipo de IA para tu tienda

Cobra, aunque se vaya el internet. Cuatro especialistas revisan tus ventas y tu inventario<br>y te dicen qué comprar, qué precio ajustar y qué publicar.

**[Sitio → crewflow-ai.vercel.app](https://crewflow-ai.vercel.app)**

![React 19](https://img.shields.io/badge/React-19-2f5be3) ![Node 24](https://img.shields.io/badge/Node-24-1f8a4c) ![Claude API](https://img.shields.io/badge/Claude-API-d97757) ![Neon](https://img.shields.io/badge/Postgres-Neon-0f1b3d) ![Vercel](https://img.shields.io/badge/Deploy-Vercel-000)

<img src="docs/readme/principal.webp" width="800" alt="Pantalla principal con tres propuestas del equipo por aprobar">

</div>

> ¿Vas a cambiar el código? Empieza por **[NEW.md](NEW.md)**: qué cambió, cómo está organizado y qué reglas no se deben romper.

## Qué hace

| | |
|---|---|
| **Cobra sin internet** | La caja abre y vende sin conexión. Las ventas se guardan en el dispositivo y se envían solas, sin duplicarse. |
| **Cuadra la caja** | Fondo, entradas, salidas y corte por turno. El cajero cuenta sin ver cuánto debería haber. |
| **Lleva el inventario** | Tallas, colores y recetas. Cada venta descuenta piezas o insumos. |
| **Trae tus datos** | Importa ventas y productos de Excel, CSV u otro punto de venta. Revisas antes de guardar y puedes deshacer. |
| **Propone, no decide** | Compras, precios, rebajas y publicaciones calculadas con tus ventas. Nada cambia hasta que lo apruebas. |
| **Recibe pedidos** | Compartes un catálogo, el cliente te escribe por WhatsApp y abres su pedido en la caja con un toque. |

## Míralo

<table>
<tr>
<td width="50%"><img src="docs/readme/caja.webp" alt="Punto de venta con dos productos en el ticket"><br><b>Punto de venta.</b> Tallas, colores y lector de código de barras.</td>
<td width="50%"><img src="docs/readme/corte.webp" alt="Corte de caja con el efectivo esperado y la diferencia"><br><b>Corte de caja.</b> Sabes al momento si sobra o falta.</td>
</tr>
<tr>
<td><img src="docs/readme/equipo.webp" alt="Los cuatro especialistas y una respuesta con cifras de la tienda"><br><b>Equipo.</b> Pregunta con tus palabras y responde con tus datos.</td>
<td><img src="docs/readme/importar.webp" alt="Revisión de un archivo de ventas antes de importarlo"><br><b>Importar.</b> Reconoce las columnas y detecta ventas repetidas.</td>
</tr>
</table>

## El equipo

<table>
<tr>
<td align="center" width="190"><img src="web/public/agentes/analista_financiero.webp" width="84" alt=""><br><b>Valeria</b><br>Finanzas</td>
<td align="center" width="190"><img src="web/public/agentes/planificador_operaciones.webp" width="84" alt=""><br><b>Bruno</b><br>Inventario y compras</td>
<td align="center" width="190"><img src="web/public/agentes/ventas_conversion.webp" width="84" alt=""><br><b>Sofía</b><br>Ventas y clientes</td>
<td align="center" width="190"><img src="web/public/agentes/planificador_campanas.webp" width="84" alt=""><br><b>Mateo</b><br>Marketing</td>
</tr>
</table>

Las propuestas y las preguntas frecuentes se calculan con reglas y no gastan tokens. Una pregunta abierta usa Claude Haiku 5.5 con un resumen de la tienda. Si la respuesta trae una cifra que no está en los datos, no se muestra.

## Empieza en un minuto

Necesitas Node.js 24.

```bash
git clone https://github.com/jpablo-gz/CrewFlow.git
cd CrewFlow
npm install
npm run build
npm start
```

Abre http://localhost:3000.

| Dirección | Qué es |
|---|---|
| `/` | Portada. Con sesión iniciada abre tu tienda |
| `/tienda.html` | La tienda |
| `/tienda.html?demo=ropa` y `?demo=comida` | Tiendas de ejemplo, sin cuenta. No guardan nada |
| `/pedido.html?t=…` | Catálogo que ve el cliente |

Sin clave de Anthropic todo funciona menos las preguntas abiertas, las fotos y el dictado.

## Configuración

Copia `.env.example` a `.env`. Nunca subas ese archivo ni pongas claves en variables con prefijo `VITE_`.

| Variable | Para qué |
|---|---|
| `DATABASE_URL` | Postgres (Neon). Sin ella se usa SQLite en `data/accounts.sqlite` |
| `ANTHROPIC_API_KEY` | Activa la IA. Se usa solo en el servidor |
| `CREWFLOW_FAST_MODEL` | Modelo del equipo, por defecto `claude-haiku-5-5` |
| `CREWFLOW_TOPE_PRUEBA_USD`, `CREWFLOW_TOPE_BASICO_USD`, `CREWFLOW_TOPE_PLUS_USD` | Tope mensual de IA por cuenta según su plan: 1, 1 y 5 dólares |
| `CREWFLOW_TOPE_TOTAL_USD` | Tope mensual de IA de todas las cuentas, 25 dólares |
| `CREWFLOW_URL` | Dirección pública. La necesitan el cobro y el correo |
| `MERCADOPAGO_TOKEN`, `MERCADOPAGO_SECRETO` | Access Token y clave secreta de webhooks. Con `CREWFLOW_URL` activan el cobro de los planes |
| `CREWFLOW_CORTESIA` | Correos de dueños con acceso completo sin costo, separados por comas |
| `RESEND_API_KEY`, `CREWFLOW_CORREO` | Con `CREWFLOW_URL` activan la recuperación de contraseña por correo |
| `CREWFLOW_DEMO` | `1` apaga la IA aunque haya clave |
| `CREWFLOW_HTTPS` | `1` en una instalación propia con HTTPS |
| `PORT` | Puerto, por defecto `3000` |

## Publicar en Vercel + Neon

1. Importa el repositorio en Vercel. `vercel.json` ya define la compilación, la salida y la función de `/api/*`.
2. En Storage agrega una base Neon y conéctala. Eso define `DATABASE_URL`; las tablas se crean solas en la primera petición.
3. Define `CREWFLOW_URL` y, si vas a usar IA, `ANTHROPIC_API_KEY`.
4. **Cobro:** crea una aplicación de suscripciones en Mercado Pago y copia su Access Token. En Webhooks registra `https://tu-dominio/api/cobro/mercadopago` con el evento de planes y suscripciones, y copia la clave secreta. Haz una suscripción completa con usuarios de prueba antes de usar las credenciales de producción.
5. **Antes de vender:** publica aviso de privacidad y términos revisados por un abogado.

## Pruebas

```bash
npm test
npm run build
```

Las pruebas usan proveedores simulados: no gastan IA ni llaman a Mercado Pago.

---

<div align="center">

Nació en un hackathon de 48 horas, hecho por **Bruno** y **[Juan Pablo](https://github.com/jpablo-gz)**.

</div>
