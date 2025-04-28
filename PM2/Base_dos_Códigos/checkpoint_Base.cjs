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
fs.mkdirSync(sessionDir, { recursive: true });

/**
 * Configurações do Zabbix
*/
const Nome_Cliente = "";
const ZABBIX_LOGIN_URL = "";
const ZABBIX_DASHBOARD_URL = "";
const USERNAME = "";
const PASSWORD = "";
const INTERNAL_GRUPO = ''; // Grupo interno para mensagens de erro
const Whatapp_Cliente = '';    // Grupo_NIPPO para alertas

/*
* Função para detectar caminhos dos navegadores com fallback
*/
function getBrowserPaths() {
   const platform = os.platform();
   const paths = [];

   if (platform === 'win32') {
       paths.push(
           'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
           'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
           'C:\\Users\\' + os.userInfo().username + '\\AppData\\Local\\Chromium\\Application\\chrome.exe'
       );
   } else if (platform === 'linux') {
       paths.push(
           '/usr/bin/google-chrome',
           '/usr/bin/microsoft-edge',
           '/usr/bin/chromium-browser'
       );
   } else {
       throw new Error('Sistema operacional não suportado.');
   }

   return paths;
}

/**
* Inicialização do Browser com fallback
*/
async function startBrowser() {
   const browserPaths = getBrowserPaths();
   let lastError = null;

   for (const path of browserPaths) {
       try {
           const browser = await puppeteer.launch({
               headless: true,
               executablePath: path,
               args: [
                   '--no-sandbox',
                   '--disable-setuid-sandbox',
                   '--window-size=1920,1080'
               ],
               defaultViewport: null
           });
           console.log(`✅ Navegador iniciado: ${path}`);
           return browser;
       } catch (error) {
           console.warn(`❌ Falha em ${path}: ${error.message}`);
           lastError = error;
       }
   }

   throw new Error(`❌ Todos os navegadores falharam. Último erro: ${lastError?.message}`);
}

/**
* Inicializando o cliente do WhatsApp Web com fallback automático
*/
const client = new Client({
   authStrategy: new LocalAuth({ dataPath: sessionDir }),
   puppeteer: {
       headless: true,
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
        console.log(`🟩 Iniciando o checkpoint da ${Nome_Cliente}...`);
        await checkpointZabbix();
        await Finishscript();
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
 * Função para enviar mensagem ao WhatsApp
 */
async function enviarMensagem(media, captionMessage, tentativas = 3) {
    for (let i = 0; i < tentativas; i++) {
        try {
            await client.sendMessage(Grupo_UP, media, { caption: captionMessage });
            console.log(`✅ Mensagem enviada para o grupo ${Grupo_UP} com a legenda: ${captionMessage}`);
            return;
        } catch (error) {
            console.error(`⚠️ Tentativa ${i+1} falhou:`, error);
            await new Promise(resolve => setTimeout(resolve, 3000));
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
            await client.sendMessage(Grupo_UP, message);
            console.log(`✅ Mensagem enviada para o grupo ${Grupo_UP}: ${message}`);
            return;
        } catch (error) {
            console.error(`⚠️ Tentativa ${i+1} falhou:`, error);
            const messageErro = "⚠️ Ocorreu um erro ao enviar a mensagem. Verifique o sistema.";
            enqueueMessage({ chatId: INTERNAL_GRUPO, message: messageErro });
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
        enqueueMessage({ chatId: INTERNAL_GRUPO, message });
        console.log('🛑 Erro de conexão com o Zabbix detectado. Enviando mensagem e interrompendo execução.');
        setTimeout(() => client.destroy(), 3000);
        return false;
    }
}

/**
 * Função para realizar o checkpoint no Zabbix e enviar o print via WhatsApp
 */
async function checkpointZabbix() {
    const isConnected = await checkZabbixConnection();
    if (!isConnected) return;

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
        const screenshotPath = path.join(imgDir, 'print_checkpoint_up.png');
        await page.screenshot({
            path: screenshotPath,
            clip: { x: 0, y: 0, width: 1920, height: 1080 }
        });
        console.log(`✅ Print salvo em ${screenshotPath}`);

        const horaExecucao = new Date().toLocaleTimeString('pt-br', { hour: '2-digit', minute: '2-digit', hour12: false });
        const captionMessage = `Checkpoint ${horaExecucao} - Alertas Gerais, ControlM e Firewalls\n\nEquipe BOC`;
        const media = MessageMedia.fromFilePath(screenshotPath);

        await enviarMensagem(media, captionMessage);

    } catch (error) {
        console.error("⚠️ Erro durante o checkpoint do Zabbix:", error);
        const message = "⚠️ Erro ao conectar no site do Zabbix da UP. Verifique o sistema.";
        enqueueMessage({ chatId: INTERNAL_GRUPO, message });
        console.error('🛑 Erro de execução detectado. Enviando mensagem e interrompendo execução.');
    } finally {
        await browser.close();
        console.log('🛑 Processo de print/checkpoint encerrado.');
    }
}

async function Finishscript() {
    console.log('Finalizando os processos...');
    await client.destroy();
    console.log('Guia do whatsapp foi fechada com sucesso');
    console.log('Script finalizando em 3...');
    process.exit(30000);
}

client.initialize();