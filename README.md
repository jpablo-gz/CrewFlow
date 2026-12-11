# CrewFlow

Contratista y quince especialistas para resolver tareas de un negocio. La aplicación comienza con un perfil vacío, permite omitir datos y conserva el perfil, las misiones, los entregables y las decisiones en el almacenamiento local del navegador.

## Ejecutar

Requiere Node.js 22 o superior, npm y una clave propia de la API de Anthropic.

```bash
npm install
cp .env.example .env
# Completa ANTHROPIC_API_KEY en .env
npm run build
npm start
```

Abre http://localhost:3000. El servidor escucha en la interfaz local. `.env` está excluido de Git. La clave se usa exclusivamente en el servidor. La sesión de programación de Claude Code y los perfiles del CLI son independientes de esta configuración.

Variables del servidor en `.env` o el entorno del proceso

| Variable | Uso |
|---|---|
| `ANTHROPIC_API_KEY` | Clave del proveedor para invocaciones reales |
| `CREWFLOW_MODEL` | Modelo compatible con salida estructurada, por defecto `claude-opus-5-5` |
| `PORT` | Puerto local, por defecto `3000` |
| `CREWFLOW_DEMO` | `1` habilita expresamente los ejemplos ficticios de Café Brújula |

Sin clave, la interfaz permite configurar el negocio y consultar el historial. Muestra configuración de IA pendiente y bloquea nuevas ejecuciones. Para probar ejemplos opcionales, ejecuta `npm run demo`. Las misiones de ese modo se identifican como demostración.

La integración usa `messages.parse` y `output_config.format`, según la [documentación de Anthropic](https://platform.claude.com/docs/en/build-with-claude/structured-outputs). Si una clave o un modelo se rechaza, la aplicación muestra el error del servidor y conserva los resultados ya recibidos.

## Flujo de trabajo

1. Guarda lo que conozcas del negocio o usa Configurar después. Los campos vacíos se conservan como desconocidos. Puedes agregar costos, histórico semanal, inventario, proveedores y etapas de venta desde Negocio.
2. Describe una misión en Principal. El Contratista pregunta por datos indispensables, prepara un equipo y espera confirmación. Si desconoces una respuesta, déjala vacía para limitar el alcance.
3. Confirma o ajusta los especialistas. Cada uno recibe una invocación propia, instrucciones, contexto y herramientas permitidas. Las dependencias determinan qué tareas pueden correr en paralelo. Los refuerzos adicionales se comunican para una revisión.
4. Consulta entregables individuales y la integración. Las fuentes externas, preguntas, supuestos y decisiones acompañan al resultado. Puedes reabrir decisiones y crear una revisión desde la misión.
5. En Equipo puedes preparar una tarea individual. En Entregables puedes copiar o exportar Markdown. Misiones permite exportar una copia JSON de los datos.

Los cálculos de costos, caja, inventario y tendencias son deterministas. Los gráficos usan la copia del perfil guardada al comenzar la misión. Cada gráfico muestra sus unidades y fuente. Los pronósticos necesitan al menos tres semanas de ventas y explican su método, rango orientativo y confianza. Los cambios de inventario los aplica el usuario en Negocio.

## Persistencia y límites actuales

Los datos pertenecen al navegador y al origen donde usas CrewFlow. Al recargar, una ejecución interrumpida conserva sus entregables y se puede preparar de nuevo. Las preparaciones pendientes de confirmación caducan en una hora y se pierden al reiniciar el servidor. En ese caso, vuelve a preparar la misión desde su detalle. Las misiones completadas se conservan en el navegador.

Esta versión está orientada a uso local por una persona. Una instalación compartida requiere cuentas, almacenamiento del servidor y aislamiento entre usuarios. La exportación JSON es una copia descargable. La restauración de copias y la sincronización entre dispositivos quedan pendientes.

La validación con una clave real debe realizarse en el servidor del usuario. Las pruebas automatizadas usan proveedores de prueba controlados. La aplicación informa los errores de autenticación, red y cuota sin convertirlos en resultados de ejemplo.

## Comprobar

```bash
npm test
npm run build
```

El catálogo está en `src/catalog.mjs`, el flujo en `src/contractor.mjs`, el contrato del negocio en `src/business.mjs`, los cálculos en `src/finance.mjs` y `src/analytics.mjs`, y la interfaz en `web/src`. La marca y el avatar del Contratista usan `web/public/crewflow-mascot.png`.
