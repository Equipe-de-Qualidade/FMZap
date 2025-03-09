# Passos para Rodar os Scripts com PM2

## Antes de iniciar
Verifique se o arquivo .sh está executável com os passo abaixo

1. Torne o script executável

chmod +x gerenciador.sh

2. Tente rodar manualmente para ver os erros

./gerenciador.sh

## Agora inicie o pm2 com a seguinte sequencia 

1. Rodar o gerenciador que garante a ordem dos scripts:

pm2 start gerenciador.sh --name gerenciador_de_processos

2. Rodar os processos do ecosystem.config.js para gerenciar os scripts do PM2:

pm2 start ecosystem.config.js

3. Verificar se tudo está rodando corretamente com:

pm2 list

4. Salvar para manter os processos ativos mesmo após reiniciar o sistema:

pm2 save
pm2 startup