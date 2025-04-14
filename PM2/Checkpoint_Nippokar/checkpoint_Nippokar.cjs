/**
 * APIs importadas para a execução do código
 */
require('module').globalPaths.push('../../node_modules');
const qrcode       = require('qrcode-terminal');
const { Client, LocalAuth, MessageMedia } = require('whatsapp-web.js');
const os           = require('os');
const puppeteer    = require('puppeteer');
const fs           = require('fs');
const path         = require('path');

/**
 * Configurações do Zabbix
 */
const ZABBIX_LOGIN_URL     = "http://192.168.126.134/zabbix/index.php";
const ZABBIX_DASHBOARD_URL = "http://192.168.126.134/zabbix/zabbix.php?show=3&…&groupids%5B%5D=178";
const USERNAME             = "altsecadmin";
const PASSWORD             = "Core2023";

/**
 * Detector de sistemas operacionais para identificar o caminho do Chrome
 */
let browserGC;
if (os.platform() === 'linux') {
    browserGC = '/usr/bin/google-chrome';
} else if (os.platform() === 'win32') {
    browserGC = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
} else {
    console.error('Sistema operacional não suportado.');
    process.exit(1);
}

/**
 * Inicialização do Browser
 */
async function startBrowser() {
    return puppeteer.launch({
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
 * Extrai alertas da tabela do Zabbix
 */
async function extractAlerts(page) {
    await page.waitForSelector('.list-table', { timeout: 10000 });
    await page.waitForTimeout(2000);

    return page.evaluate(() => {
        return Array.from(document.querySelectorAll('.list-table tbody tr'))
            .map(row => {
                const cells = row.querySelectorAll('td');
                if (cells.length < 9) return null;
                return {
                    startTime:  cells[0].innerText.trim(),
                    severity:   cells[2].innerText.trim(),
                    host:       cells[5].innerText.trim(),
                    problem:    cells[6].innerText.trim(),
                    durationStr:cells[7].innerText.trim()
                };
            })
            .filter(a => a);
    });
}

/**
 * Envia mídia com legenda (uma única tentativa)
 */
async function enviarMensagem(media, captionMessage) {
    try {
        await client.sendMessage(chatId, media, { caption: captionMessage });
        console.log(`✅ Mensagem enviada para ${chatId}: ${captionMessage}`);
    } catch (error) {
        console.error('⚠️ Falha ao enviar mídia:', error);
    }
}

/**
 * Envia texto simples (uma única tentativa)
 */
async function enviarMensagemTexto(texto) {
    try {
        await client.sendMessage(chatId, texto);
        console.log(`✅ Texto enviado para ${chatId}: ${texto}`);
    } catch (error) {
        console.error('⚠️ Falha ao enviar texto:', error);
    }
}

/**
 * Realiza checkpoint no Zabbix e envia screenshot + contagem de alertas
 */
async function checkpointZabbix() {
    const browser = await startBrowser();
    const page    = await browser.newPage();
    await page.setViewport({ width:1920, height:1080 });

    try {
        const resp = await page.goto(ZABBIX_LOGIN_URL, { waitUntil:'networkidle0' })
            .catch(err => { throw new Error('Erro ao acessar Zabbix: ' + err.message); });
        if (!resp.ok()) throw new Error('Resposta inválida do Zabbix');

        const loginTime = new Date().toLocaleTimeString('pt-br', {
            timeZone:'America/Sao_Paulo', hour:'2-digit', minute:'2-digit', hour12:false
        });
        await page.type('input[name="name"]', USERNAME);
        await page.type('input[name="password"]', PASSWORD);
        await Promise.all([
            page.click('#enter'),
            page.waitForNavigation({ waitUntil:'networkidle0' })
        ]);
        console.log(`✅ Login Zabbix às ${loginTime}`);

        await page.goto(ZABBIX_DASHBOARD_URL, { waitUntil:'networkidle0' });
        await page.evaluate(() => { document.body.style.zoom = '130%'; });

        const alerts     = await extractAlerts(page);
        const alertCount = alerts.length;
        console.log(`🔍 ${alertCount} alertas encontrados`);

        // salva screenshot
        const imgDir        = path.join(__dirname, 'img');
        if (!fs.existsSync(imgDir)) fs.mkdirSync(imgDir);
        const screenshotPath = path.join(imgDir, 'print_checkpoint.png');
        await page.screenshot({
            path: screenshotPath,
            clip: { x:0, y:0, width:1920, height:1080 }
        });
        console.log(`✅ Print salvo em ${screenshotPath}`);

        const horaExec = new Date().toLocaleTimeString('pt-br', {
            hour:'2-digit', minute:'2-digit', hour12:false
        });
        const caption = `Checkpoint ${horaExec} - ${alertCount} alertas ativos aguardando resolução\n\nEquipe BOC`;
        const media   = MessageMedia.fromFilePath(screenshotPath);

        await enviarMensagem(media, caption);

        fs.unlink(screenshotPath, err => {
            if (err) console.error(`⚠️ Erro ao apagar ${screenshotPath}:`, err);
            else      console.log(`🗑️ ${screenshotPath} apagado`);
        });

    } catch (error) {
        console.error('⚠️ Erro no checkpoint Zabbix:', error);
        const msg = "⚠ Houve problemas ao tentar conectar no Zabbix (Provável queda de VPN).\nCancelado a execução do script. Recomendado a análise do Analista";
        await enviarMensagemTexto(msg);
    } finally {
        await browser.close();
        console.log('🛑 Processo de checkpoint encerrado.');
    }
}

// ChatId do grupo
const chatId = '120363395485533355@g.us';

/**
 * Inicialização do cliente com persistência de sessão em ../../.wwebjs_auth
 */
const client = new Client({
    authStrategy: new LocalAuth({
        dataPath: path.resolve(__dirname, '../../.wwebjs_auth')  // salva sessão em ../../.wwebjs_auth :contentReference[oaicite:0]{index=0}
    }),
    puppeteer: {
        headless: true,
        executablePath: browserGC,
        args: [
            '--no-sandbox',
            '--disable-setuid-sandbox',
            '--window-size=1920,1080'
        ],
        defaultViewport: null
    }
});

// QR Code para primeira autenticação
client.on('qr', qr => {
    console.log('🤳🏻 Escaneie o QR Code:');
    qrcode.generate(qr, { small: true });
});

// Falha ao restaurar sessão
client.on('auth_failure', msg => {
    console.error('⚠️ Falha na restauração da sessão:', msg);
    // Para forçar novo login, poderia-se apagar a pasta de sessão aqui
});

// Reconecta automaticamente em caso de desconexão
client.on('disconnected', reason => {
    console.warn(`⚠️ Desconectado: ${reason}. Reinicializando...`);
    client.initialize();
});

// Ao ficar pronto, executa o checkpoint e encerra limpamente
client.on('ready', async () => {
    console.log('⭐ Cliente autenticado com sucesso!');
    try {
        await checkpointZabbix();
    } catch (err) {
        console.error('❌ Erro crítico:', err);
    } finally {
        // fecha o cliente sem apagar sessão em disco
        await client.destroy();        // não apaga os arquivos de sessão :contentReference[oaicite:1]{index=1}
        process.exit(0);
    }
});

// Inicia o cliente
client.initialize();