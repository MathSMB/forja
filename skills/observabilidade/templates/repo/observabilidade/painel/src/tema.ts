import { createContext, useContext } from 'react';

export type ModoTema = 'auto' | 'claro' | 'escuro';

export const TemaContexto = createContext<{ modo: ModoTema; setModo: (m: ModoTema) => void; escuro: boolean }>({
  modo: 'auto',
  setModo: () => {},
  escuro: false,
});

export const useTema = () => useContext(TemaContexto);

// Cores com sentido: as mesmas em todos os gráficos.
export const CORES = {
  claro: { bom: '#1f8a4c', atencao: '#c98a00', ruim: '#c8402f', azul: '#2f6fde', roxo: '#7b4fd6', cinza: '#9a9a94' },
  escuro: { bom: '#4cbf7f', atencao: '#e3b341', ruim: '#ef7a6a', azul: '#6c9cf0', roxo: '#a98bf0', cinza: '#6a6a64' },
};

export const useCores = () => {
  const { escuro } = useTema();
  return escuro ? CORES.escuro : CORES.claro;
};
