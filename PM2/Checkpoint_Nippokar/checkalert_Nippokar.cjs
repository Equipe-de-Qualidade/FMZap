/**
 * APIs importadas para a execução do código
 */
require('module').globalPaths.push('../../node_modules');
const os = require('os');
const puppeteer = require('puppeteer');
const fs = require('fs');
const path = require('path');
const { exec } = require('child_process');
const http = require('http');
const dotenv = require('dotenv');

// Carrega as variáveis de ambiente do arquivo .env
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

/**
 * Configurações do Zabbix
 */
const ZABBIX_LOGIN_URL = process.env.ZABBIX_NIPPOKAR_URL;
const URL_BASE = ZABBIX_LOGIN_URL.replace('/index.php', '');
const URL_DASHBOARD = `${URL_BASE}/zabbix.php?show=3&name=&severities%5B4%5D=4&severities%5B5%5D=5&inventory%5B0%5D%5Bfield%5D=type&inventory%5B0%5D%5Bvalue%5D=&evaltype=0&tags%5B0%5D%5Btag%5D=&tags%5B0%5D%5Boperator%5D=0&tags%5B0%5D%5Bvalue%5D=&show_tags=3&tag_name_format=0&tag_priority=&show_opdata=0&show_suppressed=1&unacknowledged=1&filter_name=&filter_show_counter=0&filter_custom_time=0&sort=clock&sortorder=DESC&age_state=0&compact_view=0&show_timeline=0&details=0&highlight_row=0&action=problem.view&groupids%5B%5D=174&groupids%5B%5D=177&groupids%5B%5D=178`;
const USERNAME = process.env.ZABBIX_NIPPOKAR_USERNAME;
const PASSWORD = process.env.ZABBIX_NIPPOKAR_PASSWORD;

/**
 * Configurações do WhatsApp
 */
const chatId = process.env.WHATSAPP_GRUPO_NIPPOKAR; // Grupo do cliente para envio de alertas
const controleNumber = process.env.WHATSAPP_GRUPO_CONTROLE; // Grupo interno para aviso em caso de massiva

/**
 * Configurações do Telegram
 */
const telegramChatId = process.env.TELEGRAM_GRUPO_NIPPOKAR;
const telegramControleNumber = process.env.TELEGRAM_GRUPO_CONTROLE;
const telegramApiPort = process.env.API_PORT_TELEGRAM || 3242;

/**
 * Variáveis globais e cache
 */
let cacheFile = path.join(__dirname, 'cache_NIPPOKAR.json'); // Nome específico do cache
let estadoFile = path.join(__dirname, 'estado_alertas_NIPPOKAR.json'); // Arquivo de estado para normalização
const MIN_DURATION = 2; // minutos
const MAX_DURATION = 7; // minutos
let alertasEstado = new Map(); // Map para rastrear estado dos alertas

/**
 * Função para enviar mensagem para a API WhatsApp
 */
async function enviarParaApi(data) {
    return new Promise((resolve, reject) => {
        const jsonData = JSON.stringify(data);

        // Obtém o token da API do arquivo .env
        const apiToken = process.env.API_TOKEN;

        const options = {
            hostname: 'localhost',
            port: 3241,
            path: '/',
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Content-Length': Buffer.byteLength(jsonData),
                'X-API-Token': apiToken // Adiciona o token no cabeçalho
            }
        };

        const req = http.request(options, (res) => {
            let responseData = '';

            res.on('data', (chunk) => {
                responseData += chunk;
            });

            res.on('end', () => {
                try {
                    const response = JSON.parse(responseData);
                    if (response.success) {
                        resolve(response);
                    } else {
                        reject(new Error(response.error || 'Erro ao enviar mensagem'));
                    }
                } catch (error) {
                    reject(error);
                }
            });
        });

        req.on('error', (error) => {
            reject(error);
        });

        req.write(jsonData);
        req.end();
    });
}

/**
 * Função para enviar mensagem para a API Telegram
 */
