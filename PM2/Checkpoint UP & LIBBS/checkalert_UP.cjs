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
const { isTypedArray } = require('util/types');
const { arrayBuffer } = require('stream/consumers');

/**
 * Configurações do Zabbix
 */
const ZABBIX_LOGIN_URL = "http://192.168.126.132/zabbix/index.php";
const URL_Gerais = 'http://192.168.126.132/zabbix/zabbix.php?action=problem.view&page=1&filter_show=1&filter_groupids%5B%5D=83&filter_groupids%5B%5D=82&filter_groupids%5B%5D=87&filter_groupids%5B%5D=5&filter_groupids%5B%5D=56&filter_groupids%5B%5D=58&filter_groupids%5B%5D=57&filter_groupids%5B%5D=7&filter_groupids%5B%5D=59&filter_groupids%5B%5D=81&filter_groupids%5B%5D=60&filter_groupids%5B%5D=62&filter_groupids%5B%5D=79&filter_groupids%5B%5D=80&filter_groupids%5B%5D=78&filter_groupids%5B%5D=61&filter_groupids%5B%5D=64&filter_groupids%5B%5D=76&filter_groupids%5B%5D=75&filter_groupids%5B%5D=90&filter_groupids%5B%5D=94&filter_groupids%5B%5D=93&filter_groupids%5B%5D=89&filter_groupids%5B%5D=84&filter_groupids%5B%5D=15&filter_groupids%5B%5D=39&filter_groupids%5B%5D=40&filter_groupids%5B%5D=30&filter_groupids%5B%5D=112&filter_groupids%5B%5D=17&filter_groupids%5B%5D=41&filter_groupids%5B%5D=96&filter_groupids%5B%5D=42&filter_groupids%5B%5D=24&filter_groupids%5B%5D=33&filter_groupids%5B%5D=44&filter_groupids%5B%5D=35&filter_groupids%5B%5D=25&filter_groupids%5B%5D=113&filter_groupids%5B%5D=45&filter_groupids%5B%5D=37&filter_groupids%5B%5D=36&filter_groupids%5B%5D=26&filter_groupids%5B%5D=27&filter_groupids%5B%5D=28&filter_groupids%5B%5D=111&filter_groupids%5B%5D=98&filter_groupids%5B%5D=103&filter_groupids%5B%5D=99&filter_groupids%5B%5D=102&filter_groupids%5B%5D=104&filter_groupids%5B%5D=4&filter_application=&filter_name=&filter_severity=2&filter_inventory%5B0%5D%5Bfield%5D=type&filter_inventory%5B0%5D%5Bvalue%5D=&filter_evaltype=0&filter_tags%5B0%5D%5Btag%5D=&filter_tags%5B0%5D%5Boperator%5D=0&filter_tags%5B0%5D%5Bvalue%5D=&filter_show_tags=3&filter_tag_name_format=0&filter_tag_priority=&filter_set=1';
const URL_ControlM = 'http://192.168.126.132/zabbix/zabbix.php?action=problem.view&page=1&filter_show=1&filter_hostids%5B%5D=10409&filter_application=&filter_name=&filter_severity=0&filter_inventory%5B0%5D%5Bfield%5D=type&filter_inventory%5B0%5D%5Bvalue%5D=&filter_evaltype=0&filter_tags%5B0%5D%5Btag%5D=&filter_tags%5B0%5D%5Boperator%5D=0&filter_tags%5B0%5D%5Bvalue%5D=&filter_show_tags=3&filter_tag_name_format=0&filter_tag_priority=&filter_set=1';
const URL_Firewall = 'http://192.168.126.132/zabbix/zabbix.php?action=problem.view&page=1&filter_show=1&filter_hostids%5B%5D=10324&filter_application=&filter_name=&filter_severity=0&filter_inventory%5B0%5D%5Bfield%5D=type&filter_inventory%5B0%5D%5Bvalue%5D=&filter_evaltype=0&filter_tags%5B0%5D%5Btag%5D=&filter_tags%5B0%5D%5Boperator%5D=0&filter_tags%5B0%5D%5Bvalue%5D=&filter_show_tags=3&filter_tag_name_format=0&filter_tag_priority=&filter_set=1';
const USERNAME = "altsecadmin";
const PASSWORD = "Core@2024";

