import { memo, useCallback, useEffect, useMemo, useRef } from "react";
import {
  ReactFlow,
  ReactFlowProvider,
  Handle,
  Position,
  useReactFlow,
  BaseEdge,
  getBezierPath,
} from "@xyflow/react";
import "@xyflow/react/dist/base.css";
import { Check } from "lucide-react";
import {
  COLORS,
  ICONS,
  SHORT,
  statusKey,
  STATUS_LABEL,
} from "../lib/agents.js";

const COL = 240;
const ROW = 112;
const NODE_H = 64;

// ---------- Nodos ----------
const AgentNode = memo(({ data }) => {
  const Icon = ICONS[data.id];
  const k = data.status;
  return (
    <div
      className={`node ${k} ${data.kind || ""} ${data.selected ? "sel" : ""}`}
      style={{ "--c": COLORS[data.id], "--node-delay": `${data.delay || 0}s` }}
    >
      <Handle type="target" position={Position.Left} />
      <span className="ring">
        <span className="iconWrap">
          {data.id === "contratista" ? (
            <img
              src={`${import.meta.env.BASE_URL}crewflow-mascot.webp`}
              className="contractorNodeImage"
              width="28"
              height="28"
              alt=""
            />
          ) : (
            <Icon size={18} strokeWidth={1.8} />
          )}
        </span>
        {k === "done" && (
          <span className="badge">
            <Check size={10} strokeWidth={3} />
          </span>
        )}
      </span>
      <span className="label">
        <b>{data.title}</b>
        <em>
          <i className="dot" />
          {data.sub}
        </em>
      </span>
      {k === "active" && <span className="shimmer" />}
      <Handle type="source" position={Position.Right} />
    </div>
  );
});

// ---------- Aristas ----------
function FlowEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  data,
}) {
  const [path] = getBezierPath({
    sourceX,
    sourceY,
    targetX,
    targetY,
    sourcePosition,
    targetPosition,
    curvature: 0.35,
  });
  const k = data?.state || "idle";
  return (
    <>
      <BaseEdge id={id} path={path} className={`edge ${k}`} />
      {k === "flowing" && (
        <circle r="3" className="pulse">
          <animateMotion dur="1.6s" repeatCount="indefinite" path={path} />
        </circle>
      )}
    </>
  );
}

const nodeTypes = { agent: AgentNode };
const edgeTypes = { flow: FlowEdge };

