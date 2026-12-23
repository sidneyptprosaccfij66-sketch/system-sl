import { useState } from 'react';
import { useEngine } from '../../app/store';
import { createSkill, deleteSkill, isUnlocked, passTrial, updateSkill } from '../../game/skills';
import { STATS, type Skill, type StatCode } from '../../game/types';
import { dayMonthShort, plural, relDay } from '../components/format';
import { Field, Sheet, StatPicker } from '../components/controls';
import { StatIcon } from '../fx/statIcons';
import { order } from '../fx/movement';
import { practice } from '../../game/insights';
import { AddButton, Chevron, Head, tickFills, Ticks, useDay } from '../components/parts';

function SkillRow({ skill, unlocked, onEdit }: { skill: Skill; unlocked: boolean; onEdit: () => void }) {
  const { s, engine, day } = useDay();
  const { count, last } = practice(s, skill.id);
  const near = last && relDay(last, day);
  const trained = count > 0 && `${count} ${plural(count, ['занятие', 'занятия', 'занятий'])}${last ? `, последнее ${near === 'Сегодня' || near === 'Вчера' ? near.toLowerCase() : dayMonthShort(last)}` : ''}`;
  const [open, setOpen] = useState(false);
  const [asking, ask] = useState(false);
  const next = skill.levels[skill.currentLevel];
  return (
    <li className={unlocked ? 'n-fold' : 'n-fold is-locked'}>
      <button className="n-fold-head" aria-expanded={open} onClick={() => { setOpen(!open); ask(false); }}>
        <StatIcon stat={skill.stat} size={24} />
        <span className="n-open"><b>{skill.name}</b><span>{!unlocked ? `Откроется при ${skill.stat} ${skill.unlockLevel}` : next ? `Дальше: ${next.title}` : 'Все испытания пройдены'}</span>{trained && <span>{trained}</span>}</span>
        <span className="n-count">{skill.currentLevel}/{skill.levels.length}</span><Chevron />
      </button>
      {unlocked && <Ticks fills={tickFills(skill.currentLevel, skill.levels.length)} />}
      {open && <div className="n-fold-body">
        <ol className="n-trials">
          {skill.levels.map((l, i) => <li key={i} style={order(i)} className={i < skill.currentLevel ? 'is-passed' : unlocked && i === skill.currentLevel ? 'is-next' : undefined}>{l.title}{i < skill.currentLevel && <span className="sr-only">, пройдено</span>}</li>)}
        </ol>
        {asking
          ? <div className="n-actions">
              <button className="btn" onClick={() => { ask(false); void engine.run((s, c) => passTrial(s, c, skill.id)); }}>Да, прошёл</button>
              <button className="btn is-quiet" onClick={() => ask(false)}>Ещё нет</button>
            </div>
          : <div className="n-actions">
              {unlocked && next && <button className="btn" onClick={() => ask(true)}>Испытание пройдено</button>}
              <button className="btn is-quiet" onClick={onEdit}>Изменить</button>
            </div>}
      </div>}
    </li>
  );
}

export function SkillsScreen() {
  const { s } = useDay();
  const [editing, edit] = useState<Skill | 'new' | null>(null);
  const skills = Object.values(s.skills).sort((a, b) => STATS.indexOf(a.stat) - STATS.indexOf(b.stat) || a.unlockLevel - b.unlockLevel);
  const open = skills.filter((k) => isUnlocked(s, k));
  const groups: [string, Skill[]][] = [['Открыты', open], ['Закрыты', skills.filter((k) => !open.includes(k))]];
  return (
    <main className="n-page" aria-label="Навыки">
      <Head over={`Открыто ${open.length} из ${skills.length}`} title="Навыки"><AddButton label="Новый навык" onClick={() => edit('new')} /></Head>
      {skills.length === 0 && <section className="card"><p className="n-dim">Навыков нет. Создай первый — например, стойку на руках.</p></section>}
      {groups.map(([title, list]) => list.length > 0 && <section className="card" key={title}>
        <h2>{title}</h2>
        <ul className="n-rows">{list.map((k) => <SkillRow key={k.id} skill={k} unlocked={open.includes(k)} onEdit={() => edit(k)} />)}</ul>
      </section>)}
      {editing && <SkillEditor skill={editing === 'new' ? undefined : editing} onClose={() => edit(null)} />}
    </main>
  );
}

function SkillEditor({ skill, onClose }: { skill?: Skill; onClose: () => void }) {
  const engine = useEngine();
  const [name, setName] = useState(skill?.name ?? '');
  const [stat, setStat] = useState<StatCode>(skill?.stat ?? 'STR');
  const [unlock, setUnlock] = useState(String(skill?.unlockLevel ?? 1));
  const [levels, setLevels] = useState((skill?.levels ?? []).map((l) => l.title).join('\n'));
  const save = async () => {
    const input = { name, stat, unlockLevel: Number(unlock) || 1, levels: levels.split('\n') };
    if (await engine.run((s, c) => (skill ? updateSkill(s, c, skill.id, input) : createSkill(s, c, input)))) onClose();
  };
  return (
    <Sheet title={skill ? 'Навык' : 'Новый навык'} onClose={onClose}>
      <Field label="Название"><input className="input" value={name} onChange={(e) => setName(e.target.value)} /></Field>
      <StatPicker value={stat} onChange={setStat} />
      <Field label="Уровень характеристики, чтобы открыть"><input className="input" type="number" min={1} value={unlock} onChange={(e) => setUnlock(e.target.value)} /></Field>
      <Field label="Испытания, по одному в строке"><textarea className="textarea" value={levels} onChange={(e) => setLevels(e.target.value)} placeholder={'30 секунд у стены\n5 секунд без опоры'} /></Field>
      <div className="sheet-actions">
        <button className="btn" onClick={() => void save()}>Сохранить</button>
        {skill && <button className="btn is-danger" onClick={async () => { if (await engine.run((s, c) => deleteSkill(s, c, skill.id))) onClose(); }}>Удалить</button>}
        <button className="btn is-quiet" onClick={onClose}>Отмена</button>
      </div>
    </Sheet>
  );
}
