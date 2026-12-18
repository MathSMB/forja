import { Column, Line, Tiny } from '@ant-design/plots';
import type { Semana } from '../tipos';
import { diaMes, num } from '../formato';
import { useCores, useTema } from '../tema';

type Valor = (s: Semana) => number | null | undefined;

const base = (escuro: boolean) => ({
  theme: escuro ? 'classicDark' : 'classic',
  autoFit: true,
  style: { background: 'transparent' },
});

interface TendenciaProps {
  semanas: Semana[];
  series: { nome: string; valor: Valor; cor: string }[];
  limite?: number | null;
  sufixo?: string;
  altura?: number;
}

// Linha por semana, com a régua tracejada quando houver.
export function Tendencia({ semanas, series, limite, sufixo = '', altura = 200 }: TendenciaProps) {
  const { escuro } = useTema();
  const cores = useCores();
  const data = semanas.flatMap((s) =>
    series.map((se) => ({ semana: diaMes(s.semana), serie: se.nome, valor: se.valor(s) ?? null })),
  );
  const varias = series.length > 1;
  return (
    <Line
      {...base(escuro)}
      height={altura}
      data={data}
      xField="semana"
      yField="valor"
      colorField="serie"
      scale={{ color: { range: series.map((s) => s.cor) }, y: { nice: true, domainMin: 0 } }}
      shapeField="smooth"
      point={{ shapeField: 'circle', sizeField: 3 }}
      legend={varias ? { color: { position: 'top', layout: { justifyContent: 'flex-start' } } } : false}
      axis={{ y: { labelFormatter: (v: number) => `${num(v)}${sufixo}` }, x: { title: false }, }}
      tooltip={{ items: [{ channel: 'y', valueFormatter: (v: number) => (v == null ? '–' : `${num(v)}${sufixo}`) }] }}
      annotations={
        limite != null
          ? [
              {
                type: 'lineY',
                data: [limite],
                style: { stroke: cores.cinza, lineDash: [5, 4], lineWidth: 1 },
                label: { text: `régua ${num(limite)}${sufixo}`, position: 'right', dy: -8, fill: cores.cinza, fontSize: 11 },
              },
            ]
          : []
      }
    />
  );
}

interface EmpilhadoProps {
  semanas: Semana[];
  grupos: { nome: string; valor: Valor; cor: string }[];
  altura?: number;
  agrupado?: boolean;
  sufixo?: string;
}

// Colunas por semana, empilhadas (ou lado a lado).
export function ColunasSemana({ semanas, grupos, altura = 200, agrupado = false, sufixo = '' }: EmpilhadoProps) {
  const { escuro } = useTema();
  const data = semanas.flatMap((s) => grupos.map((g) => ({ semana: diaMes(s.semana), grupo: g.nome, valor: g.valor(s) ?? 0 })));
  return (
    <Column
      {...base(escuro)}
      height={altura}
      data={data}
      xField="semana"
      yField="valor"
      colorField="grupo"
      stack={!agrupado}
      group={agrupado}
      scale={{ color: { range: grupos.map((g) => g.cor) } }}
      legend={{ color: { position: 'top', layout: { justifyContent: 'flex-start' } } }}
      axis={{ y: { labelFormatter: (v: number) => `${num(v)}${sufixo}` }, x: { title: false } }}
      tooltip={{ items: [{ channel: 'y', valueFormatter: (v: number) => `${num(v)}${sufixo}` }] }}
      style={{ radiusTopLeft: 3, radiusTopRight: 3, maxWidth: 38 }}
    />
  );
}

// Mini tendência dentro dos números do topo.
export function Mini({ semanas, valor, cor }: { semanas: Semana[]; valor: Valor; cor: string }) {
  const { escuro } = useTema();
  const data = semanas.map((s, i) => ({ i, v: valor(s) ?? 0 }));
  if (data.length < 2) return null;
  return (
    <Tiny.Area
      {...base(escuro)}
      height={34}
      data={data}
      xField="i"
      yField="v"
      shapeField="smooth"
      style={{ fill: cor, fillOpacity: 0.16, stroke: cor, lineWidth: 1.5 }}
      tooltip={false}
    />
  );
}
