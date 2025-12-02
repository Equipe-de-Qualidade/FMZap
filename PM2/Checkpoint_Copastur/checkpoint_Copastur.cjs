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
 * Configurações específicas da COPASTUR
 */
const COPASTUR_WAZUH_URL = process.env.WAZUH_COPASTUR_URL;
const COPASTUR_USERNAME = process.env.WAZUH_COPASTUR_USERNAME;
const COPASTUR_PASSWORD = process.env.WAZUH_COPASTUR_PASSWORD;
const COPASTUR_IMG_PATH = path.join(__dirname, 'img', 'Checkpoint_Copastur.png');
const COPASTUR_CHAT_ID = process.env.WHATSAPP_GRUPO_Copastur;
const INTERNAL_GRUPO = process.env.WHATSAPP_GRUPO_CONTROLE;

// URLs usadas no fluxo (por padrão apontam para o servidor Wazuh local configurado em .env)
const COPASTUR_SIGNIN_URL = process.env.COPASTUR_SIGNIN_URL || COPASTUR_WAZUH_URL;
const COPASTUR_TARGET_URL = process.env.COPASTUR_TARGET_URL || COPASTUR_WAZUH_URL;



/**
 * Iniciar o processamento imediatamente
 */
console.log('🟩 Iniciando o checkpoint da COPASTUR...');
checkCOPASTURCheckpointAndSend()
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
const TELEGRAM_GRUPO_COPASTUR = process.env.TELEGRAM_GRUPO_COPASTUR;
const TELEGRAM_INTERNAL_GRUPO = process.env.TELEGRAM_GRUPO_CONTROLE;
const telegramApiPort = process.env.API_PORT_TELEGRAM || 3242;

/**
 * Realiza o login na COPASTUR utilizando a nova experiência.
 */
async function loginCOPASTUR(page) {
    try {
        await page.waitForSelector('#username', { timeout: 30000 });
        await page.type('#username', COPASTUR_USERNAME, { delay: 50 });

        await page.waitForSelector('#password', { timeout: 30000 });
        await page.type('#password', COPASTUR_PASSWORD, { delay: 50 });

        // Clique no botão de login e aguarde navegação completa (ajusta para a UI do Wazuh local)
        const signinSelector = '#signin_button';
        await page.waitForSelector(signinSelector, { timeout: 30000 });

        await Promise.all([
            page.click(signinSelector),
            page.waitForNavigation({ timeout: 30000, waitUntil: 'networkidle2' })
        ]);

        // Verifica se houve mudança de URL ou desaparecimento do campo de usuário
        const stillOnLogin = await page.$('#username');
        if (stillOnLogin) {
            throw new Error('Não conseguiu efetuar login (ainda na tela de login)');
        }

        console.log('Login na COPASTUR (Wazuh) realizado com sucesso');
        return true;
    } catch (error) {
        console.error('Falha no login da COPASTUR (Wazuh):', error);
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
                groupId: TELEGRAM_GRUPO_COPASTUR,
                message: captionMessage,
                imagePath: screenshotPath,
                tipo: 1
            });
            console.log(`✅ Mensagem Telegram enviada para o grupo ${TELEGRAM_GRUPO_COPASTUR} com a legenda: ${captionMessage}`);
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
 * Fluxo principal para capturar o checkpoint da COPASTUR e enviar a imagem via WhatsApp.
 */
async function checkCOPASTURCheckpointAndSend() {
    const browser = await puppeteer.launch({
        headless: false,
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
        const response = await page.goto(COPASTUR_SIGNIN_URL, { waitUntil: 'networkidle2' });
        if (!response || !response.ok()) {
            console.error("❌ Erro ao conectar na AWS");
            throw new Error("Erro ao conectar na AWS");
        }

        await wait(10000);
        const loggedIn = await loginCOPASTUR(page);

        if (!loggedIn) {
            console.error("Não foi possível logar na COPASTUR. Abortando checkpoint.");
            const message = `❌ Não foi possível logar na COPASTUR. Abortando checkpoint.`;
            enqueueMessage({ chatId: INTERNAL_GRUPO, message });
            return;
        }

        await wait(10000);
        await page.goto(COPASTUR_TARGET_URL, { waitUntil: 'networkidle2' });
        await wait(10000);

        await page.evaluate(() => {
            document.body.style.zoom = '75%';
        });
        await wait(2000);
        await acceptCookiesIfPresent(page);

        const imgDir = path.dirname(COPASTUR_IMG_PATH);
        if (!fs.existsSync(imgDir)) {
            fs.mkdirSync(imgDir, { recursive: true });
        }

        await page.screenshot({ path: COPASTUR_IMG_PATH, fullPage: true });
        console.log(`✅ Checkpoint salvo em: ${COPASTUR_IMG_PATH}`);
        await sendImageToWhatsAppCOPASTUR();

    } catch (error) {
        console.error("Erro ao capturar checkpoint na COPASTUR:", error);
        const message = `❌ Erro ao capturar checkpoint na COPASTUR: ${error.message}`;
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
 * Envia a imagem do checkpoint da COPASTUR para o grupo do WhatsApp.
 */
async function sendImageToWhatsAppCOPASTUR() {
    console.log(`Preparando para enviar checkpoint da COPASTUR para o grupo ${COPASTUR_CHAT_ID}`);
    if (!fs.existsSync(COPASTUR_IMG_PATH)) {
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

        await enviarMensagem(COPASTUR_IMG_PATH, mensagem, COPASTUR_CHAT_ID);
        console.log(`✅ Checkpoint da COPASTUR enviado com sucesso para ${COPASTUR_CHAT_ID}!`);
    } catch (err) {
        console.error('❌ Erro ao enviar imagem:', err);
        const message = `❌ Erro ao enviar imagem do checkpoint da COPASTUR: ${err.message}`;
        enqueueMessage({ chatId: INTERNAL_GRUPO, message });
    }
}
