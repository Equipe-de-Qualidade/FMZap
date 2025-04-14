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

/**
 * Configurações do Zabbix (novo ambiente)
 */
const ZABBIX_LOGIN_URL = "http://192.168.126.134/zabbix/index.php";
const URL_DASH = 'http://192.168.126.134/zabbix/zabbix.php?show=3&name=&severities%5B4%5D=4&severities%5B5%5D=5&inventory%5B0%5D%5Bfield%5D=type&inventory%5B0%5D%5Bvalue%5D=&evaltype=0&tags%5B0%5D%5Btag%5D=&tags%5B0%5D%5Boperator%5D=0&tags%5B0%5D%5Bvalue%5D=&show_tags=3&tag_name_format=0&tag_priority=&show_opdata=0&show_suppressed=1&unacknowledged=1&filter_name=&filter_show_counter=0&filter_custom_time=0&sort=clock&sortorder=DESC&age_state=0&compact_view=0&show_timeline=0&details=0&highlight_row=0&action=problem.view&groupids%5B%5D=174&groupids%5B%5D=177&groupids%5B%5D=178';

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
let browserGC;
let cacheFile = path.join(__dirname, 'cache_Nippokar.json');
const MIN_DURATION = 3; // minutos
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
 * Determina o caminho do Chrome de acordo com o SO
 */
if (os.platform() === 'linux') {
    browserGC = '/usr/bin/google-chrome';
} else if (os.platform() === 'win32') {
    browserGC = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
} else {
    console.log('Sistema operacional não suportado.');
    process.exit();
}

/**
 * Inicialização do Browser
 */
async function startBrowser() {
    return await puppeteer.launch({
        headless: true,
        executablePath: browserGC,
        args: [
            '--no-sandbox',
            '--disable-setuid-sandbox',
            '--window-size=1920,1080'
        ],
        defaultViewport: null
    });
}

/**
 * Inicialização do Cliente WhatsApp
 */
