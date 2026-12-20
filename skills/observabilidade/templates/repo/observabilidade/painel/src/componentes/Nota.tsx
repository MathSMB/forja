import { Tag, Tooltip } from 'antd';

// Nota de 0 a 100 dos índices de qualidade. 80 ou mais: boa; 60 a 79: atenção; abaixo de 60: ruim.
export const faixaNota = (n: number | null | undefined) =>
  n == null ? 'sem' : n >= 80 ? 'boa' : n >= 60 ? 'atencao' : 'ruim';

const COR = { boa: 'green', atencao: 'gold', ruim: 'red', sem: 'default' } as const;
const ROTULO = { boa: 'boa', atencao: 'atenção', ruim: 'ruim', sem: '' } as const;

export default function Nota({ valor, semAmostra = 'amostra pequena' }: { valor: number | null | undefined; semAmostra?: string }) {
  const f = faixaNota(valor);
  if (valor == null)
    return (
      <Tooltip title="Poucos PRs na janela para dar nota com segurança.">
        <Tag>{semAmostra}</Tag>
      </Tooltip>
    );
  return (
    <Tag color={COR[f]} style={{ fontVariantNumeric: 'tabular-nums', minWidth: 72, textAlign: 'center' }}>
      <b>{valor}</b> · {ROTULO[f]}
    </Tag>
  );
}
