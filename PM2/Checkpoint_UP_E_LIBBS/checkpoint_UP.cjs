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
const { execSync } = require('child_process');

/**
 * Configurações do Zabbix
 */
const ZABBIX_LOGIN_URL = "http://192.168.126.132/zabbix/index.php";
const ZABBIX_DASHBOARD_URL = "http://192.168.126.132/zabbix/zabbix.php?action=dashboard.view&ddreset=1";
const USERNAME = "altsecadmin";
const PASSWORD = "Core@2024";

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
 * Função para enviar mensagem ao WhatsApp
 */
async function enviarMensagem(media, captionMessage, tentativas = 3) {
    for (let i = 0; i < tentativas; i++) {
        try {
            await client.sendMessage(chatId, media, { caption: captionMessage });
            console.log(`✅ Mensagem enviada para o grupo ${chatId} com a legenda: ${captionMessage}`);
            return;
        } catch (error) {
            console.error(`⚠️ Tentativa ${i+1} falhou:`, error);
            await new Promise(resolve => setTimeout(resolve, 3000)); // Aguarda 3 segundos antes de tentar novamente
        }
    }
    console.error("⚠️ Todas as tentativas de envio falharam.");
}

/**
 * Função para realizar o checkpoint no Zabbix e enviar o print via WhatsApp
 */
async function checkpointZabbix() {
    const browser = await startBrowser();
    const page = await browser.newPage();
    await page.setViewport({ width: 1920, height: 1080 });

    try {
        const response = await page.goto(ZABBIX_LOGIN_URL, { waitUntil: 'networkidle0' });
        if (!response || !response.ok()) {
            console.error("❌ Erro ao conectar no site do Zabbix");
            throw new Error("Erro ao conectar no site do Zabbix");
        }

        const dataAlerta = new Date().toLocaleTimeString('pt-br', {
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
        console.log(`✅ Login bem-sucedido às ${dataAlerta}`);

        await page.goto(ZABBIX_DASHBOARD_URL, { waitUntil: 'networkidle0' });
        await page.evaluate(() => {
            document.body.style.zoom = "110%";
        });
        await new Promise(resolve => setTimeout(resolve, 2000));

        const imgDir = path.join(__dirname, 'img');
        if (!fs.existsSync(imgDir)) {
            fs.mkdirSync(imgDir);
        }
        const screenshotPath = path.join(imgDir, 'print_checkpoint_up.png');
        await page.screenshot({
            path: screenshotPath,
            clip: { x: 0, y: 0, width: 1920, height: 1080 }
        });
        console.log(`✅ Print salvo em ${screenshotPath}`);

        const horaExecucao = new Date().toLocaleTimeString('pt-br', { hour: '2-digit', minute: '2-digit', hour12: false });
        const captionMessage = `Checkpoint ${horaExecucao} - Alertas Gerais, ControlM e Firewalls\n\nEquipe BOC`;
        const media = MessageMedia.fromFilePath(screenshotPath);

        // Envia a mensagem sem verificação extra, pois o cliente já está autenticado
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

// ChatId do grupo ou contato (certifique-se de que está correto)
// Para grupos, o id geralmente termina com '@g.us'
const chatId = '120363395485533355@g.us';

client.on('qr', (qr) => {
    console.log('🤳🏻 Cliente não autenticado. Favor escanear o QR Code.');
    qrcode.generate(qr, { small: true });
});

client.on('ready', async () => {
    console.log('⭐ Cliente autenticado com sucesso!');
    console.log('🟩 Inicializando o bot...');
    console.log(`Pausando alertas enquanto o checkpoint é realizado...`);
    execSync('pm2 stop alert_UP');
    execSync('pm2 stop alert_Nippo');
    
    setTimeout(async () => {
        console.log('🟩 Iniciando o checkpoint da UP Brasil...');
        await checkpointZabbix();
        console.log('🟩 Checkpoint concluído. Iniciando pm2...');

        // Executa o comando pm2 start após o checkpoint
        exec('pm2 start checkpoint_Libbs', (error, stdout, stderr) => {
            if (error) {
                console.error(`Erro ao executar pm2: ${error.message}`);
                return;
            }
            if (stderr) {
                console.error(`stderr: ${stderr}`);
                return;
            }
            console.log(`stdout: ${stdout}`);
        });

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