async function enviarParaApiTelegram(data) {
    return new Promise((resolve, reject) => {
        const jsonData = JSON.stringify(data);
        const apiToken = process.env.API_TOKEN;

        const options = {
            hostname: 'localhost',
            port: telegramApiPort,
            path: '/',
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Content-Length': Buffer.byteLength(jsonData),
                'X-API-Token': apiToken
            }
        };

        const req = http.request(options, (res) => {
            let responseData = '';

            res.on('data', (chunk) => {
                responseData += chunk;
            });

            res.on('end', () => {
                try {
                    const response = JSON.parse(responseData);
                    if (response.success) {
                        resolve(response);
                    } else {
                        reject(new Error(response.error || 'Erro ao enviar mensagem Telegram'));
                    }
                } catch (error) {
                    reject(error);
                }
            });
        });

        req.on('error', (error) => {
            reject(error);
        });

        req.write(jsonData);
        req.end();
    });
}

/**
 * Função para carregar o cache de alertas já enviados
 */
function loadCache() {
    if (fs.existsSync(cacheFile)) {
        try {
            const data = fs.readFileSync(cacheFile, 'utf8');
            return JSON.parse(data);
        } catch (err) {
            console.error('Erro ao ler o cache:', err);
            return [];
        }
    } else {
        return [];
    }
}

/**
 * Função para salvar o cache atualizado
 */
function saveCache(cache) {
    try {
        fs.writeFileSync(cacheFile, JSON.stringify(cache, null, 2));
    } catch (err) {
        console.error('Erro ao salvar o cache:', err);
    }
}

/**
 * Função para carregar o estado dos alertas (para normalização)
 */
function carregarEstado() {
    if (!fs.existsSync(estadoFile)) return;
    try {
        const data = JSON.parse(fs.readFileSync(estadoFile, 'utf8'));
        alertasEstado = new Map(Object.entries(data));
        console.log('✅ Estado de alertas carregado');
    } catch (e) {
        console.error(`Erro carregando estado: ${e.message}`);
    }
}

/**
 * Função para salvar o estado dos alertas
 */
function salvarEstado() {
    try {
        fs.writeFileSync(
            estadoFile,
            JSON.stringify(Object.fromEntries(alertasEstado), null, 2)
        );
    } catch (err) {
        console.error('Erro ao salvar estado:', err);
    }
}

/**
 * Função para envio de mensagens - CORRIGIDA
 */
function enqueueMessage({ chatId, message }) {
    // Enviar para WhatsApp
    enviarParaApi({
        groupId: chatId,
        message: message,
        tipo: 2
    })
        .then(() => console.log(`Mensagem WhatsApp enviada para ${chatId}`))
        .catch(err => console.error(`Erro ao enviar mensagem WhatsApp para ${chatId}:`, err));

    // Determinar o grupo Telegram correto baseado no chatId do WhatsApp
    let telegramGroupId;
    if (chatId === chatId) { // Para alertas do cliente
        telegramGroupId = telegramChatId;
    } else if (chatId === controleNumber) { // Para mensagens de controle
        telegramGroupId = telegramControleNumber;
    } else {
        // Fallback para grupo de controle
        telegramGroupId = telegramControleNumber;
    }

    // Enviar para Telegram apenas se o groupId estiver definido
    if (telegramGroupId) {
        enviarParaApiTelegram({
            groupId: telegramGroupId,
            message: message,
            tipo: 2
        })
            .then(() => console.log(`Mensagem Telegram enviada para ${telegramGroupId}`))
            .catch(err => console.error(`Erro ao enviar mensagem Telegram para ${telegramGroupId}:`, err));
    } else {
        console.error('Telegram Group ID não definido - pulando envio Telegram');
    }
}

/**
 * Função para enviar mensagem de normalização
 */
async function enviarNormalizacao(chatId, alerta) {
    const mensagem = `*✅ Evento normalizado:*${alerta.host} | ${alerta.problem}`;
    console.log(`🟢 Enviando normalização: ${alerta.host} - ${alerta.problem}`);
    enqueueMessage({ chatId, message: mensagem });
}

