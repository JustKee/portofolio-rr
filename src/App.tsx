import { MotionConfig } from 'motion/react';
import { Route, Routes } from 'react-router-dom';
import { I18nProvider } from './lib/i18n';
import { ThemeProvider } from './lib/theme';
import { AdminGate } from './pages/AdminGate';
import { PublicPortfolio } from './pages/PublicPortfolio';

export default function App() {
  return (
    <ThemeProvider>
      <I18nProvider>
        <MotionConfig reducedMotion="user">
          <Routes>
            <Route path="/" element={<PublicPortfolio />} />
            {/* Verified server-side against ADMIN_PATH; unknown paths render 404. */}
            <Route path="*" element={<AdminGate />} />
          </Routes>
        </MotionConfig>
      </I18nProvider>
    </ThemeProvider>
  );
}
