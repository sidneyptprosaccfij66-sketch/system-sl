// The difficulty of a task: a letter in a small rounded square.
import type { Rank } from '../../game/types';

export const GateBadge = ({ rank }: { rank: Rank }) => <span className="gate" data-rank={rank} role="img" aria-label={`Сложность ${rank}`}>{rank}</span>;
