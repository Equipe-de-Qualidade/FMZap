const { Client, LocalAuth, MessageMedia } = require('whatsapp-web.js');
const qrcode = require('qrcode-terminal');
const fs = require('fs');
const http = require('http');
const path = require('path');

// Inicializa o cliente WhatsApp
const client = new Client({
    authStrategy: new LocalAuth(),
    puppeteer: {
        args: ['--no-sandbox', '--disable-setuid-sandbox'],
    }
});

// Evento de geração de QR Code
client.on('qr', (qr) => {
    console.log('🔄 QR Code gerado. Escaneie com seu WhatsApp:');
    qrcode.generate(qr, { small: true });
});

// Evento de autenticação
client.on('authenticated', () => {
    console.log('✅ Autenticado com sucesso!');
});

// Evento de pronto
client.on('ready', () => {
    console.log('🟩 Cliente WhatsApp está pronto e conectado!');
    startServer();
});

// Inicializa o cliente
client.initialize().catch(err => {
    console.error('❌ Erro ao inicializar o cliente WhatsApp:', err);
    process.exit(1);
});

// Função para processar as requisições da API
function startServer() {
    const server = http.createServer((req, res) => {
        if (req.method === 'POST') {
            let body = '';
            req.on('data', chunk => {
                body += chunk.toString();
            });
            
            req.on('end', async () => {
                try {
                    const data = JSON.parse(body);
                    console.log('🟡 Requisição recebida:', data);
                    
                    // Valida os dados recebidos
                    if (!data.groupId) {
                        throw new Error('ID do grupo não fornecido');
                    }
                    
                    if (!data.message) {
                        throw new Error('Mensagem não fornecida');
                    }
                    
                    // Tipo 1: Checkpoint (com imagem)
                    // Tipo 2: Alertas (apenas texto)
                    if (!data.tipo || ![1, 2].includes(data.tipo)) {
                        throw new Error('Tipo de envio inválido (deve ser 1 para checkpoint ou 2 para alertas)');
                    }
                    
                    // Envia a mensagem
                    if (data.tipo === 1) { // Checkpoint (com imagem)
                        if (!data.imagePath) {
                            throw new Error('Caminho da imagem não fornecido para tipo checkpoint');
                        }
                        
                        // Verifica se a imagem existe
                        if (!fs.existsSync(data.imagePath)) {
                            throw new Error(`Imagem não encontrada: ${data.imagePath}`);
                        }
                        
                        // Envia a imagem com a mensagem
                        const media = MessageMedia.fromFilePath(data.imagePath);
                        await client.sendMessage(data.groupId, media, { caption: data.message });
                        console.log(`✅ Checkpoint enviado para ${data.groupId}`);
                    } else { // Alertas (apenas texto)
                        await client.sendMessage(data.groupId, data.message);
                        console.log(`✅ Alerta enviado para ${data.groupId}`);
                    }
                    
                    // Responde ao cliente
                    res.writeHead(200, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify({ success: true, message: 'Mensagem enviada com sucesso' }));
                    
                } catch (error) {
                    console.error('⚠️ Erro ao processar requisição:', error);
                    res.writeHead(400, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify({ success: false, error: error.message }));
                }
            });
        } else {
            // Para requisições GET, retorna informação sobre o status
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ 
                status: 'online', 
                whatsapp: client.info ? 'connected' : 'disconnected'
            }));
        }
    });
    
    const PORT = 3241;
    server.listen(PORT, () => {
        console.log(`🟩 API WhatsApp rodando na porta ${PORT}`);
    });
    }
    
    // Captura erros não tratados
    process.on('uncaughtException', (err) => {
    console.error('🔴 Erro não tratado:', err);
    });
    
    process.on('unhandledRejection', (reason, promise) => {
    console.error('🔴 Promessa rejeitada não tratada:', reason);
});
