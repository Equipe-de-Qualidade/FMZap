module.exports = {
    apps: [
        {
            name: "alert_UP", // Nome do processo
            script: "PM2/Checkpoint_UP_E_LIBBS/checkalert_UP.cjs", // Script que será executado
            cron_restart: "4-58/2 * * * *", // Executa a cada 2 minutos
            interpreter: "node", // Define o interpretador
            autorestart: false, // Não reinicia automaticamente
            watch: false, // Não monitora alterações no script
            log_date_format: "YYYY-MM-DD HH:mm:ss",// Formato da data no log
            merge_logs: true,// Mescla os logs
            out_file: "/dev/stdout", // Envia logs para a saída padrão
            error_file: "/dev/stderr", // Envia erros para a saída de erro padrão

        },
        {
            name: "alert_Nippo", // Nome do processo
            script: "PM2/Checkpoint_Nippokar/checkalert_Nippokar.cjs", // Script que será executado
            cron_restart: "5-57/2 * * * *", // Executa a cada 2 minutos
            interpreter: "node", // Define o interpretador
            autorestart: false, // Não reinicia automaticamente
            watch: false, // Não monitora alterações no script
            log_date_format: "YYYY-MM-DD HH:mm:ss",// Formato da data no log
            merge_logs: true,// Mescla os logs
            out_file: "/dev/stdout", // Envia logs para a saída padrão
            error_file: "/dev/stderr", // Envia erros para a saída de erro padrão
        },
        {
            name: "checkpoint_UP", // Nome do processo
            script: "PM2/Checkpoint_UP_E_LIBBS/checkpoint_UP.cjs", // Script que será executado
            cron_restart: "0 0 0,2,4,6,8,10,12,14,16,18,20,22 * * *", // Executa nos horários pares 
            interpreter: "node", // Define o interpretador
            autorestart: false, // Não reinicia automaticamente
            watch: false, // Não monitora alterações no script
            log_date_format: "YYYY-MM-DD HH:mm:ss",// Formato da data no log
            merge_logs: true,// Mescla os logs
            out_file: "/dev/stdout", // Envia logs para a saída padrão
            error_file: "/dev/stderr", // Envia erros para a saída de erro padrão
        },
        {
            name: "checkpoint_Nippo", // Nome do processo
            script: "PM2/Checkpoint_Nippokar/checkpoint_Nippokar.cjs", // Script que será executado
            cron_restart: "21 0 2,6,10,14,18,22 * * *", // Executa nos horários predefinidos
            interpreter: "node", // Define o interpretador
            autorestart: false, // Não reinicia automaticamente
            watch: false, // Não monitora alterações no script
            log_date_format: "YYYY-MM-DD HH:mm:ss",// Formato da data no log
            merge_logs: true,// Mescla os logs
            out_file: "/dev/stdout", // Envia logs para a saída padrão
            error_file: "/dev/stderr", // Envia erros para a saída de erro padrão
        },
        {
            name: "checkpoint_Libbs", // Nome do processo
            script: "PM2/Checkpoint_UP_E_LIBBS/checkpoint_LIBBS.cjs", // Script que será executado
            cron_restart: "43 0 0,2,4,6,8,10,12,14,16,18,20,22 * * *", // Executa nos horários pares 
            interpreter: "node", // Define o interpretador
            autorestart: false, // Não reinicia automaticamente
            watch: false, // Não monitora alterações no script
            log_date_format: "YYYY-MM-DD HH:mm:ss",// Formato da data no log
            merge_logs: true,// Mescla os logs
            out_file: "/dev/stdout", // Envia logs para a saída padrão
            error_file: "/dev/stderr", // Envia erros para a saída de erro padrão
        },
    ]
};