/**
 * APIs importadas para a execução do código
 */
require('module').globalPaths.push('../../node_modules');
const os = require('os');
const puppeteer = require('puppeteer');
const fs = require('fs');
const path = require('path');
const http = require('http');
const dotenv = require('dotenv');

// Carrega as variáveis de ambiente do arquivo .env
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

/**
 * Configurações específicas da LIBBS
 */
const LIBBS_SIGNIN_URL = "https://us-east-2.signin.aws.amazon.com/oauth?client_id=arn%3Aaws%3Asignin%3A%3A%3Aconsole%2Fcanvas&code_challenge=3q-gQ510uxdGe7iqxLZcFCXQTdtVoqW4GVbH_T8IPq0&code_challenge_method=SHA-256&response_type=code&redirect_uri=https%3A%2F%2Fconsole.aws.amazon.com%2Fconsole%2Fhome%3FhashArgs%3D%2523%26isauthcode%3Dtrue%26oauthStart%3D1739903593845%26state%3DhashArgsFromTB_us-east-2_5e33174176e041b7";
const LIBBS_TARGET_URL = "https://sa-east-1.console.aws.amazon.com/drs/home?region=sa-east-1#/sourceServers";
const LIBBS_ACCOUNT_ID = process.env.LIBBS_ACCOUNT_ID;
const LIBBS_USERNAME = process.env.LIBBS_USERNAME;
const LIBBS_PASSWORD = process.env.LIBBS_PASSWORD;
const LIBBS_IMG_PATH = path.join(__dirname, 'img', 'LIBBS_Checkpoint.png');
const LIBBS_CHAT_ID = process.env.WHATSAPP_GRUPO_LIBBS;
const INTERNAL_GRUPO = process.env.WHATSAPP_GRUPO_CONTROLE;



/**
 * Iniciar o processamento imediatamente
 */
console.log('🟩 Iniciando o checkpoint da LIBBS...');
checkLIBBSCheckpointAndSend()
    .then(() => {
        console.log('🟩 Checkpoint concluído.');
        process.exit(0);
    })
    .catch(error => {
        console.error('🔴 Erro na execução do checkpoint:', error);
        process.exit(1);
    });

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
const TELEGRAM_GRUPO_LIBBS = process.env.TELEGRAM_GRUPO_LIBBS;
const TELEGRAM_INTERNAL_GRUPO = process.env.TELEGRAM_GRUPO_CONTROLE;
const telegramApiPort = process.env.API_PORT_TELEGRAM || 3242;

/**
 * Realiza o login na LIBBS utilizando a nova experiência.
 */
async function loginLIBBS(page) {
    try {
        await page.waitForSelector('#account', { timeout: 30000 });
        await page.type('#account', LIBBS_ACCOUNT_ID);

        await page.waitForSelector('#username', { timeout: 30000 });
        await page.type('#username', LIBBS_USERNAME);

        await page.waitForSelector('#password', { timeout: 30000 });
        await page.type('#password', LIBBS_PASSWORD);

        await page.waitForSelector('#signin_button', { timeout: 30000 });
        await page.click('#signin_button');

        await page.waitForFunction(() => window.location.href.includes("console.aws.amazon.com"), { timeout: 30000 });

        console.log("Login na LIBBS realizado com sucesso");
        return true;
    } catch (error) {
        console.error("Falha no login da LIBBS:", error);
        return false;
    }
}

/**
 * Função para enviar mensagem para a API WhatsApp
 */
