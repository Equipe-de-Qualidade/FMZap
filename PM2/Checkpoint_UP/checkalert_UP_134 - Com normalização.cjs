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
const {error} = require("qrcode-terminal");

// Carrega as variáveis de ambiente ANTES de usar
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

/**
 * Função para obter os dados JSON dos plantonistas
 */
function getPlantonistasData() {
    const planton_json = path.join(__dirname, 'Plantonistas_UP.json');
    if (!fs.existsSync(planton_json)) return [];

    const rawData = fs.readFileSync(planton_json, 'utf8');
    const jsonData = JSON.parse(rawData);

    /**
     * Normaliza os campos de tempo para garantir consistência
     */
    return jsonData.map(p => ({
        ...p,
        start_time: p['Start-time'] ?? p['Start_time'] ?? p.start_time ?? 0,
        end_time: p['End-time'] ?? p['End_time'] ?? p.end_time ?? 0
    }));
}

function horaParaMinutos(hora) {
    return Math.floor((hora || 0) * 24) * 60
         + Math.round((((hora || 0) * 24) - Math.floor((hora || 0) * 24)) * 60);
}

function getPlantonistaAtual() {
    const plantonistas = getPlantonistasData();
    const agora = new Date();
    const minutosAgora = agora.getHours() * 60 + agora.getMinutes();

    const encontrado = plantonistas.find(p => {
        const sm = horaParaMinutos(p.start_time);
        const em = horaParaMinutos(p.end_time);

        
        if (sm < em) {
            return minutosAgora >= sm && minutosAgora < em;
        }
        
        return minutosAgora >= sm || minutosAgora < em;
    });

    if (!encontrado) return null;

    return {
        nome: encontrado.Plantonista,
        contatos: [encontrado['Contato 1'], encontrado['Contato 2']].filter(Boolean)
    };
}

const plantonista = getPlantonistaAtual();

/**
 * Lista de plantonistas atuais
 */
function getPlantonistasAtuais() {
    try{
        const filePath = path.join(__dirname, 'Plantonistas_UP.json');
        const data = fs.readFileSync(filePath, 'utf8');
        const plantonistas = JSON.parse(data);
        if(!Array.isArray(plantonistas)) {
            console.error('⚠️ Formato inválido no arquivo Plantonistas_UP.json');
            return [];
        }
        return plantonistas;
    }catch (error) {
        console.error('❌ Erro ao ler o arquivo Plantonistas_UP.json:', error);
        return [];
    }
}

/**
 * Função para verificar se o host está na lista de ignorados
 * NOVO: Adicionado conforme solicitação
 */
