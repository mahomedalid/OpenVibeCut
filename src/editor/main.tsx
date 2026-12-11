import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import { api } from './headless.ts';
import './styles.css';

if (new URLSearchParams(location.search).has('headless')) window.openvibecut = api;
else createRoot(document.getElementById('root')!).render(<App />);
