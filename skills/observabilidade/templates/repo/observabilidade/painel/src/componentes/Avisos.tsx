import { Alert } from 'antd';
import type { Semana } from '../tipos';

export default function Avisos({ atual }: { atual: Semana }) {
  if (!atual.alertas?.length)
    return <Alert style={{ marginBottom: 16 }} type="success" showIcon title="Tudo dentro da régua nesta semana." />;
  return (
    <Alert
      style={{ marginBottom: 16 }}
      type="error"
      showIcon
      title="Fora da régua nesta semana"
      description={
        <ul style={{ margin: 0, paddingLeft: 18 }}>
          {atual.alertas.map((a) => (
            <li key={a}>{a}</li>
          ))}
        </ul>
      }
    />
  );
}
