const { exec } = require('child_process');

const numero = '11933221962@sip.vivo.com';

exec(`sipsak -s sip:${numero}`, (error, stdout, stderr) => {
  if (error) {
    console.error(`Erro: ${error.message}`);
    return;
  }
  if (stdout.includes('200 OK')) {
    console.log('Número está online!');
  } else {
    console.log('Número não respondeu.');
  }
});