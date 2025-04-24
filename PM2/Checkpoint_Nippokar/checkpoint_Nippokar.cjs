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
const ZABBIX_LOGIN_URL = "http://192.168.126.134/zabbix/index.php";
const ZABBIX_DASHBOARD_URL = "http://192.168.126.134/zabbix/zabbix.php?show=3&name=&severities%5B4%5D=4&severities%5B5%5D=5&inventory%5B0%5D%5Bfield%5D=type&inventory%5B0%5D%5Bvalue%5D=&evaltype=0&tags%5B0%5D%5Btag%5D=&tags%5B0%5D%5Boperator%5D=0&tags%5B0%5D%5Bvalue%5D=&show_tags=3&tag_name_format=0&tag_priority=&show_opdata=0&show_suppressed=1&unacknowledged=1&filter_name=&filter_show_counter=0&filter_custom_time=0&sort=clock&sortorder=DESC&age_state=0&compact_view=0&show_timeline=0&details=0&highlight_row=0&action=problem.view&groupids%5B%5D=174&groupids%5B%5D=177&groupids%5B%5D=178";
const USERNAME = "altsecadmin";
const PASSWORD = "Core2023";
const INTERNAL_GRUPO = '120363395485533355@g.us';//Grupo interno para mensagens de erro
const Grupo_NIPPO = '120363395485533355@g.us';// Grupo_NIPPO do grupo ou contato (para grupos, geralmente termina com '@g.us')


/**
 * Função para envio de mensagens
 */
