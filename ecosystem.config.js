module.exports = {
    apps: [
        {
            name: "whatsapp-api",
            script: "whatsapp-api.js",
            interpreter: "node",
            autorestart: true,
            watch: false,
            log_date_format: "YYYY-MM-DD HH:mm:ss",
            merge_logs: true,
            autostart: true
        },
        {
            name: "telegram-api",
            script: "telegram-api.cjs",
            interpreter: "node",
            autorestart: true,
            watch: false,
            log_date_format: "YYYY-MM-DD HH:mm:ss",
            merge_logs: true,
            autostart: true
        },
        {
            name: "alert_UP",
            script: "PM2/Checkpoint_UP_E_LIBBS/checkalert_UP.cjs",
            cron_restart: "1-59 * * * *",
            interpreter: "node",
            autorestart: false,
            autostart: true,
            watch: false,
            log_date_format: "YYYY-MM-DD HH:mm:ss",
            merge_logs: true
        },
        {
            name: "alert_MLGomes",
            script: "PM2/Checkpoint_MLGomes/checkalert_MLGomes.cjs",
            cron_restart: "1-59 * * * *",
            interpreter: "node",
            autorestart: false,
            autostart: true,
            watch: false,
            log_date_format: "YYYY-MM-DD HH:mm:ss",
            merge_logs: true
        },
        {
            name: "alert_Nippo",
            script: "PM2/Checkpoint_Nippokar/checkalert_Nippokar.cjs",
            cron_restart: "1-59 * * * *",
            interpreter: "node",
            autorestart: false,
            autostart: true,
            watch: false,
            log_date_format: "YYYY-MM-DD HH:mm:ss",
            merge_logs: true
        },
         {
             name: "alert_REAL",
             script: "PM2/Checkpoint_REAL/checkalert_REAL.cjs",
             cron_restart: "1-59 * * * *",
             interpreter: "node",
             autorestart: false,
             autostart: true,
             watch: false,
             log_date_format: "YYYY-MM-DD HH:mm:ss",
             merge_logs: true
         },
        {
            name: "checkpoint_UP",
            script: "PM2/Checkpoint_UP_E_LIBBS/checkpoint_UP.cjs",
            cron_restart: "0 0,2,4,6,8,10,12,14,16,18,20,22 * * *",
            interpreter: "node",
            autorestart: false,
            autostart: true,
            watch: false,
            log_date_format: "YYYY-MM-DD HH:mm:ss",
            merge_logs: true
        },
         {
             name: "checkpoint_REAL(7h30)",
             script: "PM2/Checkpoint_REAL/checkpoint_REAL.cjs",
             cron_restart: "30 7 * * 1",
             interpreter: "node",
             autorestart: false,
             autostart: true,
             watch: false,
             log_date_format: "YYYY-MM-DD HH:mm:ss",
             merge_logs: true
         },
         {
             name: "checkpoint_REAL(8h e 16h)",
             script: "PM2/Checkpoint_REAL/checkpoint_REAL.cjs",
             cron_restart: "30 8,16 * * *",
             interpreter: "node",
             autorestart: false,
             autostart: true,
             watch: false,
             log_date_format: "YYYY-MM-DD HH:mm:ss",
             merge_logs: true
         },
        {
            name: "checkpoint_Nippo",
            script: "PM2/Checkpoint_Nippokar/checkpoint_Nippokar.cjs",
            cron_restart: "0 2,6,10,14,18,22 * * *",
            interpreter: "node",
            autorestart: false,
            autostart: true,
            watch: false,
            log_date_format: "YYYY-MM-DD HH:mm:ss",
            merge_logs: true
        },
        {
            name: "checkpoint_MLGomes",
            script: "PM2/Checkpoint_MLGomes/checkpoint_MLGomes.cjs",
            cron_restart: "0 8,16 * * *",
            interpreter: "node",
            autorestart: false,
            autostart: true,
            watch: false,
            log_date_format: "YYYY-MM-DD HH:mm:ss",
            merge_logs: true
        },
        {
            name: "checkpoint_Libbs",
            script: "PM2/Checkpoint_UP_E_LIBBS/checkpoint_LIBBS.cjs",
            cron_restart: "0 0,2,4,6,8,10,12,14,16,18,20,22 * * *",
            interpreter: "node",
            autorestart: false,
            autostart: true,
            watch: false,
            log_date_format: "YYYY-MM-DD HH:mm:ss",
            merge_logs: true
        },
        {
            name: "clear_UP",
            script: "PM2/Checkpoint_UP_E_LIBBS/LimpaCache_UP.cjs",
            cron_restart: "0 20 * * 0",
            interpreter: "node",
            autorestart: false,
            autostart: true,
            watch: false,
            log_date_format: "YYYY-MM-DD HH:mm:ss",
            merge_logs: true
        },
        {
            name: "clear_Nippo",
            script: "PM2/Checkpoint_Nippokar/LimpaCache_Nippokar.cjs",
            cron_restart: "0 21 * * 0",
            interpreter: "node",
            autorestart: false,
            autostart: true,
            watch: false,
            log_date_format: "YYYY-MM-DD HH:mm:ss",
            merge_logs: true
        },
        {
            name: "clear_Real",
            script: "PM2/Checkpoint_Real/LimpaCache_Real.cjs",
            cron_restart: "30/2 * * * * *",
            interpreter: "node",
            autorestart: false,
            autostart: true,
            watch: false,
            log_date_format: "YYYY-MM-DD HH:mm:ss",
            merge_logs: true
        },
        {
            name: "clear_PC",
            script: "PM2/Checkpoint_Nippokar/LimpaCache_Nippokar.cjs",
            cron_restart: "0 22 * * 0",
            interpreter: "node",
            autorestart: false,
            autostart: true,
            watch: false,
            log_date_format: "YYYY-MM-DD HH:mm:ss",
            merge_logs: true
        }
    ],
    log_file: "./logs/combined.log",
    error_file: "./logs/combined-error.log"
};