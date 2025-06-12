/**
 * APIs importadas para a execução do código
 */
require('module').globalPaths.push('../../node_modules');
const puppeteer = require('puppeteer-extra');
const StealthPlugin = require('puppeteer-extra-plugin-stealth');
const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');

// Configuração de plugins
puppeteer.use(StealthPlugin());
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

/**
 * Caminhos de armazenamento
 */
const COOKIES_PATH = path.resolve(__dirname, 'teams_cookies.json');
const USER_DATA_DIR = path.resolve(__dirname, 'teams_user_data');

/**
 * Configurações do Teams
 */
const TEAMS_URL = "https://teams.microsoft.com/";
const TEAMS_USER = process.env.TEAMS_USER;
const TEAMS_PASS = process.env.TEAMS_PASS;
const TEAMS_TARGET_TEAM = process.env.TEAMS_TARGET_TEAM;
const TEAMS_TARGET_CHANNEL = process.env.TEAMS_TARGET_CHANNEL;
const LIBBS_IMG_PATH = process.env.LIBBS_IMG_PATH; 

/**
 * Função de login no Teams com persistência de sessão
 */
async function loginTeams(page) {
    try {
        // Tenta carregar cookies salvos
        if (fs.existsSync(COOKIES_PATH)) {
            const cookies = JSON.parse(fs.readFileSync(COOKIES_PATH));
            await page.setCookie(...cookies);
            console.log("Cookies carregados da sessão anterior");
        }

        await page.goto(TEAMS_URL, { waitUntil: 'networkidle2', timeout: 60000 });

        // Verifica se já está logado
        const needsLogin = await page.$('input[type="email"]') !== null;
        
        if (!needsLogin) {
            console.log("Sessão anterior válida detectada");
            return true;
        }

        // Fluxo de login
        await page.waitForSelector('input[type="email"]', { timeout: 30000 });
        await page.type('input[type="email"]', TEAMS_USER);
        await page.click('input[type="submit"]');

        await page.waitForSelector('input[type="password"]', { timeout: 30000 });
        await page.type('input[type="password"]', TEAMS_PASS);
        await page.click('input[type="submit"]');

        // Trata o prompt "Manter conectado"
        try {
            await page.waitForSelector('#idBtn_Back', { timeout: 10000 });
            await page.click('#idBtn_Back');
        } catch (e) {
            console.log("Prompt 'Manter conectado' não apareceu");
        }

        // Aguarda carregamento completo do Teams
        await page.waitForSelector('div.left-rail', { timeout: 60000 });
        console.log("Login no Teams realizado com sucesso");

        // Salva os novos cookies
        const cookies = await page.cookies();
        fs.writeFileSync(COOKIES_PATH, JSON.stringify(cookies, null, 2));
        console.log("Cookies salvos com sucesso");

        return true;
    } catch (error) {
        console.error("Falha no login do Teams:", error);
        return false;
    }
}

/**
 * Navega até o canal específico
 */
async function navigateToChannel(page) {
    try {
        console.log(`Navegando para o time: ${TEAMS_TARGET_TEAM} e canal: ${TEAMS_TARGET_CHANNEL}`);
        
        // Aguarda a barra lateral de times carregar
        await page.waitForSelector('div.team-list', { timeout: 60000 });
        
        // Localiza o time pelo nome
        const teamXPath = `//span[contains(@class, 'team-name') and text()='${TEAMS_TARGET_TEAM}']`;
        await page.waitForXPath(teamXPath, { timeout: 30000 });
        const [teamElement] = await page.$x(teamXPath);
        
        if (!teamElement) {
            throw new Error(`Time '${TEAMS_TARGET_TEAM}' não encontrado`);
        }
        
        // Clica no time
        await teamElement.click();
        console.log(`Time '${TEAMS_TARGET_TEAM}' selecionado`);
        
        // Aguarda o carregamento dos canais
        await page.waitForTimeout(5000);
        await page.waitForSelector('div.channel-list', { timeout: 30000 });
        
        // Localiza o canal pelo nome
        const channelXPath = `//span[contains(@class, 'channel-name') and text()='${TEAMS_TARGET_CHANNEL}']`;
        await page.waitForXPath(channelXPath, { timeout: 30000 });
        const [channelElement] = await page.$x(channelXPath);
        
        if (!channelElement) {
            throw new Error(`Canal '${TEAMS_TARGET_CHANNEL}' não encontrado`);
        }
        
        // Clica no canal
        await channelElement.click();
        console.log(`Canal '${TEAMS_TARGET_CHANNEL}' selecionado`);
        
        // Aguarda o carregamento da área de mensagens
        await page.waitForSelector('div.message-list', { timeout: 60000 });
        console.log("Navegação para o canal concluída com sucesso");
        return true;
    } catch (error) {
        console.error("Erro na navegação para o canal:", error);
        return false;
    }
}

/**
 * Função para enviar mensagem no canal com etapa "Start a post"
 */
