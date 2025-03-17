const pm2Path = 'C:\\Users\\socma\\AppData\\Roaming\\npm\\pm2'; 
const process = spawn(pm2Path, ["restart", processName], { stdio: "inherit" });
const { resolve } = require("path");

const alert_time = [
    {name:"Alert_UP", interval:2},
    {name:"Alert_Nippo", interval:5}
];

const checkpoint_time = [
    {name:"checkpoint_UP",hours:[0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22]},
    {name:"checkpoint_Libbs", hours:[0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22]},
    {name:"checkpoint_Nippo", hours:[2, 6, 10, 14, 18, 22]}
]

const lastRun = {};

function runProcess(processName){
    console.log(`[${new Date().toISOString()}]Iniciando ${processName}`);

    return new Promise((resolve)=>{
        const process = spawn("pm2", ["restart",processName],{ stdio:"inherit"});
        process.on('exit',()=>{
            console.log(`[${new Date().toISOString()}]${processName}finalizado.`);
            resolve();
        });
    });
}

async function main() {
    while (true){
        const now = new Date();
        const currentHour = now.getHours();
        const currentMinute = now.getMinutes();

        for (const task of alert_time){
            if (!lastRun[task.name] || (now - lastRun[task.name])/1000 >= task.interval * 60){
                lastRun[task.name] = now;
                await runProcess(task.name);
            }
        }

        for (const task of checkpoint_time){
            if (task.hours.includes(currentHour) && currentMinute === 0){
                await runProcess(task.name);
            }
        }

        await new Promise((resolve) => setTimeout(resolve, 60 * 1000));
    }
}

main();