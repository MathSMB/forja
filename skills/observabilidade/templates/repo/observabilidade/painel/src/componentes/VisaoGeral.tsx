import { Card, Col, Empty, Row, Table, Tag, Typography } from 'antd';
import type { Metricas, Semana } from '../tipos';
import { horas } from '../formato';
import { useCores } from '../tema';
import { ColunasSemana, Tendencia } from './Graficos';
import Titulo from './Titulo';

interface Props {
  dados: Metricas;
  historico: Semana[];
  atual: Semana;
}

export default function VisaoGeral({ dados, historico, atual }: Props) {
  const c = useCores();
  const r = dados.regua;
  return (
    <Row gutter={[12, 12]}>
      <Col xs={24} lg={12}>
        <Card size="small" title={<Titulo ajuda="Quanto do que entrou teve que voltar.">Taxa de revert</Titulo>}>
          <Tendencia semanas={historico} series={[{ nome: 'Revert', valor: (s) => s.revertPct, cor: c.ruim }]} limite={r.revertPctMax} sufixo="%" />
        </Card>
      </Col>
      <Col xs={24} lg={12}>
        <Card size="small" title={<Titulo ajuda="Demais trava o fluxo; de menos, o gate pode estar frouxo.">Quanto o gate barra</Titulo>}>
          <Tendencia semanas={historico} series={[{ nome: 'Gate barrou', valor: (s) => s.gateBarrouPct, cor: c.azul }]} limite={r.gateBarrouPctMax} sufixo="%" />
        </Card>
      </Col>
      <Col xs={24} lg={12}>
        <Card size="small" title={<Titulo ajuda="Mediana em horas. Mostra se o fluxo está andando.">Tempo do PR aberto até o merge</Titulo>}>
          <Tendencia semanas={historico} series={[{ nome: 'Até o merge', valor: (s) => s.leadTimeHoras, cor: c.azul }]} limite={r.leadTimeHorasMax} sufixo=" h" />
        </Card>
      </Col>
      <Col xs={24} lg={12}>
        <Card size="small" title={<Titulo ajuda="Baixo e médio entram pelo robô; alto, por você.">Merges por risco</Titulo>}>
          <ColunasSemana
            semanas={historico}
            grupos={[
              { nome: 'Baixo', valor: (s) => s.porRisco?.baixo, cor: c.bom },
              { nome: 'Médio', valor: (s) => s.porRisco?.medio, cor: c.atencao },
              { nome: 'Alto', valor: (s) => s.porRisco?.alto, cor: c.ruim },
            ]}
          />
        </Card>
      </Col>
      <Col span={24}>
        <Card
          size="small"
          title={<Titulo ajuda="Alto risco e precisa-humano abertos, do mais antigo para o mais novo.">Fila esperando você</Titulo>}
          extra={<Typography.Text type="secondary">mais antigo: {horas(atual.filaMaisAntigaHoras)}</Typography.Text>}
        >
          {atual.fila?.length ? (
            <Table
              size="small"
              rowKey="numero"
              pagination={false}
              dataSource={atual.fila}
              columns={[
                { title: 'PR', dataIndex: 'numero', width: 80, render: (n, p) => <a href={p.url} target="_blank" rel="noopener">#{n}</a> },
                { title: 'Título', dataIndex: 'titulo', ellipsis: true },
                {
                  title: 'Motivo',
                  dataIndex: 'motivo',
                  width: 150,
                  render: (m: string) => <Tag color={m === 'risco-alto' ? 'red' : 'gold'}>{m}</Tag>,
                },
                {
                  title: 'Aberto há',
                  dataIndex: 'horas',
                  width: 110,
                  align: 'right',
                  sorter: (a, b) => a.horas - b.horas,
                  render: (h: number) => <span style={{ color: h > r.leadTimeHorasMax ? c.ruim : undefined }}>{horas(h)}</span>,
                },
              ]}
            />
          ) : (
            <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Nenhum PR esperando você." />
          )}
        </Card>
      </Col>
    </Row>
  );
}
