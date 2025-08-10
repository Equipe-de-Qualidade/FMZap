/**
 * Teams-bot.js
 */

import http from 'http';
import dotenv from 'dotenv';
import crypto from 'crypto';
import fetch from 'node-fetch'; // ou remova se Node >=18
dotenv.config();

const API_TOKEN = process.env.API_TOKEN_TEAMS || crypto.randomBytes(32).toString('hex');
if (!process.env.API_TOKEN_TEAMS) {
    console.log(`⚠️ Nenhum token API configurado. Usando token gerado automaticamente:`);
    console.log(`⚠️ ${API_TOKEN}`);
}

const AZURE_TENANT_ID = process.env.AZURE_TENANT_ID;
const AZURE_CLIENT_ID = process.env.AZURE_CLIENT_ID;
const AZURE_CLIENT_SECRET = process.env.AZURE_CLIENT_SECRET;

if (!AZURE_TENANT_ID || !AZURE_CLIENT_ID || !AZURE_CLIENT_SECRET) {
    console.error('❌ Variáveis de ambiente do Azure não configuradas corretamente.');
    process.exit(1);
}

async function getAccessToken() {
    const url = `https://login.microsoftonline.com/${AZURE_TENANT_ID}/oauth2/v2.0/token`;
    const params = new URLSearchParams();
    params.append('grant_type', 'client_credentials');
    params.append('client_id', AZURE_CLIENT_ID);
    params.append('client_secret', AZURE_CLIENT_SECRET);
    params.append('scope', 'https://graph.microsoft.com/.default');

    const response = await fetch(url, {
        method: 'POST',
        body: params
    });

    if (!response.ok) {
        throw new Error(`Erro ao obter token de acesso: ${response.statusText}`);
    }

    const data = await response.json();
    return data.access_token;
}

async function sendMessageToChannel(teamId, channelId, message) {
    const token = await getAccessToken();
    const url = `https://graph.microsoft.com/v1.0/teams/${teamId}/channels/${channelId}/messages`;

    const res = await fetch(url, {
        method: 'POST',
        headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({
            body: {
                contentType: 'html',
                content: message
            }
        })
    });

    const json = await res.json();
    if (res.status >= 400) throw new Error(`Erro Graph API: ${JSON.stringify(json)}`);
    return json;
}

function isLocalRequest(req) {
    const ip = req.socket.remoteAddress;
    return ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1';
}

const PORT = process.env.API_PORT_TEAMS || 3250;
const HOST = '127.0.0.1';

const server = http.createServer((req, res) => {
    if (!isLocalRequest(req)) {
        res.writeHead(403, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, error: 'Acesso negado. Apenas requisições locais são permitidas.' }));
        return;
    }
    if (req.method !== 'POST') {
        res.writeHead(405, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, error: 'Método não permitido. Use POST.' }));
        return;
    }
    const authToken = req.headers['x-api-token'] || '';
    if (authToken !== API_TOKEN) {
        res.writeHead(401, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, error: 'Token de autenticação inválido.' }));
        return;
    }
    let body = '';
    req.on('data', chunk => {
        body += chunk.toString();
    });
    req.on('end', async () => {
        try {
            const data = JSON.parse(body);
            const { teamId, channelId, message, imageUrl, tipo } = data;

            if (!teamId) throw new Error('ID do time não fornecido.');
            if (!channelId) throw new Error('ID do canal não fornecido.');
            if (!message) throw new Error('Mensagem não fornecida.');
            if (![1, 2].includes(tipo)) throw new Error('Tipo inválido (1 = imagem + texto, 2 = só texto).');
            if (tipo === 1 && !imageUrl) throw new Error('URL da imagem não fornecida para tipo 1.');

            let contentHtml = '';
            if (tipo === 1) {
                contentHtml = `<p>${message}</p><img src="${imageUrl}" alt="Imagem" style="max-width: 100%; height: auto;">`;
            } else {
                contentHtml = `<p>${message}</p>`;
            }

            await sendMessageToChannel(teamId, channelId, contentHtml);

            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ success: true, message: 'Mensagem enviada com sucesso.', timestamp: new Date().toISOString() }));
        } catch (error) {
            res.writeHead(400, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ success: false, error: error.message, timestamp: new Date().toISOString() }));
        }
    });
});

server.listen(PORT, HOST, () => {
    console.log(`Servidor Teams Bot rodando em http://${HOST}:${PORT}`);
    console.log(`Use o token de autenticação: ${API_TOKEN}`);
});
