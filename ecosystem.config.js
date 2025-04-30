module.exports = {
    apps: [
      /*  {
            name: "whatsapp-api",
            script: "whatsapp-api.js",
            interpreter: "node",
            autorestart: true,
            watch: false,
            log_date_format: "YYYY-MM-DD HH:mm:ss",
            merge_logs: true,
            out_file: "/dev/stdout",
            error_file: "/dev/stderr",
            autostart: true
        },*/
        {
            name: "alert_UP",
            script: "PM2/Checkpoint_UP_E_LIBBS/checkalert_UP.cjs",
            cron: "*/2 * * * *",
            interpreter: "node",
            autorestart: false,
            autostart: false,
            watch: false,
            log_date_format: "YYYY-MM-DD HH:mm:ss",
            merge_logs: true,
            out_file: "/dev/stdout",
            error_file: "/dev/stderr"
        },
        {
            name: "alert_Nippo",
            script: "PM2/Checkpoint_Nippokar/checkalert_Nippokar.cjs",
            cron: "*/2 * * * *",
            interpreter: "node",
            autorestart: false,
            autostart: false,
            watch: false,
            log_date_format: "YYYY-MM-DD HH:mm:ss",
            merge_logs: true,
            out_file: "/dev/stdout",
            error_file: "/dev/stderr"
        },
        {
            name: "checkpoint_UP",
            script: "PM2/Checkpoint_UP_E_LIBBS/checkpoint_UP.cjs",
            cron: "0 0,2,4,6,8,10,12,14,16,18,20,22 * * *",
            interpreter: "node",
            autorestart: false,
            autostart: false,
            watch: false,
            log_date_format: "YYYY-MM-DD HH:mm:ss",
            merge_logs: true,
            out_file: "/dev/stdout",
            error_file: "/dev/stderr"
        },
        {
            name: "checkpoint_Nippo",
            script: "PM2/Checkpoint_Nippokar/checkpoint_Nippokar.cjs",
            cron: "0 2,6,10,14,18,22 * * *",
            interpreter: "node",
            autorestart: false,
            autostart: false,
            watch: false,
            log_date_format: "YYYY-MM-DD HH:mm:ss",
            merge_logs: true,
            out_file: "/dev/stdout",
            error_file: "/dev/stderr"
        },
        {
            name: "checkpoint_Libbs",
            script: "PM2/Checkpoint_UP_E_LIBBS/checkpoint_LIBBS.cjs",
            cron: "0 0,2,4,6,8,10,12,14,16,18,20,22 * * *",
            interpreter: "node",
            autorestart: false,
            autostart: false,
            watch: false,
            log_date_format: "YYYY-MM-DD HH:mm:ss",
            merge_logs: true,
            out_file: "/dev/stdout",
            error_file: "/dev/stderr"
        },
        {
            name: "clear_UP",
            script: "PM2/Checkpoint_UP_E_LIBBS/LimpaCache_UP.cjs",
            cron: "0 0,12 * * *",
            interpreter: "node",
            autorestart: false,
            autostart: false,
            watch: false,
            log_date_format: "YYYY-MM-DD HH:mm:ss",
            merge_logs: true,
            out_file: "/dev/stdout",
            error_file: "/dev/stderr"
        },
        {
            name: "clear_Nippo",
            script: "PM2/Checkpoint_Nippokar/LimpaCache_Nippokar.cjs",
            cron: "0 0,12 * * *",
            interpreter: "node",
            autorestart: false,
            autostart: false,
            watch: false,
            log_date_format: "YYYY-MM-DD HH:mm:ss",
            merge_logs: true,
            out_file: "/dev/stdout",
            error_file: "/dev/stderr"
        },
        {
            name: "clear_PC",
            script: "PM2/Checkpoint_Nippokar/LimpaCache_Nippokar.cjs",
            cron: "0 0 */2 * *",
            interpreter: "node",
            autorestart: false,
            autostart: false,
            watch: false,
            log_date_format: "YYYY-MM-DD HH:mm:ss",
            merge_logs: true,
            out_file: "/dev/stdout",
            error_file: "/dev/stderr"
        }
    ]
};
