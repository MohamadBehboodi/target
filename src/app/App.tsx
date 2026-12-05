import { I18nProvider } from './providers/I18nProvider';
import { ThemeProvider } from './providers/ThemeProvider';
import { AppRouter } from './Router';

export function App() {
  return (
    <I18nProvider>
      <ThemeProvider>
        <AppRouter />
      </ThemeProvider>
    </I18nProvider>
  );
}
