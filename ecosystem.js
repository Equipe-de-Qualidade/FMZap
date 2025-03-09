module.exports = {
    apps: [
        {
            name: "gerenciador_de_processos", // Nome do processo
            script: "gerenciador.sh", // Script que será executado
            cron_restart: "0 0,2,4,6,8,10,12,14,16,18,20,22 * * *", // Reinicia a cada 2 horas nos horários pares
            autorestart: false, // Não reinicia automaticamente
            watch: false, // Não monitora alterações no script
            interpreter: "/bin/bash" // Interpretador do script
        },
        {
            name: "checkalert_UP", // Nome do processo
            script: "checkalert_UP.cjs", // Script que será executado
            cron_restart: "*/2 * * * *", // Executa a cada 2 minutos
            autorestart: false, // Não reinicia automaticamente
            watch: false // Não monitora alterações no script
        },
        {
            name: "checkpoint_UP", // Nome do processo
            script: "checkpoint_UP.cjs", // Script que será executado
            cron_restart: "0 0,2,4,6,8,10,12,14,16,18,20,22 * * *", // Executa nos horários pares 
            autorestart: false, // Não reinicia automaticamente
            watch: false // Não monitora alterações no script
        },
        {
            name: "checkpoint_LIBBS", // Nome do processo
            script: "checkpoint_LIBBS.cjs", // Script que será executado
            autorestart: false, // Não reinicia automaticamente
            watch: false // Não monitora alterações no script
        }
    ]
};
