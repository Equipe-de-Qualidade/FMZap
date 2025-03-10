/**
 * APIs importadas para a execução do código
 */
require('module').globalPaths.push('../../node_modules');
const qrcode = require('qrcode-terminal');
const { Client, LocalAuth, MessageMedia } = require('whatsapp-web.js');
const os = require('os');
const puppeteer = require('puppeteer');
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

/**
 * Parando o processo de verificação de alertas
 execSync('pm2 stop checkalert_UP');
 console.log('🛑 Processo de verificação de alertas parado.');
 console.log("🟩 Checkpoint's sendo iniciado");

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
 * Inicialização do Browser e do WhatsApp Web para o Zabbix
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

async function checkpointZabbix() {
    const browser = await startBrowser();
    const page = await browser.newPage();
    await page.setViewport({ width: 1920, height: 1080 });

    try {
        await page.goto(ZABBIX_LOGIN_URL, { waitUntil: 'networkidle0' });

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
        const screenshotPath = path.join(imgDir, 'print_checkpoint_aws.png');
        await page.screenshot({
            path: screenshotPath,
            clip: { x: 0, y: 0, width: 1920, height: 1080 }
        });
        console.log(`✅ Print salvo em ${screenshotPath}`);

        const horaExecucao = new Date().toLocaleTimeString('pt-br', { hour: '2-digit', minute: '2-digit', hour12: false });
        const captionMessage = `Checkpoint (${horaExecucao}) - Alertas Gerais, ControlM e Firewalls\n\nEquipe BOC`;
        const media = MessageMedia.fromFilePath(screenshotPath);

        if (client && client.info && client.info.wid) {
            await enviarMensagem(media, captionMessage);
        } else {
            console.error("⚠️ Cliente não autenticado. Mensagem não enviada.");
        }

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

// Para envio a grupos o chatId deve terminar com '@g.us'
const chatId = '120363277223054111@g.us';

client.on('qr', (qr) => {
    console.log('🤳🏻 Cliente não autenticado. Favor escanear o QR Code.');
    qrcode.generate(qr, { small: true });
});

client.on('ready', async () => {
    console.log('⭐ Cliente autenticado com sucesso!');
    console.log('🟩 Inicializando o bot...');
    setTimeout(() => {
        console.log('🟩 Iniciando o checkpoint da AWS...');
        checkAWSCheckpointAndSend();
    }, 5000);
});

// Removi a reinicialização automática no evento de desconexão para evitar conflitos
client.on('disconnected', (reason) => {
    console.log(`⚠️ Cliente desconectado: ${reason}.`);
});

client.initialize();

/* =============================================================================
 *               FUNÇÕES ADICIONAIS PARA CHECKPOINT DA AWS
 * =============================================================================
 */

// Configurações específicas da AWS
const AWS_SIGNIN_URL = "https://us-east-2.signin.aws.amazon.com/oauth?client_id=arn%3Aaws%3Asignin%3A%3A%3Aconsole%2Fcanvas&code_challenge=3q-gQ510uxdGe7iqxLZcFCXQTdtVoqW4GVbH_T8IPq0&code_challenge_method=SHA-256&response_type=code&redirect_uri=https%3A%2F%2Fconsole.aws.amazon.com%2Fconsole%2Fhome%3FhashArgs%3D%2523%26isauthcode%3Dtrue%26oauthStart%3D1739903593845%26state%3DhashArgsFromTB_us-east-2_5e33174176e041b7";
const AWS_TARGET_URL = "https://sa-east-1.console.aws.amazon.com/drs/home?region=sa-east-1#/sourceServers";
const AWS_ACCOUNT_ID = "348891279197";
const AWS_USERNAME = "monitoramento2.core";
const AWS_PASSWORD = "WsvRXv}]zeKGVY#]qps7";
const AWS_IMG_PATH = path.join(__dirname, 'img', 'AWS_Checkpoint.png');
const AWS_CHAT_ID = '5511968996318@c.us';

/**
 * Função auxiliar para aguardar um determinado tempo (em ms)
 */
