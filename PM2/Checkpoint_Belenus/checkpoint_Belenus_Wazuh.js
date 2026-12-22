/**
 * APIs importadas para a execução do código
 */
require('module').globalPaths.push('../../node_modules');
const puppeteer = require('puppeteer');
const fs = require('fs');
const path = require('path');
const http = require('http');
const dotenv = require('dotenv');

/**
 * Carregar variáveis de ambiente do arquivo .env
 */
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

/**
 * Configurações específicas da BELENUS
 */
const BELENUS_WAZUH_URL = (process.env.WAZUH_BELENUS_URL || '').trim();
const BELENUS_USERNAME = process.env.WAZUH_BELENUS_USERNAME;
const BELENUS_PASSWORD = process.env.WAZUH_BELENUS_PASSWORD;
const BELENUS_IMG_PATH = path.join(__dirname, 'img', 'Checkpoint_Belenus_Wazuh.png');
const BELENUS_CHAT_ID = process.env.WHATSAPP_GRUPO_BELENUS_WAZUH;
const INTERNAL_GRUPO = process.env.WHATSAPP_GRUPO_CONTROLE;

/**
 * Iniciar o processamento imediatamente
 */
console.log('🟩 Iniciando o checkpoint da BELENUS...');
checkBELENUSCheckpointAndSend()
    .then(() => console.log('🟩 Checkpoint concluído.'))
    .catch(error => console.error('🔴 Erro na execução do checkpoint:', error));

/**
 * Função auxiliar para aguardar um determinado tempo (em ms)
 */
function wait(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

function threatHunterUrlForLastSixHours() {
    const targetUrl = new URL(BELENUS_WAZUH_URL);
    let fragment = targetUrl.hash || '#/overview/?tab=general&tabView=dashboard';
    const sixHourRange = 'time:(from:now-6h,to:now)';

    if (/time:\(from:[^)]*\)/.test(fragment)) {
        fragment = fragment.replace(/time:\(from:[^)]*\)/, sixHourRange);
    } else {
        const globalState = `_g=(filters:!(),refreshInterval:(pause:!t,value:0),${sixHourRange})`;
        fragment += `${fragment.includes('?') ? '&' : '?'}${globalState}`;
    }

    targetUrl.hash = fragment;
    return targetUrl.toString();
}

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
 * Enviar texto pelo WhatsApp
 */
function enqueueMessage({ chatId, message }) {
    enviarParaApi({
        groupId: chatId,
        message: message,
        tipo: 2
    })
        .then(() => console.log(`Mensagem WhatsApp enviada para ${chatId}`))
        .catch(err => console.error(`Erro ao enviar mensagem WhatsApp:`, err));
}

/**
 * Enviar mensagem com imagem
 */
async function enviarMensagem(screenshotPath, captionMessage, chatId, tentativas = 3) {
    let ultimoErro;
    for (let i = 0; i < tentativas; i++) {
        try {
            await enviarParaApi({
                groupId: chatId,
                message: captionMessage,
                imagePath: screenshotPath,
                tipo: 1
            });
            console.log(`Imagem WhatsApp enviada para ${chatId}`);
            return;
        } catch (error) {
            ultimoErro = error;
            console.error(`Tentativa WhatsApp ${i+1} falhou`, error);
            if (i === tentativas - 1) console.error("Todas falharam.");
            else await wait(3000);
        }
    }
    throw ultimoErro;
}

/**
 * CHECKPOINT – ACESSAR THREAT HUNTER DO WAZUH 4.12
 */
