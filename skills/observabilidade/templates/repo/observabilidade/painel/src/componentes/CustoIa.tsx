import { Card, Col, Empty, Row, Space, Statistic, Table, Tag, Typography } from 'antd';
import type { CustoIa as Custo, CustoPr, Provedor, Semana } from '../tipos';
import { num } from '../formato';
import { useCores, useTema } from '../tema';
import { ColunasSemana, Tendencia } from './Graficos';
import Titulo from './Titulo';

// Cor fixa por IA (segue a IA, não a posição). Três primeiros tons da paleta categórica validada.
const COR_IA: Record<'claro' | 'escuro', Record<Provedor, string>> = {
  claro: { google: '#257de0', anthropic: '#f47230', openai: '#00b894' },
  escuro: { google: '#338ced', anthropic: '#e76624', openai: '#00a888' },
};
const NOME_IA: Record<Provedor, string> = { anthropic: 'Claude', openai: 'GPT / Codex', google: 'Gemini' };
const PROVEDORES: Provedor[] = ['anthropic', 'openai', 'google'];

export const usd = (x: number | null | undefined) =>
  x == null ? '–' : `US$ ${x.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: x < 1 ? 3 : 2 })}`;
const tokens = (x: number) => (x >= 1e6 ? `${num(x / 1e6)} mi` : x >= 1e3 ? `${num(x / 1e3, 0)} mil` : String(x));

function TagIa({ provedor }: { provedor: Provedor }) {
  const { escuro } = useTema();
  return (
    <Space size={6}>
      <span style={{ width: 9, height: 9, borderRadius: 2, display: 'inline-block', background: COR_IA[escuro ? 'escuro' : 'claro'][provedor] }} />
      {NOME_IA[provedor] ?? provedor}
    </Space>
  );
}

