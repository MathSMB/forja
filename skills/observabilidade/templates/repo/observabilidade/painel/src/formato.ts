export const num = (x: number | null | undefined, casas = 1) =>
  x == null ? '–' : Number(x).toLocaleString('pt-BR', { maximumFractionDigits: casas });

export const horas = (h: number | null | undefined) =>
  h == null ? '–' : h >= 48 ? `${num(h / 24)} d` : `${num(h)} h`;

export const diaMes = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

export const dataHora = (iso: string) =>
  new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });

export const ROTULO_RISCO = { baixo: 'Baixo', medio: 'Médio', alto: 'Alto' } as const;
