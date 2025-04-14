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
const URL_GERAIS = 'http://192.168.126.132/zabbix/zabbix.php?action=problem.view&page=1&filter_show=1&filter_groupids%5B%5D=83&…';
const URL_CONTROLM = 'http://192.168.126.132/zabbix/zabbix.php?action=problem.view&page=1&filter_show=1&filter_hostids%5B%5D=10409…';
const URL_FIREWALL = 'http://192.168.126.132/zabbix/zabbix.php?action=problem.view&page=1&filter_show=1&filter_hostids%5B%5D=10324…';
const USERNAME = "altsecadmin";
const PASSWORD = "Core@2024";

/**
 * Configurações do WhatsApp
 */
const CHAT_CLIENTE = '120363395485533355@g.us';
const CHAT_CONTROLE = '120363395485533355@g.us';

/**
 * Cache de alertas
 */
const cacheFile = path.resolve(__dirname, '../../cache_UP.json');
const MIN_DURATION = 3; // minutos
const MAX_DURATION = 7; // minutos

function loadCache() {
    if (fs.existsSync(cacheFile)) {
        try {
            return JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
        } catch {
            return [];
        }
    }
    return [];
}

function saveCache(cache) {
    try {
        fs.writeFileSync(cacheFile, JSON.stringify(cache, null, 2));
    } catch (err) {
        console.error('Erro ao salvar o cache:', err);
    }
}

/**
 * Determina o caminho do Chrome
 */
let browserGC;
if (os.platform() === 'linux') {
    browserGC = '/usr/bin/google-chrome';
} else if (os.platform() === 'win32') {
    browserGC = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
} else {
    console.error('SO não suportado');
    process.exit(1);
}

async function startBrowser() {
    return puppeteer.launch({
        headless: true,
        executablePath: browserGC,
        args: ['--no-sandbox','--disable-setuid-sandbox','--window-size=1920,1080'],
        defaultViewport: null
    });
}

/**
 * Inicialização do cliente com LocalAuth (sessão em ../../.wwebjs_auth)
 */
const authPath = path.resolve(__dirname, '../../.wwebjs_auth');
const client = new Client({
    authStrategy: new LocalAuth({ dataPath: authPath }),
    puppeteer: {
        headless: true,
        executablePath: browserGC,
        args: ['--no-sandbox','--disable-setuid-sandbox','--window-size=1920,1080'],
        defaultViewport: null
    }
});

// Evento QR
client.on('qr', qr => {
    console.log('🤳🏻 Cliente não autenticado. Escaneie o QR Code:');
    qrcode.generate(qr, { small: true });
});

// Evento de falha de autenticação
client.on('auth_failure', msg => {
    console.error('⚠️ Falha na restauração da sessão:', msg);
    // Se quiser forçar novo login, descomente a linha abaixo:
    // fs.rmSync(authPath, { recursive: true, force: true });
});

// Evento de desconexão
client.on('disconnected', reason => {
    console.warn(`⚠️ Cliente desconectado: ${reason}. Reinicializando...`);
    client.initialize();
});

/**
 * Enfileira e envia mensagem (uma única tentativa)
 */
async function enqueueMessage({ chatId, message }) {
    if (!client.info) {
        await new Promise(resolve => client.once('ready', resolve));
    }
    try {
        const sent = await client.sendMessage(chatId, message);
        console.log(`✅ Mensagem enviada para ${chatId} (ID: ${sent.id.id})`);
    } catch (err) {
        console.error(`❌ Erro ao enviar mensagem para ${chatId}:`, err);
        throw err;
    }
}

/**
 * Funções de login e extração de alertas no Zabbix
 */
async function loginZabbix() {
    console.log('🟡 Login no Zabbix...');
    const browser = await startBrowser();
    const page = await browser.newPage();
    await page.setViewport({ width:1920, height:1080 });
    await page.goto(ZABBIX_LOGIN_URL, { waitUntil:'networkidle0', timeout:60000 });
    await page.type('#name', USERNAME);
    await page.type('#password', PASSWORD);
    await Promise.all([
        page.click('#enter'),
        page.waitForNavigation({ waitUntil:'networkidle0', timeout:60000 })
    ]);
    console.log('✅ Login Zabbix OK');
    return { browser, page };
}

function parseDurationToMinutes(str) {
    let h = (str.match(/(\d+)h/)?.[1]||0)|0;
    let m = (str.match(/(\d+)m/)?.[1]||0)|0;
    let s = (str.match(/(\d+)s/)?.[1]||0)|0;
    return h*60 + m + s/60;
}

async function extractAlerts(page) {
    await page.waitForSelector('.list-table', { timeout:10000 });
    await page.waitForTimeout(2000);
    return page.evaluate(() => {
        return Array.from(document.querySelectorAll('.list-table tbody tr'))
            .map(row => {
                const cells = row.querySelectorAll('td');
                return {
                    host: cells[6]?.innerText.trim(),
                    problem: cells[7]?.innerText.trim(),
                    severity: cells[2]?.innerText.trim(),
                    startTime: cells[0]?.innerText.trim(),
                    durationStr: cells[8]?.innerText.trim()
                };
            })
            .filter(a => a.host);
    });
}

async function viewAlerts(url) {
    const { browser, page } = await loginZabbix();
    await page.goto(url, { waitUntil:'networkidle0' });
    const alerts = await extractAlerts(page);
    await browser.close();
    return alerts;
}

/**
 * Envio de alertas
 */
async function sendAlertMessage(chatId, alert) {
    const msg = `Notificamos o seguinte evento:\n*Host:* ${alert.host}\n*Problema:* ${alert.problem}\n*Severidade:* ${alert.severity}\n\nEquipe BOC`;
    await enqueueMessage({ chatId, message: msg });
}

async function sendMassiveMessage(count) {
    const msg = `⚠️ Foram detectados ${count} alertas novos de uma só vez. Envio individual cancelado. Verifique imediatamente! ⚠️\n\nEquipe BOC`;
    await enqueueMessage({ chatId: CHAT_CONTROLE, message: msg });
}

/**
 * Processa todos os alertas
 */
async function processAlerts() {
    const cache = new Set(loadCache());
    const gerais   = await viewAlerts(URL_GERAIS);
    const controlM = await viewAlerts(URL_CONTROLM);
    const firewall = await viewAlerts(URL_FIREWALL);
    const all = [...gerais, ...controlM, ...firewall];

    const newAlerts = [];
    for (let a of all) {
        const key = `${a.host}|${a.problem}|${a.startTime}`;
        if (cache.has(key)) continue;
        if (a.severity === 'Information') { cache.add(key); continue; }
        const dm = parseDurationToMinutes(a.durationStr);
        if (dm <= MIN_DURATION || dm > MAX_DURATION) continue;
        cache.add(key);
        newAlerts.push({ ...a, key });
    }

    if (newAlerts.length > 10) {
        await sendMassiveMessage(newAlerts.length);
    } else {
        for (let a of newAlerts) {
            await sendAlertMessage(CHAT_CLIENTE, a);
        }
    }

    saveCache(Array.from(cache));
}

/**
 * Quando o client estiver pronto, processa e finaliza
 */
client.on('ready', async () => {
    console.log('⭐ Cliente autenticado com sucesso!');
    try {
        await processAlerts();
    } catch (err) {
        console.error('❌ Erro crítico no processamento:', err);
    } finally {
        await client.destroy();
        process.exit(0);
    }
});

// Inicia o cliente
client.initialize();