async function enviarParaApi(data) {
    return new Promise((resolve, reject) => {
        const jsonData = JSON.stringify(data);

        // Obtém o token da API do arquivo .env
        const apiToken = process.env.API_TOKEN;

        const options = {
            hostname: 'localhost',
            port: 3241,
            path: '/',
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Content-Length': Buffer.byteLength(jsonData),
                'X-API-Token': apiToken // Adiciona o token no cabeçalho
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
 * Função para enviar mensagem para a API Telegram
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
    // Enviar para WhatsApp
    enviarParaApi({
        groupId: chatId,
        message: message,
        tipo: 1
    })
        .then(() => console.log(`Mensagem WhatsApp enviada para ${chatId}`))
        .catch(err => console.error(`Erro ao enviar mensagem WhatsApp para ${chatId}:`, err));

    // Enviar para Telegram
    enviarParaApiTelegram({
        groupId: TELEGRAM_INTERNAL_GRUPO,
        message: message,
        tipo: 1
    })
        .then(() => console.log(`Mensagem Telegram enviada para ${TELEGRAM_INTERNAL_GRUPO}`))
        .catch(err => console.error(`Erro ao enviar mensagem Telegram para ${TELEGRAM_INTERNAL_GRUPO}:`, err));
}

/**
 * Função para enviar mensagem com imagem ao WhatsApp e Telegram
 */
async function enviarMensagem(screenshotPath, captionMessage, chatId, tentativas = 3) {
    // Enviar para WhatsApp
    for (let i = 0; i < tentativas; i++) {
        try {
            await enviarParaApi({
                groupId: chatId,
                message: captionMessage,
                imagePath: screenshotPath,
                tipo: 1
            });
            console.log(`✅ Mensagem WhatsApp enviada para o grupo ${chatId} com a legenda: ${captionMessage}`);
            break;
        } catch (error) {
            console.error(`⚠️ Tentativa WhatsApp ${i+1} falhou:`, error);
            if (i === tentativas - 1) {
                console.error("⚠️ Todas as tentativas WhatsApp falharam.");
            } else {
                await wait(3000);
            }
        }
    }

    // Enviar para Telegram
    for (let i = 0; i < tentativas; i++) {
        try {
            await enviarParaApiTelegram({
                groupId: TELEGRAM_GRUPO_LIBBS,
                message: captionMessage,
                imagePath: screenshotPath,
                tipo: 1
            });
            console.log(`✅ Mensagem Telegram enviada para o grupo ${TELEGRAM_GRUPO_LIBBS} com a legenda: ${captionMessage}`);
            break;
        } catch (error) {
            console.error(`⚠️ Tentativa Telegram ${i+1} falhou:`, error);
            if (i === tentativas - 1) {
                console.error("⚠️ Todas as tentativas Telegram falharam.");
            } else {
                await wait(3000);
            }
        }
    }
}

/**
 * Fluxo principal para capturar o checkpoint da LIBBS e enviar a imagem via WhatsApp.
 */
async function checkLIBBSCheckpointAndSend() {
    const browser = await puppeteer.launch({
        headless: true,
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
        const response = await page.goto(LIBBS_SIGNIN_URL, { waitUntil: 'networkidle2' });
        if (!response || !response.ok()) {
            console.error("❌ Erro ao conectar na AWS");
            throw new Error("Erro ao conectar na AWS");
        }

        await wait(10000);
        const loggedIn = await loginLIBBS(page);

        if (!loggedIn) {
            console.error("Não foi possível logar na LIBBS. Abortando checkpoint.");
            const message = `❌ Não foi possível logar na LIBBS. Abortando checkpoint.`;
            enqueueMessage({ chatId: INTERNAL_GRUPO, message });
            return;
        }

        await wait(10000);
        await page.goto(LIBBS_TARGET_URL, { waitUntil: 'networkidle2' });
        await wait(10000);

        await page.evaluate(() => {
            document.body.style.zoom = '75%';
        });
        await wait(2000);
        await acceptCookiesIfPresent(page);

        const imgDir = path.dirname(LIBBS_IMG_PATH);
        if (!fs.existsSync(imgDir)) {
            fs.mkdirSync(imgDir, { recursive: true });
        }

        await page.screenshot({ path: LIBBS_IMG_PATH, fullPage: true });
        console.log(`✅ Checkpoint salvo em: ${LIBBS_IMG_PATH}`);
        await sendImageToWhatsAppLIBBS();

    } catch (error) {
        console.error("Erro ao capturar checkpoint na LIBBS:", error);
        const message = `❌ Erro ao capturar checkpoint na LIBBS: ${error.message}`;
        enqueueMessage({ chatId: INTERNAL_GRUPO, message });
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
        const message = `⚠️ Botão de Accept Cookies não encontrado ou ocorreu erro: ${error.message}`;
        enqueueMessage({ chatId: INTERNAL_GRUPO, message });
    }
}

/**
 * Envia a imagem do checkpoint da LIBBS para o grupo do WhatsApp.
 */
async function sendImageToWhatsAppLIBBS() {
    console.log(`Preparando para enviar checkpoint da LIBBS para o grupo ${LIBBS_CHAT_ID}`);
    if (!fs.existsSync(LIBBS_IMG_PATH)) {
        console.log('❌ Arquivo de imagem não encontrado!');
        return;
    }

    try {
        const dataHora = new Date().toLocaleTimeString('pt-br', {
            timeZone: "America/Sao_Paulo",
            hour: '2-digit',
            minute: '2-digit',
            hour12: false
        });

        const mensagem = `Checkpoint ${dataHora} - AWS\n\nEquipe BOC`;
        console.log('Enviando imagem e mensagem...');

        await enviarMensagem(LIBBS_IMG_PATH, mensagem, LIBBS_CHAT_ID);
        console.log(`✅ Checkpoint da LIBBS enviado com sucesso para ${LIBBS_CHAT_ID}!`);
    } catch (err) {
        console.error('❌ Erro ao enviar imagem:', err);
        const message = `❌ Erro ao enviar imagem do checkpoint da LIBBS: ${err.message}`;
        enqueueMessage({ chatId: INTERNAL_GRUPO, message });
    }
}
