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

// Configuração do cliente WhatsApp
const client = new Client({
    authStrategy: new LocalAuth({ dataPath: sessionDir }),
    puppeteer: {
        headless: 'new',
        args: ['--no-sandbox', '--disable-setuid-sandbox']
    }
});

// Função para enviar mensagens de erro apenas para o grupo interno
async function handleError(error, context = '') {
    console.error(`❌ [ERRO ${context}]`, error);
    
    const errorMessage = `❌ [ERRO LIBBS] ${context}\n${error.message}\n\n${error.stack || ''}`;
    
    if (client.info) {
        await client.sendMessage(INTERNAL_GRUPO, errorMessage)
            .catch(e => console.error('Falha ao enviar mensagem de erro:', e));
    }

    // Tira screenshot se possível
    if (error.page && !error.page.isClosed()) {
        await error.page.screenshot({ path: `error_${context}.png` });
    }
}
/**
 * Login no AWS
 */
async function loginLIBBS(page) {
    try {
        console.log('🔑 Iniciando login no AWS...');
        
        // Espera pelos campos de login com timeout aumentado
        await page.waitForSelector('#username', { timeout: 60000 });
        await page.type('#username', LIBBS_USERNAME);
        
        await page.waitForSelector('#password', { timeout: 60000 });
        await page.type('#password', LIBBS_PASSWORD);
        
        // Clica no botão de sign-in (seletor atualizado)
        await page.waitForSelector('#signin_button', { timeout: 60000 });
        await Promise.all([
            page.click('#signin_button'),
            page.waitForNavigation({ waitUntil: 'networkidle2', timeout: 90000 })
        ]);
        
        console.log('✅ Credenciais submetidas. Verificando login...');
        
        // Verificação mais robusta do login bem-sucedido
        await page.waitForFunction(() => {
            return window.location.href.includes('console.aws.amazon.com') || 
                   document.querySelector('[data-testid="awsc-nav-account-menu-button"]');
        }, { timeout: 90000 });
        
        console.log('✅ Login no AWS realizado com sucesso');
        return true;
        
    } catch (error) {
        console.error('❌ Falha no login:', error);
        await page.screenshot({ path: 'error_login.png' });
        await handleError(error, 'LOGIN AWS');
        return false;
    }
}

// Fluxo principal
async function checkLIBBSCheckpointAndSend() {
    let browser;
    let page;

    try {
        browser = await puppeteer.launch();
        page = await browser.newPage();
        await page.setDefaultNavigationTimeout(60000);

        // Tentativa de login
        const response = await page.goto(LIBBS_SIGNIN_URL, { waitUntil: 'networkidle2' });
        if (!response?.ok()) {
            throw new Error(`Falha ao carregar página (status: ${response?.status()})`);
        }

        if (!await loginLIBBS(page)) {
            return; // Erro já tratado
        }

        // Operações após login
        await page.goto(LIBBS_TARGET_URL, { waitUntil: 'networkidle2' });
        await page.screenshot({ path: LIBBS_IMG_PATH, fullPage: true });

        // Envia para o grupo principal apenas se tudo der certo
        const media = await MessageMedia.fromFilePath(LIBBS_IMG_PATH);
        await client.sendMessage(LIBBS_CHAT_ID, media, {
            caption: `✅ Checkpoint ${new Date().toLocaleTimeString()}`
        });

    } catch (error) {
        error.page = page;
        await handleError(error, 'CHECKPOINT');
    } finally {
        if (browser) await browser.close().catch(console.error);
    }
}

// Eventos do cliente
client.on('qr', qr => qrcode.generate(qr, { small: true }));
client.on('ready', () => checkLIBBSCheckpointAndSend());
client.on('disconnected', reason => handleError(new Error(`Desconectado: ${reason}`), 'WHATSAPP'));
client.on('auth_failure', msg => handleError(new Error(`Falha auth: ${msg}`), 'WHATSAPP'));

client.initialize();

// Tratamento global de erros
process.on('unhandledRejection', error => handleError(error, 'UNHANDLED'));