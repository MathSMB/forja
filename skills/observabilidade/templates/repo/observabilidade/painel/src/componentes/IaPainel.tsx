import { Card, Col, Row, Statistic, Typography } from 'antd';
import type { Semana } from '../tipos';
import { horas, num } from '../formato';
import { useCores } from '../tema';
import { Tendencia } from './Graficos';
import Titulo from './Titulo';
import Precisa2 from './Precisa2';
import CustoIa from './CustoIa';
import PlacarIa from './PlacarIa';

export default function IaPainel({ historico, atual }: { historico: Semana[]; atual: Semana }) {
  const c = useCores();
  const v2 = historico.filter((s) => s.ia);
  const ia = atual.ia;
  if (!v2.length || !ia) return <Precisa2 />;
  const razao = ia.leadTimeHoras && ia.humanosLeadTimeHoras ? ia.leadTimeHoras / ia.humanosLeadTimeHoras : null;
  return (
    <Row gutter={[12, 12]}>
      <Col xs={12} md={6}>
        <Card size="small">
          <Statistic title="PRs de IA mergeados" value={ia.mergeados} suffix={`de ${atual.mergeados}`} />
        </Card>
      </Col>
      <Col xs={12} md={6}>
        <Card size="small">
          <Statistic
            title={<Titulo ajuda="PRs de IA mergeados / PRs de IA fechados na semana (mergeados ou descartados). Mostra quanto do que a IA abre é aproveitado.">Aceitação</Titulo>}
            value={ia.aceitacaoPct ?? '–'}
            formatter={(x) => (typeof x === 'number' ? num(x) : String(x))}
            suffix={ia.aceitacaoPct != null ? '%' : undefined}
          />
        </Card>
      </Col>
      <Col xs={12} md={6}>
        <Card size="small">
          <Statistic
            title={<Titulo ajuda="Quantas vezes o PR de IA demora mais (ou menos) que o de pessoa até o merge. Acima de 1, a IA está esperando revisão.">IA x pessoa até o merge</Titulo>}
            value={razao ?? '–'}
            formatter={(x) => (typeof x === 'number' ? `${num(x)}×` : String(x))}
            styles={{ content: { color: razao && razao > 1.5 ? c.atencao : undefined } }}
          />
        </Card>
      </Col>
      <Col xs={12} md={6}>
        <Card size="small">
          <Statistic
            title="PRs de IA revertidos"
            value={ia.revertidos}
            styles={{ content: { color: ia.revertidos ? c.ruim : undefined } }}
          />
        </Card>
      </Col>
      <Col xs={24} lg={12}>
        <Card size="small" title={<Titulo ajuda="Parte dos PRs mergeados que veio de agente de IA.">Quanto entra feito por IA</Titulo>}>
          <Tendencia semanas={v2} sufixo="%" series={[{ nome: 'Feitos por IA', valor: (s) => s.ia?.pct, cor: c.roxo }]} />
        </Card>
      </Col>
      <Col xs={24} lg={12}>
        <Card size="small" title={<Titulo ajuda="Deve subir com o tempo, conforme você ajusta prompts, skills e o gate.">Aceitação dos PRs de IA</Titulo>}>
          <Tendencia semanas={v2} sufixo="%" series={[{ nome: 'Aceitação', valor: (s) => s.ia?.aceitacaoPct, cor: c.bom }]} />
        </Card>
      </Col>
      <Col xs={24} lg={12}>
        <Card size="small" title={<Titulo ajuda="Mediana até o merge, separando quem fez o PR.">Até o merge: IA e pessoa</Titulo>}>
          <Tendencia
            semanas={v2}
            sufixo=" h"
            series={[
              { nome: 'IA', valor: (s) => s.ia?.leadTimeHoras, cor: c.roxo },
              { nome: 'Pessoa', valor: (s) => s.ia?.humanosLeadTimeHoras, cor: c.azul },
            ]}
          />
        </Card>
      </Col>
      <Col xs={24} lg={12}>
        <Card size="small" title="Como ler esta aba">
          <Typography.Paragraph style={{ marginBottom: 8 }}>
            Com IA, o código sai mais rápido, mas o tempo vai parar na revisão. Esta semana, o PR de IA levou{' '}
            <b>{horas(ia.leadTimeHoras)}</b> até o merge, contra <b>{horas(ia.humanosLeadTimeHoras)}</b> do PR de pessoa.
          </Typography.Paragraph>
          <ul style={{ margin: 0, paddingLeft: 18 }}>
            <li>Aceitação baixa: a IA está abrindo PR que ninguém quer. Ajuste a tarefa ou a skill.</li>
            <li>IA bem mais lenta que pessoa: PR grande ou sem dono. Peça PRs menores.</li>
            <li>Revert de IA subindo: o gate precisa de um teste a mais nessa área.</li>
          </ul>
        </Card>
      </Col>
      <Col span={24}>
        <PlacarIa historico={historico} atual={atual} />
      </Col>
      <Col span={24}>
        <CustoIa historico={historico} atual={atual} />
      </Col>
    </Row>
  );
}
