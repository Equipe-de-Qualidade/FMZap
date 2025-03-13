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
 * Configurações do Zabbix
 */
const ZABBIX_LOGIN_URL = "http://192.168.126.132/zabbix/index.php";
const URL_Gerais = 'http://192.168.126.132/zabbix/zabbix.php?action=problem.view&page=1&filter_show=1&filter_groupids%5B%5D=83&filter_groupids%5B%5D=82&filter_groupids%5B%5D=87&filter_groupids%5B%5D=5&filter_groupids%5B%5D=56&filter_groupids%5B%5D=58&filter_groupids%5B%5D=57&filter_groupids%5B%5D=7&filter_groupids%5B%5D=59&filter_groupids%5B%5D=81&filter_groupids%5B%5D=60&filter_groupids%5B%5D=62&filter_groupids%5B%5D=79&filter_groupids%5B%5D=80&filter_groupids%5B%5D=78&filter_groupids%5B%5D=61&filter_groupids%5B%5D=64&filter_groupids%5B%5D=76&filter_groupids%5B%5D=75&filter_groupids%5B%5D=90&filter_groupids%5B%5D=94&filter_groupids%5B%5D=93&filter_groupids%5B%5D=89&filter_groupids%5B%5D=84&filter_groupids%5B%5D=15&filter_groupids%5B%5D=39&filter_groupids%5B%5D=40&filter_groupids%5B%5D=30&filter_groupids%5B%5D=112&filter_groupids%5B%5D=17&filter_groupids%5B%5D=41&filter_groupids%5B%5D=96&filter_groupids%5B%5D=42&filter_groupids%5B%5D=24&filter_groupids%5B%5D=33&filter_groupids%5B%5D=44&filter_groupids%5B%5D=35&filter_groupids%5B%5D=25&filter_groupids%5B%5D=113&filter_groupids%5B%5D=45&filter_groupids%5B%5D=37&filter_groupids%5B%5D=36&filter_groupids%5B%5D=26&filter_groupids%5B%5D=27&filter_groupids%5B%5D=28&filter_groupids%5B%5D=111&filter_groupids%5B%5D=98&filter_groupids%5B%5D=103&filter_groupids%5B%5D=99&filter_groupids%5B%5D=102&filter_groupids%5B%5D=104&filter_groupids%5B%5D=4&filter_application=&filter_name=&filter_severity=2&filter_inventory%5B0%5D%5Bfield%5D=type&filter_inventory%5B0%5D%5Bvalue%5D=&filter_evaltype=0&filter_tags%5B0%5D%5Btag%5D=&filter_tags%5B0%5D%5Boperator%5D=0&filter_tags%5B0%5D%5Bvalue%5D=&filter_show_tags=3&filter_tag_name_format=0&filter_tag_priority=&filter_set=1';
const URL_ControlM = 'http://192.168.126.132/zabbix/zabbix.php?action=problem.view&page=1&filter_show=1&filter_hostids%5B%5D=10409&filter_application=&filter_name=&filter_severity=0&filter_inventory%5B0%5D%5Bfield%5D=type&filter_inventory%5B0%5D%5Bvalue%5D=&filter_evaltype=0&filter_tags%5B0%5D%5Btag%5D=&filter_tags%5B0%5D%5Boperator%5D=0&filter_tags%5B0%5D%5Bvalue%5D=&filter_show_tags=3&filter_tag_name_format=0&filter_tag_priority=&filter_set=1';
const URL_Firewall = 'http://192.168.126.132/zabbix/zabbix.php?action=problem.view&page=1&filter_show=1&filter_hostids%5B%5D=10324&filter_application=&filter_name=&filter_severity=0&filter_inventory%5B0%5D%5Bfield%5D=type&filter_inventory%5B0%5D%5Bvalue%5D=&filter_evaltype=0&filter_tags%5B0%5D%5Btag%5D=&filter_tags%5B0%5D%5Boperator%5D=0&filter_tags%5B0%5D%5Bvalue%5D=&filter_show_tags=3&filter_tag_name_format=0&filter_tag_priority=&filter_set=1';
const USERNAME = "altsecadmin";
const PASSWORD = "Core@2024";

/**
 * Configurações do WhatsApp
 */
const chatId = '120363395485533355@g.us';
const controleNumber = '120363395485533355@g.us'; // Grupo interno para aviso em caso de massiva

/**
 * Variáveis globais e cache
 */
let browserGC;
let cacheFile = path.join(__dirname, 'cache.json');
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
    authStrategy: new LocalAuth({
        dataSession:'wwebjs_auth/session'
    }),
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
 * (Adapte esta função conforme sua lógica de fila ou envio)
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
 * Função para extrair alertas de uma página do Zabbix.
 * Tenta extrair: host, problem, startTime, durationStr e severity.
 * Ajuste os seletores conforme a estrutura real do DOM.
 */
