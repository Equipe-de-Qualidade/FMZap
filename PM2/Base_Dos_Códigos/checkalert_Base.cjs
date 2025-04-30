/**
 * APIs importadas para a execução do código
 */
process.removeAllListeners('warning');
require('node:punycode');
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
fs.mkdirSync(sessionDir, { recursive: true });

/**
 * Configurações do Zabbix
 */
const ZABBIX_LOGIN_URL = "";
const URL_1 = '';
const URL_2 = '';
const URL_3 = '';
const USERNAME = "";
const PASSWORD = "";

/**
 * Configurações do WhatsApp
 */
const chatId = '120363395485533355@g.us';
const controleNumber = '120363395485533355@g.us';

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
 * Detector de sistemas operacionais para identificar o caminho do executável do Google Chrome
 */
let browserGC;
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
 * Função para envio de mensagens
 */
function enqueueMessage({ chatId, message }) {
    client.sendMessage(chatId, message)
        .then(() => console.log(`Mensagem enviada para ${chatId}`))
        .catch(err => console.error(`Erro ao enviar mensagem para ${chatId}:`, err));
}
/**
 * Inicializando o cliente do WhatsApp Web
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

client.on('ready', async () => {
    console.log('⭐ Cliente autenticado com sucesso!');
    console.log('🟩 Inicializando o bot...');
    setTimeout(async () => {
        console.log(`🟩 Iniciando o checkpoint da ${nome_cliente}...`);
        await checkpointZabbix();
        console.log('🟩 Checkpoint concluído. Encerrando o cliente...');
        setTimeout(async () => {
            await client.destroy();
            process.exit(0);
        }, 2000);
    }, 5000);
});

client.on('disconnected', (reason) => {
    console.log(`⚠️ Cliente desconectado: ${reason}. Reiniciando processo de autenticação...`);
    client.initialize();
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
        enqueueMessage({ chatId: controleNumber, message: "⚠ Houve problemas ao tentar conectar no Zabbix (Provável queda de VPN).\nCancelado a execução do script. Recomendado a análise do Analista!" });
        console.log('🛑 Erro de conexão com o Zabbix detectado. Enviando mensagem e encerrando cliente.');
        client.destroy();
        return null;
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
 * Funções para extrair alertas por tipo usando a mesma página autenticada
 */
async function viewAlertsGerais(page) {
    console.log('🟡 Verificando alertas Gerais...');
    await page.goto(URL_Gerais, { waitUntil: 'networkidle0' });
    return await extractAlerts(page);
}

async function viewAlertsControlM(page) {
    console.log('🟡 Verificando alertas ControlM...');
    await page.goto(URL_ControlM, { waitUntil: 'networkidle0' });
    return await extractAlerts(page);
}

async function viewAlertsFirewall(page) {
    console.log('🟡 Verificando alertas Firewall...');
    await page.goto(URL_Firewall, { waitUntil: 'networkidle0' });
    return await extractAlerts(page);
}

/**
 * Função para enviar alerta individual
 */
async function sendAlertMessage(chatId, alert) {
    const message = `Notificamos o seguinte evento: \n*Host:* ${alert.host}\n*Problema:* ${alert.problem}\n*Severidade:* ${alert.severity}\n\nEquipe BOC`;
    console.log('🟡 Enviando alerta individual para o WhatsApp.');
    enqueueMessage({ chatId, message });
    enqueueMessage({ chatId: controleNumber, message: `Um novo alerta foi enviado no grupo UP! E sua criticidade é ${alert.severity}` });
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
        const page = await checkZabbixConnection(browser);
        if (!page) return;

        const gerais = await viewAlertsGerais(page);
        const controlM = await viewAlertsControlM(page);
        const firewall = await viewAlertsFirewall(page);

        console.log("🟦 Resumo dos alertas por dashboard:");
        const dashboards = [
            { name: "Alertas Gerais", alerts: gerais },
            { name: "ControlM", alerts: controlM },
            { name: "Firewall", alerts: firewall }
        ];

        let cache = loadCache();
        let cacheSet = new Set(cache);

        dashboards.forEach(d => {
            const totalAlerts = d.alerts.length;
            const eligible = d.alerts.filter(alert => {
                if (alert.severity.trim() === "Information") return false;
                const mins = parseDurationToMinutes(alert.durationStr);
                if (mins <= MIN_DURATION || mins > MAX_DURATION) return false;
                const key = `${alert.host}|${alert.problem}|${alert.startTime}`;
                return !cacheSet.has(key);
            });
            console.log(`🔵 Novos elegíveis em ${d.name}: ${eligible.length} de ${totalAlerts}`);
        });

        const all = [...gerais, ...controlM, ...firewall];
        let newAlerts = [];

        for (let alert of all) {
            const key = `${alert.host}|${alert.problem}|${alert.startTime}`;
            if (cacheSet.has(key) || alert.severity.trim() === "Information") {
                cacheSet.add(key);
                continue;
            }
            const mins = parseDurationToMinutes(alert.durationStr);
            if (mins <= MIN_DURATION || mins > MAX_DURATION) continue;
            newAlerts.push({ ...alert, uniqueKey: key });
        }

        console.log(`🟢 Total novos antes de dedup: ${newAlerts.length}`);

        const map = {};
        let dup = false;
        newAlerts.forEach(a => {
            if (map[a.uniqueKey]) {
                map[a.uniqueKey].count = (map[a.uniqueKey].count||1) + 1;
                dup = true;
            } else {
                map[a.uniqueKey] = a;
            }
        });

        if (dup) {
            enqueueMessage({ chatId: controleNumber, message: "⚠ Detectada duplicidade de alertas; enviando singularmente." });
        }

        const deduped = Object.values(map);
        console.log(`🟢 Total após dedup: ${deduped.length}`);

        if (deduped.length > 10) {
            await sendMassiveMessage(controleNumber, deduped.length);
        } else {
            for (let alert of deduped) {
                await sendAlertMessage(chatId, alert);
                cacheSet.add(alert.uniqueKey);
            }
        }

        saveCache(Array.from(cacheSet));
    } catch (error) {
        console.error('Erro durante o processamento:', error);
    } finally {
        await browser.close();
        console.log('🟨 Processamento de alertas concluído. Encerrando cliente.');
        client.destroy();
    }
}

client.initialize();
