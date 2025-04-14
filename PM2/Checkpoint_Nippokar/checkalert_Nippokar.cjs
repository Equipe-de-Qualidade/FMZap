/**
 * APIs importadas para a execução do código
 */
require('module').globalPaths.push('../../node_modules');
const qrcode       = require('qrcode-terminal');
const { Client, LocalAuth, MessageMedia } = require('whatsapp-web.js');
const os           = require('os');
const puppeteer    = require('puppeteer');
const fs           = require('fs');
const path         = require('path');

/**
 * Configurações do Zabbix (novo ambiente)
 */
const ZABBIX_LOGIN_URL = "http://192.168.126.134/zabbix/index.php";
const URL_DASH         = 'http://192.168.126.134/zabbix/zabbix.php?show=3&name=&severities%5B4%5D=4&severities%5B5%5D=5&inventory%5B0%5D%5Bfield%5D=type&inventory%5B0%5D%5Bvalue%5D=&evaltype=0&tags%5B0%5D%5Btag%5D=&tags%5B0%5D%5Boperator%5D=0&tags%5B0%5D%5Bvalue%5D=&show_tags=3&tag_name_format=0&tag_priority=&show_opdata=0&show_suppressed=1&unacknowledged=1&filter_name=&filter_show_counter=0&filter_custom_time=0&sort=clock&sortorder=DESC&age_state=0&compact_view=0&show_timeline=0&details=0&highlight_row=0&action=problem.view&groupids%5B%5D=174&groupids%5B%5D=177&groupids%5B%5D=178';
const USERNAME         = "altsecadmin";
const PASSWORD         = "Core2023";

/**
 * Configurações do WhatsApp
 */
const CHAT_CLIENTE   = '120363395485533355@g.us';
const CHAT_CONTROLE  = '120363395485533355@g.us';

/**
 * Cache de alertas
 */
const cacheFile    = path.resolve(__dirname, 'cache_Nippokar.json');
const MIN_DURATION = 3; // minutos
const MAX_DURATION = 7; // minutos