const client = new Client({
    authStrategy: new LocalAuth(),
    puppeteer: {
        headless: true,
        executablePath: browserGC,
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
 * Função para fazer login no Zabbix
 */
async function loginZabbix() {
    console.log('🟡 Realizando login no Zabbix...');
    try {
        const browser = await startBrowser();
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
        return { browser, page };
    } catch (error) {
        console.error('❌ Erro ao conectar no site do Zabbix:', error);
        // Envia mensagem de alerta para o grupo interno
        const errorMsg = "⚠ Houve problemas ao tentar conectar no Zabbix (Provável queda de VPN).\nCancelado a execução do script. Recomendado a análise do Analista";
        enqueueMessage({ chatId: controleNumber, message: errorMsg });
        process.exit(1);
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
 * Função para extrair alertas do dashboard do Zabbix.
 * Nova ordem de índices:
 *   - startTime: cells[0]
 *   - severity: cells[2]
 *   - host: cells[4]
 *   - problem: cells[5]
 *   - durationStr: cells[6]
 */
async function extractAlerts(page) {
    await page.waitForSelector('.list-table', { timeout: 10000 });
    await new Promise(resolve => setTimeout(resolve, 2000)); // tempo extra
    const alerts = await page.evaluate(() => {
        const rows = Array.from(document.querySelectorAll('.list-table tbody tr'));
        const alertData = [];
        rows.forEach(row => {
            const cells = row.querySelectorAll('td');
            if (cells.length < 10) return;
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
 * Função para extrair alertas do dashboard único
 */
async function viewAlertsDashboard() {
    console.log('🟡 Verificando alertas no Dashboard...');
    const { browser, page } = await loginZabbix();
    await page.goto(URL_DASH, { waitUntil: 'networkidle0' });
    const alerts = await extractAlerts(page);
    await browser.close();
    return alerts;
}

/**
 * Função para enviar alerta individual
 */
async function sendAlertMessage(chatId, alert) {
    // Prepara a mensagem sem exibir seu conteúdo no log
    const message = `Notificamos o seguinte evento:\n*Host:* ${alert.host}\n*Problema:* ${alert.problem}\n*Severidade:* ${alert.severity}\n\nEquipe BOC`;
    console.log('🟡 Enviando alerta individual para o WhatsApp.');
    enqueueMessage({ chatId, message });
}

/**
 * Função para enviar mensagem massiva em caso de mais de 10 alertas novos
 */
async function sendMassiveMessage(controleNumber, count) {
    const message = `⚠️ Foram detectados ${count} alertas novos de uma só vez. Envio individual cancelado. Verifique imediatamente! ⚠️\n\nEquipe BOC`;
    console.log('🟡 Enviando mensagem massiva para o WhatsApp.');
    enqueueMessage({ chatId: controleNumber, message });
}

/**
 * Função principal para processamento dos alertas
 */
async function processAlerts() {
    let cache = loadCache();
    let cacheSet = new Set(cache);

    // Extrai alertas do dashboard único
    const alerts = await viewAlertsDashboard();

    const totalAlerts = alerts.length;
    // Filtra os alertas elegíveis
    const eligibleAlerts = alerts.filter(alert => {
        if (alert.severity.trim() === "Information") return false;
        const durationMinutes = parseDurationToMinutes(alert.durationStr);
        if (durationMinutes <= MIN_DURATION || durationMinutes > MAX_DURATION) return false;
        const uniqueKey = `${alert.host}|${alert.problem}|${alert.startTime}`;
        if (cacheSet.has(uniqueKey)) return false;
        return true;
    });

    // Filtra os novos alertas (não presentes no cache)
    let newAlerts = [];
    for (let alert of alerts) {
        const uniqueKey = `${alert.host}|${alert.problem}|${alert.startTime}`;
        if (cacheSet.has(uniqueKey)) continue;
        if (alert.severity.trim() === "Information") {
            cacheSet.add(uniqueKey);
            continue;
        }
        const durationMinutes = parseDurationToMinutes(alert.durationStr);
        if (durationMinutes <= MIN_DURATION || durationMinutes > MAX_DURATION) {
            continue;
        }
        newAlerts.push({ ...alert, uniqueKey });
    }

    console.log(`🟢 Alertas novos elegíveis: ${newAlerts.length} (Total de alertas: ${totalAlerts})`);

    // Agrupamento para detectar duplicatas: se dois ou mais alertas possuírem a mesma chave (host, problema e horário)
    const uniqueAlertsMap = {};
    let duplicateDetected = false;

    newAlerts.forEach(alert => {
        const key = alert.uniqueKey;
        if (uniqueAlertsMap[key]) {
            uniqueAlertsMap[key].duplicateCount = (uniqueAlertsMap[key].duplicateCount || 1) + 1;
            duplicateDetected = true;
            console.warn(`Aviso: Duplicidade de alerta detectada para ${key}`);
        } else {
            uniqueAlertsMap[key] = alert;
        }
    });

    // Envia aviso para o grupo interno se houver duplicidade
    if (duplicateDetected) {
        const message = "⚠ Detectado duplicidade dos alertas, realizado o envio singular. Verifique se houve algum problema";
        enqueueMessage({ chatId: controleNumber, message });
    }

    const dedupedNewAlerts = Object.values(uniqueAlertsMap);

    if (dedupedNewAlerts.length > 10) {
        await sendMassiveMessage(controleNumber, dedupedNewAlerts.length);
    } else {
        for (let alert of dedupedNewAlerts) {
            await sendAlertMessage(chatId, alert);
            cacheSet.add(alert.uniqueKey);
        }
    }

    saveCache(Array.from(cacheSet));

    console.log('🟨 Processamento de alertas concluído. Encerrando execução.');
    setTimeout(() => process.exit(), 3000);
}

client.on('ready', async () => {
    console.log('⭐ Cliente autenticado com sucesso!');
    await processAlerts();
});

client.initialize();