/**
 * Função para fazer login no Zabbix e retornar a página autenticada
 */
async function loginZabbix(browser) {
    console.log('🟡 Realizando login no Zabbix...');
    try {
        const page = await browser.newPage();
        await page.setViewport({ width: 1920, height: 1080 });
        await page.goto(ZABBIX_LOGIN_URL, { waitUntil: 'networkidle0' });
        await page.type('#name', USERNAME);
        await page.type('#password', PASSWORD);
        await Promise.all([
            page.click('#enter'),
            page.waitForNavigation({ waitUntil: 'networkidle0' })
        ]);
        console.log('✅ Login no Zabbix realizado com sucesso.');
        return page;
    } catch (error) {
        console.error('❌ Falha ao conectar ao Zabbix.');
        throw error;
    }
}

/**
 * Função para verificar a conexão com o Zabbix e retornar a página autenticada
 */
async function checkZabbixConnection(browser) {
    console.log('🟡 Verificando conexão com o Zabbix...');
    try {
        const page = await loginZabbix(browser);
        console.log('✅ Conexão com o Zabbix bem-sucedida.');
        return page;
    } catch (error) {
        console.error('❌ Falha ao conectar ao Zabbix.');
        const message = "⚠ Houve problemas ao tentar conectar no Zabbix da NippoKar (Provável queda de VPN).\nCancelado a execução do script. Recomendado a análise do Analista!";
        enqueueMessage({ chatId: controleNumber, message });
        console.log('🛑 Erro de conexão com o Zabbix detectado. Enviando mensagem e interrompendo execução.');
        return null;
    }
}

/**
 * Função auxiliar para converter duração (ex.: "3m20s", "1h2m", "4m 39s") em minutos
 */
function parseDurationToMinutes(durationStr) {
    if (!durationStr || typeof durationStr !== 'string') {
        console.log(`⚠️ Duração inválida: "${durationStr}"`);
        return 0;
    }

    console.log(`🔍 Parseando duração: "${durationStr}"`);

    let hours = 0, minutes = 0, seconds = 0;

    // Remove espaços extras e normaliza
    const normalized = durationStr.replace(/\s+/g, ' ').trim();

    // Padrões possíveis:
    // "4m 39s", "1h 2m", "45s", "2h", "30m"
    const matchH = normalized.match(/(\d+)h/i);
    if (matchH) {
        hours = parseInt(matchH[1]);
        console.log(`  Horas encontradas: ${hours}`);
    }

    const matchM = normalized.match(/(\d+)m(?!s)/i); // m mas não ms
    if (matchM) {
        minutes = parseInt(matchM[1]);
        console.log(`  Minutos encontrados: ${minutes}`);
    }

    const matchS = normalized.match(/(\d+)s/i);
    if (matchS) {
        seconds = parseInt(matchS[1]);
        console.log(`  Segundos encontrados: ${seconds}`);
    }

    const totalMinutes = hours * 60 + minutes + (seconds / 60);
    console.log(`  Total em minutos: ${totalMinutes.toFixed(2)}`);

    return totalMinutes;
}

/**
 * Função para extrair alertas de uma página do Zabbix
 */
