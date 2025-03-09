/**
 * APIs importadas para a execução do código
 */
require('module').globalPaths.push('../../node_modules'); //Local onde estão as APIs baixadas
const qrcode = require('qrcode-terminal');
const { Client, LocalAuth } = require('whatsapp-web.js');
const os = require('os');
const puppeteer = require('puppeteer');
const { setuid } = require('process');
const { execSync } = require('child_process');


/**
 * Detector de sistemas operacionais, para identificar o caminho do executável do Google Chrome
 */
let browserGC;

if(os.platform()==='linux'){
    browserGC = '/usr/bin/google-chrome';
}else if(os.platform()==='win32'){
    browserGC = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
}else{
    console.log('Sistema operacional não suportado.');
    process.exit();
}
/**
 * Inicialização do Browser e do WhatsApp Web
 */

// Inicialização do Browser por meio do Puppeteer
async function startBrowser() {
    return await puppeteer.launch({
        headless: true,
        executablePath: browserGC,
        args: [
            `--no-sandbox`,
            `--disable-setuid-sandbox`,
            `--window-size=1920,1080`,
        ],
    });
}

// Inicializando o cliente do WhatsApp Web
const client = new Client({
    authStrategy: new LocalAuth(),
    puppeteer:{
        headless: true,
        executablePath: browserGC,
        args:[
            `--no-sandbox`,
            `--disable-setuid-sandbox`,
            `--window-size=1920,1080`,
        ]
    }
});

// Caso o cliente não esteja autenticado, será solicitado o QR Code
client.on('qr', (qr) => {
    console.log('🤳🏻 Cliente não autenticado. Favor escanear o QR Code.');
    qrcode.generate(qr, {small: true});
});

// Caso o cliente esteja autenticado, será exibida a mensagem de sucesso
client.on('ready',async() => {
    console.log('⭐ Cliente autenticado com sucesso!');
    console.log('🟩 Inicializando o bot...');
});

setTimeout(() => {
    execSync('pm2 restart checkalert_UP');
    console.log('🟩 Checkalert_UP sendo reiniciado');
},1000);

client.initialize();