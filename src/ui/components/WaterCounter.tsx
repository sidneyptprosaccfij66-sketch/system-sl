// Counted habit (water): six cells fill from the bottom; «+» adds a glass, «−» takes one back.
export function WaterCounter({ title = 'Вода', count, target, onStep }: { title?: string; count: number; target: number; onStep: (d: 1 | -1) => void }) {
  return (
    <div className="water raised">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true" className="water-icon">
        <path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z" />
      </svg>
      <span className="water-text">{title}<span className="water-sub"><span className="num">{count}</span> из <span className="num">{target}</span> стаканов</span>
        <span className="water-cells" aria-hidden="true">
          {Array.from({ length: target }, (_, i) => <span key={i}>{i < count && <i />}</span>)}
        </span>
      </span>
      <button type="button" className="water-btn is-minus tap" aria-label={`Убрать стакан, выпито ${count} из ${target}`} disabled={count === 0} onClick={() => onStep(-1)}>−</button>
      <button type="button" className="water-btn tap" aria-label={`Добавить стакан, выпито ${count} из ${target}`} disabled={count >= target} onClick={() => onStep(1)}>+</button>
    </div>
  );
}
