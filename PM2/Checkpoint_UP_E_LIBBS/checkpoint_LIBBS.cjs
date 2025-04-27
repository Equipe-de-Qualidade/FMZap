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
 * Define o caminho do Auth duas pastas acima
 */
const sessionDir = path.join(__dirname, '../../.wwebjs_auth');
fs.mkdirSync(sessionDir, { recursive: true });   // <-- garante a pasta

/**
 * Inicializando o cliente do WhatsApp Web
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

/**
 * Configurações específicas da LIBBS
 */
const LIBBS_SIGNIN_URL = "https://us-east-2.signin.aws.amazon.com/oauth?client_id=arn%3Aaws%3Asignin%3A%3A%3Aconsole%2Fcanvas&code_challenge=3q-gQ510uxdGe7iqxLZcFCXQTdtVoqW4GVbH_T8IPq0&code_challenge_method=SHA-256&response_type=code&redirect_uri=https%3A%2F%2Fconsole.aws.amazon.com%2Fconsole%2Fhome%3FhashArgs%3D%2523%26isauthcode%3Dtrue%26oauthStart%3D1739903593845%26state%3DhashArgsFromTB_us-east-2_5e33174176e041b7";
const LIBBS_TARGET_URL = "https://sa-east-1.console.aws.amazon.com/drs/home?region=sa-east-1#/sourceServers";
const LIBBS_ACCOUNT_ID = "Censurado";
const LIBBS_USERNAME = "Censurado";
const LIBBS_PASSWORD = "Censurado";
const LIBBS_IMG_PATH = path.join(__dirname, 'img', 'LIBBS_Checkpoint.png');
const LIBBS_CHAT_ID = 'Censurado';
const INTERNAL_GRUPO = 'Censurado';

/**
 * Função auxiliar para aguardar um determinado tempo (em ms)
 */
function wait(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * Realiza o login na LIBBS utilizando a nova experiência.
 */
async function loginLIBBS(page) {
    try {
        await page.waitForSelector('#account',{timeout:30000});
        await page.waitForSelector('#account', { timeout: 20000 });
        await page.type('#account', LIBBS_ACCOUNT_ID);

        await page.waitForSelector('#username', { timeout: 20000 });
        await page.type('#username', LIBBS_USERNAME);

        await page.waitForSelector('#password', { timeout: 20000 });
        await page.type('#password', LIBBS_PASSWORD);

        await page.waitForSelector('#signin_button', { timeout: 20000 });
        await page.click('#signin_button');

        await page.waitForFunction(() => window.location.href.includes("console.aws.amazon.com"), { timeout: 30000 });

        console.log("Login na LIBBS realizado com sucesso");
        return true;
    } catch (error) {
        console.error("Falha no login da LIBBS:", error);
        await page.screenshot({path:'error_login.png'});
        const mensagem = 'Erro ao carregar a página do AWS';
        enqueueMessage ({chatId:INTERNAL_GRUPO,message})
        return false;
    }
}

/**
 * Função para envio de mensagens
 */
function enqueueMessage({ chatId, message }) {
    client.sendMessage(chatId, message)
        .then(() => console.log(`Mensagem enviada para ${chatId}`))
        .catch(err => console.error(`Erro ao enviar mensagem para ${chatId}:`, err));
}

/**
 * Fluxo principal para capturar o checkpoint da LIBBS e enviar a imagem via WhatsApp.
 */
async function checkLIBBSCheckpointAndSend() {
    let browser;
    try{
        browser = await puppeteer.launch({
            headless: true,
            defaultViewport: null,
            args: [
                '--no-sandbox',
                '--disable-setuid-sandbox',
                '--window-size=1920,1080',
                '--disable-infobars',
                '--disable-blink-features=AutomationControlled',
                '--single-process'
            ],
            executablePath:process.env.PUPPETEER_EXECUTABLE_PATH || null
        });


        const page = await browser.newPage();
        await page.setViewport({width:1920,height:1080});

        if (page.isClose()) {
            throw new Error('Página foi fechada inesperadamente')
            const mensagem = 'A página do AWS foi fechada inesperadamente';
            enqueueMessage({ chatId: INTERNAL_GRUPO, message });
        }
        const response = await page.goto(LIBBS_SIGNIN_URL,{
            waitUntil:'networkidle2',
            timeout:60000
        });
        if (!response || !response.ok()) {
            throw Error("Erro ao conectar na AWS");
        }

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
                document.body.style.transform = 'scale(0.75)';
                document.body.style.transformOrigin = '0 0';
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
        }catch(error){
            console.error('Um erro está atrapalhando a execução')
            const message = `❌ O erro está atrapalhando a execução.\n\nErro: ${error.message}`;
            enqueueMessage({ chatId: INTERNAL_GRUPO, message });
        }
        }catch (error) {
            console.error("Erro ao capturar checkpoint na LIBBS:", error);
            const message = `❌ Erro ao capturar checkpoint na LIBBS: ${error.message}`;
            enqueueMessage({ chatId: INTERNAL_GRUPO, message });
            if (browser) {
                await page.screenshot({path:'error_checkpoint.png'});
            }
        }finally{
        if (browser) {
            await browser.close();
        }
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
        const media = MessageMedia.fromFilePath(LIBBS_IMG_PATH);
        const dataHora = new Date().toLocaleTimeString('pt-br', {
            timeZone: "America/Sao_Paulo",
            hour: '2-digit',
            minute: '2-digit',
            hour12: false
        });

        const mensagem = `Checkpoint ${dataHora} - AWS\n\nEquipe BOC`;
        console.log('Enviando imagem e mensagem...');
        await client.sendMessage(LIBBS_CHAT_ID, media, { caption: mensagem });
        console.log(`✅ Checkpoint da LIBBS enviado com sucesso para ${LIBBS_CHAT_ID}!`);

        await wait(3000);
    } catch (err) {
        console.error('❌ Erro ao enviar imagem:', err);
        const message = `❌ Erro ao enviar imagem do checkpoint da LIBBS: ${err.message}`;
        enqueueMessage({ chatId: INTERNAL_GRUPO, message });
        throw err;
    }
}

client.on('qr', (qr) => {
    console.log('🤳🏻 Cliente não autenticado. Favor escanear o QR Code.');
    qrcode.generate(qr, { small: true });
});

client.on('ready', async () => {
    console.log('⭐ Cliente autenticado com sucesso!');
    console.log('🟩 Inicializando o bot...');
    setTimeout(() => {
        console.log('🟩 Iniciando o checkpoint da LIBBS...');
        checkLIBBSCheckpointAndSend();
    }, 5000);
});

client.on('disconnected', (reason) => {
    console.log(`⚠️ Cliente desconectado: ${reason}.`);
});

client.initialize();