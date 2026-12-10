# DriverFlow — Controle Financeiro Uber (PWA)

Web App gratuito e mobile-first para motoristas de aplicativo controlarem **receitas por dia/turno/horas trabalhadas** e **gastos por categoria**, com dashboard de **Receita vs. Gastos**, **Lucro Líquido** e **Ganho por Hora (R$/h)**.

## Funcionalidades

- **Dashboard Financeiro:** filtros por `Hoje`, `7 dias`, `Mês` e `Tudo`, exibindo Lucro Líquido, Margem (%), Ganho/Hora, Receita Bruta, Gastos, gráfico comparativo por dia e gastos por categoria.
- **Lançamento Rápido:** cadastro de receitas (data, valor, horas trabalhadas, turno, plataforma, corridas) e gastos (combustível, manutenção, alimentação, lavagem, aluguel, etc.).
- **Armazenamento em `dados.json` no GitHub:**
  - Salva instantaneamente no aparelho (`localStorage`) para funcionar offline.
  - Sincroniza automaticamente com o arquivo `dados.json` do seu repositório GitHub usando a **GitHub Contents API** (basta configurar um token Fine-grained com permissão `Contents: Read and write` apenas para este repositório).
  - Também permite baixar e importar o `dados.json` manualmente.

## Como instalar no iPhone

1. Publique o repositório no **GitHub Pages** (`Settings → Pages → Branch: main / root`).
2. Abra o link no **Safari** do iPhone → **Compartilhar → Adicionar à Tela de Início**.
