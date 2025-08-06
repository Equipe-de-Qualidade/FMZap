const { Client, LocalAuth } = require('whatsapp-web.js');
const qrcode = require('qrcode-terminal');

const client = new Client({
    authStrategy: new LocalAuth(),
    puppeteer: {
        headless: false,
        executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
        args: ['--no-sandbox', '--disable-setuid-sandbox']
    }
});

client.on('qr', qr => {
    console.log('Escaneie o QR Code abaixo para autenticar:');
    qrcode.generate(qr, { small: true });
});

client.on('ready', async () => {
    console.log('✅ Bot conectado! Buscando os chats disponíveis...');

    // Aguarda um tempo para carregar os chats
    await new Promise(resolve => setTimeout(resolve, 5000));

    const chats = await client.getChats();
    console.log('📜 Lista de chats disponíveis:');
    chats.forEach((chat, index) => {
        console.log(`${index + 1}. Nome: "${chat.name}" | ID: ${chat.id._serialized}`);
    });

    client.destroy(); // Fecha o bot após listar os chats
});


// Inicia o cliente
client.initialize();

