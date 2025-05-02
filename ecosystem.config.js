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
            name: "alert_UP",
            script: "PM2/Checkpoint_UP_E_LIBBS/checkalert_UP.cjs",
            cron_restart: "1,3,5,7,9,11,13,15,17,19,21,23,25,27,29,31,33,35,37,39,41,43,45,47,49,51,53,55,57,59 * * * *",
            interpreter: "node",
            autorestart: false,
            autostart: false,
            watch: false,
            log_date_format: "YYYY-MM-DD HH:mm:ss",
            merge_logs: true
        },
        {
            name: "alert_Nippo",
            script: "PM2/Checkpoint_Nippokar/checkalert_Nippokar.cjs",
            cron_restart: "2,4,6,8,10,12,14,16,18,20,22,24,26,28,30,32,34,36,38,40,42,44,46,48,50,52,54,56,58 * * * *",
            interpreter: "node",
            autorestart: false,
            autostart: false,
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
            autostart: false,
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
            autostart: false,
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
            autostart: false,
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
            autostart: false,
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
            autostart: false,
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
            autostart: false,
            watch: false,
            log_date_format: "YYYY-MM-DD HH:mm:ss",
            merge_logs: true
        }
    ],
    log_file: "./logs/combined.log",
    error_file: "./logs/combined-error.log"
};