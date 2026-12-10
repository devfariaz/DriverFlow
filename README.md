# DriverFlow — Controle Financeiro para Motoristas de App (PWA)

O **DriverFlow** é um Web App (PWA) gratuito, moderno e mobile-first para motoristas de aplicativo (Uber, 99, Particular) controlarem **receitas por dia/turno/horas/KM** e **gastos por categoria**, com suporte a **dois motoristas** (visão individual ou consolidada do casal).

Funciona em tela cheia como um app nativo tanto no **iPhone (Safari)** quanto no **Android (Chrome)**, sem precisar de loja ou assinatura.

## Funcionalidades

- **Multi-Motorista (Individual + Casal):**
  - Filtre o Dashboard e o Extrato por **Todos**, **Motorista 1** ou **Motorista 2** (nomes personalizáveis na aba *Dados*).
  - Cada celular lembra automaticamente o motorista padrão na hora de lançar.
- **Dashboard Financeiro Completo:**
  - Filtros por **Hoje**, **7 dias**, **Mês** e **Tudo**.
  - **Lucro Líquido**, **Margem (%)**, **Receita Bruta**, **Gastos**, **Ganho por Hora (R$/h)**, **Horas Trabalhadas**, **KM Rodados** e **Lucro por KM (R$/km)**.
  - Gráfico comparativo de **Receita vs. Gastos** por dia e **Gastos por Categoria**.
- **Metas com Barra de Progresso:**
  - Configure **Meta Diária** e **Meta Semanal** (a mensal é calculada automaticamente) e acompanhe o percentual atingido e quanto falta.
- **Cronômetro de Turno Persistente:**
  - Toque em **Iniciar Turno** ao começar a dirigir (continua contando mesmo se fechar o app). Ao tocar em **Encerrar Turno**, o app abre o formulário de receita já com as **horas trabalhadas** e o **período** preenchidos.
- **Reserva Automática de Manutenção:**
  - Defina um percentual do valor bruto (ex.: `10%`) para saber exatamente quanto separar para revisões, óleo, pneus ou IPVA.
- **Relatório Rápido para WhatsApp:**
  - Gere e compartilhe em 1 toque o resumo financeiro do período selecionado direto no WhatsApp.
- **Armazenamento em `dados.json` no GitHub + Offline:**
  - Salva instantaneamente no aparelho (`localStorage`) para uso offline.
  - Sincroniza automaticamente o arquivo `dados.json` dentro do repositório GitHub via **GitHub Contents API** — permitindo que dois celulares compartilhem a mesma base de dados.
  - Também inclui backup/importação manual de JSON.

## Como instalar no celular

- **iPhone (Safari):** abra o link do GitHub Pages → toque em **Compartilhar** → **Adicionar à Tela de Início**.
- **Android (Chrome):** abra o link → toque no menu (**⋮**) → **Instalar aplicativo**.

## Como ativar a sincronização com o `dados.json` no GitHub

1. No GitHub, acesse **Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token**.
2. Em **Repository access**, selecione **Only select repositories** e escolha apenas o repositório do **DriverFlow**.
3. Em **Permissions → Repository permissions → Contents**, marque **Read and write**.
4. Copie o token gerado, abra o **DriverFlow → Dados → Sincronizar com GitHub**, preencha `usuario/repo` (ex.: `devfariaz/uber-financas`) e cole o token.
5. Clique em **Salvar no GitHub** — a partir daí, cada lançamento sincroniza automaticamente.

## Estrutura do Projeto

- `index.html` — Interface mobile-first, abas e formulários.
- `styles.css` — Tema claro e escuro em paleta azul e verde, com ícones SVG.
- `app.js` — Dashboard, cronômetro de turno, multi-motorista, WhatsApp e sincronização GitHub API.
- `dados.json` — Base de dados compartilhada em formato JSON.
- `manifest.json` e `icons/` — Configuração e ícones PWA para iOS e Android.
