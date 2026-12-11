import { useEffect } from "react";
import { AnimatePresence, motion } from "motion/react";
import { X } from "lucide-react";
import { byId, COLORS, ICONS, statusKey, STATUS_LABEL } from "../lib/agents.js";
import { AgentBody, Approvals, ContractorBody, ResultBody } from "./MissionViews.jsx";

const ease = [0.22, 1, 0.36, 1];

export default function Drawer({ id, onClose, state, approvals, onApprove }) {
  useEffect(() => {
    const closeOnEscape = (event) => { if (event.key === "Escape") onClose(); };
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [onClose]);
  const Icon = id ? ICONS[id] : null;
  const agent = id && byId[id];
  const title = id === "contratista" ? "Contratista" : id === "resultado" ? state.final?.titulo || "Propuesta" : agent?.nombre;
  const sub = id === "contratista" ? "Coordinador" : id === "resultado" ? "Resultado integrado" : agent?.area;
  const contractorStatus = { listo: "done", interrumpido: "interrupted" }[state.contractor] || "active";
  const k = id === "resultado" ? (state.final ? "done" : state.contractor === "interrumpido" ? "interrupted" : "waiting") : id === "contratista" ? contractorStatus : statusKey(state.estados[id]);

  return (
    <AnimatePresence>
      {id && (
        <motion.aside
          key={id}
          className="drawer glass"
          aria-label={title}
          initial={{ x: 40, opacity: 0, filter: "blur(8px)" }}
          animate={{ x: 0, opacity: 1, filter: "blur(0px)" }}
          exit={{ x: 40, opacity: 0, filter: "blur(8px)" }}
          transition={{ duration: 0.45, ease }}
        >
          <header>
            <span className={`dIcon ${k}`} style={{ "--c": COLORS[id] }}>{Icon && <Icon size={18} />}</span>
            <div>
              <h3>{title}</h3>
              <span className="dSub">{sub} · <i className={`st ${k}`}>{STATUS_LABEL[k]}</i></span>
            </div>
            <button className="close" onClick={onClose} aria-label="Cerrar"><X size={16} /></button>
          </header>
          <div className="dBody">
            {id === "contratista" ? <ContractorBody state={state} /> : id === "resultado" ? <ResultBody state={state} approvals={approvals} onApprove={onApprove} /> : <AgentBody id={id} state={state} />}
            {id !== "resultado" && id !== "contratista" && state.entregables[id] && (
              <Approvals items={state.entregables[id].decisiones_para_aprobar} approvals={approvals} onApprove={onApprove} prefix={id + "-"} />
            )}
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
