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