// ---------- Layout por niveles de dependencia ----------
function layout(team, estados, contractor, final, hasPlan, selected) {
  const level = {};
  const get = (id, seen = new Set()) => {
    if (level[id] != null) return level[id];
    if (seen.has(id)) return 1;
    seen.add(id);
    const m = team.find((x) => x.agente_id === id);
    const deps = (m?.depende_de || []).filter((d) =>
      team.some((t) => t.agente_id === d),
    );
    return (level[id] = deps.length
      ? 1 + Math.max(...deps.map((d) => get(d, seen)))
      : 1);
  };
  team.forEach((m) => get(m.agente_id));
  const maxL = Math.max(1, ...Object.values(level));
  const cols = {};
  team.forEach((m) => (cols[level[m.agente_id]] ??= []).push(m.agente_id));

  const hubStatus =
    contractor === "listo"
      ? "done"
      : contractor === "interrumpido"
        ? "interrupted"
        : contractor === "esperando"
          ? "waiting"
          : "active";
  const hubSub =
    {
      analizando: "Armando equipo",
      coordinando: "Coordinando",
      integrando: "Integrando",
      listo: "Listo",
      interrumpido: "Interrumpido",
      esperando: "Espera tu respuesta",
    }[contractor] || "";
  const nodes = [
    {
      id: "contratista",
      type: "agent",
      position: { x: 0, y: -NODE_H / 2 },
      data: {
        id: "contratista",
        title: "Contratista",
        sub: hubSub,
        status: hubStatus,
        kind: "hub",
        selected: selected === "contratista",
      },
    },
  ];
  const edges = [];

  // Posición vertical: nivel 1 centrado; niveles siguientes en el promedio de sus
  // dependencias (evita que las líneas crucen nodos), separando choques.
  const yOf = { contratista: 0 };
  const levels = Object.keys(cols)
    .map(Number)
    .sort((a, b) => a - b);
  for (const l of levels) {
    const ids = cols[l];
    const want = ids
      .map((id, i) => {
        const deps = (
          team.find((m) => m.agente_id === id)?.depende_de || []
        ).filter((d) => yOf[d] != null);
        return {
          id,
          y:
            l === 1 || !deps.length
              ? (i - (ids.length - 1) / 2) * ROW
              : deps.reduce((a, d) => a + yOf[d], 0) / deps.length,
        };
      })
      .sort((a, b) => a.y - b.y);
    for (let i = 1; i < want.length; i++)
      want[i].y = Math.max(want[i].y, want[i - 1].y + ROW);
    want.forEach((w) => (yOf[w.id] = w.y));
    want.forEach((w, i) => {
      const id = w.id;
      const k = statusKey(estados[id]);
      const member = team.find((m) => m.agente_id === id);
      nodes.push({
        id,
        type: "agent",
        position: { x: l * COL, y: yOf[id] - NODE_H / 2 },
        data: {
          id,
          title: SHORT[id],
          sub: member?.refuerzo
            ? "Refuerzo · " + STATUS_LABEL[k]
            : STATUS_LABEL[k],
          status: k,
          kind: member?.refuerzo ? "extra" : "",
          delay: 0.08 * i,
          selected: selected === id,
        },
      });
    });
  }

  for (const m of team) {
    const k = statusKey(estados[m.agente_id]);
    const deps = (m.depende_de || []).filter((d) =>
      team.some((t) => t.agente_id === d),
    );
    const sources = deps.length ? deps : ["contratista"];
    for (const src of sources) {
      const sk = src === "contratista" ? "done" : statusKey(estados[src]);
      edges.push({
        id: `${src}-${m.agente_id}`,
        source: src,
        target: m.agente_id,
        type: "flow",
        data: {
          state:
            k === "active"
              ? "flowing"
              : k === "done" && sk === "done"
                ? "done"
                : "idle",
        },
      });
    }
  }

  if (hasPlan) {
    const leaves = team.filter(
      (m) => !team.some((o) => (o.depende_de || []).includes(m.agente_id)),
    );
    const rk = final ? "done" : contractor === "integrando" ? "active" : "idle";
    const ry = leaves.length
      ? leaves.reduce((a, m) => a + yOf[m.agente_id], 0) / leaves.length
      : 0;
    nodes.push({
      id: "resultado",
      type: "agent",
      position: { x: (maxL + 1) * COL, y: ry - NODE_H / 2 },
      data: {
        id: "resultado",
        title: "Propuesta",
        sub: final
          ? "Lista para revisar"
          : contractor === "interrumpido"
            ? "Sin propuesta"
            : contractor === "integrando"
              ? "Integrando"
              : "Pendiente",
        status: rk,
        kind: "result",
        selected: selected === "resultado",
      },
    });
    for (const m of leaves) {
      const k = statusKey(estados[m.agente_id]);
      edges.push({
        id: `${m.agente_id}-resultado`,
        source: m.agente_id,
        target: "resultado",
        type: "flow",
        data: {
          state:
            rk === "active"
              ? "flowing"
              : rk === "done"
                ? "done"
                : k === "done"
                  ? "ready"
                  : "idle",
        },
      });
    }
  }
  return {
    nodes: nodes.map((node) => {
      const width = node.id === "contratista" ? 180 : 196;
      return {
        ...node,
        width,
        height: NODE_H,
        handles: [
          {
            type: "target",
            position: Position.Left,
            x: -2,
            y: NODE_H / 2 - 2,
            width: 4,
            height: 4,
          },
          {
            type: "source",
            position: Position.Right,
            x: width - 2,
            y: NODE_H / 2 - 2,
            width: 4,
            height: 4,
          },
        ],
      };
    }),
    edges,
  };
}

