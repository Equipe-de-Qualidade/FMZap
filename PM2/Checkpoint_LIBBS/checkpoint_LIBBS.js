/**
 * Checkpoint_LIBBS
 */

/**
 * ==============================
 * Importação de módulos
 * ==============================
 */
import puppeteer from "puppeteer";
import dotenv from "dotenv";
import path from "path";
import {fileURLToPath} from "url";
import express from "express";
import fs from "fs";


/**
 * =============================
 * Configuração de caminhos
 * =============================
 */

const __filename = fileURLToPath(import.meta.url) // Arquivo atual
const __dirname = path.dirname(__filename) // Diretório do arquivo atual

/**
 * =============================
 * Configuração do ambiente
 * =============================
 */

dotenv.config({ path: path.resolve(__dirname, "../../.env") });

/**
 * =============================
 * Login no LIBBS
 * =============================
 */ 

async function loginLIBBS(){
    console.log("Iniciando login no LIBBS...");

    //Caminho do chrome
    const browser = await puppeteer.launch({
        headless: false,
        executablePath: '/usr/bin/google-chrome',
        args: ['--no-sandbox', '--disable-setuid-sandbox']
    })

    const page = await browser.newPage();

    await page.setViewport({ width: 1920, height: 1080 });

    console.log("Acessando a página de login do LIBBS...");
    await page.goto(`https://signin.aws.amazon.com/console`,{waitUntil: 'networkidle2'});
    await new Promise(r => setTimeout(r, 2000)); 

    try{
        
        /**
         * =============================
         * Preenchimento do formulário de login
         * =============================
         */
        await page.waitForSelector(`#account`,{timeout: 30000});
        await page.type(`#account`, process.env.LIBBS_ACCOUNT_ID,{delay:100});

        await page.type(`#username`, process.env.LIBBS_USERNAME,{delay:100});

        await page.type(`#password`, process.env.LIBBS_PASSWORD,{delay:100});

        await Promise.all([
            page.click(`#signin_button`),
            page.waitForNavigation({waitUntil: 'networkidle2'})
        ]);
        console.log("Login realizado com sucesso no LIBBS!");

    }catch(err){
        console.error("Erro durante o login no LIBBS:", err);
    }

    /**
     * =============================
     * Lidando com cookies
     * =============================
     */
    try{
        const cookieButtonSelector = 'button#onetrust-accept-btn-handler';
        const cookieButton = await page.$(cookieButtonSelector);
        if (cookieButton){
            console.log("Aceitando cookies...");
            await cookieButton.click();
            await new Promise(r => setTimeout(r, 2000));
        }else{
            console.log("Botão de cookies não encontrado, prosseguindo...");
        }
    }catch(err){
        console.error("Erro ao lidar com cookies:", err);
    }
    /**
     * =============================
     * Navegação até o dashboard do LIBBS
     * =============================
     */
    try{
        const dashboardUrl = `https://sa-east-1.console.aws.amazon.com/drs/home?region=sa-east-1#/sourceServers`;
        console.log("Navegando até o dashboard do LIBBS...");
        await page.goto(dashboardUrl,{waitUntil: 'networkidle2'});
        console.log("Dashboard do LIBBS carregado com sucesso!");
        await page.evaluate(() => {
            document.body.style.zoom = "80%";
        })
        console.log("Ajuste de zoom aplicado para melhor visualização.");
        await new Promise(r => setTimeout(r, 1000));
        /**
         * =============================
         * Recolhendo o menu lateral
         * =============================
         */
        try{
            await page.waitForSelector(`#app nav button[title="Close side navigation"],#app nav button[arial-label="Close side navigation"]`,{timeout:15000});

            await page.click(`#app nav button[title="Close side navigation"],#app nav button[arial-label="Close side navigation"]`);
            console.log("Menu lateral recolhido com sucesso.");
        }catch(err){
            console.warn("Não foi possível recolher o menu lateral ou o menu já está recolhido.");
        }
    }catch(err){
        console.error("Erro ao navegar até o dashboard do LIBBS:", err);
    }

    /**
     * =============================
     * Captura de screenshot do dashboard
     * =============================
     */
    try{
        console.log("Capturando screenshot do dashboard do LIBBS...");
        const imgDir = path.resolve(__dirname,`img/`);
        if(!fs.existsSync(imgDir)){
            fs.mkdirSync(imgDir);
            console.log("Diretório de imagens criado:", imgDir);
        }
        const screenshotPath = path.join(imgDir,`LIBBS_Checkpoint.png`);

        await new Promise(resolve => setTimeout(resolve, 3000));

        await page.screenshot({
            path: screenshotPath,
            fullPage: true
        });

        console.log("Screenshot capturado com sucesso:", screenshotPath);

    }catch(err){
        console.error("Erro ao capturar screenshot do dashboard do LIBBS:", err);
    }

}

loginLIBBS();