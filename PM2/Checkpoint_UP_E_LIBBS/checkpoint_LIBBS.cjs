require('module').globalPaths.push('../../node_modules');
const qrcode = require('qrcode-terminal');
const { Client, LocalAuth, MessageMedia } = require('whatsapp-web.js');
const puppeteer = require('puppeteer');
const fs = require('fs');
const path = require('path');

// Configurações de caminho
const sessionDir = path.join(__dirname, '../../.wwebjs_auth');
fs.mkdirSync(sessionDir, { recursive: true });

/**
 * Configurações específicas da LIBBS
 */
const LIBBS_SIGNIN_URL = "https://us-east-2.signin.aws.amazon.com/oauth?client_id=arn%3Aaws%3Asignin%3A%3A%3Aconsole%2Fcanvas&code_challenge=3q-gQ510uxdGe7iqxLZcFCXQTdtVoqW4GVbH_T8IPq0&code_challenge_method=SHA-256&response_type=code&redirect_uri=https%3A%2F%2Fconsole.aws.amazon.com%2Fconsole%2Fhome%3FhashArgs%3D%2523%26isauthcode%3Dtrue%26oauthStart%3D1739903593845%26state%3DhashArgsFromTB_us-east-2_5e33174176e041b7";
const LIBBS_TARGET_URL = "https://sa-east-1.console.aws.amazon.com/drs/home?region=sa-east-1#/sourceServers";
const LIBBS_ACCOUNT_ID = "348891279197";
const LIBBS_USERNAME = "monitoramento2.core";
const LIBBS_PASSWORD = "WsvRXv}]zeKGVY#]qps7";
const LIBBS_IMG_PATH = path.join(__dirname, 'img', 'LIBBS_Checkpoint.png');
const LIBBS_CHAT_ID = '120363395485533355@g.us';
const INTERNAL_GRUPO = '120363395485533355@g.us';

// Configuração robusta do cliente WhatsApp
const client = new Client({
    authStrategy: new LocalAuth({ 
        dataPath: sessionDir,
        clientId: 'libbs-checkpoint'
    }),
    puppeteer: {
        headless: 'new',
        args: [
            '--no-sandbox',
            '--disable-setuid-sandbox',
            '--disable-dev-shm-usage',
            '--single-process',
            '--no-zygote',
            '--disable-gpu'
        ],
        executablePath: process.env.PUPPETEER_EXECUTABLE_PATH || undefined
    },
    takeoverOnConflict: false,
    qrTimeoutMs: 60000,
    restartOnAuthFail: true
});

