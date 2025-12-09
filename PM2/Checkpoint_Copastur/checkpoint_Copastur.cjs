/**
 * APIs importadas para a execução do código
 */
require('module').globalPaths.push('../../node_modules');
const os = require('os');
const puppeteer = require('puppeteer');
const axios = require('axios');
const fs = require('fs');
const path = require('path');
const http = require('http');
const dotenv = require('dotenv');

/**
 * Carregar variáveis de ambiente do arquivo .env
 */
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

/**
 * Configurações específicas da COPASTUR
 */
const COPASTUR_WAZUH_URL = process.env.WAZUH_COPASTUR_URL;
const COPASTUR_USERNAME = process.env.WAZUH_COPASTUR_USERNAME;
const COPASTUR_PASSWORD = process.env.WAZUH_COPASTUR_PASSWORD;
const COPASTUR_IMG_PATH = path.join(__dirname, 'img', 'Checkpoint_Copastur.png');
const COPASTUR_CHAT_ID = process.env.WHATSAPP_GRUPO_Copastur;
const INTERNAL_GRUPO = process.env.WHATSAPP_GRUPO_CONTROLE;

/**
 * Iniciar o processamento imediatamente
 */
console.log('🟩 Iniciando o checkpoint da COPASTUR...');
checkCOPASTURCheckpointAndSend()
    .then(() => console.log('🟩 Checkpoint concluído.'))
    .catch(error => console.error('🔴 Erro na execução do checkpoint:', error));

/**
 * Função auxiliar para aguardar um determinado tempo (em ms)
 */
function wait(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * Configurações do Teams
 */
const TEAMS_API_PORT = process.env.API_PORT_TEAMS || 3250;
const TEAMS_API_TOKEN = process.env.API_TOKEN_TEAMS;

/**
 * Configurações do Telegram
 */
const TELEGRAM_GRUPO_COPASTUR = process.env.TELEGRAM_GRUPO_COPASTUR;
const TELEGRAM_INTERNAL_GRUPO = process.env.TELEGRAM_GRUPO_CONTROLE;
const telegramApiPort = process.env.API_PORT_TELEGRAM || 3242;

/**
 * Função para enviar mensagem para a API WhatsApp
 */
async function enviarParaApi(data) {
    return new Promise((resolve, reject) => {
        const jsonData = JSON.stringify(data);

        const apiToken = process.env.API_TOKEN;

        const options = {
            hostname: 'localhost',
            port: 3241,
            path: '/',
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Content-Length': Buffer.byteLength(jsonData),
                'X-API-Token': apiToken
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

        req.on('error', (error) => reject(error));

        req.write(jsonData);
        req.end();
    });
}

/**
 * Função para enviar mensagem para Telegram
 */
async function enviarParaApiTelegram(data) {
    return new Promise((resolve, reject) => {
        const jsonData = JSON.stringify(data);
        const apiToken = process.env.API_TOKEN;

        const options = {
            hostname: 'localhost',
            port: telegramApiPort,
            path: '/',
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Content-Length': Buffer.byteLength(jsonData),
                'X-API-Token': apiToken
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
                        reject(new Error(response.error || 'Erro ao enviar mensagem Telegram'));
                    }
                } catch (error) {
                    reject(error);
                }
            });
        });

        req.on('error', (error) => reject(error));

        req.write(jsonData);
        req.end();
    });
}

/**
 * Enviar texto (WhatsApp + Telegram)
 */
function enqueueMessage({ chatId, message }) {
    enviarParaApi({
        groupId: chatId,
        message: message,
        tipo: 1
    })
        .then(() => console.log(`Mensagem WhatsApp enviada para ${chatId}`))
        .catch(err => console.error(`Erro ao enviar mensagem WhatsApp:`, err));

    enviarParaApiTelegram({
        groupId: TELEGRAM_INTERNAL_GRUPO,
        message: message,
        tipo: 1
    })
        .then(() => console.log(`Mensagem Telegram enviada para ${TELEGRAM_INTERNAL_GRUPO}`))
        .catch(err => console.error(`Erro ao enviar mensagem Telegram:`, err));
}

/**
 * Enviar mensagem com imagem
 */
async function enviarMensagem(screenshotPath, captionMessage, chatId, tentativas = 3) {
    for (let i = 0; i < tentativas; i++) {
        try {
            await enviarParaApi({
                groupId: chatId,
                message: captionMessage,
                imagePath: screenshotPath,
                tipo: 1
            });
            console.log(`Imagem WhatsApp enviada para ${chatId}`);
            break;
        } catch (error) {
            console.error(`Tentativa WhatsApp ${i+1} falhou`, error);
            if (i === tentativas - 1) console.error("Todas falharam.");
            else await wait(3000);
        }
    }

    for (let i = 0; i < tentativas; i++) {
        try {
            await enviarParaApiTelegram({
                groupId: TELEGRAM_GRUPO_COPASTUR,
                message: captionMessage,
                imagePath: screenshotPath,
                tipo: 1
            });
            console.log(`Imagem Telegram enviada para ${TELEGRAM_GRUPO_COPASTUR}`);
            break;
        } catch (error) {
            console.error(`Tentativa Telegram ${i+1} falhou`, error);
            if (i === tentativas - 1) console.error("Todas falharam.");
            else await wait(3000);
        }
    }
}