async function checkBELENUSCheckpointAndSend() {

    const missingConfig = [
        ['WAZUH_BELENUS_URL', BELENUS_WAZUH_URL],
        ['WAZUH_BELENUS_USERNAME', BELENUS_USERNAME],
        ['WAZUH_BELENUS_PASSWORD', BELENUS_PASSWORD],
        ['WHATSAPP_GRUPO_BELENUS_WAZUH', BELENUS_CHAT_ID]
    ].filter(([, value]) => !value).map(([name]) => name);

    if (missingConfig.length) {
        throw new Error(`Variáveis de ambiente ausentes: ${missingConfig.join(', ')}`);
    }

    let wazuhOrigin;
    try {
        wazuhOrigin = new URL(BELENUS_WAZUH_URL).origin;
    } catch {
        throw new Error('WAZUH_BELENUS_URL precisa ser uma URL completa e válida do Threat Hunter.');
    }
    if (!['http:', 'https:'].includes(new URL(BELENUS_WAZUH_URL).protocol)) {
        throw new Error('WAZUH_BELENUS_URL precisa começar com http:// ou https://.');
    }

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
         * Acessa o Threat Hunter. O Wazuh redireciona para o login quando
         * ainda não existe uma sessão autenticada.
         */
        await page.goto(threatHunterUrlForLastSixHours(), {
            waitUntil: 'networkidle0',
            timeout: 120000
        });

        const passwordSelector = 'input[data-test-subj="password"], input[name="password"], input#password, input[type="password"]';
        const usernameSelector = 'input[data-test-subj="user-name"], input[name="username"], input[name="user"], input#username, input[autocomplete="username"], input[type="email"], input[type="text"]';
        const passwordField = await page.$(passwordSelector);

        if (passwordField) {
            const usernameField = await page.$(usernameSelector);
            if (!usernameField) {
                throw new Error(`Campo de usuário não encontrado na tela de login do Wazuh (${page.url()}).`);
            }

            await usernameField.type(BELENUS_USERNAME, { delay: 50 });
            await passwordField.type(BELENUS_PASSWORD, { delay: 50 });

            const submitButton = await page.$(
                'button[data-test-subj="submit"], form button[type="submit"], input[type="submit"]'
            );
            if (submitButton) await submitButton.click();
            else await passwordField.press('Enter');

            console.log("🟩 Login enviado, aguardando confirmação do Wazuh...");
            try {
                await page.waitForFunction((selector) => {
                    const fields = [...document.querySelectorAll(selector)];
                    return fields.every((field) => {
                        const style = window.getComputedStyle(field);
                        return !field.getClientRects().length || style.visibility === 'hidden' || style.display === 'none';
                    });
                }, { timeout: 30000 }, passwordSelector);
            } catch {
                const loginError = await page.evaluate(() => {
                    const selectors = '[role="alert"], [data-test-subj*="error"], .euiFormErrorText, .euiCallOut--danger';
                    return [...document.querySelectorAll(selectors)]
                        .map((element) => element.textContent.trim())
                        .filter(Boolean)
                        .join(' | ')
                        .slice(0, 300);
                }).catch(() => '');
                const detail = loginError ? ` Mensagem do Wazuh: ${loginError}` : ' Confira usuário e senha no .env do servidor.';
                throw new Error(`O Wazuh continua exibindo o formulário de login após a tentativa (${page.url()}).${detail}`);
            }
            await wait(1500);
        } else {
            const currentPath = new URL(page.url()).pathname.toLowerCase();
            if (/login|auth/.test(currentPath)) {
                throw new Error(`Página de autenticação do Wazuh carregada sem formulário de usuário e senha (${page.url()}).`);
            }
            console.log("🟩 Nenhum formulário de login visível; continuando para validar a sessão.");
        }

        /**
         * Wazuh 4.12 → sempre carregar o dashboard antes do Threat Hunter
         */
        await page.goto(new URL('/app/wz-home', wazuhOrigin).toString(), {
            waitUntil: 'networkidle0',
            timeout: 90000
        });
        if (await page.$(passwordSelector)) {
            throw new Error(`O Wazuh voltou para o login ao abrir a página inicial (${page.url()}).`);
        }

        console.log("🟩 Dashboard carregado, indo para Threat Hunter...");

        /**
         * URL correta do Threat Hunter no Wazuh 4.12
         */
        await page.goto(threatHunterUrlForLastSixHours(), {
            waitUntil: 'networkidle0',
            timeout: 120000
        });
        if (await page.$(passwordSelector)) {
            throw new Error(`O Wazuh voltou para o login ao abrir o Threat Hunter (${page.url()}).`);
        }

        /**
         * Aguardar renderização final
         */
        await wait(8000);

        /**
         * Este seletor é o que SEMPRE existe no 4.12
         */
        await page.waitForSelector('.euiLoadingSpinner', { hidden: true, timeout: 60000 });

        console.log("🟩 Threat Hunter carregado sem crash.");


        /**
         * SALVAR PRINT
         */
        const imgDir = path.dirname(BELENUS_IMG_PATH);
        if (!fs.existsSync(imgDir)) fs.mkdirSync(imgDir, { recursive: true });

        await page.screenshot({
            path: BELENUS_IMG_PATH,
            fullPage: true
        });

        console.log(`📸 Screenshot salvo em ${BELENUS_IMG_PATH}`);

        /**
         * Enviar pelo WhatsApp
         */
        await sendImageToWhatsAppBELENUS();

        try { await browser.close(); } catch {}

    } catch (error) {

        console.error("🔴 Erro ao capturar Threat Hunter:", error);

        enqueueMessage({
            chatId: INTERNAL_GRUPO,
            message: `❌ Erro Threat Hunter: ${error.message}`
        });

        try { await browser.close(); } catch {}
        throw error;
    }
}

/**
 * Envia a imagem para o WhatsApp
 */
async function sendImageToWhatsAppBELENUS() {
    console.log(`Enviando checkpoint BELENUS para ${BELENUS_CHAT_ID}`);

    if (!fs.existsSync(BELENUS_IMG_PATH)) {
        throw new Error(`Arquivo do checkpoint não encontrado: ${BELENUS_IMG_PATH}`);
    }

    const mensagem = `*Checkpoint - WAZUH [BELENUS]*\n\n⏱️ Período das últimas 6 horas.\n\n*Equipe SOC*\n*Core | Technologies*`;

    await enviarMensagem(BELENUS_IMG_PATH, mensagem, BELENUS_CHAT_ID);
    console.log("Imagem enviada com sucesso!");
}
