// Fondo: manchas de luz verde que derivan lentamente, desenfocadas, más grano sutil.
export default function Background({ intensity = 0.6 }) {
  return (
    <div className="bg" style={{ "--intensity": intensity }} aria-hidden>
      <div className="blob b1" />
      <div className="blob b2" />
      <div className="blob b3" />
      <div className="blob b4" />
      <div className="veil" />
    </div>
  );
}
