const http = require('http');
const path = require('path');
const fs = require('fs');
const dotenv = require('dotenv');
const crypto = require('crypto');
const axios = require('axios');
const formidable = require('formidable');

// Carrega variáveis de ambiente
dotenv.config();

// Configurações
const API_TOKEN = process.env.API_TOKEN || crypto.randomBytes(32).toString('hex');
const WEBHOOK_URL = process.env.TEAMS_URL_WEBHULK; 
const MAX_FILE_SIZE = process.env.MAX_FILE_SIZE || 10; 
const PORT = process.env.PORT || 3242;

// Verifica configurações essenciais
if (!WEBHOOK_URL) {
    console.error('❌ Variável WEBHOOK_URL não configurada no .env');
    process.exit(1);
}

// Mostra o token gerado se não estiver no .env
if (!process.env.API_TOKEN) {
    console.log('⚠️ Token gerado automaticamente:', API_TOKEN);
    console.log('⚠️ Adicione ao .env: API_TOKEN=' + API_TOKEN);
}

// Função principal
function startServer() {
    const server = http.createServer(async (req, res) => {
        // Configura cabeçalhos de segurança
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('X-Frame-Options', 'DENY');
        
        // Verifica método e autenticação
        if (req.method !== 'POST') {
            return sendError(res, 405, 'Método não permitido');
        }

        const authToken = req.headers['x-api-token'];
        if (authToken !== API_TOKEN) {
            return sendError(res, 401, 'Token inválido');
        }

        // Processa upload de imagem
        const form = new formidable.IncomingForm();
        form.maxFileSize = MAX_FILE_SIZE * 1024 * 1024;

        form.parse(req, async (err, fields, files) => {
            if (err) {
                return sendError(res, 413, 'Arquivo muito grande');
            }

            try {
                // Valida campos obrigatórios
                if (!files || !files.image) {
                    return sendError(res, 400, 'Nenhuma imagem enviada');
                }

                // Prepara a imagem para envio
                const image = files.image;
                const imageData = fs.readFileSync(image.filepath);
                const base64Image = imageData.toString('base64');

                // Envia para o webhook
                const response = await axios.post(WEBHOOK_URL, {
                    image: base64Image,
                    metadata: {
                        originalName: image.originalFilename,
                        size: image.size,
                        mimeType: image.mimetype,
                        timestamp: new Date().toISOString()
                    }
                });

                // Limpa arquivo temporário
                fs.unlinkSync(image.filepath);

                // Retorna resposta
                res.writeHead(200, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({
                    success: true,
                    message: 'Imagem enviada com sucesso',
                    webhookResponse: response.data
                }));

            } catch (error) {
                console.error('Erro no processamento:', error);
                return sendError(res, 500, 'Erro ao processar imagem');
            }
        });
    });

    // Inicia o servidor
    server.listen(PORT, () => {
        console.log(`🚀 Servidor de imagens rodando na porta ${PORT}`);
        console.log(`🔗 Webhook alvo: ${WEBHOOK_URL}`);
    });
}

// Função de auxílio para erros
function sendError(res, code, message) {
    res.writeHead(code, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ 
        success: false, 
        error: message 
    }));
}

// Inicia a aplicação
startServer();