import { Card, Col, Empty, Row, Space, Table, Typography } from 'antd';
import type { QualidadeIaItem, Semana } from '../tipos';
import { num } from '../formato';
import { useCores, useTema } from '../tema';
import { Tendencia } from './Graficos';
import Titulo from './Titulo';
import Nota from './Nota';
import { usd } from './CustoIa';

// Mesmas cores da seção de custo para Claude, Codex e Gemini; as outras IAs pegam as cores do tema.
const COR_NOME: Record<'claro' | 'escuro', Record<string, string>> = {
  claro: { Claude: '#f47230', Codex: '#00b894', Gemini: '#257de0' },
  escuro: { Claude: '#e76624', Codex: '#00a888', Gemini: '#338ced' },
};

const pctTxt = (x: number | null | undefined) => (x == null ? '–' : `${num(x)}%`);

export default function PlacarIa({ historico, atual }: { historico: Semana[]; atual: Semana }) {
  const { escuro } = useTema();
  const c = useCores();
  const extras = [c.roxo, c.cinza, c.atencao];
  const comPlacar = historico.filter((s) => s.qualidadeIa?.ias.length);
  const placar = atual.qualidadeIa;

  if (!comPlacar.length || !placar)
    return (
      <Card size="small" title="Placar de qualidade por IA">
        <Empty
          image={Empty.PRESENTED_IMAGE_SIMPLE}
          description="Ainda não há PRs de IA suficientes na janela. O placar aparece quando houver PRs de IA mergeados ou descartados."
        />
      </Card>
    );

  const nomes = [...new Set(comPlacar.flatMap((s) => s.qualidadeIa!.ias.filter((x) => x.nota != null).map((x) => x.nome)))];
  const corDe = (nome: string, i: number) => COR_NOME[escuro ? 'escuro' : 'claro'][nome] ?? extras[i % extras.length];
  const temAchados = placar.ias.some((x) => x.achados);

  return (
    <Row gutter={[12, 12]}>
      <Col span={24}>
        <Typography.Title level={5} style={{ margin: '12px 0 0' }}>
          <Titulo
            ajuda={`Últimos ${placar.janelaDias} dias. Nota de 0 a 100: 40% aceitação, 40% PRs sem retrabalho e 20% poucos achados graves na revisão cruzada. Sem achados registrados, fica metade aceitação e metade sem retrabalho.`}
          >
            Placar de qualidade por IA
          </Titulo>
        </Typography.Title>
      </Col>
      <Col span={24}>
        <Card size="small">
          <Table<QualidadeIaItem>
            size="small"
            rowKey="nome"
            dataSource={placar.ias}
            pagination={false}
            scroll={{ x: 960 }}
            columns={[
              {
                title: 'IA',
                dataIndex: 'nome',
                width: 120,
                fixed: 'left',
                render: (n: string, _x, i) => (
                  <Space size={6}>
                    <span style={{ width: 9, height: 9, borderRadius: 2, display: 'inline-block', background: corDe(n, i) }} />
                    {n}
                  </Space>
                ),
              },
              { title: 'Nota', dataIndex: 'nota', width: 120, sorter: (a, b) => (a.nota ?? -1) - (b.nota ?? -1), render: (n: number | null) => <Nota valor={n} /> },
              {
                title: <Titulo ajuda="Mergeados e descartados (fechados sem merge) na janela.">PRs</Titulo>,
                width: 150,
                render: (_, x) => `${x.mergeados} aceitos · ${x.descartados} desc.`,
              },
              { title: 'Aceitação', dataIndex: 'aceitacaoPct', width: 96, align: 'right', render: pctTxt },
              {
                title: <Titulo ajuda="PRs da IA que depois ganharam um PR de correção (fix que cita o PR) ou foram revertidos.">Retrabalho</Titulo>,
                dataIndex: 'retrabalhoPct',
                width: 112,
                align: 'right',
                render: (p: number | null, x) => (
                  <span style={{ color: p && p > 20 ? c.ruim : undefined }}>
                    {pctTxt(p)} {x.retrabalho ? <Typography.Text type="secondary">({x.retrabalho})</Typography.Text> : null}
                  </span>
                ),
              },
              { title: 'Revertidos', dataIndex: 'revertidos', width: 92, align: 'right', render: (n: number) => <span style={{ color: n ? c.ruim : undefined }}>{n}</span> },
              {
                title: <Titulo ajuda='Revisões "Request changes" de pessoas, em média por PR mergeado. Alto: a IA entrega e alguém precisa mandar refazer.'>Pedidos de mudança</Titulo>,
                dataIndex: 'pedidosMudancaPorPr',
                width: 120,
                align: 'right',
                render: (x: number | null) => (x == null ? '–' : `${num(x)} por PR`),
              },
              {
                title: (
                  <Titulo ajuda="Achados da revisão cruzada da orquestrar-ias (outra IA revisa o código), por PR revisado. Alto é o que quebra, perde dado ou abre falha de segurança.">
                    Achados na revisão
                  </Titulo>
                ),
                width: 170,
                render: (_, x) =>
                  x.achados ? (
                    <span>
                      {num(x.achadosPorPr)} por PR{' '}
                      <Typography.Text type="secondary">
                        (<span style={{ color: x.achados.alto ? c.ruim : undefined }}>{x.achados.alto} alto</span>, {x.achados.medio} médio)
                      </Typography.Text>
                    </span>
                  ) : (
                    <Typography.Text type="secondary">sem revisão</Typography.Text>
                  ),
              },
              { title: 'US$ por aceito', dataIndex: 'custoPorAceitoUsd', width: 110, align: 'right', render: usd },
            ]}
          />
          {!temAchados && (
            <Typography.Paragraph type="secondary" style={{ margin: '10px 0 0', fontSize: 12.5 }}>
              Os achados da revisão cruzada aparecem quando a orquestrar-ias revisa os PRs e publica o custo com{' '}
              <Typography.Text code>orquestra.mjs custo --publicar</Typography.Text>.
            </Typography.Paragraph>
          )}
        </Card>
      </Col>
      <Col xs={24} lg={14}>
        <Card size="small" title={<Titulo ajuda="Nota de cada IA semana a semana (cada ponto olha os últimos dias da janela).">Nota por IA ao longo do tempo</Titulo>}>
          <Tendencia
            semanas={comPlacar}
            series={nomes.map((n, i) => ({ nome: n, valor: (s) => s.qualidadeIa?.ias.find((x) => x.nome === n)?.nota, cor: corDe(n, i) }))}
          />
        </Card>
      </Col>
      <Col xs={24} lg={10}>
        <Card size="small" title="Como usar o placar">
          <ul style={{ margin: 0, paddingLeft: 18 }}>
            <li>Compare a mesma IA ao longo do tempo antes de comparar IAs: cada uma pega tarefas diferentes.</li>
            <li>Retrabalho alto: mande essa IA revisar mais ou dê a ela tarefas menores.</li>
            <li>Muitos achados graves: troque o modelo daquele papel na orquestrar-ias.</li>
            <li>Nota boa e custo alto: teste um modelo mais barato no mesmo papel.</li>
          </ul>
        </Card>
      </Col>
    </Row>
  );
}