async function sendTeamsMessageWithImage(page, message, imagePath) {
    try {
        console.log("Preparando para enviar mensagem com imagem...");

        // Passo 1: Clicar em "Start a post" (ou equivalente em português)
        try {
            // Tenta encontrar o botão em inglês ou português
            const startPostSelector = 'button:has-text("Start a post"), button:has-text("Iniciar uma publicação")';
            await page.waitForSelector(startPostSelector, { timeout: 15000 });
            await page.click(startPostSelector);
            console.log("Clicou em 'Start a post'");
            
            // Aguarda o modal de postagem abrir
            await page.waitForSelector('div[aria-label="Start a post"], div[aria-label="Iniciar uma publicação"]', 
                                     { timeout: 30000 });
        } catch (error) {
            console.log("Botão 'Start a post' não encontrado, tentando enviar diretamente...");
        }

        // Passo 2: Localizar e focar na área de texto
        const textboxSelector = 'div[role="textbox"][data-tid="ckeditor"]';
        await page.waitForSelector(textboxSelector, { timeout: 60000 });
        const textbox = await page.$(textboxSelector);
        await textbox.click();
        await page.waitForTimeout(1000);
        console.log("Caixa de texto focada");

        // Passo 3: Digitar a mensagem
        await page.keyboard.type(message, { delay: 50 });
        console.log("Mensagem digitada");

        // Passo 4: Clicar no botão de anexo
        const attachButtonSelector = 'button[aria-label="Anexar"], button[aria-label="Attach"]';
        await page.waitForSelector(attachButtonSelector, { timeout: 30000 });
        await page.click(attachButtonSelector);
        console.log("Botão de anexo clicado");

        // Passo 5: Selecionar opção de upload
        const uploadOptionSelector = 'button[name="Upload from my device"], button[name="Carregar do meu dispositivo"]';
        await page.waitForSelector(uploadOptionSelector, { timeout: 20000 });
        await page.click(uploadOptionSelector);
        console.log("Opção de upload selecionada");

        // Passo 6: Fazer upload da imagem
        const fileInputSelector = 'input[type="file"][accept="*"]';
        await page.waitForSelector(fileInputSelector, { timeout: 30000 });
        const fileInput = await page.$(fileInputSelector);
        await fileInput.uploadFile(imagePath);
        console.log("Imagem enviada para upload");

        // Passo 7: Aguardar upload completar
        await page.waitForSelector('div.file-download-card', { timeout: 60000 });
        console.log("Upload da imagem completado");

        // Passo 8: Enviar a mensagem
        const sendButtonSelector = 'button[aria-label="Enviar"]:not([disabled]), button[aria-label="Send"]:not([disabled])';
        await page.waitForSelector(sendButtonSelector, { timeout: 30000 });
        await page.click(sendButtonSelector);
        console.log("Botão enviar clicado");

        // Passo 9: Aguardar confirmação de envio
        await page.waitForFunction(() => {
            const sendButton = document.querySelector('button[aria-label="Enviar"], button[aria-label="Send"]');
            return sendButton && sendButton.disabled;
        }, { timeout: 30000 });

        // Passo 10: Verificar se a mensagem foi enviada
        await page.waitForXPath(
            `//div[contains(@class, "message-body") and contains(., "${message.substring(0, 20)}")]`,
            { timeout: 30000 }
        );
        
        console.log("✅ Mensagem com imagem enviada com sucesso!");
        return true;
    } catch (error) {
        console.error("❌ Erro no envio combinado:", error);
        
        // Captura screenshot do erro
        const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
        const screenshotPath = `erro_envio_${timestamp}.png`;
        try {
            await page.screenshot({ path: screenshotPath, fullPage: true });
            console.log(`📸 Captura de tela do erro salva como '${screenshotPath}'`);
        } catch (e) {
            console.error("❌ Falha ao capturar screenshot do erro:", e);
        }
        
        return false;
    }
}

/**
 * Fluxo principal com persistência de sessão
 */
async function main() {
    // Cria diretório para dados de usuário se não existir
    if (!fs.existsSync(USER_DATA_DIR)) {
        fs.mkdirSync(USER_DATA_DIR, { recursive: true });
    }

    const browser = await puppeteer.launch({
        headless: false,
        userDataDir: USER_DATA_DIR,
        args: [
            '--no-sandbox',
            '--disable-setuid-sandbox',
            '--window-size=1400,900',
            '--disable-infobars',
            '--disable-dev-shm-usage',
            '--lang=pt-BR',
            '--start-maximized'
        ],
        defaultViewport: null
    });

    const page = await browser.newPage();
    
    // Configurações adicionais
    await page.setDefaultNavigationTimeout(120000);
    await page.setDefaultTimeout(60000);
    
    try {
        // Login no Teams
        const loggedIn = await loginTeams(page);
        if (!loggedIn) throw new Error("Falha no login");

        // Navegação para o canal específico
        const navigated = await navigateToChannel(page);
        if (!navigated) throw new Error("Falha na navegação para o canal");

        // Aguarda mais tempo para garantir que tudo está carregado
        await page.waitForTimeout(5000);

        // Envio COMBINADO de texto + imagem inline
        const messageSent = await sendTeamsMessageWithImage(
            page,
            "Checkpoint LIBBS realizado com sucesso ✅\n\n",
            LIBBS_IMG_PATH
        );

        if (!messageSent) throw new Error("Falha no envio da mensagem");

        console.log("🎉 Processo concluído com sucesso!");

    } catch (error) {
        console.error("🔥 Erro crítico:", error);
    } finally {
        // Mantém o navegador aberto para depuração
        // await browser.close();
    }
}

/**
 * Iniciar processo
 */
console.log('🚀 Iniciando automação do Teams...');
main();