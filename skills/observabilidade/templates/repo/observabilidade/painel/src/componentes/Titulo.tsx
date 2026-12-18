import { Space, Tooltip } from 'antd';
import { InfoCircleOutlined } from '@ant-design/icons';
import type { ReactNode } from 'react';

// Título de cartão com o "por que olhar isso" no ícone de informação.
export default function Titulo({ children, ajuda }: { children: ReactNode; ajuda?: ReactNode }) {
  return (
    <Space size={6}>
      {children}
      {ajuda && (
        <Tooltip title={ajuda} styles={{ root: { maxWidth: 340 } }}>
          <InfoCircleOutlined style={{ opacity: 0.55, fontSize: 13 }} />
        </Tooltip>
      )}
    </Space>
  );
}
