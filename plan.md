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

Para la demo, usar un negocio de prueba, como una cafetería.

## Promesa

> Cuéntale al Contratista qué necesita tu negocio. Él elige a los especialistas adecuados, coordina su trabajo y te entrega un resultado listo para revisar y usar.

## Cómo funciona

1. **El usuario plantea una necesidad.**  
   Por ejemplo: “Quiero aumentar las ventas de brownies sin gastar más de $500” o “Necesito saber si mis precios cubren mis costos”.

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

## Ejemplo de uso

La dueña de una cafetería dice:

> “Quiero aumentar las ventas de brownies esta semana. Tengo $500 para invertir y no quiero bajar el precio.”

El Contratista consulta el perfil del negocio y selecciona:

1. **Analista de precios y márgenes**, para identificar costos y límites de oferta.
2. **Planificador de inventario**, para comprobar cuántos brownies puede ofrecer.
3. **Planificador de campañas**, para proponer una campaña compatible con el presupuesto.

Si la dueña pide materiales listos para publicar, el Contratista activa después al **Creador de contenido**. Los demás agentes de Marketing permanecen disponibles o en pausa.

El Contratista integra los resultados en una campaña con presupuesto, oferta, calendario y publicaciones listas para revisar.

## Meta del prototipo para el hackathon

Demostrar que el Contratista puede formar un equipo a la medida, no activar una plantilla fija de todos los agentes.

La demo debe mostrar que:

1. El usuario describe una necesidad de negocio.
2. El Contratista revisa el perfil y selecciona agentes concretos de distintas áreas.
3. Al menos dos agentes producen resultados distintos y verificables.
4. Un especialista adicional puede activarse solo cuando el resultado lo requiere.
5. El Contratista integra los entregables en un plan o material utilizable.
6. Los agentes que no se necesitan quedan disponibles o en pausa.

## Alcance recomendado para tres días

- Crear un perfil de negocio de prueba con etapa, presupuesto, objetivos y datos básicos.
- Implementar al Contratista y un catálogo pequeño de agentes con capacidades y entregables definidos.
- Implementar a fondo cuatro especialistas: Analista de precios y márgenes, Planificador de inventario, Planificador de campañas y Creador de contenido.
- Usar una misión de demostración para una cafetería.
- Mostrar visualmente cómo el Contratista activa especialistas, asigna trabajo, recibe resultados y deja agentes en pausa.
- Generar un entregable integrado, como una campaña lista para revisar con presupuesto y publicaciones.
- Usar datos de prueba y pedir aprobación antes de cualquier acción externa.

Para el hackathon, “contratar” agentes debe significar seleccionar módulos especialistas ya definidos del catálogo. Crear agentes nuevos de manera automática queda fuera del prototipo.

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
- Quince especialistas independientes con instrucciones, contexto y herramientas delimitadas. El Contratista revisa faltantes, pide aclaraciones y solicita confirmación del equipo antes de ejecutar.
- Misiones, resultados individuales, decisiones y revisiones se conservan. Cada misión guarda una copia del perfil utilizado. Se pueden exportar entregables Markdown y una copia de los datos JSON.
- Visualizaciones de costos, ventas históricas, existencias, distribución de gastos, embudo de ventas y cronograma. La falta de datos se presenta explícitamente.
- La IA real requiere ANTHROPIC_API_KEY del servidor. El modo de ejemplo se habilita expresamente y utiliza datos ficticios identificados.
- La mascota aprobada representa al Contratista y la marca del producto. Los especialistas conservan sus colores.

## Validación y trabajo pendiente

- Validar la calidad de resultados y fuentes con una clave real de Anthropic y el modelo seleccionado por el administrador.
- Para uso compartido, implementar cuentas, almacenamiento del servidor y sincronización entre dispositivos.
- Incorporar restauración de copias JSON y trabajos que continúen ejecutándose tras cerrar el navegador.
- Los cambios de inventario se registran manualmente con validación determinista. Las recomendaciones de especialistas requieren revisión del usuario.
