const fs = require('fs');
const { pool } = require('./src/db');
pool.query(fs.readFileSync('migrations/003_subcategories_fill.sql', 'utf8'))
    .then(() => { console.log('done'); return pool.end(); })
    .catch((e) => { console.error(e.message);
        process.exit(1); });