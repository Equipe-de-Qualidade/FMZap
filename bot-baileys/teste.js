import axios from "axios"
import dotenv from "dotenv"
import path from "path"
import { fileURLToPath } from "url"

// Caminho absoluto do arquivo atual
const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

// Carrega o .env que está uma pasta acima do teste.js
dotenv.config({ path: path.join(__dirname, "../.env") })

async function enviar() {
    try {
        const resposta = await axios.post("http://localhost:3000/enviar", 
            {
                numero: "5511933221962@s.whatsapp.net",
                mensagem: "Envio de mensagem Ok 🚀",
                token: process.env.API_TOKEN
            }, 
            { headers: { "Content-Type": "application/json" } }
        )
        console.log(resposta.data)
    } catch (err) {
        console.error(err.response?.data || err.message)
    }
}

enviar()

