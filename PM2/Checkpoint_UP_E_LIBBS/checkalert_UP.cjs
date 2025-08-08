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
const { exec } = require('child_process');


// Carrega as variáveis de ambiente ANTES de usar
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

/**
 * Função para converter data serial do Excel para objeto Date
 */
function excelSerialToDate(serial) {
    const utcDays = Math.floor(serial - 25569);
    const utcValue = utcDays * 86400;
    const date = new Date(utcValue * 1000);
    return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

/**
 * Função para carregar os plantonistas do JSON
 */
function loadPlantonistas(jsonPath) {
    const jsonData = fs.readFileSync(jsonPath, 'utf8');
    const plantonistas = JSON.parse(jsonData);
    
    return plantonistas.map(p => {
        // Converter datas seriais para objetos Date
        const inicio = excelSerialToDate(p.Inicio);
        const fim = excelSerialToDate(p.Fim);
        
        // Adicionar horas baseadas no campo Start-time/End-time
        inicio.setHours(Math.floor(p['Start-time'] * 24));
        inicio.setMinutes(Math.round((p['Start-time'] * 24 * 60) % 60));
        
        fim.setHours(Math.floor(p['End-time'] * 24));
        fim.setMinutes(Math.round((p['End-time'] * 24 * 60) % 60));
        
        return {
            Nome: p.Plantonista,
            Inicio: inicio,
            Fim: fim,
            'Contato 1': p['Contato 1'],
            'Contato 2': p['Contato 2']
        };
    });
}

// Alterar o caminho para o arquivo JSON
const plantonistas = loadPlantonistas(path.resolve(__dirname, 'Plantonistas_UP.json'));

/**
 * Função para obter os plantonistas para um alerta específico
 */
function getPlantonistasForAlert(alertTime) {
    const alertDate = new Date(alertTime);
    return plantonistas.filter(row => {
        const inicio = new Date(row.Inicio);
        const fim = new Date(row.Fim);
        
        // Verificar se é o mesmo dia
        const mesmoDia = 
            alertDate.getDate() === inicio.getDate() &&
            alertDate.getMonth() === inicio.getMonth() &&
            alertDate.getFullYear() === inicio.getFullYear();
        
        // Verificar se está no horário
        const horaAtual = alertDate.getHours();
        const minutoAtual = alertDate.getMinutes();
        const minutosAtuais = (horaAtual * 60) + minutoAtual;
        
        const horaInicio = inicio.getHours();
        const minutoInicio = inicio.getMinutes();
        const minutosInicio = (horaInicio * 60) + minutoInicio;
        
        const horaFim = fim.getHours();
        const minutoFim = fim.getMinutes();
        const minutosFim = (horaFim * 60) + minutoFim;
        
        const isPlantonista = mesmoDia && 
                             minutosAtuais >= minutosInicio && 
                             minutosAtuais <= minutosFim;

        if (isPlantonista) {
            let contatos = [];
            if (row['Contato 1']) contatos.push(row['Contato 1']);
            if (row['Contato 2']) contatos.push(row['Contato 2']);
            console.log(`✅ Plantonista ativo: ${row.Nome} (${inicio.toLocaleTimeString()} - ${fim.toLocaleTimeString()}) | Contatos: ${contatos.join(' e ')}`);
        } else {
            console.log(`🔍 Plantonista fora do horário: ${row.Nome} (${inicio.toLocaleTimeString()} - ${fim.toLocaleTimeString()})`);
        }
        return isPlantonista;
    });
}

/**
 * Função para avisar os plantonistas ativos no grupo 
 */
function avisarPlantonistasAtivos(grupoId) {
    const agora = new Date();
    const ativos = plantonistas.filter(row => {
        const inicio = new Date(row.Inicio);
        const fim = new Date(row['Fim']);
        return agora >= inicio && agora <= fim;
    });

    // Carregar cache
    let cacheAviso = {};
    const cacheAvisoFile = path.join(__dirname, 'cache_aviso_turno.json');
    if (fs.existsSync(cacheAvisoFile)) {
        cacheAviso = JSON.parse(fs.readFileSync(cacheAvisoFile, 'utf8'));
    }

    // Se não há plantonistas ativos, sai
    if (ativos.length === 0) return;

    // Identifica chave única do turno (nome + início)
    const turnoKey = ativos.map(p => `${p.Nome}-${p.Inicio.toISOString()}`).join(',');

    // Verifica se já foi avisado
    if (cacheAviso.ultimaChave === turnoKey) {
        console.log("⏩ Já avisei para este turno, pulando envio.");
        return;
    }

    // Monta mensagem
    const mensagem = 'Plantonistas ativos agora:\n' + ativos.map(p => {
        let contatos = [];
        if (p['Contato 1']) contatos.push(p['Contato 1']);
        if (p['Contato 2']) contatos.push(p['Contato 2']);
        return `• ${p['Nome']}: ${contatos.join(' e ')}`;
    }).join('\n');

    // Envia
    enqueueMessage({ chatId: grupoId, message: mensagem });

    // Salva no cache
    fs.writeFileSync(cacheAvisoFile, JSON.stringify({ ultimaChave: turnoKey }));
}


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
 * Configurações do Telegram
 */
const telegramChatId = process.env.TELEGRAM_GRUPO_UP;
const telegramControleNumber = process.env.TELEGRAM_GRUPO_CONTROLE;
const telegramApiPort = process.env.API_PORT_TELEGRAM || 3242;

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
async function enviarParaApiWhatsApp(data) {
    return new Promise((resolve, reject) => {
        const jsonData = JSON.stringify(data);
        const apiToken = process.env.API_TOKEN;

        const options = {
            hostname: 'localhost',
            port: 3241,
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
                        reject(new Error(response.error || 'Erro ao enviar mensagem WhatsApp'));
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
 * Função para envio de mensagens (WhatsApp + Telegram) 
 */
function enqueueMessage({ chatId, message, mentions }) {
    const payload = {
        groupId: chatId,
        message: message,
        tipo: 2
    };

    if (mentions && mentions.length) {
        payload.mentions = mentions; 
    }

    enviarParaApiWhatsApp(payload)
      .then(() => console.log(`Mensagem WhatsApp enviada para ${chatId}`))
      .catch(err => console.error(`Erro ao enviar mensagem WhatsApp para ${chatId}:`, err));

    // Telegram
    if (telegramChatId) {
        enviarParaApiTelegram({
            groupId: telegramChatId,
            message: message,
            tipo: 2
        }).catch(err => console.error(`Erro ao enviar mensagem Telegram para ${telegramChatId}:`, err));
    }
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
 * Sistema sonoros de alertas
 * 1 - Para severidade
 */
async function alertBySeverity(severity, host, problem) {
    switch(severity.toLowerCase()) {
        case 'disaster':
        case 'high':
            await alarm.fullAlarm('critical', `CRÍTICO: ${host}`);
            break;
        case 'average':
            await alarm.zabbixAlarm();
            break;
        case 'warning':
            await alarm.emergencyAlarm(2000); // 2 segundos
            break;
        case 'information':
            await alarm.systemBeep();
            break;
        default:
            await alarm.zabbixAlarm();
    }
}

/**
 * 2 - Para multiplos alertas
 */
async function handleMultipleAlerts(alertCount) {
    if (alertCount > 20) {
        await alarm.fullAlarm('emergency', `${alertCount} ALERTAS CRÍTICOS!`);
    } else if (alertCount > 10) {
        await alarm.emergencyAlarm(3000);
    } else {
        await alarm.zabbixAlarm();
    }
}

/**
 * Alerta especificos
 */
async function customZabbixAlerts(alertType, alert) {
    switch(alertType) {
        case 'controlm':
            console.log('🎛️ Alerta ControlM detectado');
            await alarm.criticalAlarm(); // SOS para ControlM
            break;
        case 'firewall':
            console.log('🔥 Alerta Firewall detectado');
            await alarm.emergencyAlarm(2500);
            break;
        case 'gerais':
            console.log('⚡ Alerta Geral detectado');
            await alarm.zabbixAlarm();
            break;
        default:
            await alarm.systemSoundAlarm();
    }
}

/**
 * Função para converter número de telefone para JID (WhatsApp)
 */
function formatToWhatsappId(phone) {
    if (!phone) return null;
    const digits = phone.replace(/\D/g, ''); 
    return `${digits}@c.us`; 
}
/**
 * Função para enviar mensagem de alerta para os plantonistas
 */
async function sendAlertMessage(chatId, alert) {
    const plantas = getPlantonistasForAlert(alert.startTime);
    console.log('Plantonistas encontrados:', plantas);

    // Montar mensagem de plantonistas
    let marcacoes = plantas.map(p => {
        const contatos = [];
        if (p['Contato 1']) contatos.push(p['Contato 1']);
        if (p['Contato 2']) contatos.push(p['Contato 2']);
        return `${p.Nome} (${contatos.join(' e ')})`;
    }).join(', ');

    // Gerar lista de menções
    const mentions = plantas
        .flatMap(p => [p['Contato 1'], p['Contato 2']])
        .filter(Boolean)
        .map(formatToWhatsappId);

    const message = `Notificamos o seguinte evento:\n*Host:* ${alert.host}\n*Problema:* ${alert.problem}\n*Severidade:* ${alert.severity}\n*Plantonistas:* ${marcacoes}\n\nEquipe BOC`;

    // Enviar mensagem para WhatsApp
    enqueueMessage({ chatId, message, mentions });

    await alertBySeverity(alert.severity, alert.host, alert.problem);
}
/**
 * Função para enviar mensagem massiva em caso de mais de 10 alertas novos
 */
async function sendMassiveMessage(controleNumber, count) {
    const message = `⚠️ Foram detectados ${count} alertas novos de uma só vez. Envio individual cancelado. Verifique imediatamente! ⚠️\n\nEquipe BOC`;
    console.log('🟡 Preparando para enviar mensagem massiva:', message);

    // Enviar para WhatsApp
    enqueueMessage({ chatId: controleNumber, message });

    // Enviar para Telegram (grupo controle)
    enviarParaApiTelegram({
        groupId: telegramControleNumber,
        message: message,
        tipo: 2
    })
        .then(() => console.log(`Mensagem massiva Telegram enviada`))
        .catch(err => console.error(`Erro ao enviar mensagem massiva Telegram:`, err));

    await alarm.fullAlarm('emergency', `${count} ALERTAS DETECTADOS!`);
}

/**
 * Função principal para processamento dos alertas
 */
async function processAlerts() {
    avisarPlantonistasAtivos(controleNumber);
    const browser = await puppeteer.launch({
        headless: false,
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
                if (alert.host.includes('ControlM')) {
                    await customZabbixAlerts('controlm', alert);
                } else if (alert.host.includes('Firewall')) {
                    await customZabbixAlerts('firewall', alert);
                } else {
                    await customZabbixAlerts('gerais', alert);
                }
                cacheSet.add(alert.uniqueKey);
                await new Promise(resolve => setTimeout(resolve, 1000));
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

/**
 * Função para testar o sistema de alarmes
 */
async function testAlarms() {
    console.log('🧪 Testando sistema de alarmes...');

    const testAlert = {
        host: 'srv-prod-01',
        problem: 'High CPU utilization',
        severity: 'High'
    };

    await alertBySeverity(testAlert.severity, testAlert.host, testAlert.problem);
}

/**
 * Função para processar novos alertas (wrapper para compatibilidade)
 */
async function processNewAlerts() {
    return await processAlerts();
}

/**
 * Para configurar alarmes silenciosos (apenas visual):
 */
async function silentMode(alert) {
    await alarm.visualAlarm(`${alert.severity}: ${alert.host}`);
}

/**
 * Para modo debug com alarmes:
 */
async function debugModeAlarm(message) {
    console.log(`🐛 DEBUG: ${message}`);
    await alarm.systemBeep(); // Beep simples para debug
}

class AlarmSystem {
    constructor() {
        this.platform = os.platform();
        this.isLinux = this.platform === 'linux';
        this.isWindows = this.platform === 'win32';
        this.isMac = this.platform === 'darwin';

        console.log(`🔊 Sistema de alarmes inicializado para ${this.platform}`);
    }

    /**
     * Executa comando de som baseado na plataforma
     */
    async executeSound(command) {
        return new Promise((resolve, reject) => {
            exec(command, (error, stdout, stderr) => {
                if (error) {
                    console.warn(`⚠️ Erro no alarme sonoro: ${error.message}`);
                    resolve(false);
                } else {
                    resolve(true);
                }
            });
        });
    }
    /**
     * Beep simples do sistema
     */
    async systemBeep() {
        console.log('🔔 Beep do sistema');

        if (this.isLinux || this.isMac) {
            // Caractere BEL para beep nativo do terminal
            process.stdout.write('\x07');
            // Comando alternativo para sistemas com 'beep' instalado
            await this.executeSound('(echo -e "\\a" || beep) 2>/dev/null');
        } else if (this.isWindows) {
            // PowerShell para CMD e Terminal do Windows
            await this.executeSound(
                'powershell.exe "[console]::beep(800, 300)"'
            );
        }
    }
    /**
     * Alarme para alertas do Zabbix (som moderado)
     */
    async zabbixAlarm() {
        console.log('📊 Alarme Zabbix ativado');

        if (this.isLinux || this.isMac) {
            // Série de beeps do terminal
            process.stdout.write('\x07\x07\x07');
            await this.executeSound('(echo -e "\\a\\a\\a" || beep -r 3) 2>/dev/null');
        } else if (this.isWindows) {
            await this.executeSound(
                'powershell.exe "1..3 | % { [console]::beep(800, 200); Start-Sleep -Milliseconds 200 }"'
            );
        }
    }


    /**
     * Alarme crítico (SOS - 3 beeps curtos, 3 longos, 3 curtos)
     */
       async criticalAlarm() {
        console.log('🚨 ALARME CRÍTICO - SOS');

        if (this.isLinux || this.isMac) {
            // Padrão SOS: ... --- ...
            process.stdout.write('\x07\x07\x07'); // 3 curtos
            await new Promise(resolve => setTimeout(resolve, 300));
            process.stdout.write('\x07\x07\x07'); // 3 longos
            await new Promise(resolve => setTimeout(resolve, 500));
            process.stdout.write('\x07\x07\x07'); // 3 curtos

            // Comando alternativo
            await this.executeSound('(echo -e "\\a\\a\\a" && sleep 0.3 && echo -e "\\a\\a\\a" && sleep 0.5 && echo -e "\\a\\a\\a")');
        } else if (this.isWindows) {
            await this.executeSound(
                `powershell.exe `
                + `"1..3 | % { [console]::beep(1000, 300); Start-Sleep -Milliseconds 100 }; `
                + `Start-Sleep -Milliseconds 300; `
                + `1..3 | % { [console]::beep(1000, 700); Start-Sleep -Milliseconds 100 }; `
                + `Start-Sleep -Milliseconds 500; `
                + `1..3 | % { [console]::beep(1000, 300); }"`
            );
        }
    }

    /**
     * Alarme de emergência com duração customizada
     */
       async emergencyAlarm(duration = 3000) {
        console.log(`🚨 Alarme de emergência (${duration}ms)`);

        if (this.isLinux || this.isMac) {
            // Beep contínuo
            process.stdout.write('\x07');
            // Comando alternativo
            await this.executeSound(`(echo -e "\\a" || beep -l ${duration}) 2>/dev/null`);
        } else if (this.isWindows) {
            await this.executeSound(
                `powershell.exe "[console]::beep(1200, ${duration})"`
            );
        }
    }

    /**
     * Alarme completo com mensagem personalizada
     */
    async fullAlarm(type = 'alert', message = 'System Alert') {
        console.log(`🔥 Alarme completo: ${type} - ${message}`);

        switch (type.toLowerCase()) {
            case 'critical':
                await this.criticalAlarm();
                break;
            case 'emergency':
                await this.emergencyAlarm(4000);
                break;
            case 'warning':
                await this.zabbixAlarm();
                break;
            default:
                await this.systemBeep();
        }

        // Mensagem adicional para sistemas com TTS
        if (this.isMac) {
            await this.executeSound(`say "${message}" --rate=180`);
        } else if (this.isWindows) {
            // Windows TTS se disponível
            await this.executeSound(`powershell -c "Add-Type -AssemblyName System.Speech; (New-Object System.Speech.Synthesis.SpeechSynthesizer).Speak('${message}')"`);
        }
    }

    /**
     * Alarme baseado na severidade do Zabbix
     */
    async severityAlarm(severity, host = '', problem = '') {
        const severityLower = severity.toLowerCase();

        console.log(`🎯 Alarme por severidade: ${severity} - ${host}`);

        switch (severityLower) {
            case 'disaster':
                await this.fullAlarm('critical', `Disaster on ${host}`);
                break;
            case 'high':
                await this.criticalAlarm();
                break;
            case 'average':
                await this.emergencyAlarm(2000);
                break;
            case 'warning':
                await this.zabbixAlarm();
                break;
            case 'information':
                await this.systemBeep();
                break;
            default:
                await this.zabbixAlarm();
        }
    }

    /**
     * Alarme visual (apenas logs, sem som)
     */
    async visualAlarm(message) {
        console.log(`👁️ ALERTA VISUAL: ${message}`);
        console.log('🔔'.repeat(50));
        console.log(`   ${message.toUpperCase()}   `);
        console.log('🔔'.repeat(50));
    }

    /**
     * Som do sistema genérico
     */
    async systemSoundAlarm() {
        console.log('🔊 Som do sistema genérico');

        if (this.isLinux) {
            await this.executeSound('speaker-test -t sine -f 600 -l 2 -s 1 2>/dev/null || echo -e "\\a\\a"');
        } else if (this.isWindows) {
            await this.executeSound('powershell -c "[console]::beep(600,1000)"');
        } else if (this.isMac) {
            await this.executeSound('say "System Alert"');
        }
    }

    /**
     * Teste de todos os alarmes
     */
    async testAllAlarms() {
        console.log('🧪 Testando todos os alarmes...');

        console.log('1. Beep simples...');
        await this.systemBeep();
        await this.sleep(1000);

        console.log('2. Alarme Zabbix...');
        await this.zabbixAlarm();
        await this.sleep(1000);

        console.log('3. Alarme de emergência...');
        await this.emergencyAlarm(1500);
        await this.sleep(1000);

        console.log('4. Alarme crítico (SOS)...');
        await this.criticalAlarm();
        await this.sleep(2000);

        console.log('✅ Teste de alarmes concluído!');
    }

    /**
     * Utilitário para pausas
     */
    async sleep(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    /**
     * Verifica se o sistema de som está disponível
     */
    async checkSoundSystem() {
        console.log('🔍 Verificando sistema de som...');

        let available = false;

        if (this.isLinux) {
            available = await this.executeSound('which speaker-test > /dev/null 2>&1');
            if (!available) {
                console.log('ℹ️ speaker-test não encontrado, usando beep básico');
            }
        } else if (this.isWindows) {
            available = true; // PowerShell geralmente está disponível
        } else if (this.isMac) {
            available = await this.executeSound('which say > /dev/null 2>&1');
        }

        console.log(`🔊 Sistema de som ${available ? 'disponível' : 'limitado'}`);
        return available;
    }
}

const alarm = new AlarmSystem();

/**
 * Exporta as funções principais
 */
module.exports = {
    AlarmSystem,
    alertBySeverity,
    handleMultipleAlerts,
    customZabbixAlerts,
    processNewAlerts,
    testAlarms,
    silentMode,
    debugModeAlarm
};

// Iniciar o processamento dos alertas apenas se for executado diretamente
if (require.main === module) {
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
}
