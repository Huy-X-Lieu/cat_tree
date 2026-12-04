const {users, events, sales, connectDb, closeDb} = require('./db');
const {seedIfEmpty} = require('./seed');

async function main(){
    await connectDb();
    await users.deleteMany({});
    await events.deleteMany({});
    await sales.deleteMany({});
    
    await seedIfEmpty();

    console.log('Reset to demo data');
}

main()
    .catch(err => {
        console.log(err);
        process.exitCode = 1;})
    .finally(() => closeDb());
