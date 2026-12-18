import { StrictMode, useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { App as AntApp, ConfigProvider, theme } from 'antd';
import ptBR from 'antd/locale/pt_BR';
import dayjs from 'dayjs';
import 'dayjs/locale/pt-br';
import App from './App';
import { TemaContexto, type ModoTema } from './tema';

dayjs.locale('pt-br');

function Raiz() {
  const [modo, setModo] = useState<ModoTema>(() => (localStorage.getItem('obs-tema') as ModoTema) || 'auto');
  const [sistemaEscuro, setSistemaEscuro] = useState(() => matchMedia('(prefers-color-scheme: dark)').matches);

  useEffect(() => {
    const mq = matchMedia('(prefers-color-scheme: dark)');
    const ouvir = (e: MediaQueryListEvent) => setSistemaEscuro(e.matches);
    mq.addEventListener('change', ouvir);
    return () => mq.removeEventListener('change', ouvir);
  }, []);
  useEffect(() => localStorage.setItem('obs-tema', modo), [modo]);

  const escuro = modo === 'escuro' || (modo === 'auto' && sistemaEscuro);
  useEffect(() => {
    document.body.style.background = escuro ? '#141414' : '#f5f6f8';
    document.body.style.margin = '0';
  }, [escuro]);

  const ctx = useMemo(() => ({ modo, setModo, escuro }), [modo, escuro]);

  return (
    <TemaContexto.Provider value={ctx}>
      <ConfigProvider
        locale={ptBR}
        theme={{
          algorithm: escuro ? theme.darkAlgorithm : theme.defaultAlgorithm,
          token: { colorPrimary: '#2f6fde', borderRadius: 10, fontSize: 14 },
          components: { Card: { headerFontSize: 15 } },
        }}
      >
        <AntApp>
          <App />
        </AntApp>
      </ConfigProvider>
    </TemaContexto.Provider>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Raiz />
  </StrictMode>,
);
