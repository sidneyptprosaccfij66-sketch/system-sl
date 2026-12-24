// «Ещё»: a separate page opened from the profile button of every screen.
export function MoreScreen() {
  return (
    <main className="screen">
      <header className="screen-head"><a className="back-link" href="#/status" aria-label="Назад"><span aria-hidden="true">‹</span> Назад</a><h1>Ещё</h1></header>
      <div className="menu">
        <a className="menu-link panel" href="#/guides"><span>Памятки<span className="hint" style={{ display: 'block' }}>Что делать по шагам: уход, тренировки и другое</span></span><span aria-hidden="true">›</span></a>
        <a className="menu-link panel" href="#/more/bank"><span>Банк<span className="hint" style={{ display: 'block' }}>Повторяющиеся дела и идеи побочек</span></span><span aria-hidden="true">›</span></a>
        <a className="menu-link panel" href="#/more/journal"><span>Журнал<span className="hint" style={{ display: 'block' }}>Начисления по дням</span></span><span aria-hidden="true">›</span></a>
        <a className="menu-link panel" href="#/more/settings"><span>Настройки<span className="hint" style={{ display: 'block' }}>Привычки, ограничения, конец дня, звук</span></span><span aria-hidden="true">›</span></a>
      </div>
    </main>
  );
}
