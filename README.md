# CrewFlow · MVP

Contratista + 8 especialistas para un negocio de prueba (Café Brújula). Ver `plan.md`.

## Ejecutar

```bash
npm install
npm run build         # compila la interfaz (web/ → web/dist)
ant auth login        # o: export ANTHROPIC_API_KEY=...
npm start             # http://localhost:3000
npm run demo          # sin credenciales: respuestas de ejemplo, misma interfaz
npm test
```

Sin credenciales, el servidor arranca solo en modo demo.

Cada envío abre una misión independiente. Si cancelas una misión, puedes seguir revisando los entregables recibidos. Las aprobaciones y las marcas para cambios se guardan en la vista de la misión actual.

## Estructura

| Archivo | Qué hace |
|---|---|
| `src/contractor.mjs` | Contratista: selecciona al equipo, activa a cada especialista cuando tiene sus insumos, incorpora refuerzos e integra la propuesta |
| `src/catalog.mjs` | Los 8 especialistas: propósito, capacidades, herramientas, formato, límites y **la porción del perfil** que recibe cada uno |
| `src/finance.mjs` | Cálculos deterministas (márgenes, equilibrio, recuperación de inversión, caja a 4 semanas) que reciben los agentes de Finanzas |
| `src/schemas.mjs` | Salidas estructuradas (plan, entregable, propuesta final) |
| `src/llm.mjs` | Llamada a Claude (`claude-opus-5-5`, salida estructurada, fallback de rechazo en el servidor, búsqueda web para el Investigador de mercado) |
| `src/demo.mjs` | Respuestas de ejemplo para el modo demo |
| `src/profile.mjs` | Perfil de prueba |
| `web/` | Interfaz (React + React Flow + Motion): chat único con el Contratista, diagrama en vivo de los sub-agentes, panel con entregables y aprobaciones. Sin servidor, corre el modo demo en el navegador |
| `prototipo-estatico.html` | Prototipo estático anterior (referencia) |
