import {createRoot} from 'react-dom/client';

import '@bmoor/graph-viz/style.css';
import '@bmoor/modeling-viz/style.css';
import '@bmoor/viz/style.css';

import {App} from './app.tsx';
import './studio.css';

createRoot(document.getElementById('root')).render(<App />);