export default function CustoIa({ historico, atual }: { historico: Semana[]; atual: Semana }) {
  const { escuro } = useTema();
  const c = useCores();
  const cores = COR_IA[escuro ? 'escuro' : 'claro'];
  const comCusto = historico.filter((s) => s.custoIa);
  const custo: Custo | null | undefined = atual.custoIa;

  if (!comCusto.length)
    return (
      <Card size="small" title="Custo de IA">
        <Empty
          image={Empty.PRESENTED_IMAGE_SIMPLE}
          description={
            <span>
              Nenhum PR com custo registrado ainda. Use a skill <b>orquestrar-ias</b> e, antes do merge, rode{' '}
              <Typography.Text code>orquestra.mjs custo --publicar</Typography.Text>: ela põe o gasto de cada IA no corpo do PR, e
              este painel soma por semana.
            </span>
          }
        />
      </Card>
    );

  const pctDescartado = custo && custo.totalUsd ? (100 * custo.descartadosUsd) / custo.totalUsd : null;
  const usados = PROVEDORES.filter((p) => comCusto.some((s) => (s.custoIa?.porProvedor[p] ?? 0) > 0));

  return (
    <Row gutter={[12, 12]}>
      <Col span={24}>
        <Typography.Title level={5} style={{ margin: '12px 0 0' }}>
          <Titulo ajuda="Somado do bloco que a orquestrar-ias põe no corpo de cada PR. O gasto entra na semana em que o PR foi mergeado ou fechado. Valores pelo preço da API: na CLI com assinatura, é o equivalente, não sai do bolso.">
            Custo de IA
          </Titulo>
        </Typography.Title>
      </Col>
      <Col xs={12} md={6}>
        <Card size="small">
          <Statistic title="Gasto na semana" value={usd(custo?.totalUsd)} suffix={custo ? <span style={{ fontSize: 13 }}>{custo.prsComCusto} PRs</span> : undefined} />
        </Card>
      </Col>
      <Col xs={12} md={6}>
        <Card size="small">
          <Statistic
            title={<Titulo ajuda="Tudo o que a IA gastou na semana (inclusive PRs descartados) dividido pelos PRs aceitos. É o preço real de cada entrega.">Custo por PR aceito</Titulo>}
            value={usd(custo?.porPrAceitoUsd)}
            suffix={custo ? <span style={{ fontSize: 13 }}>mediana {usd(custo.medianaPorPrUsd)}</span> : undefined}
          />
        </Card>
      </Col>
      <Col xs={12} md={6}>
        <Card size="small">
          <Statistic
            title={<Titulo ajuda="Gasto em PRs fechados sem merge. Alto: a tarefa estava mal descrita ou a IA errada foi escolhida para ela.">Gasto jogado fora</Titulo>}
            value={usd(custo?.descartadosUsd)}
            suffix={pctDescartado != null ? <span style={{ fontSize: 13 }}>{num(pctDescartado, 0)}% do total</span> : undefined}
            styles={{ content: { color: pctDescartado != null && pctDescartado > 30 ? c.atencao : undefined } }}
          />
        </Card>
      </Col>
      <Col xs={12} md={6}>
        <Card size="small">
          <Statistic title="Tokens" value={custo ? tokens(custo.tokens) : '–'} suffix={custo ? <span style={{ fontSize: 13 }}>{custo.chamadas} chamadas</span> : undefined} />
        </Card>
      </Col>

      <Col xs={24} lg={12}>
        <Card size="small" title={<Titulo ajuda="Em US$, pelo preço da API. Cada cor é uma IA.">Gasto por semana, por IA (US$)</Titulo>}>
          <ColunasSemana
            semanas={comCusto}
            grupos={usados.map((p) => ({ nome: NOME_IA[p], valor: (s) => s.custoIa?.porProvedor[p] ?? 0, cor: cores[p] }))}
          />
        </Card>
      </Col>
      <Col xs={24} lg={12}>
        <Card size="small" title={<Titulo ajuda="Deve cair com o tempo: modelo menor para o que é simples, tarefas mais claras, menos PR descartado.">Custo por PR aceito (US$)</Titulo>}>
          <Tendencia semanas={comCusto} series={[{ nome: 'US$ por PR aceito', valor: (s) => s.custoIa?.porPrAceitoUsd, cor: c.azul }]} />
        </Card>
      </Col>

      {custo && (
        <>
          <Col xs={24} lg={10}>
            <Card size="small" title="Por modelo nesta semana">
              <Table
                size="small"
                rowKey={(m) => `${m.provedor}|${m.modelo}`}
                dataSource={custo.porModelo}
                pagination={false}
                columns={[
                  { title: 'IA', dataIndex: 'provedor', width: 120, render: (p: Provedor) => <TagIa provedor={p} /> },
                  { title: 'Modelo', dataIndex: 'modelo', ellipsis: true, render: (m: string) => <Typography.Text code>{m}</Typography.Text> },
                  { title: 'Tokens', dataIndex: 'tokens', width: 80, align: 'right', render: tokens },
                  { title: 'Custo', dataIndex: 'usd', width: 96, align: 'right', render: usd },
                ]}
              />
              {custo.porPapel.length > 0 && (
                <Typography.Paragraph type="secondary" style={{ margin: '10px 0 0', fontSize: 12.5 }}>
                  Por papel: {custo.porPapel.map((p) => `${p.papel} ${usd(p.usd)}`).join(' · ')}
                </Typography.Paragraph>
              )}
              {custo.semPreco > 0 && (
                <Typography.Paragraph type="warning" style={{ margin: '6px 0 0', fontSize: 12.5 }}>
                  {custo.semPreco} chamada(s) de modelo sem preço na tabela ficaram fora do total.
                </Typography.Paragraph>
              )}
            </Card>
          </Col>
          <Col xs={24} lg={14}>
            <Card size="small" title={<Titulo ajuda="Abra a linha para ver cada tarefa: quem fez, com qual modelo e quanto custou.">PRs que mais gastaram</Titulo>}>
              <Table<CustoPr>
                size="small"
                rowKey="numero"
                dataSource={custo.prs}
                pagination={{ pageSize: 8, hideOnSinglePage: true, showSizeChanger: false }}
                scroll={{ x: 520 }}
                expandable={{
                  rowExpandable: (p) => p.tarefas.length > 0,
                  expandedRowRender: (p) => (
                    <Table
                      size="small"
                      rowKey="id"
                      dataSource={p.tarefas}
                      pagination={false}
                      columns={[
                        { title: 'Tarefa', dataIndex: 'id', ellipsis: true },
                        { title: 'Papel', dataIndex: 'papel', width: 150, render: (x: string | null) => x ?? '–' },
                        { title: 'IA', dataIndex: 'provedor', width: 120, render: (x: Provedor) => <TagIa provedor={x} /> },
                        { title: 'Modelo', dataIndex: 'modelo', width: 170, ellipsis: true },
                        { title: 'Custo', dataIndex: 'usd', width: 90, align: 'right', render: usd },
                      ]}
                    />
                  ),
                }}
                columns={[
                  { title: 'PR', dataIndex: 'numero', width: 70, render: (n: number, p) => <a href={p.url} target="_blank" rel="noopener">#{n}</a> },
                  { title: 'Título', dataIndex: 'titulo', ellipsis: true },
                  {
                    title: 'Situação',
                    dataIndex: 'aceito',
                    width: 104,
                    filters: [
                      { text: 'Aceito', value: true },
                      { text: 'Descartado', value: false },
                    ],
                    onFilter: (v, p) => p.aceito === v,
                    render: (a: boolean) => (a ? <Tag color="green">Aceito</Tag> : <Tag>Descartado</Tag>),
                  },
                  { title: 'Custo', dataIndex: 'usd', width: 96, align: 'right', sorter: (a, b) => a.usd - b.usd, render: usd },
                ]}
              />
            </Card>
          </Col>
        </>
      )}
    </Row>
  );
}
