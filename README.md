# FMZap
FMZap é um projeto privado com o intuito de automatizar o envio de checkpoints de diferentes meios de monitoramento. 

## Objetivo
O objetivo principal é criar um sistema mais leve e eficiente ao que já criamos, para tal, foi elaborado um plano de ação onde podemos visualizar não só a estrutura como um todo, assim como podemos mostrar o que está sendo trabalhado e em qual etapa estamos do projeto. Para isso, podemos usar o link a baixo para ir até o fluxograma do projeto.

Link: https://excalidraw.com/#room=597d04ff6967df80ae43,lR_Eo4KaQoFAsAQ7dg6MIg

### Como ver o que está sendo trabalhado
Para ver o que está sendo trabalhado, basta entrar no link acima e observar que vão haver 4 tipos de contornos para os elementos
1. 🟥 Iniciado ou em produção
2. 🟨 Fase de testes e ajustes
3. 🟩 Pronto, testado e funcionando
4. ⬛ Não iniciado 

## Arquivos e suas importâncias  
Ao todo, temos até agora 5 arquivos executáveis sendo eles 

1. Checkpoint_UP.cjs
    - Arquivo de execução do checkpoint da up, programado para executar nos horários de 00, 02, 04, 06, 08, 10, 12, 14, 16, 18, 20 e 22

2. Checkpoint_LIBBS.cjs
    - Arquivo de execução do checkpoint da LIBBS(AWS), programado para ocorrer após a execução do checkpoint da UP

3. ecosystem.js
    - Esse arquivo controla as execuções do PM2, é nele que estão as informações dos arquivos que serão executados e quando

4. gerenciador.sh
    - Esse arquivo tem a tarefa de controlar essa troca entre os checkpoints da UP e da LIBBS

5. checkalert_UP.cjs
    - Ainda sem código, o mesmo será usado para a verificação de novos alertas a cada 2 minutos
# Sistema de Monitoramento com Puppeteer e WhatsApp

## Configuração de Segurança da API

O sistema inclui uma API HTTP para envio de mensagens via WhatsApp, com as seguintes medidas de segurança:

### Requisitos de Segurança

1. **Acesso Local**: A API aceita apenas conexões da própria máquina (localhost/127.0.0.1)
2. **Autenticação por Token**: Todas as requisições precisam incluir o cabeçalho `X-API-Token` com o token configurado
3. **Limitação de Taxa**: Número máximo de requisições por minuto para evitar sobrecarga
4. **Validação de Entrada**: Verificação rigorosa dos dados recebidos
5. **Logs de Segurança**: Registro de tentativas de acesso não autorizadas

### Configuração

Para configurar a segurança da API, adicione as seguintes variáveis ao arquivo `.env`:
Os demais arquivos com a extensão .md, são arquivo que assim como esse, tem o intuito de auxiliar na execução de todas as tarefas que estamos usando nesse projeto, sento o mais importante depois desse (README.md), o arquivo PM2_execute.ms que está com os comandos e explicações para rodar toda a operação