function enqueueMessage({ chatId, message }) {
    client.sendMessage(chatId, message)
        .then(() => console.log(`Mensagem enviada para ${chatId}`))
        .catch(err => console.error(`Erro ao enviar mensagem para ${chatId}:`, err));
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
 * Função para extrair os alertas utilizando a estrutura da tabela
 * Apenas considera as linhas que possuam pelo menos 9 células.
 */
async function extractAlerts(page) {
    await page.waitForSelector('.list-table', { timeout: 10000 });
    await new Promise(resolve => setTimeout(resolve, 2000)); // tempo extra para garantir o carregamento completo

    const alerts = await page.evaluate(() => {
        const rows = Array.from(document.querySelectorAll('.list-table tbody tr'));
        const alertData = [];
        rows.forEach(row => {
            const cells = row.querySelectorAll('td');
            // Se não houver colunas suficientes, ignora a linha
            if (cells.length < 9) return;
            const startTime = cells[0].innerText.trim();
            const severity = cells[2].innerText.trim();
            const host = cells[5].innerText.trim();
            const problem = cells[6].innerText.trim();
            const durationStr = cells[7].innerText.trim();
            alertData.push({ host, problem, severity, startTime, durationStr });
        });
        return alertData;
    });
    return alerts;
}

/**
 * Função para enviar mensagem ao WhatsApp
 */
async function enviarMensagem(media, captionMessage, tentativas = 3) {
    for (let i = 0; i < tentativas; i++) {
        try {
            await client.sendMessage(Grupo_NIPPO, media, { caption: captionMessage });
            console.log(`✅ Mensagem enviada para o grupo ${Grupo_NIPPO} com a legenda: ${captionMessage}`);
            return;
        } catch (error) {
            console.error(`⚠️ Tentativa ${i + 1} falhou:`, error);
            await new Promise(resolve => setTimeout(resolve, 3000)); // aguarda 3 segundos antes de tentar novamente
            const message = "⚠️ Ocorreu um erro ao enviar a mensagem. Verifique o sistema.";
            enqueueMessage({ chatId: INTERNAL_GRUPO, message });
        }
    }
    console.error("⚠️ Todas as tentativas de envio falharam.");
}

/**
 * Função para enviar mensagem de texto ao WhatsApp
 */
async function enviarMensagemSemMedia(message, tentativas = 3) {
    for (let i = 0; i < tentativas; i++) {
        try {
            await client.sendMessage(Grupo_NIPPO, message);
            console.log(`✅ Mensagem enviada para o grupo ${Grupo_NIPPO}: ${message}`);
            return;
        } catch (error) {
            console.error(`⚠️ Tentativa ${i + 1} falhou:`, error);
            await new Promise(resolve => setTimeout(resolve, 3000));
        }
    }
    console.error("⚠️ Todas as tentativas de envio falharam.");
}

/**
 * Função para verificar a conexão com o Zabbix
 */
async function checkZabbixConnection() {
    console.log('🟡 Verificando conexão com o Zabbix...');
    try {
        const browser = await startBrowser();
        const page = await browser.newPage();
        await page.setViewport({ width: 1920, height: 1080 });
        await page.goto(ZABBIX_LOGIN_URL, { waitUntil: 'networkidle0' });
        await page.type('input[name="name"]', USERNAME);
        await page.type('input[name="password"]', PASSWORD);
        await Promise.all([
            page.click('#enter'),
            page.waitForNavigation({ waitUntil: 'networkidle0' })
        ]);
        console.log('✅ Conexão com o Zabbix bem-sucedida.');
        await browser.close();
        return true;
    } catch (error) {
        console.error('❌ Falha ao conectar ao Zabbix.');
        const message = "⚠ Houve problemas ao tentar conectar no Zabbix (Provável queda de VPN).\nCancelado a execução do script. Recomendado a análise do Analista";
        await enviarMensagemSemMedia(message);
        console.log('🛑 Erro de conexão com o Zabbix detectado. Enviando mensagem e interrompendo execução.');
        setTimeout(() => process.exit(), 3000);
        return false;
    }
}

/**
 * Função para realizar o checkpoint no Zabbix, extrair a contagem de alertas e enviar o print via WhatsApp
 */
async function checkpointZabbix() {
    const isConnected = await checkZabbixConnection();
    if (!isConnected) return;

    const browser = await startBrowser();
    const page = await browser.newPage();
    await page.setViewport({ width: 1920, height: 1080 });

    try {
        // Realiza o login no Zabbix
        const response = await page.goto(ZABBIX_LOGIN_URL, { waitUntil: 'networkidle0' });
        if (!response || !response.ok()) {
            console.error("❌ Erro ao conectar no site do Zabbix");
            throw new Error("Erro ao conectar no site do Zabbix");
            const message = "⚠️ Erro ao conectar no site do Zabbix da NippoKar. Verifique a conexão.";
        }
        const loginTime = new Date().toLocaleTimeString('pt-br', {
            timeZone: "America/Sao_Paulo",
            hour: '2-digit',
            minute: '2-digit',
            hour12: false
        });
        await page.type('input[name="name"]', USERNAME);
        await page.type('input[name="password"]', PASSWORD);
        await Promise.all([
            page.click('#enter'),
            page.waitForNavigation({ waitUntil: 'networkidle0' })
        ]);
        console.log(`✅ Login bem-sucedido às ${loginTime}`);

        // Acessa o dashboard onde a tabela de alertas está presente
        await page.goto(ZABBIX_DASHBOARD_URL, { waitUntil: 'networkidle0' });
        await page.evaluate(() => {
            document.body.style.zoom = "130%";
        });

        // Extrai os alertas utilizando a estrutura da tabela
        const alerts = await extractAlerts(page);
        const alertCount = alerts.length;
        console.log(`🔍 Total de alertas encontrados: ${alertCount}`);

        // Salva o screenshot
        const imgDir = path.join(__dirname, 'img');
        if (!fs.existsSync(imgDir)) {
            fs.mkdirSync(imgDir);
        }
        const screenshotPath = path.join(imgDir, 'print_checkpoint.png');
        await page.screenshot({
            path: screenshotPath,
            clip: { x: 0, y: 0, width: 1920, height: 1080 }
        });
        console.log(`✅ Print salvo em ${screenshotPath}`);

        // Monta a mensagem com a contagem de alertas e o horário do checkpoint
        const horaExecucao = new Date().toLocaleTimeString('pt-br', { hour: '2-digit', minute: '2-digit', hour12: false });
        const captionMessage = `Checkpoint ${horaExecucao} - ${alertCount} alertas ativos aguardando resolução\n\nEquipe BOC`;
        const media = MessageMedia.fromFilePath(screenshotPath);

        // Envia a mensagem via WhatsApp
        await enviarMensagem(media, captionMessage);
    } catch (error) {
        console.error("⚠️ Erro durante o checkpoint do Zabbix:", error);
    } finally {
        await browser.close();
        console.log('🛑 Processo de print/checkpoint encerrado.');
    }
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
        console.log('🟩 Iniciando o checkpoint do Zabbix...');
        await checkpointZabbix();
        console.log('🟩 Checkpoint concluído. Encerrando o cliente...');
        // Aguarda alguns segundos para garantir o envio da mensagem antes de encerrar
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

client.initialize();