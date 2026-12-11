# Plan general del proyecto

## Nombre

**CrewFlow**

## Concepto

CrewFlow es un socio virtual para negocios en etapa inicial o temprana. El usuario le comunica una meta, un problema o una decisión. Un agente principal, el **Contratista**, entiende la necesidad y selecciona especialistas concretos de un catálogo de agentes.

Las áreas —Marketing, Finanzas, Ventas, Operaciones y Estrategia— clasifican a los especialistas. **No son agentes por sí mismas.** Cada área puede contener varios agentes, y el Contratista activa solo los necesarios para la misión actual.

Por ejemplo, dentro de Marketing puede haber un Planificador de campañas y un Creador de contenido. Si el usuario solo quiere decidir qué campaña hacer, el Contratista puede activar al planificador y dejar al creador disponible. Si también pide publicaciones listas, activa al creador cuando haga falta.

El producto debe entregar trabajo utilizable, no limitarse a responder preguntas.

## Problema

Quien inicia un negocio suele tener que resolver tareas de muchas especialidades sin saber exactamente qué experto necesita, cómo ordenar el trabajo o cómo convertir recomendaciones en acciones concretas. Contratar un equipo completo puede ser inaccesible y las herramientas aisladas no coordinan el trabajo entre áreas.

## Usuario inicial

Personas que están iniciando un negocio o administran un negocio pequeño, con poco tiempo y recursos limitados, que necesitan convertir metas e inquietudes en trabajo concreto.


## Promesa

> Cuéntale al Contratista qué necesita tu negocio. Él elige a los especialistas adecuados, coordina su trabajo y te entrega un resultado listo para revisar y usar.

## Cómo funciona

1. **El usuario plantea una necesidad.**  
   Por ejemplo: “Quiero aumentar las ventas sin gastar más de $500” o “Necesito saber si mis precios cubren mis costos”.

2. **El Contratista revisa el contexto del negocio.**  
   Considera su etapa, tipo de negocio, objetivo, presupuesto, recursos y restricciones. Pregunta solo por la información necesaria.

3. **El Contratista selecciona agentes específicos.**  
   Asigna una misión a cada especialista. Puede activar agentes en paralelo si sus tareas son independientes, o esperar un resultado antes de activar al siguiente.

4. **Los especialistas producen entregables.**  
   Cada agente resuelve una parte concreta y devuelve su resultado, los datos usados y cualquier supuesto relevante.

5. **El Contratista integra el trabajo.**  
   Comprueba que los resultados sean compatibles, resuelve dependencias y prepara una propuesta final priorizada.

6. **El usuario revisa y decide.**  
   El usuario puede aprobar, pedir cambios o rechazar la propuesta. Los agentes no publican, compran ni contactan a terceros sin autorización.

## El Contratista

El Contratista es el socio virtual y coordinador. Debe:

- Mantener el perfil y contexto del negocio.
- Interpretar la necesidad y definir el resultado esperado.
- Elegir agentes del catálogo según sus capacidades.
- Asignarles objetivos, información necesaria y criterios de entrega.
- Coordinar dependencias y reunir los entregables.
- Revisar que no haya contradicciones entre resultados.
- Adaptar el nivel de detalle, presupuesto y recomendaciones a la etapa del negocio.
- Mostrar qué agentes participaron y qué produjo cada uno.
- Dejar en pausa a los agentes que no se necesiten para la misión.

## Áreas y catálogo de agentes

Las áreas organizan el catálogo. Los agentes son especialistas con una responsabilidad y un entregable definidos. Cada agente debe tener propósito, capacidades, datos de entrada, herramientas, formato de resultado y límites claros.

### Marketing

- **Planificador de campañas:** define objetivo, audiencia, oferta, canales, presupuesto y calendario.
- **Creador de contenido:** produce publicaciones, anuncios, textos, guiones o piezas listas para revisar.
- **Estratega de marca y audiencia:** define posicionamiento, tono y perfil de cliente.

### Finanzas

- **Analista de precios y márgenes:** calcula costos, contribución por producto y opciones de precio.
- **Planificador de flujo de efectivo:** organiza ingresos, gastos y necesidades de caja.
- **Planificador de presupuesto:** compara alternativas y distribuye un presupuesto limitado.

Los cálculos financieros deben apoyarse en funciones deterministas y datos visibles, no depender solo de texto generado.

### Ventas y clientes

- **Diseñador de ofertas:** propone ofertas y paquetes según los objetivos y límites del negocio.
- **Analista del proceso de venta:** encuentra obstáculos entre el interés del cliente y la compra.
- **Especialista de seguimiento:** prepara respuestas y mensajes para dar continuidad a clientes, sujetos a aprobación.

### Operaciones

- **Planificador de inventario:** revisa existencias, consumo y necesidades de reposición.
- **Planificador de compras:** organiza compras según presupuesto, prioridad y disponibilidad.
- **Diseñador de procesos:** convierte una tarea repetida en un flujo claro y operativo.

### Estrategia e inteligencia de mercado

- **Validador de ideas:** analiza una propuesta y prepara pruebas pequeñas para comprobar su demanda.
- **Investigador de mercado:** busca competidores, tendencias y cambios relevantes; incluye fuentes y fechas.
- **Planificador de prioridades:** compara oportunidades y organiza qué conviene resolver primero.

La investigación externa se activa cuando la misión la necesita. El monitoreo continuo de noticias o mercados puede añadirse después.

