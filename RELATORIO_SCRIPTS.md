# Relatório de scripts do FMZap

**Escopo:** arquivos de código e automação do projeto `FMZap/`, excluindo dependências em `node_modules`, metadados Git e dados de sessão/autenticação gerados pelo WhatsApp. Foram encontrados **28 scripts**.

## Monitoramento e checkpoints

| Arquivo | Função identificada |
|---|---|
| `PM2/AE/checkpoint_AE.cjs` | Abre o Grafana da Agência Estado com Puppeteer, captura o dashboard de monitoramento e solicita o envio do checkpoint pela API local de WhatsApp. Inclui verificação de horário. |
| `PM2/AE/grafana_bot.cjs` | Monitora alertas do Grafana da Agência Estado, mantém estado para evitar repetição e encaminha alertas novos pela API de WhatsApp. |
| `PM2/Checkpoint_LIBBS/checkpoint_LIBBS.js` | Acessa o Zabbix da LIBBS com Puppeteer e gera uma captura de tela do dashboard de checkpoint. |
| `PM2/Checkpoint_Copastur/checkpoint_copastur.js` | Acessa o Wazuh da Copastur, abre o Threat Hunter, captura a tela e envia a imagem pelo WhatsApp e Telegram; em caso de falha, tenta notificar o grupo de controle. |
| `PM2/Checkpoint_MLGomes/checkpoint_MLGomes.cjs` | Acessa o Zabbix da MLGomes, captura o dashboard e envia a imagem e avisos pelos canais configurados no projeto. |
| `PM2/Checkpoint_Nippokar/checkpoint_Nippokar.cjs` | Rotina de checkpoint do Zabbix da Nippokar, com captura de tela e envio de notificações. |
| `PM2/Checkpoint_REAL/checkpoint_REAL.cjs` | Rotina de checkpoint do Zabbix da REAL, com captura de tela e envio de notificações. |
| `PM2/Checkpoint_UP/checkpoint_UP.cjs` | Rotina de checkpoint do Zabbix da UP Brasil, com captura de tela e envio por WhatsApp e Telegram. |
| `PM2/Checkpoint_UP/checkpoint_UP_DB.cjs` | Rotina de checkpoint do dashboard de banco de dados da UP, com captura de tela e envio por WhatsApp e Telegram. |

## Leitura e envio de alertas do Zabbix

Os scripts desta seção autenticam no Zabbix, coletam eventos e notificam os destinatários configurados. A maioria usa cache/estado local para controlar duplicatas e normalizações.

| Arquivo | Função identificada |
|---|---|
| `PM2/Checkpoint_Belenus/checkalert_Belenus_Comercial.cjs` | Verifica alertas do Zabbix da Belenus no fluxo comercial e encaminha notificações. |
| `PM2/Checkpoint_Belenus/checkalert_Belenus_Noturno.cjs` | Variante de monitoramento de alertas da Belenus para o período noturno. |
| `PM2/Checkpoint_Belenus/checkpoint_Belenus_Wazuh.js` | Usa `WAZUH_BELENUS_URL` como endereço completo do Threat Hunter, acessa o login e a página inicial pela mesma origem, captura a tela e envia somente por WhatsApp ao destino separado `WHATSAPP_GRUPO_BELENUS_WAZUH`. |
| `PM2/Checkpoint_MLGomes/checkalert_MLGomes.cjs` | Monitora alertas do Zabbix da MLGomes, evita reenvios e encaminha alertas e normalizações. |
| `PM2/Checkpoint_MLGomes/checkalert_MLGomes_debug.cjs` | Variante de depuração do monitor de alertas da MLGomes. |
| `PM2/Checkpoint_Nippokar/checkalert_Nippokar.cjs` | Monitora alertas do Zabbix da Nippokar e encaminha notificações com controle de duplicatas. |
| `PM2/Checkpoint_REAL/checkalert_REAL.cjs` | Monitora alertas do Zabbix da REAL e encaminha notificações com controle de duplicatas. |
| `PM2/Checkpoint_UP/checkalert_UP_134.cjs` | Monitor de alertas do Zabbix associado à configuração UP 134. |
| `PM2/Checkpoint_UP/checkalert_UP_134 - Com normalização.cjs` | Variante do monitor UP 134 que inclui lógica específica de normalização de alertas. |
| `PM2/Checkpoint_UP/checkalert_UP_DB.cjs` | Monitora alertas do ambiente de banco de dados da UP. |
| `PM2/Checkpoint_UP/checkalert_UP_Geral.cjs` | Monitora alertas gerais do Zabbix da UP. |

## WhatsApp, utilitários e instalação

| Arquivo | Função identificada |
|---|---|
| `whatsapp-web.cjs` | Serviço HTTP/API baseado em `whatsapp-web.js`; também trata comandos recebidos e oferece envio de mensagens e imagens para grupos. |
| `bot-baileys/index.js` | Serviço de WhatsApp baseado em Baileys, com endpoint HTTP para envio de mensagens e tratamento de mensagens recebidas. |
| `bot-baileys/teste.js` | Script de teste que faz uma chamada HTTP à API de envio configurada no ambiente. |
| `conversor_json_txt.js` | Converte `zabbix_groups.json` para um arquivo de texto separado por ponto e vírgula com ID e nome dos grupos. |
| `install.sh` | Instala Node.js/npm e dependências usadas pelo bot Baileys e pelo checkpoint da LIBBS. |
| `PM2/Checkpoint_MLGomes/LimpaCache_MLGomes.cjs` | Escreve uma lista vazia no arquivo de cache indicado no código. **Atenção:** apesar do nome MLGomes, o caminho configurado é `./cache_Nippokar.json`; confirme se isso é intencional antes de executar. |
| `PM2/Checkpoint_Nippokar/LimpaCache_Nippokar.cjs` | Limpa o cache da Nippokar escrevendo `[]` no arquivo correspondente. |
| `PM2/Checkpoint_REAL/LimpaCache_REAL.cjs` | Limpa o cache da REAL escrevendo `[]` no arquivo correspondente. |

## Observações

- Os scripts de monitoramento dependem de configurações externas, como URLs e credenciais carregadas do ambiente, além de serviços Zabbix/Grafana e canais de notificação.
- Conferência do `.env` em 22/12/2026: existem variáveis `ZABBIX_BELENUS_*` e `WAZUH_COPASTUR_*`. O checkpoint Wazuh usa `WAZUH_BELENUS_URL`, `WAZUH_BELENUS_USERNAME`, `WAZUH_BELENUS_PASSWORD` e `WHATSAPP_GRUPO_BELENUS_WAZUH`; o destino WhatsApp é separado de `WHATSAPP_GRUPO_BELENUS`. O checkpoint não usa Telegram. `API_TOKEN` está declarado duas vezes com o mesmo valor.
- O inventário não inclui arquivos de dependências de terceiros nem artefatos de sessão do WhatsApp.
- Este relatório descreve a finalidade aparente pelo código; os scripts não foram executados.
