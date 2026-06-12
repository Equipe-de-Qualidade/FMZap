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
 * Configurações do Zabbix
 */
const nome_cliente = "NippoKar";
const ZABBIX_LOGIN_URL = process.env.ZABBIX_NIPPOKAR_URL;
const URL_BASE = ZABBIX_LOGIN_URL.replace('/index.php', '');
const ZABBIX_DASHBOARD_URL = `${URL_BASE}/zabbix.php?show=3&name=&severities%5B4%5D=4&severities%5B5%5D=5&inventory%5B0%5D%5Bfield%5D=type&inventory%5B0%5D%5Bvalue%5D=&evaltype=0&tags%5B0%5D%5Btag%5D=&tags%5B0%5D%5Boperator%5D=0&tags%5B0%5D%5Bvalue%5D=&show_tags=3&tag_name_format=0&tag_priority=&show_opdata=0&show_suppressed=1&unacknowledged=1&filter_name=&filter_show_counter=0&filter_custom_time=0&sort=clock&sortorder=DESC&age_state=0&compact_view=0&show_timeline=0&details=0&highlight_row=0&action=problem.view&groupids%5B%5D=174&groupids%5B%5D=177&groupids%5B%5D=178`;
const USERNAME = process.env.ZABBIX_NIPPOKAR_USERNAME;
const PASSWORD = process.env.ZABBIX_NIPPOKAR_PASSWORD;
const Grupo_do_cliente = process.env.WHATSAPP_GRUPO_NIPPOKAR;
const INTERNAL_GRUPO = process.env.WHATSAPP_GRUPO_CONTROLE;
const Grupo_do_cliente_telegram = process.env.TELEGRAM_GRUPO_NIPPOKAR;
const INTERNAL_GRUPO_TELEGRAM = process.env.TELEGRAM_GRUPO_CONTROLE;

/**
 * Inicialização do Browser
 */
