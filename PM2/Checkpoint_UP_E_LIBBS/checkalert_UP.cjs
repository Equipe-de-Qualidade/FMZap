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
 * Define o caminho ao Auth
 */
const sessionDir = path.join(__dirname, '../../.wwebjs_auth');

/**
 * Configurações do Zabbix
 */
const ZABBIX_LOGIN_URL = "http://192.168.126.132/zabbix/index.php";
const URL_Gerais = 'http://192.168.126.132/zabbix/zabbix.php?action=problem.view&page=1&filter_show=1&filter_groupids%5B%5D=83&filter_groupids%5B%5D=82&filter_groupids%5B%5D=87&filter_groupids%5B%5D=5&filter_groupids%5B%5D=56&filter_groupids%5B%5D=58&filter_groupids%5B%5D=57&filter_groupids%5B%5D=7&filter_groupids%5B%5D=59&filter_groupids%5B%5D=81&filter_groupids%5B%5D=60&filter_groupids%5B%5D=62&filter_groupids%5B%5D=79&filter_groupids%5B%5D=80&filter_groupids%5B%5D=78&filter_groupids%5B%5D=61&filter_groupids%5B%5D=64&filter_groupids%5B%5D=76&filter_groupids%5B%5D=75&filter_groupids%5B%5D=90&filter_groupids%5B%5D=94&filter_groupids%5B%5D=93&filter_groupids%5B%5D=89&filter_groupids%5B%5D=84&filter_groupids%5B%5D=15&filter_groupids%5B%5D=39&filter_groupids%5B%5D=40&filter_groupids%5B%5D=30&filter_groupids%5B%5D=112&filter_groupids%5B%5D=17&filter_groupids%5B%5D=41&filter_groupids%5B%5D=96&filter_groupids%5B%5D=42&filter_groupids%5B%5D=24&filter_groupids%5B%5D=33&filter_groupids%5B%5D=44&filter_groupids%5B%5D=35&filter_groupids%5B%5D=25&filter_groupids%5B%5D=113&filter_groupids%5B%5D=45&filter_groupids%5B%5D=37&filter_groupids%5B%5D=36&filter_groupids%5B%5D=26&filter_groupids%5B%5D=27&filter_groupids%5B%5D=28&filter_groupids%5B%5D=111&filter_groupids%5B%5D=98&filter_groupids%5B%5D=103&filter_groupids%5B%5D=99&filter_groupids%5B%5D=102&filter_groupids%5B%5D=104&filter_groupids%5B%5D=4&filter_application=&filter_name=&filter_severity=2&filter_inventory%5B0%5D%5Bfield%5D=type&filter_inventory%5B0%5D%5Bvalue%5D=&filter_evaltype=0&filter_tags%5B0%5D%5Btag%5D=&filter_tags%5B0%5D%5Boperator%5D=0&filter_tags%5B0%5D%5Bvalue%5D=&filter_show_tags=3&filter_tag_name_format=0&filter_tag_priority=&filter_set=1';
const URL_ControlM = 'http://192.168.126.132/zabbix/zabbix.php?action=problem.view&page=1&filter_show=1&filter_hostids%5B%5D=10409&filter_application=&filter_name=&filter_severity=2&filter_inventory%5B0%5D%5Bfield%5D=type&filter_inventory%5B0%5D%5Bvalue%5D=&filter_evaltype=0&filter_tags%5B0%5D%5Btag%5D=&filter_tags%5B0%5D%5Boperator%5D=0&filter_tags%5B0%5D%5Bvalue%5D=&filter_show_tags=3&filter_tag_name_format=0&filter_tag_priority=&filter_set=1';
const URL_Firewall = 'http://192.168.126.132/zabbix/zabbix.php?action=problem.view&page=1&filter_show=1&filter_hostids%5B%5D=10324&filter_application=&filter_name=&filter_severity=2&filter_inventory%5B0%5D%5Bfield%5D=type&filter_inventory%5B0%5D%5Bvalue%5D=&filter_evaltype=0&filter_tags%5B0%5D%5Btag%5D=&filter_tags%5B0%5D%5Boperator%5D=0&filter_tags%5B0%5D%5Bvalue%5D=&filter_show_tags=3&filter_tag_name_format=0&filter_tag_priority=&filter_set=1';
const USERNAME = "altsecadmin";
const PASSWORD = "Core@2024";
const { exec } = require('child_process');
/**
 * Configurações do WhatsApp
 */
const chatId = '120363395485533355@g.us'; // Grupo do cliente para envio de alertas
const controleNumber = '120363395485533355@g.us'; // Grupo interno para aviso em caso de massiva

/**
 * Variáveis globais e cache
 */
let browserGC;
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
    authStrategy: new LocalAuth({ dataPath: sessionDir }),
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
        console.error('❌ Falha ao conectar ao Zabbix.');
        throw error;
    }
}

/**
 * Função para verificar a conexão com o Zabbix
 */
