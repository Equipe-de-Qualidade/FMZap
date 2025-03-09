#!/bin/bash
# Gerenciador de processos
# Autores: Matheus Alves e Nathan Ferraz

# Função que executa o cron dos checkpoints

echo "Iniciando o gerenciador de processos..."
pm2 start ecosystem.js --name checkpoint_UP

echo "Gerenciador de processos iniciado com sucesso! checkpoit_UP está rodando."

# Aguardando execução do checkpoint_UP para executar o checkpoint_LIBBS
pm2 describe checkpoint_UP &> /dev/null

echo "Iniciando o checkpoint_LIBBS..."
pm2 start ecosystem.js --name checkpoint_LIBBS

echo "checkpoint_LIBBS iniciado com sucesso!"
