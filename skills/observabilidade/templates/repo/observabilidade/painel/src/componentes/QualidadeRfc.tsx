import { Card, Col, Empty, Row, Statistic, Table, Typography } from 'antd';
import type { QualidadeRfcItem, Semana } from '../tipos';
import { num } from '../formato';
import { useCores } from '../tema';
import { Tendencia } from './Graficos';
import Titulo from './Titulo';
import Nota, { faixaNota } from './Nota';

const diasTxt = (x: number | null) => (x == null ? '–' : `${num(x)} d`);

export default function QualidadeRfc({ historico, atual }: { historico: Semana[]; atual: Semana }) {
  const c = useCores();
  const comIndice = historico.filter((s) => s.qualidadeRfc?.avaliados);
  const q = atual.qualidadeRfc;

  if (!comIndice.length || !q || !q.avaliados)
    return (
      <Card size="small" title="Qualidade dos RFCs e ADRs">
        <Empty
          image={Empty.PRESENTED_IMAGE_SIMPLE}
          description="Nenhum PR mergeado citou um RFC ou ADR na janela. Cite o número no corpo do PR (RFC-0003, ADR-0007) para o índice aparecer."
        />
      </Card>
    );

  const corNota = q.notaMedia == null ? undefined : { boa: c.bom, atencao: c.atencao, ruim: c.ruim, sem: undefined }[faixaNota(q.notaMedia)];

  return (
    <Row gutter={[12, 12]}>
      <Col span={24}>
        <Typography.Title level={5} style={{ margin: '12px 0 0' }}>
          <Titulo
            ajuda={`Últimos ${q.janelaDias} dias. Cada RFC/ADR citado em PR ganha uma nota de 0 a 100, que começa em 100 e perde pontos pelo que aconteceu depois: bug ou revert nos PRs dele, incidente, mudança no plano depois que o trabalho começou e atraso contra o prazo previsto.`}
          >
            Qualidade dos RFCs e ADRs
          </Titulo>
        </Typography.Title>
      </Col>
      <Col xs={12} md={6}>
        <Card size="small">
          <Statistic title="Nota média" value={q.notaMedia ?? '–'} formatter={(x) => (typeof x === 'number' ? num(x, 0) : String(x))} suffix="/ 100" styles={{ content: { color: corNota } }} />
        </Card>
      </Col>
      <Col xs={12} md={6}>
        <Card size="small">
          <Statistic title={<Titulo ajuda="RFCs e ADRs citados por pelo menos um PR mergeado na janela.">Avaliados</Titulo>} value={q.avaliados} />
        </Card>
      </Col>
      <Col xs={12} md={6}>
        <Card size="small">
          <Statistic
            title={<Titulo ajuda="Decisões cujos PRs precisaram de correção ou revert. Sinal de que o RFC deixou algo de fora.">Com bug depois</Titulo>}
            value={q.comBug}
            suffix={`de ${q.avaliados}`}
            styles={{ content: { color: q.comBug ? c.atencao : undefined } }}
          />
        </Card>
      </Col>
      <Col xs={12} md={6}>
        <Card size="small">
          <Statistic
            title={<Titulo ajuda='RFCs com "Prazo previsto" no cabeçalho. Sem ele, não dá para comparar o previsto com o real.'>Com prazo previsto</Titulo>}
            value={q.comPrazo}
            suffix={`de ${q.avaliados}`}
          />
        </Card>
      </Col>
      <Col span={24}>
        <Card size="small" title={<Titulo ajuda="Os piores primeiro: é por eles que vale começar a revisão pós-implementação.">Nota de cada RFC/ADR</Titulo>}>
          <Table<QualidadeRfcItem>
            size="small"
            rowKey="id"
            dataSource={q.rfcs}
            pagination={{ pageSize: 8, hideOnSinglePage: true, showSizeChanger: false }}
            scroll={{ x: 860 }}
            columns={[
              {
                title: 'Decisão',
                dataIndex: 'titulo',
                ellipsis: true,
                render: (t: string, x) => (x.url ? <a href={x.url} target="_blank" rel="noopener">{t}</a> : t),
              },
              { title: 'Status', dataIndex: 'status', width: 110, render: (s: string | null) => s ?? '–' },
              { title: 'Nota', dataIndex: 'nota', width: 120, sorter: (a, b) => a.nota - b.nota, render: (n: number) => <Nota valor={n} /> },
              { title: 'PRs', dataIndex: 'prs', width: 60, align: 'right' },
              {
                title: <Titulo ajuda="PRs de correção (fix, hotfix, label bug) ou reverts que citam a decisão ou um PR dela.">Bugs</Titulo>,
                dataIndex: 'bugs',
                width: 76,
                align: 'right',
                render: (n: number) => <span style={{ color: n ? c.ruim : undefined }}>{n}</span>,
              },
              {
                title: 'Incidentes',
                dataIndex: 'incidentes',
                width: 92,
                align: 'right',
                render: (n: number) => <span style={{ color: n ? c.ruim : undefined }}>{n}</span>,
              },
              {
                title: <Titulo ajuda="Commits no arquivo do RFC/ADR depois que o primeiro PR dele foi aberto: o plano mudou no meio do caminho.">Plano mudou</Titulo>,
                dataIndex: 'mudancasPlano',
                width: 104,
                align: 'right',
                render: (n: number) => (n ? `${n}×` : '–'),
              },
              {
                title: <Titulo ajuda='"Prazo previsto" do RFC contra o tempo entre o primeiro PR aberto e o último mergeado.'>Previsto · real</Titulo>,
                width: 170,
                render: (_, x) => (
                  <span>
                    {diasTxt(x.previstoDias)} · {diasTxt(x.realDias)}
                    {x.desvioPct != null && (
                      <Typography.Text style={{ marginLeft: 6, color: x.desvioPct > 25 ? c.ruim : x.desvioPct > 0 ? c.atencao : c.bom }}>
                        {x.desvioPct > 0 ? '+' : ''}
                        {num(x.desvioPct, 0)}%
                      </Typography.Text>
                    )}
                  </span>
                ),
              },
            ]}
          />
        </Card>
      </Col>
      <Col xs={24} lg={12}>
        <Card size="small" title="Nota média dos RFCs/ADRs">
          <Tendencia semanas={comIndice} series={[{ nome: 'Nota média', valor: (s) => s.qualidadeRfc?.notaMedia, cor: c.azul }]} />
        </Card>
      </Col>
      <Col xs={24} lg={12}>
        <Card size="small" title="Como a nota é calculada">
          <Typography.Paragraph style={{ marginBottom: 8 }}>Começa em 100 e perde:</Typography.Paragraph>
          <ul style={{ margin: 0, paddingLeft: 18 }}>
            <li>10 por bug ou revert nos PRs da decisão;</li>
            <li>25 por incidente ligado a ela;</li>
            <li>5 por mudança no plano depois que o trabalho começou;</li>
            <li>até 20 por atraso (100% acima do previsto tira os 20).</li>
          </ul>
          <Typography.Paragraph type="secondary" style={{ margin: '8px 0 0', fontSize: 12.5 }}>
            Os pesos ficam em config.json, em "qualidade.pesosRfc". É um indicador para achar onde olhar, não uma sentença: leve a
            nota para a revisão pós-implementação da skill rfc.
          </Typography.Paragraph>
        </Card>
      </Col>
    </Row>
  );
}