/**
 * CHECKPOINT – ACESSAR THREAT HUNTER DO WAZUH 4.12
 */
async function checkCOPASTURCheckpointAndSend() {

    process.on("unhandledRejection", (reason) => {
        console.error("⚠ UnhandledRejection:", reason);
    });

    process.on("uncaughtException", (err) => {
        console.error("⚠ UncaughtException:", err);
    });

    /**
     * Puppeteer – Configuração para evitar crash no Threat Hunter
     */
    const browser = await puppeteer.launch({
        headless: true,
        ignoreHTTPSErrors: true,
        args: [
            '--no-sandbox',
            '--disable-setuid-sandbox',

            '--ignore-certificate-errors',
            '--allow-insecure-localhost',

            '--disable-gpu',
            '--disable-webgl',
            '--disable-webgl2',
            '--disable-accelerated-2d-canvas',
            '--disable-software-rasterizer',

            '--disable-dev-shm-usage',

            '--no-default-browser-check',
            '--no-first-run',
            '--disable-features=IsolateOrigins,site-per-process'
        ]
    });

    const page = await browser.newPage();

    page.on("pageerror", (err) => console.error("⚠ Erro no carregamento da página:", err));
    page.on("error", (err) => console.error("⚠ Erro do Puppeteer:", err));

    await page.setViewport({ width: 1920, height: 1080 });

    try {
        /**
         * LOGIN NO WAZUH – Fluxo compatível com Wazuh 4.12
         */
        await page.goto(`${COPASTUR_WAZUH_URL}login`, {
            waitUntil: 'networkidle0',
            timeout: 90000
        });

        await page.type('input[data-test-subj="user-name"]', COPASTUR_USERNAME, { delay: 50 });
        await page.type('input[data-test-subj="password"]', COPASTUR_PASSWORD, { delay: 50 });

        await page.click('button[data-test-subj="submit"]');
        console.log("🟩 Login efetuado, aguardando criação da sessão...");

        /**
         * ESSENCIAL: aguardar sessão inicial
         */
        await wait(5000);

        /**
         * Wazuh 4.12 → sempre carregar o dashboard antes do Threat Hunter
         */
        await page.goto(`${COPASTUR_WAZUH_URL}app/wz-home`, {
            waitUntil: 'networkidle0',
            timeout: 90000
        });

        console.log("🟩 Dashboard carregado, indo para Threat Hunter...");

        /**
         * URL correta do Threat Hunter no Wazuh 4.12
         */
        await page.goto(`${COPASTUR_WAZUH_URL}threat-hunting#/overview/?tab=general&tabView=dashboard&_a=(filters:!(),query:(language:kuery,query:''))&_g=(filters:!(),refreshInterval:(pause:!t,value:0),time:(from:now-6h,to:now))`, {
            waitUntil: 'networkidle0',
            timeout: 120000
        });

        /**
         * Aguardar renderização final
         */
        await wait(8000);

        /**
         * Este seletor é o que SEMPRE existe no 4.12
         */
        await page.waitForSelector('.euiLoadingSpinner', { hidden: true }, { timeout: 60000 });

        console.log("🟩 Threat Hunter carregado sem crash.");


        /**
         * SALVAR PRINT
         */
        const imgDir = path.dirname(COPASTUR_IMG_PATH);
        if (!fs.existsSync(imgDir)) fs.mkdirSync(imgDir, { recursive: true });

        await page.screenshot({
            path: COPASTUR_IMG_PATH,
            fullPage: true
        });

        console.log(`📸 Screenshot salvo em ${COPASTUR_IMG_PATH}`);

        /**
         * Enviar WhatsApp/Telegram
         */
        await sendImageToWhatsAppCOPASTUR();

        try { await browser.close(); } catch {}

    } catch (error) {

        console.error("🔴 Erro ao capturar Threat Hunter:", error);

        enqueueMessage({
            chatId: INTERNAL_GRUPO,
            message: `❌ Erro Threat Hunter: ${error.message}`
        });

        try { await browser.close(); } catch {}

        return;
    }
}

/**
 * Envia a imagem para o WhatsApp
 */
async function sendImageToWhatsAppCOPASTUR() {
    console.log(`Enviando checkpoint COPASTUR para ${COPASTUR_CHAT_ID}`);

    if (!fs.existsSync(COPASTUR_IMG_PATH)) {
        console.log('❌ Arquivo não encontrado.');
        return;
    }

    try {
        const dataHora = new Date().toLocaleTimeString('pt-br', {
            timeZone: "America/Sao_Paulo",
            hour: '2-digit',
            minute: '2-digit',
            hour12: false
        });

        const mensagem = `*Checkpoint - WAZUH [COPASTUR]*⏱️ Período das últimas 6 horas.\n\n*Equipe BOC*\n*Core | Technolgies*`;

        await enviarMensagem(COPASTUR_IMG_PATH, mensagem, COPASTUR_CHAT_ID);
        console.log("Imagem enviada com sucesso!");

    } catch (err) {
        console.error("Erro ao enviar imagem:", err);
        enqueueMessage({
            chatId: INTERNAL_GRUPO,
            message: `❌ Erro ao enviar imagem: ${err.message}`
        });
    }
}