async function extractAlerts(page) {
    await page.waitForSelector('.problemHeader',{visible:true, timeout: 30000});//Aguarda 30 segundos para carregar a página
    const alerts = await page.evaluate(() => {
        return Array.from(document.querySelectorAll('.problemHeader')).map(el => {
            const severity = el.querySelector('.severity') ? el.querySelector('.severity').innerText.trim() : '';
            const host = el.querySelector('.host') ? el.querySelector('.host').innerText.trim() : 'N/A';
            const problem = el.querySelector('.description') ? el.querySelector('.description').innerText.trim() : 'N/A';
            const startTime = el.querySelector('.startTime') ? el.querySelector('.startTime').innerText.trim() : 'N/A';
            const durationStr = el.querySelector('.duration') ? el.querySelector('.duration').innerText.trim() : '0m';
            return { host, problem, startTime, durationStr, severity };
        });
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
    return alerts.filter(alert => alert.severity !== 'Information');
}

async function viewAlertsControlM() {
    console.log('🟡 Verificando alertas ControlM...');
    const { browser, page } = await loginZabbix();
    await page.goto(URL_ControlM, { waitUntil: 'networkidle0' });
    const alerts = await extractAlerts(page);
    await browser.close();
    return alerts.filter(alert => alert.severity !== 'Information');
}

async function viewAlertsFirewall() {
    console.log('🟡 Verificando alertas Firewall...');
    const { browser, page } = await loginZabbix();
    await page.goto(URL_Firewall, { waitUntil: 'networkidle0' });
    const alerts = await extractAlerts(page);
    await browser.close();
    return alerts.filter(alert => alert.severity !== 'Information');
}

/**
 * Função para enviar alerta individual
 */
async function sendAlertMessage(chatId, alert) {
    const message = `Notificamos o seguinte evento:\n*Host:* ${alert.host}\n*Problema:* ${alert.problem}\n*Início:* ${alert.startTime}\n*Duração:* ${alert.durationStr}\n*Severidade:* ${alert.severity}\n\nEquipe BOC`;
    console.log('🟡 Preparando para enviar alerta:', message);
    enqueueMessage({ chatId, message });
}

/**
 * Função para enviar mensagem massiva em caso de mais de 10 alertas novos
 */
async function sendMassiveMessage(controleNumber, count) {
    const message = `⚠️ Foram detectados ${count} alertas novos de uma só vez. Envio individual cancelado. Verifique imediatamente! ⚠️\n\nEquipe BOC`;
    console.log('🟡 Preparando para enviar mensagem massiva:', message);
    enqueueMessage({ chatId: controleNumber, message });
}

/**
 * Função principal para processamento dos alertas
 */
async function processAlerts() {
    // Carrega o cache de alertas já enviados
    let cache = loadCache();
    let cacheSet = new Set(cache); // Chaves únicas já enviadas

    // Extrai alertas de todas as fontes
    const gerais = await viewAlertsGerais();
    const controlM = await viewAlertsControlM();
    const firewall = await viewAlertsFirewall();
    const allAlerts = [...gerais, ...controlM, ...firewall];

    // Filtra alertas novos, verificando o tempo (duração) e se não estão no cache
    let newAlerts = [];
    for (let alert of allAlerts) {
        const uniqueKey = `${alert.host}|${alert.problem}|${alert.startTime}`;
        if (cacheSet.has(uniqueKey)) continue; // Já enviado
        const durationMinutes = parseDurationToMinutes(alert.durationStr);
        if (durationMinutes > MIN_DURATION && durationMinutes <= MAX_DURATION) {
            newAlerts.push({ ...alert, uniqueKey });
        }
    }

    console.log(`🟢 Total de alertas novos elegíveis: ${newAlerts.length}`);

    if (newAlerts.length > 10) {
        // Se houver mais de 10 alertas novos, envia mensagem massiva
        await sendMassiveMessage(controleNumber, newAlerts.length);
    } else {
        // Envia alerta individualmente
        for (let alert of newAlerts) {
            await sendAlertMessage(chatId, alert);
            cacheSet.add(alert.uniqueKey);
        }
    }

    // Atualiza o cache
    saveCache(Array.from(cacheSet));

    console.log('🟢 Processamento de alertas concluído. Encerrando execução.');
    setTimeout(() => process.exit(), 3000);
}

client.on('ready', async () => {
    console.log('⭐ Cliente autenticado com sucesso!');
    await processAlerts();
});

client.initialize();