## Ciclo de trabajo de un agente

Cada misión asignada a un especialista incluye:

- Objetivo concreto.
- Contexto del negocio relevante para esa tarea.
- Recursos, presupuesto y límites.
- Resultado esperado.
- Datos o fuentes utilizados.
- Dependencias y preguntas pendientes.

Un agente no debe recibir el expediente completo del negocio si solo necesita una parte.

## Estados del equipo

Cada agente puede estar:

- **Disponible:** forma parte del catálogo y puede ser contratado para una misión.
- **Activo:** el Contratista le asignó una tarea en curso.
- **Esperando información o aprobación:** no puede continuar hasta recibir un dato o decisión.
- **Completado:** entregó su resultado para la misión.
- **En pausa:** no tiene trabajo activo, pero conserva el contexto autorizado del negocio.

“Contratar” significa activar a un especialista para una tarea o proyecto. No significa que todos los agentes deban trabajar en todo momento.

## Entregable final de una misión

El Contratista presenta:

- Resultado principal listo para revisar o usar.
- Recomendación y acciones siguientes, en orden de prioridad.
- Entregables de los especialistas participantes.
- Supuestos, datos faltantes y fuentes relevantes.
- Decisiones que requieren aprobación del usuario.
- Estado actual de cada agente de la misión.

La interfaz debe mostrar el trabajo realizado sin exponer razonamientos internos privados de los modelos.

## Flujo principal

La persona configura nombre, sector y etapa y completa los datos pertinentes. Al describir una petición, el Contratista selecciona y ejecuta al equipo automáticamente. Cada especialista produce un resultado separado y el Contratista integra el trabajo para revisión.

## Alcance de la primera versión

- Perfil editable para productos o servicios, con datos opcionales.
- Quince especialistas con herramientas e instrucciones propias.
- Selección automática del equipo y ejecución según dependencias.
- Historial, entregables y decisiones persistentes en el navegador.
- Interfaz con tipografía Inter, formulario compacto y acceso a misiones recientes.
- Integración del proveedor de IA desde el servidor con una clave propia.

## Fuera del alcance inicial

- Crear un agente autónomo nuevo para cada tarea.
- Activar todos los agentes para cada misión.
- Integrar cuentas bancarias, redes sociales, tiendas o sistemas de inventario.
- Publicar contenido, gastar dinero o contactar clientes automáticamente.
- Dar asesoría legal, fiscal o contable certificada.
- Monitorear mercados continuamente.
- Construir especialistas para todas las industrias.

## Criterio de éxito

Una persona sin experiencia técnica puede explicar una necesidad de negocio y ver cómo el Contratista selecciona a los especialistas adecuados, coordina su trabajo y entrega un resultado práctico. La interfaz hace evidente que las áreas son categorías y que los agentes contratados son especialistas específicos que se activan cuando hacen falta.

## Estado de la primera versión funcional

- Perfil vacío con configuración inicial, edición y datos opcionales. Productos o servicios, moneda, clientes, recursos, restricciones y datos numéricos se guardan en el navegador.
- Quince especialistas independientes con instrucciones, contexto y herramientas delimitadas. El Contratista selecciona al equipo y ejecuta la petición sin confirmación intermedia. Los datos faltantes se señalan en el resultado.
- Misiones, resultados individuales, decisiones y revisiones se conservan. Cada misión guarda una copia del perfil utilizado. Se pueden exportar entregables Markdown y una copia de los datos JSON.
- Visualizaciones de costos, ventas históricas, existencias, distribución de gastos, embudo de ventas y cronograma. La falta de datos se presenta explícitamente.
- La ejecución real requiere ANTHROPIC_API_KEY del servidor. Sin clave, el demo genérico permite probar selección automática, dependencias, diagrama y entregable simulado con el perfil actual. La publicación estática incluye el mismo coordinador para probarlo desde sus propios archivos.
- La mascota aprobada representa al Contratista y la marca del producto. Los especialistas conservan sus colores.

## Validación y trabajo pendiente

- Validar la calidad de resultados y fuentes con una clave real de Anthropic y el modelo seleccionado por el administrador.
- Para uso compartido, implementar cuentas, almacenamiento del servidor y sincronización entre dispositivos.
- Incorporar restauración de copias JSON y trabajos que continúen ejecutándose tras cerrar el navegador.
- Los cambios de inventario se registran manualmente con validación determinista. Las recomendaciones de especialistas requieren revisión del usuario.

## Vista de trabajo

La misión muestra el diagrama del proceso. Cada nodo permite consultar su tarea y un resumen mediante cursor, teclado o toque. El resultado integrado aparece debajo al completar la ejecución.

El entregable se muestra directamente, sin paneles de información auxiliar ni repetir la petición o el trabajo de los especialistas. El diagrama conserva la distribución y retícula de la primera versión y anima entradas, transiciones y conexiones activas. La simulación se identifica una vez en la navegación.

La biblioteca Entregables lista solo resultados finales. Su detalle comparte la vista de la misión, en este orden: Petición, Diagrama y Entregable final. El trabajo individual se conserva en el historial y se consulta desde el diagrama.

El formulario comienza con nombre, sector y etapa. Una idea incluye oferta y validación, mientras que las operaciones y los históricos se habilitan según etapa y sector. Las misiones y entregables se filtran por el negocio actual para evitar reutilizar contenido de perfiles anteriores.
