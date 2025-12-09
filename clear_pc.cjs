/**
 * Importação das bibliotecas necessárias
 */
const { execSync } = require('child_process');
const dotenv = require('dotenv');

/**
 * Carregando variáveis de ambiente
 */
dotenv.config();

const sudoPassword = process.env.SUDO_PASSWORD;

/**
 * Função da manutenção geral
 */
const startManutencao = () => {
    try {
        console.log('Iniciando a manutenção do computador...');

        /**
         * Analisando a pasta /tmp
         */
        const usoTmp = parseInt(
            execSync(` df -h /tmp | awk 'NR==2 {print $5}' | sed 's/%//'`)
                .toString()
                .trim(),
            10
        );

        console.log(`Uso da pasta /tmp: ${usoTmp}%`);

        if (usoTmp > 20) {
            console.log('Limpando a pasta /tmp...');
            tmpLimpeza();
        }

        /**
         * Analisando a pasta /var/log
         */
        const usoVarLog = parseInt(
            execSync(` du -sm /var/log | awk '{print $1}'`)
                .toString()
                .trim(),
            10
        );

        console.log(`Uso da pasta /var/log: ${usoVarLog} MB`);

        if (usoVarLog > 120) {
            console.log('Limpando /var/log...');
            varlogLimpeza();
        }

        /**
         * Analisando pasta /var/tmp
         */
        const usoVarTmp = parseInt(
            execSync(` du -sm /var/tmp | awk '{print $1}'`)
                .toString()
                .trim(),
            10  
        );
        
        console.log(`Uso da pasta /var/tmp: ${usoVarTmp} MB`);

        if(usoVarTmp > 1){
            console.log('Limpando a pasta /var/tmp');
            vartmpLimpeza();
        }

        /**
         * Execução de multiplas limpezas
         */

        console.log('Limpando o journalctl');
        execSync(`journalctl --vacuum-time=1d`);
        console.log('Limpando o journalctl do ultimo dia');
        console.log('Limpando o apt');
        execSync(`apt autoremove --purge -y`);
        execSync(`apt autoclean -y`);
        execSync(`apt clean -y`);
        console.log('Pasta apt limpa');
        const usoAPT = parseInt(
            execSync(`du -sm /var/cache/apt`)
                .toString()
                .trim(),
            10  
        )
        console.log(`Pasta apt ainda está com ${usoAPT} MB`);
        console.log(`Limpando cache do npm`);
        execSync(`npm cache verify`);
        execSync(`npm cache clean --force`);
        console.log(`Cache do npm limpo`);
        console.log(`Limpando logs do PM2`);
        execSync(`pm2 flush`);
        console.log(`Logs do PM2 limpo`);


    } catch (error) {
        console.error('Erro durante a manutenção:', error);
    }

    console.log('Manutenção concluída.');
};

/**
 * Limpeza do /tmp
 */
function tmpLimpeza() {
    execSync(` find /var/tmp -mindepth 1 -delete`);
    console.log('Pasta /tmp limpa.');
}

/**
 * Limpeza segura dos logs de /var/log
 */
function varlogLimpeza() {
    execSync(` journalctl --vacuum-size=200M`);
    execSync(` journalctl --vacuum-time=7d`);
    console.log('Logs do journal reduzidos.');
}

/**
 * Limpeza segura da pasta /var/tmp
 */
function vartmpLimpeza(){
    execSync(`find /var/tmp -mindepth 1 -delete`);
    console.log('Pasta /var/tmp limpa')
}
/**
 * Inicia manutenção
 */
startManutencao();
