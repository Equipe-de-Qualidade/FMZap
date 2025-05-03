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
// Verificar se as variáveis de ambiente foram carregadas
if (!process.env.ZABBIX_UP_URL) {
    console.error("❌ Variável ZABBIX_UP_URL não encontrada no arquivo .env");
    process.exit(1);
}
const ZABBIX_LOGIN_URL = process.env.ZABBIX_UP_URL;
const URL_BASE = ZABBIX_LOGIN_URL.replace('/index.php', '');
const URL_Gerais = `${URL_BASE}/zabbix.php?action=problem.view&page=1&filter_show=1&filter_groupids%5B%5D=83&filter_groupids%5B%5D=82&filter_groupids%5B%5D=87&filter_groupids%5B%5D=5&filter_groupids%5B%5D=56&filter_groupids%5B%5D=58&filter_groupids%5B%5D=57&filter_groupids%5B%5D=7&filter_groupids%5B%5D=59&filter_groupids%5B%5D=81&filter_groupids%5B%5D=60&filter_groupids%5B%5D=62&filter_groupids%5B%5D=79&filter_groupids%5B%5D=80&filter_groupids%5B%5D=78&filter_groupids%5B%5D=61&filter_groupids%5B%5D=64&filter_groupids%5B%5D=76&filter_groupids%5B%5D=75&filter_groupids%5B%5D=90&filter_groupids%5B%5D=94&filter_groupids%5B%5D=93&filter_groupids%5B%5D=89&filter_groupids%5B%5D=84&filter_groupids%5B%5D=15&filter_groupids%5B%5D=39&filter_groupids%5B%5D=40&filter_groupids%5B%5D=30&filter_groupids%5B%5D=112&filter_groupids%5B%5D=17&filter_groupids%5B%5D=41&filter_groupids%5B%5D=96&filter_groupids%5B%5D=42&filter_groupids%5B%5D=24&filter_groupids%5B%5D=33&filter_groupids%5B%5D=44&filter_groupids%5B%5D=35&filter_groupids%5B%5D=25&filter_groupids%5B%5D=113&filter_groupids%5B%5D=45&filter_groupids%5B%5D=37&filter_groupids%5B%5D=36&filter_groupids%5B%5D=26&filter_groupids%5B%5D=27&filter_groupids%5B%5D=28&filter_groupids%5B%5D=111&filter_groupids%5B%5D=98&filter_groupids%5B%5D=103&filter_groupids%5B%5D=99&filter_groupids%5B%5D=102&filter_groupids%5B%5D=104&filter_groupids%5B%5D=4&filter_application=&filter_name=&filter_severity=2&filter_inventory%5B0%5D%5Bfield%5D=type&filter_inventory%5B0%5D%5Bvalue%5D=&filter_evaltype=0&filter_tags%5B0%5D%5Btag%5D=&filter_tags%5B0%5D%5Boperator%5D=0&filter_tags%5B0%5D%5Bvalue%5D=&filter_show_tags=3&filter_tag_name_format=0&filter_tag_priority=&filter_set=1`;
const URL_ControlM = `${URL_BASE}/zabbix.php?action=problem.view&page=1&filter_show=1&filter_hostids%5B%5D=10409&filter_application=&filter_name=&filter_severity=2&filter_inventory%5B0%5D%5Bfield%5D=type&filter_inventory%5B0%5D%5Bvalue%5D=&filter_evaltype=0&filter_tags%5B0%5D%5Btag%5D=&filter_tags%5B0%5D%5Boperator%5D=0&filter_tags%5B0%5D%5Bvalue%5D=&filter_show_tags=3&filter_tag_name_format=0&filter_tag_priority=&filter_set=1`;
const URL_Firewall = `${URL_BASE}/zabbix.php?action=problem.view&page=1&filter_show=1&filter_hostids%5B%5D=10324&filter_application=&filter_name=&filter_severity=2&filter_inventory%5B0%5D%5Bfield%5D=type&filter_inventory%5B0%5D%5Bvalue%5D=&filter_evaltype=0&filter_tags%5B0%5D%5Btag%5D=&filter_tags%5B0%5D%5Boperator%5D=0&filter_tags%5B0%5D%5Bvalue%5D=&filter_show_tags=3&filter_tag_name_format=0&filter_tag_priority=&filter_set=1`;
// Verificar se as variáveis de credenciais foram carregadas
if (!process.env.ZABBIX_UP_USERNAME || !process.env.ZABBIX_UP_PASSWORD) {
    console.error("❌ Credenciais do Zabbix não encontradas no arquivo .env");
    process.exit(1);
}
const USERNAME = process.env.ZABBIX_UP_USERNAME;
const PASSWORD = process.env.ZABBIX_UP_PASSWORD;

/**
 * Configurações do WhatsApp
 */
