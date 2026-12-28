import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/londrina-solid/400.css';
import '@fontsource/alegreya-sans/400.css';
import '@fontsource/alegreya-sans/500.css';
import '@fontsource/alegreya-sans/700.css';
import '@fontsource/alegreya-sans/400-italic.css';
import './style.css';
import { game } from './game';
import { App } from './ui/App';

game.rest(); game.connect();
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