function checkIgnoredHost(hostName) {
    try {
        const ignoredPath = path.join(__dirname, 'hosts_ignoradas_134.txt');
        
        // Se o arquivo não existir, não ignora ninguém
        if (!fs.existsSync(ignoredPath)) {
            return false;
        }

        const data = fs.readFileSync(ignoredPath, 'utf8');
        
        // Cria um array com as linhas, remove espaços e linhas vazias
        const ignoredHosts = data.split('\n')
            .map(line => line.trim())
            .filter(line => line.length > 0);

        // Verifica se o host atual está na lista
        return ignoredHosts.includes(hostName.trim());
    } catch (error) {
        console.error('Erro ao verificar hosts ignoradas:', error);
        return false;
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
        console.log('📢 Alarme Zabbix ativado');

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
                console.log('⚠️ speaker-test não encontrado, usando beep básico');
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

if (plantonista) {
    console.log(`👤 Plantonista atual: ${plantonista.nome}`);
    console.log(`📱 Contatos: ${plantonista.contatos.join(', ')}`);
} else {
    console.log('⚠️ Nenhum plantonista encontrado para este horário.');
}

/**
 * Configurações do Zabbix UP 134
 * Verificar se as variáveis de ambiente foram carregadas
 */
if (!process.env.ZABBIX_UP_134_URL) {
    console.error("❌ Variável ZABBIX_UP_134_URL não encontrada no arquivo .env");
    process.exit(1);
}
const ZABBIX_LOGIN_URL = process.env.ZABBIX_UP_134_URL;
const URL_BASE = ZABBIX_LOGIN_URL.replace('/index.php','');
const URL_Gerais = `${URL_BASE}/zabbix.php?show=3&name=&severities%5B2%5D=2&severities%5B3%5D=3&severities%5B4%5D=4&severities%5B5%5D=5&inventory%5B0%5D%5Bfield%5D=type&inventory%5B0%5D%5Bvalue%5D=&evaltype=0&tags%5B0%5D%5Btag%5D=&tags%5B0%5D%5Boperator%5D=0&tags%5B0%5D%5Bvalue%5D=&show_tags=3&tag_name_format=0&tag_priority=&show_opdata=0&show_suppressed=1&unacknowledged=1&filter_name=&filter_show_counter=0&filter_custom_time=0&sort=clock&sortorder=DESC&age_state=0&compact_view=0&show_timeline=0&details=0&highlight_row=0&action=problem.view&groupids%5B%5D=206`;
const URL_ControlM = `${URL_BASE}/zabbix.php?show=3&name=&severities%5B1%5D=1&severities%5B2%5D=2&severities%5B3%5D=3&severities%5B4%5D=4&severities%5B5%5D=5&inventory%5B0%5D%5Bfield%5D=type&inventory%5B0%5D%5Bvalue%5D=&evaltype=0&tags%5B0%5D%5Btag%5D=&tags%5B0%5D%5Boperator%5D=0&tags%5B0%5D%5Bvalue%5D=&show_tags=3&tag_name_format=0&tag_priority=&show_opdata=0&show_suppressed=1&unacknowledged=1&filter_name=&filter_show_counter=0&filter_custom_time=0&sort=clock&sortorder=DESC&age_state=0&compact_view=0&show_timeline=0&details=0&highlight_row=0&action=problem.view&groupids%5B%5D=222`;
const URL_Firewall = `${URL_BASE}/zabbix.php?show=3&name=&severities%5B1%5D=1&severities%5B2%5D=2&severities%5B3%5D=3&severities%5B4%5D=4&severities%5B5%5D=5&inventory%5B0%5D%5Bfield%5D=type&inventory%5B0%5D%5Bvalue%5D=&evaltype=0&tags%5B0%5D%5Btag%5D=&tags%5B0%5D%5Boperator%5D=0&tags%5B0%5D%5Bvalue%5D=&show_tags=3&tag_name_format=0&tag_priority=&show_opdata=0&show_suppressed=1&unacknowledged=1&filter_name=&filter_show_counter=0&filter_custom_time=0&sort=clock&sortorder=DESC&age_state=0&compact_view=0&show_timeline=0&details=0&highlight_row=0&action=problem.view&groupids%5B%5D=229`;

// Verificar se as variáveis de credenciais foram carregadas
if (!process.env.ZABBIX_UP_134_USERNAME || !process.env.ZABBIX_UP_134_PASSWORD) {
    console.error("❌ Credenciais do Zabbix UP 134 não encontradas no arquivo .env");
    process.exit(1);
}
const USERNAME = process.env.ZABBIX_UP_134_USERNAME;
const PASSWORD = process.env.ZABBIX_UP_134_PASSWORD;

/**
 * Configurações do WhatsApp
 */
const chatId = process.env.WHATSAPP_GRUPO_UP_134;
const controleNumber = process.env.WHATSAPP_GRUPO_CONTROLE;

/**
 * Variáveis globais e cache
 */
let cacheFile = path.join(__dirname, 'cache_UP_134.json');
let estadoFile = path.join(__dirname, 'estado_alertas_UP_134.json');
const MIN_DURATION = 1; // minutos
const MAX_DURATION = 7; // minutos
let alertasEstado = new Map();

/**
 * Configurações do Telegram
 */
const telegramChatId = process.env.TELEGRAM_GRUPO_UP_134;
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
 * Função para carregar o estado dos alertas (para normalização)
 */
function carregarEstado() {
    if (!fs.existsSync(estadoFile)) return;
    try {
        const data = JSON.parse(fs.readFileSync(estadoFile, 'utf8'));
        alertasEstado = new Map(Object.entries(data));
        console.log('✅ Estado de alertas carregado');
    } catch (e) {
        console.error(`Erro carregando estado: ${e.message}`);
    }
}

/**
 * Função para salvar o estado dos alertas
 */
function salvarEstado() {
    try {
        const dados = Object.fromEntries(alertasEstado);

        console.log('SALVANDO:', JSON.stringify(dados, null, 2));

        fs.writeFileSync(
            estadoFile,
            JSON.stringify(dados, null, 2),
            'utf8'
        );

        console.log(`Arquivo salvo: ${estadoFile}`);

    } catch (err) {
        console.error('Erro ao salvar estado:', err);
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
 * Função para enviar mensagem de normalização
 */
async function enviarNormalizacao(chatId, alerta) {
    const mensagem = `*✅ EVENTO NORMALIZADO:* ${alerta.host} | ${alerta.problem}`;
    console.log(`🟢 Enviando normalização: ${alerta.host} - ${alerta.problem}`);
    enqueueMessage({ chatId, message: mensagem });
}

/**
 * Função para fazer login no Zabbix e retornar a página autenticada
 */
async function loginZabbix(browser) {
    console.log('🔑 Realizando login no Zabbix...');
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
    console.log('🔍 Verificando conexão com o Zabbix...');
    try {
        const page = await loginZabbix(browser);
        console.log('✅ Conexão com o Zabbix bem-sucedida.');
        return page;
    } catch (error) {
        console.error('❌ Falha ao conectar ao Zabbix.');
        enqueueMessage({ chatId: controleNumber, message: "⚠️ Houve problemas ao tentar conectar no Zabbix da UP 134 (Provável queda de VPN).\nCancelado a execução do script. Recomendado a análise do Analista!" });
        console.log('🚨 Erro de conexão com o Zabbix UP 134 detectado. Enviando mensagem e interrompendo execução.');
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

function gerarChave(alert) {
    return (
        (alert.host || '')
            .toString()
            .trim()
            .toLowerCase()
        + '|' +
        (alert.problem || '')
            .toString()
            .trim()
            .toLowerCase()
    );
}

/**
 * NOVA FUNÇÃO: Limpar estado da página antes de cada transição
 */
async function clearPageState(page) {
    try {
        console.log('🧹 Limpando estado da página...');
        
        // Limpar localStorage e sessionStorage
        await page.evaluate(() => {
            try {
                localStorage.clear();
                sessionStorage.clear();
            } catch (e) {
                // Ignorar erros de acesso ao storage
            }
        });
        
        // Limpar cache de recursos
        await page.evaluate(() => {
            if ('caches' in window) {
                caches.keys().then(names => {
                    names.forEach(name => {
                        caches.delete(name);
                    });
                });
            }
        });
        
        // Remover elementos dinâmicos que podem interferir
        await page.evaluate(() => {
            try {
                // Remover overlays, popups, tooltips
                document.querySelectorAll('.overlay, .popup, .tooltip, .loading, .modal').forEach(el => {
                    if (el && el.parentNode) {
                        el.remove();
                    }
                });
                
                // Limpar seleções e highlights
                document.querySelectorAll('.selected, .highlighted, .active, .focus').forEach(el => {
                    if (el && el.classList) {
                        el.classList.remove('selected', 'highlighted', 'active', 'focus');
                    }
                });

                // Forçar repaint da página
                document.body.style.display = 'none';
                document.body.offsetHeight; // trigger reflow
                document.body.style.display = '';
                
            } catch (e) {
                console.log('Erro na limpeza DOM:', e.message);
            }
        });
        
        console.log('✅ Estado da página limpo');
        
    } catch (error) {
        console.error('❌ Erro ao limpar página:', error);
    }
}

/**
 * NOVA FUNÇÃO: Navegação robusta com limpeza e validação
 */
async function navigateAndWait(page, url, description) {
    try {
        console.log(`🔄 Navegando para ${description}...`);
        
        // Limpar estado antes da navegação
        await clearPageState(page);
        
        // Aguardar um momento para garantir limpeza
        await new Promise(resolve => setTimeout(resolve, 1500));
        
        // Navegar para a nova URL
        await page.goto(url, { 
            waitUntil: 'networkidle0',
            timeout: 30000 
        });
        
        // Aguardar elementos específicos do Zabbix carregarem
        await page.waitForSelector('.list-table', { timeout: 20000 });
        
        // Aguardar que o JavaScript termine de executar
        await page.evaluate(() => {
            return new Promise((resolve) => {
                if (document.readyState === 'complete') {
                    setTimeout(resolve, 3000); // Aguardar mais 3s após complete
                } else {
                    window.addEventListener('load', () => {
                        setTimeout(resolve, 3000);
                    });
                }
            });
        });
        
        // Validar se a tabela tem conteúdo
        const hasContent = await page.evaluate(() => {
            const table = document.querySelector('.list-table tbody');
            return table && table.children.length > 0;
        });
        
        if (!hasContent) {
            console.log(`⚠️ Nenhum conteúdo encontrado em ${description}, tentando novamente...`);
            await new Promise(resolve => setTimeout(resolve, 2000));
        }
        
        console.log(`✅ Navegação para ${description} concluída`);
        return true;
        
    } catch (error) {
        console.error(`❌ Erro ao navegar para ${description}:`, error);
        return false;
    }
}

/**
 * FUNÇÃO MELHORADA: Extrair alertas com validação robusta
 */
async function extractAlerts(page) {
    try {
        // Aguardar o carregamento completo da página
        await page.waitForSelector('.list-table', { timeout: 20000 });
        
        // Aguardar mais tempo para garantir renderização completa
        await new Promise(resolve => setTimeout(resolve, 2000));
        
        // Limpar qualquer interferência visual
        await page.evaluate(() => {
            try {
                // Remover qualquer highlight ou seleção anterior
                document.querySelectorAll('.selected, .highlighted, .active').forEach(el => {
                    if (el && el.classList) {
                        el.classList.remove('selected', 'highlighted', 'active');
                    }
                });
            } catch (e) {
                // Ignorar erros
            }
        });
        
        // Aguardar mais um momento após a limpeza
        await new Promise(resolve => setTimeout(resolve, 1000));
        
        const alerts = await page.evaluate(() => {
            try {
                const rows = Array.from(document.querySelectorAll('.list-table tbody tr'));
                const alertData = [];
                
                rows.forEach(row => {
                    try {
                        const cells = row.querySelectorAll('td');
                        if (cells.length < 9) return;
                        
                        const startTime = cells[0] ? cells[0].innerText.trim() : '';
                        const severity = cells[2] ? cells[2].innerText.trim() : '';
                        const host = cells[4] ? cells[4].innerText.trim() : '';
                        const problem = cells[5] ? cells[5].innerText.trim() : '';
                        const durationStr = cells[6] ? cells[6].innerText.trim() : '';
                        
                        // Validar se os dados não estão vazios
                        if (startTime && severity && host && problem && durationStr) {
                            alertData.push({ host, problem, severity, startTime, durationStr });
                        }
                    } catch (e) {
                        // Ignorar linhas com erro
                    }
                });
                
                return alertData;
            } catch (e) {
                console.error('Erro na extração:', e);
                return [];
            }
        });
        
        console.log(`📊 Extraídos ${alerts.length} alertas da página atual`);
        return alerts;
        
    } catch (error) {
        console.error('❌ Erro ao extrair alertas:', error);
        return [];
    }
}

/**
 * FUNÇÕES MELHORADAS: Verificação de alertas com limpeza entre transições
 */
async function viewAlertsGerais(page) {
    console.log('🔍 Verificando alertas Gerais...');
    
    const success = await navigateAndWait(page, URL_Gerais, 'Alertas Gerais');
    if (!success) {
        console.log('❌ Falha ao carregar alertas Gerais');
        return [];
    }
    
    return await extractAlerts(page);
}

async function viewAlertsControlM(page) {
    console.log('🔍 Verificando alertas ControlM...');
    
    const success = await navigateAndWait(page, URL_ControlM, 'Alertas ControlM');
    if (!success) {
        console.log('❌ Falha ao carregar alertas ControlM');
        return [];
    }
    
    return await extractAlerts(page);
}

async function viewAlertsFirewall(page) {
    console.log('🔍 Verificando alertas Firewall...');
    
    const success = await navigateAndWait(page, URL_Firewall, 'Alertas Firewall');
    if (!success) {
        console.log('❌ Falha ao carregar alertas Firewall');
        return [];
    }
    
    return await extractAlerts(page);
}

/**
 * Sistema sonoros de alertas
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

async function handleMultipleAlerts(alertCount) {
    if (alertCount > 20) {
        await alarm.fullAlarm('emergency', `${alertCount} ALERTAS CRÍTICOS!`);
    } else if (alertCount > 10) {
        await alarm.emergencyAlarm(3000);
    } else {
        await alarm.zabbixAlarm();
    }
}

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
 * Função para enviar mensagem de alerta
 */
async function sendAlertMessage(chatId, alert) {
    const message = `🚨 *ALERTA DE MONITORAMENTO* - *ZABBIX [UP BRASIL]*\n\n*🖥️ Host:* ${alert.host}\n*📋 Evento:* ${alert.problem}\n*⚠️ Severidade:* ${alert.severity}\n\n*Equipe BOC*\n*Core | Technologies*`;

    enqueueMessage({ chatId, message });
    await alertBySeverity(alert.severity, alert.host, alert.problem);
}

/**
 * Função para enviar mensagem massiva em caso de mais de 10 alertas novos
 */
async function sendMassiveMessage(controleNumber, count) {
    const message = `⚠️ Foram detectados ${count} alertas novos de uma só vez. Envio individual cancelado. Verifique imediatamente! ⚠️\n\nEquipe BOC`;
    console.log('🔔 Preparando para enviar mensagem massiva:', message);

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
 * FUNÇÃO PRINCIPAL MELHORADA: Processamento dos alertas
 */
async function processAlerts() {
    // Carrega o estado dos alertas anteriores
    carregarEstado();
    const browser = await puppeteer.launch({
        headless: true,
        args: [
            '--no-sandbox',
            '--disable-setuid-sandbox',
            '--window-size=1920,1080',
            '--disable-web-security',
            '--disable-features=VizDisplayCompositor',
            '--disable-background-timer-throttling',
            '--disable-backgrounding-occluded-windows',
            '--disable-renderer-backgrounding'
        ],
        defaultViewport: null
    });

    try {
        const page = await checkZabbixConnection(browser);
        if (!page) {
            console.log('🚨 Conexão com Zabbix falhou. Finalizando execução.');
            return;
        }

        console.log('📋 Iniciando coleta de alertas com limpeza entre filtros...');

        // Coletar alertas com limpeza rigorosa entre cada tipo
        console.log('🔄 Coletando alertas Gerais...');
        await clearPageState(page);
        const gerais = await viewAlertsGerais(page);
        console.log(`✅ Alertas Gerais coletados: ${gerais.length}`);

        // Pausa e limpeza entre coletas para garantir isolamento
        console.log('🧹 Limpeza entre filtros - Gerais → ControlM');
        await new Promise(resolve => setTimeout(resolve, 3000));
        await clearPageState(page);

        console.log('🔄 Coletando alertas ControlM...');
        const controlM = await viewAlertsControlM(page);
        console.log(`✅ Alertas ControlM coletados: ${controlM.length}`);

        // Pausa e limpeza entre coletas para garantir isolamento  
        console.log('🧹 Limpeza entre filtros - ControlM → Firewall');
        await new Promise(resolve => setTimeout(resolve, 3000));
        await clearPageState(page);

        console.log('🔄 Coletando alertas Firewall...');
        const firewall = await viewAlertsFirewall(page);
        console.log(`✅ Alertas Firewall coletados: ${firewall.length}`);

        console.log("📊 Resumo dos alertas por dashboard:");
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
                const key = gerarChave(alert);
                return !cacheSet.has(key);
            });
            console.log(`📈 Novos elegíveis em ${d.name}: ${eligible.length} de ${totalAlerts}`);
        });

        const all = [...gerais, ...controlM, ...firewall];
        const alertasAtivos = new Set();

        for (const alert of all) {
            alertasAtivos.add(gerarChave(alert));
        }

        let newAlerts = [];

        for (let alert of all) {
            const key = gerarChave(alert);
            if (cacheSet.has(key) || alert.severity.trim() === "Information") {
                cacheSet.add(key);
                continue;
            }
            const mins = parseDurationToMinutes(alert.durationStr);
            if (mins <= MIN_DURATION || mins > MAX_DURATION) continue;
            newAlerts.push({ ...alert, uniqueKey: key });
        }

        console.log(`🔢 Total novos antes de dedup: ${newAlerts.length}`);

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
            enqueueMessage({ chatId: controleNumber, message: "⚠️ Detectada duplicidade de alertas; enviando singularmente." });
        }

        const deduped = Object.values(map);
        console.log(`🔢 Total após dedup: ${deduped.length}`);

        if (deduped.length > 10) {
            await sendMassiveMessage(controleNumber, deduped.length);
        } else {
            console.log(`Alertas ativos: ${alertasAtivos.size}`);
            console.log(`Alertas em estado: ${alertasEstado.size}`);

            for (let alert of deduped) {
                // VERIFICAÇÃO ADICIONADA: Ignorar hosts listados no arquivo
                if (checkIgnoredHost(alert.host)) {
                    console.log(`🔇 Alerta silenciado (Host ignorada): ${alert.host}`);
                    // Não adicionamos ao cache propositalmente
                    continue; 
                }
                await sendAlertMessage(chatId, alert);

                // Registrar no estado imediatamente após o envio (evita perda caso o processo morra)
                if (!alertasEstado.has(alert.uniqueKey)) {
                    alertasEstado.set(alert.uniqueKey, {
                        alert: alert,
                        notificado: true,
                        timestamp: Date.now()
                    });
                    console.log(`SET -> ${alert.uniqueKey}`);
                }

                // Executa alarmes em block try/catch para não interromper o fluxo
                try {
                    if (alert.host.includes('ControlM')) {
                        await customZabbixAlerts('controlm', alert);
                    } else if (alert.host.includes('Firewall')) {
                        await customZabbixAlerts('firewall', alert);
                    } else {
                        await customZabbixAlerts('gerais', alert);
                    }
                } catch (err) {
                    console.error('Erro no sistema de alarmes:', err && err.message ? err.message : err);
                }

                cacheSet.add(alert.uniqueKey);
                await new Promise(resolve => setTimeout(resolve, 1000));
            }
        }

        // SEMPRE verificar normalização
        for (const [chave, estado] of alertasEstado) {
            console.log(`CHECK -> ${chave}`);
            console.log(`Normalização? ${chave} -> ${alertasAtivos.has(chave)}`);

            if (!alertasAtivos.has(chave) && estado.notificado) {
                console.log(`Normalizando: ${chave}`);
                await enviarNormalizacao(chatId, estado.alert);
                alertasEstado.delete(chave);
                cacheSet.delete(chave);
            }
        }

        // Salva o cache e estado atualizado
        saveCache(Array.from(cacheSet));
        salvarEstado();
    } catch (error) {
        console.error('❌ Erro durante o processamento:', error);
    } finally {
        await browser.close();
        console.log('🏁 Processamento de alertas concluído. Encerrando execução.');
    }
}

if (require.main === module) {
    console.log('⭐ Iniciando verificação de alertas com sistema melhorado...');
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
