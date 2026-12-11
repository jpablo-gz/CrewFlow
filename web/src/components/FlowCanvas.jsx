import { AgentIcon } from "./ui.jsx";
import { memo, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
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
  portraitUrl,
  SHORT,
  statusKey,
  STATUS_LABEL,
} from "../lib/agents.js";
import { useGesturesEnabled } from "../lib/motionPreference.js";
import { agentBubble, currentReviews, teamLevels } from "../lib/store.js";

const NODE_W = 136;
const NODE_H = 140;
const COL = NODE_W + 54;
const ROW = NODE_H + 56; // el hueco es para los globos
// En celular el equipo baja por la pantalla, hasta tres por fila.
const V_COL = NODE_W + 10;
const V_ROW = NODE_H + 40;
const PER_ROW = 3;

const narrow = window.matchMedia("(max-width: 720px)");
const useVertical = () =>
  useSyncExternalStore(
    (listener) => {
      narrow.addEventListener("change", listener);
      return () => narrow.removeEventListener("change", listener);
    },
    () => narrow.matches,
  );

// ---------- Nodos ----------
const AgentNode = memo(({ data }) => {
  const k = data.status;
  return (
    <div
      className={`node ${k} ${data.kind || ""} ${data.selected ? "sel" : ""}`}
      style={{ "--c": COLORS[data.id], "--node-delay": `${data.delay || 0}s` }}
    >
      <Handle type="target" position={data.vertical ? Position.Top : Position.Left} />
      {data.bubble && (
        <span key={data.bubble.text} className={`nodeBubble ${data.bubble.tone}`}>
          <span>{data.bubble.text}</span>
        </span>
      )}
      <span className="ring">
        <span className="iconWrap">
          <AgentIcon id={data.id} size={72} working={k === "active"} introduce={data.kind === "extra"} alt="" />
        </span>
        {(k === "error" || k === "interrupted") && <span className="badge err">!</span>}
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
      <Handle type="source" position={data.vertical ? Position.Bottom : Position.Right} />
    </div>
  );
});

