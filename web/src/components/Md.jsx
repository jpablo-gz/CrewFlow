// Markdown mínimo (tablas, listas, citas, títulos, negritas). Sin HTML crudo.
const inline = (t, k = 0) => {
  const out = [];
  const re = /\*\*(.+?)\*\*|\*(?!\s)(.+?)\*|`(.+?)`|\[(.+?)\]\((https?:\/\/[^\s)]+)\)/g;
  let last = 0, m;
  while ((m = re.exec(t))) {
    if (m.index > last) out.push(t.slice(last, m.index));
    if (m[1]) out.push(<strong key={k + "b" + m.index}>{m[1]}</strong>);
    else if (m[2]) out.push(<em key={k + "i" + m.index}>{m[2]}</em>);
    else if (m[3]) out.push(<code key={k + "c" + m.index}>{m[3]}</code>);
    else out.push(<a key={k + "a" + m.index} href={m[5]} target="_blank" rel="noopener noreferrer">{m[4]}</a>);
    last = re.lastIndex;
  }
  if (last < t.length) out.push(t.slice(last));
  return out;
};

export default function Md({ children = "", className = "md" }) {
  const lines = String(children).split("\n");
  const blocks = [];
  let i = 0;
  const take = (test, strip) => { const items = []; while (i < lines.length && test(lines[i])) items.push(strip(lines[i++])); return items; };
  while (i < lines.length) {
    const l = lines[i], k = blocks.length;
    if (/^\s*\|/.test(l)) {
      const rows = take((x) => /^\s*\|/.test(x), (x) => x).filter((r) => !/^\s*\|?\s*:?-{2,}/.test(r));
      if (!rows.length) continue;
      const cells = (r) => r.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
      blocks.push(<table key={k}><thead><tr>{cells(rows[0]).map((c, j) => <th key={j}>{inline(c)}</th>)}</tr></thead><tbody>{rows.slice(1).map((r, ri) => <tr key={ri}>{cells(r).map((c, j) => <td key={j}>{inline(c)}</td>)}</tr>)}</tbody></table>);
    } else if (/^\s*[-*]\s+/.test(l)) {
      blocks.push(<ul key={k}>{take((x) => /^\s*[-*]\s+/.test(x), (x) => x.replace(/^\s*[-*]\s+/, "")).map((t, j) => <li key={j}>{inline(t)}</li>)}</ul>);
    } else if (/^\s*\d+[.)]\s+/.test(l)) {
      blocks.push(<ol key={k}>{take((x) => /^\s*\d+[.)]\s+/.test(x), (x) => x.replace(/^\s*\d+[.)]\s+/, "")).map((t, j) => <li key={j}>{inline(t)}</li>)}</ol>);
    } else if (/^>\s?/.test(l)) {
      const q = take((x) => /^>\s?/.test(x), (x) => x.replace(/^>\s?/, ""));
      blocks.push(<blockquote key={k}>{q.map((t, j) => <p key={j}>{inline(t)}</p>)}</blockquote>);
    } else if (/^#{1,6}\s+/.test(l)) {
      blocks.push(<h4 key={k}>{inline(l.replace(/^#{1,6}\s+/, ""))}</h4>); i++;
    } else {
      if (l.trim()) blocks.push(<p key={k}>{inline(l)}</p>);
      i++;
    }
  }
  return <div className={className}>{blocks}</div>;
}