function wait(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * Realiza o login na AWS utilizando a nova experiência.
 */
async function loginAWS(page) {
    try {
        await page.waitForSelector('#account', { timeout: 20000 });
        await page.type('#account', AWS_ACCOUNT_ID);

        await page.waitForSelector('#username', { timeout: 20000 });
        await page.type('#username', AWS_USERNAME);

        await page.waitForSelector('#password', { timeout: 20000 });
        await page.type('#password', AWS_PASSWORD);

        await page.waitForSelector('#signin_button', { timeout: 20000 });
        await page.click('#signin_button');

        await page.waitForFunction(() => window.location.href.includes("console.aws.amazon.com"), { timeout: 30000 });

        console.log("Login na AWS realizado com sucesso");
        return true;
    } catch (error) {
        console.error("Falha no login da AWS:", error);
        return false;
    }
}

/**
 * Fluxo principal para capturar o checkpoint da AWS e enviar a imagem via WhatsApp.
 */
async function checkAWSCheckpointAndSend() {
    const browser = await puppeteer.launch({
        headless: true,
        executablePath: browserGC,
        defaultViewport: null,
        args: [
            '--no-sandbox',
            '--disable-setuid-sandbox',
            '--window-size=1920,1080',
            '--disable-infobars',
            '--disable-blink-features=AutomationControlled'
        ]
    });

    const page = await browser.newPage();
    await page.setViewport({ width: 1920, height: 1080 });

    try {
        await page.goto(AWS_SIGNIN_URL, { waitUntil: 'networkidle2' });
        await wait(10000);
        const loggedIn = await loginAWS(page);
        if (!loggedIn) {
            console.error("Não foi possível logar na AWS. Abortando checkpoint.");
            return;
        }
        await wait(10000);
        await page.goto(AWS_TARGET_URL, { waitUntil: 'networkidle2' });
        await wait(10000);

        await page.evaluate(() => {
            document.body.style.zoom = '75%';
        });
        await wait(2000);
        await acceptCookiesIfPresent(page);

        const imgDir = path.dirname(AWS_IMG_PATH);
        if (!fs.existsSync(imgDir)) {
            fs.mkdirSync(imgDir, { recursive: true });
        }
        await page.screenshot({ path: AWS_IMG_PATH, fullPage: true });
        console.log(`✅ Checkpoint salvo em: ${AWS_IMG_PATH}`);
        await sendImageToWhatsAppAWS();

    } catch (error) {
        console.error("Erro ao capturar checkpoint na AWS:", error);
    } finally {
        await browser.close();
    }
}

/**
 * Verifica se o botão "Accept all cookies" está presente e clica nele.
 */
async function acceptCookiesIfPresent(page) {
    try {
        await page.waitForSelector('[data-id="awsccc-cb-btn-accept"]', { timeout: 5000 });
        await page.evaluate(() => {
            const btn = document.querySelector('[data-id="awsccc-cb-btn-accept"]');
            if (btn) {
                btn.scrollIntoView();
                btn.click();
            }
        });
        console.log("Botão de Accept Cookies encontrado e clicado.");
        await wait(2000);
    } catch (error) {
        console.log("Botão de Accept Cookies não encontrado ou ocorreu erro:", error);
    }
}

/**
 * Envia a imagem do checkpoint da AWS para o grupo do WhatsApp.
 */
async function sendImageToWhatsAppAWS() {
    console.log(`Preparando para enviar checkpoint da AWS para o grupo ${AWS_CHAT_ID}`);
    if (!fs.existsSync(AWS_IMG_PATH)) {
        console.log('❌ Arquivo de imagem não encontrado!');
        return;
    }
    try {
        const media = MessageMedia.fromFilePath(AWS_IMG_PATH);
        const dataHora = new Date().toLocaleTimeString('pt-br', {
            timeZone: "America/Sao_Paulo",
            hour: '2-digit',
            minute: '2-digit',
            hour12: false
        });
        const mensagem = `Checkpoint ${dataHora} - AWS\n\nEquipe BOC`;
        console.log('Enviando imagem e mensagem...');
        await client.sendMessage(AWS_CHAT_ID, media, { caption: mensagem });
        console.log(`✅ Checkpoint da AWS enviado com sucesso para ${AWS_CHAT_ID}!`);
        // Aguarda 3 segundos para garantir o envio antes de encerrar
        await wait(3000);
        await client.destroy();
        process.exit(0);
    } catch (err) {
        console.error('❌ Erro ao enviar imagem:', err);
    }
}
