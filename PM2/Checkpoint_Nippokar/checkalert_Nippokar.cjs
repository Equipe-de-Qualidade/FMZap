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
 * Variáveis globais e cache
 */
let cacheFile = path.join(__dirname, 'cache_UP.json');
const MIN_DURATION = 2; // minutos
const MAX_DURATION = 7; // minutos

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
 * Função para envio de mensagens
 */
function enqueueMessage({ chatId, message }) {
    enviarParaApi({
        groupId: chatId,
        message: message,
        tipo: 2
    })
    .then(() => console.log(`Mensagem enviada para ${chatId}`))
    .catch(err => console.error(`Erro ao enviar mensagem para ${chatId}:`, err));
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
        const message = "⚠ Houve problemas ao tentar conectar no Zabbix (Provável queda de VPN).\nCancelado a execução do script. Recomendado a análise do Analista!";
        enqueueMessage({ chatId: controleNumber, message });
        console.log('🛑 Erro de conexão com o Zabbix detectado. Enviando mensagem e interrompendo execução.');
        return false;
    }
}

/**
 * Função auxiliar para converter duração (ex.: "3m20s", "1h2m") em minutos
 */
function parseDurationToMinutes(durationStr) {
    let hours = 0, minutes = 0, seconds = 0;
    const matchH = durationStr.match(/(\d+)h/);
    if (matchH) { hours = parseInt(matchH[1]); }
    const matchM = durationStr.match(/(\d+)m/);
    if (matchM) { minutes = parseInt(matchM[1]); }
    const matchS = durationStr.match(/(\d+)s/);
    if (matchS) { seconds = parseInt(matchS[1]); }
    return hours * 60 + minutes + (seconds / 60);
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
        rows.forEach(row => {
            const cells = row.querySelectorAll('td');
            if (cells.length < 7) return;
            const startTime = cells[0].innerText.trim();
            const severity = cells[2].innerText.trim();
            const host = cells[4].innerText.trim();
            const problem = cells[5].innerText.trim();
            const durationStr = cells[6].innerText.trim();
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
 * Função para enviar alerta individual
 */
async function sendAlertMessage(chatId, alert) {
    const message = `Notificamos o seguinte evento: \n*Host:* ${alert.host}\n*Problema:* ${alert.problem}\n*Severidade:* ${alert.severity}\n\nEquipe BOC`;
    console.log('🟡 Enviando alerta individual para o WhatsApp.');
    enqueueMessage({ chatId, message });
    process.stdout.write('\x07');
}

/**
 * Função para enviar mensagem massiva em caso de mais de 10 alertas novos
 */
async function sendMassiveMessage(controleNumber, count) {
    const message = `⚠️ Foram detectados ${count} alertas novos de uma só vez. Envio individual cancelado. Verifique imediatamente! ⚠️\n\nEquipe BOC`;
    console.log('🟡 Preparando para enviar mensagem massiva:', message);
    enqueueMessage({ chatId: controleNumber, message });
    process.stdout.write('\x07');
}

/**
 * Função principal para processamento dos alertas
 */
async function processAlerts() {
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
        let cache = loadCache();
        let cacheSet = new Set(cache);
        
        const page = await checkZabbixConnection(browser);
        if (page === false) {
            console.log('🛑 Conexão com Zabbix falhou. Finalizando execução.');
            return;
        }
        
        const alerts = await viewAlerts(page);

        console.log("🟦 Resumo dos alertas:");
        const totalAlerts = alerts.length;
        const eligibleAlerts = alerts.filter(alert => {
            if (alert.severity.trim() === "Information") return false;
            const durationMinutes = parseDurationToMinutes(alert.durationStr);
            if (durationMinutes <= MIN_DURATION || durationMinutes > MAX_DURATION) return false;
            const uniqueKey = `${alert.host}|${alert.problem}|${alert.startTime}`;
            if (cacheSet.has(uniqueKey)) return false;
            return true;
        });
        console.log(`🔵 Alertas novos elegíveis: ${eligibleAlerts.length} (Total de alertas: ${totalAlerts})`);

        let newAlerts = eligibleAlerts.map(alert => {
            const uniqueKey = `${alert.host}|${alert.problem}|${alert.startTime}`;
            return { ...alert, uniqueKey };
        });

        console.log(`🟢 Total de alertas novos elegíveis: ${newAlerts.length}`);

        if (newAlerts.length > 10) {
            await sendMassiveMessage(controleNumber, newAlerts.length);
        } else {
            for (let alert of newAlerts) {
                await sendAlertMessage(chatId, alert);
                cacheSet.add(alert.uniqueKey);
            }
        }

        saveCache(Array.from(cacheSet));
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
    })
    .catch(error => {
        console.error('❌ Erro durante o processamento:', error);
    });