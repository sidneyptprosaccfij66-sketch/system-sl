// Page background: two soft colour glows behind the glass (blue lower left, cyan upper right).
// The blue one drifts slowly (transform only, 48 s cycle); lite mode and reduced motion keep it still.
export function Background() {
  return (
    <div className="bg-glows" aria-hidden="true">
      <i className="bg-glow is-blue" />
      <i className="bg-glow is-cyan" />
    </div>
  );
}
