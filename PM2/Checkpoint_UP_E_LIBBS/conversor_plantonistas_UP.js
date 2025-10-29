const xlsx = require('xlsx');
const fs = require('fs');

const arquivoXlsx = 'Plantonistas_UP.xlsx';  // seu arquivo Excel
const arquivoJson = 'Plantonistas_UP.json';     // arquivo JSON de saída

// Lê o arquivo Excel
const workbook = xlsx.readFile(arquivoXlsx);

// Pega o nome da primeira planilha
const primeiraPlanilha = workbook.SheetNames[0];

// Pega os dados da planilha
const dados = xlsx.utils.sheet_to_json(workbook.Sheets[primeiraPlanilha], { defval: null });

// Converte os dados para JSON
const jsonString = JSON.stringify(dados, null, 2);

// Salva o JSON em arquivo
fs.writeFileSync(arquivoJson, jsonString);

console.log(`Arquivo JSON gerado: ${arquivoJson}`);
