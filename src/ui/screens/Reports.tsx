// «Отчёты»: placeholder until the System bridge brings in the first evening report.
export function ReportsScreen() {
  return (
    <section className="screen is-reports" data-section="reports" id="reports" aria-label="Отчёты">
      <header className="screen-head"><h1 className="holo-title screen-title">Отчёты</h1></header>
      <div className="glass list-card reports-empty">
        <p className="empty">Отчёты появятся после первого вечернего отчёта.</p>
      </div>
    </section>
  );
}
