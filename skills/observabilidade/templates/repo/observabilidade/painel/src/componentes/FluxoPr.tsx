import { Card, Col, Row } from 'antd';
import type { Metricas, Semana } from '../tipos';
import { useCores } from '../tema';
import { ColunasSemana, Tendencia } from './Graficos';
import TabelaPrs from './TabelaPrs';
import Titulo from './Titulo';
import Precisa2 from './Precisa2';

interface Props {
  dados: Metricas;
  historico: Semana[];
  atual: Semana;
}

export default function FluxoPr({ dados, historico, atual }: Props) {
  const c = useCores();
  const r = dados.regua;
  const v2 = historico.filter((s) => s.leadTimePorRisco);
  if (!v2.length) return <Precisa2 />;
  return (
    <Row gutter={[12, 12]}>
      <Col xs={24} lg={12}>
        <Card
          size="small"
          title={
            <Titulo ajuda="Se o alto risco demora muito mais que o resto, o gargalo é a revisão humana. Se o baixo risco demora, o robô ou o gate estão lentos.">
              Até o merge, por risco
            </Titulo>
          }
        >
          <Tendencia
            semanas={v2}
            sufixo=" h"
            series={[
              { nome: 'Baixo', valor: (s) => s.leadTimePorRisco?.baixo, cor: c.bom },
              { nome: 'Médio', valor: (s) => s.leadTimePorRisco?.medio, cor: c.atencao },
              { nome: 'Alto', valor: (s) => s.leadTimePorRisco?.alto, cor: c.ruim },
            ]}
          />
        </Card>
      </Col>
      <Col xs={24} lg={12}>
        <Card
          size="small"
          title={
            <Titulo ajuda="Horas até a primeira revisão de outra pessoa (não conta bots nem o autor). Dados de 2026 mostram PRs de IA esperando de 4 a 5 vezes mais por um revisor: é aqui que isso aparece.">
              Até a primeira revisão
            </Titulo>
          }
        >
          <Tendencia
            semanas={v2}
            sufixo=" h"
            limite={r.primeiraRevisaoHorasMax}
            series={[{ nome: 'Primeira revisão', valor: (s) => s.primeiraRevisaoHoras, cor: c.azul }]}
          />
        </Card>
      </Col>
      <Col xs={24} lg={12}>
        <Card
          size="small"
          title={
            <Titulo ajuda={`Linhas mudadas por PR (mediana). PR grande demora mais, é revisado pior e volta mais. PRs de IA costumam ser 2 a 3 vezes maiores. Acima de ${r.prGrandeLinhas ?? 400} linhas conta como grande.`}>
              Tamanho do PR
            </Titulo>
          }
        >
          <Tendencia
            semanas={v2}
            limite={r.prGrandeLinhas ?? 400}
            series={[{ nome: 'Linhas (mediana)', valor: (s) => s.tamanhoMedianoLinhas, cor: c.roxo }]}
          />
        </Card>
      </Col>
      <Col xs={24} lg={12}>
        <Card
          size="small"
          title={<Titulo ajuda="PRs abertos (sem rascunho) e quantos estão parados há mais de 7 dias. PR parado é trabalho que ninguém é dono.">PRs abertos e parados</Titulo>}
        >
          <ColunasSemana
            semanas={v2}
            agrupado
            grupos={[
              { nome: 'Abertos', valor: (s) => s.abertos, cor: c.azul },
              { nome: 'Parados > 7 dias', valor: (s) => s.parados, cor: c.atencao },
            ]}
          />
        </Card>
      </Col>
      <Col span={24}>
        <Card size="small" title={<Titulo ajuda="Todos os PRs mergeados na semana escolhida. Filtre por risco, por quem fez e por quem mergeou.">PRs da semana</Titulo>}>
          {atual.prs ? <TabelaPrs prs={atual.prs} prGrande={r.prGrandeLinhas} /> : <Precisa2 />}
        </Card>
      </Col>
    </Row>
  );
}
