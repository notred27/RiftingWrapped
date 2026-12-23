import ReactDOM from 'react-dom/client';
import App from './App.tsx';
// The site's two typefaces, served from our own domain so no visitor's address
// goes to Google Fonts. Only these weights are used; Bricolage Grotesque stops
// at 800, which also covers --weight-black.
import '@fontsource/lato/400.css';
import '@fontsource/lato/400-italic.css';
import '@fontsource/lato/700.css';
import '@fontsource/lato/700-italic.css';
import '@fontsource/lato/900.css';
import '@fontsource/bricolage-grotesque/600.css';
import '@fontsource/bricolage-grotesque/700.css';
import '@fontsource/bricolage-grotesque/800.css';
import './styles/ui.css';

import { BrowserRouter as Router } from 'react-router-dom';
import { HelmetProvider } from 'react-helmet-async';

const root = ReactDOM.createRoot(document.getElementById('root')!);
root.render(
	<HelmetProvider>
		<Router>
			<App />
		</Router>
	</HelmetProvider>
);
