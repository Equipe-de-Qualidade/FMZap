import axios from "axios";
import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";

// Caminho absoluto do arquivo atual
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Carrega o .env que está uma pasta acima do teste.js
dotenv.config({ path: path.join(__dirname, "../.env") });

const API_PORT = process.env.API_PORT;
const API_TOKEN = process.env.API_TOKEN;

console.log("API_PORT carregado:", API_PORT);
console.log("API_TOKEN carregado:", API_TOKEN);

async function enviar() {
    try {
        // Aqui usamos template literal com crase ``
        const resposta = await axios.post(`http://localhost:${API_PORT}/enviar`, 
            {
                numero: "5511933221962@s.whatsapp.net",
                mensagem: "Testando 🚀\n\nAssinado @5511933221962",
                token: API_TOKEN
            }, 
            { headers: { "Content-Type": "application/json" } }
        );
        console.log(resposta.data);
    } catch (err) {
        console.error(err.response?.data || err.message);
    }
}

enviar();
