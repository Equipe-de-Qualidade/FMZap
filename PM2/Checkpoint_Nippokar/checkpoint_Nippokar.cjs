const qrcode = require('qrcode-terminal');
const { Client, LocalAuth, MessageMedia } = require('whatsapp-web.js');
const puppeteer = require('puppeteer');
const fs = require('fs');
const path = require('path');

// Configurações de diretório
const sessionDir = path.join(__dirname, '../../.wwebjs_auth');
fs.mkdirSync(sessionDir, { recursive: true });
/**
 * Configurações do Zabbix
*/
const ZABBIX_LOGIN_URL = "http://192.168.126.134/zabbix/index.php";
const ZABBIX_DASHBOARD_URL = "http://192.168.126.134/zabbix/zabbix.php?show=3&name=&severities%5B4%5D=4&severities%5B5%5D=5&inventory%5B0%5D%5Bfield%5D=type&inventory%5B0%5D%5Bvalue%5D=&evaltype=0&tags%5B0%5D%5Btag%5D=&tags%5B0%5D%5Boperator%5D=0&tags%5B0%5D%5Bvalue%5D=&show_tags=3&tag_name_format=0&tag_priority=&show_opdata=0&show_suppressed=1&unacknowledged=1&filter_name=&filter_show_counter=0&filter_custom_time=0&sort=clock&sortorder=DESC&age_state=0&compact_view=0&show_timeline=0&details=0&highlight_row=0&action=problem.view&groupids%5B%5D=174&groupids%5B%5D=177&groupids%5B%5D=178";
const USERNAME = "altsecadmin";
const PASSWORD = "Core2023";
const INTERNAL_GRUPO = '120363395485533355@g.us'; // Grupo interno para mensagens de erro
const Grupo_NIPPO = '120363395485533355@g.us';    // Grupo_NIPPO para alertas

// Primeiro declare o client
const client = new Client({
    authStrategy: new LocalAuth({ dataPath: sessionDir }),
    puppeteer: {
        headless: true,
        args: [
            '--no-sandbox',
            '--disable-setuid-sandbox',
            '--disable-dev-shm-usage', // Adicionado para evitar crashes
            '--window-size=1920,1080'
        ],
        defaultViewport: null
    }
});

client.on('qr', qr => {
    console.log('🤳🏻 Cliente não autenticado. Favor escanear o QR Code.');
    qrcode.generate(qr, { small: true });
});

client.on('ready', async () => {
    console.log('⭐ Cliente autenticado com sucesso!');
    console.log('🟩 Inicializando o bot...');
    try {
        await checkpointZabbix();
    } catch (error) {
        console.error('Erro no checkpoint:', error);
        await enviarMensagemSemMedia("⚠️ Falha crítica no bot. Verifique os logs.");
    }
});

client.on('disconnected', reason => {
    console.log(`⚠️ Cliente desconectado: ${reason}. Reiniciando...`);
    client.initialize();
});


client.on('disconnected', reason => {
    console.log(`⚠️ Cliente desconectado: ${reason}. Reiniciando...`);
    client.initialize();
});

// Funções auxiliares (mantenha as existentes, mas adicione tratamentos)

async function extractAlerts(page) {
    try {
        await page.waitForSelector('.list-table', { timeout: 30000 });
        
        return await page.evaluate(() => {
            const rows = Array.from(document.querySelectorAll('.list-table tbody tr'));
            const alertData = [];
            rows.forEach(row => {
                const cells = row.querySelectorAll('td');
                if (cells.length < 9) return;
                alertData.push({
                    host: cells[5].innerText.trim(),
                    problem: cells[6].innerText.trim(),
                    severity: cells[2].innerText.trim(),
                    startTime: cells[0].innerText.trim(),
                    durationStr: cells[7].innerText.trim()
                });
            });
            return alertData;
        });
    } catch (error) {
        console.error('Erro ao extrair alertas:', error);
        throw error;
    }
}

async function checkpointZabbix() {
    let browser;
    try {
        console.log('🟡 Iniciando checkpoint do Zabbix...');
        browser = await puppeteer.launch({
            headless: true,
            args: ['--no-sandbox', '--disable-setuid-sandbox']
        });
        const page = await browser.newPage();
        
        await page.goto(ZABBIX_LOGIN_URL, { waitUntil: 'networkidle2', timeout: 60000 });
        
        // Preenche login
        await page.type('input[name="name"]', USERNAME, { delay: 50 });
        await page.type('input[name="password"]', PASSWORD, { delay: 50 });
        
        // Aguarda navegação após login
        await Promise.all([
            page.click('#enter'),
            page.waitForNavigation({ waitUntil: 'networkidle2', timeout: 60000 })
        ]);

        // Verifica se login foi bem-sucedido
        try {
            await page.waitForSelector('.dashboard', { timeout: 10000 });
        } catch {
            throw new Error('Falha no login no Zabbix');
        }

        // Continua com o processo...
        const alerts = await extractAlerts(page);
        console.log(`🔍 Alertas encontrados: ${alerts.length}`);

        // ... (restante do seu código)

    } catch (error) {
        console.error('❌ Erro no checkpoint:', error);
        await enviarMensagemSemMedia("⚠️ Falha durante o checkpoint do Zabbix");
        throw error;
    } finally {
        if (browser) await browser.close();
    }
}
// Inicializa o cliente
client.initialize().catch(err => {
    console.error('Falha ao iniciar cliente:', err);
    process.exit(1);
});