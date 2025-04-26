/**
 * APIs importadas para a execução do código
 */
require('module').globalPaths.push('../../node_modules');
const qrcode = require('qrcode-terminal');
const { Client, LocalAuth, MessageMedia } = require('whatsapp-web.js');
const os = require('os');
const puppeteer = require('puppeteer');
const fs = require('fs');
const path = require('path');
const { exec } = require('child_process');

/**
 * Define o caminho ao Auth
 */
const sessionDir = path.join(__dirname, '../../.wwebjs_auth');
fs.mkdirSync(sessionDir, { recursive: true });

/**
 * Configurações do Zabbix
 */
const ZABBIX_LOGIN_URL = "http://192.168.126.134/zabbix/index.php";
const URL_DASHBOARD = 'http://192.168.126.134/zabbix/zabbix.php?show=3&name=&severities%5B4%5D=4&severities%5B5%5D=5&inventory%5B0%5D%5Bfield%5D=type&inventory%5B0%5D%5Bvalue%5D=&evaltype=0&tags%5B0%5D%5Btag%5D=&tags%5B0%5D%5Boperator%5D=0&tags%5B0%5D%5Bvalue%5D=&show_tags=3&tag_name_format=0&tag_priority=&show_opdata=0&show_suppressed=1&unacknowledged=1&filter_name=&filter_show_counter=0&filter_custom_time=0&sort=clock&sortorder=DESC&age_state=0&compact_view=0&show_timeline=0&details=0&highlight_row=0&action=problem.view&groupids%5B%5D=174&groupids%5B%5D=177&groupids%5B%5D=178';
const USERNAME = "altsecadmin";
const PASSWORD = "Core2023";

/**
 * Configurações do WhatsApp
 */
const chatId = '120363395485533355@g.us'; // Grupo do cliente para envio de alertas
const controleNumber = '120363395485533355@g.us'; // Grupo interno para aviso em caso de massiva

/**
 * Variáveis globais e cache
 */
let cacheFile = path.join(__dirname, 'cache_UP.json');
const MIN_DURATION = 1; // minutos
const MAX_DURATION = 7; // minutos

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
 * Inicialização do Cliente WhatsApp
 */
const client = new Client({
    authStrategy: new LocalAuth({ dataPath: sessionDir }),
    puppeteer: {
        headless: true,
        args: [
            '--no-sandbox',
            '--disable-setuid-sandbox',
            '--window-size=1920,1080'
        ],
        defaultViewport: null
    }
});

client.on('qr', (qr) => {
    console.log('🤳🏻 Cliente não autenticado. Favor escanear o QR Code.');
    qrcode.generate(qr, { small: true });
});

/**
 * Função para envio de mensagens
 */
function enqueueMessage({ chatId, message }) {
    client.sendMessage(chatId, message)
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
        setTimeout(() => client.destroy(), 3000);
        throw error;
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
    const mensagem = `Um novo alerta foi enviado no grupo UP! E sua criticidade é ${alert.severity}`;
    enqueueMessage({ chatId: controleNumber, message: mensagem });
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
async function processAlerts(cacheSet) {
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
        const alerts = await viewAlerts(page);

        console.log("🟦 Resumo dos alertas:");
        const totalAlerts = alerts.length;
        const eligibleAlerts = alerts.filter(alert => {
            if (alert.severity.trim() === "Information") return false;
            const durationMinutes = parseDurationToMinutes(alert.durationStr);
            if (durationMinutes <= MIN_DURATION || durationMinutes > MAX_DURATION) return false;
            const uniqueKey = `${alert.host}|${alert.problem}|${alert.startTime}`;
            if (cacheSet.has(uniqueKey)) return false; // Usando o cacheSet passado como parâmetro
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
                cacheSet.add(alert.uniqueKey); // Atualizando o cacheSet
            }
        }

        saveCache(Array.from(cacheSet)); // Salvando o cache atualizado
    } catch (error) {
        console.error('Erro durante o processamento:', error);
    } finally {
        await browser.close();
        console.log('🟨 Processamento de alertas concluído. Encerrando execução.');
        setTimeout(() => client.destroy(), 3000);
    }
}

client.on('ready', async () => {
    console.log('⭐ Cliente autenticado com sucesso!');
    let cache = loadCache();
    let cacheSet = new Set(cache); // Usando 'let' em vez de 'var' (recomendado)
    await processAlerts(cacheSet); // Passando cacheSet como parâmetro
});

client.initialize();