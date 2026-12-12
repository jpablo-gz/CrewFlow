import { useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { ToolChip } from "./ui.jsx";

// Fuera del lienzo: no se recorta por el zoom o los bordes del diagrama.
export default function AgentPopover({ anchor, title, task, summary, tools, onClose }) {
  const ref = useRef(null);
  const [position, setPosition] = useState({ left: anchor.x + 14, top: anchor.y + 14 });
  useLayoutEffect(() => {
    const box = ref.current.getBoundingClientRect();
    setPosition({ left: Math.max(12, Math.min(anchor.x + 14, innerWidth - box.width - 12)), top: Math.max(12, Math.min(anchor.y + 14, innerHeight - box.height - 12)) });
    const escape = e => { if (e.key === "Escape") onClose(); };
    const outside = e => { if (!ref.current?.contains(e.target) && !e.target.closest('.react-flow__node')) onClose(); };
    const scroll = e => { if (!ref.current?.contains(e.target)) onClose(); };
    document.addEventListener('keydown', escape);
    document.addEventListener('pointerdown', outside);
    window.addEventListener('scroll', scroll, true);
    window.addEventListener('resize', onClose);
    return () => {
      document.removeEventListener('keydown', escape);
      document.removeEventListener('pointerdown', outside);
      window.removeEventListener('scroll', scroll, true);
      window.removeEventListener('resize', onClose);
    };
  }, [anchor.x, anchor.y, onClose]);
  return createPortal(<aside ref={ref} className="agentPopover" style={position} role="dialog" aria-label={title}>
    <header><strong>{title}</strong><button onClick={onClose} aria-label="Cerrar resumen"><X size={16} /></button></header>
    {task && <p>{task}</p>}
    {summary && summary !== task && <p className="agentOutcome">{summary}</p>}
    {tools?.length > 0 && <p className="toolChips">{tools.map((h, i) => <ToolChip key={i} h={h} />)}</p>}
  </aside>, document.body);
}
