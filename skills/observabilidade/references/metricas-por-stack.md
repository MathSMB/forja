# Métricas do app por stack

O painel do Grafana e a regra de alerta usam três placeholders. Troque pelo que o app expõe.

| Placeholder | O que é |
| --- | --- |
| `__REQ_TOTAL__` | Contador de requisições HTTP (ou `_count` de um histograma de duração) |
| `__STATUS_LABEL__` | Label com o status HTTP (200, 404, 500...) |
| `__DURACAO_BUCKET__` | Buckets do histograma de duração das requisições, em segundos |

## Node (Express, Fastify, NestJS)

Pacote `prom-client` com `express-prom-bundle` (Express/Nest) ou `fastify-metrics` (Fastify).
Isso é uma dependência nova: peça aprovação. No quality gate, `package.json` é alto risco.

| Placeholder | express-prom-bundle | fastify-metrics |
| --- | --- | --- |
| `__REQ_TOTAL__` | `http_request_duration_seconds_count` | `http_request_duration_seconds_count` |
| `__STATUS_LABEL__` | `status_code` | `status_code` |
| `__DURACAO_BUCKET__` | `http_request_duration_seconds_bucket` | `http_request_duration_seconds_bucket` |
| Caminho | `/metrics` | `/metrics` |

## Java (Spring Boot)

`spring-boot-starter-actuator` + `micrometer-registry-prometheus`, e
`management.endpoints.web.exposure.include=health,prometheus` e
`management.metrics.distribution.percentiles-histogram.http.server.requests=true`.

| Placeholder | Valor |
| --- | --- |
| `__REQ_TOTAL__` | `http_server_requests_seconds_count` |
| `__STATUS_LABEL__` | `status` |
| `__DURACAO_BUCKET__` | `http_server_requests_seconds_bucket` |
| Caminho | `/actuator/prometheus` |

## Python (FastAPI)

`prometheus-fastapi-instrumentator` (`Instrumentator().instrument(app).expose(app)`).

| Placeholder | Valor |
| --- | --- |
| `__REQ_TOTAL__` | `http_requests_total` |
| `__STATUS_LABEL__` | `status` (vem agrupado: `2xx`, `5xx`; troque `=~"5.."` por `="5xx"`) |
| `__DURACAO_BUCKET__` | `http_request_duration_seconds_bucket` |
| Caminho | `/metrics` |

## Logs

O Alloy lê os logs de **containers Docker** da máquina. App rodando fora do Docker (por exemplo
`npm run dev`) não aparece no Loki. Opções: rodar o app num container, ou acrescentar ao
`alloy/config.alloy` um `local.file_match` + `loki.source.file` apontando para o arquivo de log.
O label `app` dos logs é o nome do serviço no docker compose; use o mesmo nome em
`__APP_NOME__` para logs e métricas casarem.

## Produção

O mesmo `stack/` sobe num servidor com Docker (troque o alvo do Prometheus pelo endereço do app).
Alternativa sem servidor: Grafana Cloud (plano gratuito), apontando o Alloy para o Loki e o
Prometheus de lá, e importando `grafana/dashboards/app.json` e `alertas.yml` pela interface.
