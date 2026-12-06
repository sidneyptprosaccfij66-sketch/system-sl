import { createRoot } from 'react-dom/client';
import './ui/theme/tokens.css';
import './ui/theme/base.css';
import './ui/theme/glass.css';
import './ui/theme/screens.css';
import { Root } from './ui/shell/Root';
import { applyLite } from './ui/fx/lite';
import { startScrollPause } from './ui/fx/scrollPause';

applyLite();
startScrollPause();
createRoot(document.getElementById('root')!).render(<Root />);
