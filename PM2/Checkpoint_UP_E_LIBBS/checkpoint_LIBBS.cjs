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
 * Configurações do Teams
 */
const TEAMS_URL = "https://teams.microsoft.com/";
const TEAMS_USER = process.env.TEAMS_USER;
const TEAMS_PASS = process.env.TEAMS_PASS;
const TEAMS_TARGET_TEAM = process.env.TEAMS_TARGET_TEAM;
const TEAMS_TARGET_CHANNEL = process.env.TEAMS_TARGET_CHANNEL;

/**
 * Função de login no Teams
 */
async function loginTeams(page) {
    try {
        await page.goto(TEAMS_URL, { waitUntil: 'networkidle2' });
        
        // Login corporativo
        await page.waitForSelector('input[type="email"]', { timeout: 15000 });
        await page.type('input[type="email"]', TEAMS_USER);
        await page.click('input[type="submit"]');

        // Senha
        await page.waitForSelector('input[type="password"]', { timeout: 15000 });
        await page.type('input[type="password"]', TEAMS_PASS);
        await page.click('input[type="submit"]');

        // Mantém a sessão (opcional)
        await page.waitForSelector('#idBtn_Back', { timeout: 10000 });
        await page.click('#idBtn_Back');

        console.log("Login no Teams realizado com sucesso");
        return true;
    } catch (error) {
        console.error("Falha no login do Teams:", error);
        return false;
    }
}

/**
 * Função para enviar mensagem no canal
 */
async function sendTeamsMessageWithImage(page, message, imagePath) {
    try {
        // Localizar a caixa de texto
        const textbox = await page.waitForSelector('div[role="textbox"]', { timeout: 30000 });
        
        // Digitar a mensagem
        await textbox.type(message);
        
        // Localizar o input de arquivo oculto
        const fileInput = await page.waitForSelector('input[type="file"]', { 
            timeout: 10000,
            hidden: true
        });
        
        // Fazer upload direto na caixa de mensagem
        await fileInput.uploadFile(imagePath);
        
        // Aguardar pré-visualização da imagem
        await page.waitForSelector('img[aria-label="Image preview"]', { timeout: 15000 });
        
        // Enviar a mensagem
        await page.keyboard.press('Enter');
        
        console.log("Mensagem com imagem enviada com sucesso!");
        return true;
    } catch (error) {
        console.error("Erro no envio combinado:", error);
        return false;
    }
}

/**
 * Fluxo principal modificado
 */
async function main() {
    const browser = await puppeteer.launch({
        headless: false,
        args: [
            '--no-sandbox',
            '--disable-setuid-sandbox',
            '--window-size=1400,900',
            '--disable-infobars'
        ]
    });

    const page = await browser.newPage();
    
    try {
        // Login no Teams
        const loggedIn = await loginTeams(page);
        if (!loggedIn) throw new Error("Falha no login");

        // Envio de mensagem
        await sendTeamsMessage(page, "Checkpoint LIBBS realizado com sucesso ✅");
        
        // Opcional: Anexar screenshot
        await page.waitForSelector('button[aria-label="Anexar"]');
        await page.click('button[aria-label="Anexar"]');
        
        const [fileChooser] = await Promise.all([
            page.waitForFileChooser(),
            page.click('button[aria-label="Carregar de meu dispositivo"]')
        ]);
        
        await fileChooser.accept([LIBBS_IMG_PATH]);
        await page.waitForTimeout(3000);
        await page.click('button[aria-label="Enviar"]');

    } catch (error) {
        console.error("Erro crítico:", error);
    } finally {
        // await browser.close(); // Mantém aberto para inspeção
    }
}

/**
 * Iniciar processo
 */
console.log('� Iniciando automação do Teams...');
main();