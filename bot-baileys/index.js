/**
 * FMZap - Bot de WhatsApp usando Baileys
 * Criado por: Matheus de Barros e Nathan Ferreira
 */

/**
 * Importações necessárias
 */
import makeWASocket, {
    DisconnectReason,
    useMultiFileAuthState
} from "@whiskeysockets/baileys" // Biblioteca Baileys para WhatsApp
import { Boom } from "@hapi/boom" // Biblioteca para manipulação de erros
import qrcode from "qrcode-terminal" // Biblioteca para gerar QR codes no terminal
import Pino from "pino" // Biblioteca de logging
import express from "express" // framework web
import bodyParser from "body-parser" // para garantir compatibilidade
import dotenv from "dotenv"
import {fileURLToPath} from "url"
import path from "path"

// Caminho absoluto do arquivo atual
const __filename = fileURLToPath(import.meta.url) // Arquivo atual
const __dirname = path.dirname(__filename) // Diretório do arquivo atual
dotenv.config({ path: path.resolve(__dirname, "../.env") }) // Carrega o .env corretamente



const API_TOKEN = process.env.API_TOKEN
const API_PORT = process.env.API_PORT

const app = express(); // cria a aplicação express
app.use(bodyParser.json()); // para garantir compatibilidade com requisições JSON

/**
 * Configuração do logger
 */

const logger = Pino({ level: "silent" }) // Define o nível de log para "silent" (sem logs)

/**
 * Função principal para iniciar o bot
 */

async function startBot() {


    const { state, saveCreds } = await useMultiFileAuthState("./auth") // Gerencia o estado de autenticação
     
    // Cria a instância do socket do WhatsApp
    const sock = makeWASocket({
        logger,
        auth: state,
        browser: ["FMZap Bot", "Chrome", "1.0.0"]
    })

    // Evento de atualização das credenciais
    sock.ev.on("creds.update", saveCreds)

    /**
     * Rota para enviar mensagens via API
     */
    app.post('/enviar', async (req, res) => {
        const { numero, mensagem,token } = req.body;

        if( token !== API_TOKEN ){
            return res.status(403).send({ error: 'Token de API inválido.' });
        }

        if (!numero || !mensagem) {
            return res.status(400).send({ error: 'Número e mensagem são obrigatórios.' });
        }

        try {
            await sock.sendMessage(numero,{ text: mensagem });
            res.status(200).send({ success: 'Mensagem enviada com sucesso!' });
        }catch (err) {
            console.error('Erro ao enviar a mensagem:', err);
            res.status(500).send({ error: 'Erro ao enviar a mensagem.' });
        }
    });

    // Inicia o servidor HTTP
    app.listen(API_PORT, () => {
        console.log(`Servidor rodando na porta ${API_PORT}`);
    });


    // Evento de atualização da conexão
    sock.ev.on("connection.update", (update) => {
        const { connection, lastDisconnect, qr } = update // Desestruturação do objeto de atualização

        if (qr) qrcode.generate(qr, { small: true }) // Gera o QR code no terminal

        /**
         * Lida com diferentes estados de conexão
         */
        if (connection === "close") {
            const reason = new Boom(lastDisconnect?.error)?.output?.statusCode
            const shouldReconnect = reason !== DisconnectReason.loggedOut
            console.log("Conexão encerrada. Reconectando:", shouldReconnect)
            if (shouldReconnect) startBot()
        } else if (connection === "open") {
            console.log("✅ Conectado ao WhatsApp!")
        }
    })

    // Evento de mensagem recebida
    sock.ev.on("messages.upsert", async ({ messages, type }) => {
        if (type !== "notify") return
        const msg = messages[0]

        // ignora mensagens vazias, do próprio bot ou de status
        if (!msg.message || msg.key.fromMe || msg.key.remoteJid === "status@broadcast") return
       
        const chatId = msg.key.remoteJid

        if(!msg.message || msg.key.fromMe || msg.key.remoteJid === "status@broadcast") return
        
        if(chatId.endsWith("@lid")){
            chatId = chatId.replace("@lid", "@s.whatsapp.net")
        }

        /**
         * Extrai o texto da mensagem, considerando diferentes tipos de mensagens
         */
        const text =
            msg.message.conversation ||
            msg.message.extendedTextMessage?.text ||
            msg.message?.imageMessage?.caption ||
            msg.message?.videoMessage?.caption ||
            ""
        // Ignora mensagens sem texto
        if (!text.trim()) return

        // Loga a mensagem recebida
        console.log(`📩 Nova mensagem de ${chatId}: ${text}`)

        // Lógica de respostas automáticas
        const lower = text.toLowerCase()
        /**
         * Responde com base no conteúdo da mensagem recebida
         */
        if ([`oi`, `olá`, `ola`, `bom dia`, `boa tarde`, `boa noite`].includes(lower)) {
            await sock.sendMessage(chatId, { text: "Oi! Tudo bem? 👋 Eu sou o *bot FMZap!* No que posso te ajudar?" })
        } 
        else if ([`Ok`,`ok`,`OK`].includes(lower)) {
            await sock.sendMessage(chatId, {
                text: "Entendido."
            })
        }
    })
}

startBot()
