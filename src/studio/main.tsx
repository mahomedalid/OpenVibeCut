import { createRoot } from 'react-dom/client';
import { BASE } from './api.ts';
import { App } from './App.tsx';
import { Splash } from './Skeleton.tsx';
import { Home } from './Home.tsx';
import { Setup } from './Setup.tsx';
import '@fontsource-variable/geist';
import '@fontsource-variable/inter';
import { startTheme } from './theme.tsx';
import './studio.css';
import './home.css';
import './editor.css';
import './pages.css';

startTheme();
const root = createRoot(document.getElementById('root')!);
// The homepage server answers /api/projects; a single-project server does not.
if (BASE) root.render(<><App /><Setup /></>);
else {
  root.render(<Splash />);
  void fetch('/api/projects').then((r) => root.render(<>{r.ok ? <Home /> : <App />}<Setup /></>));
}
