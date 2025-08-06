const TelegramBot = require('node-telegram-bot-api');
const http = require('http');
const path = require('path');
const dotenv = require('dotenv');
const crypto = require('crypto');
const fs = require('fs');

// Carrega variáveis de ambiente
dotenv.config();

// Configurações de segurança
const API_TOKEN = process.env.API_TOKEN || crypto.randomBytes(32).toString('hex');
const TELEGRAM_BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN;

// Se o token foi gerado automaticamente, mostra para o usuário
if (!process.env.API_TOKEN) {
    console.log('⚠️ Nenhum token API configurado no arquivo .env');
    console.log(`⚠️ Token gerado automaticamente: ${API_TOKEN}`);
    console.log('⚠️ Recomendamos adicionar este token ao seu arquivo .env como API_TOKEN');
}

// Verificação do token do Telegram
if (!TELEGRAM_BOT_TOKEN) {
    console.error('❌ Token do Telegram não configurado. Encerrando aplicação.');
    console.error('⚠️ Configure TELEGRAM_BOT_TOKEN no arquivo .env');
    process.exit(1);
}

// Inicializa o bot do Telegram
let telegramBot;
try {
    telegramBot = new TelegramBot(TELEGRAM_BOT_TOKEN, { polling: false });
    console.log('✅ Bot do Telegram inicializado');
} catch (error) {
    console.error('❌ Erro ao inicializar bot do Telegram:', error.message);
    process.exit(1);
}

// Função para verificar se a requisição vem do localhost
function isLocalRequest(req) {
    const ip = req.socket.remoteAddress;
    return ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1';
}

// Registra uma tentativa de acesso não autorizada
function logSecurityEvent(type, ip, details) {
    const timestamp = new Date().toISOString();
    const logEntry = {
        timestamp,
        type,
        ip,
        details
    };

    console.error(`🔒 [SEGURANÇA] ${type} - IP: ${ip} - ${details}`);

    // Salva em um arquivo de log
    const logDir = path.join(__dirname, 'logs');
    if (!fs.existsSync(logDir)) {
        fs.mkdirSync(logDir, { recursive: true });
    }

    fs.appendFileSync(
        path.join(logDir, 'security.log'),
        JSON.stringify(logEntry) + '\n'
    );
}

// Função para enviar mensagem via Telegram
async function sendTelegramMessage(chatId, message, imagePath = null) {
    try {
        if (imagePath) {
            // Verifica se a imagem existe
            if (!fs.existsSync(imagePath)) {
                throw new Error(`Imagem não encontrada: ${imagePath}`);
            }

            // Envia a imagem com a mensagem
            await telegramBot.sendPhoto(chatId, imagePath, { caption: message });
        } else {
            await telegramBot.sendMessage(chatId, message);
        }
        return { success: true };
    } catch (error) {
        throw new Error(`Telegram: ${error.message}`);
    }
}

// Inicia o servidor imediatamente
startServer();