const chatId = process.env.WHATSAPP_GRUPO_UP;
const controleNumber = process.env.WHATSAPP_GRUPO_CONTROLE;

/**
 * Variáveis globais e cache
 */
let cacheFile = path.join(__dirname, 'cache_UP.json');
const MIN_DURATION = 2; // minutos
const MAX_DURATION = 7; // minutos

/**
 * Função para carregar o cache de alertas já enviados
 */
function loadCache() {
    if (fs.existsSync(cacheFile)) {
        try {
            const data = fs.readFileSync(cacheFile, 'utf8');
            return JSON.parse(data);
        } catch (err) {
            console.error('Erro ao ler o cache:', err);
            return [];
        }
    } else {
        return [];
    }
}

/**
 * Função para salvar o cache atualizado
 */
function saveCache(cache) {
    try {
        fs.writeFileSync(cacheFile, JSON.stringify(cache, null, 2));
    } catch (err) {
        console.error('Erro ao salvar o cache:', err);
    }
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
 * Função para envio de mensagens
 */
function enqueueMessage({ chatId, message }) {
    enviarParaApi({
        groupId: chatId,
        message: message,
        tipo: 2
    })
    .then(() => console.log(`Mensagem enviada para ${chatId}`))
    .catch(err => console.error(`Erro ao enviar mensagem para ${chatId}:`, err));
}

/**
 * Função para fazer login no Zabbix e retornar a página autenticada
 */
async function loginZabbix(browser) {
    console.log('🟡 Realizando login no Zabbix...');
    try {
        const page = await browser.newPage();
        await page.setViewport({ width: 1920, height: 1080 });
        await page.goto(ZABBIX_LOGIN_URL, { waitUntil: 'networkidle0' });
        await page.type('#name', USERNAME);
        await page.type('#password', PASSWORD);
        await Promise.all([
            page.click('#enter'),
            page.waitForNavigation({ waitUntil: 'networkidle0' })
        ]);
        console.log('✅ Login no Zabbix realizado com sucesso.');
        return page;
    } catch (error) {
        console.error('❌ Falha ao conectar ao Zabbix.');
        throw error;
    }
}

/**
 * Função para verificar a conexão com o Zabbix e retornar a página autenticada
 */
async function checkZabbixConnection(browser) {
    console.log('🟡 Verificando conexão com o Zabbix...');
    try {
        const page = await loginZabbix(browser);
        console.log('✅ Conexão com o Zabbix bem-sucedida.');
        return page;
    } catch (error) {
        console.error('❌ Falha ao conectar ao Zabbix.');
        enqueueMessage({ chatId: controleNumber, message: "⚠ Houve problemas ao tentar conectar no Zabbix (Provável queda de VPN).\nCancelado a execução do script. Recomendado a análise do Analista!" });
        console.log('🛑 Erro de conexão com o Zabbix detectado. Enviando mensagem e interrompendo execução.');
        return null;
    }
}

/**
 * Função auxiliar para converter duração (ex.: "3m20s", "1h2m") em minutos
 */
function parseDurationToMinutes(durationStr) {
    let hours = 0, minutes = 0, seconds = 0;
    const matchH = durationStr.match(/(\d+)h/);
    if (matchH) { hours = parseInt(matchH[1]); }
    const matchM = durationStr.match(/(\d+)m/);
    if (matchM) { minutes = parseInt(matchM[1]); }
    const matchS = durationStr.match(/(\d+)s/);
    if (matchS) { seconds = parseInt(matchS[1]); }
    return hours * 60 + minutes + (seconds / 60);
}

/**
 * Função para extrair alertas de uma página do Zabbix
 */
async function extractAlerts(page) {
    await page.waitForSelector('.list-table', { timeout: 10000 });
    await new Promise(resolve => setTimeout(resolve, 2000));
    const alerts = await page.evaluate(() => {
        const rows = Array.from(document.querySelectorAll('.list-table tbody tr'));
        const alertData = [];
        rows.forEach(row => {
            const cells = row.querySelectorAll('td');
            if (cells.length < 9) return;
            const startTime = cells[0].innerText.trim();
            const severity = cells[2].innerText.trim();
            const host = cells[6].innerText.trim();
            const problem = cells[7].innerText.trim();
            const durationStr = cells[8].innerText.trim();
            alertData.push({ host, problem, severity, startTime, durationStr });
        });
        return alertData;
    });
    return alerts;
}

/**
 * Funções para extrair alertas por tipo usando a mesma página autenticada
 */
async function viewAlertsGerais(page) {
    console.log('🟡 Verificando alertas Gerais...');
    await page.goto(URL_Gerais, { waitUntil: 'networkidle0' });
    return await extractAlerts(page);
}

async function viewAlertsControlM(page) {
    console.log('🟡 Verificando alertas ControlM...');
    await page.goto(URL_ControlM, { waitUntil: 'networkidle0' });
    return await extractAlerts(page);
}

async function viewAlertsFirewall(page) {
    console.log('🟡 Verificando alertas Firewall...');
    await page.goto(URL_Firewall, { waitUntil: 'networkidle0' });
    return await extractAlerts(page);
}

/**
 * Função para enviar alerta individual
 */
async function sendAlertMessage(chatId, alert) {
    const message = `Notificamos o seguinte evento: \n*Host:* ${alert.host}\n*Problema:* ${alert.problem}\n*Severidade:* ${alert.severity}\n\nEquipe BOC`;
    console.log('🟡 Enviando alerta individual para o WhatsApp.');
    enqueueMessage({ chatId, message });
    process.stdout.write('\x07');
}

/**
 * Função para enviar mensagem massiva em caso de mais de 10 alertas novos
 */
async function sendMassiveMessage(controleNumber, count) {
    const message = `⚠️ Foram detectados ${count} alertas novos de uma só vez. Envio individual cancelado. Verifique imediatamente! ⚠️\n\nEquipe BOC`;
    console.log('🟡 Preparando para enviar mensagem massiva:', message);
    enqueueMessage({ chatId: controleNumber, message });
    process.stdout.write('\x07');
}

/**
 * Função principal para processamento dos alertas
 */
async function processAlerts() {
    const browser = await puppeteer.launch({
        headless: true,
        args: [
            '--no-sandbox',
            '--disable-setuid-sandbox',
            '--window-size=1920,1080'
        ],
        defaultViewport: null
    });

    try {
        const page = await checkZabbixConnection(browser);
        if (!page) {
            console.log('🛑 Conexão com Zabbix falhou. Finalizando execução.');
            return;
        }

        const gerais = await viewAlertsGerais(page);
        const controlM = await viewAlertsControlM(page);
        const firewall = await viewAlertsFirewall(page);

        console.log("🟦 Resumo dos alertas por dashboard:");
        const dashboards = [
            { name: "Alertas Gerais", alerts: gerais },
            { name: "ControlM", alerts: controlM },
            { name: "Firewall", alerts: firewall }
        ];

        let cache = loadCache();
        let cacheSet = new Set(cache);

        dashboards.forEach(d => {
            const totalAlerts = d.alerts.length;
            const eligible = d.alerts.filter(alert => {
                if (alert.severity.trim() === "Information") return false;
                const mins = parseDurationToMinutes(alert.durationStr);
                if (mins <= MIN_DURATION || mins > MAX_DURATION) return false;
                const key = `${alert.host}|${alert.problem}|${alert.startTime}`;
                return !cacheSet.has(key);
            });
            console.log(`🔵 Novos elegíveis em ${d.name}: ${eligible.length} de ${totalAlerts}`);
        });

        const all = [...gerais, ...controlM, ...firewall];
        let newAlerts = [];

        for (let alert of all) {
            const key = `${alert.host}|${alert.problem}|${alert.startTime}`;
            if (cacheSet.has(key) || alert.severity.trim() === "Information") {
                cacheSet.add(key);
                continue;
            }
            const mins = parseDurationToMinutes(alert.durationStr);
            if (mins <= MIN_DURATION || mins > MAX_DURATION) continue;
            newAlerts.push({ ...alert, uniqueKey: key });
        }

        console.log(`🟢 Total novos antes de dedup: ${newAlerts.length}`);

        const map = {};
        let dup = false;
        newAlerts.forEach(a => {
            if (map[a.uniqueKey]) {
                map[a.uniqueKey].count = (map[a.uniqueKey].count||1) + 1;
                dup = true;
            } else {
                map[a.uniqueKey] = a;
            }
        });

        if (dup) {
            enqueueMessage({ chatId: controleNumber, message: "⚠ Detectada duplicidade de alertas; enviando singularmente." });
        }

        const deduped = Object.values(map);
        console.log(`🟢 Total após dedup: ${deduped.length}`);

        if (deduped.length > 10) {
            await sendMassiveMessage(controleNumber, deduped.length);
        } else {
            for (let alert of deduped) {
                await sendAlertMessage(chatId, alert);
                cacheSet.add(alert.uniqueKey);
            }
        }

        saveCache(Array.from(cacheSet));
    } catch (error) {
        console.error('Erro durante o processamento:', error);
    } finally {
        await browser.close();
        console.log('🟨 Processamento de alertas concluído. Encerrando execução.');
    }
}

// Iniciar o processamento dos alertas
console.log('⭐ Iniciando verificação de alertas...');
processAlerts()
    .then(() => {
        console.log('✅ Processamento concluído com sucesso.');
        process.exit(0);
    })
    .catch(error => {
        console.error('❌ Erro durante o processamento:', error);
        process.exit(1);
    });
