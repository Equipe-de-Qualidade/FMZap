// send_scp.js
const { Client } = require("node-scp");
const fs = require("fs");

//Dados
const imgDir = "/home/boc/bot/FMZAP-3.0-teste/PM2/Checkpoint_LIBBS/img/LIBBS_Checkpoint.png";
const destino = "/opt/prints"; // Diretório destino
const IP = "192.168.126.138"; // IP da máquina destino
const user = "automacao_aws"; // Usuário SSH
const pass = "07Z6+!m3lgW}.E>jdcpK"; // Senha SSH

(async () => {
  try {
   
    const files = fs.readdirSync(imgDir).filter(f => fs.statSync(`${imgDir}/${f}`).isFile());

    if (files.length === 0) {
      console.log("⚠️ Nenhuma imagem encontrada na pasta!");
      return;
    }

    
    const latestFile = files
      .map(f => ({
        name: f,
        time: fs.statSync(`${imgDir}/${f}`).mtime.getTime(),
      }))
      .sort((a, b) => b.time - a.time)[0].name;

    const localFile = `${imgDir}/${latestFile}`;
    console.log(`📤 Enviando arquivo: ${latestFile}`);

    
    const client = await Client({
      host: IP,
      username: user,
      password: pass,
    });

    
    await client.uploadFile(localFile, `${destino}/${latestFile}`);
    console.log("✅ Arquivo enviado com sucesso!");

   
    await client.close();

   
    fs.unlinkSync(localFile);
    console.log("🗑️ Arquivo apagado após o envio!");
  } catch (err) {
    console.error("❌ Erro ao enviar o arquivo:", err.message);
  }
})();