// Função para processar as requisições da API
function startServer() {
    const server = http.createServer((req, res) => {
        const clientIp = req.socket.remoteAddress;

        // Verifica se a requisição é local
        if (!isLocalRequest(req)) {
            logSecurityEvent('ACESSO_REMOTO_BLOQUEADO', clientIp, 'Tentativa de acesso de IP não local');
            res.writeHead(403, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ success: false, error: 'Acesso não autorizado' }));
            return;
        }

        if (req.method === 'POST') {
            // Verifica o token de autenticação
            const authToken = req.headers['x-api-token'] || '';
            if (authToken !== API_TOKEN) {
                logSecurityEvent('TOKEN_INVÁLIDO', clientIp, 'Token de API inválido ou ausente');
                res.writeHead(401, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ success: false, error: 'Token de autenticação inválido' }));
                return;
            }

            // Verifica o tamanho máximo do corpo (1MB)
            let size = 0;
            const MAX_SIZE = 1 * 1024 * 1024; // 1MB
            let body = '';

            req.on('data', chunk => {
                size += chunk.length;
                if (size > MAX_SIZE) {
                    logSecurityEvent('TAMANHO_EXCEDIDO', clientIp, 'Corpo da requisição muito grande');
                    res.writeHead(413, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify({ success: false, error: 'Corpo da requisição muito grande' }));
                    req.destroy();
                } else {
                    body += chunk.toString();
                }
            });

            req.on('end', async () => {
                if (size > MAX_SIZE) return; // Já foi rejeitado

                try {
                    // Sanitizar e validar JSON
                    let data;
                    try {
                        data = JSON.parse(body);
                    } catch (e) {
                        throw new Error('JSON inválido');
                    }

                    console.log('🟡 Requisição recebida de localhost');

                    // Valida os dados recebidos
                    if (!data.message) {
                        throw new Error('Mensagem não fornecida');
                    }

                    // Tipo 1: Checkpoint (com imagem)
                    // Tipo 2: Alertas (apenas texto)
                    if (!data.tipo || ![1, 2].includes(data.tipo)) {
                        throw new Error('Tipo de envio inválido (deve ser 1 para checkpoint ou 2 para alertas)');
                    }

                    // Validação de chat ID
                    if (!data.telegramChatId) {
                        throw new Error('Telegram: ID do chat não fornecido');
                    }

                    // Processa o envio
                    const imagePath = data.tipo === 1 ? data.imagePath : null;
                    if (data.tipo === 1 && !imagePath) {
                        throw new Error('Caminho da imagem não fornecido para tipo checkpoint');
                    }

                    await sendTelegramMessage(data.telegramChatId, data.message, imagePath);
                    console.log(`✅ ${data.tipo === 1 ? 'Checkpoint' : 'Alerta'} enviado para Telegram: ${data.telegramChatId}`);

                    res.writeHead(200, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify({
                        success: true,
                        message: 'Mensagem enviada com sucesso para o Telegram',
                        timestamp: new Date().toISOString()
                    }));

                } catch (error) {
                    console.error('⚠️ Erro ao processar requisição:', error);
                    logSecurityEvent('ERRO_PROCESSAMENTO', clientIp, `Erro: ${error.message}`);

                    res.writeHead(400, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify({
                        success: false,
                        error: error.message,
                        timestamp: new Date().toISOString()
                    }));
                }
            });
        } else if (req.method === 'GET') {
            // Verifica o token para requisições GET de status
            const authToken = req.headers['x-api-token'] || '';
            if (authToken !== API_TOKEN) {
                logSecurityEvent('TOKEN_INVÁLIDO_STATUS', clientIp, 'Token inválido em requisição de status');
                res.writeHead(401, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ success: false, error: 'Token de autenticação inválido' }));
                return;
            }

            // Retorna informação sobre o status
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({
                success: true,
                status: 'online',
                telegram: 'configured',
                timestamp: new Date().toISOString(),
                server: {
                    uptime: process.uptime(),
                    memoryUsage: process.memoryUsage().rss / 1024 / 1024 + ' MB'
                }
            }));
        } else {
            // Método não permitido
            logSecurityEvent('MÉTODO_NÃO_PERMITIDO', clientIp, `Método: ${req.method}`);
            res.writeHead(405, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({
                success: false,
                error: 'Método não permitido'
            }));
        }
    });

    // Adiciona cabeçalhos de segurança a todas as respostas
    server.on('request', (req, res) => {
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('X-XSS-Protection', '1; mode=block');
        res.setHeader('X-Frame-Options', 'DENY');
        res.setHeader('Content-Security-Policy', "default-src 'none'");
        res.setHeader('Server', 'Telegram API Server');
    });

    // Define a porta em que o servidor irá escutar (apenas em localhost)
    const PORT = process.env.API_PORT_TELEGRAM || 3242;
    const HOST = '127.0.0.1';

    server.listen(PORT, HOST, () => {
        console.log(`🟩 API Telegram rodando em ${HOST}:${PORT} (apenas acesso local)`);
        console.log('🔒 Segurança: Verificação de tokens ativada');
        console.log('📤 Telegram: Configurado e pronto para enviar mensagens');
    });
}

// Captura erros não tratados
process.on('uncaughtException', (err) => {
    console.error('🔴 Erro não tratado:', err);
});

process.on('unhandledRejection', (reason) => {
    console.error('🔴 Promessa rejeitada não tratada:', reason);
});