async function extractAlerts(page) {
    await page.waitForSelector('.list-table', { timeout: 10000 });
    await new Promise(resolve => setTimeout(resolve, 2000));
    const alerts = await page.evaluate(() => {
        const rows = Array.from(document.querySelectorAll('.list-table tbody tr'));
        const alertData = [];
        rows.forEach((row, index) => {
            const cells = row.querySelectorAll('td');
            console.log(`Row ${index}: ${cells.length} cells found`);

            // Debug: log all cell contents
            for (let i = 0; i < cells.length; i++) {
                console.log(`  Cell ${i}: "${cells[i].innerText.trim()}"`);
            }

            if (cells.length < 7) return;

            // Tenta diferentes posições para encontrar a duração correta
            let durationStr = '';
            let startTime = '';
            let severity = '';
            let host = '';
            let problem = '';

            // Procura pela duração no formato correto (Xm Ys ou Xh Ym Zs)
            for (let i = 0; i < cells.length; i++) {
                const cellText = cells[i].innerText.trim();
                // Verifica se contém padrão de duração válido
                if (cellText.match(/^\d+[hms](\s+\d+[ms])*$/) || cellText.match(/^\d+[hms]$/)) {
                    durationStr = cellText;
                    console.log(`Duration found in cell ${i}: "${durationStr}"`);
                    break;
                }
            }

            // Se não encontrou duração, tenta o padrão original
            if (!durationStr) {
                durationStr = cells[6].innerText.trim();
                console.log(`Using default duration from cell 6: "${durationStr}"`);
            }

            // Extrai outros campos
            startTime = cells[0].innerText.trim();
            severity = cells[2].innerText.trim();
            host = cells[4].innerText.trim();
            problem = cells[5].innerText.trim();

            alertData.push({ host, problem, severity, startTime, durationStr });
        });
        return alertData;
    });
    return alerts;
}

/**
 * Função para extrair alertas do dashboard usando a página autenticada
 */
async function viewAlerts(page) {
    console.log('🟡 Verificando alertas...');
    await page.goto(URL_DASHBOARD, { waitUntil: 'networkidle0' });
    const alerts = await extractAlerts(page);
    return alerts;
}

/**
 * Função para enviar alerta individual - CORRIGIDA
 */
async function sendAlertMessage(chatId, alert) {
    const message = `🚨 *ALERTA DE MONITORAMENTO* - *ZABBIX [NIPPOKAR]*\n\n*🖥️ Host:* ${alert.host}\n*📋 Evento:* ${alert.problem}\n*⚠️ Severidade:* ${alert.severity}\n\n*Equipe BOC*\n*Core | Technologies*`;
    console.log('🟡 Enviando alerta individual para o WhatsApp e Telegram.');

    // Usar apenas enqueueMessage para evitar duplicação
    enqueueMessage({ chatId, message });

    process.stdout.write('\x07');
}

/**
 * Função para enviar mensagem massiva em caso de mais de 10 alertas novos
 */
async function sendMassiveMessage(controleNumber, count) {
    const message = `⚠️ Foram detectados ${count} alertas novos de uma só vez. Envio individual cancelado. Verifique imediatamente! ⚠️\n\nEquipe BOC`;
    console.log('🟡 Preparando para enviar mensagem massiva:', message);

    // Enviar para WhatsApp
    enqueueMessage({ chatId: controleNumber, message });

    // Enviar para Telegram
    enviarParaApiTelegram({
        groupId: telegramControleNumber,
        message: message,
        tipo: 2
    })
        .then(() => console.log(`Mensagem massiva Telegram enviada`))
        .catch(err => console.error(`Erro ao enviar mensagem massiva Telegram:`, err));

    process.stdout.write('\x07');
}

/**
 * Função principal para processamento dos alertas - LÓGICA CORRIGIDA
 */