function loadCache() {
    if (fs.existsSync(cacheFile)) {
        try {
            return JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
        } catch (err) {
            console.error('Erro ao ler o cache:', err);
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
 * Detecta caminho do Chrome conforme o SO
 */
let browserGC;
if (os.platform() === 'linux') {
    browserGC = '/usr/bin/google-chrome';
} else if (os.platform() === 'win32') {
    browserGC = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
} else {
    console.error('SO não suportado.');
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
 * Inicializa o cliente com LocalAuth apontando para ../../.wwebjs_auth
 */
const authPath = path.resolve(__dirname, '../../.wwebjs_auth');
const client = new Client({
    authStrategy: new LocalAuth({ dataPath: authPath }), // persiste sessão em disco :contentReference[oaicite:0]{index=0}
    puppeteer: {
        headless: true,
        executablePath: browserGC,
        args: ['--no-sandbox','--disable-setuid-sandbox','--window-size=1920,1080'],
        defaultViewport: null
    }
});

// Exibe QR no primeiro uso
client.on('qr', qr => {
    console.log('🤳🏻 Escaneie o QR Code:');
    qrcode.generate(qr, { small: true });
});

// Log de falha na restauração de sessão
client.on('auth_failure', msg => {
    console.error('⚠️ Falha ao restaurar sessão:', msg);
    // para forçar novo login, poderia-se remover authPath aqui
});

// Reinicia em caso de desconexão, sem perder sessão
client.on('disconnected', reason => {
    console.warn(`⚠️ Desconectado: ${reason}. Reiniciando...`);
    client.initialize();
});

/**
 * Envia mídia com legenda (1 tentativa)
 */
async function enviarMensagem(media, caption) {
    try {
        await client.sendMessage(CHAT_CLIENTE, media, { caption });
        console.log(`✅ Mensagem enviada: ${caption}`);
    } catch (err) {
        console.error('⚠️ Falha ao enviar mídia:', err);
    }
}

/**
 * Envia texto simples (1 tentativa)
 */
async function enviarMensagemTexto(texto) {
    try {
        await client.sendMessage(CHAT_CLIENTE, texto);
        console.log(`✅ Texto enviado: ${texto}`);
    } catch (err) {
        console.error('⚠️ Falha ao enviar texto:', err);
    }
}

/**
 * Extrai alertas da tabela do Zabbix
 */
async function extractAlerts(page) {
    await page.waitForSelector('.list-table', { timeout: 10000 });
    await page.waitForTimeout(2000);
    return page.evaluate(() => {
        return Array.from(document.querySelectorAll('.list-table tbody tr'))
            .map(row => {
                const c = row.querySelectorAll('td');
                if (c.length < 7) return null;
                return {
                    host:       c[4].innerText.trim(),
                    problem:    c[5].innerText.trim(),
                    severity:   c[2].innerText.trim(),
                    startTime:  c[0].innerText.trim(),
                    durationStr:c[6].innerText.trim()
                };
            })
            .filter(a => a);
    });
}

/**
 * Login no Zabbix
 */
async function loginZabbix() {
    console.log('🟡 Login no Zabbix...');
    const browser = await startBrowser();
    const page    = await browser.newPage();
    await page.setViewport({ width:1920, height:1080 });
    await page.goto(ZABBIX_LOGIN_URL, { waitUntil:'networkidle0' });
    await page.type('#name', USERNAME);
    await page.type('#password', PASSWORD);
    await Promise.all([
        page.click('#enter'),
        page.waitForNavigation({ waitUntil:'networkidle0' })
    ]);
    console.log('✅ Login Zabbix OK');
    return { browser, page };
}

function parseDurationToMinutes(str) {
    const h = parseInt((str.match(/(\d+)h/)?.[1])||0);
    const m = parseInt((str.match(/(\d+)m/)?.[1])||0);
    const s = parseInt((str.match(/(\d+)s/)?.[1])||0);
    return h*60 + m + s/60;
}

/**
 * Obtém alertas do dashboard
 */
async function viewAlerts() {
    const { browser, page } = await loginZabbix();
    await page.goto(URL_DASH, { waitUntil:'networkidle0' });
    const alerts = await extractAlerts(page);
    await browser.close();
    return alerts;
}

/**
 * Envia alerta individual
 */
async function sendAlertMessage(alert) {
    const msg = `Notificamos o seguinte evento:\n*Host:* ${alert.host}\n*Problema:* ${alert.problem}\n*Severidade:* ${alert.severity}\n\nEquipe BOC`;
    await client.sendMessage(CHAT_CLIENTE, msg);
    console.log('✅ Alerta individual enviado.');
}

/**
 * Envia mensagem massiva
 */
async function sendMassiveMessage(count) {
    const msg = `⚠️ Foram detectados ${count} alertas novos de uma só vez. Envio individual cancelado. Verifique imediatamente! ⚠️\n\nEquipe BOC`;
    await client.sendMessage(CHAT_CONTROLE, msg);
    console.log('✅ Mensagem massiva enviada.');
}

/**
 * Processa todos os alertas
 */
async function processAlerts() {
    const cacheSet = new Set(loadCache());
    const alerts   = await viewAlerts();

    // Filtra e deduplica
    const newAlerts = [];
    for (let a of alerts) {
        const key = `${a.host}|${a.problem}|${a.startTime}`;
        if (cacheSet.has(key) || a.severity === 'Information') {
            cacheSet.add(key);
            continue;
        }
        const dm = parseDurationToMinutes(a.durationStr);
        if (dm <= MIN_DURATION || dm > MAX_DURATION) continue;
        cacheSet.add(key);
        newAlerts.push({ ...a, key });
    }

    if (newAlerts.length > 10) {
        await sendMassiveMessage(newAlerts.length);
    } else {
        for (let a of newAlerts) {
            await sendAlertMessage(a);
        }
    }

    saveCache(Array.from(cacheSet));
}

/**
 * Quando o client estiver pronto, executa e encerra
 */
client.on('ready', async () => {
    console.log('⭐ Cliente pronto!');
    try {
        await processAlerts();
    } catch (err) {
        console.error('❌ Erro no processamento:', err);
    } finally {
        await client.destroy();  // fecha sem apagar sessão em disco :contentReference[oaicite:1]{index=1}
        process.exit(0);
    }
});

client.initialize();