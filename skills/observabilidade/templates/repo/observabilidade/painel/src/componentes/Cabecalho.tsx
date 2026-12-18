import { Button, Flex, Segmented, Select, Space, Tag, Tooltip, Typography } from 'antd';
import { GithubOutlined, LineChartOutlined, MoonOutlined, SunOutlined, DesktopOutlined } from '@ant-design/icons';
import type { Metricas, Semana } from '../tipos';
import { diaMes } from '../formato';
import { useTema, type ModoTema } from '../tema';

interface Props {
  dados: Metricas;
  atual: Semana;
  indice: number;
  onSemana: (i: number) => void;
}

export default function Cabecalho({ dados, atual, indice, onSemana }: Props) {
  const { modo, setModo } = useTema();
  const opcoes = dados.semanas
    .map((s, i) => ({ value: i, label: `Semana de ${diaMes(s.semana)}/${s.semana.slice(0, 4)}` }))
    .reverse();

  return (
    <Flex justify="space-between" align="flex-start" wrap gap={16} style={{ marginBottom: 16 }}>
      <div>
        <Typography.Title level={3} style={{ margin: 0 }}>
          Observabilidade <Tag style={{ fontSize: 13, verticalAlign: 4 }}>{dados.repo}</Tag>
        </Typography.Title>
        <Typography.Text type="secondary">
          {atual.mergeados} PRs mergeados na semana, {atual.mergeadosPeloRobo} pelo robô
        </Typography.Text>
      </div>
      <Space wrap>
        <Select
          aria-label="Semana"
          value={indice}
          options={opcoes}
          onChange={onSemana}
          style={{ minWidth: 190 }}
        />
        <Segmented<ModoTema>
          value={modo}
          onChange={setModo}
          options={[
            { value: 'auto', icon: <Tooltip title="Igual ao sistema"><DesktopOutlined /></Tooltip> },
            { value: 'claro', icon: <Tooltip title="Claro"><SunOutlined /></Tooltip> },
            { value: 'escuro', icon: <Tooltip title="Escuro"><MoonOutlined /></Tooltip> },
          ]}
        />
        <Button icon={<GithubOutlined />} href={`https://github.com/${dados.repo}`} target="_blank" rel="noopener">
          Repositório
        </Button>
        <Tooltip title={dados.grafanaUrl ? 'Saúde do app em produção: erros, latência e logs' : 'Configure grafanaUrl em observabilidade/config.json'}>
          <Button
            type="primary"
            icon={<LineChartOutlined />}
            href={dados.grafanaUrl || undefined}
            target="_blank"
            rel="noopener"
            disabled={!dados.grafanaUrl}
          >
            Abrir Grafana
          </Button>
        </Tooltip>
      </Space>
    </Flex>
  );
}