// Funções auxiliares melhoradas
function wait(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

async function safePageInteraction(page, action) {
    if (!page || page.isClosed()) {
        throw new Error('Página não disponível');
    }
    try {
        return await action();
    } catch (error) {
        console.error('Erro na interação com a página:', error);
        await page.screenshot({ path: 'error_interaction.png' });
        throw error;
    }
}

// Login LIBBS com tratamento robusto
async function loginLIBBS(page) {
    try {
        await safePageInteraction(page, async () => {
            await page.waitForSelector('#account', { timeout: 30000 });
            await page.type('#account', LIBBS_ACCOUNT_ID);
        });

        await safePageInteraction(page, async () => {
            await page.waitForSelector('#username', { timeout: 30000 });
            await page.type('#username', LIBBS_USERNAME);
        });

        await safePageInteraction(page, async () => {
            await page.waitForSelector('#password', { timeout: 30000 });
            await page.type('#password', LIBBS_PASSWORD);
        });

        await safePageInteraction(page, async () => {
            await page.waitForSelector('#signin_button', { timeout: 30000 });
            await page.click('#signin_button');
        });

        await safePageInteraction(page, async () => {
            await page.waitForFunction(
                () => window.location.href.includes("console.aws.amazon.com"), 
                { timeout: 45000 }
            );
        });

        console.log("Login na LIBBS realizado com sucesso");
        return true;
    } catch (error) {
        console.error("Falha no login da LIBBS:", error);
        await page.screenshot({ path: 'error_login.png' });
        await enqueueMessage({ 
            chatId: INTERNAL_GRUPO, 
            message: 'Erro ao carregar a página do AWS: ' + error.message 
        });
        return false;
    }
}

// Função para envio de mensagens com verificação de cliente
async function enqueueMessage({ chatId, message }) {
    try {
        if (!client.info) {
            throw new Error('Cliente WhatsApp não autenticado');
        }
        await client.sendMessage(chatId, message);
        console.log(`Mensagem enviada para ${chatId}`);
    } catch (err) {
        console.error(`Erro ao enviar mensagem para ${chatId}:`, err);
        throw err;
    }
}

// Fluxo principal com gerenciamento de recursos
async function checkLIBBSCheckpointAndSend() {
    let browser;
    let page;

    try {
        console.log('🟢 Iniciando navegador para LIBBS...');
        browser = await puppeteer.launch({
            headless: 'new',
            args: [
                '--no-sandbox',
                '--disable-setuid-sandbox',
                '--window-size=1920,1080',
                '--disable-infobars'
            ],
            timeout: 60000
        });

        page = await browser.newPage();
        await page.setDefaultNavigationTimeout(60000);
        await page.setViewport({ width: 1920, height: 1080 });

        // Verificação de página ativa
        page.on('close', () => {
            console.error('Página fechada inesperadamente!');
            throw new Error('Page closed during operation');
        });

        console.log('🌐 Navegando para AWS...');
        const response = await safePageInteraction(page, async () => {
            return await page.goto(LIBBS_SIGNIN_URL, { 
                waitUntil: 'networkidle2',
                timeout: 60000 
            });
        });

        if (!response || !response.ok()) {
            throw new Error(`Falha ao carregar página: ${response?.status()}`);
        }

        console.log('🔑 Realizando login...');
        const loggedIn = await loginLIBBS(page);
        if (!loggedIn) {
            throw new Error('Falha no login na LIBBS');
        }

        console.log('📊 Acessando dashboard...');
        await safePageInteraction(page, async () => {
            await page.goto(LIBBS_TARGET_URL, { waitUntil: 'networkidle2' });
            await wait(5000);
        });

        console.log('📸 Capturando screenshot...');
        await safePageInteraction(page, async () => {
            const imgDir = path.dirname(LIBBS_IMG_PATH);
            if (!fs.existsSync(imgDir)) {
                fs.mkdirSync(imgDir, { recursive: true });
            }

            await page.evaluate(() => {
                document.body.style.transform = 'scale(0.75)';
                document.body.style.transformOrigin = '0 0';
            });
            
            await page.screenshot({ 
                path: LIBBS_IMG_PATH, 
                fullPage: true,
                captureBeyondViewport: true
            });
        });

        console.log('📤 Enviando para WhatsApp...');
        await sendImageToWhatsAppLIBBS();

    } catch (error) {
        console.error('❌ Erro crítico:', error);
        
        // Tenta enviar mensagem de erro se o cliente estiver disponível
        if (client.info) {
            await enqueueMessage({ 
                chatId: INTERNAL_GRUPO, 
                message: `❌ Falha no checkpoint LIBBS: ${error.message}` 
            }).catch(e => console.error('Falha ao enviar mensagem de erro:', e));
        }
        
        // Tira print do erro se a página ainda existir
        if (page && !page.isClosed()) {
            await page.screenshot({ path: 'error_screenshot.png' });
        }
    } finally {
        if (browser) {
            await browser.close().catch(e => console.error('Erro ao fechar navegador:', e));
        }
    }
}

/**
 * Verifica se o botão "Accept all cookies" está presente e clica nele.
 */
async function acceptCookiesIfPresent(page) {
    try {
        await safePageInteraction(page, async () => {
            await page.waitForSelector('[data-id="awsccc-cb-btn-accept"]', { timeout: 5000 });
            const btn = await page.$('[data-id="awsccc-cb-btn-accept"]');
            if (btn) {
                await btn.click();
            }
        });
        console.log("Botão de Accept Cookies encontrado e clicado.");
        await wait(2000);
    } catch (error) {
        console.log("Botão de Accept Cookies não encontrado ou ocorreu erro:", error);
        await enqueueMessage({ 
            chatId: INTERNAL_GRUPO, 
            message: `⚠️ Botão de Accept Cookies não encontrado: ${error.message}` 
        });
    }
}

/**
 * Envia a imagem do checkpoint da LIBBS para o grupo do WhatsApp.
 */
async function sendImageToWhatsAppLIBBS() {
    try {
        console.log(`Preparando para enviar checkpoint para ${LIBBS_CHAT_ID}`);
        
        if (!fs.existsSync(LIBBS_IMG_PATH)) {
            throw new Error('Arquivo de imagem não encontrado');
        }

        const media = await MessageMedia.fromFilePath(LIBBS_IMG_PATH);
        const dataHora = new Date().toLocaleTimeString('pt-br', {
            timeZone: "America/Sao_Paulo",
            hour: '2-digit',
            minute: '2-digit',
            hour12: false
        });

        const mensagem = `Checkpoint ${dataHora} - AWS LIBBS\n\nEquipe BOC`;
        
        // Verifica se o cliente está autenticado
        if (client.info) {
            await client.sendMessage(LIBBS_CHAT_ID, media, { caption: mensagem });
            console.log('✅ Imagem enviada com sucesso');
        } else {
            throw new Error('Cliente WhatsApp não autenticado');
        }
    } catch (error) {
        console.error('❌ Erro ao enviar imagem:', error);
        await enqueueMessage({
            chatId: INTERNAL_GRUPO,
            message: `❌ Falha ao enviar checkpoint: ${error.message}`
        });
        throw error;
    }
}

// Eventos do cliente com tratamento melhorado
client.on('qr', qr => {
    qrcode.generate(qr, { small: true });
    console.log('🔍 Escaneie o QR Code acima');
});

client.on('ready', () => {
    console.log('✅ WhatsApp autenticado');
    checkLIBBSCheckpointAndSend().catch(e => console.error('Falha no processo:', e));
});

client.on('disconnected', reason => {
    console.log('⚠️ Desconectado:', reason);
    // Limpa a sessão corrompida
    fs.rmSync(sessionDir, { recursive: true, force: true });
    process.exit(1);
});

client.on('auth_failure', msg => {
    console.error('Falha na autenticação:', msg);
    // Limpa a sessão corrompida
    fs.rmSync(sessionDir, { recursive: true, force: true });
    process.exit(1);
});

// Tratamento de erros não capturados
process.on('unhandledRejection', (reason, promise) => {
    console.error('Rejeição não tratada em:', promise, 'motivo:', reason);
});

client.initialize();