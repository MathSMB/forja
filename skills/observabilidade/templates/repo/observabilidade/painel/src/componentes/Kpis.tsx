import { Card, Col, Row, Statistic, Typography } from 'antd';
import { ArrowDownOutlined, ArrowUpOutlined, MinusOutlined } from '@ant-design/icons';
import type { ReactNode } from 'react';
import type { Metricas, Semana } from '../tipos';
import { num } from '../formato';
import { useCores } from '../tema';
import { Mini } from './Graficos';
import Titulo from './Titulo';

interface Kpi {
  titulo: string;
  ajuda: ReactNode;
  valor: (s: Semana) => number | null | undefined;
  sufixo?: string;
  regua: string;
  ruim: boolean;
  melhor: 'menor' | 'maior' | null;
}

interface Props {
  dados: Metricas;
  historico: Semana[];
  atual: Semana;
  anterior?: Semana;
}

export default function Kpis({ dados, historico, atual, anterior }: Props) {
  const cores = useCores();
  const r = dados.regua;
  const kpis: Kpi[] = [
    {
      titulo: 'Revert',
      ajuda: 'Quanto do que entrou teve que voltar. É a versão de PR da "taxa de falha de mudança" do DORA. Se subir, o gate está deixando passar coisa ruim.',
      valor: (s) => s.revertPct,
      sufixo: '%',
      regua: `régua: até ${r.revertPctMax}%`,
      ruim: atual.revertPct > r.revertPctMax,
      melhor: 'menor',
    },
    {
      titulo: 'Gate barrou',
      ajuda: 'PRs com ao menos uma execução vermelha do quality gate. Alto demais trava o fluxo; baixo demais pode ser gate frouxo.',
      valor: (s) => s.gateBarrouPct,
      sufixo: '%',
      regua: `régua: ${r.gateBarrouPctMin}% a ${r.gateBarrouPctMax}%`,
      ruim: atual.gateBarrouPct > r.gateBarrouPctMax,
      melhor: null,
    },
    {
      titulo: 'Até o merge',
      ajuda: 'Mediana de horas entre abrir o PR e o merge. É o "lead time" do DORA, medido no PR.',
      valor: (s) => s.leadTimeHoras,
      sufixo: ' h',
      regua: `mediana · régua: até ${r.leadTimeHorasMax} h`,
      ruim: (atual.leadTimeHoras ?? 0) > r.leadTimeHorasMax,
      melhor: 'menor',
    },
    {
      titulo: 'Esperando você',
      ajuda: 'PRs abertos com risco-alto ou precisa-humano. Diz se o gargalo ainda é a sua revisão.',
      valor: (s) => s.esperandoVoce,
      regua: `régua: até ${r.esperandoVoceMax}`,
      ruim: atual.esperandoVoce > r.esperandoVoceMax,
      melhor: 'menor',
    },
    {
      titulo: 'Pelo robô',
      ajuda: 'PRs de risco baixo e médio que o robô do gate mergeou sem você.',
      valor: (s) => s.mergeadosPeloRobo,
      regua: `de ${atual.mergeados} mergeados`,
      ruim: false,
      melhor: 'maior',
    },
    {
      titulo: 'Feitos por IA',
      ajuda: 'PRs mergeados que vieram de agente de IA (ramo claude/, codex/, copilot/..., label ia ou assinatura no corpo). Ajuste em "ia" no config.json.',
      valor: (s) => s.ia?.pct,
      sufixo: '%',
      regua: atual.ia ? `${atual.ia.mergeados} de ${atual.mergeados} mergeados` : 'precisa da versão 2 do script',
      ruim: false,
      melhor: null,
    },
  ];

  return (
    <Row gutter={[12, 12]}>
      {kpis.map((k) => {
        const v = k.valor(atual);
        const a = anterior ? k.valor(anterior) : null;
        const delta = v != null && a != null ? Math.round((v - a) * 10) / 10 : null;
        let corDelta = cores.cinza;
        if (delta && k.melhor) corDelta = (delta < 0) === (k.melhor === 'menor') ? cores.bom : cores.ruim;
        const Seta = !delta ? MinusOutlined : delta > 0 ? ArrowUpOutlined : ArrowDownOutlined;
        return (
          <Col key={k.titulo} xs={12} md={8} xl={4}>
            <Card size="small" styles={{ body: { padding: '12px 14px 6px' } }} style={{ height: '100%' }}>
              <Statistic
                title={<Titulo ajuda={k.ajuda}>{k.titulo}</Titulo>}
                value={v ?? '–'}
                formatter={(x) => (typeof x === 'number' ? num(x) : String(x))}
                suffix={v != null ? k.sufixo : undefined}
                styles={{ content: { color: k.ruim ? cores.ruim : undefined, fontWeight: 650 } }}
              />
              <Typography.Text style={{ fontSize: 12, color: corDelta }}>
                {delta != null && (
                  <>
                    <Seta /> {delta === 0 ? 'igual' : `${num(Math.abs(delta))}${k.sufixo ?? ''}`}{' '}
                  </>
                )}
              </Typography.Text>
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                {k.regua}
              </Typography.Text>
              <Mini semanas={historico} valor={k.valor} cor={k.ruim ? cores.ruim : cores.azul} />
            </Card>
          </Col>
        );
      })}
    </Row>
  );
}
