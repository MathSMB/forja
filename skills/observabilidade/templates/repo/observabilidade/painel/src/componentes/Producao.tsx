import { Button, Card, Col, Empty, List, Row, Statistic, Tag, Typography } from 'antd';
import { LineChartOutlined } from '@ant-design/icons';
import type { Metricas, Semana } from '../tipos';
import { horas, num } from '../formato';
import { useCores } from '../tema';
import { Tendencia } from './Graficos';
import Titulo from './Titulo';

interface Props {
  dados: Metricas;
  historico: Semana[];
  atual: Semana;
}

export default function Producao({ dados, historico, atual }: Props) {
  const c = useCores();
  const v2 = historico.filter((s) => s.correcoesPct != null);
  const abertos = (atual.incidentes ?? []).filter((i) => i.aberto).length;
  return (
    <Row gutter={[12, 12]}>
      <Col xs={12} md={6}>
        <Card size="small">
          <Statistic title="Incidentes na semana" value={atual.incidentes?.length ?? 0} styles={{ content: { color: abertos ? c.ruim : undefined } }} />
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            {abertos ? `${abertos} ainda aberto(s)` : 'nenhum aberto'}
          </Typography.Text>
        </Card>
      </Col>
      <Col xs={12} md={6}>
        <Card size="small">
          <Statistic
            title={<Titulo ajuda="Mediana entre abrir e fechar os incidentes fechados na semana. É o 'tempo de recuperação' do DORA.">Tempo para resolver</Titulo>}
            value={horas(atual.mttrIncidenteHoras)}
          />
        </Card>
      </Col>
      <Col xs={12} md={6}>
        <Card size="small">
          <Statistic
            title={<Titulo ajuda="PRs de correção (fix:, hotfix, label bug) entre os mergeados. Aproxima a 'taxa de retrabalho', a 5ª métrica do DORA, sem precisar de dados de deploy.">Correções</Titulo>}
            value={atual.correcoesPct ?? '–'}
            formatter={(x) => (typeof x === 'number' ? num(x) : String(x))}
            suffix={atual.correcoesPct != null ? '%' : undefined}
          />
        </Card>
      </Col>
      <Col xs={12} md={6}>
        <Card size="small" style={{ height: '100%' }}>
          <Typography.Text type="secondary">Saúde do app agora</Typography.Text>
          <div style={{ marginTop: 10 }}>
            <Button type="primary" icon={<LineChartOutlined />} href={dados.grafanaUrl || undefined} target="_blank" rel="noopener" disabled={!dados.grafanaUrl} block>
              Abrir Grafana
            </Button>
          </div>
        </Card>
      </Col>
      <Col xs={24} lg={12}>
        <Card size="small" title={<Titulo ajuda="Abertos pelo agente de incidente quando o Grafana alerta.">Incidentes</Titulo>}>
          {atual.incidentes?.length ? (
            <List
              size="small"
              dataSource={atual.incidentes}
              renderItem={(i) => (
                <List.Item extra={<Tag color={i.aberto ? 'red' : 'green'}>{i.aberto ? 'aberto' : 'resolvido'}</Tag>}>
                  <a href={i.url} target="_blank" rel="noopener">#{i.numero}</a>&nbsp;{i.titulo}
                </List.Item>
              )}
            />
          ) : (
            <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Nenhum incidente na semana." />
          )}
          <Typography.Paragraph type="secondary" style={{ marginTop: 12, marginBottom: 0 }}>
            Amostragem da semana:{' '}
            {atual.amostragem ? (
              <>
                <a href={atual.amostragem.url} target="_blank" rel="noopener">#{atual.amostragem.numero}</a>{' '}
                {atual.amostragem.aberta ? 'a revisar' : 'revisada'}
              </>
            ) : (
              '–'
            )}
          </Typography.Paragraph>
        </Card>
      </Col>
      <Col xs={24} lg={12}>
        <Card size="small" title={<Titulo ajuda="Se as correções sobem junto com os PRs de IA, o que entrou rápido está voltando como trabalho.">Correções ao longo do tempo</Titulo>}>
          {v2.length ? (
            <Tendencia
              semanas={v2}
              sufixo="%"
              series={[
                { nome: 'Correções', valor: (s) => s.correcoesPct, cor: c.atencao },
                { nome: 'Revert', valor: (s) => s.revertPct, cor: c.ruim },
              ]}
            />
          ) : (
            <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chega na próxima execução do workflow." />
          )}
        </Card>
      </Col>
    </Row>
  );
}
