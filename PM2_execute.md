# Passos para Rodar os Scripts com PM2

## Antes de iniciar
Verifique se o arquivo .sh está executável com os passo abaixo

1. Torne o script executável

chmod +x gerenciador.sh

2. Tente rodar manualmente para ver os erros

./gerenciador.sh

## Agora inicie o pm2 com a seguinte sequencia 


1. Rodar os processos do ecosystem.config.js para gerenciar os scripts do PM2:

pm2 start ecosystem.config.js --no-daemon

2. Verificar se tudo está rodando corretamente com:

pm2 list

3. Salvar para manter os processos ativos mesmo após reiniciar o sistema:

pm2 save
pm2 startup

4. Se for parar, faça isso.

pm2 stop all
pm2 delete all

5. Para visualizar os logs dos scripts, rodar da seguinte forma

pm2 log "Nome do executavel, exemplo: alert_UP"

Outros nomes
    checkpoint_UP
    alert_Nippo
    checkpoint_Nippo
    checkpoint_Libbs