/**
 * Várriveis de controle de número ou grupo para envio de mensagens
 */
// const chatId é o número do grupo para envio de mensagens
const chatId = '120363395485533355@g.us';
// const controleNumber é o número do contato para envio de mensagens quando ocorre uma massiva
const controleNumber = '120363395485533355@g.us';

/**
 * Variáveis globais
 */
let browserGC;
let totalAlertCount;
let Gerais = [], ControlM = [], Firewall = [];
let cacheFile = path.join(__dirname, 'cache.json');

/**
 * Detector de sistemas operacionais para identificar o caminho do executável do Google Chrome
 */

if (os.platform() === 'linux') {
    browserGC = '/usr/bin/google-chrome';
} else if (os.platform() === 'win32') {
    browserGC = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
} else {
    console.log('Sistema operacional não suportado.');
    process.exit();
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
 *  Inicialização do cliente, caso ele não esteja autenticado, exibe o QR Code.
 */ 
const client = new Client({
    authStrategy: new LocalAuth(),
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
/**
 * Função para autenticar o cliente no WhatsApp por meio do QR Code.
 */
client.on('qr', (qr) => {
    console.log('🤳🏻 Cliente não autenticado. Favor escanear o QR Code.');
    qrcode.generate(qr, { small: true });
});
/**
 * Função para enviar mensagem ao WhatsApp quando tiver alerta novo
 */
client.on('ready', async () => {
    console.log('⭐ Cliente autenticado com sucesso!');
    console.log('🟩 Inicializando o bot...');
    console.log('🟡 Verificando se há alertas no dash, verificando Alertas Gerais');
    await viewAlertsGerais();
    if(Gerais.length > 0){
        
    }else{
        console.log('🟡Não há alertas Gerais, iniciando verificação do ControlM');
        await viewAlertsControlM();
        if(ControlM.length > 0){

        }else{
            console.log('🟡 Não há alertas no ControlM, iniciando verificação do Firewall');
            await viewAlertsFirewall();
            if(Firewall.length > 0){

            }else{
                console.log('🟡 Não há alertas no Firewall');
                setTimeout((){
                    console.log('🟡 Encerrando o cliente...');
                }, 3000);
                process.exit();
            }
        }   
    }
}, 5000);
/**
 * Função para logar no Zabbix
 */
async function loginZabbix() {
    console.log('🟡 Verificando se tem novos alertas...');
    browserGC = await startBrowser();
    const page = await browserGC.newPage();
    await page.setViewport({ width: 1920, height: 1080 });
    await page.goto(ZABBIX_LOGIN_URL, { waitUntil: 'networkidle0' });
    await page.type('#name', USERNAME);
    await page.type('#password', PASSWORD);
    await Promise.all([
        page.click('#enter'),
        page.waitForNavigation({ waitUntil: 'networkidle0' })
    ]);
};
/**
 * Verificação de alertas Gerais, ControlM e Firewall, verificando se tem alertas e se eles são > que information
 */
async function viewAlertsGerais() {
    console.log('🟡 Verificando se tem alertas...');
    await loginZabbix();
    const page = await browserGC.newPage();
    await page.setViewport({ width: 1920, height: 1080 });
    await page.goto(URL_Gerais, { waitUntil: 'networkidle0' }); // URL de alertas Gerais
    await page.waitForSelector('.problemHeader');

    Gerais = await page.evaluate(() => {
        let element = document.querySelector('.problemHeader');
        return Array.from(element).map(element => {
            let severity = element.querySelector('.severity').innerText;
            let description = element.querySelector('.description').innerText;
            return severity !== 'Information' ? { severity, description } : null;
        }).filter(alert => alert !== null);
    });

    console.log('🟢 Alertas Gerais:', Gerais);
    return Gerais;
};
async function viewAlertsControlM() {
    console.log('🟡 Verificando se tem alertas...');
    await loginZabbix();
    const page = await browserGC.newPage();
    await page.setViewport({ width: 1920, height: 1080 });
    await page.goto(URL_ControlM, { waitUntil: 'networkidle0' }); // URL de alertas ControlM
    await page.waitForSelector('.problemHeader');

    ControlM = await page.evaluate(() => {
        let element = document.querySelector('.problemHeader');
        return Array.from(element).map(element => {
            let severity = element.querySelector('.severity').innerText;
            let description = element.querySelector('.description').innerText;
            return severity !== 'Information' ? { severity, description } : null;
        }).filter(alert => alert !== null);
    });

    console.log('🟢 Alertas ControlM:', ControlM);
    return ControlM;
}
async function viewAlertsFirewall() {
    console.log('🟡 Verificando se tem alertas...');
    await loginZabbix();
    const page = await browserGC.newPage();
    await page.setViewport({ width: 1920, height: 1080 });
    await page.goto(URL_Firewall, { waitUntil: 'networkidle0' }); // URL de alertas Firewall
    await page.waitForSelector('.problemHeader');

    Firewall = await page.evaluate(() => {
        let element = document.querySelector('.problemHeader');
        return Array.from(element).map(element => {
            let severity = element.querySelector('.severity').innerText;
            let description = element.querySelector('.description').innerText;
            return severity !== 'Information' ? { severity, description } : null;
        }).filter(alert => alert !== null);
    });
    console.log('🟢 Alertas Firewall:', Firewall);
    return Firewall;
}
/**
 * Função para enviar mensagem ao WhatsApp quando tiver alertas novos
 */
async function sendAlertMessage(chatId,) {
    console.log('🟡 Preparando para enviar mensagem de alerta');
    try{
        enqueueMessage({chatId,message:'Notificamos o seguinte evento\n'}) //Mensagem que será enviada, precisa ser editada para por o alerta
        console.log('🟢 Mensagem de alerta enviada com sucesso');
    }catch(error){
        console.error('🔴 Erro ao enviar mensagem de alerta', error);
        try{
            console.log('🟡 Tentando enviar mensagem de alerta novamente');
            enqueueMessage({chatId,message:'Notificamos o seguinte evento\n'}) //Mensagem que será enviada, precisa ser editada para por o alerta
            console.log('🟢 Mensagem de alerta enviada com sucesso');
        }catch(error){
            console.error('🔴 Erro ao enviar mensagem de alerta', error,'encerrando programa!');
            
        }
        process.exit();
    }

};
/**
 * Função para enviar mensagem ao WhatsApp quando tiver massiva
 */
async function sendMassiveMessage(controleNumber) {
    console.log('🟡 Preparando para enviar mensagem de massiva');
    try{
        enqueueMessage({controleNumber,message:'Notificamos que temos "Colocar o número de alertas aqui" alertas na tela\n\n Equipe BOC'}) //Mensagem que será enviada
        console.log('🟢 Mensagem de massiva enviada com sucesso');
    }catch(error){
        console.error('🔴 Erro ao enviar mensagem de massiva', error);
        try{
            console.log('🟡 Tentando enviar mensagem de massiva novamente');
            enqueueMessage({controleNumber,message:'Notificamos que temos "Colocar o número de alertas aqui" alertas na tela\n\n Equipe BOC'}) //Mensagem que será enviada
            console.log('🟢 Mensagem de massiva enviada com sucesso');
        }catch(error){
            console.error('🔴 Erro ao enviar mensagem de massiva', error,'encerrando programa!');
            
        }
        process.exit();
    }
}

client.initialize();