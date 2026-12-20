// Formato do metricas.json gravado por observabilidade/metricas-fluxo.mjs.
// Campos da versão 2 são opcionais: o painel funciona com o histórico antigo.

export type Risco = 'baixo' | 'medio' | 'alto';

export interface PrFila {
  numero: number;
  titulo: string;
  url: string;
  horas: number;
  motivo: 'risco-alto' | 'precisa-humano';
}

export interface PrSemana {
  numero: number;
  titulo: string;
  url: string;
  autor: string;
  risco: Risco;
  horas: number | null;
  linhas: number;
  ia: boolean;
  robo: boolean;
  correcao: boolean;
  decisao: boolean;
  revertido: boolean;
  custoUsd?: number | null; // custo de IA do PR (bloco da orquestrar-ias)
}

export interface Incidente {
  numero: number;
  titulo: string;
  url: string;
  aberto: boolean;
  // versão 2 (postmortem)
  postmortem?: { numero: number; url: string; revisado: boolean } | null;
}

export type TipoAcao = 'teste-regressao' | 'aprendizado-gate' | 'deteccao' | 'outra';

export interface Postmortem {
  incidentesFechados: number;
  comPostmortem: number;
  semPostmortem: { numero: number; titulo: string; url: string }[];
  acoesAbertas: number;
  acoesAtrasadas: number;
  acoesFechadasSemana: number;
  acoes: { numero: number; titulo: string; url: string; tipo: TipoAcao; dias: number }[];
}

export interface Semana {
  semana: string;
  geradoEm: string;
  mergeados: number;
  mergeadosPeloRobo: number;
  revertPct: number;
  revertidos: number[];
  gateBarrouPct: number;
  prsQueRodaramGate: number;
  leadTimeHoras: number | null;
  esperandoVoce: number;
  filaMaisAntigaHoras: number;
  porRisco: Record<Risco, number>;
  fila: PrFila[];
  incidentes: Incidente[];
  amostragem: { numero: number; url: string; aberta: boolean } | null;
  alertas: string[];
  // versão 2
  leadTimePorRisco?: Record<Risco, number | null>;
  primeiraRevisaoHoras?: number | null;
  tamanhoMedianoLinhas?: number | null;
  prsGrandesPct?: number;
  correcoesPct?: number;
  comDecisaoPct?: number;
  custoIa?: CustoIa | null;
  qualidadeIa?: QualidadeIa | null;
  qualidadeRfc?: QualidadeRfc | null;
  abertos?: number;
  parados?: number;
  ia?: {
    mergeados: number;
    pct: number;
    aceitacaoPct: number | null;
    leadTimeHoras: number | null;
    humanosLeadTimeHoras: number | null;
    revertidos: number;
  };
  mttrIncidenteHoras?: number | null;
  postmortem?: Postmortem;
  prs?: PrSemana[];
}

export interface Regua {
  revertPctMax: number;
  gateBarrouPctMax: number;
  gateBarrouPctMin: number;
  leadTimeHorasMax: number;
  esperandoVoceMax: number;
  prGrandeLinhas?: number;
  primeiraRevisaoHorasMax?: number;
  acaoPostmortemDiasMax?: number;
}

export interface Decisao {
  pasta: string;
  nome: string;
  url: string;
}

export interface Metricas {
  repo: string;
  grafanaUrl: string;
  regua: Regua;
  versao?: number;
  decisoes?: Decisao[];
  semanas: Semana[];
}

// Custo de IA da semana, somado do bloco que a skill orquestrar-ias põe no corpo do PR.
// Em US$, pelo preço da API (na CLI com assinatura é o equivalente).
export type Provedor = 'anthropic' | 'openai' | 'google';

export interface CustoPr {
  numero: number;
  titulo: string;
  url: string;
  aceito: boolean;
  usd: number;
  tokens: number;
  porIa: { provedor: Provedor; modelo: string; usd: number }[];
  tarefas: { id: string; papel: string | null; provedor: Provedor; modelo: string; usd: number }[];
}

export interface CustoIa {
  totalUsd: number;
  aceitosUsd: number;
  descartadosUsd: number;
  prsComCusto: number;
  prsAceitosComCusto: number;
  porPrAceitoUsd: number | null;
  medianaPorPrUsd: number;
  tokens: number;
  chamadas: number;
  semPreco: number;
  porProvedor: Partial<Record<Provedor, number>>;
  porModelo: { provedor: Provedor; modelo: string; usd: number; tokens: number; chamadas: number }[];
  porPapel: { papel: string; usd: number }[];
  prs: CustoPr[];
}

// Placar de qualidade por IA (qualidade.mjs), numa janela de semanas (padrão: 28 dias).
export interface QualidadeIaItem {
  nome: string; // Claude, Codex, Gemini, Copilot...
  mergeados: number;
  descartados: number;
  aceitacaoPct: number | null;
  retrabalho: number;
  retrabalhoPct: number | null;
  revertidos: number;
  pedidosMudancaPorPr: number | null;
  prsRevisados: number;
  achados: { alto: number; medio: number; baixo: number } | null;
  achadosPorPr: number | null;
  gravesPorPr: number | null;
  custoPorAceitoUsd: number | null;
  nota: number | null; // 0 a 100; null quando a amostra é pequena
}

export interface QualidadeIa {
  janelaDias: number;
  ias: QualidadeIaItem[];
}

// Índice de qualidade por RFC/ADR (qualidade.mjs), numa janela maior (padrão: 90 dias).
export interface QualidadeRfcItem {
  id: string; // RFC-3, ADR-7
  titulo: string;
  url: string | null;
  status: string | null;
  prs: number;
  bugs: number;
  incidentes: number;
  mudancasPlano: number;
  previstoDias: number | null;
  realDias: number | null;
  desvioPct: number | null;
  nota: number;
  prsCorrecao: number[];
}

export interface QualidadeRfc {
  janelaDias: number;
  avaliados: number;
  notaMedia: number | null;
  comBug: number;
  comPrazo: number;
  rfcs: QualidadeRfcItem[];
}
