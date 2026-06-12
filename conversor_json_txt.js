import fs from 'fs';

const grupos = JSON.parse(
    fs.readFileSync('zabbix_groups.json', 'utf8')
);

const txt = grupos.result
    .map(g => `${g.groupid};${g.name}`)
    .join('\n');

fs.writeFileSync('zabbix_grupos.txt', txt, 'utf8');

console.log(`Convertidos ${grupos.result.length} grupos.`);