async function processAlerts() {
    // Carrega o estado dos alertas anteriores
    carregarEstado();

    const browser = await puppeteer.launch({
        headless: true,
        args: [
            '--no-sandbox',
            '--disable-setuid-sandbox',
            '--window-size=1920,1080'
        ],
        defaultViewport: null
    });

    try {
        const page = await checkZabbixConnection(browser);
        if (!page) {
            console.log('🛑 Conexão com Zabbix falhou. Finalizando execução.');
            return;
        }

        const alerts = await viewAlerts(page);

        console.log("🟦 Resumo dos alertas:");
        const totalAlerts = alerts.length;
        console.log(`📊 Total de alertas encontrados: ${totalAlerts}`);

        // Carrega cache e cria Set para verificação rápida
        let cache = loadCache();
        let cacheSet = new Set(cache);

        // Debug: mostrar todos os alertas encontrados
        console.log('🔍 Detalhes dos alertas encontrados:');
        alerts.forEach((alert, index) => {
            const mins = parseDurationToMinutes(alert.durationStr);
            console.log(`  [${index + 1}] Host: ${alert.host} | Problema: ${alert.problem} | Severidade: ${alert.severity} | Duração: ${alert.durationStr} (${mins.toFixed(1)}min)`);
        });

        // Aplica filtros de elegibilidade seguindo a lógica do código funcional
        let newAlerts = [];

        for (let alert of alerts) {
            const key = `${alert.host}|${alert.problem}|${alert.startTime}`;

            // Verifica se já está no cache
            if (cacheSet.has(key)) {
                console.log(`❌ Alerta já processado (cache): ${alert.host} - ${alert.problem}`);
                continue;
            }

            // Filtra severidade Information
            if (alert.severity.trim() === "Information") {
                console.log(`❌ Alerta ignorado (Information): ${alert.host} - ${alert.problem}`);
                continue;
            }

            // Filtra por duração
            const mins = parseDurationToMinutes(alert.durationStr);
            if (mins <= MIN_DURATION || mins > MAX_DURATION) {
                console.log(`❌ Alerta fora do range de duração (${mins.toFixed(1)}min): ${alert.host} - ${alert.problem}`);
                continue;
            }

            // Se chegou até aqui, é elegível
            console.log(`✅ Alerta elegível: ${alert.host} - ${alert.problem} (${mins.toFixed(1)}min)`);
            newAlerts.push({ ...alert, uniqueKey: key });
        }

        console.log(`🔵 Alertas novos elegíveis: ${newAlerts.length} (Total de alertas: ${totalAlerts})`);

        // Deduplicação (caso haja duplicatas dentro do próprio resultado)
        const map = {};
        let hasDuplicates = false;
        newAlerts.forEach(alert => {
            if (map[alert.uniqueKey]) {
                map[alert.uniqueKey].count = (map[alert.uniqueKey].count || 1) + 1;
                hasDuplicates = true;
            } else {
                map[alert.uniqueKey] = alert;
            }
        });

        if (hasDuplicates) {
            console.log('⚠️ Detectadas duplicatas nos alertas');
            enqueueMessage({ chatId: controleNumber, message: "⚠ Detectada duplicidade de alertas; enviando singularmente." });
        }

        const deduplicatedAlerts = Object.values(map);
        console.log(`🟢 Total após deduplicação: ${deduplicatedAlerts.length}`);

        // Decide entre envio individual ou massivo
        if (deduplicatedAlerts.length > 10) {
            await sendMassiveMessage(controleNumber, deduplicatedAlerts.length);
        } else {
            // Rastrear alertas ativos atuais
            const alertasAtivos = new Set();
            
            for (let alert of deduplicatedAlerts) {
                await sendAlertMessage(chatId, alert);
                cacheSet.add(alert.uniqueKey);
                alertasAtivos.add(alert.uniqueKey);
                
                // Registrar no estado que foi notificado
                if (!alertasEstado.has(alert.uniqueKey)) {
                    alertasEstado.set(alert.uniqueKey, {
                        alert: alert,
                        notificado: true,
                        timestamp: Date.now()
                    });
                }
            }

            // Verificar alertas que desapareceram (normalização)
            for (const [chave, estado] of alertasEstado) {
                if (!alertasAtivos.has(chave) && estado.notificado) {
                    // Alerta foi notificado e agora desapareceu - enviar normalização
                    await enviarNormalizacao(chatId, estado.alert);
                    alertasEstado.delete(chave);
                }
            }
        }

        // Salva o cache e estado atualizado
        saveCache(Array.from(cacheSet));
        salvarEstado();

    } catch (error) {
        console.error('Erro durante o processamento:', error);
    } finally {
        await browser.close();
        console.log('🟨 Processamento de alertas concluído. Encerrando execução.');
    }
}

// Iniciar o processamento dos alertas
console.log('⭐ Iniciando verificação de alertas...');
processAlerts()
    .then(() => {
        console.log('✅ Processamento concluído com sucesso.');
        process.exit(0);
    })
    .catch(error => {
        console.error('❌ Erro durante o processamento:', error);
        process.exit(1);
    });