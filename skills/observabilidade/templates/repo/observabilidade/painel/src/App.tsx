import { useEffect, useMemo, useState } from 'react';
import { Alert, Empty, Flex, Layout, Result, Spin, Tabs, Typography } from 'antd';
import {
  ApiOutlined,
  BranchesOutlined,
  DashboardOutlined,
  FileTextOutlined,
  RobotOutlined,
} from '@ant-design/icons';
import type { Metricas } from './tipos';
import Cabecalho from './componentes/Cabecalho';
import Avisos from './componentes/Avisos';
import Kpis from './componentes/Kpis';
import VisaoGeral from './componentes/VisaoGeral';
import FluxoPr from './componentes/FluxoPr';
import IaPainel from './componentes/IaPainel';
import Producao from './componentes/Producao';
import Decisoes from './componentes/Decisoes';

type Estado = { tipo: 'carregando' } | { tipo: 'vazio' } | { tipo: 'ok'; dados: Metricas; exemplo: boolean };

async function carregar(): Promise<Estado> {
  const pedeExemplo = new URLSearchParams(location.search).has('exemplo');
  if (!pedeExemplo) {
    try {
      const r = await fetch('metricas.json', { cache: 'no-store' });
      if (r.ok) {
        const dados = (await r.json()) as Metricas;
        if (dados.semanas?.length) return { tipo: 'ok', dados, exemplo: false };
      }
    } catch {
      /* sem metricas.json ainda */
    }
    if (!import.meta.env.DEV) return { tipo: 'vazio' };
  }
  const { gerarExemplo } = await import('./exemplo');
  return { tipo: 'ok', dados: gerarExemplo(), exemplo: true };
}

export default function App() {
  const [estado, setEstado] = useState<Estado>({ tipo: 'carregando' });
  const [indice, setIndice] = useState<number | null>(null);

  useEffect(() => {
    carregar().then(setEstado);
  }, []);

  const dados = estado.tipo === 'ok' ? estado.dados : null;
  const semanas = dados?.semanas ?? [];
  const i = indice ?? semanas.length - 1;
  const atual = semanas[i];
  const anterior = i > 0 ? semanas[i - 1] : undefined;
  // Os gráficos mostram o histórico até a semana escolhida.
  const historico = useMemo(() => semanas.slice(0, i + 1), [semanas, i]);

  if (estado.tipo === 'carregando')
    return (
      <Flex justify="center" align="center" style={{ minHeight: '100vh' }}>
        <Spin size="large" />
      </Flex>
    );

  if (estado.tipo === 'vazio' || !dados || !atual)
    return (
      <Result
        status="info"
        title="Ainda não há métricas"
        subTitle='Rode o workflow "observabilidade-metricas" na aba Actions do repositório. Para ver o painel com dados de exemplo, abra esta página com ?exemplo no fim do endereço.'
        extra={<a href="?exemplo">Ver com dados de exemplo</a>}
      />
    );

  const itens = [
    { key: 'geral', label: 'Visão geral', icon: <DashboardOutlined />, children: <VisaoGeral dados={dados} historico={historico} atual={atual} /> },
    { key: 'fluxo', label: 'Fluxo de PR', icon: <BranchesOutlined />, children: <FluxoPr dados={dados} historico={historico} atual={atual} /> },
    { key: 'ia', label: 'IA', icon: <RobotOutlined />, children: <IaPainel historico={historico} atual={atual} /> },
    { key: 'producao', label: 'Produção', icon: <ApiOutlined />, children: <Producao dados={dados} historico={historico} atual={atual} /> },
    { key: 'decisoes', label: 'Decisões', icon: <FileTextOutlined />, children: <Decisoes dados={dados} historico={historico} atual={atual} /> },
  ];

  return (
    <Layout style={{ minHeight: '100vh', background: 'transparent' }}>
      <Layout.Content style={{ maxWidth: 1280, width: '100%', margin: '0 auto', padding: '20px 20px 48px' }}>
        <Cabecalho dados={dados} atual={atual} indice={i} onSemana={setIndice} />
        {estado.exemplo && (
          <Alert
            style={{ marginBottom: 12 }}
            type="info"
            showIcon
            title="Dados de exemplo"
            description="Este é o painel com números inventados, só para mostrar como fica. Os dados reais chegam quando o workflow observabilidade-metricas rodar."
          />
        )}
        <Avisos atual={atual} />
        <Kpis dados={dados} historico={historico} atual={atual} anterior={anterior} />
        <Tabs items={itens} size="large" style={{ marginTop: 8 }} destroyOnHidden />
        {semanas.length === 0 && <Empty />}
        <Typography.Paragraph type="secondary" style={{ marginTop: 24, fontSize: 12.5 }}>
          {semanas.length} semana(s) de histórico · dados de metricas.json, gerado toda segunda pelo workflow
          observabilidade-metricas · gerado em {new Date(atual.geradoEm).toLocaleString('pt-BR')}. Este painel só lê:
          quem decide o merge é o quality gate.
        </Typography.Paragraph>
      </Layout.Content>
    </Layout>
  );
}
