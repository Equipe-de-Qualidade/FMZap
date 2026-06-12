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

// Debug para verificar se as variáveis foram carregadas
console.log("Verificando variáveis de ambiente:");
console.log(`ZABBIX_UP_134_URL: ${process.env.ZABBIX_UP_134_URL ? "Carregado" : "Não carregado"}`);
console.log(`API_TOKEN: ${process.env.API_TOKEN ? "Carregado" : "Não carregado"}`);

// Verifica se o token da API está disponível
if (!process.env.API_TOKEN) {
    console.error("❌ Token de API não encontrado no arquivo .env!");
    console.error("Por favor, verifique se a variável API_TOKEN está configurada corretamente.");
    process.exit(1);
}

/**
 * Configurações do Zabbix
 */
const ZABBIX_LOGIN_URL = process.env.ZABBIX_UP_134_URL;
const ZABBIX_DASHBOARD_URL = ZABBIX_LOGIN_URL.replace('/index.php', '/zabbix.php?action=dashboard.view&ddreset=1');
const USERNAME = process.env.ZABBIX_UP_134_USERNAME;
const PASSWORD = process.env.ZABBIX_UP_134_PASSWORD;
const Grupo_UP = process.env.WHATSAPP_GRUPO_UP_134;
const INTERNAL_GRUPO = process.env.WHATSAPP_GRUPO_CONTROLE;

/**
 * Configurações do Telegram
 */
const telegramGrupoUP = process.env.TELEGRAM_GRUPO_UP;
const telegramInternalGrupo = process.env.TELEGRAM_GRUPO_CONTROLE;
const telegramApiPort = process.env.API_PORT_TELEGRAM || 3242;

/**
 * Detector de sistemas operacionais para identificar o caminho do executável do Google Chrome
 */
let browserGC;
if (os.platform() === 'linux') {
    browserGC = '/usr/bin/google-chrome';
} else if (os.platform() === 'win32') {
    browserGC = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
} else {
    console.log('Sistema operacional não suportado.');
    process.exit(1);
}

/**
 * Inicialização do Browser
 */
async function startBrowser() {
    return await puppeteer.launch({
        headless: true,
        executablePath: browserGC,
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

            res.on('data', chunk => {
                responseData += chunk;
            });

            res.on('end', () => {
                try {
                    if (!responseData) {
                        reject(new Error('Resposta vazia do servidor'));
                        return;
                    }

                    const response = JSON.parse(responseData);
                    if (response.success) {
                        resolve(response);
                    } else {
                        reject(new Error(response.error || 'Erro ao enviar mensagem'));
                    }
                } catch (err) {
                    console.error('Erro ao processar resposta:', err, 'Dados recebidos:', responseData);
                    reject(err);
                }
            });
        });

        req.on('error', error => {
            console.error('Erro na requisição HTTP:', error);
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

            res.on('data', chunk => {
                responseData += chunk;
            });

            res.on('end', () => {
                try {
                    if (!responseData) {
                        reject(new Error('Resposta vazia do servidor Telegram'));
                        return;
                    }

                    const response = JSON.parse(responseData);
                    if (response.success) {
                        resolve(response);
                    } else {
                        reject(new Error(response.error || 'Erro ao enviar mensagem Telegram'));
                    }
                } catch (err) {
                    console.error('Erro ao processar resposta Telegram:', err, 'Dados recebidos:', responseData);
                    reject(err);
                }
            });
        });

        req.on('error', error => {
            console.error('Erro na requisição HTTP Telegram:', error);
            reject(error);
        });

        req.write(jsonData);
        req.end();
    });
}

/**
 * Função para envio de mensagens de texto (retorna Promise para await) - CORRIGIDA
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
    let telegramChatId;
    if (chatId === Grupo_UP) {
        telegramChatId = telegramGrupoUP;
    } else if (chatId === INTERNAL_GRUPO) {
        telegramChatId = telegramInternalGrupo;
    } else {
        // Fallback para grupo de controle
        telegramChatId = telegramInternalGrupo;
    }

    // Enviar para Telegram apenas se o chatId estiver definido
    let telegramPromise = Promise.resolve();
    if (telegramChatId) {
        telegramPromise = enviarParaApiTelegram({
            groupId: telegramChatId,
            message: message,
            tipo: 2
        })
            .then(() => console.log(`Mensagem Telegram enviada para ${telegramChatId}`))
            .catch(err => console.error(`Erro ao enviar mensagem Telegram para ${telegramChatId}:`, err));
    } else {
        console.error('Chat ID Telegram não definido - pulando envio Telegram');
    }

    return Promise.all([whatsappPromise, telegramPromise]);
}

/**
 * Função para enviar mensagem com imagem ao WhatsApp e Telegram
 */
