import { Space, Table, Tag, Tooltip } from 'antd';
import { RobotOutlined, RollbackOutlined, ToolOutlined, FileTextOutlined } from '@ant-design/icons';
import type { PrSemana, Risco } from '../tipos';
import { horas, num, ROTULO_RISCO } from '../formato';

const COR_RISCO: Record<Risco, string> = { baixo: 'green', medio: 'gold', alto: 'red' };

export default function TabelaPrs({ prs, prGrande = 400 }: { prs: PrSemana[]; prGrande?: number }) {
  return (
    <Table<PrSemana>
      size="small"
      rowKey="numero"
      dataSource={prs}
      pagination={{ pageSize: 10, hideOnSinglePage: true, showSizeChanger: false }}
      scroll={{ x: 760 }}
      columns={[
        { title: 'PR', dataIndex: 'numero', width: 76, render: (n, p) => <a href={p.url} target="_blank" rel="noopener">#{n}</a> },
        {
          title: 'Título',
          dataIndex: 'titulo',
          ellipsis: true,
          render: (t: string, p) => (
            <Space size={6}>
              {p.ia && <Tooltip title="Feito por IA"><RobotOutlined /></Tooltip>}
              {p.correcao && <Tooltip title="Correção (fix/hotfix)"><ToolOutlined /></Tooltip>}
              {p.decisao && <Tooltip title="Cita um ADR/RFC"><FileTextOutlined /></Tooltip>}
              {p.revertido && <Tooltip title="Foi revertido"><RollbackOutlined style={{ color: '#c8402f' }} /></Tooltip>}
              <span>{t}</span>
            </Space>
          ),
        },
        {
          title: 'Risco',
          dataIndex: 'risco',
          width: 92,
          filters: (['baixo', 'medio', 'alto'] as Risco[]).map((r) => ({ text: ROTULO_RISCO[r], value: r })),
          onFilter: (v, p) => p.risco === v,
          render: (r: Risco) => <Tag color={COR_RISCO[r]}>{ROTULO_RISCO[r]}</Tag>,
        },
        {
          title: 'Quem',
          key: 'quem',
          width: 110,
          filters: [
            { text: 'IA', value: 'ia' },
            { text: 'Pessoa', value: 'pessoa' },
          ],
          onFilter: (v, p) => (v === 'ia' ? p.ia : !p.ia),
          render: (_, p) => (p.ia ? <Tag color="purple">IA</Tag> : <Tag>Pessoa</Tag>),
        },
        {
          title: 'Merge',
          key: 'merge',
          width: 92,
          filters: [
            { text: 'Robô', value: 'robo' },
            { text: 'Você', value: 'voce' },
          ],
          onFilter: (v, p) => (v === 'robo' ? p.robo : !p.robo),
          render: (_, p) => (p.robo ? 'Robô' : 'Você'),
        },
        {
          title: 'Linhas',
          dataIndex: 'linhas',
          width: 86,
          align: 'right',
          sorter: (a, b) => a.linhas - b.linhas,
          render: (l: number) => <span style={{ color: l > prGrande ? '#c98a00' : undefined }}>{num(l, 0)}</span>,
        },
        {
          title: 'Até o merge',
          dataIndex: 'horas',
          width: 124,
          align: 'right',
          sorter: (a, b) => (a.horas ?? 0) - (b.horas ?? 0),
          render: (h: number | null) => horas(h),
        },
      ]}
    />
  );
}