async function startBrowser() {
    return await puppeteer.launch({
        headless: true,
        args: [
            '--no-sandbox',
            '--disable-setuid-sandbox',
            '--window-size=1920,1080'
        ],
        defaultViewport: null
    });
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
async function enviarParaTelegramApi(data) {
    return new Promise((resolve, reject) => {
        const jsonData = JSON.stringify(data);

        const apiToken = process.env.API_TOKEN;

        const options = {
            hostname: 'localhost',
            port: process.env.API_PORT_TELEGRAM,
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
 * Função para envio de mensagens de texto (retorna promise para await) - CORRIGIDA
 */
function enqueueMessage({ chatId, message }) {
    // Enviar para WhatsApp
    const whatsappPromise = enviarParaApi({
        groupId: chatId,
        message: message,
        tipo: 2
    })
        .then(() => console.log(`Mensagem WhatsApp enviada para ${chatId}`))
        .catch(err => console.error(`Erro ao enviar mensagem WhatsApp para ${chatId}:`, err));

    // Determinar o grupo Telegram correto baseado no chatId do WhatsApp
    let telegramGroupId;
    if (chatId === Grupo_do_cliente) {
        telegramGroupId = Grupo_do_cliente_telegram;
    } else if (chatId === INTERNAL_GRUPO) {
        telegramGroupId = INTERNAL_GRUPO_TELEGRAM;
    } else {
        // Fallback para grupo de controle
        telegramGroupId = INTERNAL_GRUPO_TELEGRAM;
    }

    // Enviar para Telegram apenas se o groupId estiver definido
    let telegramPromise = Promise.resolve();
    if (telegramGroupId) {
        telegramPromise = enviarParaTelegramApi({
            groupId: telegramGroupId,
            message: message,
            tipo: 2
        })
            .then(() => console.log(`Mensagem Telegram enviada para ${telegramGroupId}`))
            .catch(err => console.error(`Erro ao enviar mensagem Telegram para ${telegramGroupId}:`, err));
    } else {
        console.error('Telegram Group ID não definido - pulando envio Telegram');
    }

    return Promise.all([whatsappPromise, telegramPromise]);
}

/**
 * Função para enviar mensagem com imagem ao WhatsApp e Telegram
 */
async function enviarMensagem(screenshotPath, captionMessage, tentativas = 3) {
    // Envio para WhatsApp
    for (let i = 0; i < tentativas; i++) {
        try {
            await enviarParaApi({
                groupId: Grupo_do_cliente,
                message: captionMessage,
                imagePath: screenshotPath,
                tipo: 1
            });
            console.log(`✅ Mensagem enviada para o grupo WhatsApp ${Grupo_do_cliente} com a legenda: ${captionMessage}`);
            break;
        } catch (error) {
            console.error(`⚠️ Tentativa ${i+1} WhatsApp falhou:`, error);
            if (i === tentativas - 1) console.error("⚠️ Todas as tentativas de envio WhatsApp falharam.");
            await new Promise(resolve => setTimeout(resolve, 3000));
        }
    }

    // Envio para Telegram
    for (let i = 0; i < tentativas; i++) {
        try {
            await enviarParaTelegramApi({
                groupId: Grupo_do_cliente_telegram,
                message: captionMessage,
                imagePath: screenshotPath,
                tipo: 1
            });
            console.log(`✅ Mensagem enviada para o grupo Telegram ${Grupo_do_cliente_telegram} com a legenda: ${captionMessage}`);
            break;
        } catch (error) {
            console.error(`⚠️ Tentativa ${i+1} Telegram falhou:`, error);
            if (i === tentativas - 1) console.error("⚠️ Todas as tentativas de envio Telegram falharam.");
            await new Promise(resolve => setTimeout(resolve, 3000));
        }
    }
}

/**
 * Função para enviar mensagem de texto ao WhatsApp e Telegram
 */
async function enviarMensagemSemMedia(message, tentativas = 3) {
    // Envio para WhatsApp
    for (let i = 0; i < tentativas; i++) {
        try {
            await enviarParaApi({
                groupId: Grupo_do_cliente,
                message: message,
                tipo: 2
            });
            console.log(`✅ Mensagem enviada para o grupo WhatsApp ${Grupo_do_cliente}: ${message}`);
            break;
        } catch (error) {
            console.error(`⚠️ Tentativa ${i+1} WhatsApp falhou:`, error);
            if (i === tentativas - 1) {
                const messageErro = "⚠️ Ocorreu um erro ao enviar a mensagem WhatsApp. Verifique o sistema.";
                await enqueueMessage({ chatId: INTERNAL_GRUPO, message: messageErro });
            }
            await new Promise(resolve => setTimeout(resolve, 3000));
        }
    }

    // Envio para Telegram
    for (let i = 0; i < tentativas; i++) {
        try {
            await enviarParaTelegramApi({
                groupId: Grupo_do_cliente_telegram,
                message: message,
                tipo: 2
            });
            console.log(`✅ Mensagem enviada para o grupo Telegram ${Grupo_do_cliente_telegram}: ${message}`);
            break;
        } catch (error) {
            console.error(`⚠️ Tentativa ${i+1} Telegram falhou:`, error);
            if (i === tentativas - 1) {
                const messageErro = "⚠️ Ocorreu um erro ao enviar a mensagem Telegram. Verifique o sistema.";
                await enviarParaTelegramApi({
                    groupId: INTERNAL_GRUPO_TELEGRAM,
                    message: messageErro,
                    tipo: 2
                }).catch(err => console.error('Erro ao enviar mensagem de erro Telegram:', err));
            }
            await new Promise(resolve => setTimeout(resolve, 3000));
        }
    }
}

/**
 * Função para verificar a conexão com o Zabbix
 */
async function checkZabbixConnection() {
    console.log('🟡 Verificando conexão com o Zabbix...');
    try {
        const browser = await startBrowser();
        const page = await browser.newPage();
        await page.setViewport({ width: 1920, height: 1080 });
        await page.goto(ZABBIX_LOGIN_URL, { waitUntil: 'networkidle0' });
        await page.type('input[name="name"]', USERNAME);
        await page.type('input[name="password"]', PASSWORD);
        await Promise.all([
            page.click('#enter'),
            page.waitForNavigation({ waitUntil: 'networkidle0' })
        ]);
        console.log('✅ Conexão com o Zabbix bem-sucedida.');
        await browser.close();
        return true;
    } catch (error) {
        console.error('❌ Falha ao conectar ao Zabbix.');
        const message = "⚠ Houve problemas ao tentar conectar no Zabbix (Provável queda de VPN).\nCancelado a execução do script. Recomendado a análise do Analista";
        // Aguarda envio da mensagem antes de finalizar
        await enqueueMessage({ chatId: INTERNAL_GRUPO, message });
        console.log('🛑 Erro de conexão com o Zabbix detectado. Mensagem enviada. Encerrando execução.');
        process.exit(1);
    }
}

/**
 * Função para realizar o checkpoint no Zabbix e enviar o print via WhatsApp
 */
async function checkpointZabbix() {
    const isConnected = await checkZabbixConnection();
    if (!isConnected) return;

    const browser = await startBrowser();
    const page = await browser.newPage();
    await page.setViewport({ width: 1920, height: 1080 });

    try {
        await page.goto(ZABBIX_LOGIN_URL, { waitUntil: 'networkidle0' });
        const dataAlerta = new Date().toLocaleTimeString('pt-br', {
            timeZone: "America/Sao_Paulo",
            hour: '2-digit',
            minute: '2-digit',
            hour12: false
        });
        await page.type('input[name="name"]', USERNAME);
        await page.type('input[name="password"]', PASSWORD);
        await Promise.all([
            page.click('#enter'),
            page.waitForNavigation({ waitUntil: 'networkidle0' })
        ]);
        console.log(`✅ Login bem-sucedido às ${dataAlerta}`);

        await page.goto(ZABBIX_DASHBOARD_URL, { waitUntil: 'networkidle0' });
        await page.evaluate(() => {
            document.body.style.zoom = "110%";
        });
        await new Promise(resolve => setTimeout(resolve, 2000));

        const imgDir = path.join(__dirname, 'img');
        if (!fs.existsSync(imgDir)) {
            fs.mkdirSync(imgDir);
        }
        const screenshotPath = path.join(imgDir, 'print_checkpoint_up.png');
        await page.screenshot({
            path: screenshotPath,
            clip: { x: 0, y: 0, width: 1920, height: 1080 }
        });
        console.log(`✅ Print salvo em ${screenshotPath}`);

        const horaExecucao = new Date().toLocaleTimeString('pt-br', { hour: '2-digit', minute: '2-digit', hour12: false });
        const captionMessage = `*Checkpoint - ZABBIX [NIPPOKAR]*\n\n⏱️ Período atual do monitoramento.\n\n*Equipe BOC*\n*Core | Technologies*`;

        await enviarMensagem(screenshotPath, captionMessage);

    } catch (error) {
        console.error("⚠️ Erro durante o checkpoint do Zabbix:", error);
        const message = "⚠️ Erro ao conectar no site do Zabbix da UP. Verifique o sistema.";
        await enqueueMessage({ chatId: INTERNAL_GRUPO, message });
        console.error('🛑 Erro de execução detectado. Mensagem enviada e processo encerrado.');
    } finally {
        await browser.close();
        console.log('🛑 Processo de print/checkpoint encerrado.');
    }
}

// Inicia o processo de checkpoint
console.log(`🟩 Iniciando o checkpoint da ${nome_cliente}...`);
checkpointZabbix()
    .then(() => {
        console.log('🟩 Checkpoint concluído.');
    })
    .catch(error => {
        console.error('🔴 Erro na execução do checkpoint:', error);
    });