async function enviarMensagem(screenshotPath, captionMessage, tentativas = 3) {
    // Enviar para WhatsApp
    for (let i = 0; i < tentativas; i++) {
        try {
            await enviarParaApi({
                groupId: Grupo_UP,
                message: captionMessage,
                imagePath: screenshotPath,
                tipo: 1
            });
            console.log(`✅ Mensagem WhatsApp enviada para o grupo ${Grupo_UP} com a legenda: ${captionMessage}`);
            break;
        } catch (error) {
            console.error(`⚠️ Tentativa WhatsApp ${i+1} falhou:`, error);
            if (i === tentativas - 1) {
                console.error("⚠️ Todas as tentativas WhatsApp falharam.");
            } else {
                await new Promise(resolve => setTimeout(resolve, 3000));
            }
        }
    }

    // Enviar para Telegram
    for (let i = 0; i < tentativas; i++) {
        try {
            await enviarParaApiTelegram({
                groupId: telegramGrupoUP,
                message: captionMessage,
                imagePath: screenshotPath,
                tipo: 1
            });
            console.log(`✅ Mensagem Telegram enviada para o grupo ${telegramGrupoUP} com a legenda: ${captionMessage}`);
            break;
        } catch (error) {
            console.error(`⚠️ Tentativa Telegram ${i+1} falhou:`, error);
            if (i === tentativas - 1) {
                console.error("⚠️ Todas as tentativas Telegram falharam.");
            } else {
                await new Promise(resolve => setTimeout(resolve, 3000));
            }
        }
    }
}

/**
 * Função para enviar mensagem de texto ao WhatsApp e Telegram
 */
async function enviarMensagemSemMedia(message, tentativas = 3) {
    // Enviar para WhatsApp
    for (let i = 0; i < tentativas; i++) {
        try {
            await enviarParaApi({
                groupId: Grupo_UP,
                message: message,
                tipo: 2
            });
            console.log(`✅ Mensagem WhatsApp enviada para o grupo ${Grupo_UP}: ${message}`);
            break;
        } catch (error) {
            console.error(`⚠️ Tentativa WhatsApp ${i+1} falhou:`, error);
            if (i === tentativas - 1) {
                const messageErro = "⚠️ Ocorreu um erro ao enviar a mensagem WhatsApp. Verifique o sistema.";
                await enqueueMessage({ chatId: INTERNAL_GRUPO, message: messageErro });
            } else {
                await new Promise(resolve => setTimeout(resolve, 3000));
            }
        }
    }

    // Enviar para Telegram
    for (let i = 0; i < tentativas; i++) {
        try {
            await enviarParaApiTelegram({
                groupId: telegramGrupoUP,
                message: message,
                tipo: 2
            });
            console.log(`✅ Mensagem Telegram enviada para o grupo ${telegramGrupoUP}: ${message}`);
            break;
        } catch (error) {
            console.error(`⚠️ Tentativa Telegram ${i+1} falhou:`, error);
            if (i === tentativas - 1) {
                const messageErro = "⚠️ Ocorreu um erro ao enviar a mensagem Telegram. Verifique o sistema.";
                await enviarParaApiTelegram({
                    groupId: telegramInternalGrupo,
                    message: messageErro,
                    tipo: 2
                }).catch(err => console.error('Erro ao enviar mensagem de erro para Telegram:', err));
            } else {
                await new Promise(resolve => setTimeout(resolve, 3000));
            }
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
        const message = "⚠️ Houve problemas ao tentar conectar no Zabbix (Provável queda de VPN).\nCancelado a execução do script. Recomendado a análise do Analista";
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
        await page.evaluate(() => { document.body.style.zoom = "110%"; });
        await new Promise(resolve => setTimeout(resolve, 2000));

        const imgDir = path.join(__dirname, 'img');
        if (!fs.existsSync(imgDir)) fs.mkdirSync(imgDir);
        const screenshotPath = path.join(imgDir, 'print_checkpoint_up.png');
        await page.screenshot({ path: screenshotPath, clip: { x: 0, y: 0, width: 1920, height: 1080 } });
        console.log(`✅ Print salvo em ${screenshotPath}`);

        const horaExecucao = new Date().toLocaleTimeString('pt-br', { hour: '2-digit', minute: '2-digit', hour12: false });
        const captionMessage = `*Checkpoint - ZABBIX [UP BRASIL]*\n\n⏱️ Período atual do monitoramento.\n\n*Equipe BOC*\n*Core | Technologies*`;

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
console.log('🟩 Iniciando o checkpoint da UP Brasil...');
checkpointZabbix()
    .then(() => console.log('🟩 Checkpoint concluído.'))
    .catch(error => console.error('🔴 Erro na execução do checkpoint:', error));
