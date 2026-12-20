import { Card, Col, Empty, List, Row, Statistic, Tag } from 'antd';
import type { Metricas, Semana } from '../tipos';
import { num } from '../formato';
import { useCores } from '../tema';
import { Tendencia } from './Graficos';
import Titulo from './Titulo';
import Precisa2 from './Precisa2';
import QualidadeRfc from './QualidadeRfc';

interface Props {
  dados: Metricas;
  historico: Semana[];
  atual: Semana;
}

export default function Decisoes({ dados, historico, atual }: Props) {
  const c = useCores();
  const v2 = historico.filter((s) => s.comDecisaoPct != null);
  if (!v2.length) return <Precisa2 />;
  const altoSemDecisao = (atual.prs ?? []).filter((p) => p.risco === 'alto' && !p.decisao);
  return (
    <Row gutter={[12, 12]}>
      <Col xs={12} md={8}>
        <Card size="small">
          <Statistic
            title={<Titulo ajuda="PRs mergeados que citam um ADR ou RFC (ADR-12, RFC 3 ou link para a pasta de decisões).">PRs com decisão</Titulo>}
            value={atual.comDecisaoPct ?? '–'}
            formatter={(x) => (typeof x === 'number' ? num(x) : String(x))}
            suffix="%"
          />
        </Card>
      </Col>
      <Col xs={12} md={8}>
        <Card size="small">
          <Statistic
            title={<Titulo ajuda="Mudança de alto risco sem ADR/RFC é decisão que ficou só na cabeça de alguém.">Alto risco sem decisão</Titulo>}
            value={altoSemDecisao.length}
            styles={{ content: { color: altoSemDecisao.length ? c.atencao : undefined } }}
          />
        </Card>
      </Col>
      <Col xs={24} md={8}>
        <Card size="small">
          <Statistic title="Decisões registradas" value={dados.decisoes?.length ?? 0} suffix="recentes" />
        </Card>
      </Col>
      <Col span={24}>
        <QualidadeRfc historico={historico} atual={atual} />
      </Col>
      <Col xs={24} lg={12}>
        <Card size="small" title="PRs que citam ADR/RFC">
          <Tendencia semanas={v2} sufixo="%" series={[{ nome: 'Com decisão', valor: (s) => s.comDecisaoPct, cor: c.azul }]} />
        </Card>
      </Col>
      <Col xs={24} lg={12}>
        <Card size="small" title="Decisões recentes">
          {dados.decisoes?.length ? (
            <List
              size="small"
              dataSource={dados.decisoes}
              renderItem={(d) => (
                <List.Item extra={<Tag>{d.pasta}</Tag>}>
                  <a href={d.url} target="_blank" rel="noopener">{d.nome}</a>
                </List.Item>
              )}
            />
          ) : (
            <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Nenhum ADR/RFC achado em docs/adr, docs/rfc ou docs/decisoes." />
          )}
        </Card>
      </Col>
      {altoSemDecisao.length > 0 && (
        <Col span={24}>
          <Card size="small" title="Alto risco sem ADR/RFC nesta semana">
            <List
              size="small"
              dataSource={altoSemDecisao}
              renderItem={(p) => (
                <List.Item>
                  <a href={p.url} target="_blank" rel="noopener">#{p.numero}</a>&nbsp;{p.titulo}
                </List.Item>
              )}
            />
          </Card>
        </Col>
      )}
    </Row>
  );
}
