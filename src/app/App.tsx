import { I18nProvider } from './providers/I18nProvider';
import { ThemeProvider } from './providers/ThemeProvider';
import { ReminderProvider } from './providers/ReminderProvider';
import { AppRouter } from './Router';

export function App() {
  return (
    <I18nProvider>
      <ThemeProvider>
        <ReminderProvider>
          <AppRouter />
        </ReminderProvider>
      </ThemeProvider>
    </I18nProvider>
  );
}
