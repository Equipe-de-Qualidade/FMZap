/**
 * APIs importadas para a execução do código
 */
require('module').globalPaths.push('../../node_modules');
const qrcode = require('qrcode-terminal');
const { Client, LocalAuth } = require('whatsapp-web.js');
const os = require('os');
const puppeteer = require('puppeteer');
const fs = require('fs');
const path = require('path');

/**
 * Define o caminho ao Auth
 */
const sessionDir = path.join(__dirname, '../../.wwebjs_auth');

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
const chatId = '120363395485533355@g.us';      // Grupo do cliente para envio de alertas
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
            return JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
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

client.on('qr', qr => {
    console.log('🤳🏻 Cliente não autenticado. Favor escanear o QR Code.');
    qrcode.generate(qr, { small: true });
});

/**
 * Função para envio de mensagens
 */
function enqueueMessage({ chatId, message }) {
    client.sendMessage(chatId, message)
        .then(() => console.log(`✅ Mensagem enviada para ${chatId}`))
        .catch(err => console.error(`❌ Erro ao enviar mensagem para ${chatId}:`, err));
}

/**
 * Função para fazer login no Zabbix
 * Retorna { browser, page } ou lança erro
 */
async function loginZabbix() {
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
    return { browser, page };
}

/**
 * Verifica conexão com o Zabbix antes de processar alertas.
 * Em caso de falha, envia mensagem ao grupo de controle e encerra o script.
 */
async function checkZabbixConnection() {
    try {
        const { browser, page } = await loginZabbix();
        await browser.close();
        return true;
    } catch (error) {
        console.error('🛑 Erro de conexão com o Zabbix detectado. Enviando mensagem e interrompendo execução.');
        const msg = "⚠ Houve problemas ao tentar conectar no Zabbix (Provável queda de VPN).\nCancelado a execução do script. Recomendado a análise do Analista!";
        enqueueMessage({ chatId: controleNumber, message: msg });
        setTimeout(() => process.exit(1), 3000);
        return false;
    }
}

/**
 * Converte duração (ex.: "3m20s", "1h2m") em minutos
 */
function parseDurationToMinutes(durationStr) {
    let hours = 0, minutes = 0, seconds = 0;
    const matchH = durationStr.match(/(\d+)h/);
    if (matchH) hours = +matchH[1];
    const matchM = durationStr.match(/(\d+)m/);
    if (matchM) minutes = +matchM[1];
    const matchS = durationStr.match(/(\d+)s/);
    if (matchS) seconds = +matchS[1];
    return hours * 60 + minutes + seconds / 60;
}

/**
 * Extrai alertas do dashboard do Zabbix.
 * Nova ordem de índices:
 *   - startTime: cells[0]
 *   - severity:  cells[2]
 *   - host:      cells[4]
 *   - problem:   cells[5]
 *   - durationStr: cells[6]
 */
async function extractAlerts(page) {
    await page.waitForSelector('.list-table', { timeout: 10000 });
    await new Promise(r => setTimeout(r, 2000));
    return page.evaluate(() => {
        const rows = Array.from(document.querySelectorAll('.list-table tbody tr'));
        return rows.reduce((acc, row) => {
            const cells = row.querySelectorAll('td');
            if (cells.length < 10) return acc;
            acc.push({
                startTime:   cells[0].innerText.trim(),
                severity:    cells[2].innerText.trim(),
                host:        cells[4].innerText.trim(),
                problem:     cells[5].innerText.trim(),
                durationStr: cells[6].innerText.trim(),
            });
            return acc;
        }, []);
    });
}

/**
 * Acessa o dashboard filtrado e retorna todos os alertas
 */
async function viewAlertsDashboard() {
    const { browser, page } = await loginZabbix();
    await page.goto(URL_DASH, { waitUntil: 'networkidle0' });
    const alerts = await extractAlerts(page);
    await browser.close();
    return alerts;
}

/**
 * Envia mensagem de alerta individual
 */
async function sendAlertMessage(chatId, alert) {
    const message =
        `Notificamos o seguinte evento:\n` +
        `*Host:* ${alert.host}\n` +
        `*Problema:* ${alert.problem}\n` +
        `*Severidade:* ${alert.severity}\n\n` +
        `Equipe BOC`;
    enqueueMessage({ chatId, message });
    process.stdout.write('\x07');
    const mensagem = `Um novo alerta foi enviado para o grupo Nippokar. Sua criticidade é ${alert.severity}.`;
    enqueueMessage({ chatId: controleNumber, message: mensagem });
}

/**
 * Envia mensagem massiva caso >10 alertas
 */
async function sendMassiveMessage(controleNumber, count) {
    const message =
        `⚠️ Foram detectados ${count} alertas novos de uma só vez. ` +
        `Envio individual cancelado. Verifique imediatamente! ⚠️\n\n` +
        `Equipe BOC`;
    enqueueMessage({ chatId: controleNumber, message });
    process.stdout.write('\x07');
}

/**
 * Processa os alertas: filtra por severidade, duração e cache,
 * detecta duplicatas e envia individual ou massivo.
 */
async function processAlerts() {
    if (!(await checkZabbixConnection())) return;

    const cache = loadCache();
    const cacheSet = new Set(cache);

    const alerts = await viewAlertsDashboard();
    console.log(`🟢 Total de alertas encontrados: ${alerts.length}`);

    const newAlerts = alerts.reduce((acc, alert) => {
        const key = `${alert.host}|${alert.problem}|${alert.startTime}`;
        if (cacheSet.has(key)) return acc;
        if (alert.severity === "Information") {
            cacheSet.add(key);
            return acc;
        }
        const dur = parseDurationToMinutes(alert.durationStr);
        if (dur <= MIN_DURATION || dur > MAX_DURATION) return acc;
        acc.push({ ...alert, uniqueKey: key });
        return acc;
    }, []);

    console.log(`🟢 Alertas novos elegíveis: ${newAlerts.length}`);

    const map = {};
    let dup = false;
    newAlerts.forEach(a => {
        if (map[a.uniqueKey]) {
            dup = true;
        } else {
            map[a.uniqueKey] = a;
        }
    });
    if (dup) {
        enqueueMessage({ chatId: controleNumber, message: "⚠ Detectado duplicidade dos alertas. Verifique." });
    }
    const deduped = Object.values(map);

    if (deduped.length > 10) {
        await sendMassiveMessage(controleNumber, deduped.length);
    } else {
        for (let a of deduped) {
            await sendAlertMessage(chatId, a);
            cacheSet.add(a.uniqueKey);
        }
    }

    saveCache(Array.from(cacheSet));
    console.log('🟨 Processamento concluído. Encerrando em 3s...');
    setTimeout(() => process.exit(0), 3000);
}

client.on('ready', async () => {
    console.log('⭐ Cliente autenticado com sucesso!');
    await processAlerts();
});

client.initialize();
