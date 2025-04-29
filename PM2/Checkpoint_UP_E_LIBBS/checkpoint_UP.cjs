/**
 * APIs importadas para a execução do código
 */
require('module').globalPaths.push('../../node_modules');
const os = require('os');
const puppeteer = require('puppeteer');
const fs = require('fs');
const path = require('path');
const http = require('http');

/**
 * Configurações do Zabbix
 */
const ZABBIX_LOGIN_URL = "http://192.168.126.132/zabbix/index.php";
const ZABBIX_DASHBOARD_URL = "http://192.168.126.132/zabbix/zabbix.php?action=dashboard.view&ddreset=1";
const USERNAME = "altsecadmin";
const PASSWORD = "Core@2024";
const Grupo_UP = '120363395485533355@g.us';
const INTERNAL_GRUPO = '120363395485533355@g.us';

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
 * Função para enviar mensagem para a API WhatsApp
 */
async function enviarParaApi(data) {
    return new Promise((resolve, reject) => {
        const jsonData = JSON.stringify(data);
        
        const options = {
            hostname: 'localhost',
            port: 3000,
            path: '/',
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Content-Length': Buffer.byteLength(jsonData)
            }
        };
        
        const req = http.request(options, (res) => {
            let responseData = '';
            
            res.on('data', (chunk) => {
                responseData += chunk;
            });
            
            res.on('end', () => {
                try {
                    const response = JSON.parse(responseData);
                    if (response.success) {
                        resolve(response);
                    } else {
                        reject(new Error(response.error || 'Erro ao enviar mensagem'));
                    }
                } catch (error) {
                    reject(error);
                }
            });
        });
        
        req.on('error', (error) => {
            reject(error);
        });
        
        req.write(jsonData);
        req.end();
    });
}

/**
 * Função para envio de mensagens de texto
 */
function enqueueMessage({ chatId, message }) {
    enviarParaApi({
        groupId: chatId,
        message: message,
        tipo: 2
    })
    .then(() => console.log(`Mensagem enviada para ${chatId}`))
    .catch(err => console.error(`Erro ao enviar mensagem para ${chatId}:`, err));
}

/**
 * Função para enviar mensagem com imagem ao WhatsApp
 */
async function enviarMensagem(screenshotPath, captionMessage, tentativas = 3) {
    for (let i = 0; i < tentativas; i++) {
        try {
            await enviarParaApi({
                groupId: Grupo_UP,
                message: captionMessage,
                imagePath: screenshotPath,
                tipo: 1
            });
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
            await enviarParaApi({
                groupId: Grupo_UP,
                message: message,
                tipo: 2
            });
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

        await enviarMensagem(screenshotPath, captionMessage);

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

// Inicia o processo de checkpoint
console.log('🟩 Iniciando o checkpoint da UP Brasil...');
checkpointZabbix()
    .then(() => {
        console.log('🟩 Checkpoint concluído.');
    })
    .catch(error => {
        console.error('🔴 Erro na execução do checkpoint:', error);
    });