// Encuadre calculado a partir del layout conocido (no depende de mediciones del DOM).
function viewportFor(nodes, w, h) {
  // En móvil conserva etiquetas legibles y sigue la tarea activa.
  if (w < 600) {
    const focus = nodes.find((n) => n.id !== "contratista" && n.data.status === "active") ||
      nodes.find((n) => n.id === "resultado" && n.data.status === "done") || nodes[0];
    const zoom = 0.85;
    return { x: w / 2 - (focus.position.x + focus.width / 2) * zoom,
      y: h / 2 - (focus.position.y + NODE_H / 2) * zoom, zoom };
  }
  const xs = nodes.map((n) => n.position.x),
    ys = nodes.map((n) => n.position.y);
  const minX = Math.min(...xs),
    maxX = Math.max(...xs) + 200;
  const minY = Math.min(...ys),
    maxY = Math.max(...ys) + NODE_H;
  const pad = Math.min(64, w * 0.08, h * 0.08);
  const zoom = Math.max(
    0.32,
    Math.min(1.1, (w - pad * 2) / (maxX - minX), (h - pad * 2) / (maxY - minY)),
  );
  const fits = (maxX - minX) * zoom <= w - pad * 2;
  const x = fits ? w / 2 - ((minX + maxX) / 2) * zoom : pad - minX * zoom;
  return { x, y: h / 2 - ((minY + maxY) / 2) * zoom, zoom };
}

function Canvas({
  team,
  estados,
  contractor,
  final,
  hasPlan,
  selected,
  onSelect,
  onHover,
  drawerOpen,
}) {
  const { nodes, edges } = useMemo(
    () => layout(team, estados, contractor, final, hasPlan, selected),
    [team, estados, contractor, final, hasPlan, selected],
  );
  const rf = useReactFlow();
  const box = useRef();
  const fitted = useRef(false);
  const latestNodes = useRef(nodes);
  latestNodes.current = nodes;
  const activeId = nodes.find((n) => n.id !== "contratista" && n.data.status === "active")?.id ||
    (final ? "resultado" : "contratista");
  const shape = nodes
    .map((n) => `${n.id}@${n.position.x},${n.position.y}`)
    .join();
  const fit = useCallback(() => {
    const el = box.current;
    if (!el?.clientWidth || !el.clientHeight) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    void rf.setViewport(viewportFor(latestNodes.current, el.clientWidth, el.clientHeight), {
      duration: fitted.current && !reduce ? 800 : 0,
      ease: (t) => 1 - Math.pow(1 - t, 3),
      interpolate: "smooth",
    });
    fitted.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shape, rf]);
  useEffect(() => {
    fit();
  }, [fit]);
  useEffect(() => {
    if (box.current?.clientWidth < 600 && !selected) fit();
  }, [activeId, fit, selected]);
  // Reencuadra al terminar el cambio de tamaño sin animar otra vez el diagrama.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let t;
    const ro = new ResizeObserver(() => {
      clearTimeout(t);
      t = setTimeout(fit, 80);
    });
    ro.observe(el);
    return () => {
      ro.disconnect();
      clearTimeout(t);
    };
  }, [fit]);

  return (
    <div
      ref={box}
      className={`flow ${drawerOpen ? "narrow" : ""}`}
      onFocusCapture={(event) => {
        const node = event.target.closest("[data-id]");
        if (node) onHover?.(node.dataset.id);
      }}
      onBlurCapture={() => onHover?.(null)}
    >
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        nodesDraggable={false}
        nodesConnectable={false}
        elementsSelectable={false}
        onInit={fit}
        onNodeClick={(_, n) => onSelect(n.id)}
        onNodeMouseEnter={(_, n) => onHover?.(n.id)}
        onNodeMouseLeave={() => onHover?.(null)}
        onPaneClick={() => onSelect(null)}
        proOptions={{ hideAttribution: true }}
        minZoom={0.32}
        maxZoom={1.6}
      />
    </div>
  );
}

export default function FlowCanvas(props) {
  return (
    <ReactFlowProvider>
      <Canvas {...props} />
    </ReactFlowProvider>
  );
}