// ---------- Aristas ----------
// Lleva el trabajo (o el comentario) de un agente al siguiente, una sola vez.
function Courier({ from, path, onDone }) {
  const ref = useRef(null);
  useEffect(() => {
    const line = document.createElementNS("http://www.w3.org/2000/svg", "path");
    line.setAttribute("d", path);
    const total = line.getTotalLength();
    const frames = Array.from({ length: 17 }, (_, i) => {
      const p = line.getPointAtLength((total * i) / 16);
      return { transform: `translate(${p.x}px, ${p.y}px)`, opacity: i === 0 || i === 16 ? 0 : 1 };
    });
    const trip = ref.current.animate(frames, { duration: 1000, easing: "ease-in-out" });
    trip.onfinish = onDone;
    return () => trip.cancel();
    // Un viaje por montaje: no se reinicia si el diagrama se reacomoda.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <g ref={ref} opacity="0" className="courier" aria-hidden="true">
      <circle r="17" />
      <image href={from === "contratista" ? `${import.meta.env.BASE_URL}crewflow-mascot.webp` : portraitUrl(from)} x="-14" y="-14" width="28" height="28" />
    </g>
  );
}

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
  const [path] = data?.arc ? [data.arc] : getBezierPath({
    sourceX,
    sourceY,
    targetX,
    targetY,
    sourcePosition,
    targetPosition,
    curvature: 0.35,
  });
  const k = data?.state || "idle";
  const moving = useGesturesEnabled();
  const delivered = !!data?.delivered;
  // Una entrega previa a abrir la pantalla no viaja; una revisión sí, al aparecer.
  const before = useRef(delivered && !data.review);
  const [trip, setTrip] = useState(false);
  useEffect(() => {
    if (delivered && !before.current) setTrip(true);
    before.current = delivered;
  }, [delivered]);
  const endTrip = useCallback(() => setTrip(false), []);
  return (
    <>
      <BaseEdge id={id} path={path} className={`edge ${k}`} />
      {trip && moving && <Courier from={data.from} path={path} onDone={endTrip} />}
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
function layout(mission, hasPlan, selected, vertical) {
  const { team, estados, contractor, final, entregables } = mission;
  const delivered = (id) => !!entregables[id] && !entregables[id].error;
  const level = teamLevels(team);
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
      position: { x: 0, y: 0 },
      data: {
        id: "contratista",
        title: "Contratista",
        sub: hubSub,
        status: hubStatus,
        kind: "hub",
        bubble: agentBubble(mission, "contratista"),
        selected: selected === "contratista",
      },
    },
  ];
  const edges = [];

  // Posición: nivel 1 centrado; niveles siguientes en el promedio de sus
  // dependencias (evita que las líneas crucen nodos), separando choques.
  const pos = { contratista: { x: 0, y: 0 } };
  const along = vertical ? "x" : "y";
  const levels = Object.keys(cols)
    .map(Number)
    .sort((a, b) => a - b);
  let row = 1;
  for (const l of levels) {
    const ids = cols[l];
    const want = ids
      .map((id, i) => {
        const deps = (
          team.find((m) => m.agente_id === id)?.depende_de || []
        ).filter((d) => pos[d]);
        return {
          id,
          y:
            l === 1 || !deps.length
              ? (i - (ids.length - 1) / 2) * ROW
              : deps.reduce((a, d) => a + pos[d][along], 0) / deps.length,
        };
      })
      .sort((a, b) => a.y - b.y);
    if (vertical) {
      for (let i = 0; i < want.length; i += PER_ROW, row++) {
        const group = want.slice(i, i + PER_ROW);
        group.forEach((w, j) => {
          pos[w.id] = { x: (j - (group.length - 1) / 2) * V_COL, y: row * V_ROW };
        });
      }
    } else {
      for (let i = 1; i < want.length; i++)
        want[i].y = Math.max(want[i].y, want[i - 1].y + ROW);
      want.forEach((w) => (pos[w.id] = { x: l * COL, y: w.y }));
    }
    want.forEach((w, i) => {
      const id = w.id;
      const k = statusKey(estados[id]);
      const member = team.find((m) => m.agente_id === id);
      nodes.push({
        id,
        type: "agent",
        position: pos[id],
        data: {
          id,
          title: SHORT[id],
          sub: member?.refuerzo
            ? "Refuerzo · " + STATUS_LABEL[k]
            : STATUS_LABEL[k],
          status: k,
          kind: member?.refuerzo ? "extra" : "",
          delay: 0.08 * i,
          bubble: agentBubble(mission, id),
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
          from: src,
          delivered: delivered(src),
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
      ? leaves.reduce((a, m) => a + pos[m.agente_id].y, 0) / leaves.length
      : 0;
    nodes.push({
      id: "resultado",
      type: "agent",
      position: vertical ? { x: 0, y: row * V_ROW } : { x: (maxL + 1) * COL, y: ry },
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
          from: m.agente_id,
          delivered: delivered(m.agente_id),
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
  for (const review of currentReviews(mission)) {
    const a = pos[review.de], b = pos[review.para];
    if (!a || !b) continue;
    // Arco de centro a centro; los nodos tapan los extremos.
    const arc = `M ${a.x} ${a.y} Q ${(a.x + b.x) / 2 + Math.abs(b.y - a.y) * 0.5} ${(a.y + b.y) / 2 + Math.abs(b.x - a.x) * 0.5} ${b.x} ${b.y}`;
    edges.push({
      id: `revision-${review.i}`,
      source: review.de,
      target: review.para,
      type: "flow",
      data: {
        state: review.veredicto === "pide_cambio" ? "review change" : "review ok",
        from: review.de,
        review: true,
        arc,
        delivered: true,
      },
    });
  }
  return {
    nodes: nodes.map((node) => ({
      ...node,
      position: { x: node.position.x - NODE_W / 2, y: node.position.y - NODE_H / 2 },
      data: { ...node.data, vertical },
      width: NODE_W,
      height: NODE_H,
      handles: [
        { type: "target", position: vertical ? Position.Top : Position.Left },
        { type: "source", position: vertical ? Position.Bottom : Position.Right },
      ].map((handle) => ({
        ...handle,
        x: vertical ? NODE_W / 2 - 2 : handle.type === "target" ? -2 : NODE_W - 2,
        y: !vertical ? NODE_H / 2 - 2 : handle.type === "target" ? -2 : NODE_H - 2,
        width: 4,
        height: 4,
      })),
    })),
    edges,
  };
}

// Encuadre calculado a partir del layout conocido (no depende de mediciones del DOM).
function viewportFor(nodes, w, h, vertical) {
  const xs = nodes.map((n) => n.position.x),
    ys = nodes.map((n) => n.position.y);
  const minX = Math.min(...xs),
    maxX = Math.max(...xs) + NODE_W;
  // Deja lugar para los globos, que salen por arriba de cada nodo.
  const minY = Math.min(...ys) - (vertical ? 0 : 48),
    maxY = Math.max(...ys) + NODE_H;
  const pad = 18;
  const zoom = Math.max(
    0.32,
    Math.min(1.15, (w - pad * 2) / (maxX - minX), (h - pad * 2) / (maxY - minY)),
  );
  return { x: w / 2 - ((minX + maxX) / 2) * zoom, y: h / 2 - ((minY + maxY) / 2) * zoom, zoom };
}

function Canvas({
  mission,
  hasPlan,
  selected,
  onSelect,
  onHover,
}) {
  const vertical = useVertical();
  const { nodes, edges } = useMemo(
    () => layout(mission, hasPlan, selected, vertical),
    [mission, hasPlan, selected, vertical],
  );
  const rf = useReactFlow();
  const box = useRef();
  const fitted = useRef(false);
  const latestNodes = useRef(nodes);
  latestNodes.current = nodes;
  const shape = nodes
    .map((n) => `${n.id}@${n.position.x},${n.position.y}`)
    .join();
  const fit = useCallback(() => {
    const el = box.current;
    if (!el?.clientWidth || !el.clientHeight) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    void rf.setViewport(viewportFor(latestNodes.current, el.clientWidth, el.clientHeight, vertical), {
      duration: fitted.current && !reduce ? 800 : 0,
      ease: (t) => 1 - Math.pow(1 - t, 3),
      interpolate: "smooth",
    });
    fitted.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shape, rf, vertical]);
  useEffect(() => {
    fit();
  }, [fit]);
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
      className="flow"
      onFocusCapture={(event) => {
        const node = event.target.closest("[data-id]");
        if (node) onHover?.(node.dataset.id);
      }}
      onBlurCapture={() => onHover?.(null)}
    >
      <ReactFlow
        key={vertical ? "v" : "h"}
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
        // El diagrama siempre cabe completo: la rueda y el dedo mueven la página.
        zoomOnScroll={false}
        zoomOnPinch={false}
        zoomOnDoubleClick={false}
        panOnDrag={false}
        preventScrolling={false}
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