async function checkZabbixConnection() {
    console.log('🟡 Verificando conexão com o Zabbix...');
    try {
        const { browser, page } = await loginZabbix();
        await browser.close(); // Fechamos o browser após verificar a conexão
        console.log('✅ Conexão com o Zabbix bem-sucedida.');
        return true;
    } catch (error) {
        console.error('❌ Falha ao conectar ao Zabbix.');
        const message = "⚠ Houve problemas ao tentar conectar no Zabbix (Provável queda de VPN).\nCancelado a execução do script. Recomendado a análise do Analista!";
        enqueueMessage({ chatId: controleNumber, message });
        console.log('🛑 Erro de conexão com o Zabbix detectado. Enviando mensagem e interrompendo execução.');
        setTimeout(() => process.exit(), 3000);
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
    await new Promise(resolve => setTimeout(resolve, 2000)); // tempo extra
    const alerts = await page.evaluate(() => {
        const rows = Array.from(document.querySelectorAll('.list-table tbody tr'));
        const alertData = [];
        rows.forEach(row => {
            const cells = row.querySelectorAll('td');
            if (cells.length < 9) return;
            const startTime = cells[0].innerText.trim();
            const severity = cells[2].innerText.trim();
            const host = cells[6].innerText.trim();
            const problem = cells[7].innerText.trim();
            const durationStr = cells[8].innerText.trim();
            alertData.push({ host, problem, severity, startTime, durationStr });
        });
        return alertData;
    });
    return alerts;
}

/**
 * Funções para extrair alertas por tipo
 */
async function viewAlertsGerais() {
    console.log('🟡 Verificando alertas Gerais...');
    const { browser, page } = await loginZabbix();
    await page.goto(URL_Gerais, { waitUntil: 'networkidle0' });
    const alerts = await extractAlerts(page);
    await browser.close();
    return alerts;
}

async function viewAlertsControlM() {
    console.log('🟡 Verificando alertas ControlM...');
    const { browser, page } = await loginZabbix();
    await page.goto(URL_ControlM, { waitUntil: 'networkidle0' });
    const alerts = await extractAlerts(page);
    await browser.close();
    return alerts;
}

async function viewAlertsFirewall() {
    console.log('🟡 Verificando alertas Firewall...');
    const { browser, page } = await loginZabbix();
    await page.goto(URL_Firewall, { waitUntil: 'networkidle0' });
    const alerts = await extractAlerts(page);
    await browser.close();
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
async function processAlerts() {
    const isConnected = await checkZabbixConnection();
    if (!isConnected) return; // Se a conexão falhar, o script será interrompido dentro de checkZabbixConnection

    let cache = loadCache();
    let cacheSet = new Set(cache);

    // Extrai alertas de todas as fontes
    const gerais = await viewAlertsGerais();
    const controlM = await viewAlertsControlM();
    const firewall = await viewAlertsFirewall();

    console.log("🟦 Resumo dos alertas por dashboard:");
    const dashboards = [
        { name: "Alertas Gerais", alerts: gerais },
        { name: "ControlM", alerts: controlM },
        { name: "Firewall", alerts: firewall }
    ];

    dashboards.forEach(d => {
        const totalAlerts = d.alerts.length;
        const eligibleAlerts = d.alerts.filter(alert => {
            if (alert.severity.trim() === "Information") return false;
            const durationMinutes = parseDurationToMinutes(alert.durationStr);
            if (durationMinutes <= MIN_DURATION || durationMinutes > MAX_DURATION) return false;
            const uniqueKey = `${alert.host}|${alert.problem}|${alert.startTime}`;
            if (cacheSet.has(uniqueKey)) return false;
            return true;
        });
        console.log(`🔵 Alertas novos elegíveis em ${d.name}: ${eligibleAlerts.length} (Total de alertas: ${totalAlerts})`);
    });

    const allAlerts = [...gerais, ...controlM, ...firewall];

    let newAlerts = [];
    for (let alert of allAlerts) {
        const uniqueKey = `${alert.host}|${alert.problem}|${alert.startTime}`;
        if (cacheSet.has(uniqueKey)) continue;
        if (alert.severity.trim() === "Information") {
            cacheSet.add(uniqueKey);
            continue;
        }
        const durationMinutes = parseDurationToMinutes(alert.durationStr);
        if (durationMinutes <= MIN_DURATION || durationMinutes > MAX_DURATION) continue;
        newAlerts.push({ ...alert, uniqueKey });
    }

    console.log(`🟢 Total de alertas novos elegíveis (antes de remover duplicatas): ${newAlerts.length}`);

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

    if (duplicateDetected) {
        const message = "⚠ Detectado duplicidade dos alertas, realizado o envio singular. Verifique se houve algum problema";
        enqueueMessage({ chatId: controleNumber, message });
    }

    const dedupedNewAlerts = Object.values(uniqueAlertsMap);
    console.log(`🟢 Total de alertas novos elegíveis (após remoção de duplicatas): ${dedupedNewAlerts.length}`);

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
